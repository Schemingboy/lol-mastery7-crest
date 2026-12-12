/** Zero-dependency transparent RGBA PNG sequence + audio ZIP exporter. */

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Packs `{ name, data: Uint8Array }` entries into a standard uncompressed (store) ZIP Blob. */
function createStoreZip(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBytes = encoder.encode(name);
    const sum = crc32(data);
    const size = data.length;

    const local = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(local);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Store (no compression; PNGs are already compressed)
    lv.setUint32(14, sum, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    new Uint8Array(local, 30).set(nameBytes);

    const central = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(central);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, sum, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(central, 46).set(nameBytes);

    localParts.push(new Uint8Array(local), data);
    centralParts.push(new Uint8Array(central));
    offset += local.byteLength + size;
  }

  const centralSize = centralParts.reduce((acc, part) => acc + part.byteLength, 0);
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], {
    type: 'application/zip',
  });
}

function canvasToPngBytes(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new Error('Failed to capture PNG frame from canvas'));
        return;
      }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, 'image/png');
  });
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Renders deterministic transparent RGBA frames at `fps` and packs them with the effect audio
 * into a downloadable `.zip` archive ready for NLE import (Premiere / AE / DaVinci / CapCut).
 */
export async function exportTransparentPack({
  stage,
  canvas,
  renderAt,
  duration,
  audioUrl,
  audioFilename,
  prefix,
  fps = 30,
  size = 1080,
  onProgress,
}) {
  const prevBackground = stage.background;
  const totalFrames = Math.ceil(duration * fps);
  const entries = [];

  try {
    stage.setBackground('transparent');
    stage.setPixelRatio(1);
    stage.resize(size, size);

    for (let i = 0; i < totalFrames; i++) {
      renderAt(i / fps);
      const pngBytes = await canvasToPngBytes(canvas);
      const num = String(i).padStart(4, '0');
      entries.push({ name: `frames/${prefix}_${num}.png`, data: pngBytes });
      onProgress?.((i + 1) / totalFrames);
      // Yield occasionally so the browser keeps the progress label responsive.
      if (i % 6 === 5) await new Promise((resolve) => setTimeout(resolve, 0));
    }

    if (audioUrl && audioFilename) {
      const audioBytes = new Uint8Array(await (await fetch(audioUrl)).arrayBuffer());
      entries.push({ name: `audio/${audioFilename}`, data: audioBytes });
    }

    const zipBlob = createStoreZip(entries);
    const zipName = `${prefix}-transparent-${size}p-${fps}fps.zip`;
    triggerDownload(zipBlob, zipName);
    return { filename: zipName, frames: totalFrames, bytes: zipBlob.size };
  } finally {
    stage.setBackground(prevBackground);
    stage.setPixelRatio(devicePixelRatio);
    stage.resize();
  }
}
