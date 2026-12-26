#!/bin/sh
# Renders both facades and writes the WebP layers. Usage: tools/fachada.sh <scratch dir> [samples]
set -e; cd "$(dirname "$0")/.."; T=$1; export TMPDIR="$T"; N=${2:-140}
for v in ${ONLY:-d:1200 m:1500}; do v=$(echo $v | tr : " "); set -- $v; choom -n 1000 -- blender -b --python-exit-code 1 -P 3d/fachada.py -- $1 $2 $N "$T/$1" >"$T/$1.log" 2>&1; done
uv run -q --no-project --with pillow python - "$T" <<'P'
import json, sys
from PIL import Image
o = {}
for v in "dm":
    d = f"{sys.argv[1]}/{v}/"; o[v] = json.load(open(d + "meta.json"))
    for n in [f"base{i}" for i in range(len(o[v]["base"]))] + list(o[v]["luz"]): Image.open(d + n + ".png").convert("RGB").save(f"03-vitrina/fachada/{n}-{v}.webp", quality=80, method=6)
json.dump(o, open("03-vitrina/fachada/luces.json", "w"))
P
