"""Four mini donuts for the opening of /negocios, glazed like the ones in the shop's own photos.
choom -n 1000 -- blender -b --factory-startup -P donas.py -- <out dir> [size] [samples]"""
import math, random, sys
from pathlib import Path
sys.dont_write_bytecode = True; sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from mathutils import Matrix, Vector, noise
import scene as S, sabores as B

args = sys.argv[sys.argv.index("--") + 1:]
out, size, samples = Path(args[0]), int(args[1]) if len(args) > 1 else 900, int(args[2]) if len(args) > 2 else 96
R, T, SQ = 0.92, 0.64, 0.86
S.setup(size, samples)


def ring(phi, th, off=0.0, seed=0.0):
    """Point of the dough at angle phi around the ring and th around the tube (0 outside, 90 top)."""
    c = Vector((math.cos(phi), math.sin(phi), 0))
    t = T * (1 + 0.035 * noise.noise(c * 1.3 + Vector((seed, 0, math.sin(th))))) + off
    r = R + t * math.cos(th) * (1.0 if math.cos(th) > 0 else 1.08)
    return Vector((c.x * r, c.y * r, t * math.sin(th) * SQ))


def normal(phi, th, seed):
    e = 1e-3; p = ring(phi, th, 0, seed)
    return (ring(phi + e, th, 0, seed) - p).cross(ring(phi, th + e, 0, seed) - p).normalized()


def grid(name, mat, nphi, nth, f):
    vs = [f(2 * math.pi * i / nphi, j / nth) for i in range(nphi) for j in range(nth)]
    fs = [(i * nth + j, ((i + 1) % nphi) * nth + j, ((i + 1) % nphi) * nth + (j + 1) % nth, i * nth + (j + 1) % nth) for i in range(nphi) for j in range(nth)]
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.update()
    return S._obj(name, me, mat)


