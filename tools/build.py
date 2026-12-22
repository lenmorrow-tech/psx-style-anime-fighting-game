#!/usr/bin/env python3
"""Concatenate vendor three.js + src/*.js into one self-contained HTML file."""
import glob, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
extra = sys.argv[1:]  # optional extra js files (debug harness)
# three.js r159 comes from npm (`npm install`); a vendor/ copy is used if present
THREE_PATHS = [os.path.join(ROOT, 'node_modules/three/build/three.min.js'), os.path.join(ROOT, 'vendor/three.min.js')]
three_path = next((p for p in THREE_PATHS if os.path.exists(p)), None)
if not three_path:
    sys.exit('three.min.js not found: run `npm install` first')
three = open(three_path).read()
# drop the r159 UMD deprecation warning
three = three.replace('console.warn(\'Scripts "build/three.js" and "build/three.min.js" are deprecated with r150+, and will be removed with r160. Please use ES Modules or alternatives: https://threejs.org/docs/index.html#manual/en/introduction/Installation\'),', 'void 0,', 1)
srcs = sorted(glob.glob(os.path.join(ROOT, 'src/*.js'))) + extra
game = '\n'.join(f'/* ==== {os.path.basename(p)} ==== */\n' + open(p).read() for p in srcs)
tpl = open(os.path.join(ROOT, 'src/template.html')).read()
html = tpl.replace('/*__THREE__*/', three).replace('/*__GAME__*/', game)
out = os.path.join(ROOT, 'dist', 'index.html' if not extra else 'debug.html')
os.makedirs(os.path.dirname(out), exist_ok=True)  # dist/ is not in a fresh clone
open(out, 'w').write(html)
print(out, len(html)//1024, 'KB')
