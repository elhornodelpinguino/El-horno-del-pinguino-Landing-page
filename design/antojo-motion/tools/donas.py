"""Crops the renders of 3d/donas.py into public/home/mini-*.webp. python3 -I tools/donas.py <renders dir>"""
import sys
from pathlib import Path
from PIL import Image
to = Path(__file__).resolve().parents[3] / "public/home"
for name in ("rosa", "choco", "turquesa", "crema"):
    im = Image.open(Path(sys.argv[1]) / f"{name}.png")
    im = im.crop(im.getchannel("A").point(lambda v: 255 * (v > 8)).getbbox())
    im.resize((800, round(800 * im.height / im.width))).save(to / f"mini-{name}.webp", quality=88)
