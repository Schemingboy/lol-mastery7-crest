"""Minimal League PROP .bin reader -> readable text dump.
python binread.py <bin> <hashdir> <out.txt> [entry-filter-substring]
Hash names: CommunityDragon hashes.binfields/bintypes/binentries/binhashes (fnv1a-32 lowercase)."""
import struct, sys, pathlib


def fnv1a(s):
    h = 0x811C9DC5
    for c in s.lower().encode():
        h = ((h ^ c) * 0x01000193) & 0xFFFFFFFF
    return h


def load_hashes(d):
    names = {}
    for f in ("hashes.binfields.txt", "hashes.bintypes.txt", "hashes.binentries.txt", "hashes.binhashes.txt"):
        p = pathlib.Path(d) / f
        if not p.exists(): continue
        for line in p.open(encoding="utf-8", errors="replace"):
            parts = line.rstrip("\n").split(" ", 1)
            if len(parts) == 2:
                try: names[int(parts[0], 16)] = parts[1]
                except ValueError: pass
    return names


class R:
    def __init__(s, b, names): s.b, s.p, s.n = b, 0, names
    def take(s, fmt):
        v = struct.unpack_from("<" + fmt, s.b, s.p); s.p += struct.calcsize("<" + fmt); return v if len(v) > 1 else v[0]
    def name(s, h): return s.n.get(h, "0x%08x" % h)
    def string(s):
        n = s.take("H"); v = s.b[s.p:s.p + n].decode("utf-8", "replace"); s.p += n; return v

    def value(s, t):
        T = t & 0x7F if t >= 0x80 else t
        if t < 0x80:
            simple = {0: "", 1: "?", 2: "b", 3: "B", 4: "h", 5: "H", 6: "i", 7: "I", 8: "q", 9: "Q", 10: "f",
                      11: "2f", 12: "3f", 13: "4f", 14: "16f", 15: "4B", 17: "I", 18: "Q"}
            if t == 16: return repr(s.string())
            if t == 17: return "#" + s.name(s.take("I"))
            if t == 18: return "file:0x%016x" % s.take("Q")
            if t == 0: return "none"
            v = s.take(simple[t])
            if isinstance(v, tuple): return "(" + ", ".join(("%g" % x) if isinstance(x, float) else str(x) for x in v) + ")"
            return ("%g" % v) if isinstance(v, float) else str(v)
        if t in (0x80, 0x81):
            it = s.take("B"); s.take("I"); cnt = s.take("I")
            return [s.value(it) for _ in range(cnt)]
        if t in (0x82, 0x83):
            cls = s.take("I")
            if cls == 0: return None
            s.take("I"); cnt = s.take("H")
            return {"__class": s.name(cls), **{k: v for k, v in (s.field() for _ in range(cnt))}}
        if t == 0x84: return "link:" + s.name(s.take("I"))
        if t == 0x85:
            it = s.take("B"); c = s.take("B")
            return s.value(it) if c else None
        if t == 0x86:
            kt = s.take("B"); vt = s.take("B"); s.take("I"); cnt = s.take("I")
            return {str(s.value(kt)): s.value(vt) for _ in range(cnt)}
        if t == 0x87: return bool(s.take("B"))
        raise ValueError("unknown type 0x%x at %d" % (t, s.p))

    def field(s):
        h = s.take("I"); t = s.take("B")
        return s.name(h), s.value(t)


def parse(path, names):
    b = open(path, "rb").read(); r = R(b, names)
    magic = b[:4]
    if magic == b"PTCH": r.p = 16
    assert b[r.p:r.p + 4] == b"PROP", b[r.p:r.p + 4]; r.p += 4
    ver = r.take("I")
    if ver >= 2:
        for _ in range(r.take("I")): r.string()
    cnt = r.take("I"); types = [r.take("I") for _ in range(cnt)]
    out = []
    for ty in types:
        ln = r.take("I"); end = r.p + ln
        key = r.take("I"); fc = r.take("H")
        try:
            fields = dict(r.field() for _ in range(fc))
        except Exception as e:
            fields = {"__error": str(e)}
        r.p = end
        out.append((r.name(key), r.name(ty), fields))
    return out


def dump(v, ind=0):
    pad = "  " * ind
    if isinstance(v, dict):
        return "\n".join(f"{pad}{k}: " + (("\n" + dump(x, ind + 1)) if isinstance(x, (dict, list)) and x else str(x)) for k, x in v.items())
    if isinstance(v, list):
        return "\n".join(f"{pad}- " + (("\n" + dump(x, ind + 1)) if isinstance(x, (dict, list)) and x else str(x)) for x in v)
    return pad + str(v)


if __name__ == "__main__":
    names = load_hashes(sys.argv[2])
    ents = parse(sys.argv[1], names)
    flt = sys.argv[4].lower() if len(sys.argv) > 4 else ""
    with open(sys.argv[3], "w", encoding="utf-8") as f:
        n = 0
        for key, ty, fields in ents:
            text = dump(fields)
            if flt and flt not in key.lower() and flt not in text.lower(): continue
            f.write(f"=== {key}  [{ty}]\n{text}\n\n"); n += 1
    print("entries", len(ents), "written", n)
