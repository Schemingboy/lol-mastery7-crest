"""Summarize a VfxSystemDefinitionData into an emitter timeline (values copied verbatim).
python vfxtimeline.py <bin> <hashdir> <out.md> <entry-substring>"""
import sys, os, json
sys.path.insert(0, os.path.dirname(__file__)); import binread as B
names = B.load_hashes(sys.argv[2]); ents = B.parse(sys.argv[1], names)
key, ty, f = next(e for e in ents if sys.argv[4].lower() in e[0].lower())
def val(x):
    if isinstance(x, dict):
        if "constantValue" in x and "dynamics" not in x: return x["constantValue"]
        d = x.get("dynamics")
        if d:
            parts = [f"{t}→{v}" for t, v in zip(d.get("times", []), d.get("values", []))]
            if d.get("mProbabilityTables") or any("Probability" in str(v) for v in d.values()):
                parts.append("(+random tables)")
            return ("const " + str(x["constantValue"]) + "; " if "constantValue" in x else "") + "curve[" + ", ".join(parts) + "]"
        return {k: val(v) for k, v in x.items() if k != "__class"}
    if isinstance(x, list): return [val(v) for v in x]
    return x
rows = []
for kind in ("complexEmitterDefinitionData", "simpleEmitterDefinitionData"):
    for e in f.get(kind) or []:
        start = float(e.get("timeBeforeFirstEmission", 0)); life = e.get("lifetime")
        rows.append((start, e))
rows.sort(key=lambda r: r[0])
L = [f"# {key}", "", f"Source: 14.9 `{os.path.basename(sys.argv[1])}`, decoded by tools/extract/binread.py. Values copied verbatim. Time unit: seconds.", "",
     "| start | emitter lifetime | particle life | emitter | texture | blend | key fields |", "|---|---|---|---|---|---|---|"]
for start, e in rows:
    tex = str(e.get("texture", "")).split("/")[-1].strip("'")
    mesh = e.get("primitive", {}).get("mMesh", {}).get("mMeshName") if isinstance(e.get("primitive"), dict) else None
    if mesh: tex += " + mesh " + mesh.split("/")[-1].strip("'")
    keyf = {k: val(v) for k, v in e.items() if k not in ("__class", "emitterName", "texture", "timeBeforeFirstEmission", "lifetime", "particleLifetime", "blendMode", "primitive", "bindWeight", "FlexShapeDefinition", "pass", "importance", "texDiv", "frameRate", "numFrames", "startFrame")}
    if e.get("numFrames"): keyf["flipbook"] = f'{e.get("numFrames")}f@{e.get("frameRate")}fps div{e.get("texDiv")}'
    L.append(f'| {start:g} | {e.get("lifetime", "-")} | {val(e.get("particleLifetime"))} | {str(e.get("emitterName")).strip(chr(39))} | {tex} | {e.get("blendMode", "-")} | {json.dumps(keyf, ensure_ascii=False)} |')
L += ["", "System-level fields:", "", "```", json.dumps({k: val(v) for k, v in f.items() if not k.endswith("EmitterDefinitionData")}, indent=1, ensure_ascii=False), "```"]
open(sys.argv[3], "w", encoding="utf-8").write("\n".join(L)); print(len(rows), "emitters")
