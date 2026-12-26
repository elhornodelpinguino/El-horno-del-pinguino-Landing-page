"""Film: the branded cookie opens, shatters into the crust, its cream pours and the rubble rains.

choom -n 1000 -- blender -b --factory-startup -P film.py -- --out DIR --res 1200 --samples 64 [--step 10] [--frames 0-149]
Existing frames are skipped, so an interrupted render resumes.
"""
import argparse, math, random, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy, bmesh
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector
import scene as S

N = 150
CENTER = Vector((0, 0, 1.18))
YAW = math.radians(33)


def clamp(x): return max(0.0, min(1.0, x))
def seg(t, a, b): return clamp((t - a) / (b - a))
def smooth(x): return x * x * (3 - 2 * x)
def inout(x): return 4 * x ** 3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2
def out3(x): return 1 - (1 - x) ** 3
def mix(a, b, t): return a + (b - a) * t


def fracture(root, mat_in, cells, seed):
    """Cut a wafer (body, logo, icing) into Voronoi shards with closed, crumbly breaks."""
    bpy.context.view_layer.update(); rnd = random.Random(seed); inv = root.matrix_world.inverted(); out = []
    seeds = []
    while len(seeds) < cells:
        a, r = rnd.uniform(0, 6.283), 0.95 * math.sqrt(rnd.random())
        p = Vector((r * math.cos(a), r * math.sin(a), -0.08 + rnd.uniform(-0.03, 0.03)))
        if all((p - q).length > 0.22 for q in seeds):
            seeds.append(p)
    parts = []
    for o in root.children:
        bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(inv @ o.matrix_world); parts.append((bm, o.data.materials[0]))
    for i, c in enumerate(seeds):
        near = sorted((q for q in seeds if q is not c), key=lambda q: (q - c).length)[:12]
        piece = bpy.data.objects.new(f"shard{seed}_{i}", None); bpy.context.collection.objects.link(piece); n = 0
        for bm0, mat in parts:
            bm = bm0.copy()
            for q in near:
                r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(c + q) / 2, plane_no=q - c, clear_outer=True)
                cut = [e for e in r["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
                if cut:
                    for f in bmesh.ops.holes_fill(bm, edges=cut, sides=0)["faces"]:
                        f.material_index = 1; f.smooth = False
                if not bm.verts:
                    break
            if len(bm.verts) > 3:
                bmesh.ops.translate(bm, verts=bm.verts[:], vec=-c)
                me = bpy.data.meshes.new(piece.name); bm.to_mesh(me); me.materials.append(mat); me.materials.append(mat_in)
                o = bpy.data.objects.new(piece.name + "_m", me); bpy.context.collection.objects.link(o); o.parent = piece; n += 1
            bm.free()
        if n:
            out.append((piece, c, rnd.random(), Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized()))
    for bm, _ in parts:
        bm.free()
    return out


def show(o, on):
    for x in [o, *o.children_recursive]:
        x.hide_render = not on


class Film:
    def __init__(self):
        biscuit, crumb = S.mat_biscuit(), S.mat_biscuit("crumb", 0.72, True)
        plain, speck = S.mat_cream(), S.mat_cream("speckled", 1.0)
        self.ch, cr, cl, self.mini, self.rub = S.build_cake(biscuit, crumb, speck, plain)
        self.crust, self.crustbits = cr[0], cr[1:]
        self.layer, self.layerbits = cl[0], cl[1:]
        self.root = bpy.data.objects.new("cakeroot", None); bpy.context.collection.objects.link(self.root)
        for o in [*cr, *cl, self.mini, *self.rub]:
            o.parent = self.root
        self.rest = {o: (o.location.copy(), o.rotation_euler.copy(), o.scale.copy()) for o in [*self.crustbits, *self.layerbits, *self.rub, self.mini]}
        self.ck, self.top, self.mid, self.bot = S.cookie(biscuit, plain, "hero")
        # the poured cream is one mesh: cookie filling -> cake layer
        d = S.slab("disc", plain, "circle", half=0.93, z0=-0.085, z1=0.085, edge=0.07, n=520, rows=50, rings=30,
                   disp=lambda v, q: q * (0.03 if q.z < 0.5 else 0.012) * S.noise.fractal(v * 2.6, 1.0, 2.0, 3))
        n = len(d.data.vertices); a = np.empty(n * 3); d.data.vertices.foreach_get("co", a); a = a.reshape(-1, 3)
        r = math.radians(-35); self.A = np.c_[a[:, 0] * math.cos(r) - a[:, 1] * math.sin(r), a[:, 0] * math.sin(r) + a[:, 1] * math.cos(r), a[:, 2]]
        b = np.empty(n * 3); self.layer.data.vertices.foreach_get("co", b); self.B = b.reshape(-1, 3).copy()
        bpy.data.objects.remove(d)
        h = (self.A[:, 2] - self.A[:, 2].min()) / np.ptp(self.A[:, 2]); rr = np.hypot(self.A[:, 0], self.A[:, 1]) / 0.95
        self.delay = 0.42 * h + 0.14 * rr
        self.mixnode = next(x for x in speck.node_tree.nodes if x.type == "MIX")
        self.speckcol = tuple(self.mixnode.inputs[7].default_value); self.basecol = tuple(self.mixnode.inputs[6].default_value)
        self.shards = [(self.top, fracture(self.top, crumb, 17, 4)), (self.bot, fracture(self.bot, crumb, 15, 9))]
        rnd = random.Random(21); self.swirl = []
        for i in range(560):
            s = 0.02 + 0.085 * rnd.random() ** 2.2; k = i % 2
            a, r = rnd.uniform(0, 6.283), 0.92 * math.sqrt(rnd.random())
            o = S._place(rnd.choice(self.ch), (0, 0, 0), s, rnd, "swirl")
            end = Vector((rnd.uniform(-0.88, 0.88), rnd.uniform(-0.88, 0.88), rnd.uniform(0.08, 0.28)))
            self.swirl.append((o, k, Vector((r * math.cos(a), r * math.sin(a), -0.08)), end, s, rnd.random(), rnd.uniform(0.7, 1.5), o.rotation_euler.copy()))
        S.studio(target=(0, 0, 0.9)); self.cam = S.camera()

    def cookie_matrix(self, t):
        turn = inout(seg(t, 0.0, 0.17)); op = inout(seg(t, 0.15, 0.31)); lay = inout(seg(t, 0.33, 0.49))
        rx = mix(mix(74, 61, op), 0, lay); rz = mix(mix(-34, 16, turn), 34, op)
        ry = mix(-10, 0, turn)
        c = CENTER + Vector((0, 0, 0.05 * math.sin(t * 22) * (1 - lay) + mix(0, 0.42, lay)))
        return Matrix.Translation(c) @ Euler((math.radians(rx), math.radians(ry), math.radians(rz))).to_matrix().to_4x4()

    def pose(self, t):
        yaw = YAW + math.radians(mix(-70, 0, out3(seg(t, 0.34, 1.0))))
        self.root.rotation_euler.z = yaw; RZ = Matrix.Rotation(yaw, 4, "Z")
        M = self.cookie_matrix(t); gap = 0.62 * inout(seg(t, 0.16, 0.31)); t0 = 0.315
        whole = t < t0; loc = {}
        for part, sgn in ((self.top, 1), (self.bot, -1)):
            part.location.z = sgn * (0.085 + 0.16 + gap); show(part, whole)
            loc[part] = Matrix.Translation((0, 0, part.location.z)) @ part.rotation_euler.to_matrix().to_4x4()
        self.ck.matrix_world = M; self.mid.hide_render = t >= 0.5; self.mid.location.z = -0.085
        M0 = self.cookie_matrix(t0)
        for k, (part, shards) in enumerate(self.shards):
            W = M0 @ loc[part]
            for piece, c, r, ax in shards:
                show(piece, not whole)
                if whole:
                    continue
                p0 = W @ c; q0 = W.to_quaternion(); d = p0 - CENTER
                b = out3(seg(t, t0, t0 + 0.13)); f = seg(t, t0 + 0.05 + 0.05 * r, t0 + 0.19 + 0.05 * r); e = f * f * (3 - 2 * f)
                p = p0 + d.normalized() * b * (0.24 + 0.36 * r) + ax * 0.10 * b
                ang = math.atan2(p.y, p.x) + 2.6 * e; rad = mix(math.hypot(p.x, p.y), 0.25 + 0.5 * r, e)
                p = Vector((rad * math.cos(ang), rad * math.sin(ang), mix(p.z, 0.16, e ** 1.5)))
                q = Quaternion(ax, 2.2 * b * (0.4 + r) + 5 * e) @ q0; s = mix(1, 0.22, e)
                if f >= 1: s = 0.0001
                piece.matrix_world = Matrix.LocRotScale(p, q, (s,) * 3)
        for o, k, src, end, s, r, sw, rot in self.swirl:
            f = seg(t, t0 + 0.01 + 0.09 * r, t0 + 0.14 + 0.13 * r); o.hide_render = f <= 0 or t > 0.60
            if o.hide_render:
                continue
            p0 = M0 @ loc[self.shards[k][0]] @ src; e = smooth(f); bulge = math.sin(math.pi * min(1, f * 1.15)) if f < 0.87 else 0
            p1 = RZ @ end; a0, a1 = math.atan2(p0.y, p0.x), math.atan2(p1.y, p1.x)
            ang = mix(a0, a1 + 2 * math.pi * round((a0 - a1) / (2 * math.pi)) + 2 * math.pi * (1 if sw > 0.9 else 0), e)
            rad = mix(math.hypot(p0.x, p0.y), math.hypot(p1.x, p1.y), e) + 0.55 * sw * bulge * (1 - e * 0.6)
            o.location = (rad * math.cos(ang), rad * math.sin(ang), mix(p0.z, p1.z, e ** 1.7) + 0.12 * bulge)
            o.rotation_euler = Euler((rot.x + 7 * e * sw, rot.y + 5 * e, rot.z)); g = s * out3(seg(f, 0, 0.12)); o.scale = (g,) * 3
        # crust packs up from the plate
        g = smooth(seg(t, 0.43, 0.57)); self.crust.hide_render = g <= 0; self.crust.scale = (mix(0.90, 1, g), mix(0.90, 1, g), max(0.03, g))
        for i, o in enumerate(self.crustbits):
            k = out3(seg(g, 0.35 + 0.5 * ((i * 37) % 100) / 100, 1)); o.hide_render = k <= 0; l, _, sc = self.rest[o]
            o.scale = sc * max(k, 1e-4); o.location = (l.x, l.y, l.z * g)
        # cream pours
        m = seg(t, 0.50, 0.74); self.layer.hide_render = t < 0.5
        if t >= 0.5:
            M4 = np.array(RZ.inverted() @ M); src = self.A @ M4[:3, :3].T + M4[:3, 3]
            x = np.clip((m * 1.0 - self.delay * 0.95) / 0.46, 0, 1); e = (x * x * (3 - 2 * x))[:, None]
            v = src * (1 - e) + self.B * e; neck = 1 - 0.42 * np.sin(np.pi * e[:, 0]) * (1 - m) ** 0.6
            v[:, 0] *= neck; v[:, 1] *= neck
            wob = 0.05 * math.sin(26 * (t - 0.74)) * math.exp(-18 * max(0, t - 0.74)) * smooth(seg(t, 0.70, 0.75))
            hit = seg(t, 0.905, 0.92); wob += -0.035 * math.sin(math.pi * seg(t, 0.905, 0.945)) * hit
            v[:, 2] = 0.31 + (v[:, 2] - 0.31) * (1 + wob); self.layer.data.vertices.foreach_set("co", v.ravel()); self.layer.data.update()
            k = smooth(seg(m, 0.25, 0.95)); self.mixnode.inputs[7].default_value = [mix(a, b, k) for a, b in zip(self.basecol, self.speckcol)]
        for o in self.layerbits:
            k = out3(seg(t, 0.72, 0.77)); o.hide_render = k <= 0; o.scale = self.rest[o][2] * max(k, 1e-4)
        # rubble rain, then the small branded cookie
        for i, o in enumerate(self.rub):
            l, ro, sc = self.rest[o]; r = ((i * 61) % 97) / 97; big = i / len(self.rub)
            a = 0.70 + 0.13 * (0.55 * big + 0.45 * r); f = seg(t, a, a + 0.075); o.hide_render = f <= 0
            z = 1.75 * (1 - f * f) if f < 1 else 0.05 * abs(math.sin(math.pi * seg(t, a + 0.075, a + 0.105))) * (1 - big)
            o.scale = sc * max(1e-4, out3(seg(f, 0, 0.3))); o.location = (l.x * mix(1.25, 1, f), l.y * mix(1.25, 1, f), l.z + z); o.rotation_euler = Euler((ro.x + 5 * (1 - f), ro.y + 4 * (1 - f) * (r - 0.5), ro.z))
        l, ro, _ = self.rest[self.mini]; f = seg(t, 0.835, 0.91); show(self.mini, f > 0)
        rock = math.radians(7) * math.sin(math.pi * 3 * seg(t, 0.91, 0.985)) * (1 - seg(t, 0.91, 0.985))
        self.mini.location = (l.x, l.y, l.z + 1.2 * (1 - f * f)); self.mini.scale = (0.5 * max(1e-3, out3(seg(f, 0, 0.35))),) * 3; self.mini.rotation_euler = Euler((ro.x + rock, ro.y, ro.z + math.radians(200) * (1 - f)))
        # camera: from the logo close-up to the finished cake
        w = inout(seg(t, 0.14, 0.40)); z = inout(seg(t, 0.80, 1.0))
        tgt = Vector((0, 0, mix(1.18, 0.95, w) - 0.05 * z)); dist = mix(mix(7.6, 11.0, w), 9.0, z); el = math.radians(mix(mix(6, 17, w), 22, z))
        self.cam.location = tgt + dist * Vector((0, -math.cos(el), math.sin(el)))
        self.cam.rotation_euler = (tgt - self.cam.location).to_track_quat("-Z", "Y").to_euler()


def main():
    a = argparse.ArgumentParser(); a.add_argument("--out", required=True); a.add_argument("--res", type=int, default=320)
    a.add_argument("--samples", type=int, default=24); a.add_argument("--step", type=int, default=1); a.add_argument("--frames", default=f"0-{N-1}")
    a = a.parse_args(sys.argv[sys.argv.index("--") + 1:]); S.setup(a.res, a.samples); out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    lo, hi = map(int, a.frames.split("-")); todo = [i for i in range(lo, hi + 1, a.step) if not (out / f"f{i:03d}.png").exists()]
    if not todo:
        return print("nothing to render")
    film = Film(); bpy.context.scene.render.use_persistent_data = False
    for i in todo:
        film.pose(i / (N - 1)); bpy.context.scene.render.filepath = str(out / f"f{i:03d}.png"); bpy.ops.render.render(write_still=True); print("FRAME", i, flush=True)


if __name__ == "__main__":
    main()
