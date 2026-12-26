"""Films of option 04: a cookie, a strawberry and a passion fruit become each mini cake of sabores.py, same final camera and light.

FLAVOR=oreo|frutos|maracuya choom -n 1000 -- blender -b --factory-startup -P film04.py -- --out DIR --res 1080 --samples 48 [--step 10]
oreo: 300 frames, film time 0 to 1. frutos and maracuya: 200 frames, film time 0.12 to 1 (the fruit opens instead of the cookie).
WIDE: the square frame covers 1.5 times the width of the stills in sabores.py, so pieces have room to fly.
"""
import math, os, random, sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy, bmesh as B_bmesh
import numpy as np
from mathutils import Euler, Matrix, Vector
import film as F, sabores as B, scene as S

WIDE = 1.5; F.YAW = B.TURN
FLAVOR = os.environ.get("FLAVOR", "oreo"); START = 0 if FLAVOR == "oreo" else 0.12; F.N = 300 if FLAVOR == "oreo" else 200
MINI = Vector((0.20, 0.34, 1.235))


def new(fn):
    """Objects created by fn."""
    was = set(bpy.data.objects); fn(); return [o for o in bpy.data.objects if o not in was]


def build_cake(biscuit, crumb, speckled, cream):
    base = B.recolor(S.mat_biscuit("crumb2", 0.8, True), (0.014, 0.0065, 0.0040), (0.060, 0.029, 0.018))
    grain = B.lumps(B.mat_grain("grains", [(0.0, (0.012, 0.0055, 0.0035)), (0.6, (0.030, 0.0145, 0.009)), (1.0, (0.075, 0.037, 0.023))], 0.0), 10, 6, 0.8)
    broken = B.recolor(S.mat_biscuit("cookie", 0.75, True), (0.018, 0.0085, 0.0052), (0.085, 0.042, 0.026))
    first = lambda objs, name: sorted(objs, key=lambda o: not o.name.startswith(name))
    cr = first(new(lambda: B.crust(base, grain, 0.25, bits=6500)), "crust")
    cl = first(new(lambda: B.cream(speckled, 0.25, lambda x, y: 0.03 * B.noise.fractal(Vector((x * 2.4, y * 2.4, 1)), 1.0, 2.0, 4), seed=9.0)), "cream")
    cl += new(lambda: B.scatter(grain, 420, 0.33, B.TOP - 0.05, 0.004, 0.024, 0.75, 8, 3.0))
    pieces = B.lumps(broken, 16, 31, 0.62, 0.66, 9); rub = new(lambda: B.pile(pieces))
    # leave a slot for the small branded cookie, and nothing tall in front of its face
    keep = []
    for o in rub:
        x, y, s = o.location.x, o.location.y, o.scale.x; d = (y - MINI.y) - (x - MINI.x) * -0.42
        if (abs(d) < 0.09 + s * 0.6 and abs(x - MINI.x) < 0.44) or (s > 0.07 and -0.42 < d < 0 and abs(x - MINI.x + 0.08) < 0.34):
            bpy.data.objects.remove(o)
        else:
            keep.append(o)
    ck, *_ = S.cookie(biscuit, cream, "mini"); ck.scale = (0.50,) * 3; ck.location = MINI
    ck.rotation_euler = Euler((math.radians(70), math.radians(-7), math.radians(-24)))
    return S.chunk_meshes(crumb), cr, cl, ck, keep


GOLD = [(0.0, (0.33, 0.125, 0.030)), (0.35, (0.60, 0.29, 0.080)), (1.0, (0.86, 0.52, 0.19))]


def build_flavor(biscuit, crumb, speck, cream):
    """Golden crust and coloured cream of sabores.py. No cookie on top: the real ones have none."""
    base = B.mat_golden("crumb2"); grain = B.lumps(B.mat_grain("grains", GOLD), 10, 2, 0.8)
    first = lambda objs, name: sorted(objs, key=lambda o: not o.name.startswith(name))
    z = 0.30 if FLAVOR == "frutos" else 0.15
    cr = first(new(lambda: B.crust(base, grain, z, bits=5000)), "crust"); rub = []
    if FLAVOR == "frutos":
        body = capture(lambda: B.frutos(), "cream")
        cl = [body["cream"]]; build_flavor.pulp = body["pulp"]; build_flavor.jelly = body["jelly"]; build_flavor.fruit = body["fruit"]
    else:
        cl = [capture(lambda: B.maracuya(), "cream")["cream"]]
        build_flavor.flat = capture(lambda: B.maracuya(), "cream", flat=True)["cream"]
    none = bpy.data.objects.new("mini", None); bpy.context.collection.objects.link(none)
    return S.chunk_meshes(crumb), cr, cl, none, rub


