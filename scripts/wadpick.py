"""Pull single files out of a WAD inside a Riot RMAN manifest, downloading only the chunks needed.
python wadpick.py <manifest> <wadpath> <outdir> <game-path> [<game-path> ...]
  game-path: lowercase asset path (hashed with xxh64) or 0x<16hex> hash.
Downloads only the TOC chunks + chunks covering each hit. Prints MISS for paths not in that wad.
Caps: rman.fetch_chunk retries (see rman.py)."""
import sys, os, struct, gzip, pathlib, concurrent.futures as cf
import xxhash, zstandard
sys.path.insert(0, os.path.dirname(__file__))
import rman

man, wad, outdir, targets = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3]), sys.argv[4:]
files, chunks = rman.load(man)
size, ids = files[wad]
# chunk layout in uncompressed wad space
layout, pos = [], 0
for cid in ids:
    us = chunks[cid][3]; layout.append((pos, pos + us, cid)); pos += us
cache = {}

def chunk_data(cid):
    if cid not in cache:
        bid, p, cs, us = chunks[cid]
        cache[cid] = zstandard.ZstdDecompressor().decompress(rman.fetch_chunk(bid, p, cs), max_output_size=us)
    return cache[cid]

def read(a, b):
    need = [(s, e, c) for s, e, c in layout if e > a and s < b]
    with cf.ThreadPoolExecutor(16) as ex:
        list(ex.map(lambda t: chunk_data(t[2]), need))
    buf = b"".join(chunk_data(c) for _, _, c in need)
    return buf[a - need[0][0]: b - need[0][0]]

hdr = read(0, 272)
assert hdr[:2] == b"RW", hdr[:4]
n = struct.unpack_from("<I", hdr, 268)[0]
toc = read(272, 272 + 32 * n)
ents = {}
for i in range(n):
    h, off, cs, us, typ = struct.unpack_from("<QIIIB", toc, 32 * i)
    ents[h] = (off, cs, us, typ & 0xF)
print(f"{wad}: {n} entries", flush=True)
outdir.mkdir(parents=True, exist_ok=True)
for t in targets:
    h = int(t, 16) if t.startswith("0x") else xxhash.xxh64(t.lower().encode()).intdigest()
    if h not in ents:
        print("MISS", t, flush=True); continue
    off, cs, us, typ = ents[h]
    raw = read(off, off + cs)
    if typ == 0: data = raw
    elif typ == 1: data = gzip.decompress(raw)
    elif typ in (3, 4): data = zstandard.ZstdDecompressor().decompress(raw, max_output_size=us) if typ == 3 else b"".join(zstandard.ZstdDecompressor().read_to_iter(__import__('io').BytesIO(raw)))
    else:
        print("SKIP type", typ, t, flush=True); continue
    name = t.split("/")[-1] if not t.startswith("0x") else t + ".bin"
    (outdir / name).write_bytes(data)
    print(f"OK {t} {len(data)}/{us} bytes", flush=True)
