"""Find which 14.9 summoneremotes.*.bin contains given entry names (fnv1a key bytes).
python find_entry.py <index.txt> <outdir> name1 [name2 ...]
Caps: 24 threads, 60 s per file, 2 tries; stops when all targets found."""
import os, sys, struct, pathlib, urllib.request, concurrent.futures as cf, threading, time


def fnv1a(s):
    h = 0x811C9DC5
    for c in s.lower().encode():
        h = ((h ^ c) * 0x01000193) & 0xFFFFFFFF
    return h

idx, outdir, names = sys.argv[1], pathlib.Path(sys.argv[2]), sys.argv[3:]
outdir.mkdir(parents=True, exist_ok=True)
targets = {struct.pack("<I", fnv1a(n)): n for n in names}
paths = [l.strip() for l in open(idx, encoding="utf-8") if os.environ.get("FILTER", "loadouts/summoneremotes.") in l and l.strip().endswith(".bin")]
print("bins", len(paths), flush=True)
found, lock, stop = {}, threading.Lock(), threading.Event()

def check(p):
    if stop.is_set(): return
    for t in range(2):
        try:
            with urllib.request.urlopen(urllib.request.Request("https://raw.communitydragon.org/14.9/" + p, headers={"User-Agent": "entry-find/1"}), timeout=60) as r:
                b = r.read()
            break
        except Exception:
            time.sleep(2)
    else:
        print("FAIL", p, flush=True); return
    for k, n in targets.items():
        if k in b:
            with lock:
                found.setdefault(n, p)
                (outdir / p.split("/")[-1]).write_bytes(b)
                print("FOUND", n, "->", p, len(b), flush=True)
                if len(found) == len(targets): stop.set()

with cf.ThreadPoolExecutor(24) as ex:
    list(ex.map(check, paths))
print("done", found)
