"""The cook, from the originals to one GLB without pictures: blender -b -P tools/cook/build.py -- <originals> <out> [picture] [--phone]
Splits the avatar into what it wears, rounds it off, gives it slippers, socks and a mug, and carries over the performances."""
import sys, math, json; sys.path.insert(0, 'tools/cook'); import rig as R, grasp, bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector, Quaternion
from mathutils.bvhtree import BVHTree
D, OUT = sys.argv[sys.argv.index('--') + 1:][:2]; FINE = '--phone' not in sys.argv; rng = np.random.default_rng(7); say = lambda *a: print('##', *a, flush=True)
rig, body = R.load(D); sc = bpy.context.scene; rig.name = 'cook'; bone = lambda n: rig.data.bones['Bip01 ' + n]

# ---------------------------------------------------------------- what it wears, told apart by its place in the picture
def part_of(f, uv, me):
    m = me.materials[f.material_index].name
    if 'head' in m: return 'head'
    if 'opacity' in m: return 'hair'
    u = sum(uv[l].uv.x for l in f.loop_indices) / f.loop_total; v = 1 - sum(uv[l].uv.y for l in f.loop_indices) / f.loop_total; z = f.center.z
    if z < 1.1 and v < .47 and (u < .31 or u > .69): return 'trousers'
    if .73 < v and z < .16: return 'shoes'
    if .727 < v and (u < .26 or u > .74): return 'arms'
    if v > .885 and .42 < u < .58: return 'tee'
    return 'shirt'
def cut(ob, faces, name):
    c = ob.copy(); c.data = ob.data.copy(); c.name = c.data.name = name; sc.collection.objects.link(c); keep = set(faces)
    bm = bmesh.new(); bm.from_mesh(c.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in keep], context='FACES'); bm.to_mesh(c.data); bm.free()
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); c.data.materials.clear(); c.data.materials.append(m)
    for f in c.data.polygons: f.material_index = 0; f.use_smooth = True
    if c.data.has_custom_normals: bpy.context.view_layer.objects.active = c; bpy.ops.mesh.customdata_custom_splitnormals_clear()
    return c
groups = {}; uv = body.data.uv_layers[0].data
for f in body.data.polygons: groups.setdefault(part_of(f, uv, body.data), []).append(f.index)
say({k: len(v) for k, v in groups.items()})
parts = {k: cut(body, v, k) for k, v in groups.items()}
shoes = parts.pop('shoes'); feet = {s: np.array([v.co[:] for v in shoes.data.vertices if (v.co.x < 0) == (s == 'R')]) for s in 'LR'}; bpy.data.objects.remove(shoes)
for s, p in feet.items(): say('shoe', s, p.min(0).round(3), p.max(0).round(3))

# Rounded off without getting thinner: the net is moved until the smooth surface passes through the old corners again.
def rounder(ob, level):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.mesh.tris_convert_to_quads(face_threshold=.9, shape_threshold=.9, uvs=True); bpy.ops.object.mode_set(mode='OBJECT')
    m = ob.modifiers.new('round', 'SUBSURF'); m.levels = m.render_levels = level; m.boundary_smooth = 'PRESERVE_CORNERS'; m.uv_smooth = 'PRESERVE_BOUNDARIES'
    arm = [x for x in ob.modifiers if x.type == 'ARMATURE']
    for a in arm: a.show_viewport = False
    n = len(ob.data.vertices); want = np.empty(n * 3, 'f'); ob.data.vertices.foreach_get('co', want); net = want.copy()
    for _ in range(9):
        bpy.context.view_layer.update(); e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); got = np.empty(len(e.data.vertices) * 3, 'f'); e.data.vertices.foreach_get('co', got); miss = want - got[:n * 3]
        net += miss * .8; ob.data.vertices.foreach_set('co', net); ob.data.update()
    say(ob.name, 'corners missed by', round(float(np.abs(miss).max() * 1000), 2), 'mm'); 
    while ob.modifiers[0] != m: bpy.ops.object.modifier_move_up(modifier='round')
    bpy.ops.object.modifier_apply(modifier='round')
    for a in ob.modifiers: a.show_viewport = True
