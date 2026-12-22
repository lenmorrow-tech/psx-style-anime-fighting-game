#!/usr/bin/env python3
"""Zip the built game for HTML game sites (itch.io, Newgrounds, Game Jolt, Netlify Drop...).

The zip holds a single index.html at its root, which is what those sites look for.
Run `npm run package` (it builds first). Output: dist/concrete-kings-web.zip
"""
import os, sys, zipfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = os.path.join(ROOT, 'dist', 'index.html')
if not os.path.exists(src):
    sys.exit('dist/index.html not found: run `npm run build` first')
out = os.path.join(ROOT, 'dist', 'concrete-kings-web.zip')
info = zipfile.ZipInfo('index.html', date_time=(2026, 1, 1, 0, 0, 0))  # fixed date: same build, same zip
info.compress_type = zipfile.ZIP_DEFLATED
info.external_attr = 0o644 << 16
with zipfile.ZipFile(out, 'w') as z:
    z.writestr(info, open(src, 'rb').read(), compresslevel=9)
print(out, os.path.getsize(out) // 1024, 'KB')
