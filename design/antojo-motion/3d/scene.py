"""Branded cookie and mini cheesecake, fully procedural (Blender 4.5, Cycles).

choom -n 1000 -- blender -b --factory-startup -P scene.py -- --shot cake --res 640 --samples 48 --out /tmp/x.png
Shots: cookie | open | cake. Output is RGBA with a transparent ground.
"""
import argparse, math, random, re, sys
from pathlib import Path
import bpy, bmesh
from mathutils import Vector, Matrix, Euler, noise

HERE = Path(__file__).resolve().parent
LOGO = HERE.parent / "src/assets/logo-horizontal.svg"


# ---------- materials ----------
def _nodes(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree
    return m, nt, nt.nodes["Principled BSDF"]


def _tex(nt, kind, **inputs):
    n = nt.nodes.new(kind)
    for k, v in inputs.items():
        n.inputs[k].default_value = v
    return n


def _coords(nt):
    c = nt.nodes.new("ShaderNodeTexCoord")
    return c.outputs["Object"]


def _ramp(nt, src, stops):
    r = nt.nodes.new("ShaderNodeValToRGB")
    e = r.color_ramp.elements
    while len(e) < len(stops):
        e.new(0.5)
    for el, (p, c) in zip(e, stops):
        el.position = p; el.color = (*c, 1)
    nt.links.new(src, r.inputs[0])
    return r.outputs[0]


def _bump(nt, bsdf, layers):
    prev = None
    for src, strength, dist in layers:
        b = nt.nodes.new("ShaderNodeBump")
        b.inputs["Strength"].default_value = strength
        b.inputs["Distance"].default_value = dist
        nt.links.new(src, b.inputs["Height"])
        if prev:
            nt.links.new(prev, b.inputs["Normal"])
        prev = b.outputs[0]
    nt.links.new(prev, bsdf.inputs["Normal"])


def mat_biscuit(name="biscuit", rough=0.58, broken=False):
    m, nt, b = _nodes(name); co = _coords(nt)
    big = _tex(nt, "ShaderNodeTexNoise", Scale=5.0, Detail=6.0)
    fine = _tex(nt, "ShaderNodeTexNoise", Scale=70.0 if not broken else 38.0, Detail=8.0, Roughness=0.7)
    pores = _tex(nt, "ShaderNodeTexVoronoi", Scale=46.0 if not broken else 24.0)
    for t in (big, fine, pores):
        nt.links.new(co, t.inputs["Vector"])
    lo, hi = ((0.011, 0.0055, 0.0040), (0.034, 0.0165, 0.0110)) if not broken else ((0.017, 0.0075, 0.0045), (0.085, 0.040, 0.023))
    nt.links.new(_ramp(nt, big.outputs[0], [(0.3, lo), (0.75, hi)]), b.inputs["Base Color"])
    pore = _ramp(nt, pores.outputs["Distance"], [(0.0, (0, 0, 0)), (0.28, (1, 1, 1))])
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = 0.28 if broken else 0.7
    _bump(nt, b, [(fine.outputs[0], 0.55 if not broken else 0.9, 0.02 if not broken else 0.05), (pore, 0.25 if not broken else 0.6, 0.012 if not broken else 0.03)])
    return m


def mat_cream(name="cream", speckle=0.0):
    m, nt, b = _nodes(name); co = _coords(nt)
    base = (0.95, 0.785, 0.565)
    b.inputs["Base Color"].default_value = (*base, 1)
    b.inputs["Roughness"].default_value = 0.42
    b.inputs["Subsurface Weight"].default_value = 0.35
    b.inputs["Subsurface Radius"].default_value = (1.0, 0.62, 0.36)
    b.inputs["Subsurface Scale"].default_value = 0.07
    soft = _tex(nt, "ShaderNodeTexNoise", Scale=9.0, Detail=5.0)
    fine = _tex(nt, "ShaderNodeTexNoise", Scale=60.0, Detail=4.0)
    for t in (soft, fine):
        nt.links.new(co, t.inputs["Vector"])
    _bump(nt, b, [(soft.outputs[0], 0.35, 0.05), (fine.outputs[0], 0.12, 0.012)])
    if speckle:
        warp = nt.nodes.new("ShaderNodeVectorMath"); warp.operation = "ADD"
        wn = _tex(nt, "ShaderNodeTexNoise", Scale=22.0, Detail=3.0)
        sc = nt.nodes.new("ShaderNodeVectorMath"); sc.operation = "SCALE"; sc.inputs["Scale"].default_value = 0.09
        nt.links.new(co, wn.inputs["Vector"]); nt.links.new(wn.outputs["Color"], sc.inputs[0])
        nt.links.new(co, warp.inputs[0]); nt.links.new(sc.outputs[0], warp.inputs[1])
        masks = []
        for scale, cut in ((7.0, 0.17), (17.0, 0.20)):
            v = _tex(nt, "ShaderNodeTexVoronoi", Scale=scale); nt.links.new(warp.outputs[0], v.inputs["Vector"])
            sep = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(v.outputs["Color"], sep.inputs[0])
            rad = nt.nodes.new("ShaderNodeMath"); rad.operation = "MULTIPLY"; rad.inputs[1].default_value = cut * speckle
            nt.links.new(sep.outputs[0], rad.inputs[0])
            lt = nt.nodes.new("ShaderNodeMath"); lt.operation = "LESS_THAN"
            nt.links.new(v.outputs["Distance"], lt.inputs[0]); nt.links.new(rad.outputs[0], lt.inputs[1])
            masks.append(lt.outputs[0])
        mx = nt.nodes.new("ShaderNodeMath"); mx.operation = "MAXIMUM"
        nt.links.new(masks[0], mx.inputs[0]); nt.links.new(masks[1], mx.inputs[1])
        mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
        mix.inputs[6].default_value = (*base, 1); mix.inputs[7].default_value = (0.035, 0.018, 0.012, 1)
        nt.links.new(mx.outputs[0], mix.inputs[0]); nt.links.new(mix.outputs[2], b.inputs["Base Color"])
        inv = nt.nodes.new("ShaderNodeMath"); inv.operation = "MULTIPLY_ADD"
        inv.inputs[1].default_value = -0.35; inv.inputs[2].default_value = 0.35
        nt.links.new(mx.outputs[0], inv.inputs[0]); nt.links.new(inv.outputs[0], b.inputs["Subsurface Weight"])
    return m


# ---------- geometry ----------
def _obj(name, mesh, mat, smooth=True):
    o = bpy.data.objects.new(name, mesh); bpy.context.collection.objects.link(o)
    mesh.materials.append(mat)
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    return o


def outline(kind, n, half=1.0, corner=0.3):
    """Closed outline and its outward normals."""
    pts = []
    if kind == "circle":
        for i in range(n):
            a = 2 * math.pi * i / n
            pts.append((half * math.cos(a), half * math.sin(a), math.cos(a), math.sin(a)))
        return pts
    s = half - corner; per = 8 * s + 2 * math.pi * corner; seg = 2 * s; arc = math.pi / 2 * corner
    for i in range(n):
        d = per * i / n; side = 0
        while d > seg + arc and side < 3:
            d -= seg + arc; side += 1
        if d <= seg:
            p, q = Vector((half, -s + d)), Vector((1, 0))
        else:
            a = (d - seg) / corner; q = Vector((math.cos(a), math.sin(a))); p = Vector((s, s)) + corner * q
        r = Matrix.Rotation(side * math.pi / 2, 2); p, q = r @ p, r @ q
        pts.append((p.x, p.y, q.x, q.y))
    return pts


def slab(name, mat, kind="square", half=1.0, corner=0.3, z0=0.0, z1=1.0, edge=0.05, n=360, rows=36, rings=40, disp=None):
    """Solid with rounded edges. disp(co, normal) -> offset vector."""
    ol = outline(kind, n, half, corner); prof = []
    for i in range(1, rings + 1):
        prof.append((None, i / rings, z1))
    for i in range(1, 9):
        a = math.pi / 2 * i / 8; prof.append((edge * (1 - math.sin(a)), None, z1 - edge * (1 - math.cos(a))))
    for i in range(1, rows):
        prof.append((0.0, None, z1 - edge - (z1 - z0 - 2 * edge) * i / rows))
    for i in range(0, 9):
        a = math.pi / 2 * i / 8; prof.append((edge * (1 - math.cos(a)), None, z0 + edge * (1 - math.sin(a))))
    verts = [Vector((0, 0, z1))]; nor = [Vector((0, 0, 1))]
    k = (half - edge) / half
    for inset, t, z in prof:
        for x, y, nx, ny in ol:
            if t is not None:
                verts.append(Vector((x * k * t, y * k * t, z))); nor.append(Vector((0, 0, 1)))
            else:
                verts.append(Vector((x - nx * inset, y - ny * inset, z))); nor.append(Vector((nx, ny, 0)))
    faces = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    for r in range(len(prof) - 1):
        a, b = 1 + r * n, 1 + (r + 1) * n
        faces += [(a + i, b + i, b + (i + 1) % n, a + (i + 1) % n) for i in range(n)]
    faces.append(tuple(1 + (len(prof) - 1) * n + i for i in range(n))[::-1])
    if disp:
        verts = [v + disp(v, q) for v, q in zip(verts, nor)]
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    return _obj(name, me, mat)


def isotype(mat, width):
    """Brand penguin from the real logo, extruded with a rounded edge, centred on the origin."""
    paths = [d for d in re.findall(r'<path class="cls-3" d="([^"]+)"', LOGO.read_text()) if re.match(r"M(68\.84|23\.65|59\.2|51\.72),", d)]
    assert len(paths) == 4, "isotype paths not found in the logo"
    tmp = Path(bpy.app.tempdir) / "iso.svg"
    tmp.write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 125">' + "".join(f'<path d="{d}"/>' for d in paths) + "</svg>")
    before = set(bpy.data.objects); bpy.ops.import_curve.svg(filepath=str(tmp))
    new = [o for o in bpy.data.objects if o not in before]
    pts = [o.matrix_world @ p.co for o in new for s in o.data.splines for p in s.bezier_points]
    lo = Vector(map(min, zip(*pts))); hi = Vector(map(max, zip(*pts))); k = width / (hi.x - lo.x); c = (lo + hi) / 2
    out = []
    for o in new:
        o.data.dimensions = "2D"; o.data.fill_mode = "BOTH"; o.data.resolution_u = 10
        o.data.extrude = 0.020 / k; o.data.bevel_depth = 0.022 / k; o.data.bevel_resolution = 5; o.data.offset = -0.018 / k
        o.data.materials.clear()
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        me.transform(Matrix.Scale(k, 4) @ Matrix.Translation(-c) @ o.matrix_world); bpy.data.objects.remove(o)
        n = _obj("isotype", me, mat, smooth=False); n.modifiers.new("ws", "WEIGHTED_NORMAL"); out.append(n)
    return out


def wafer(name, mat, logo=True, thick=0.17, icing=None):
    """Radius 1, embossed face at +Z."""
    def disp(v, q):
        r = math.hypot(v.x, v.y); a = math.atan2(v.y, v.x); o = Vector()
        rough = noise.fractal(v * 6, 1.0, 2.0, 4) * 0.006
        if q.z > 0.5:
            band = max(0, min(1, (r - 0.80) / 0.02)); ridge = 0.5 + 0.5 * math.tanh(5 * math.cos(44 * a))
            ring = math.exp(-((r - 0.745) / 0.014) ** 2)
            o.z = 0.030 * band * ridge + 0.024 * ring + rough
        else:
            g = 0.5 + 0.5 * math.tanh(5 * math.cos(44 * a)); o = q * (0.018 * g + rough)
        return o
    root = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(root)
    w = slab(name + "_body", mat, "circle", z0=-thick, z1=0, edge=0.045, n=880, rows=8, rings=90, disp=disp); w.parent = root
    if logo:
        for o in isotype(mat, 1.12):
            o.matrix_world = Matrix.Translation((0.0, 0.0, 0.014)) @ o.matrix_world; o.parent = root
        if icing:  # cream shows only through the heart-shaped face
            f = slab(name + "_face", icing, "circle", half=0.325, z0=-0.03, z1=0.034, edge=0.02, n=120, rows=4, rings=24,
                     disp=lambda v, q: q * 0.010 * noise.fractal(v * 7, 1.0, 2.0, 3)); f.location = (-0.045, -0.222, 0); f.parent = root
    return root


def cream_disc(name, mat, radius=0.93, thick=0.17):
    def disp(v, q):
        n = noise.fractal(v * 2.6, 1.0, 2.0, 3)
        return q * (0.03 * n if q.z < 0.5 else 0.012 * n)
    return slab(name, mat, "circle", half=radius, z0=0, z1=thick, edge=0.07, n=300, rows=10, rings=30, disp=disp)


def cookie(biscuit, cream, name="cookie", gap=0.0):
    """Sandwich standing on Z. gap separates the parts for the film."""
    root = bpy.data.objects.new(name, None); bpy.context.collection.objects.link(root)
    top = wafer(name + "_top", biscuit, icing=cream); top.location.z = 0.085 + 0.16 + gap
    mid = cream_disc(name + "_mid", cream); mid.location.z = -0.085
    bot = wafer(name + "_bot", biscuit); bot.rotation_euler.x = math.pi; bot.location.z = -0.085 - 0.16 - gap
    for o in (top, mid, bot):
        o.parent = root
    return root, top, mid, bot


def chunk_meshes(mat, count=12, seed=3):
    """Broken biscuit pieces: flat faceted hulls with eroded faces."""
    rnd = random.Random(seed); out = []
    for i in range(count):
        bm = bmesh.new(); flat = rnd.uniform(0.35, 0.7)
        for _ in range(rnd.randint(9, 14)):
            bm.verts.new((rnd.uniform(-1, 1), rnd.uniform(-0.8, 0.8), rnd.uniform(-1, 1) * flat))
        r = bmesh.ops.convex_hull(bm, input=bm.verts)
        bmesh.ops.delete(bm, geom=list({g for g in r["geom_interior"] + r["geom_unused"] if isinstance(g, bmesh.types.BMVert)}), context="VERTS")
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.05, segments=1, affect="EDGES")
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        for _ in range(3):
            bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > 0.13], cuts=1, use_grid_fill=True)
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bm.normal_update(); off = Vector((i * 7.3, 0, 0))
        for v in bm.verts:
            p = v.co * 3.2 + off
            v.co += v.normal * (0.10 * noise.fractal(p, 0.9, 2.1, 5) - 0.07 * max(0, noise.noise(v.co * 6.5 + off)))
        me = bpy.data.meshes.new(f"chunk{i}"); bm.to_mesh(me); bm.free(); me.materials.append(mat)
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); out.append(me)
    return out


