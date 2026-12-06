"""Update static asset hashes, then derive the offline release from its contents."""
from pathlib import Path
import hashlib
import json
import re

root = Path(__file__).resolve().parent.parent
def hash_file(name):
    return hashlib.sha256((root / name).read_bytes()).hexdigest()

app = root / 'app.js'
app.write_text(re.sub(r'map-view.js\?v=[\w.-]+', 'map-view.js?v=' + hash_file('map-view.js')[:10], app.read_text()))
index = root / 'index.html'
html = re.sub(r'(?<=\./)([\w./-]+\.(?:js|css|svg))\?v=[\w.-]+', lambda m: m[1] + '?v=' + hash_file(m[1])[:10], index.read_text())
index.write_text(html)
files = ['index.html', 'offline.html', 'manifest.webmanifest', 'assets/favicon.svg',
         'assets/app-192.png', 'assets/app-512.png', 'assets/apple-touch.png']
references = list(dict.fromkeys(re.findall(r'(?:src|href|data-sprite)="\./([^"]+\?v=[a-f0-9]+)(?:#[^"]*)?"', html)))
art = [path for path in references if path.startswith('assets/christmas/')] + ['assets/lakeside.webp', 'assets/fonts/HandbookBrush.woff', 'assets/fonts/HandbookScript.woff']
files += [path for path in references if path not in art]
version = hashlib.sha256(''.join(hash_file(f.split('?')[0]) for f in files + art).encode()).hexdigest()[:12]
worker = root / 'sw.js'
source = re.sub(r"const RELEASE = '[^']*';", f"const RELEASE = '{version}';", worker.read_text())
source = re.sub(r'const ART = \[.*?\];', 'const ART = ' + json.dumps(art, indent=2) + ';', source, flags=re.S)
worker.write_text(re.sub(r'const SHELL = \[.*?\];', 'const SHELL = ' + json.dumps(files, indent=2) + ';', source, flags=re.S))
