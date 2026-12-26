"""Moving pieces cut from our own cut-out photos: four donuts, one butterfly, the topper and the cake below it.
uv run --no-project --with opencv-python-headless --with pillow --with numpy python tools/piezas04.py"""
import pathlib
import cv2, numpy as np
from PIL import Image
A = pathlib.Path(__file__).resolve().parent.parent / "04-antojo/assets"
load = lambda n: np.array(Image.open(A / f"{n}.webp").convert("RGBA"))
def save(name, im, q=86):
    Image.fromarray(im).save(A / f"{name}.webp", quality=q, method=6); print(name, im.shape[1], im.shape[0])

# donuts: watershed from one seed per donut, whole-frame pieces so they stack without offsets
im = load("donas"); h, w = im.shape[:2]; a = im[..., 3]
seeds = {"lazo": (265, 451, 205, 170), "perlas": (560, 185, 175, 120), "oreo": (757, 668, 215, 185), "uno": (985, 372, 150, 130)}
m = np.zeros((h, w), np.int32); m[a < 8] = 9
for i, (x, y, rx, ry) in enumerate(seeds.values(), 1):
    e = np.zeros((h, w), np.uint8); cv2.ellipse(e, (x, y), (rx, ry), 0, 0, 360, 1, -1); m[(e > 0) & (a > 200) & (m == 0)] = i
# corners where two glazes share a colour
for i, pts in ((3, [(735, 420), (800, 428), (880, 460), (948, 506), (972, 545), (800, 570), (700, 480)]), (3, [(462, 588), (480, 588), (484, 630), (466, 628)]),
               (1, [(462, 312), (520, 330), (546, 400), (520, 426), (470, 370)]), (2, [(290, 168), (312, 176), (334, 200), (326, 212), (294, 212)]), (2, [(556, 372), (604, 384), (590, 398), (552, 394)])):
    e = np.zeros((h, w), np.uint8); cv2.fillPoly(e, [np.array(pts)], 1); m[(e > 0) & (a > 60)] = i
cv2.watershed(cv2.bilateralFilter(im[..., :3][..., ::-1].copy(), 9, 60, 9), m)
own = np.zeros((h, w), np.int32); best = np.full((h, w), 1e9, np.float32)
for i in range(1, 5):
    d = cv2.distanceTransform((m != i).astype(np.uint8), cv2.DIST_L2, 5); own[d < best] = i; best = np.minimum(best, d)
view = im[..., :3] // 2
for i, n in enumerate(seeds, 1):
    k = cv2.GaussianBlur(cv2.dilate((own == i).astype(np.uint8), np.ones((7, 7))).astype(np.float32), (0, 0), 1.1); p = im.copy(); p[..., 3] = (a * k).astype(np.uint8); save("dona-" + n, p)
    view[own == i] += np.array([(120, 0, 0), (0, 120, 0), (0, 0, 120), (110, 110, 0)][i - 1], np.uint8)
view[a < 8] = 0; Image.fromarray(view).save("/tmp/h4/ws.png")

# butterfly: the largest one, by its paper outline
im = load("mariposas"); x0, y0, x1, y1 = 480, 640, 750, 965; c = im[y0:y1, x0:x1]; g = np.full(c.shape[:2], cv2.GC_PR_BGD, np.uint8)
hsv = cv2.cvtColor(c[..., :3], cv2.COLOR_RGB2HSV); hue, sat = hsv[..., 0].astype(int), hsv[..., 1]
g[((hue < 14) | (hue > 172)) & (sat > 50)] = cv2.GC_FGD; g[(hue > 135) & (hue < 165) & (sat > 45)] = cv2.GC_BGD; g[:4] = g[-4:] = cv2.GC_BGD; g[:, :4] = g[:, -4:] = cv2.GC_BGD
for pts in ([(0, 103), (24, 103), (62, 146), (90, 152), (60, 160), (12, 188), (0, 188)], [(270, 95), (236, 95), (200, 125), (150, 150), (165, 165), (200, 185), (270, 185)]):
    cv2.fillPoly(g, [np.array(pts)], cv2.GC_BGD)
cv2.grabCut(c[..., 2::-1].copy(), g, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
k = ((g == 1) | (g == 3)).astype(np.uint8); k = cv2.morphologyEx(k, cv2.MORPH_CLOSE, np.ones((5, 5))); n, lab, st, _ = cv2.connectedComponentsWithStats(k); k = (lab == 1 + st[1:, 4].argmax()).astype(np.uint8)
p = c.copy(); p[..., 3] = (cv2.GaussianBlur(k.astype(np.float32), (0, 0), 1) * 255).astype(np.uint8); save("mariposa", p, 90)