def capture(fn, _, flat=False):
    """Run a still of sabores.py without its crust and before it is turned, and sort its pieces."""
    keep = {k: getattr(B, k) for k in ("crust", "turn_body", "cream", "strawberry", "blueberry", "blackberry")}; fruit = []
    def grab(name):
        def run(*a):
            loc = Vector(a[1] if name != "strawberry" else a[3]); fruit.append((name, loc, new(lambda: keep[name](*a))))
        return run
    B.crust = B.turn_body = lambda *a, **k: None
    B.cream = lambda mat, z0, top=None, jam=None, seed=0.0: keep["cream"](build_flavor.speck, z0, None if flat else top, jam, seed)
    for n in ("strawberry", "blueberry", "blackberry"):
        setattr(B, n, grab(n))
    made = new(fn)
    for k, v in keep.items():
        setattr(B, k, v)
    held = {o for _, _, objs in fruit for o in objs}; by = lambda n: [o for o in made if o not in held and o.name.startswith(n)]
    return {"cream": by("cream")[0], "jelly": (by("jelly") or [None])[0], "pulp": by("pulp"), "fruit": fruit}


slab0 = S.slab
def slab(name, *a, **k):
    if name in ("cream", "disc"):  # the pour morphs one into the other: same topology
        k.update(n=900, rows=70, rings=110 if FLAVOR == "maracuya" else 40)
    return slab0(name, *a, **k)


# ---------- the fruit that opens ----------
def fruit_core(biscuit, cream, name="hero", gap=0.0):
    """Stands in for S.cookie: only its cream stays, the fruit is posed by Hero."""
    e = [bpy.data.objects.new(n, None) for n in ("core", "none1", "none2")]
    for o in e:
        bpy.context.collection.objects.link(o)
    mid = S.cream_disc("core_mid", cream); mid.location.z = -0.085; mid.parent = e[0]
    return e[0], e[1], mid, e[2]