def dough():
    """Fried: brown above and below, with the pale line the oil never touched."""
    m, nt, b = S._nodes("dough"); co = S._coords(nt)
    xyz = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(co, xyz.inputs[0])
    n = S._tex(nt, "ShaderNodeTexNoise", Scale=3.5, Detail=6.0); nt.links.new(co, n.inputs["Vector"])
    add = nt.nodes.new("ShaderNodeMath"); add.operation = "MULTIPLY_ADD"; add.inputs[1].default_value = 0.16
    nt.links.new(n.outputs[0], add.inputs[0]); nt.links.new(xyz.outputs[2], add.inputs[2])
    sh = nt.nodes.new("ShaderNodeMath"); sh.operation = "ADD"; sh.inputs[1].default_value = 0.42; nt.links.new(add.outputs[0], sh.inputs[0])
    brown, pale = (0.27, 0.075, 0.010), (0.62, 0.30, 0.065)
    nt.links.new(S._ramp(nt, sh.outputs[0], [(0.0, brown), (0.27, (0.38, 0.12, 0.018)), (0.40, pale), (0.52, pale), (0.66, (0.38, 0.12, 0.018))]), b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.6; b.inputs["Subsurface Weight"].default_value = 0.25
    b.inputs["Subsurface Radius"].default_value = (1, 0.5, 0.2); b.inputs["Subsurface Scale"].default_value = 0.06
    f = S._tex(nt, "ShaderNodeTexNoise", Scale=26.0, Detail=6.0); nt.links.new(co, f.inputs["Vector"])
    S._bump(nt, b, [(f.outputs[0], 0.35, 0.03)])
    return m


def icing(name, color, rough=0.16):
    m = B.mat_soft(name, color, rough, 0.22, (1, 0.5, 0.4), 0.05); b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Coat Weight"].default_value = 0.7; b.inputs["Coat Roughness"].default_value = 0.08
    for l in list(b.inputs["Normal"].links):
        m.node_tree.links.remove(l)
    return m


def glaze(mat, seed):
    def edge(phi, k):
        c = Vector((math.cos(phi), math.sin(phi), 0))
        return 0.30 * noise.noise(c * 2.1 + Vector((seed + k, 3, 0))) + 0.13 * noise.noise(c * 5 + Vector((seed + k, 9, 0)))
    def f(phi, u):
        t0, t1 = 0.34 + edge(phi, 0), math.pi - 0.05 + edge(phi, 40)
        if u < 0.75:
            s = u / 0.75; lip = math.exp(-((s - 0.05) / 0.05) ** 2) + math.exp(-((s - 0.95) / 0.05) ** 2)
            return ring(phi, t0 + (t1 - t0) * s, 0.055 * max(0, 1 - abs(2 * s - 1) ** 14) ** 0.5 + 0.014 * lip, seed)
        return ring(phi, t1 + (t0 - t1) * (u - 0.75) / 0.25, -0.015, seed)
    return grid("glaze", mat, 420, 160, f)


def on_top(rnd):
    return rnd.uniform(0, 2 * math.pi), math.radians(rnd.uniform(38, 150))


def frame(phi, th, seed, spin):
    z = normal(phi, th, seed); x = z.orthogonal().normalized(); y = z.cross(x)
    return Matrix((x, y, z)).transposed().to_4x4() @ Matrix.Rotation(spin, 4, "Z")


def bits(mats, count, seed, kind, small, apart):
    rnd = random.Random(seed); done = []
    prof = {"rod": lambda u: (0.030 * min(1, math.sin(math.pi * u) * 4) ** 0.5 + 1e-5, 0.105 * math.cos(math.pi * u)), "ball": lambda u: (0.045 * math.sin(math.pi * u) + 1e-5, 0.045 * math.cos(math.pi * u))}
    meshes = []
    for m in mats:
        if kind == "crumb":
            meshes += B.lumps(m, 3, len(meshes) + 5, 1.1, 0.7, 5)
        else:
            o = B.lathe("bit", m, prof[kind], 16, 20); meshes.append(o.data); bpy.data.objects.remove(o)
    tries = 0
    while len(done) < count and tries < 9000:
        tries += 1; phi, th = on_top(rnd); p = ring(phi, th, 0.066, seed)
        if any((p - q).length < apart for q in done):
            continue
        done.append(p); o = bpy.data.objects.new("bit", rnd.choice(meshes)); bpy.context.collection.objects.link(o)
        lay = Matrix.Rotation(math.radians(90 + rnd.uniform(-9, 9)), 4, "X") if kind == "rod" else Matrix.Identity(4)
        k = rnd.uniform(*small)
        o.matrix_world = Matrix.Translation(p) @ frame(phi, th, seed, rnd.uniform(0, 6.3)) @ lay @ Matrix.Scale(k, 4)


def drizzle(mat, seed, lines, width):
    """Zigzag of icing let fall from above, resting on the glaze."""
    cu = bpy.data.curves.new("drizzle", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = width; cu.bevel_resolution = 6; cu.materials.append(mat)
    run = []; n = lines * 90
    for i in range(n):
        a = i / 90; y = (abs((a % 2) - 1) * 2 - 1) * 1.62; x = -1.35 + 2.7 * i / n + 0.05 * noise.noise(Vector((a * 2, seed, 0)))
        r = math.hypot(x, y); c = (r - R) / (T + 0.05)
        if abs(c) < 0.97 or (c < 0 and abs(c) < 0.99):
            run.append(ring(math.atan2(y, x), math.acos(max(-1, min(1, c))), 0.062, seed))
        else:
            if len(run) > 6: spline(cu, run)
            run = []
    if len(run) > 6: spline(cu, run)
    bpy.context.collection.objects.link(bpy.data.objects.new("drizzle", cu))


def spline(cu, pts):
    s = cu.splines.new("NURBS"); s.points.add(len(pts) - 1); s.use_endpoint_u = True; s.order_u = 4
    for i, (q, p) in enumerate(zip(s.points, pts)):
        q.co = (*p, 1); q.radius = min(1, 0.35 + min(i, len(pts) - 1 - i) / 5)


PINK, CHOC, TURQ, WHITE = (0.88, 0.22, 0.36), (0.060, 0.018, 0.008), (0.03, 0.46, 0.50), (0.93, 0.86, 0.74)
PARTY = [(0.92, 0.55, 0.02), (0.04, 0.16, 0.75), (0.80, 0.03, 0.08), (0.03, 0.42, 0.14), (0.95, 0.90, 0.82), (0.75, 0.05, 0.40)]
party = lambda: [icing(f"s{i}", c, 0.3) for i, c in enumerate(PARTY)]
KINDS = {
    "rosa": (PINK, 1, lambda s: bits(party(), 95, s, "rod", (0.85, 1.1), 0.125)),
    "choco": (CHOC, 2, lambda s: bits(party(), 85, s, "ball", (0.75, 1.15), 0.13)),
    "turquesa": (TURQ, 3, lambda s: drizzle(icing("w", WHITE, 0.25), s, 11, 0.032)),
    "crema": (WHITE, 4, lambda s: bits([B.recolor(S.mat_biscuit("cookie", 0.8, True), (0.012, 0.006, 0.004), (0.045, 0.02, 0.012))], 210, s, "crumb", (0.02, 0.075), 0.06)),
}
skin = dough()
for name, (color, seed, top) in KINDS.items():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    grid("dough", skin, 300, 120, lambda phi, u: ring(phi, 2 * math.pi * u, 0, seed))
    glaze(icing(name, color), seed); top(seed)
    S.studio(target=(0, 0, 0), key=290, rim=330, fill=85); S.camera(target=(0, 0, -0.02), dist=13.2, elev=44, lens=140)
    bpy.context.scene.render.filepath = str(out / f"{name}.png"); bpy.ops.render.render(write_still=True)
