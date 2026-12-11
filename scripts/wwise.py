"""Resolve Wwise event names to .wem files and extract them.
python wwise.py <outdir> --events <events.bnk> --audio <audio.bnk> [--wpk <audio.wpk>] -- <EventName> ...
Event id = FNV-1 32 of lowercase name. Walk: Event(4) -> Action(3) target -> Sound(2) | container.
Container children found by mutual link (child id in container body AND container id in child body).
Writes <outdir>/<event>/<wemid>.wem and prints the chain as evidence."""
import sys, struct, pathlib, json


def fnv1(s):
    h = 0x811C9DC5
    for c in s.lower().encode():
        h = ((h * 0x01000193) & 0xFFFFFFFF) ^ c
    return h


def sections(b):
    p, out = 0, {}
    while p + 8 <= len(b):
        tag = b[p:p + 4].decode("latin1"); ln = struct.unpack_from("<I", b, p + 4)[0]
        out[tag] = (p + 8, ln); p += 8 + ln
    return out


def load_bnk(path, objs, embedded):
    b = open(path, "rb").read(); sec = sections(b)
    ver = struct.unpack_from("<I", b, sec["BKHD"][0])[0]
    if "DIDX" in sec and "DATA" in sec:
        s, ln = sec["DIDX"]; ds = sec["DATA"][0]
        for i in range(ln // 12):
            wid, off, sz = struct.unpack_from("<III", b, s + 12 * i)
            embedded[wid] = b[ds + off: ds + off + sz]
    if "HIRC" in sec:
        s, ln = sec["HIRC"]; n = struct.unpack_from("<I", b, s)[0]; p = s + 4
        for _ in range(n):
            t, sz, oid = struct.unpack_from("<BII", b, p)
            objs[oid] = (t, b[p + 9: p + 5 + sz], path)
            p += 5 + sz
    return ver


def u32s(body):
    return {struct.unpack_from("<I", body, i)[0] for i in range(0, len(body) - 3)}


def load_wpk(path):
    b = open(path, "rb").read(); assert b[:4] == b"r3d2"
    n = struct.unpack_from("<I", b, 8)[0]; out = {}
    for i in range(n):
        eo = struct.unpack_from("<I", b, 12 + 4 * i)[0]
        if not eo: continue
        do, sz, nl = struct.unpack_from("<III", b, eo)
        name = b[eo + 12: eo + 12 + nl * 2].decode("utf-16-le")
        try: out[int(name.split(".")[0])] = b[do:do + sz]
        except ValueError: pass
    return out


TYPES = {2: "Sound", 3: "Action", 4: "Event", 5: "RanSeqCntr", 6: "SwitchCntr", 7: "ActorMixer", 9: "LayerCntr", 11: "MusicTrack"}

if __name__ == "__main__":
    a = sys.argv[1:]; outdir = pathlib.Path(a[0]); names = a[a.index("--") + 1:]
    bnks = [a[i + 1] for i, x in enumerate(a) if x in ("--events", "--audio")]
    wpks = [a[i + 1] for i, x in enumerate(a) if x == "--wpk"]
    objs, embedded = {}, {}
    vers = [load_bnk(p, objs, embedded) for p in bnks]
    wems = dict(embedded)
    for w in wpks: wems.update(load_wpk(w))
    print("bank versions", vers, "objects", len(objs), "wems", len(wems))
    _rc = {}
    def ref(o):
        if o not in _rc: _rc[o] = u32s(objs[o][1])
        return _rc[o]
    report = {}
    _pc = {}
    def parent(o):
        # direct parent = first container id (types 5,6,7,9) found scanning the body from the start
        if o not in _pc:
            body = objs[o][1]; _pc[o] = None
            for i in range(0, len(body) - 3):
                v = struct.unpack_from("<I", body, i)[0]
                if v != o and v in objs and objs[v][0] in (5, 6, 7, 9): _pc[o] = v; break
        return _pc[o]

    def walk(oid, depth, chain, out):
        if oid not in objs or depth > 8: return
        t, body, _ = objs[oid]
        tag = f"{TYPES.get(t, t)}:{oid}"
        if t == 2:
            # Sound: pluginID u32, streamType u8, sourceID u32
            src = struct.unpack_from("<I", body, 5)[0]
            out.append({"chain": chain + [tag], "wem": src, "stream": body[4], "have": src in wems})
            return
        kids = [k for k in ref(oid) if k in objs and k != oid and objs[k][0] in (2, 5, 6, 7, 9) and parent(k) == oid]
        for k in sorted(kids): walk(k, depth + 1, chain + [tag], out)

    for nm in names:
        eid = fnv1(nm); out = []
        if eid not in objs:
            print("NO EVENT", nm, hex(eid)); report[nm] = {"event_id": eid, "found": False}; continue
        t, body, src = objs[eid]
        # Event body: action count (u8 for bank ver >= 125, else u32), then action ids
        cnt = body[0]; ids = struct.unpack_from("<%dI" % cnt, body, 1)
        acts = []
        for aid in ids:
            if aid not in objs: continue
            at, ab, _ = objs[aid]
            atype, target = struct.unpack_from("<HI", ab, 0)
            acts.append({"action": aid, "type": hex(atype), "target": target})
            if atype in (0x0403, 0x0503) or (atype >> 8) == 4:
                walk(target, 0, [f"Event:{eid}", f"Action:{aid}({hex(atype)})"], out)
        d = outdir / nm; d.mkdir(parents=True, exist_ok=True)
        for o in out:
            if o["have"]: (d / f"{o['wem']}.wem").write_bytes(wems[o["wem"]])
        report[nm] = {"event_id": eid, "found": True, "actions": acts, "sounds": out}
        print(nm, hex(eid), "actions", len(acts), "sounds", len(out), "extracted", sum(o["have"] for o in out))
        for o in out: print("   ", " > ".join(o["chain"]), "wem", o["wem"], "OK" if o["have"] else "MISSING")
    (outdir / "event-map.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