def _place(me, loc, size, rnd, name="bit"):
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    o.location = loc; o.scale = (size,) * 3; o.rotation_euler = [rnd.uniform(0, 6.283) for _ in range(3)]
    return o


def crust(mat, chunks, half=1.0, corner=0.3, z0=0.0, z1=0.34, seed=5, bits=420):
    def disp(v, q):
        c = noise.cell(v * 15) if False else 0
        n = noise.fractal(v * 9, 0.8, 2.1, 5); w = noise.noise(v * 22)
        return q * (0.030 * n + 0.016 * w - 0.012 + c)
    body = slab("crust", mat, half=half, corner=corner, z0=z0, z1=z1, edge=0.05, n=620, rows=34, rings=60, disp=disp)
    rnd = random.Random(seed); ol = outline("square", 1000, half, corner); out = [body]
    for _ in range(bits):
        x, y, nx, ny = rnd.choice(ol); s = 0.018 + 0.045 * rnd.random() ** 2.2; d = -s * 0.45
        out.append(_place(rnd.choice(chunks), (x + nx * d, y + ny * d, rnd.uniform(z0 + 0.02, z1 + 0.012)), s, rnd, "crustbit"))
    return out


def cream_layer(mat, chunks, half=0.985, corner=0.29, z0=0.31, z1=0.98, seed=8, bits=46):
    def disp(v, q):
        n = noise.fractal(v * 1.7, 1.0, 2.0, 3); f = noise.fractal(v * 7, 1.0, 2.0, 3)
        drag = noise.noise(Vector((v.x * 1.5, v.y * 1.5, v.z * 16)))  # knife marks along the side
        return q * (0.022 * n + 0.006 * f + (0.007 * drag if q.z < 0.5 else 0.03 * n))
    body = slab("creamlayer", mat, half=half, corner=corner, z0=z0, z1=z1, edge=0.075, n=520, rows=50, rings=30, disp=disp)
    rnd = random.Random(seed); ol = outline("square", 1000, half, corner); out = [body]
    for _ in range(bits):
        x, y, nx, ny = rnd.choice(ol); s = 0.012 + 0.036 * rnd.random() ** 2
        out.append(_place(rnd.choice(chunks), (x - nx * s * 0.55, y - ny * s * 0.55, rnd.uniform(z0 + 0.08, z1 - 0.1)), s, rnd, "creambit"))
    return out