def mat_flesh():
    """Cut strawberry: pale heart, white rays, red towards the skin. Object coordinates, tip at +Z."""
    m, nt, b = S._nodes("flesh"); co = S._coords(nt); L = nt.links.new
    def math_(op, a, c):
        n = nt.nodes.new("ShaderNodeMath"); n.operation = op
        for i, v in enumerate((a, c)):
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L(v, n.inputs[i])
        return n.outputs[0]
    sp = nt.nodes.new("ShaderNodeSeparateXYZ"); L(co, sp.inputs[0]); x, y, z = sp.outputs
    half = math_("ADD", 0.70, math_("MULTIPLY", z, -0.24)); side = math_("DIVIDE", math_("SQRT", math_("ADD", math_("MULTIPLY", x, x), math_("MULTIPLY", y, y)), 0), half)
    up = math_("DIVIDE", z, 1.04); rho = math_("SQRT", math_("ADD", math_("MULTIPLY", side, side), math_("MULTIPLY", up, up)), 0)
    ray = S._tex(nt, "ShaderNodeTexNoise", Scale=1.0, Detail=3.0); d = nt.nodes.new("ShaderNodeVectorMath"); d.operation = "NORMALIZE"; L(co, d.inputs[0])
    k = nt.nodes.new("ShaderNodeVectorMath"); k.operation = "SCALE"; k.inputs["Scale"].default_value = 9.0; L(d.outputs[0], k.inputs[0]); L(k.outputs[0], ray.inputs["Vector"])
    v = math_("ADD", rho, math_("MULTIPLY", math_("SUBTRACT", ray.outputs[0], 0.5), 0.55))
    L(S._ramp(nt, v, [(0.10, (0.90, 0.50, 0.40)), (0.30, (0.88, 0.60, 0.48)), (0.42, (0.80, 0.22, 0.15)), (0.62, (0.72, 0.085, 0.045)), (0.92, (0.52, 0.012, 0.008))]), b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.52; b.inputs["Specular IOR Level"].default_value = 0.3; b.inputs["Coat Weight"].default_value = 0.10; b.inputs["Coat Roughness"].default_value = 0.12
    b.inputs["Subsurface Weight"].default_value = 0.4; b.inputs["Subsurface Radius"].default_value = (1, 0.25, 0.15); b.inputs["Subsurface Scale"].default_value = 0.06
    f = S._tex(nt, "ShaderNodeTexNoise", Scale=26.0, Detail=4.0); L(co, f.inputs["Vector"]); S._bump(nt, b, [(f.outputs[0], 0.25, 0.02)])
    return m


def group(name, objs):
    e = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(e); bpy.context.view_layer.update()
    for o in objs:
        m = o.matrix_world.copy(); o.parent = e; o.matrix_parent_inverse = Matrix(); o.matrix_basis = m
    return e


def berry_slices():
    """One big strawberry, already cut lengthwise. Returns (piece, centre x)."""
    red = B.mat_glossy("hero_skin", [(0.30, (0.36, 0.005, 0.004)), (0.70, (0.60, 0.018, 0.008))], 1.6, 0.34, 0.5, 0.35, (0.10, 0.02))
    grain, leaf, flesh = B.mat_soft("hero_grain", (0.72, 0.30, 0.06), 0.35, 0.1), B.mat_soft("hero_leaf", (0.07, 0.16, 0.025), 0.5, 0.15), mat_flesh()
    objs = new(lambda: B.strawberry(red, grain, leaf, (0, 0, 0), (0, 0, 0), 1.0, 3.0)); bpy.context.view_layer.update()
    body = next(o for o in objs if o.name.startswith("strawberry")); rest = [o for o in objs if o is not body]; out = []
    cuts = [-9, -0.46, -0.22, 0, 0.22, 0.46, 9]
    for lo, hi in zip(cuts, cuts[1:]):
        bm = B_bmesh.new(); bm.from_mesh(body.data)
        for at, side in ((lo, -1), (hi, 1)):
            cut = [e for e in B_bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(at, 0, 0), plane_no=(side, 0, 0), clear_outer=True)["geom_cut"] if isinstance(e, B_bmesh.types.BMEdge)]
            if cut:
                for f in B_bmesh.ops.holes_fill(bm, edges=cut, sides=0)["faces"]:
                    f.material_index = 1; f.smooth = False
        me = bpy.data.meshes.new("slice"); bm.to_mesh(me); bm.free(); me.materials.append(red); me.materials.append(flesh)
        o = bpy.data.objects.new("slice", me); bpy.context.collection.objects.link(o)
        def mid(q):
            return q.matrix_world.translation.x if q.name.startswith("seed") else sum(v.co.x for v in q.data.vertices) / len(q.data.vertices)
        mine = [q for q in rest if lo < mid(q) <= hi]; rest = [q for q in rest if q not in mine]
        c = max(-0.62, min(0.62, (lo + hi) / 2)); out.append((group("piece", [o, *mine]), c))
    bpy.data.objects.remove(body)
    return out


