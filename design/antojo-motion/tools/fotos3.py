"""Whole photos for the shop windows, plus a depth map each. Usage: fotos3.py <depth.onnx>"""
import sys, pathlib, numpy as np, onnxruntime as ort
from PIL import Image, ImageOps, ImageFilter
D = pathlib.Path(__file__).resolve().parent.parent; O = D / "fotos-originales"; A = D / "03-vitrina/assets"
s = ort.InferenceSession(sys.argv[1], providers=["CPUExecutionProvider"])
# name: file, centre x, centre y, width (fractions of the photo width)
C = {"nuez": ("p5.jpg", .5, .80, 1), "frutos": ("p2.jpg", .5, .83, 1), "mariposas": ("p8.jpg", .5, .735, 1), "donas": ("b2b-product-minidonas.webp", .5, .375, 1)}
R = {"d": {"nuez": .62/.575, "frutos": .60/.575, "mariposas": .50/.575, "donas": .76/.575}, "m": {**dict.fromkeys(C, .41/.385), "mariposas": .41/.445}}
for k, (f, cx, cy, w) in C.items():
    im = ImageOps.exif_transpose(Image.open(O / f)).convert("RGB")
    small = im.resize((518, 518), Image.LANCZOS)
    a = (np.asarray(small, np.float32) / 255 - [.485, .456, .406]) / [.229, .224, .225]
    d = s.run(None, {s.get_inputs()[0].name: a.transpose(2, 0, 1)[None].astype(np.float32)})[0].squeeze()
    d = (d - d.min()) / (d.max() - d.min()); dep = Image.fromarray((d * 255).astype(np.uint8)).resize(im.size, Image.BICUBIC)
    for v in "dm":
        W = im.width * w; H = W / R[v][k]
        if H > im.height: H = im.height; W = H * R[v][k]
        x = min(max(cx * im.width - W / 2, 0), im.width - W); y = min(max(cy * im.width - H / 2, 0), im.height - H)
        px = 1100 if v == "d" else 900; size = (px, round(px / R[v][k])); box = (round(x), round(y), round(x + W), round(y + H))
        im.crop(box).resize(size, Image.LANCZOS).save(A / f"{k}-{v}.webp", quality=84, method=6)
        dep.crop(box).resize((size[0] // 3, size[1] // 3), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2)).save(A / f"{k}-{v}-z.webp", quality=88)