# House trousers stop short of the shoe, so that the sock and the fleece show.
for v in parts['trousers'].data.vertices: v.co.z += .042 * (1 - (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (v.co.z - .05) / .42))))
for k, level in (('arms', 2), ('shirt', 2), ('trousers', 2), ('tee', 1), ('head', 1)): rounder(parts[k], max(1, level - (not FINE)) if k != 'tee' else 1)

# The arms get a picture of their own, twice as large: left and right side by side.
for l in parts['arms'].data.uv_layers[0].data:
    u, v = l.uv.x, 1 - l.uv.y; l.uv = ((u / .28 if u < .5 else 1 + (u - .72) / .28) / 2, 1 - (v - .72) / .28)

# ---------------------------------------------------------------- new things on the same bones
def make(name, verts, faces, weights, uvs=None, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], faces); me.validate(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    me.materials.append(bpy.data.materials.get(name) or bpy.data.materials.new(name)); l = me.uv_layers.new(name='UVMap')
    for f in me.polygons:
        f.use_smooth = smooth
        if uvs is not None:
            for i in f.loop_indices: l.data[i].uv = uvs[me.loops[i].vertex_index]
    for i, w in enumerate(weights):
        for b, k in w.items():
            if k > 0: (o.vertex_groups.get(b) or o.vertex_groups.new(name=b)).add([i], k, 'REPLACE')
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o.parent = rig; o.modifiers.new('Armature', 'ARMATURE').object = rig; return o
def grid(rows, n, closed=True, base=0): return [(base + r * n + i, base + r * n + (i + 1) % n, base + (r + 1) * n + (i + 1) % n, base + (r + 1) * n + i) for r in range(rows - 1) for i in range(n if closed else n - 1)]
step = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))))