def passion_halves():
    """Yellow passion fruit in two cups full of pulp and seeds, cut faces towards +X and -X."""
    rind = B.mat_glossy("rind", [(0.30, (0.27, 0.27, 0.018)), (0.44, (0.60, 0.36, 0.014)), (0.58, (0.80, 0.42, 0.014)), (0.76, (0.92, 0.58, 0.05))], 2.2, 0.40, 0.35, 0.15, (0.45, 0.03), 9.0)
    pith = B.mat_soft("pith", (0.90, 0.78, 0.50), 0.55, 0.3); seed = B.mat_soft("pip", (0.010, 0.006, 0.005), 0.16, 0.0)
    seed.node_tree.nodes["Principled BSDF"].inputs["Coat Weight"].default_value = 1.0
    pulp = B.mat_glossy("aril", [(0.30, (0.80, 0.26, 0.004)), (0.55, (0.92, 0.42, 0.008)), (0.75, (0.98, 0.62, 0.05))], 3.0, 0.12, 1.0, 0.35, (0.10, 0.02)); out = []
    for k, side in enumerate((-1, 1)):
        rnd = random.Random(40 + k); W = 0.84
        def prof(u):
            if u < 0.55:
                a = math.pi / 2 * u / 0.55; return (math.sin(a) + 1e-4, -1.06 * math.cos(a))
            if u < 0.62:
                q = (u - 0.55) / 0.07; return (1 - (1 - W) * q, 0.012 * math.sin(math.pi * q))
            a = math.pi / 2 * (1 - (u - 0.62) / 0.38); return (W * math.sin(a) + 1e-4, -0.90 * math.cos(a))
        cup = B.lathe("cup", rind, prof, 180, 300, lambda v: v * (1 + B.smooth(0, 0.3, abs(v.z)) * (0.035 * B.noise.noise(v * 1.4 + Vector((k * 5, 0, 0))) + 0.006 * B.noise.noise(v * 9))))
        cup.data.materials.append(pith); idx = np.zeros(len(cup.data.polygons), dtype=np.int32); idx[300 + 300 * int(180 * 0.555):] = 1; cup.data.polygons.foreach_set("material_index", idx)
        pts = []
        while len(pts) < 30:
            a, q = rnd.uniform(0, 6.283), 0.72 * math.sqrt(rnd.random()); v = Vector((q * math.cos(a), q * math.sin(a), 0))
            if all((v - w).length > 0.165 for w in pts) or rnd.random() < 0.0005:
                pts.append(v)
        kd = B.kdtree.KDTree(len(pts))
        for i, v in enumerate(pts): kd.insert(v, i)
        kd.balance()
        def swell(v, q):
            if q.z < 0.5: return Vector()
            d = kd.find(Vector((v.x, v.y, 0)))[2]; return Vector((0, 0, 0.115 * math.exp(-(d / 0.085) ** 2) - 0.02 + 0.02 * B.noise.noise(v * 5)))
        fill = slab0("aril", pulp, "circle", half=W + 0.015, z0=-0.30, z1=-0.045, edge=0.02, n=420, rows=4, rings=150, disp=swell); objs = [cup, fill]
        for v in pts:
            o = B.lathe("pip", seed, lambda u: (math.sin(math.pi * u) + 1e-4, math.cos(math.pi * u)), 16, 22)
            o.matrix_world = Matrix.Translation((v.x, v.y, 0.018)) @ Euler((rnd.gauss(0, 0.2), rnd.gauss(0, 0.2), rnd.uniform(0, 6.28))).to_matrix().to_4x4() @ Matrix.Diagonal((0.062, 0.040, 0.034, 1)); objs.append(o)
        bpy.context.view_layer.update(); R = Matrix.Rotation(-side * math.pi / 2, 4, "Y")  # +Z (the cut face) turns to -side X
        for o in objs: o.matrix_world = Matrix.Diagonal((1, 1, 1.10, 1)) @ R @ o.matrix_world  # a little longer along the stem
        if k:
            wood = B.mat_soft("stem", (0.20, 0.15, 0.04), 0.7, 0.05); green = B.mat_soft("sepal", (0.13, 0.20, 0.03), 0.55, 0.1)
            st = B.lathe("stem", wood, lambda u: ((0.052 + 0.03 * abs(2 * u - 1)) * min(1, 12 * u, 12 * (1 - u)) + 1e-4, 1.06 + 0.30 * u), 40, 28, lambda v: v + Vector((0.10 * max(0, v.z - 1.1) ** 1.2, 0, 0)) + 0.012 * B.noise.noise(v * 14) * Vector((v.x, v.y, 0)).normalized()); objs.append(st)
            for q in range(5):
                a = q * 1.2566 + 0.3; vs = []
                for i in range(8):
                    u = i / 7; w = 0.085 * math.sin(math.pi * min(1, u * 0.85 + 0.15)); h = 1.115 - 0.02 * u - 0.10 * u * u + 0.06 * math.sin(q * 2.1) * u
                    for j in (-1, 0, 1): vs.append(Matrix.Rotation(a, 3, "Z") @ Vector((0.03 + 0.30 * u, j * w, h + 0.015 * (j != 0))))
                me = bpy.data.meshes.new("sepal"); me.from_pydata(vs, [], [(i * 3 + j, i * 3 + j + 1, i * 3 + j + 4, i * 3 + j + 3) for i in range(7) for j in (0, 1)]); me.update()
                o = S._obj("sepal", me, green); o.modifiers.new("t", "SOLIDIFY").thickness = 0.018; o.modifiers.new("s", "SUBSURF").render_levels = 2; objs.append(o)
        out.append((group("piece", objs), 0.5 * side))
    return out


