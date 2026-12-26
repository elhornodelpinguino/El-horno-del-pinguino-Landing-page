"""The three mini cakes of option 01, one shoot: same camera, light and scale (Blender 4.5, Cycles).

Proportions and toppings follow fotos-originales/p2.jpg (frutos), p1.jpg (maracuya) and p3.jpg (oreo).
choom -n 1000 -- blender -b --factory-startup -P sabores.py -- --shot frutos --width 850 --samples 48 --out /tmp/x.png
Shots: frutos | maracuya | oreo | sombra (contact shadow only, shared by the three).
"""
import argparse, math, random, sys
from pathlib import Path
import bpy
from mathutils import Euler, Matrix, Vector, kdtree, noise

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import scene as S

HALF, CORNER, TOP = 1.0, 0.30, 0.80  # footprint and height measured on the photos: about 2.4 : 1
TURN = math.radians(34)              # a corner faces the camera, as in the photos


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mould(v, q):
    """The container leaves a wider top and soft vertical flutes on the sides."""
    o = Vector((v.x, v.y, 0)) * (0.075 * (v.z - 0.4))
    if q.z < 0.5:
        t = v.y if abs(q.x) > abs(q.y) else v.x
        side = smooth(0.80, 0.62, abs(t)) * smooth(0.0, 0.08, v.z) * smooth(TOP + 0.02, TOP - 0.16, v.z)
        o -= q * 0.040 * side * (0.5 - 0.5 * math.cos(2 * math.pi * t / 0.205)) ** 1.6
    return o


def edge_dist(x, y):
    """0 at the centre, 1 at the rounded square border."""
    return (abs(x / HALF) ** 5 + abs(y / HALF) ** 5) ** 0.2


# ---------- materials ----------
def recolor(m, lo, hi, rough=None):
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    e = b.inputs["Base Color"].links[0].from_node.color_ramp.elements
    e[0].color, e[1].color = (*lo, 1), (*hi, 1)
    if rough:
        b.inputs["Roughness"].default_value = rough
    return m


def mat_golden(name="golden"):
    m = recolor(S.mat_biscuit(name, 0.8, True), (0.56, 0.255, 0.068), (0.95, 0.60, 0.235))
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Subsurface Weight"].default_value = 0.12
    b.inputs["Subsurface Radius"].default_value = (1, 0.5, 0.2); b.inputs["Subsurface Scale"].default_value = 0.03
    return m