def slipper(side):
    """House shoes: a felt upper that rises from the sole to a fleece rim, and a rubber sole. t runs from the heel to the toes."""
    F, N, S = f'Bip01 {side} ', 72, 14; p = feet[side]; ankle, toe = bone(side + ' Foot').head_local, bone(side + ' Toe0').head_local; ahead = Vector((toe.x - ankle.x, toe.y - ankle.y, 0)).normalized(); out = Vector((-ahead.y, ahead.x, 0)) * (1 if side == 'L' else -1)
    along = p[:, 0] * ahead.x + p[:, 1] * ahead.y; across = p[:, 0] * out.x + p[:, 1] * out.y; heel, long = along.min() - .006, along.max() - along.min() + .014; mid = (across.min() + across.max()) / 2 ; say('slipper', side, 'long', round(long, 3), 'was wide', round(float(np.ptp(across)), 3))
    inner = lambda t: -.037 - .012 * step(t, .3, .7) + .004 * step(t, .8, 1); outer = lambda t: .037 + .015 * step(t, .3, .7) - .008 * step(t, .8, 1)
    def ring(a, grow=0):
        n = lambda v, k: abs(v) ** k * (1 if v >= 0 else -1); c = math.cos(a); t = .5 - .5 * n(c, .80 if c < 0 else .9); e = n(math.sin(a), .80); w = outer(t) if e >= 0 else -inner(t); return t * (long + 2 * grow) - grow, e * (w + grow)
    def rim(a): t = .5 - .5 * math.cos(a); return .020 + t * .128, math.sin(a) * (.033 - .002 * t), .066 - .010 * math.sin(math.pi * t) + .016 * t
    def spot(x, y, z): return Vector((0, 0, z)) + ahead * (heel + x) + out * (mid + y)
    def weight(x): k = step(x, long * .6, long * .78); return {F + 'Foot': 1 - k, F + 'Toe0': k}
    V, W = [], []
    for r in range(S + 1):
        s = r / S
        for i in range(N):
            a = i / N * math.tau; rx, ry, rz = rim(a); ox, oy = ring(a, .001); f = step(ox, long * .42, long * .75); far = math.hypot(ox - rx, oy - ry)
            c1 = (rx + (ox - rx) * (.42 if f else .3), ry + (oy - ry) * (.55 + .1 * f), rz + .002 + .006 * f * (1 - f)); c2 = (ox + (ox - rx) * .03, oy + (oy - ry) * .04, .030 + .012 * f)
            b = ((1 - s) ** 3, 3 * s * (1 - s) ** 2, 3 * s * s * (1 - s), s ** 3); q = [b[0] * u + b[1] * v + b[2] * w + b[3] * x for u, v, w, x in zip((rx, ry, rz), c1, c2, (ox, oy, .010))]
            # Worn felt is never quite even, and it creases where the toes bend.
            wave = math.sin(a * 5 + s * 4) * .0007 + math.sin(a * 11 - s * 7) * .0004 - .0016 * math.exp(-((q[0] / long - .66) / .025) ** 2) * math.sin(math.pi * s) * max(0, 1 - abs(q[1]) / .045); q[2] += wave * min(1, 4 * s) * (1 - s ** 6)
            V.append(spot(*q)); W.append(weight(q[0]))
    felt = make('felt', V, grid(S + 1, N), W)
    bpy.ops.object.select_all(action='DESELECT'); felt.select_set(True); bpy.context.view_layer.objects.active = felt
    for e in felt.data.edges: e.use_seam = all(v % N == 0 for v in e.vertices)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0); bpy.ops.object.mode_set(mode='OBJECT')
    felt.data.calc_loop_triangles(); lay = felt.data.uv_layers[0].data; tri = lambda t: ((lay[t.loops[1]].uv - lay[t.loops[0]].uv).cross(lay[t.loops[2]].uv - lay[t.loops[0]].uv))
    flat = sum(abs(tri(t)) for t in felt.data.loop_triangles) / 2; area = sum(t.area for t in felt.data.loop_triangles); k = math.sqrt(area / flat)
    for l in lay: l.uv = (l.uv[0] * k / .3148, l.uv[1] * k / .3901) # the size of the scanned cloth, m
    V, W, U = [], [], [] # the sole: a slab with round edges, and the inside of the shoe
    for z, g in ((.0, -.004), (.0012, -.0012), (.004, .0016), (.009, .0022), (.0125, .0012), (.0135, -.002)):
        for i in range(N): a = i / N * math.tau; x, y = ring(a, g); V.append(spot(x, y, z)); W.append(weight(x)); U.append((i / N * 7, z * 12))
    faces = grid(6, N); base = len(V)
    for z in (0, .0135):
        x = long / 2; V.append(spot(x, 0, z)); W.append(weight(x)); U.append((0, 0)); row = 0 if z == 0 else 5 * N; faces += [(base + (z > 0), row + i, row + (i + 1) % N) for i in range(N)]
    sole = make('sole', V, faces, W, U)
    V, W, U, M = [], [], [], 12 # the fleece rim
    for i in range(N):
        a = i / N * math.tau; c, d = Vector(rim(a)), (Vector(rim(a + .02)) - Vector(rim(a - .02))).normalized(); n = d.cross(Vector((0, 0, 1))).normalized(); up = n.cross(d)
        for j in range(M): b = j / M * math.tau; r = .0078 * (1 + .07 * math.sin(i * 1.9 + j * 2.3) + .05 * math.sin(i * 3.7 - j)); q = c + (n * math.cos(b) + up * math.sin(b) * 1.15) * r; V.append(spot(*q)); W.append(weight(q.x)); U.append((i / N * 1.5, j / M * .18))
    cuff = make('cuff', V, [(i * M + j, i * M + (j + 1) % M, ((i + 1) % N) * M + (j + 1) % M, ((i + 1) % N) * M + j) for i in range(N) for j in range(M)], W, U)
    V, W, U, K, rows = [], [], [], 28, 12 # a sock, from inside the shoe up into the trouser leg
    calf = bone(side + ' Calf').head_local; ax = (ankle - Vector((0, 0, 0))).dot(ahead) - heel; ay = ankle.dot(out) - mid
    for r in range(rows):
        s = r / (rows - 1); z = .018 + s * .19; k = step(s, 0, .42); cx = (.088 * (1 - k) + (ax + .004) * k) + (calf - ankle).dot(ahead) * max(0, s - .4) * .25; cy = ay * k + (calf - ankle).dot(out) * max(0, s - .4) * .25; lx, ly = .070 * (1 - k) + .040 * k, .029 * (1 - k) + .033 * k; w = step(z, .085, .125)
        for i in range(K): a = i / K * math.tau; g = 1 + .012 * math.sin(s * 40); V.append(spot(cx + math.cos(a) * lx * g, cy + math.sin(a) * ly * g, z)); W.append({F + 'Foot': 1 - w, F + 'Calf': w}); U.append((i / K * .8, s * .7))
    sock = make('sock', V, grid(rows, K), W, U)
    return [felt, sole, cuff, sock]
