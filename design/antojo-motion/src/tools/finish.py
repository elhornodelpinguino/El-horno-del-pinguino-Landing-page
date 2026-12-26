"""Export the 3D flavours, their shared contact shadow and the whole real photos.

python3 -I finish.py <folder with frutos.png maracuya.png oreo.png sombra.png from 3d/sabores.py>
"""
import pathlib, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT, SRC = ROOT / "src/assets", pathlib.Path(sys.argv[1])
BOX = (170, 40, 1860, 1340)  # same crop for the three: same scale, same base line
SIZE = (1500, round(1500 * 1300 / 1690))


def save(name, im, q):
    im.save(OUT / f"{name}.webp", quality=q, method=6); print(name, im.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


for n in ("frutos", "maracuya", "oreo"):
    save(n, Image.open(SRC / f"{n}.png").convert("RGBa").crop(BOX).resize(SIZE, Image.LANCZOS).convert("RGBA"), 84)

# Shadow: whole render frame at low size, faded towards the borders. The page tints it with each flavour's own shade.
a = Image.open(SRC / "sombra.png").getchannel("A").resize((500, 340), Image.LANCZOS)
fade = Image.new("L", a.size); ImageDraw.Draw(fade).rounded_rectangle((38, 38, 462, 316), 90, fill=255)
a = ImageChops.multiply(a, fade.filter(ImageFilter.GaussianBlur(17)))
s = Image.new("RGBA", a.size, (0, 0, 0, 0)); s.putalpha(a); save("sombra", s, 80)

# Real products, whole and in their container (exposure only)
for n, f, box in (("foto-frutos", "p2.jpg", (0, 1500, 3024, 3920)), ("foto-maracuya", "p1.jpg", (0, 460, 914, 1191)), ("foto-oreo", "p3.jpg", (75, 0, 1179, 883))):
    im = ImageOps.exif_transpose(Image.open(ROOT / "fotos-originales" / f)).convert("RGB").crop(box)
    im = ImageOps.autocontrast(im, cutoff=(0, 1), preserve_tone=True)
    save(n, im.resize((800, 640), Image.LANCZOS), 80)
