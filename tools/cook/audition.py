"""One performance as a strip, to choose by eye: blender -b -P audition.py -- <originals> <out> <clip> <mirror 0|1> <pictures>"""
import sys; sys.path.insert(0, 'tools/cook'); import rig as R, bpy
D, OUT, clip, mirror, many = sys.argv[sys.argv.index('--') + 1:][:5]; many = int(many)
rig, mesh = R.load(D); m = bpy.data.materials.new('clay'); mesh.data.materials.clear(); mesh.data.materials.append(m)
turns, hips = R.perform(D, rig, clip, step=5, mirror=mirror == '1'); shoot = R.studio((260, 400), 4)
fist = {n.replace('Bip01 ', ''): [round(v, 3) for v in q] for n, q in R.local(rig, turns[len(turns) // 2]).items() if 'Finger' in n}
print('##', clip, 'pictures every', len(turns) * 5 // many, 'frames of', len(turns) * 5, 'hips', [round(v, 3) for v in hips[0]], [round(v, 3) for v in hips[-1]])
for i in range(many):
    k = int((i + .5) * len(turns) / many); R.pose(rig, turns[k], hips[k]); shoot(f'{OUT}/{clip}-{i}.png', (0, -.1, .95), (.9, -3.3, .4)); print('##', k * 5, {s: [round(v, 2) for v in rig.matrix_world @ rig.pose.bones['Bip01 ' + s].head] for s in ('R Hand', 'L Hand')})