extra = [o for s in 'LR' for o in slipper(s)]
def join(name, obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); obs[0].name = obs[0].data.name = name; return obs[0]
for i, k in enumerate(('felt', 'sole', 'cuff', 'sock')): parts[k] = join(k, [extra[i], extra[i + 4]])
bpy.data.objects.remove(body)

# ---------------------------------------------------------------- performances
SIP = (118, 292) # the first sip of the drinking take: the cup leaves the belt, is drunk from, and comes back
hold, hips = R.perform(D, rig, 'm_drink_idle', 1, 541, 2, True); sip, shift = R.perform(D, rig, 'm_drink_drinking', *SIP, 2, True)
fist = R.perform(D, rig, 'm_umbrella_idle_01', 300, 300, 1, True)[0][0]; 
gap = lambda a, b: max(2 * math.degrees(math.acos(min(1, abs(a[n].dot(b[n]))))) for n in a if 'Finger' not in n)
say('sip starts', round(gap(hold[0], sip[0]), 1), 'degrees from holding, ends', round(gap(hold[0], sip[-1]), 1)); say('hold ends', round(gap(hold[0], hold[-1]), 1), 'from its start')
# The end of the long take is brought round to its beginning, so that it can go on for ever.
B = 24
for i in range(B):
    k = step(i, 0, B - 1); j = len(hold) - B + i; hold[j] = {n: q.slerp(hold[0][n], k) for n, q in hold[j].items()}; hips[j] = hips[j].lerp(hips[0], k)

# ---------------------------------------------------------------- the fist round the swatter, the hand round the mug
finger = lambda s, i, j=0: rig.pose.bones[f'Bip01 {s} Finger{i}{j or ""}']
def surface(names):
    e = parts['arms'].evaluated_get(bpy.context.evaluated_depsgraph_get()); ids = {parts['arms'].vertex_groups[n].index for n in names if n in parts['arms'].vertex_groups}
    return np.array([(e.matrix_world @ e.data.vertices[v.index].co)[:] for v in parts['arms'].data.vertices if sum(g.weight for g in v.groups if g.group in ids) > .5])
hand = lambda s: [b.name for b in rig.data.bones if f'{s} Hand' in b.name or f'{s} Finger' in b.name]
def tunnel(s, axis, at, reach, walk, radius=None):
    """The widest straight rod that fits through a closed hand, looked for near `at`. With a radius: the rod of that size that is touched most evenly."""
    pts = surface(hand(s)); best = None; a0, p0 = np.array(axis), np.array(at)
    def room(a, p):
        d = pts - p; t = d @ a; near = np.abs(t) < reach; r = np.linalg.norm(d[near] - np.outer(t[near], a), axis=1); return np.sort(r)[:12].mean() if near.any() else 9
    a, p, score = a0, p0, room(a0, p0)
    for i in range(3000):
        k = .5 ** (i / 700); a2 = a + rng.normal(0, .12 * k, 3); a2 /= np.linalg.norm(a2); p2 = p + rng.normal(0, .004 * k, 3); p2 -= a0 * ((p2 - p0) @ a0)
        if np.linalg.norm(p2 - p0) > walk or a2 @ a0 < .8: continue
        q = room(a2, p2)
        if q > score: a, p, score = a2, p2, q
    return Vector(a), Vector(p), score
# Looking for the grip takes minutes, so it is kept in grip.json; --grip <slant> <seed> looks for it again.
ROD, KEPT = .0095, next((x[7:] for x in sys.argv if x.startswith('--kept=')), 'tools/cook/grip.json')
if '--grip' in sys.argv:
    grip, gp, ga, gb = grasp.close(rig, parts['arms'], R.local(rig, fist), ROD, say, seeds=(int(sys.argv[sys.argv.index('--grip') + 2]),), slant=float(sys.argv[sys.argv.index('--grip') + 1])); json.dump({'joints': {n: [round(k, 5) for k in q] for n, q in grip.items()}, 'at': [round(k, 5) for k in gp], 'ahead': [round(k, 5) for k in ga], 'back': [round(k, 5) for k in gb]}, open(OUT + '/grip-' + '-'.join(sys.argv[sys.argv.index('--grip') + 1:][:2]) + '.json', 'w'), indent=1); sys.exit()
