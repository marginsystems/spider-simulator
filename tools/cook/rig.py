"""The avatar and its performances. Blender is x right (the avatar's left), y back, z up, in metres; the avatar looks along -y.
The performances were recorded on the same bones but on another rest pose, so what is carried over is how each bone
stands in the room, not how far it turned from its rest."""
import bpy, math
import numpy as np
from mathutils import Matrix, Vector, Quaternion
FLIP = Matrix.Diagonal((-1, 1, 1))
FACE = ('Eye', 'Jaw', 'Lip', 'lip', 'Tongue', 'Mouth', 'Masseter', 'Caninus', 'Cheek', 'brow', 'Nose')
short = lambda n: n.replace('Bip01 ', '').replace(' ', '_')
other = lambda n: n.replace(' L ', ' # ').replace(' R ', ' L ').replace(' # ', ' R ')

def load(folder):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.fps = 30
    bpy.ops.import_scene.fbx(filepath=folder + '/body.fbx')
    rig = next(o for o in sc.objects if o.type == 'ARMATURE'); mesh = next(o for o in sc.objects if o.type == 'MESH')
    for o in list(sc.objects):
        if o.type == 'EMPTY': bpy.data.objects.remove(o)
    if rig.animation_data: rig.animation_data_clear()
    for b in rig.pose.bones: b.matrix_basis = Matrix()
    bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True); mesh.select_set(True); bpy.context.view_layer.objects.active = rig
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.context.view_layer.update()
    return rig, mesh

def order(rig):
    out = []; stack = [b for b in rig.data.bones if not b.parent]
    while stack: b = stack.pop(0); out.append(b.name); stack += list(b.children)
    return out

def perform(folder, rig, name, first=1, last=None, step=1, mirror=False):
    """How every bone stands, frame by frame: [{bone: Quaternion}], [pelvis position]."""
    sc = bpy.context.scene; old = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=f'{folder}/{name}.fbx'); new = [o for o in bpy.data.objects if o not in old]
    src = next(o for o in new if o.type == 'ARMATURE'); end = int(src.animation_data.action.frame_range[1]); last = min(last or end, end)
    rest = {b.name: b.matrix_local.to_3x3().normalized() for b in rig.data.bones}; names = [n for n in order(rig) if n in src.pose.bones and not any(f in n for f in FACE)]
    fix = {n: (FLIP @ rest[other(n)] @ FLIP).inverted() @ rest[n] for n in names} if mirror else None
    turns, hips = [], []
    for f in range(first, last + 1, step):
        sc.frame_set(f); bpy.context.view_layer.update(); w = src.matrix_world; now = {n: (w @ src.pose.bones[n].matrix).to_3x3().normalized() for n in names}; p = (w @ src.pose.bones['Bip01 Pelvis'].matrix).translation.copy()
        if mirror: now = {n: FLIP @ now[other(n)] @ FLIP @ fix[n] for n in names}; p.x = -p.x
        turns.append({n: m.to_quaternion() for n, m in now.items()}); hips.append(p)
    for o in new: bpy.data.objects.remove(o)
    return turns, hips

def local(rig, turn):
    """From how the bones stand to how each is turned against its rest, which is what a pose bone wants."""
    out = {}
    for b in rig.data.bones:
        if b.name not in turn: continue
        r = b.matrix_local.to_3x3().normalized(); p = b.parent
        if p: rl = p.matrix_local.to_3x3().normalized().inverted() @ r; now = turn[p.name].to_matrix().inverted() @ turn[b.name].to_matrix()
        else: rl = r; now = turn[b.name].to_matrix()
        out[b.name] = (rl.inverted() @ now).to_quaternion()
    return out

def pose(rig, turn, hip):
    for n, q in local(rig, turn).items(): b = rig.pose.bones[n]; b.rotation_mode = 'QUATERNION'; b.rotation_quaternion = q
    b = rig.pose.bones['Bip01 Pelvis']; b.location = b.bone.matrix_local.to_3x3().inverted() @ (hip - b.bone.head_local); bpy.context.view_layer.update()

def studio(size, samples=8, sky=.7, sun=3.2):
    sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; g = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); g.inputs[0].default_value = (.5, .55, .65, 1); g.inputs[1].default_value = sky
    s = bpy.data.lights.new('s', 'SUN'); s.energy = sun; so = bpy.data.objects.new('s', s); so.rotation_euler = (math.radians(55), 0, math.radians(-35)); sc.collection.objects.link(so)
    c = bpy.data.cameras.new('c'); c.clip_start = .01; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.render.resolution_x, sc.render.resolution_y = size
    def shoot(path, at, off, lens=50):
        off = Vector(off); co.location = Vector(at) + off; co.rotation_euler = (-off).to_track_quat('-Z', 'Y').to_euler(); c.lens = lens; sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    return shoot
