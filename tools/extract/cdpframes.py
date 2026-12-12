"""Render frames from render/index.html via CDP (browser broker at 127.0.0.1:9333).
python cdpframes.py <url> <outdir> <t0> <t1> <fps> [w h]   -> outdir/f0000.png ...
Caps: 30 s page-ready wait, 20 s per call."""
import sys, json, base64, time, urllib.request, pathlib, websocket
url, out, t0, t1, fps = sys.argv[1], pathlib.Path(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
W, H = (int(sys.argv[6]), int(sys.argv[7])) if len(sys.argv) > 7 else (580, 326)
out.mkdir(parents=True, exist_ok=True)
tab = json.loads(urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:9333/json/new?about:blank", method="PUT"), timeout=20).read())
ws = websocket.create_connection(tab["webSocketDebuggerUrl"], timeout=20, suppress_origin=True); n = [0]
def call(m, **p):
    n[0] += 1; ws.send(json.dumps({"id": n[0], "method": m, "params": p}))
    while True:
        r = json.loads(ws.recv())
        if r.get("id") == n[0]:
            if "error" in r: raise RuntimeError(r["error"])
            return r.get("result", {})
def ev(x): return call("Runtime.evaluate", expression=x, awaitPromise=True, returnByValue=True)["result"].get("value")
call("Emulation.setDeviceMetricsOverride", width=W, height=H, deviceScaleFactor=1, mobile=False)
call("Page.enable"); call("Page.navigate", url=url)
for _ in range(60):
    time.sleep(0.5)
    if ev("window.ready===true"): break
else: raise SystemExit("page not ready: " + str(ev("document.body.innerText")))
print("duration", ev("window.duration"))
k, t = 0, t0
while t <= t1 + 1e-6:
    ev(f"window.setT({t})")
    png = base64.b64decode(call("Page.captureScreenshot", format="png", clip={"x": 0, "y": 0, "width": W, "height": H, "scale": 1})["data"])
    (out / f"f{k:04d}.png").write_bytes(png); k += 1; t = t0 + k / fps
print("frames", k)
call("Page.close") if False else None
urllib.request.urlopen(f"http://127.0.0.1:9333/json/close/{tab['id']}", timeout=10)
