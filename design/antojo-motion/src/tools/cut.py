"""Cut the three real photos of "Tambien horneamos" at full resolution. No matting model.

uv run --no-project --python 3.12 --with numpy --with scipy --with pillow python -I cut.py [nuez mariposas donas]

- Outlines are smooth splines drawn by hand on the product itself (donas, mariposas).
- The nut cake stands on neutral black and neutral white, so its warmth (R-B) is the matte.
- Colour within a few pixels of the edge is taken from inside the product, so no grey fringe survives.
"""
import pathlib, sys
import numpy as np
from PIL import Image, ImageDraw, ImageOps
from scipy import ndimage as nd

ROOT = pathlib.Path(__file__).resolve().parents[2]
PHOTOS, OUT = ROOT / "fotos-originales", ROOT / "src/assets"


def photo(name, box, k=1):
    im = ImageOps.exif_transpose(Image.open(PHOTOS / name)).convert("RGB").crop(box)
    if k != 1:
        im = im.resize((im.width * k, im.height * k), Image.LANCZOS)
    return np.asarray(im).astype(float)


def ramp(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def spline(points, shape, k=1.0, off=(0, 0), aa=4):
    """Closed Catmull-Rom outline, filled and anti-aliased."""
    p = (np.array(points, float) - off) * k; out = []
    for i in range(len(p)):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % len(p)], p[(i + 2) % len(p)]
        for t in np.linspace(0, 1, 14, endpoint=False):
            out.append(tuple(aa * 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    m = Image.new("L", (shape[1] * aa, shape[0] * aa)); ImageDraw.Draw(m).polygon(out, fill=255)
    return np.asarray(m.resize((shape[1], shape[0]), Image.BOX)) / 255.0


def inset(a, px, soft, smooth=0.8):
    """Pull the edge inwards by px and give it a soft, even width."""
    d = nd.distance_transform_edt(a > 0.5)
    return ramp(nd.gaussian_filter(d, smooth), px, px + soft)


def clean_edge(rgb, a, core):
    """Replace colour outside the core with the nearest colour from inside it."""
    i = nd.distance_transform_edt(~core, return_distances=False, return_indices=True)
    near = rgb[i[0], i[1]]
    near = np.stack([nd.gaussian_filter(near[..., c], 1.5) for c in range(3)], -1)
    w = nd.gaussian_filter(core.astype(float), 1.0)[..., None]
    return rgb * w + near * (1 - w)


def expose(rgb, gain):
    """Exposure only: same gain on the three channels, highlights rolled off."""
    x = rgb / 255 * gain
    return np.clip(np.where(x > 0.86, 0.86 + 0.14 * np.tanh((x - 0.86) / 0.14), x) * 255, 0, 255)


def save(name, rgb, a, width):
    im = Image.fromarray(np.dstack([rgb, a * 255]).round().clip(0, 255).astype("uint8"), "RGBA")
    im = im.crop(im.getchannel("A").point(lambda v: 255 * (v > 6)).getbbox())
    pre = np.asarray(im).astype(float); pre[..., :3] *= pre[..., 3:] / 255  # resize premultiplied: no dark fringe
    size = (width, round(im.height * width / im.width))
    ch = [Image.fromarray(pre[..., c].astype("float32")).resize(size, Image.LANCZOS) for c in range(4)]
    z = np.stack([np.asarray(c) for c in ch], -1).clip(0, 255); z[..., :3] = (z[..., :3] / np.maximum(z[..., 3:], 1) * 255).clip(0, 255)
    im = Image.fromarray(z.round().astype("uint8"), "RGBA"); im.save(OUT / f"{name}.webp", quality=88, method=6, exact=False)
    print(name, im.size, (OUT / f"{name}.webp").stat().st_size // 1024, "KB")


def nuez():
    x = photo("p5.jpg", (0, 1300, 3024, 3640)); w = nd.gaussian_filter(x[..., 0] - x[..., 2], 1.0)
    y = np.arange(x.shape[0])[:, None]; on_board = ramp(y, 1130, 1260)
    m = np.maximum(ramp(w, 34, 56), ramp(w, 9, 20) * ramp(x.mean(2), 110, 140) * (1 - on_board))  # nuts, or pale cream
    # the chocolate against the wall is darker and less warm than the nuts
    for x0, y0, x1, y1 in ((490, 260, 860, 700), (900, 110, 1320, 540), (1560, 40, 2030, 540), (2130, 150, 2560, 660)):
        m[y0:y1, x0:x1] = ramp(w, 9, 20)[y0:y1, x0:x1]
    m[1500:, 2480:] = ramp(w, 62, 90)[1500:, 2480:]  # right foot: the cake's warm shadow falls on the board
    lab, _ = nd.label(m > 0.5); main = lab == np.bincount(lab.ravel())[1:].argmax() + 1  # drop loose crumbs on the board
    solid = nd.binary_fill_holes(nd.binary_closing(np.pad(main, 20), iterations=5))[20:-20, 20:-20]
    backdrop = (x.max(2) < 70) & (w < 14) & (on_board < 0.5)  # black wall seen between the nuts
    lab, _ = nd.label(backdrop | ~solid); outside = lab == lab[0, 0]
    solid = nd.binary_opening(solid & ~outside, iterations=3)
    lab, _ = nd.label(solid); solid = lab == np.bincount(lab.ravel())[1:].argmax() + 1
    a = inset(solid, 1.5, 3.0)
    save("nuez", expose(clean_edge(x, a, nd.binary_erosion(solid, iterations=5)), 1.06), a, 1500)


CAKE = [(50, 798), (43, 813), (43, 837), (41, 857), (46, 870), (43, 883), (41, 900), (49, 916), (43, 928), (42, 943), (52, 962),
        (45, 975), (46, 992), (55, 1008), (48, 1020), (52, 1040), (58, 1053), (54, 1065), (57, 1083), (61, 1095), (56, 1108), (56, 1122),
        (58, 1137), (56, 1147), (54, 1168), (42, 1192), (44, 1210), (52, 1222), (27, 1224), (16, 1235), (13, 1255), (15, 1275), (23, 1292),
        (38, 1305), (52, 1304), (54, 1320), (62, 1337), (72, 1351), (65, 1372), (66, 1384), (78, 1391), (89, 1381), (97, 1366), (104, 1350),
        (125, 1355), (140, 1370), (160, 1382), (180, 1390), (225, 1401), (275, 1412), (325, 1420), (400, 1429), (470, 1433), (530, 1433),
        (600, 1429), (693, 1419), (787, 1403), (867, 1383), (947, 1359), (1013, 1335), (1055, 1314), (1078, 1296), (1089, 1270), (1094, 1233),
        (1099, 1190), (1113, 1167), (1114, 1155), (1105, 1128), (1106, 1089), (1111, 1042), (1120, 999), (1127, 974), (1129, 938), (1124, 912),
        (1121, 884), (1130, 888), (1145, 901), (1159, 902), (1183, 913), (1180, 901), (1165, 876), (1145, 851), (1128, 838), (1128, 826),
        (1122, 815), (1124, 801), (1117, 792), (1119, 765), (1120, 732), (1117, 714), (1109, 717), (1097, 727), (1091, 736), (1080, 730),
        (1074, 742), (1076, 776), (1058, 776), (1010, 772), (974, 769), (972, 747), (961, 733), (947, 735), (932, 749), (914, 762), (890, 763),
        (850, 756), (750, 748), (600, 745), (500, 749), (400, 754), (267, 760), (157, 768), (107, 779), (67, 788)]


def mariposas():
    k = 2; x = photo("p8.jpg", (0, 230, 1200, 1460), k)
    body = spline(CAKE, x.shape[:2], k, (0, 230)) > 0.5; a = inset(body, 1.8, 2.6, 2.0)
    c = nd.gaussian_filter(x[..., 0] - x[..., 2], 1.0); yy, xx = np.mgrid[:x.shape[0], :x.shape[1]] / k
    sign = ramp(c, 34, 62) * ((yy + 230 < 752) & (xx > 325) & (xx < 945))  # gold lettering against a grey wall
    lab, _ = nd.label(sign > 0.5); size = np.bincount(lab.ravel()); sign *= nd.binary_dilation(np.isin(lab, np.where(size > 800)[0][1:]), iterations=3)
    core = nd.binary_erosion(body, iterations=5) | nd.binary_erosion(sign > 0.95, iterations=1)
    al = np.maximum(a, sign)
    save("mariposas", expose(clean_edge(x, al, core), 1.10), al, 1200)


DONUTS = {  # drawn on the photo at 3x, origin (290, 80)
    "blanca": [(450, 190), (460, 162), (484, 160), (492, 178), (510, 150), (512, 118), (530, 103), (546, 112), (560, 92), (562, 72),
               (580, 62), (592, 76), (612, 78), (630, 66), (634, 48), (650, 44), (664, 54), (675, 60), (720, 53), (800, 56), (880, 75),
               (940, 105), (1000, 150), (1045, 205), (1075, 265), (1083, 330), (1075, 400), (1055, 440), (1040, 480), (1005, 520), (990, 555), (965, 560),
               (930, 575), (880, 595), (830, 605), (790, 605), (700, 590), (600, 420), (450, 340), (434, 318), (438, 280), (447, 240), (462, 212)],
    "uno": [(1050, 470), (1055, 420), (1075, 380), (1110, 350), (1150, 320), (1200, 322), (1250, 305), (1290, 300), (1283, 290), (1290, 258), (1330, 253),
            (1440, 253), (1466, 265), (1455, 325), (1500, 350), (1560, 385), (1615, 440), (1655, 500), (1672, 565), (1662, 620), (1632, 668), (1600, 690),
            (1590, 735), (1560, 778), (1500, 806), (1440, 813), (1400, 800), (1300, 700), (1130, 610), (1060, 585), (1025, 560), (1018, 510), (1045, 490)],
    "azul": [(52, 610), (60, 560), (85, 510), (130, 455), (135, 425), (180, 395), (235, 375), (290, 362), (345, 350), (400, 332), (432, 340), (470, 345),
             (520, 350), (560, 352), (600, 385), (650, 425), (690, 432), (735, 470), (752, 500), (785, 522), (803, 550), (790, 580), (797, 622), (775, 640),
             (768, 690), (768, 735), (755, 775), (735, 815), (715, 850), (690, 900), (650, 925), (600, 945), (520, 970), (440, 980), (360, 972), (280, 948),
             (210, 915), (160, 880), (130, 850), (100, 842), (88, 800), (78, 745), (60, 690), (50, 650)],
    "oreo": [(672, 845), (690, 845), (712, 862), (715, 830), (735, 780), (770, 730), (800, 690), (850, 650), (900, 625), (960, 605), (1010, 588), (1060, 590),
             (1110, 610), (1180, 630), (1250, 660), (1320, 710), (1370, 765), (1410, 830), (1435, 900), (1440, 970), (1438, 1030), (1425, 1080), (1395, 1130),
             (1350, 1190), (1290, 1235), (1220, 1262), (1140, 1272), (1060, 1268), (985, 1252), (910, 1218), (850, 1172), (805, 1128), (768, 1096), (730, 1085),
             (715, 1030), (705, 970), (680, 935), (672, 890)]}


def donas():
    x = photo("b2b-gallery-individual.webp", (290, 80, 870, 520), 3)
    solid = np.max([spline(p, x.shape[:2]) for p in DONUTS.values()], 0) > 0.5
    a = inset(solid, 3.8, 3.4, 3.0)
    save("donas", expose(clean_edge(x, a, nd.binary_erosion(solid, iterations=8)), 1.10), a, 1200)


for job in sys.argv[1:] or ["nuez", "mariposas", "donas"]:
    {"nuez": nuez, "mariposas": mariposas, "donas": donas}[job]()
