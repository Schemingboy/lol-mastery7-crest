"""Parallel ranged download. Usage: python pget.py URL OUT [parts=16]
Caps: each part 3 tries, 180 s read timeout per request."""
import sys, os, urllib.request, concurrent.futures as cf, time

url, out = sys.argv[1], sys.argv[2]
parts = int(sys.argv[3]) if len(sys.argv) > 3 else 16
UA = {"User-Agent": "rman-fetch/1"}

def size():
    req = urllib.request.Request(url, method="HEAD", headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return int(r.headers["Content-Length"])

def get(a, b):
    for t in range(3):
        try:
            req = urllib.request.Request(url, headers={**UA, "Range": f"bytes={a}-{b}"})
            with urllib.request.urlopen(req, timeout=180) as r:
                data = r.read()
            if len(data) == b - a + 1:
                return a, data
        except Exception as e:
            print("retry", a, e, flush=True); time.sleep(3)
    raise RuntimeError(f"part {a}-{b} failed")

n = size(); step = -(-n // parts); t0 = time.time()
buf = bytearray(n)
with cf.ThreadPoolExecutor(parts) as ex:
    for a, data in ex.map(lambda i: get(i, min(n, i + step) - 1), range(0, n, step)):
        buf[a:a + len(data)] = data
open(out, "wb").write(buf)
print(f"OK {n} bytes in {time.time()-t0:.0f}s")
