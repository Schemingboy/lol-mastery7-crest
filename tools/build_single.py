"""Build the standalone offline HTML player from demo sources (Python stdlib only)."""

import base64
import json
import mimetypes
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / "demo"
OUTPUT = ROOT / "打开看狗牌.html"
ENTRY_MODULE = "main.js"
MAX_OUTPUT_BYTES = 50_000_000


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8-sig")


def encode_utf8_b64(value: str) -> str:
    return base64.b64encode(value.encode("utf-8")).decode("ascii")


def inline_assets() -> dict[str, str]:
    manifest_src = read_text(DEMO / "assets.js")
    raw = json.loads(manifest_src.split("=", 1)[1].strip().rstrip(";"))
    inlined: dict[str, str] = {}
    for name, relative in raw.items():
        path = (DEMO / relative).resolve()
        mime = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        data_b64 = base64.b64encode(path.read_bytes()).decode("ascii")
        inlined[name] = f"data:{mime};base64,{data_b64}"
    return inlined


def collect_modules(inlined_assets: dict[str, str]) -> dict[str, str]:
    modules: dict[str, str] = {}
    for path in sorted(DEMO.rglob("*.js")):
        name = path.relative_to(DEMO).as_posix()
        source = read_text(path)
        if name == "assets.js":
            source = "export const assets = " + json.dumps(inlined_assets, separators=(",", ":")) + ";\n"
        modules[name] = encode_utf8_b64(source)
    return modules


def build_bootstrap(modules: dict[str, str]) -> str:
    packed = json.dumps(modules, separators=(",", ":")).replace("<", "\\u003c")
    return (
        f"const packed = {packed};\n"
        "const urls = new Map();\n"
        "function resolve(base, relative) {\n"
        "  const parts = base.split('/');\n"
        "  parts.pop();\n"
        "  for (const part of relative.split('/')) {\n"
        "    if (part === '..') parts.pop();\n"
        "    else if (part !== '.') parts.push(part);\n"
        "  }\n"
        "  return parts.join('/');\n"
        "}\n"
        "function moduleUrl(name) {\n"
        "  if (urls.has(name)) return urls.get(name);\n"
        "  const bytes = Uint8Array.from(atob(packed[name]), (c) => c.charCodeAt(0));\n"
        "  let source = new TextDecoder().decode(bytes);\n"
        "  source = source.replace(/(from\\s*|import\\s*)([\"'])(\\.{1,2}\\/[^\"']+)\\2/g,\n"
        "    (_, prefix, _q, relative) => prefix + JSON.stringify(moduleUrl(resolve(name, relative))));\n"
        "  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));\n"
        "  urls.set(name, url);\n"
        "  return url;\n"
        "}\n"
        f"await import(moduleUrl({json.dumps(ENTRY_MODULE)}));\n"
    )


def build() -> Path:
    inlined_assets = inline_assets()
    modules = collect_modules(inlined_assets)
    styles = read_text(DEMO / "styles.css").strip()
    shell = read_text(DEMO / "index.html")

    style_link = '<link rel="stylesheet" href="./styles.css">'
    script_tag = f'<script type="module" src="./{ENTRY_MODULE}"></script>'
    assert style_link in shell, f"Missing stylesheet link in {DEMO / 'index.html'}"
    assert script_tag in shell, f"Missing module script tag in {DEMO / 'index.html'}"

    shell = shell.replace(style_link, f"<style>\n{styles}\n  </style>", 1)
    shell = shell.replace(script_tag, f"<script type=\"module\">\n{build_bootstrap(modules)}</script>", 1)

    OUTPUT.write_text(shell, encoding="utf-8")
    size = OUTPUT.stat().st_size
    assert size < MAX_OUTPUT_BYTES, f"Output too large: {size:,} bytes"
    print(f"Built {OUTPUT.name}: {size:,} bytes ({len(modules)} modules, {len(inlined_assets)} assets)")
    return OUTPUT


if __name__ == "__main__":
    build()
