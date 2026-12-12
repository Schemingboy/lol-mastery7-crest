"""Extract named files from a local WAD v3. python wadlocal.py <wad> <outdir> <path>..."""
import sys, struct, gzip, io, pathlib, xxhash, zstandard
w, outdir, targets = sys.argv[1], pathlib.Path(sys.argv[2]), sys.argv[3:]
b = open(w, "rb").read(); assert b[:2] == b"RW"
n = struct.unpack_from("<I", b, 268)[0]
ents = {}
for i in range(n):
    h, off, cs, us, typ = struct.unpack_from("<QIIIB", b, 272 + 32 * i); ents[h] = (off, cs, us, typ & 0xF)
print(w, n, "entries")
outdir.mkdir(parents=True, exist_ok=True)
for t in targets:
    h = xxhash.xxh64(t.lower().encode()).intdigest()
    if h not in ents: print("MISS", t); continue
    off, cs, us, typ = ents[h]; raw = b[off:off + cs]
    data = raw if typ == 0 else gzip.decompress(raw) if typ == 1 else b"".join(zstandard.ZstdDecompressor().read_to_iter(io.BytesIO(raw)))
    (outdir / t.split("/")[-1]).write_bytes(data); print("OK", t, len(data), "/", us)
