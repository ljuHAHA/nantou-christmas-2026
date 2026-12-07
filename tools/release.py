"""Update static asset hashes, then derive the offline release from its contents."""
from pathlib import Path
import hashlib
import json
import re

root = Path(__file__).resolve().parent.parent
def hash_file(name):
    return hashlib.sha256((root / name).read_bytes()).hexdigest()

design = root / 'design-system.css'
fonts = []
def font_url(match):
    path = match[1]
    url = path + '?v=' + hash_file(path)[:10]
    fonts.append(url)
    return './' + url

design.write_text(re.sub(r'\./(assets/fonts/[\w-]+\.woff2)(?:\?v=[a-f0-9]+)?', font_url, design.read_text()))
app = root / 'app.js'
app.write_text(re.sub(r'map-view.js\?v=[\w.-]+', 'map-view.js?v=' + hash_file('map-view.js')[:10], app.read_text()))
def version_page(path):
    html = re.sub(r'(?<=\./)([\w./-]+\.(?:js|css|svg))\?v=[\w.-]+',
                  lambda m: m[1] + '?v=' + hash_file(m[1])[:10], path.read_text())
    path.write_text(html)
    return html

html = version_page(root / 'index.html')
version_page(root / 'offline.html')
files = ['index.html', 'offline.html', 'manifest.webmanifest', 'assets/favicon.svg',
         'assets/app-192.png', 'assets/app-512.png', 'assets/apple-touch.png']
references = list(dict.fromkeys(re.findall(r'(?:src|href|data-sprite)="\./([^"]+\?v=[a-f0-9]+)(?:#[^"]*)?"', html)))
art = [path for path in references if path.startswith('assets/christmas/')] + ['assets/lakeside.webp']
art += fonts
art += [p.relative_to(root).as_posix() for p in sorted((root / 'assets/guide').rglob('*.webp'))]
files += [path for path in references if path not in art]
rental_photos = [p.relative_to(root).as_posix() for p in sorted((root / 'assets/guide').glob('rental-*/*')) if p.is_file()]
art = [path for path in art if path not in rental_photos]
menu_files = [p.relative_to(root).as_posix() for p in sorted((root / 'assets/menus').rglob('*')) if p.is_file()]
version = hashlib.sha256(''.join(hash_file(f.split('?')[0]) for f in files + art + menu_files + rental_photos).encode()).hexdigest()[:12]
worker = root / 'sw.js'
source = re.sub(r"const RELEASE = '[^']*';", f"const RELEASE = '{version}';", worker.read_text())
source = re.sub(r'const ART = \[.*?\];', 'const ART = ' + json.dumps(art, indent=2) + ';', source, flags=re.S)
worker.write_text(re.sub(r'const SHELL = \[.*?\];', 'const SHELL = ' + json.dumps(files, indent=2) + ';', source, flags=re.S))
