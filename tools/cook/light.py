"""blender/bake.py for the place where the cook stands, without the atlas: the same six hemispheres at every probe, the same sum.
Run by tools/cook/light.sh in a folder with the originals. Checks itself against the game's own grid."""
import json, struct, sys, time, types, bpy, numpy as np
from pathlib import Path
from mathutils import Vector
REPO = Path(sys.argv[sys.argv.index('--') + 1]); t0 = time.time(); say = lambda *a: print('##', round(time.time() - t0), *a, flush=True)
world = types.ModuleType('world'); exec(compile((REPO / 'blender/world.py').read_text().replace("'model.glb'", "'model.gltf'"), 'world.py', 'exec'), world.__dict__)
ORIGIN, STEP, COUNT = (-1.6, -.72, .22), (.2, .1875, .2), (17, 12, 9)
world.build(); world.cycles(256); sc = bpy.context.scene; sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False; say('built', len(sc.objects))
glow = bpy.data.materials['bulb']; strength = next(n for n in glow.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Emission Strength']; lamps = strength.default_value
background = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND').inputs[1]; sky = background.default_value
level = json.loads((REPO / 'public/data/level.json').read_text())['probes']; g0, gs, gc = level['origin'], level['spacing'], level['counts']; nx, ny, nz = COUNT
check = [(x, y, z) for x in range(1, gc[0], 4) for y in (2, 4, 6, 8, 10) for z in range(3, gc[2], 4)]
spots = [[ORIGIN[a] + k * STEP[a] for a, k in enumerate((x, y, z))] for z in range(nz) for y in range(ny) for x in range(nx)] + [[g0[a] + c[a] * gs[a] for a in range(3)] for c in check]
axes = [(1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1, 0), (0, 1, 0)]; cols = 128; rows = (len(spots) * 6 + cols - 1) // cols; corner = ((0, 0), (1, 0), (1, 1), (0, 1)); verts, faces, uvs, quads = [], [], [], []
for a in axes: n = Vector(a); u = n.orthogonal().normalized(); v = n.cross(u); quads.append([(n + u * (2 * i - 1) + v * (2 * j - 1)) * .001 for i, j in corner])
for s in spots:
    p = Vector((s[0], -s[2], s[1]))
    for q in quads: r, k = divmod(len(faces), cols); f = len(verts); verts += [p + w for w in q]; faces.append((f, f + 1, f + 2, f + 3)); uvs += [((k + i) / cols, (r + j) / rows) for i, j in corner]
me = bpy.data.meshes.new('probes'); me.from_pydata(verts, [], faces); me.uv_layers.new().data.foreach_set('uv', np.asarray(uvs, 'f').ravel()); ob = bpy.data.objects.new('probes', me); sc.collection.objects.link(ob)
white = bpy.data.materials.new('probe'); white.use_nodes = True; me.materials.append(white); img = bpy.data.images.new('faces', cols * 2, rows * 2, float_buffer=True, alpha=False); n = white.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; white.node_tree.nodes.active = n
for ch in ('diffuse', 'glossy', 'transmission', 'shadow', 'volume_scatter'): setattr(ob, 'visible_' + ch, False)
total = 0
for name, sun, kinds in (('sun bounce', True, {'INDIRECT'}), ('sky, lamps', False, {'DIRECT', 'INDIRECT'})):
    bpy.data.objects['sun'].hide_render = not sun; bpy.data.objects['house'].hide_render = sun; strength.default_value = 0 if sun else lamps; background.default_value = 0 if sun else sky
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob; assert 'FINISHED' in bpy.ops.object.bake(type='DIFFUSE', pass_filter=kinds, margin=0, use_clear=True)
    px = np.empty(img.size[0] * img.size[1] * 4, 'f'); img.pixels.foreach_get(px); total = total + px; say(name)
six = total.reshape(rows * 2, cols * 2, 4)[..., :3].reshape(rows, 2, cols, 2, 3).mean(axis=(1, 3)).reshape(-1, 3)[:len(faces)].reshape(-1, 6, 3); W = np.array([.2126, .7152, .0722])
def pack(rgb):
    lum = rgb @ W; delta = rgb[:, ::2] - rgb[:, 1::2]; d = lum[:, ::2] - lum[:, 1::2]; amp = np.linalg.norm(d, axis=1, keepdims=True); unit = d / np.maximum(amp, 1e-6)
    return unit, amp, (delta * unit[:, :, None]).sum(axis=1), np.minimum(rgb[:, ::2], rgb[:, 1::2]).mean(axis=(1, 2))
mine = nx * ny * nz; rgb = six[:mine].reshape(nz, ny, nx, 6, 3); dead = rgb.max(axis=(3, 4)) < np.percentile(rgb.max(axis=(3, 4)), 50) * .08; say('buried probes', int(dead.sum()), 'of', dead.size)
for _ in range(12):
    if not dead.any(): break
    acc = np.zeros_like(rgb); cnt = np.zeros(dead.shape)
    for ax in range(3):
        for s in (-1, 1):
            ok = np.roll(~dead, s, ax); edge = [slice(None)] * 3; edge[ax] = 0 if s == 1 else -1; ok[tuple(edge)] = False; acc += np.roll(rgb, s, ax) * ok[..., None, None]; cnt += ok
    fix = dead & (cnt > 0); rgb[fix] = acc[fix] / cnt[fix][:, None, None]; dead &= ~fix
unit, amp, color, ambient = pack(rgb.reshape(-1, 6, 3)); rng = float(max(amp.max() / 2, color.max() / 2, ambient.max()))
packed = np.concatenate([np.c_[unit * .5 + .5, amp / 2 / rng], np.c_[color / 2 / rng, ambient / rng]])
(REPO / 'public/data/cook').mkdir(parents=True, exist_ok=True); (REPO / 'public/data/cook/probes.bin').write_bytes(struct.pack('<10f', *ORIGIN, *STEP, *COUNT, rng) + np.rint(np.clip(packed, 0, 1) * 255).astype('uint8').tobytes()); say('grid', COUNT, 'range', round(rng, 3))
old = np.frombuffer((REPO / 'public/data/probes.bin').read_bytes(), 'uint8').reshape(2, -1, 4) / 255; at = np.array([(z * gc[1] + y) * gc[0] + x for x, y, z in check]); u, a, c, m = pack(six[mine:]); R = level['range']
seen = old[1][at, 3] * R > .02; print('## against the game\'s own grid at', int(seen.sum()), 'points: ambient x', np.round(np.percentile(m[seen] / (old[1][at, 3][seen] * R), (10, 50, 90)), 2), 'directed x', np.round(np.percentile(a[seen, 0] / np.maximum(old[0][at, 3][seen] * 2 * R, 1e-3), (10, 50, 90)), 2), 'directions agree', np.round(np.percentile((u[seen] * (old[0][at, :3][seen] * 2 - 1)).sum(axis=1), (10, 50)), 2))