def rubble(chunks, top=0.98, half=0.9, seed=11, count=230, keep=None):
    """Drop pieces on a height map so they pile instead of floating."""
    rnd = random.Random(seed); G = 90; H = [[top - 0.02] * G for _ in range(G)]; out = []
    sizes = sorted((0.018 + 0.175 * rnd.random() ** 2.6 for _ in range(count)), reverse=True)
    for s in sizes:
        for _ in range(40):
            x = max(-1, min(1, rnd.gauss(0, 0.62))) * half; y = max(-1, min(1, rnd.gauss(0, 0.62))) * half
            if (abs(x) / half) ** 4 + (abs(y) / half) ** 4 < 0.86 and not (keep and keep(x, y, s)):
                break
        ci, cj, r = int((x + 1) / 2 * G), int((y + 1) / 2 * G), max(1, int(s * 0.75 / 2 * G))
        cells = [(i, j) for i in range(max(0, ci - r), min(G, ci + r + 1)) for j in range(max(0, cj - r), min(G, cj + r + 1)) if (i - ci) ** 2 + (j - cj) ** 2 <= r * r]
        base = sorted(H[i][j] for i, j in cells)[int(len(cells) * 0.6)]
        z = base + s * 0.30; o = _place(rnd.choice(chunks), (x, y, z), s, rnd, "rubble")
        o.rotation_euler.x = rnd.gauss(0, 0.5); o.rotation_euler.y = rnd.gauss(0, 0.5); out.append(o)
        for i, j in cells:
            H[i][j] = max(H[i][j], z + s * 0.32 * (1 - 0.5 * ((i - ci) ** 2 + (j - cj) ** 2) / (r * r)))
    return out


