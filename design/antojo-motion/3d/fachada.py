"""Night facade for option 03. One render per light, added together in the browser.
blender -b --python-exit-code 1 -P fachada.py -- <d|m> <px per unit> <samples> <out dir> [names,comma]"""
import bpy, sys, json, math, random, re, tempfile
from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parent
V, PX, SAMPLES, OUT = sys.argv[sys.argv.index("--") + 1:][:4]; ONLY = (sys.argv[sys.argv.index("--") + 1:] + [""] * 5)[4]
PX = int(PX); OUT = Path(OUT); J = json.loads((ROOT / "03-vitrina/layout.json").read_text()); L = J[V]
TILT = math.radians(14); G = L["ground"]; rnd = random.Random(4)
Z = lambda sy: (G - sy) / math.cos(TILT)

bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete()
S = bpy.context.scene; S.render.engine = "CYCLES"; S.cycles.samples = int(SAMPLES); S.cycles.use_denoising = True
p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.get_devices()
for d in p.devices: d.use = d.type == "OPTIX"
S.cycles.device = "GPU"; S.cycles.denoiser = "OPTIX"; S.cycles.max_bounces = 5; S.cycles.sample_clamp_indirect = 4
S.view_settings.view_transform = "Standard"; S.render.image_settings.file_format = "PNG"; S.render.image_settings.color_mode = "RGB"
S.world = bpy.data.worlds.new("w"); S.world.use_nodes = True; BG = S.world.node_tree.nodes["Background"]

