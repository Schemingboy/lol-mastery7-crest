"""Minimal Riot RMAN manifest reader + selective file downloader.
python rman.py list <manifest> [substr]          -> list files (size, path)
python rman.py get <manifest> <path> <out>        -> download one file via ranged bundle requests
"""
import struct, sys, os, time, urllib.request, concurrent.futures as cf
import zstandard

CDN = "https://lol.secure.dyn.riotcdn.net/channels/public/bundles/%016X.bundle"
UA = {"User-Agent": "rman-fetch/1"}


class FB:
    def __init__(self, b): self.b = b
    def u8(self, p): return self.b[p]
    def u16(self, p): return struct.unpack_from("<H", self.b, p)[0]
    def u32(self, p): return struct.unpack_from("<I", self.b, p)[0]
    def i32(self, p): return struct.unpack_from("<i", self.b, p)[0]
    def u64(self, p): return struct.unpack_from("<Q", self.b, p)[0]
    def field(self, t, i):
        vt = t - self.i32(t)
        vsz = self.u16(vt)
        if 4 + 2 * i >= vsz: return None
        o = self.u16(vt + 4 + 2 * i)
        return t + o if o else None
    def ref(self, p): return p + self.u32(p)
    def vec(self, t, i):
        p = self.field(t, i)
        if p is None: return 0, 0
        v = self.ref(p); return v + 4, self.u32(v)
    def tables(self, t, i):
        s, n = self.vec(t, i)
        return [self.ref(s + 4 * k) for k in range(n)]
    def str(self, t, i):
        p = self.field(t, i)
        if p is None: return ""
        s = self.ref(p); return self.b[s + 4:s + 4 + self.u32(s)].decode("utf-8")
    def get(self, t, i, kind, default=0):
        p = self.field(t, i)
        if p is None: return default
        return {"u64": self.u64, "u32": self.u32, "u8": self.u8}[kind](p)


def load(path):
    raw = open(path, "rb").read()
    assert raw[:4] == b"RMAN", "not RMAN"
    off, ln = struct.unpack_from("<II", raw, 8)
    body = zstandard.ZstdDecompressor().decompress(raw[off:off + ln], max_output_size=512 * 1024 * 1024)
    fb = FB(body); root = fb.u32(0)
    chunks = {}
    for b in fb.tables(root, 0):
        bid = fb.get(b, 0, "u64"); pos = 0
        for c in fb.tables(b, 1):
            cid = fb.get(c, 0, "u64"); cs = fb.get(c, 1, "u32"); us = fb.get(c, 2, "u32")
            chunks[cid] = (bid, pos, cs, us); pos += cs
    dirs = {}
    for d in fb.tables(root, 3):
        dirs[fb.get(d, 0, "u64")] = (fb.get(d, 1, "u64"), fb.str(d, 2))
    def full(did, name):
        parts = [name]
        while did and did in dirs:
            did, n = dirs[did]
            if n: parts.append(n)
        return "/".join(reversed(parts))
    files = {}
    for f in fb.tables(root, 2):
        s, n = fb.vec(f, 7)
        ids = [fb.u64(s + 8 * k) for k in range(n)]
        files[full(fb.get(f, 1, "u64"), fb.str(f, 3))] = (fb.get(f, 2, "u32"), ids)
    return files, chunks


def fetch_chunk(bid, pos, cs):
    for t in range(4):
        try:
            req = urllib.request.Request(CDN % bid, headers={**UA, "Range": f"bytes={pos}-{pos+cs-1}"})
            with urllib.request.urlopen(req, timeout=180) as r:
                d = r.read()
            if len(d) == cs: return d
        except Exception as e:
            print("retry chunk", hex(bid), e, flush=True); time.sleep(3)
    raise RuntimeError("chunk failed")


def get(files, chunks, path, out, workers=16):
    size, ids = files[path]
    def one(cid):
        bid, pos, cs, us = chunks[cid]
        return zstandard.ZstdDecompressor().decompress(fetch_chunk(bid, pos, cs), max_output_size=us)
    t0 = time.time()
    with cf.ThreadPoolExecutor(workers) as ex:
        data = b"".join(ex.map(one, ids))
    assert len(data) == size, (len(data), size)
    os.makedirs(os.path.dirname(out) or ".", exist_ok=True)
    open(out, "wb").write(data)
    print(f"OK {path} {size} bytes {len(ids)} chunks {time.time()-t0:.0f}s")


if __name__ == "__main__":
    files, chunks = load(sys.argv[2])
    if sys.argv[1] == "list":
        sub = sys.argv[3].lower() if len(sys.argv) > 3 else ""
        for p, (s, _) in sorted(files.items()):
            if sub in p.lower(): print(f"{s:>12} {p}")
    elif sys.argv[1] == "get":
        get(files, chunks, sys.argv[3], sys.argv[4])
