"""Build the offline HTML from demo sources using only the Python standard library."""
from pathlib import Path
import base64, json, re, mimetypes
ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / 'demo'

def text(path):
    return path.read_text(encoding='utf-8-sig')

def encoded(value):
    return base64.b64encode(value.encode('utf-8')).decode('ascii')

assets = json.loads(text(DEMO / 'assets.js').split('=', 1)[1].strip().rstrip(';'))
for name, relative in assets.items():
    path = (DEMO / relative).resolve()
    mime = mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
    assets[name] = 'data:' + mime + ';base64,' + base64.b64encode(path.read_bytes()).decode('ascii')

modules = {}
for path in DEMO.rglob('*.js'):
    name = path.relative_to(DEMO).as_posix()
    source = text(path)
    if name == 'assets.js':
        source = 'export const assets = ' + json.dumps(assets, separators=(',', ':')) + ';'
    modules[name] = encoded(source)
# Rewrite only relative static module specifiers. Every module is decoded as UTF-8,
# avoiding the BOM corruption caused by treating atob output as JavaScript text.
bootstrap = '''const packed = PACKED;
const urls = new Map();
function resolve(base, relative) {
  const parts = base.split('/'); parts.pop();
  for (const part of relative.split('/')) {
    if (part === '..') parts.pop(); else if (part !== '.') parts.push(part);
  }
  return parts.join('/');
}
function moduleUrl(name) {
  if (urls.has(name)) return urls.get(name);
  let source = new TextDecoder().decode(Uint8Array.from(atob(packed[name]), c => c.charCodeAt(0)));
  source = source.replace(/(from\\s*|import\\s*)(["'])(\\.{1,2}\\/[^"']+)\\2/g,
    (_, prefix, quote, relative) => prefix + JSON.stringify(moduleUrl(resolve(name, relative))));
  const url = URL.createObjectURL(new Blob([source], {type:'text/javascript'}));
  urls.set(name, url); return url;
}
await import(moduleUrl('app.js'));
'''.replace('PACKED', json.dumps(modules, separators=(',', ':')).replace(chr(108), chr(92) + 'u006c'))
shell = text(DEMO / 'index.html')
shell = shell.replace('<script type="module" src="./app.js"></script>', '<script type="module">\n' + bootstrap + '</script>')
output = ROOT / '打开看狗牌.html'
output.write_text(shell, encoding='utf-8')
assert output.stat().st_size < 50_000_000
print(f'Built {output.name}: {output.stat().st_size:,} bytes')