def mat(name, col, rough=.4, metal=0, coat=0, emit=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*col, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal; b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = .08
    if emit: b.inputs["Emission Color"].default_value = (*emit, 1); b.inputs["Emission Strength"].default_value = 0
    return m
def node(m, kind, **kw):
    n = m.node_tree.nodes.new(kind)
    for k, v in kw.items(): n.inputs[k].default_value = v
    return n
def box(name, x, z, w, h, y0, y1, m, bevel=.004):
    """x, z lower left; y0 back, y1 front (towards the camera is negative y)"""
    me = bpy.data.meshes.new(name); o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
    v = [(a, b, c) for a in (x, x + w) for b in (y1, y0) for c in (z, z + h)]
    me.from_pydata(v, [], [(0, 4, 5, 1), (2, 3, 7, 6), (0, 1, 3, 2), (4, 6, 7, 5), (1, 5, 7, 3), (0, 2, 6, 4)]); me.materials.append(m)
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 3; me.shade_smooth(); b.harden_normals = True
    return o

# glazed tiles: a real mesh, every tile a little tilted, so each one catches the light differently
tile = mat("tile", (.16, .016, .062), .16, coat=.6); info = node(tile, "ShaderNodeVertexColor"); info.layer_name = "c"
tile.node_tree.links.new(info.outputs[0], tile.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
n = node(tile, "ShaderNodeTexNoise", Scale=26); co = node(tile, "ShaderNodeTexCoord"); bp = node(tile, "ShaderNodeBump", Strength=.12, Distance=.02)
tile.node_tree.links.new(co.outputs["Object"], n.inputs["Vector"]); tile.node_tree.links.new(n.outputs["Fac"], bp.inputs["Height"]); tile.node_tree.links.new(bp.outputs[0], tile.node_tree.nodes["Principled BSDF"].inputs["Normal"])
grout = mat("grout", (.030, .006, .014), .9); X0, X1 = L["x0"] - .3, L["x1"] + .3
box("wall", X0, -.05, X1 - X0, 1.3, .1, .004, grout, 0)
tw, th, gap = (.036, .108, .0028); vs, fs, cs = [], [], []; base = .075
for r in range(int((Z(-.12) - base) / th) + 1):
    for c in range(int((X1 - X0) / tw) + 1):
        x = X0 + c * tw; z = base + r * th; a, b2 = rnd.gauss(0, .011), rnd.gauss(0, .007); k = rnd.uniform(.72, 1.25); hue = rnd.random()
        e = .004; i = len(vs)
        def P(u, w, d): return (x + u, -d - (u - tw / 2) * a * 1.6 - (w - th / 2) * b2, z + w)
        for m2, d in ((0, 0), (e, .007)):
            q = gap / 2 + m2; vs += [P(q, q, d), P(tw - q, q, d), P(tw - q, th - q, d), P(q, th - q, d)]
        fs += [(i + 4, i + 5, i + 6, i + 7)] + [(i + j, i + (j + 1) % 4, i + 4 + (j + 1) % 4, i + 4 + j) for j in range(4)]
        cs += [((.27 + .06 * hue) * k, (.050 + .035 * hue) * k, (.135 + .09 * hue) * k, 1)] * 8
me = bpy.data.meshes.new("tiles"); me.from_pydata(vs, [], fs); at = me.color_attributes.new("c", "FLOAT_COLOR", "POINT")
for i, c in enumerate(cs): at.data[i].color = c
me.materials.append(tile); S.collection.objects.link(bpy.data.objects.new("tiles", me))

lac = mat("lacquer", (.30, .010, .070), .22, coat=1); brass = mat("brass", (.78, .46, .16), .24, 1); stone = mat("stone", (.045, .022, .026), .45); dark = mat("dark", (.012, .005, .008), .5)
box("plinth", X0, 0, X1 - X0, base, .02, -.022, stone, .006)

# wet pavement: slabs with puddles where the roughness drops
wet = mat("wet", (.020, .012, .017), .3); nt = wet.node_tree; b = nt.nodes["Principled BSDF"]
co = node(wet, "ShaderNodeTexCoord"); n1 = node(wet, "ShaderNodeTexNoise", Scale=3.2, Detail=3); n2 = node(wet, "ShaderNodeTexNoise", Scale=130, Detail=4); rp = nt.nodes.new("ShaderNodeValToRGB"); bp = node(wet, "ShaderNodeBump", Strength=.22, Distance=.004)
rp.color_ramp.elements[0].position = .40; rp.color_ramp.elements[0].color = (.045,) * 3 + (1,); rp.color_ramp.elements[1].position = .62; rp.color_ramp.elements[1].color = (.30,) * 3 + (1,)
for q in (n1, n2): nt.links.new(co.outputs["Object"], q.inputs["Vector"])
nt.links.new(n1.outputs["Fac"], rp.inputs[0]); nt.links.new(rp.outputs[0], b.inputs["Roughness"]); nt.links.new(n2.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])
x = X0; b.inputs["Specular IOR Level"].default_value = .9
box("street", X0, -.08, X1 - X0, .06, .1, -3, dark, 0)
while x < X1:
    for r in range(5): box("slab", x + (.17 if r % 2 else 0), -.03, .337, .03 + rnd.uniform(-.0006, .0006), -.022 - r * .2, -.022 - r * .2 - .197, wet, .002)
    x += .34

LIGHTS = {}
def lamp(x, z, col, name):
    """gooseneck lamp over a window"""
    cu = bpy.data.curves.new("neck", "CURVE"); cu.dimensions = "3D"; sp = cu.splines.new("BEZIER"); sp.bezier_points.add(2); cu.bevel_depth = .0045
    for bz, q in zip(sp.bezier_points, [(x, 0, z + .025), (x, -.06, z + .058), (x, -.10, z + .022)]): bz.co = q; bz.handle_left_type = bz.handle_right_type = "AUTO"
    cu.materials.append(brass); S.collection.objects.link(bpy.data.objects.new("neck", cu))
    bpy.ops.mesh.primitive_cone_add(vertices=48, radius1=.044, radius2=.010, depth=.034, end_fill_type="NOTHING", location=(x, -.10, z + .012)); o = bpy.context.object; o.data.materials.append(brass); o.modifiers.new("s", "SOLIDIFY").thickness = .002; o.data.shade_smooth()
    m = mat("bulb-" + name, (1, 1, 1), .5, emit=col); bpy.ops.mesh.primitive_uv_sphere_add(radius=.013, location=(x, -.10, z - .002)); bpy.context.object.data.materials.append(m)
    ld = bpy.data.lights.new(name, "SPOT"); ld.color = col; ld.spot_size = 2.7; ld.spot_blend = 1; ld.shadow_soft_size = .02; ld.energy = 0; o = bpy.data.objects.new(name, ld); o.location = (x, -.10, z - .016); o.rotation_euler = (math.radians(-24), 0, 0); S.collection.objects.link(o)
    return [(m, 9), (ld, 11)]
def frame(x, z, w, h, t, m):
    box("f", x - t, z + h, w + 2 * t, t, .01, -.045, m); box("f", x - t, z, t, h, .01, -.04, m); box("f", x + w, z, t, h, .01, -.04, m)

for w, (x, sy, ww, hh) in zip(J["windows"], L["rects"]):
    z = Z(sy + hh); h = Z(sy) - z; t = .026 if V == "d" else .015; m = mat("photo", (0, 0, 0), .2, emit=(0, 0, 0)); b = m.node_tree.nodes["Principled BSDF"]
    im = node(m, "ShaderNodeTexImage"); im.image = bpy.data.images.load(str(ROOT / f"03-vitrina/assets/{w['photo']}-{V}.webp"))
    mx = node(m, "ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs[0].default_value = .8; mx.inputs[7].default_value = (*w["light"], 1)
    m.node_tree.links.new(im.outputs[0], mx.inputs[6]); m.node_tree.links.new(mx.outputs[2], b.inputs["Emission Color"])
    me = bpy.data.meshes.new("pane"); me.from_pydata([(x, -.012, z), (x + ww, -.012, z), (x + ww, -.012, z + h), (x, -.012, z + h)], [], [(0, 1, 2, 3)]); uv = me.uv_layers.new()
    for q, c in zip(uv.data, [(0, 0), (1, 0), (1, 1), (0, 1)]): q.uv = c
    me.materials.append(m); S.collection.objects.link(bpy.data.objects.new("pane", me))
    frame(x, z, ww, h, t, lac); box("sill", x - t - .015, z - .022, ww + 2 * t + .03, .022, .01, -.075, brass, .005)
    ls = [(m, 4.2)]; ar = bpy.data.lights.new("spill", "AREA"); ar.shape = "RECTANGLE"; ar.size = ww * 1.5; ar.size_y = .3; ar.color = w["light"]; ar.energy = 0; ao = bpy.data.objects.new("spill", ar); ao.location = (x + ww / 2, -.75, z + h * .55); ao.rotation_euler = (math.radians(78), 0, 0); S.collection.objects.link(ao); ls.append((ar, 1.5))
    for q in ([.25, .75] if V == "d" else [.5]): ls += lamp(x + ww * q, z + h + t + .040, w["light"], w["id"])
    LIGHTS[w["id"]] = (ls, x + ww / 2, ww / 2 + (.85 if V == "d" else .36))

# door
x, sy, dw, dh = L["door"]; z = .02; h = Z(sy) - z; warm = (1, .42, .09); t = .034 if V == "d" else .022; glass = mat("doorglass", (.05, .02, .01), .25, emit=warm)
box("step", x - .07, 0, dw + .14, .02, 0, -.12, stone); frame(x, z, dw, h, t, lac); q = dw * .13
box("stile", x, z, q, h, 0, -.028, lac); box("stile", x + dw - q, z, q, h, 0, -.028, lac); box("rail", x, z + h - q, dw, q, 0, -.028, lac); box("rail", x, z, dw, h * .2, 0, -.028, lac)
box("glass", x + q, z + h * .2, dw - 2 * q, h * .8 - q, 0, -.012, glass, 0); box("handle", x + dw - q * .68, z + h * .36, .011, h * .2, -.045, -.058, brass, .004)
ar = bpy.data.lights.new("spill", "AREA"); ar.shape = "RECTANGLE"; ar.size = dw * 2; ar.size_y = .3; ar.color = warm; ar.energy = 0; ao = bpy.data.objects.new("spill", ar); ao.location = (x + dw / 2, -.75, z + h * .55); ao.rotation_euler = (math.radians(78), 0, 0); S.collection.objects.link(ao)
LIGHTS["puerta"] = ([(glass, 1.5), (ar, 2.2)] + lamp(x + dw / 2, z + h + t + .040, warm, "puerta"), x + dw / 2, dw / 2 + (.85 if V == "d" else .36))

# the real logo as an illuminated sign
sx, sy, sw = L["sign"]; svg = (ROOT / "src/assets/logo-horizontal.svg").read_text(); k = sw / 864.51
SIGN = {"cls-3": ("sign", (1, .032, .10)), "cls-2": ("sign", (1, .085, .012))}; ls = []
for cls, (nm, col) in SIGN.items():
    ds = re.findall(r'class="%s"[^>]*? d="([^"]+)"' % cls, svg); f = Path(tempfile.mkdtemp()) / "l.svg"
    f.write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 864.51 121.87">' + "".join(f'<path d="{d}"/>' for d in ds) + "</svg>")
    was = set(bpy.data.objects); bpy.ops.import_curve.svg(filepath=str(f)); new = [o for o in bpy.data.objects if o not in was]; assert new, cls
    m = mat("sign-" + cls, tuple(.35 + .3 * c for c in col), .35, emit=col)
    for o in new:
        o.data.materials.clear(); o.data.materials.append(m); o.data.extrude = 0; o["sign"] = 1
    ls.append((m, 9))
bpy.context.view_layer.update(); objs = [o for o in bpy.data.objects if o.get("sign")]
bb = [o.matrix_world @ __import__("mathutils").Vector(c) for o in objs for c in o.bound_box]; lo = min(v.x for v in bb); hi = max(v.x for v in bb); top = max(v.y for v in bb); f = sw / (hi - lo)
from mathutils import Matrix
M = Matrix.Translation((sx, -.03, Z(sy))) @ Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix.Scale(f, 4) @ Matrix.Translation((-lo, -top, 0))
for o in objs: o.data.extrude = .006 / f / o.scale.x; o.matrix_world = M @ o.matrix_world
LIGHTS["letrero"] = (ls, sx + sw / 2, sw / 2 + (.55 if V == "d" else .3))

cd = bpy.data.cameras.new("c"); cd.type = "ORTHO"; cam = bpy.data.objects.new("c", cd); S.collection.objects.link(cam); S.camera = cam; cam.rotation_euler = (math.pi / 2 - TILT, 0, 0)
sun = bpy.data.lights.new("moon", "SUN"); sun.color = (.72, .55, 1); sun.angle = .3; so = bpy.data.objects.new("moon", sun); so.rotation_euler = (math.radians(42), math.radians(-28), 0); S.collection.objects.link(so)
def shot(name, a, b):
    n = round((b - a) * PX); S.render.resolution_x = n; S.render.resolution_y = PX; cd.ortho_scale = max(b - a, 1)
    v = G - .5; c = math.cos(TILT); s = math.sin(TILT)   # v: ground line sits this far below the centre
    cam.location = ((a + b) / 2, -4 * c - 0, 0); cam.location.z = 4 * s + v / c
    S.render.filepath = str(OUT / f"{name}.png"); bpy.ops.render.render(write_still=True)
def power(t, v):
    if isinstance(t, bpy.types.Material): t.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = v
    else: t.energy = v
OUT.mkdir(parents=True, exist_ok=True); want = set(filter(None, ONLY.split(","))); meta = {"base": [], "luz": {}}
sun.energy = 1.5; BG.inputs[0].default_value = (.16, .08, .24, 1); BG.inputs[1].default_value = .35
n = 4 if V == "d" else 2; st = (L["x1"] - L["x0"]) / n
for i in range(n):
    a = L["x0"] + i * st; meta["base"].append([a, st])
    if not want or f"base{i}" in want: shot(f"base{i}", a, a + st)
sun.energy = 0; BG.inputs[1].default_value = 0
for name, (ls, cx, half) in LIGHTS.items():
    a, b = max(cx - half, L["x0"]), min(cx + half, L["x1"]); meta["luz"][name] = [a, b - a]
    if want and name not in want: continue
    for t, v in ls: power(t, v)
    shot(name, a, b)
    for t, v in ls: power(t, 0)
(OUT / "meta.json").write_text(json.dumps(meta))