kept = json.load(open(KEPT)); grip = {n: Quaternion(q) for n, q in kept['joints'].items()}; gp, ga, gb = (Vector(kept[k]) for k in ('at', 'ahead', 'back')); R.pose(rig, hold[0], hips[0])
for n, q in grip.items(): b = rig.pose.bones[n]; b.rotation_mode = 'QUATERNION'; b.rotation_quaternion = q
bpy.context.view_layer.update(); H = rig.pose.bones['Bip01 R Hand'].matrix @ rig.data.bones['Bip01 R Hand'].matrix_local.inverted(); p, a, back = H @ gp, (H.to_3x3() @ ga).normalized(), (H.to_3x3() @ gb).normalized()
marks = {'grip': p, 'gripAhead': p + a * .1, 'gripBack': p + back * .1}
# The cup stands upright in the other hand.
pts = [finger('L', i, j).head for i in (1, 2, 3, 4) for j in (0, 1, 2)] + [finger('L', 0, j).head for j in (1, 2)]
xy = np.array([q[:2] for q in pts]); A = np.c_[2 * xy, np.ones(len(xy))]; s = np.linalg.lstsq(A, (xy ** 2).sum(1), rcond=None)[0]; ring = math.sqrt(s[2] + s[0] ** 2 + s[1] ** 2); say('round the cup', s[:2].round(3), 'radius', round(ring, 3), 'finger heights', [round(q.z, 3) for q in pts])
palmL = sum((finger('L', i).head for i in (1, 2, 3, 4)), Vector()) / 4; tips = sum((finger('L', i, 2).tail for i in (1, 2, 3, 4)), Vector()) / 4; say('left palm', palmL.to_tuple(3), 'tips', tips.to_tuple(3), 'thumb', finger('L', 0, 2).tail.to_tuple(3))
if 0: json.dump({'pts': [q[:] for q in pts], 'palm': palmL[:], 'tips': tips[:], 'thumb': finger('L', 0, 2).tail[:]}, open(OUT + '/mug.json', 'w'))
MUG, HIGH = .037, .092
upright, c, rr = tunnel('L', Vector((0, 0, 1)), Vector((s[0], s[1], palmL.z)), .03, .03); c.z = palmL.z; say('room for the cup', round(rr * 1000), 'mm round', c.to_tuple(3), 'leaning', round(math.degrees(upright.angle(Vector((0, 0, 1))))))
MUG = min(MUG, max(.03, rr))
def lathe(name, line, n=40):
    V = [(r * math.cos(i / n * math.tau), r * math.sin(i / n * math.tau), z) for r, z in line for i in range(n)]; L = [0]
    for (r0, z0), (r1, z1) in zip(line, line[1:]): L.append(L[-1] + math.hypot(r1 - r0, z1 - z0))
    U = [(i / n * 2, L[j] / .12) for j in range(len(line)) for i in range(n)]; return V, grid(len(line), n), U
R0, th = MUG, .0038; line = [(.001, .0), (R0 * .80, .0), (R0 * .84, .0016), (R0 * .9, .006), (R0 * .985, .02), (R0, .05), (R0 * .985, HIGH - .003), (R0 * .97, HIGH), (R0 * .93, HIGH - .0005), (R0 - th - .001, HIGH - .004), (R0 - th, .05), (R0 - th - .001, .02), (R0 * .7, .008), (.001, .0065)]
def smooth(line, k=3):
    out = []
    for i in range(len(line) - 1): p0, p1, p2, p3 = (np.array(line[min(max(j, 0), len(line) - 1)]) for j in (i - 1, i, i + 1, i + 2)); out += [tuple(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)) for t in np.arange(k) / k]
    return [(max(r, .0008), z) for r, z in out + [line[-1]]]
V, faces, U = lathe('mug', smooth(line)); base = len(V); H, M = 22, 12 # and its handle, on the side away from the palm
for i in range(H):
    t = i / (H - 1) * math.pi; q = Vector((R0 - .002 + math.sin(t) ** .8 * .027, 0, .048 + math.cos(t) * .027)); d = Vector((math.cos(t) * .027, 0, -math.sin(t) * .027)).normalized(); n = d.cross(Vector((0, 1, 0)))
    for j in range(M): b = j / M * math.tau; k = 1 + .35 * abs(math.cos(t)) ** 3; V.append(tuple(q + (Vector((0, 1, 0)) * math.cos(b) * .0062 + n * math.sin(b) * .0042) * k)); U.append((j / M * .25, i / H * .7))