# ---------- studio ----------
def _area(name, loc, target, size, power, color=(1, 1, 1), size_y=None):
    l = bpy.data.lights.new(name, "AREA"); l.energy = power; l.color = color; l.size = size
    if size_y:
        l.shape = "RECTANGLE"; l.size_y = size_y
    o = bpy.data.objects.new(name, l); bpy.context.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o


def studio(target=(0, 0, 0.6), key=620, rim=900, fill=110):
    _area("key", (-3.6, -3.2, 5.2), target, 3.2, key, (1, 0.955, 0.90))
    _area("rimR", (3.9, 3.0, 2.6), target, 1.2, rim, (1, 0.97, 0.94), 3.4)
    _area("rimL", (-4.2, 3.2, 1.9), target, 1.0, rim * 0.75, (1, 0.95, 0.93), 3.2)
    _area("fill", (3.6, -4.6, 1.4), target, 4.0, fill, (1, 0.95, 0.93))
    w = bpy.data.worlds.new("w"); bpy.context.scene.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (1, 0.95, 0.93, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.16


def camera(target=(0, 0, 0.62), dist=13.0, elev=22, azim=-90, lens=95):
    c = bpy.data.cameras.new("cam"); c.lens = lens; o = bpy.data.objects.new("cam", c); bpy.context.collection.objects.link(o)
    e, a = math.radians(elev), math.radians(azim); t = Vector(target)
    o.location = t + dist * Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
    o.rotation_euler = (t - o.location).to_track_quat("-Z", "Y").to_euler(); bpy.context.scene.camera = o
    return o


def setup(res, samples):
    bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete()
    s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.samples = samples; s.cycles.use_denoising = True
    p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.get_devices()
    for d in p.devices:
        d.use = d.type == "OPTIX"
    s.cycles.device = "GPU"; s.cycles.denoiser = "OPTIX"; s.cycles.max_bounces = 6; s.cycles.use_adaptive_sampling = True
    s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = res
    s.render.image_settings.file_format = "PNG"; s.render.image_settings.color_mode = "RGBA"
    s.view_settings.view_transform = "Filmic"; s.view_settings.look = "High Contrast"; s.view_settings.exposure = 0.55


def build_cake(biscuit, crumb, speckled, cream):
    ch = chunk_meshes(crumb)
    cr, cl = crust(crumb, ch), cream_layer(speckled, ch)
    ck, *_ = cookie(biscuit, cream, "mini"); ck.scale = (0.50,) * 3; ck.location = (0.20, 0.34, 1.445)
    ck.rotation_euler = Euler((math.radians(70), math.radians(-7), math.radians(-24)))
    rb = rubble(ch, count=390, keep=lambda x, y, s: (abs((y - 0.34) - (x - 0.20) * -0.42) < 0.14 + s * 0.6 and abs(x - 0.20) < 0.46) or (s > 0.05 and math.hypot(x - 0.06, y - 0.06) < 0.40))
    return ch, cr, cl, ck, rb


def main():
    a = argparse.ArgumentParser(); a.add_argument("--shot", default="cake"); a.add_argument("--res", type=int, default=640)
    a.add_argument("--samples", type=int, default=48); a.add_argument("--out", required=True)
    a = a.parse_args(sys.argv[sys.argv.index("--") + 1:]); setup(a.res, a.samples)
    biscuit, crumb = mat_biscuit(), mat_biscuit("crumb", 0.72, True); cream, speckled = mat_cream(), mat_cream("speckled", 1.0)
    if a.shot == "cake":
        build_cake(biscuit, crumb, speckled, cream); bpy.context.view_layer.update()
        for o in list(bpy.context.scene.objects):
            if not o.parent:
                o.matrix_world = Matrix.Rotation(math.radians(33), 4, "Z") @ o.matrix_world
        studio(); camera(target=(0, 0, 0.88), dist=10.2)
    else:
        r, top, mid, bot = cookie(biscuit, cream, gap=0.0 if a.shot == "cookie" else 0.42)
        r.rotation_euler = Euler((math.radians(70 if a.shot == "cookie" else 62), 0, math.radians(20 if a.shot == "cookie" else 34)))
        studio(target=(0, 0, 0)); camera(target=(0, 0, 0), dist=7.4 if a.shot == "cookie" else 9.4, elev=8)
    bpy.context.scene.render.filepath = a.out; bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
