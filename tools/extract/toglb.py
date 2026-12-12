"""League .skn + .skl + .anm(canm) + png -> glTF binary (.glb) with skin + animation.
python toglb.py <skn> <skl> <anm> <texture.png> <out.glb>
Animation is resampled at 30 fps with Catmull-Rom between compressed keys (League runtime style),
so a plain LINEAR glTF player reproduces the curve. Handedness: League -> glTF by mirroring X."""
import struct, sys, json, os, math
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
import anm as A


def skn(path):
    b = open(path, "rb").read()
    magic, major, minor = struct.unpack_from("<IHH", b, 0); assert magic == 0x00112233, hex(magic)
    p = 8; subs = []
    if major > 0:
        n = struct.unpack_from("<I", b, p)[0]; p += 4
        for _ in range(n):
            name = b[p:p + 64].split(b"\0")[0].decode(); sv, vc, si, ic = struct.unpack_from("<4I", b, p + 64); p += 80
            subs.append((name, sv, vc, si, ic))
    vsize, vtype = 52, 0
    if major == 4: p += 4  # flags
    ic, vc = struct.unpack_from("<II", b, p); p += 8
    if major == 4:
        vsize, vtype = struct.unpack_from("<II", b, p); p += 8 + 24 + 16
    idx = np.frombuffer(b, np.uint16, ic, p); p += 2 * ic
    pos, bones, wts, uv = [], [], [], []
    for i in range(vc):
        q = p + vsize * i
        pos.append(struct.unpack_from("<3f", b, q)); bones.append(struct.unpack_from("<4B", b, q + 12))
        wts.append(struct.unpack_from("<4f", b, q + 16)); uv.append(struct.unpack_from("<2f", b, q + 44))
    return subs, idx.copy(), np.array(pos, np.float32), np.array(bones, np.uint16), np.array(wts, np.float32), np.array(uv, np.float32), (major, minor, vsize, vtype)


def influences(path):
    b = open(path, "rb").read()
    n, off = struct.unpack_from("<i", b, 16)[0], struct.unpack_from("<i", b, 28)[0]
    return list(struct.unpack_from("<%dH" % n, b, off))


def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return (aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz)


def mat(t, r, s):
    x, y, z, w = r
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = R * np.array(s); M[:3, 3] = t; return M


mx = lambda v: (-v[0], v[1], v[2])
mq = lambda q: (q[0], -q[1], -q[2], q[3])


def catmull(keys, t, quat=False):
    ts = [k[0] for k in keys]
    if t <= ts[0]: return np.array(keys[0][1])
    if t >= ts[-1]: return np.array(keys[-1][1])
    i = max(j for j in range(len(ts)) if ts[j] <= t)
    p0 = np.array(keys[max(i - 1, 0)][1]); p1 = np.array(keys[i][1]); p2 = np.array(keys[i + 1][1]); p3 = np.array(keys[min(i + 2, len(keys) - 1)][1])
    if quat:
        for q in (p0, p2, p3):
            if np.dot(q, p1) < 0: q *= -1
    u = (t - ts[i]) / (ts[i + 1] - ts[i])
    v = 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3)
    return v / np.linalg.norm(v) if quat else v


