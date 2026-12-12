"""Decode League r3d2canm (compressed anim v1) + new-format .skl into JSON tracks.
python anm.py <file.skl> <file.anm> <out.json>
Format per LeagueToolkit (open source): frames = u16 time, u16 (joint | type<<14), 3x u16 value."""
import struct, sys, json, math

def elf(s):
    h = 0
    for c in s.lower().encode():
        h = ((h << 4) + c) & 0xFFFFFFFF
        g = h & 0xF0000000
        if g: h ^= g >> 24
        h &= ~g & 0xFFFFFFFF
    return h

def skl(path):
    b = open(path, "rb").read()
    assert struct.unpack_from("<I", b, 4)[0] == 0x22FD4FC3
    nj = struct.unpack_from("<H", b, 14)[0]; jo = struct.unpack_from("<i", b, 20)[0]
    joints = []
    for i in range(nj):
        p = jo + 100 * i
        flags, jid, parent, _, nh, radius = struct.unpack_from("<HHhHIf", b, p)
        lt = struct.unpack_from("<3f", b, p + 16); ls = struct.unpack_from("<3f", b, p + 28); lr = struct.unpack_from("<4f", b, p + 40)
        no = struct.unpack_from("<i", b, p + 96)[0]; s = p + 96 + no
        name = b[s:b.index(b"\0", s)].decode()
        joints.append({"id": jid, "name": name, "parent": parent, "hash": nh, "t": lt, "s": ls, "r": lr})
    return joints

def quat(v):
    bits = v[0] | (v[1] << 16) | (v[2] << 32)
    mi = (bits >> 45) & 3
    a, b_, c = (bits >> 30) & 32767, (bits >> 15) & 32767, bits & 32767
    r2 = 1.41421356237
    A, B, C = [(x / 32767.0) * r2 - 1 / r2 for x in (a, b_, c)]
    D = math.sqrt(max(0.0, 1.0 - (A * A + B * B + C * C)))
    return [(D, A, B, C), (A, D, B, C), (A, B, D, C), (A, B, C, D)][mi]

def canm(path):
    b = open(path, "rb").read(); assert b[:8] == b"r3d2canm"
    flags, nj, nf, njc, dur, fps = struct.unpack_from("<Iiiiff", b, 20)
    em = struct.unpack_from("<6f", b, 44)
    tmin, tmax, smin, smax = [struct.unpack_from("<3f", b, 68 + 12 * k) for k in range(4)]
    fo, jco, jho = struct.unpack_from("<iii", b, 116)
    hashes = struct.unpack_from("<%dI" % nj, b, jho + 12)
    tracks = {h: {"r": [], "t": [], "s": []} for h in hashes}
    for i in range(nf):
        t, jt, x, y, z = struct.unpack_from("<5H", b, fo + 12 + 10 * i)
        j, typ = jt & 0x3FFF, jt >> 14
        time = round(t / 65535 * dur, 5)
        if typ == 0: val = quat((x, y, z)); key = "r"
        else:
            lo, hi = (tmin, tmax) if typ == 1 else (smin, smax)
            val = tuple(lo[k] + (hi[k] - lo[k]) * (v / 65535) for k, v in enumerate((x, y, z))); key = "t" if typ == 1 else "s"
        tracks[hashes[j]][key].append([time, [round(q, 5) for q in val]])
    return {"duration": dur, "fps": fps, "frames": nf, "joint_count": nj, "flags": flags, "error_metrics": em,
            "tmin": tmin, "tmax": tmax, "smin": smin, "smax": smax}, tracks

if __name__ == "__main__":
    joints = skl(sys.argv[1]); meta, tracks = canm(sys.argv[2])
    byhash = {j["hash"]: j for j in joints}
    for j in joints: assert elf(j["name"]) == j["hash"], j["name"]
    out = {"meta": meta, "joints": joints, "tracks": {byhash.get(h, {"name": hex(h)})["name"]: tr for h, tr in tracks.items()}}
    json.dump(out, open(sys.argv[3], "w"), indent=1)
    print(json.dumps(meta))
    for j in joints:
        tr = out["tracks"].get(j["name"], {})
        print(f'{j["id"]:2} {j["name"]:<24} parent {j["parent"]:2}  keys r{len(tr.get("r",[]))} t{len(tr.get("t",[]))} s{len(tr.get("s",[]))}')