faces += grid(H, M, True, base)
away = c - palmL; turn = math.atan2(away.y, away.x) + .5; place = Matrix.Translation(Vector((c.x, c.y, c.z - HIGH * .52))) @ Matrix.Rotation(turn, 4, 'Z'); hl = {'Bip01 L Hand': 1.0}
rest = rig.data.bones['Bip01 L Hand'].matrix_local @ rig.pose.bones['Bip01 L Hand'].matrix.inverted() # skinned like everything else, so it is moved back to where the hand rests
parts['mug'] = make('mug', [rest @ place @ Vector(v) for v in V], faces, [hl] * len(V), U)
cv, cf, cu = lathe('coffee', [(.0008, .076), (R0 * .5, .076), (R0 - th - .0012, .0762), (R0 - th - .0002, .0775)]); parts['coffee'] = make('coffee', [rest @ place @ Vector(v) for v in cv], cf, [hl] * len(cv), cu)
for n, q in marks.items(): o = bpy.data.objects.new(n, None); sc.collection.objects.link(o); o.parent = rig; o.parent_type = 'BONE'; o.parent_bone = 'Bip01 R Hand'; bpy.context.view_layer.update(); o.matrix_world = Matrix.Translation(q)
mouth = rig.pose.bones['Bip01 MUpperLip'].head

# ---------------------------------------------------------------- pictures to check by eye
def swatch(name, color, rough=.6):
    m = bpy.data.materials[name]; m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough
for n, col in {'arms': (.6, .38, .28), 'shirt': (.35, .5, .68), 'trousers': (.06, .07, .09), 'head': (.6, .38, .28), 'hair': (.03, .02, .02), 'tee': (.7, .7, .7), 'felt': (.25, .15, .12), 'sole': (.05, .05, .05), 'cuff': (.7, .62, .5), 'sock': (.2, .2, .22), 'mug': (.75, .7, .6), 'coffee': (.05, .02, .01)}.items(): swatch(n, col, .25 if n in ('mug', 'coffee') else .6)
want = [x for x in sys.argv[sys.argv.index('--') + 3:] if not x.startswith('--')]
if want:
    want = want[0]; [setattr(o, 'hide_render', True) for k, o in parts.items() if want.startswith('fist') and k != 'arms']; shoot = R.studio((560, 560), 20); red = bpy.data.materials.new('red'); red.use_nodes = True; next(n for n in red.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (.6, .02, .01, 1)
    bpy.ops.mesh.primitive_cylinder_add(radius=ROD, depth=.13, vertices=40, location=p + a * .02, rotation=a.to_track_quat('Z', 'Y').to_euler()); bpy.context.object.data.materials.append(red)
    views = {'fistA': (p, back * .36 + a * .1, 60), 'fistB': (p, back * -.3 + a * .2, 60), 'fistC': (p, a * .36 + back * .06, 60), 'fistD': (p, a.cross(back) * .36 + a * .06, 60), 'fistE': (p, a.cross(back) * -.36 + a * .06, 60), 'mugA': (c, (.2, -.4, .12), 60), 'mugB': (c, (-.36, -.2, .1), 60), 'shoeA': ((-.13, -.06, .05), (-.36, -.42, .16), 55), 'shoeB': ((0, -.06, .06), (.1, -.7, .06), 50), 'shoeC': ((-.13, -.06, .05), (-.05, -.15, .55), 55), 'whole': ((0, 0, .92), (.9, -3, .3), 48)}
    shoot(f'{OUT}/{want}.png', *views[want]); sys.exit()

# ---------------------------------------------------------------- how closed in every point is
# Under the arms, the collar, the chin and the hair less light comes in. Looked for in the pose they stand in most of the time, and only
# close by, because the arms move. One number for each corner: 1 is open air.
def closed_in(far=.22, rays=80):
    dep = bpy.context.evaluated_depsgraph_get(); V, F, spots, base = [], [], {}, 0
    for k, o in parts.items():
        e = o.evaluated_get(dep).data; n = len(e.vertices); assert n == len(o.data.vertices); c, m = np.empty(n * 3, 'f'), np.empty(n * 3, 'f'); e.vertices.foreach_get('co', c); e.vertices.foreach_get('normal', m); c, m = c.reshape(-1, 3), m.reshape(-1, 3)
        e.calc_loop_triangles(); t = np.empty(len(e.loop_triangles) * 3, 'i'); e.loop_triangles.foreach_get('vertices', t); V.append(c); F.append(t.reshape(-1, 3) + base); base += n; spots[k] = c, m
    tree = BVHTree.FromPolygons(np.concatenate(V).tolist(), np.concatenate(F).tolist(), all_triangles=True); i = np.arange(rays); r, a = np.sqrt((i + .5) / rays), i * 2.399963
    for k, (c, m) in spots.items():
        side = np.cross(m, np.where(np.abs(m[:, 2:]) < .9, [[0, 0, 1.]], [[1., 0, 0]])); side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-9); up = np.cross(m, side); out = np.empty(len(c), 'f'); turn = rng.random(len(c)) * math.tau
        for j in range(len(c)):
            d = np.outer(r * np.cos(a + turn[j]), side[j]) + np.outer(r * np.sin(a + turn[j]), up[j]) + np.outer(np.sqrt(1 - r * r), m[j]); at = Vector((c[j] + m[j] * .0012).tolist()); shut = 0
            for q in d.tolist():
                h = tree.ray_cast(at, q, far)[3]
                if h is not None: shut += 1 - h / far
            out[j] = 1 - shut / rays
        me = parts[k].data; e = np.empty(len(me.edges) * 2, 'i'); me.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); s, n = out.copy(), np.ones(len(out)); np.add.at(s, e[:, 0], out[e[:, 1]]); np.add.at(s, e[:, 1], out[e[:, 0]]); np.add.at(n, e[:, 0], 1); np.add.at(n, e[:, 1], 1); out = s / n
        me.attributes.new('_SHADE', 'FLOAT', 'POINT').data.foreach_set('value', out.astype('f')); say(k, 'open', np.percentile(out, (2, 25, 50, 90)).round(2))