if __name__ == "__main__":
    sknp, sklp, anmp, texp, outp = sys.argv[1:6]
    subs, idx, pos, bones, wts, uv, info = skn(sknp)
    joints = A.skl(sklp); inf = influences(sklp)
    meta, tracks = A.canm(anmp)
    byhash = {j["hash"]: j for j in joints}
    print("skn", info, "verts", len(pos), "tris", len(idx) // 3, "submeshes", subs, "influences", inf)
    # mesh in glTF space
    pos = pos.copy(); pos[:, 0] *= -1
    idx = idx.reshape(-1, 3)[:, [0, 2, 1]].reshape(-1)  # mirroring flips winding
    jidx = np.array([[inf[b] for b in row] for row in bones], np.uint16)
    # bind pose globals -> inverse bind matrices
    G = {}
    for j in joints:
        L = mat(mx(j["t"]), mq(j["r"]), j["s"])
        G[j["id"]] = (G[j["parent"]] @ L) if j["parent"] >= 0 else L
    ibm = np.array([np.linalg.inv(G[j["id"]]).T.reshape(-1) for j in joints], np.float32)
    # resample animation
    fps = 30; n = int(round(meta["duration"] * fps)) + 1; times = np.arange(n, dtype=np.float32) / fps
    anim = {}
    for h, tr in tracks.items():
        j = byhash[h]
        T = np.array([mx(catmull(tr["t"], t)) for t in times], np.float32) if tr["t"] else None
        R = np.array([mq(catmull(tr["r"], t, True)) for t in times], np.float32) if tr["r"] else None
        S = np.array([catmull(tr["s"], t) for t in times], np.float32) if tr["s"] else None
        anim[j["id"]] = (T, R, S)
    # ---- build glTF
    buf = bytearray(); views = []; accs = []
    def add(arr, comp, typ, target=None, minmax=False):
        arr = np.ascontiguousarray(arr)
        while len(buf) % 4: buf.append(0)
        off = len(buf); buf.extend(arr.tobytes())
        v = {"buffer": 0, "byteOffset": off, "byteLength": arr.nbytes}
        if target: v["target"] = target
        views.append(v)
        a = {"bufferView": len(views) - 1, "componentType": comp, "count": len(arr), "type": typ}
        if minmax: a["min"] = arr.min(0).tolist() if arr.ndim > 1 else [float(arr.min())]; a["max"] = arr.max(0).tolist() if arr.ndim > 1 else [float(arr.max())]
        accs.append(a); return len(accs) - 1
    aP = add(pos, 5126, "VEC3", 34962, True); aU = add(uv, 5126, "VEC2", 34962)
    aJ = add(jidx, 5123, "VEC4", 34962); wn = wts / wts.sum(1, keepdims=True); aW = add(wn.astype(np.float32), 5126, "VEC4", 34962)
    aI = add(idx.astype(np.uint16), 5123, "SCALAR", 34963); aB = add(ibm, 5126, "MAT4")
    png = open(texp, "rb").read()
    while len(buf) % 4: buf.append(0)
    views.append({"buffer": 0, "byteOffset": len(buf), "byteLength": len(png)}); buf.extend(png); imgView = len(views) - 1
    aT = add(times, 5126, "SCALAR", None, True)
    nodes = []
    for j in joints:
        nd = {"name": j["name"], "translation": list(mx(j["t"])), "rotation": list(mq(j["r"])), "scale": list(j["s"])}
        kids = [k["id"] for k in joints if k["parent"] == j["id"]]
        if kids: nd["children"] = kids
        nodes.append(nd)
    mesh_node = len(nodes); nodes.append({"name": "Crest", "mesh": 0, "skin": 0})
    roots = [j["id"] for j in joints if j["parent"] < 0]
    channels, samplers = [], []
    for jid, (T, R, S) in anim.items():
        for arr, path, typ in ((T, "translation", "VEC3"), (R, "rotation", "VEC4"), (S, "scale", "VEC3")):
            if arr is None: continue
            samplers.append({"input": aT, "output": add(arr, 5126, typ), "interpolation": "LINEAR"})
            channels.append({"sampler": len(samplers) - 1, "target": {"node": jid, "path": path}})
    gl = {"asset": {"version": "2.0", "generator": "toglb.py (League 14.9 crest_skin07_01)"},
          "scene": 0, "scenes": [{"nodes": roots + [mesh_node]}], "nodes": nodes,
          "meshes": [{"name": "crest_skin07_01", "primitives": [{"attributes": {"POSITION": aP, "TEXCOORD_0": aU, "JOINTS_0": aJ, "WEIGHTS_0": aW}, "indices": aI, "material": 0}]}],
          "skins": [{"joints": [j["id"] for j in joints], "inverseBindMatrices": aB, "skeleton": roots[0]}],
          "materials": [{"name": "Mastery_Crest_07", "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0, "roughnessFactor": 1}, "alphaMode": "BLEND", "doubleSided": True, "extensions": {"KHR_materials_unlit": {}}}],
          "extensionsUsed": ["KHR_materials_unlit"],
          "textures": [{"source": 0, "sampler": 0}], "samplers": [{"magFilter": 9729, "minFilter": 9987}],
          "images": [{"bufferView": imgView, "mimeType": "image/png"}],
          "animations": [{"name": "crest7", "channels": channels, "samplers": samplers}],
          "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": len(buf)}]}
    js = json.dumps(gl).encode()
    js += b" " * (-len(js) % 4); buf += b"\0" * (-len(buf) % 4)
    with open(outp, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(buf), 0x004E4942)); f.write(buf)
    print("wrote", outp, os.path.getsize(outp), "bytes; frames", n)
