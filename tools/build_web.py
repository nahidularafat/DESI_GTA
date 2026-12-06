"""Builds the website into dist/ (what `firebase deploy` uploads), small and fast to download.

    python tools/build_web.py

- index.html: Tailwind is pre-built into one small CSS file (instead of the 450 KB Tailwind
  engine running in every browser), the loading poster becomes a small WebP.
- Only the files the website really uses are copied (no billboard pictures, no app splash).
- dist/privacy.html is copied from tools/web/privacy.html.
Needs Node.js (npx downloads Tailwind 3.4.16 the first time) and Python Pillow.
"""
import hashlib, os, re, shutil, subprocess, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets')
DIST = os.path.join(ROOT, 'dist')
OUT = os.path.join(DIST, 'assets')
WEB = os.path.join(ROOT, 'tools', 'web')


def sh(cmd):
    print('>', cmd)
    subprocess.run(cmd, shell=True, check=True, cwd=ROOT)


# 1. fresh dist/assets (privacy.html and other top-level pages stay)
shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(os.path.join(OUT, 'lib'))

# 2. Tailwind: only the classes the game uses
css_tmp = os.path.join(WEB, 'tw.out.css')
sh(f'npx -y tailwindcss@3.4.16 -c "{os.path.join(WEB, "tailwind.config.js")}" -i "{os.path.join(WEB, "tw.in.css")}" -o "{css_tmp}" --minify')
css = open(css_tmp, 'rb').read()
os.remove(css_tmp)
css_name = 'tw.' + hashlib.sha1(css).hexdigest()[:10] + '.css'   # new name on every change → safe to cache for a year
open(os.path.join(OUT, 'lib', css_name), 'wb').write(css)

# 3. pictures
poster = Image.open(os.path.join(SRC, 'loading.jpg')).convert('RGB')
p = poster.copy(); p.thumbnail((1600, 1600))
p.save(os.path.join(OUT, 'loading.webp'), 'WEBP', quality=58, method=6)
# link preview picture for Facebook / WhatsApp (1200×630)
w, h = poster.size; th = int(w * 630 / 1200)
og = poster.crop((0, max(0, (h - th) // 2), w, max(0, (h - th) // 2) + th)).resize((1200, 630), Image.LANCZOS)
og.save(os.path.join(OUT, 'og.jpg'), 'JPEG', quality=70, optimize=True, progressive=True)

# 4. files used as they are
shutil.copy2(os.path.join(SRC, 'lib', 'three.min.js'), os.path.join(OUT, 'lib'))
shutil.copytree(os.path.join(SRC, 'fonts'), os.path.join(OUT, 'fonts'))
for f in ['content.js', 'ajj_shonibar.mp3']:
    shutil.copy2(os.path.join(SRC, f), OUT)
for d in ['voices', 'ads']:
    if os.path.isdir(os.path.join(SRC, d)) and os.listdir(os.path.join(SRC, d)):
        shutil.copytree(os.path.join(SRC, d), os.path.join(OUT, d))

# pages kept in tools/web (privacy policy)
shutil.copy2(os.path.join(WEB, 'privacy.html'), os.path.join(DIST, 'privacy.html'))

# 5. index.html
html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
tw_tag = re.search(r'<script src="assets/lib/tailwind\.js"></script>[^\n]*', html)
if not tw_tag:
    sys.exit('tailwind <script> tag not found in index.html')
html = html.replace(tw_tag.group(0), f'<link rel="stylesheet" href="assets/lib/{css_name}">')
n = html.count('assets/loading.jpg')
html = html.replace('assets/loading.jpg', 'assets/loading.webp')
open(os.path.join(DIST, 'index.html'), 'w', encoding='utf-8', newline='').write(html)

total = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(DIST) for f in fs)
print(f'dist built: {total / 1e6:.2f} MB  (css {len(css) // 1024} KB, poster refs {n}, '
      f'loading.webp {os.path.getsize(os.path.join(OUT, "loading.webp")) // 1024} KB, og.jpg {os.path.getsize(os.path.join(OUT, "og.jpg")) // 1024} KB)')
