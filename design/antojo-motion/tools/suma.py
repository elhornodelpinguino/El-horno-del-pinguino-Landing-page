"""Adds the light renders in linear space, the way the page does. Usage: suma.py <render dir> <out.jpg>"""
import sys, json, numpy as np
from PIL import Image
from pathlib import Path
d = Path(sys.argv[1]); m = json.loads((d / "meta.json").read_text()); x0 = m["base"][0][0]
L = lambda n: (np.asarray(Image.open(d / f"{n}.png").convert("RGB"), np.float32) / 255) ** 2.2
b = np.concatenate([L(f"base{i}") for i in range(len(m["base"]))], 1); px = b.shape[0]
for n, (a, w) in m["luz"].items():
    l = L(n); i = round((a - x0) * px); i = min(i, b.shape[1] - l.shape[1]); b[:, i:i + l.shape[1]] += l
b = 1 - np.exp(-1.5 * b); im = Image.fromarray((np.clip(b, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
h = im.width // 2; o = Image.new("RGB", (h, px * 2)); o.paste(im.crop((0, 0, h, px))); o.paste(im.crop((h, 0, 2 * h, px)), (0, px)); o.save(sys.argv[2], quality=88)
