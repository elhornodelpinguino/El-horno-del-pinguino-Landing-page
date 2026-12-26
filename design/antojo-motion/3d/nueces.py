"""Four walnut pieces for the falling nuts of option 04.
choom -n 1000 -- blender -b --factory-startup -P nueces.py -- <out dir>"""
import math, sys
from pathlib import Path
sys.dont_write_bytecode = True; sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy
from mathutils import Euler, Vector, noise
import scene as S, sabores as B
S.setup(260, 48); out = Path(sys.argv[sys.argv.index("--") + 1])
m = B.mat_glossy("nut", [(0.30, (0.20, 0.075, 0.020)), (0.52, (0.52, 0.26, 0.085)), (0.75, (0.80, 0.52, 0.24))], 2.6, 0.5, 0.15, 0.2, (0.35, 0.03), 8.0)
def half(seed):
    def d(v):
        w = v + Vector((seed, 0, 0)); warp = Vector((noise.noise(w * 1.7), noise.noise(w * 1.7 + Vector((9, 0, 0))), 0)) * 0.55
        fold = abs(noise.noise((w + warp) * 2.6)); groove = math.exp(-(v.x / 0.10) ** 2)
        r = 1 + 0.30 * min(fold * 2.4, 0.9) - 0.12 - 0.24 * groove + 0.02 * noise.noise(w * 14)
        return Vector((v.x * r * 0.86, v.y * r * 1.08, v.z * r * (0.62 if v.z > 0 else 0.30)))
    return B.lathe("nut", m, lambda u: (math.sin(math.pi * u) + 1e-5, math.cos(math.pi * u)), 200, 260, d)
S.studio(target=(0, 0, 0), key=420, rim=420, fill=110); S.camera(target=(0, 0, 0), dist=11, elev=38, lens=140)
for i, (seed, rot) in enumerate(((1, (10, -12, 30)), (7, (35, 20, 110)), (13, (150, 10, 60)), (21, (-20, 30, -40)))):
    o = half(seed) if i < 3 else B.lumps(m, 1, 5, 1.0, 0.7, 6) and bpy.data.objects.new("bit", bpy.data.meshes["lump"])
    if i == 3: bpy.context.collection.objects.link(o); o.scale = (0.85,) * 3
    o.rotation_euler = Euler([math.radians(a) for a in rot]); bpy.context.scene.render.filepath = str(out / f"nut{i}.png"); bpy.ops.render.render(write_still=True); bpy.data.objects.remove(o)
