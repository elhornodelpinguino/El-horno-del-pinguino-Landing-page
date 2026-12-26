#!/bin/bash
# PNG frames -> WebP with alpha: large and phone sizes
D=~/devwork/.projects/apps/horno-landing/design/antojo-motion/02-galleta/frames; mkdir -p $D/l $D/s
python3 -I - "$D" <<'P'
import glob,sys,os
from PIL import Image
for f in sorted(glob.glob('/tmp/horno-3d/hq/f*.png')):
    im=Image.open(f); n=os.path.basename(f)[:-4]
    im.save(f'{sys.argv[1]}/l/{n}.webp',quality=78,alpha_quality=85,method=4)
    im.resize((720,720),Image.LANCZOS).save(f'{sys.argv[1]}/s/{n}.webp',quality=74,alpha_quality=80,method=4)
P
du -sh $D/l $D/s