closed_in()

# ---------------------------------------------------------------- out
# The performances go into a file of their own, as turns against the rest, and pack.mjs puts them back in.
takes = {}
def record(name, turns, hips):
    out, last = {}, {}
    for t in turns:
        for n, q in t.items(): q = -q if n in last and q.dot(last[n]) < 0 else q; last[n] = q; out.setdefault(R.short(n), []).append([round(q.x, 5), round(q.y, 5), round(q.z, 5), round(q.w, 5)])
    root = rig.data.bones['Bip01 Pelvis']; M = root.matrix_local.to_3x3().inverted(); takes[name] = {'turns': out, 'hips': [[round(k, 5) for k in M @ (h - root.head_local)] for h in hips] if hips else None}
record('hold', [R.local(rig, t) for t in hold], hips); record('sip', [R.local(rig, t) for t in sip], shift); record('fist', [grip], None); json.dump(takes, open(OUT + '/takes.json', 'w'))
for b in rig.pose.bones: b.matrix_basis = Matrix()
bpy.context.view_layer.update()
for b in rig.data.bones: b.name = R.short(b.name)
sc.render.fps = 30; bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT + ('/cook.glb' if FINE else '/cook-phone.glb'), export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_materials='EXPORT', export_image_format='NONE', export_skins=True, export_def_bones=False, export_tangents=False, export_influence_nb=4, export_attributes=True)
# How many metres one step of the picture covers, along and across, so that cloth can be laid on in its real size.
tris, size = 0, {}
for k, o in parts.items():
    me = o.data; me.calc_loop_triangles(); tris += len(me.loop_triangles); lay = me.uv_layers[0].data; du, dv, A = 0, 0, 0
    for t in me.loop_triangles:
        q = [me.vertices[i].co for i in t.vertices]; w = [lay[i].uv for i in t.loops]; e, f = q[1] - q[0], q[2] - q[0]; a, b = w[1] - w[0], w[2] - w[0]; det = a.x * b.y - a.y * b.x
        if abs(det) < 1e-10: continue
        du += ((e * b.y - f * a.y) / det).length * t.area; dv += ((f * a.x - e * b.x) / det).length * t.area; A += t.area
    size[k] = [round(du / max(A, 1e-9), 3), round(dv / max(A, 1e-9), 3)]; say(k, len(me.loop_triangles), 'triangles,', size[k], 'm per picture')
say('all', tris, 'triangles'); say('metres', json.dumps(size))
