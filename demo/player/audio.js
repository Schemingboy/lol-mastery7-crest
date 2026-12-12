/** Web Audio decoder and clock-aligned one-shot sound scheduler. */
export function createSoundPlayer(sourceUrls) {
  let context = null;
  let activeSource = null;
  const buffers = {};

  function stop() {
    if (!activeSource) return;
    activeSource.stop();
    activeSource.disconnect();
    activeSource = null;
  }

  async function unlock() {
    if (!context) context = new AudioContext();
    await context.resume();
    for (const [key, url] of Object.entries(sourceUrls)) {
      if (!buffers[key]) {
        const response = await fetch(url);
        buffers[key] = await context.decodeAudioData(await response.arrayBuffer());
      }
    }
  }

  function schedule(key, startWall, offset) {
    stop();
    const buffer = buffers[key];
    if (!context || !buffer || offset >= buffer.duration) return;
    activeSource = context.createBufferSource();
    activeSource.buffer = buffer;
    activeSource.connect(context.destination);
    activeSource.start(startWall, offset);
  }

  return {
    unlock,
    schedule,
    stop,
    getCurrentTime() {
      return context ? context.currentTime : performance.now() / 1000;
    },
    getState() {
      return context?.state || 'locked';
    },
    getDuration(key) {
      return buffers[key]?.duration;
    },
    isPlaying() {
      return activeSource !== null;
    },
  };
}