class Hero:
    """The whole fruit turns, opens like a book, bursts into juice and leaves its cream."""
    T0 = 0.315
    def __init__(self, extra):
        self.berry = FLAVOR == "frutos"; self.pieces = berry_slices() if self.berry else passion_halves(); rnd = random.Random(12)
        self.extra = extra  # the small fruit that will land on the cake floats around first
        mats = [B.mat_glossy("drop", [(0.3, (0.30, 0.003, 0.008)), (0.7, (0.55, 0.010, 0.016))] if self.berry else [(0.3, (0.90, 0.40, 0.006)), (0.7, (0.98, 0.60, 0.04))], 2.0, 0.08, 1.0, 0.3, (0.02, 0.01))]
        if not self.berry: mats.append(bpy.data.materials["pip"])
        balls = [B.lathe("drop", m, lambda u: (math.sin(math.pi * u) + 1e-4, math.cos(math.pi * u)), 24, 32, lambda v: v * (1 + 0.10 * B.noise.noise(v * 1.2))) for m in mats]
        self.drops = []
        for i in range(230):
            k = 0 if len(balls) == 1 or i % 4 else 1; o = bpy.data.objects.new("drop", balls[k].data); bpy.context.collection.objects.link(o)
            a, el = rnd.uniform(0, 6.283), rnd.uniform(-0.9, 1.3); d = Vector((math.cos(a) * math.cos(el), 0.7 * math.sin(a) * math.cos(el), math.sin(el)))
            s = (0.014 + 0.075 * rnd.random() ** 2.6) if not k else rnd.uniform(0.030, 0.048)
            self.drops.append((o, d, 0.7 + 1.35 * rnd.random(), s, rnd.random(), k))
        for b in balls: bpy.data.objects.remove(b)

    def frame(self, t):
        m = F.inout(F.seg(t, 0.12, 0.26)); c = F.CENTER + Vector((0, 0, 0.05 * math.sin(t * 22) + 0.02))
        spin = math.radians(F.mix(-32, 0, m)); tilt = math.radians(F.mix(14, 0, m))
        flip = Matrix.Rotation(math.pi, 4, "Y") if self.berry else Matrix()  # tip down
        return Matrix.Translation(c) @ Matrix.Rotation(tilt, 4, "Y") @ Matrix.Rotation(spin, 4, "Z") @ flip @ Matrix.Scale(1.0 if self.berry else 0.93, 4)

    def whole(self, t, c):
        """Pose of a piece that sits at x = c before the burst."""
        o = F.inout(F.seg(t, 0.155, 0.305)); side = 1 if c > 0 else -1; wide = 0.80 if self.berry else 0.94
        fan = (abs(c) - 0.11) * 0.55 * o if self.berry else 0  # slices spread a little
        inner = Matrix.Translation((side * fan, 0, 0)); turn = Matrix.Rotation(math.radians(74) * o * side, 4, "Z")
        return self.frame(t) @ Matrix.Translation((side * wide * o, 0, 0)) @ turn @ inner

    def pose(self, t):
        T0 = self.T0; b = F.out3(F.seg(t, T0, T0 + 0.14)); gone = F.smooth(F.seg(t, T0 + 0.06, T0 + 0.16)); fall = F.seg(t, T0, T0 + 0.20)
        for i, (e, c) in enumerate(self.pieces):
            F.show(e, gone < 1)
            if gone >= 1: continue
            M = self.whole(min(t, T0), c)
            if t > T0:
                side = (1 if c > 0 else -1) * (-1 if self.berry else 1); k = 0.6 + 0.5 * ((i * 37) % 10) / 10
                p = M.translation + Vector((side * ((0.05 + 0.85 * abs(c)) if self.berry else 0.42) * b, -0.35 * b * k, (0.75 * k - 0.2 * (i % 2)) * b - 2.3 * fall ** 2))
                ax = Vector((0.6 * side, 0.5 - (i % 3) * 0.5, 0.7)).normalized()
                M = Matrix.Translation(p) @ Matrix.Rotation(1.5 * b * (1 if i % 2 else -1) * k, 4, ax) @ M.to_3x3().to_4x4() @ Matrix.Scale(1 - gone, 4)
            e.matrix_world = M
        for o, d, v, s, r, k in self.drops:
            f = F.seg(t, T0 - 0.012 + 0.02 * r, T0 + 0.16 + 0.05 * r); o.hide_render = f <= 0 or f >= 1
            if o.hide_render: continue
            g = min(1, f * 14) * (1 - F.smooth(F.seg(f, 0.62, 1))); q = F.out3(f)
            o.location = F.CENTER + d * (0.35 + v * q * 1.15) + Vector((0, 0, -1.5 * f * f)); st = 1 + 0.7 * (1 - f) * (not k)
            o.rotation_mode = "QUATERNION"; o.rotation_quaternion = d.to_track_quat("Z", "Y"); o.scale = (s * g / st ** 0.5 * (1.5 if k else 1), s * g / st ** 0.5, s * g * st)
        return b