def mat_grain(name, stops, sss=0.15):
    """Loose crumbs: one flat tone per grain, so they read as sand and not as clods."""
    m, nt, b = S._nodes(name); info = nt.nodes.new("ShaderNodeObjectInfo")
    nt.links.new(S._ramp(nt, info.outputs["Random"], stops), b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.75; b.inputs["Subsurface Weight"].default_value = sss
    b.inputs["Subsurface Radius"].default_value = (1, 0.5, 0.2); b.inputs["Subsurface Scale"].default_value = 0.02
    return m


def mat_soft(name, color, rough=0.4, sss=0.35, radius=(1, 0.62, 0.36), scale=0.07):
    m = S.mat_cream(name); b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough
    b.inputs["Subsurface Weight"].default_value = sss; b.inputs["Subsurface Radius"].default_value = radius
    b.inputs["Subsurface Scale"].default_value = scale
    return m


def mat_glossy(name, stops, scale, rough=0.22, coat=1.0, sss=0.0, bump=(0.10, 0.02), detail=5.0):
    """Wet fruit or jelly: noise driven colour under a clear coat."""
    m, nt, b = S._nodes(name); co = S._coords(nt)
    n = S._tex(nt, "ShaderNodeTexNoise", Scale=scale, Detail=detail, Roughness=0.6); nt.links.new(co, n.inputs["Vector"])
    nt.links.new(S._ramp(nt, n.outputs[0], stops), b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough; b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.05; b.inputs["Subsurface Weight"].default_value = sss
    b.inputs["Subsurface Radius"].default_value = (1, 0.12, 0.08); b.inputs["Subsurface Scale"].default_value = 0.05
    f = S._tex(nt, "ShaderNodeTexNoise", Scale=scale * 3.0, Detail=3.0); nt.links.new(co, f.inputs["Vector"])
    S._bump(nt, b, [(f.outputs[0], *bump)])
    return m


def stain(m, attr, color):
    """Mix a wet jelly colour into a cream material where the vertex attribute says so."""
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    a = nt.nodes.new("ShaderNodeAttribute"); a.attribute_name = attr
    base = tuple(b.inputs["Base Color"].default_value)
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs[6].default_value = base; mix.inputs[7].default_value = (*color, 1)
    nt.links.new(a.outputs["Fac"], mix.inputs[0]); nt.links.new(mix.outputs[2], b.inputs["Base Color"])
    r = nt.nodes.new("ShaderNodeMath"); r.operation = "MULTIPLY_ADD"
    r.inputs[1].default_value = -0.24; r.inputs[2].default_value = b.inputs["Roughness"].default_value
    nt.links.new(a.outputs["Fac"], r.inputs[0]); nt.links.new(r.outputs[0], b.inputs["Roughness"])
    nt.links.new(a.outputs["Fac"], b.inputs["Coat Weight"])
    return m


# ---------- cake body ----------
def lumps(mat, count, seed, rough=1.0, flat=1.0, facets=0):
    """Granular crumbs; facets > 0 cuts them with random planes, like a snapped cookie."""
    out = []; rnd = random.Random(seed)
    for i in range(count):
        off = Vector((seed * 5.1 + i * 7.7, i * 2.3, 0))
        cuts = [(Vector([rnd.gauss(0, 1) for _ in range(3)]).normalized(), rnd.uniform(0.50, 0.85)) for _ in range(facets)]
        def disp(v):
            p = v + off
            for n, d in cuts:
                h = v.normalized().dot(n)
                if h * v.length > d:
                    v = v * (d / (h * v.length))
            k = 1 + rough * (0.42 * noise.noise(p * 1.3) + 0.26 * noise.noise(p * 2.9) + 0.13 * noise.noise(p * 7) + 0.075 * noise.noise(p * 15) + 0.045 * noise.noise(p * 31))
            return Vector((v.x * k, v.y * k * 0.86, v.z * k * flat))
        o = lathe("lump", mat, lambda u: (math.sin(math.pi * u) + 1e-5, math.cos(math.pi * u)), 60, 90, disp)
        out.append(o.data); bpy.data.objects.remove(o)
    return out


def scatter(chunks, n, z0, z1, smin, smax, sink, seed, power=2.2):
    rnd = random.Random(seed); ol = S.outline("square", 1000, HALF, CORNER)
    for _ in range(n):
        x, y, nx, ny = rnd.choice(ol); s = smin + (smax - smin) * rnd.random() ** power
        v = Vector((x, y, rnd.uniform(z0, z1))); q = Vector((nx, ny, 0))
        S._place(rnd.choice(chunks), v + mould(v, q) - q * s * sink, s, rnd, "bit")


def crust(mat, chunks, z1, bits=11000, seed=5):
    """Pressed crumbs: sandy surface, a few loose grains."""
    def disp(v, q):
        n = noise.fractal(v * 5, 1.0, 2.0, 3); g = noise.noise(v * 19); w = noise.noise(v * 41)
        pit = smooth(0.25, 0.6, noise.noise(v * 13 + Vector((3, 0, 0))))
        return mould(v, q) + q * (0.018 * n + 0.012 * g + 0.012 * w - 0.022 * pit)
    S.slab("crust", mat, half=HALF, corner=CORNER, z0=0, z1=z1 + 0.10, edge=0.06, n=1300, rows=80, rings=20, disp=disp)
    scatter(chunks, bits, 0.02, z1 + 0.055, 0.007, 0.030, 0.42, seed, 3.2)


def pile(chunks, seed=11, big=120, small=1500):
    """Broken cookie spread over the whole top, bigger pieces first, crumbs in the gaps."""
    rnd = random.Random(seed); G = 100; H = [[TOP] * G for _ in range(G)]
    sizes = sorted((0.055 + 0.135 * rnd.random() ** 1.5 for _ in range(big)), reverse=True) + [0.010 + 0.034 * rnd.random() ** 2 for _ in range(small)]
    for s in sizes:
        lim = 0.94 - s * 0.7
        while True:
            x, y = rnd.uniform(-lim, lim), rnd.uniform(-lim, lim); e = edge_dist(x, y)
            if e < lim and rnd.random() > 0.60 * smooth(0.70, 0.94, e):
                break
        ci, cj, rr = int((x + 1) / 2 * G), int((y + 1) / 2 * G), max(1, int(s * 0.8 / 2 * G))
        cells = [(i, j) for i in range(max(0, ci - rr), min(G, ci + rr + 1)) for j in range(max(0, cj - rr), min(G, cj + rr + 1)) if (i - ci) ** 2 + (j - cj) ** 2 <= rr * rr]
        hs = sorted(H[i][j] for i, j in cells); base = min(hs[int(len(hs) * 0.45)], TOP + 0.11); z = base + s * 0.36
        o = S._place(rnd.choice(chunks), (x, y, z), s, rnd, "cookie")
        o.rotation_euler = (rnd.gauss(0, 0.45), rnd.gauss(0, 0.45), rnd.uniform(0, 6.283))
        for i, j in cells:
            H[i][j] = max(H[i][j], z + s * 0.42 * (1 - 0.6 * ((i - ci) ** 2 + (j - cj) ** 2) / (rr * rr)))


def cream(mat, z0, top=None, jam=None, seed=0.0):
    """Cream block with a wavy lower edge. top(x, y) lifts the surface; jam(v, q) returns a 0..1 stain."""
    vals = []
    def disp(v, q):
        n = noise.fractal(v * 1.7 + Vector((seed, 0, 0)), 1.0, 2.0, 3); f = noise.fractal(v * 7, 1.0, 2.0, 3)
        drag = noise.noise(Vector((v.x * 9, v.y * 9, v.z * 2.2)))
        o = mould(v, q) + q * (0.010 * n + 0.007 * f + (0.008 * drag if q.z < 0.5 else 0))
        low = smooth(z0 + 0.20, z0, v.z)
        o.z += low * 0.055 * (noise.fractal(Vector((v.x * 3.6, v.y * 3.6, seed)), 1.0, 2.0, 3) + 0.2)
        if q.z < 0.5:  # small air pockets where the cream met the container
            p = noise.noise(Vector((v.x * 13, v.y * 13, v.z * 11)) + Vector((seed, 3, 0)))
            o -= q * 0.016 * smooth(0.55, 0.85, p)
        if top:
            o.z += top(v.x, v.y) * smooth(z0 + 0.25, TOP - 0.02, v.z)
        j = jam(v, q) if jam else 0.0
        vals.append(j); o += q * 0.012 * j
        return o
    body = S.slab("cream", mat, half=HALF, corner=CORNER, z0=z0, z1=TOP, edge=0.055, n=1100, rows=90, rings=170, disp=disp)
    if jam:
        a = body.data.attributes.new("jam", "FLOAT", "POINT"); a.data.foreach_set("value", vals)
    return body


def turn_body():
    bpy.context.view_layer.update()
    for o in list(bpy.context.scene.objects):
        if not o.parent and o.type == "MESH":
            o.matrix_world = Matrix.Rotation(TURN, 4, "Z") @ o.matrix_world


# ---------- fruit ----------
def lathe(name, mat, profile, nu, nv, disp=None):
    """Closed surface around +Z; profile(u) -> (radius, z) for u in 0..1."""
    vs = [Vector((0, 0, profile(0)[1]))]
    for i in range(1, nu):
        r, z = profile(i / nu)
        vs += [Vector((r * math.cos(2 * math.pi * j / nv), r * math.sin(2 * math.pi * j / nv), z)) for j in range(nv)]
    vs.append(Vector((0, 0, profile(1)[1]))); last = len(vs) - 1
    fs = [(0, 1 + (j + 1) % nv, 1 + j) for j in range(nv)]
    for i in range(nu - 2):
        a = 1 + i * nv; b = a + nv
        fs += [(a + j, a + (j + 1) % nv, b + (j + 1) % nv, b + j) for j in range(nv)]
    a = 1 + (nu - 2) * nv; fs += [(a + j, a + (j + 1) % nv, last) for j in range(nv)]
    if disp:
        vs = [disp(v) for v in vs]
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.update()
    return S._obj(name, me, mat)


def strawberry(skin, seed_mat, leaf, loc, rot, size, seed):
    """Whole berry, tip at +Z, seeds sunk in dimples."""
    def prof(u):
        t = math.pi * u
        return (0.80 * math.sin(t) ** 0.86 * (1.0 - 0.46 * smooth(0.30, 1.0, u)) + 1e-4, -1.06 * math.cos(t) + 0.10 * math.sin(t))
    lump = lambda v: v * (1 + 0.05 * noise.noise(v * 1.3 + Vector((seed, 0, 0))) + 0.016 * noise.noise(v * 4 + Vector((seed, 9, 0))))
    n, pts = 235, []
    for k in range(n):
        u = math.acos(1 - 2 * (k + 0.5) / n) / math.pi; a = k * 2.399963 + 0.55 * noise.noise(Vector((k * 0.31, seed, 0)))
        if 0.10 < u < 0.97:
            r, z = prof(u); pts.append(lump(Vector((r * math.cos(a), r * math.sin(a), z))))
    kd = kdtree.KDTree(len(pts))
    for i, p in enumerate(pts):
        kd.insert(p, i)
    kd.balance()
    def disp(v):
        w = lump(v); d = kd.find(w)[2]
        return w * (1 - 0.026 * math.exp(-(d / 0.034) ** 2) + 0.010 * smooth(0.03, 0.09, d))
    body = lathe("strawberry", skin, prof, 230, 330, disp); parts = [body]
    grain = lathe("seed", seed_mat, lambda u: (0.55 * math.sin(math.pi * u) ** 0.9 * (1 - 0.35 * u) + 1e-4, -math.cos(math.pi * u)), 10, 12)
    mesh = grain.data; bpy.data.objects.remove(grain)
    for p in pts:
        o = bpy.data.objects.new("seed", mesh); bpy.context.collection.objects.link(o)
        nrm = Vector((p.x, p.y, p.z * 0.35)).normalized(); along = (Vector((0, 0, 1)) - nrm * nrm.z).normalized()
        o.matrix_world = Matrix.Translation(p * 0.980) @ Matrix((along.cross(nrm), nrm, along)).transposed().to_4x4() @ Matrix.Diagonal((0.019, 0.011, 0.028, 1))
        parts.append(o)
    for k in range(7):  # short calyx left on the fruit
        a = k * 0.9 + seed; L = 0.42
        vs = []
        for i in range(9):
            t = i / 8; w = 0.115 * math.sin(math.pi * min(1, t * 0.86 + 0.14)); h = -1.02 + 0.10 * t - 0.42 * t * t * math.cos(k * 1.7)
            for s in (-1, 0, 1):
                vs.append(Matrix.Rotation(a, 3, "Z") @ Vector((0.05 + L * t, s * w, h - 0.05 * (s == 0))))
        me = bpy.data.meshes.new("leaf"); me.from_pydata(vs, [], [(i * 3 + s, i * 3 + s + 1, i * 3 + s + 4, i * 3 + s + 3) for i in range(8) for s in (0, 1)]); me.update()
        o = S._obj("leaf", me, leaf); o.modifiers.new("t", "SOLIDIFY").thickness = 0.02; o.modifiers.new("s", "SUBSURF").render_levels = 2; parts.append(o)
    M = Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() @ Matrix.Scale(size, 4)
    for o in parts:
        o.matrix_world = M @ o.matrix_world if o.name.startswith("seed") else M


def blueberry(mat, loc, rot, size, seed):
    def disp(v):
        d = v.normalized(); th = math.acos(max(-1, min(1, d.z))); ph = math.atan2(d.y, d.x)
        ring = 0.40 + 0.07 * math.cos(5 * ph + seed) + 0.04 * noise.noise(d * 5 + Vector((seed, 0, 0)))
        r = 1 + 0.13 * math.exp(-((th - ring) / 0.065) ** 2) - 0.16 * smooth(ring, ring - 0.16, th)
        r += 0.022 * noise.noise(d * 2.2 + Vector((seed, 1, 0))) + 0.004 * noise.noise(d * 14)
        return Vector((d.x * r, d.y * r, d.z * r * 0.86))
    o = lathe("blueberry", mat, lambda u: (math.sin(math.pi * u) + 1e-5, math.cos(math.pi * u)), 200, 240, disp)
    o.matrix_world = Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() @ Matrix.Scale(size, 4)


def blackberry(mat, loc, rot, size, seed):
    rnd = random.Random(seed); n = 84
    ball = lathe("drupe", mat, lambda u: (math.sin(math.pi * u) + 1e-5, math.cos(math.pi * u)), 36, 48,
                 lambda v: v * (1 + 0.16 * noise.noise(v * 1.1) + 0.02 * noise.noise(v * 5))); me = ball.data; bpy.data.objects.remove(ball)
    M = Matrix.Translation(loc) @ Euler([math.radians(a) for a in rot]).to_matrix().to_4x4() @ Matrix.Scale(size, 4)
    for k in range(n):
        z = 1 - 2 * (k + 0.5) / n; a = k * 2.399963; r = math.sqrt(1 - z * z)
        p = Vector((r * math.cos(a) * 0.70, r * math.sin(a) * 0.70, z * 1.12)); s = 0.212 * rnd.uniform(0.86, 1.14)
        o = bpy.data.objects.new("drupe", me); bpy.context.collection.objects.link(o)
        o.matrix_world = M @ Matrix.Translation(p + Vector([rnd.uniform(-0.03, 0.03) for _ in range(3)])) @ Euler([rnd.uniform(0, 6) for _ in range(3)]).to_matrix().to_4x4() @ Matrix.Scale(s, 4)


# ---------- flavours ----------
def frutos():
    golden = mat_golden(); ch = lumps(mat_grain("grains", [(0.0, (0.33, 0.125, 0.030)), (0.35, (0.60, 0.29, 0.080)), (1.0, (0.86, 0.52, 0.19))]), 10, 2, 0.8)
    crust(golden, ch, 0.30)
    lip = lambda x, y: noise.fractal(Vector((x * 3.4, y * 3.4, 4.0)), 1.0, 2.0, 4)
    def top(x, y):
        e = edge_dist(x, y)
        return -0.035 * smooth(0.93, 0.80, e) + smooth(0.80, 0.93, e) * (0.045 + 0.050 * lip(x, y))
    def jam(v, q):  # jelly that ran over the low points of the rim
        if v.z < 0.3 or edge_dist(v.x, v.y) < 0.86:
            return 0.0
        low = smooth(0.02, -0.42, lip(v.x, v.y))
        reach = low * (0.05 + 0.24 * max(0, 0.45 + noise.noise(Vector((v.x * 5.5, v.y * 5.5, 1.0)))))
        return smooth(-0.012, 0.012, reach - (TOP - v.z) - 0.015) if low > 0.02 else 0.0
    white = stain(mat_soft("white", (0.90, 0.80, 0.63)), "jam", (0.26, 0.003, 0.012))
    cream(white, 0.30, top, jam)
    jelly = mat_glossy("jelly", [(0.32, (0.060, 0.001, 0.005)), (0.52, (0.165, 0.002, 0.009)), (0.72, (0.34, 0.008, 0.016))], 2.6, 0.16, 1.0, 0.25, (0.22, 0.02))
    def ripple(v, q):
        n = noise.fractal(v * 3.0, 1.0, 2.0, 4); w = max(0, noise.noise(v * 7.5 + Vector((5, 0, 0))))
        return Vector((v.x, v.y, 0)) * 0.03 + Vector((0, 0, 1)) * (0.012 * n + 0.045 * w * w)
    S.slab("jelly", jelly, half=0.95, corner=0.27, z0=0.70, z1=TOP + 0.012, edge=0.02, n=700, rows=4, rings=220, disp=ripple)
    pulp = mat_glossy("pulp", [(0.3, (0.07, 0.001, 0.004)), (0.7, (0.30, 0.008, 0.012))], 8, 0.2, 1.0, 0.2)
    bits = S.chunk_meshes(pulp, 8, 21); rnd = random.Random(4)
    for _ in range(70):  # fruit pulp just breaking the jelly
        x, y = rnd.uniform(-0.8, 0.8), rnd.uniform(-0.8, 0.8); s = rnd.uniform(0.02, 0.07)
        S._place(rnd.choice(bits), (x, y, TOP + 0.005 - s * 0.25), s, rnd, "pulp").scale = (s * 1.6, s, s * 0.6)
    turn_body()
    red = mat_glossy("strawberry", [(0.30, (0.36, 0.005, 0.004)), (0.70, (0.60, 0.018, 0.008))], 1.6, 0.36, 0.45, 0.35, (0.10, 0.02))
    grain = mat_soft("grain", (0.72, 0.30, 0.06), 0.35, 0.1); leaf = mat_soft("leaf", (0.07, 0.16, 0.025), 0.5, 0.15)
    z = TOP + 0.02
    strawberry(red, grain, leaf, (-0.40, 0.40, z + 0.19), (97, 0, 40), 0.40, 1.0)
    strawberry(red, grain, leaf, (0.42, 0.40, z + 0.19), (95, 0, -46), 0.40, 6.0)
    blue = mat_glossy("blueberry", [(0.34, (0.003, 0.0038, 0.010)), (0.56, (0.009, 0.011, 0.028)), (0.78, (0.036, 0.042, 0.080))], 2.4, 0.46, 0.32, 0.0, (0.10, 0.012))
    blueberry(blue, (0.06, -0.06, z + 0.15), (-14, 12, 0), 0.215, 0.0)
    blueberry(blue, (-0.22, -0.40, z + 0.13), (22, -16, 40), 0.205, 2.0)
    blueberry(blue, (0.28, -0.47, z + 0.14), (38, 18, 10), 0.220, 4.0)
    blueberry(blue, (0.02, -0.80, z + 0.13), (30, -8, 70), 0.215, 5.0)
    black = mat_glossy("blackberry", [(0.35, (0.014, 0.0006, 0.002)), (0.70, (0.085, 0.002, 0.007))], 1.2, 0.24, 0.6, 0.25, (0.06, 0.02))
    blackberry(black, (-0.62, -0.20, z + 0.15), (0, 82, -26), 0.27, 3)


def maracuya():
    golden = mat_golden(); ch = lumps(mat_grain("grains", [(0.0, (0.33, 0.125, 0.030)), (0.35, (0.60, 0.29, 0.080)), (1.0, (0.86, 0.52, 0.19))]), 10, 2, 0.8)
    crust(golden, ch, 0.15)
    def top(x, y):  # soft palette-knife swirl: long slope, short fall, uneven as on the real one
        n = lambda k, z: noise.noise(Vector((x * k, y * k, z)))
        px, py = x + 0.16 * n(1.6, 3), y + 0.16 * n(1.6, 8) - 0.02; r = math.hypot(px, py); a = math.atan2(py, px); e = edge_dist(x, y)
        sp = (r * 2.5 - a / (2 * math.pi) + 0.25 * n(2.2, 5)) % 1.0
        wave = smooth(0.0, 0.80, sp) * smooth(1.0, 0.80, sp) * (0.35 + 0.65 * smooth(-0.25, 0.30, n(1.9, 12)))
        streak = noise.noise(Vector((r * 30, math.cos(a) * 1.6, math.sin(a) * 1.6)))
        peak = smooth(0.80, 0.95, e) * 0.060 * noise.fractal(Vector((x * 4, y * 4, 2.0)), 1.0, 2.0, 4)
        return smooth(1.0, 0.78, e) * (0.060 * wave + 0.0035 * streak) + peak + 0.020 * n(2, 0)
    cream(mat_soft("maracuya", (0.92, 0.585, 0.105), 0.46, 0.35, (1, 0.60, 0.16), 0.06), 0.15, top, seed=5.0)
    turn_body()


def oreo():
    crumb = recolor(S.mat_biscuit("crumb", 0.8, True), (0.014, 0.0065, 0.0040), (0.060, 0.029, 0.018)); ch = lumps(mat_grain("grains", [(0.0, (0.012, 0.0055, 0.0035)), (0.6, (0.030, 0.0145, 0.009)), (1.0, (0.075, 0.037, 0.023))], 0.0), 10, 6, 0.8)
    cookie = recolor(S.mat_biscuit("cookie", 0.75, True), (0.018, 0.0085, 0.0052), (0.085, 0.042, 0.026))
    crust(crumb, ch, 0.25)
    cream(S.mat_cream("speckled", 1.0), 0.25, lambda x, y: 0.03 * noise.fractal(Vector((x * 2.4, y * 2.4, 1)), 1.0, 2.0, 4), seed=9.0)
    scatter(ch, 420, 0.33, TOP - 0.05, 0.004, 0.024, 0.75, 8, 3.0)
    pile(lumps(cookie, 16, 31, 0.62, 0.66, 9))
    turn_body()


def sombra():
    S.slab("blocker", S.mat_cream("m"), half=HALF, corner=CORNER, z0=0, z1=TOP, disp=mould); turn_body()
    for o in bpy.context.scene.objects:
        o.visible_camera = False
    me = bpy.data.meshes.new("floor"); me.from_pydata([(-6, -6, 0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)], [], [(0, 1, 2, 3)])
    f = bpy.data.objects.new("floor", me); bpy.context.collection.objects.link(f); f.is_shadow_catcher = True


def main():
    a = argparse.ArgumentParser(); a.add_argument("--shot", required=True, choices=["frutos", "maracuya", "oreo", "sombra"])
    a.add_argument("--width", type=int, default=850); a.add_argument("--samples", type=int, default=48); a.add_argument("--out", required=True)
    a = a.parse_args(sys.argv[sys.argv.index("--") + 1:]); S.setup(a.width, a.samples)
    r = bpy.context.scene.render; r.resolution_y = round(a.width * 0.68)
    globals()[a.shot]()
    S.studio(target=(0, 0, 0.45), key=400, rim=480, fill=90); S.camera(target=(0, 0, 0.47), dist=11.0, elev=25, lens=124)
    r.filepath = a.out; bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