class Film(F.Film):
    def __init__(self):
        S.slab = slab; S.build_cake = build_cake if FLAVOR == "oreo" else build_flavor
        studio, S.studio = S.studio, lambda **k: studio(target=(0, 0, 0.45), key=400, rim=480, fill=90)
        if FLAVOR != "oreo":
            S.cookie = fruit_core; soft = B.mat_soft
            white, yellow = ((0.90, 0.80, 0.63),), ((0.92, 0.585, 0.105), 0.46, 0.35, (1, 0.60, 0.16), 0.06)
            look = white if FLAVOR == "frutos" else yellow; self_mat = S.mat_cream
            bis = S.mat_biscuit; S.mat_biscuit = lambda *a: B.recolor(bis(*a), (0.50, 0.215, 0.055), (0.92, 0.55, 0.20))
            def cream(name="cream", speck=0.0):  # the film asks for two: the filling and the cake layer
                S.mat_cream = self_mat
                m = soft("fill_" + name, *look)
                if speck:
                    m = build_flavor.speck = B.stain(m, "jam", (0.26, 0.003, 0.012) if FLAVOR == "frutos" else look[0])
                    return m
                S.mat_cream = cream
                return m
            S.mat_cream = cream
        super().__init__(); self.cam.data.lens = 124 / WIDE
        self.power = {n: bpy.data.lights[n].energy for n in ("key", "rimR", "rimL", "fill")}
        if FLAVOR == "frutos":
            self.jelly = build_flavor.jelly; self.jelly.parent = self.root; n = len(self.jelly.data.vertices); a = np.empty(n * 3)
            self.jelly.data.vertices.foreach_get("co", a); self.pool = a.reshape(-1, 3); w = np.arctan2(self.pool[:, 1], self.pool[:, 0])
            self.reach = 1 + 0.10 * np.sin(3 * w + 1) + 0.07 * np.sin(5 * w + 4) + 0.04 * np.sin(11 * w); self.far = np.maximum(1e-6, np.hypot(self.pool[:, 0], self.pool[:, 1]))
            self.pulp = [(o, o.scale.copy()) for o in build_flavor.pulp]
            for o, _ in self.pulp:
                o.parent = self.root
            self.fruit = []; back = Matrix.Rotation(-B.TURN, 4, "Z")
            for i, (_, loc, objs) in enumerate(build_flavor.fruit):
                e = bpy.data.objects.new("fruit", None); bpy.context.collection.objects.link(e); e.parent = self.root
                bpy.context.view_layer.update()
                for o in objs:
                    m = Matrix.Translation(-loc) @ o.matrix_world; o.parent = e; o.matrix_parent_inverse = Matrix(); o.matrix_basis = m
                self.fruit.append((e, back @ loc, 0.785 + 0.018 * i, (1, -1)[i % 2]))
            homes = [None, None, (-1.10, -0.3, 0.55), (1.14, -0.2, -0.42), (-1.02, -0.4, -0.66), (0.98, 0.2, 0.98), (1.16, -0.3, 0.40)]
            self.names = [(n, h) for (n, _, _), h in zip(build_flavor.fruit, homes)]
        if FLAVOR != "oreo":
            self.hero = Hero(None); rnd = random.Random(3)
            self.swirl = [(o, k, Vector((src.x * 3.4, src.y * 3.4, src.z)), *rest) for o, k, src, *rest in self.swirl]  # the biscuit crumbs come from outside
        if FLAVOR == "maracuya":  # the knife goes round and leaves the swirl
            f = build_flavor.flat; n = len(f.data.vertices); a = np.empty(n * 3); f.data.vertices.foreach_get("co", a); bpy.data.objects.remove(f)
            self.B0, self.B1 = a.reshape(-1, 3), self.B.copy(); r = np.hypot(self.B1[:, 0], self.B1[:, 1])
            self.turn = 0.62 * (np.arctan2(self.B1[:, 1], self.B1[:, 0]) / (2 * np.pi) + 0.5) + 0.22 * np.clip(1 - r, 0, 1)

    def pose(self, t):
        t = START + (1 - START) * t; mix, seg = F.mix, F.seg
        if FLAVOR == "maracuya":
            x = np.clip((seg(t, 0.73, 0.95) * 1.16 - self.turn) / 0.30, 0, 1); x = (x * x * (3 - 2 * x))[:, None]; self.B = self.B0 * (1 - x) + self.B1 * x
        super().pose(t)
        if FLAVOR != "oreo":
            self.hero.pose(t); g = 0.52 * F.out3(seg(t, 0.20, 0.31)) + 0.48 * F.inout(seg(t, 0.32, 0.46)); self.mid.scale = (max(g, 1e-3),) * 3; self.mid.hide_render = self.mid.hide_render or g <= 0
        if FLAVOR == "frutos":
            g = F.out3(seg(t, 0.70, 0.83)); self.jelly.hide_render = g <= 0; v = self.pool.copy()  # a pool that spreads until the rim stops it
            v[:, :2] *= np.minimum(1, g * 1.62 * self.reach / self.far)[:, None]; self.jelly.data.vertices.foreach_set("co", v.ravel()); self.jelly.data.update()
            k = F.smooth(seg(t, 0.71, 0.80)); self.mixnode.inputs[7].default_value = [mix(a, b, k) for a, b in zip(self.basecol, self.speckcol)]
            for o, sc in self.pulp:
                k = F.out3(seg(t, 0.76, 0.84)); o.hide_render = k <= 0; o.scale = sc * max(k, 1e-3)
            for e, rest, a, side in self.fruit:
                name, home = self.names[self.fruit.index((e, rest, a, side))]
                if t < 0.45 and name != "strawberry":  # until the burst it floats around the big one
                    b = F.out3(seg(t, 0.315, 0.42)); g = 1 - F.smooth(seg(t, 0.33, 0.41)); F.show(e, g > 0); o = F.inout(seg(t, 0.155, 0.305))
                    p = Vector((home[0] * (1 + 0.32 * o), home[1], home[2] + 0.05 * math.sin(t * 24 + a * 90))); p = F.CENTER + p * (1 + 0.22 * b)
                    e.location = self.root.rotation_euler.to_matrix().inverted() @ p; e.rotation_euler = Euler((t * 5 + a * 40, t * 3, a * 70)); e.scale = (1.35 * max(g, 1e-3),) * 3
                    continue
                f = seg(t, a, a + 0.085); F.show(e, f > 0); b = abs(math.sin(math.pi * seg(t, a + 0.085, a + 0.125))) * 0.07
                e.location = rest + Vector((0, 0, 1.75 * (1 - f * f) + (b if f >= 1 else 0)))
                e.rotation_euler = Euler((1.9 * (1 - f) * side, 1.1 * (1 - f), -B.TURN + 1.6 * (1 - f) * side)); e.scale = (max(1e-3, F.out3(seg(f, 0, 0.3))),) * 3
        w, z = F.inout(seg(t, 0.14, 0.40)), F.inout(seg(t, 0.62, 0.96))
        tgt = Vector((0, 0, mix(mix(1.24, 0.98, w), 0.47, z))); dist = mix(mix(9.2, 10.4, w), 11.0, z); el = math.radians(mix(mix(6, 17, w), 25, z))
        self.cam.location = tgt + dist * Vector((0, -math.cos(el), math.sin(el)))
        self.cam.rotation_euler = (tgt - self.cam.location).to_track_quat("-Z", "Y").to_euler()
        if FLAVOR == "oreo":
            k = F.inout(seg(t, 0.40, 0.75))  # the dark cookie needs more light than the cake
            for n, g in (("key", 1.55), ("rimR", 1.9), ("rimL", 1.9), ("fill", 1.25)):
                bpy.data.lights[n].energy = self.power[n] * mix(g, 1, k)


if __name__ == "__main__":
    F.Film = Film; F.main()
