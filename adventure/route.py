"""Kitchen floor to street. Metres. Coordinates in the level design use Three's Y up."""
import os
import bpy,bmesh,math,random,json,sys,time
from mathutils import Vector
from pathlib import Path
import numpy as np
from math import sin, cos, pi
random.seed(95)
rng=random.uniform
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
OUT=Path.cwd()/'adventure/static/path'
SOURCE=OUT
OUT=Path(os.environ.get('SPIDER_BAKE',OUT));OUT.mkdir(exist_ok=True,parents=True)
SIZE,SAMPLES=[int(i) for i in sys.argv[sys.argv.index('--')+1:][:2]]
sc.render.engine='CYCLES'
sc.cycles.samples=SAMPLES
sc.cycles.max_bounces=4
sc.cycles.diffuse_bounces=4
sc.cycles.caustics_reflective=sc.cycles.caustics_refractive=False
sc.render.bake.margin_type='EXTEND'
sc.world=bpy.data.worlds.new('street')
sc.world.use_nodes=True
w=sc.world.node_tree
env=w.nodes.new('ShaderNodeTexEnvironment')
env.image=bpy.data.images.load(str(SOURCE.parent/'street/sky.hdr'))
coord=w.nodes.new('ShaderNodeTexCoord');mapping=w.nodes.new('ShaderNodeMapping')
mapping.inputs['Rotation'].default_value.z=2.58
w.links.new(coord.outputs['Generated'],mapping.inputs[0]);w.links.new(mapping.outputs[0],env.inputs[0])
bg=next(n for n in w.nodes if n.type=='BACKGROUND')
w.links.new(env.outputs[0],bg.inputs[0]);bg.inputs[1].default_value=.78
def pos(x,y,z): return (x,-z,y)
def lamp(name,kind,at,energy,tint,aim,size):
    l=bpy.data.lights.new(name,kind);l.energy=energy;l.color=tint
    o=bpy.data.objects.new(name,l);sc.collection.objects.link(o)
    o.location=pos(*at);o.rotation_euler=(Vector(pos(*aim))-Vector(o.location)).to_track_quat('-Z','Y').to_euler()
    if kind=='AREA': l.shape='DISK';l.size=size
    else: l.angle=.02
    return o
sun=lamp('sun','SUN',(-2.9,3.65,-4.5),2.15,(1,.74,.49),(0,0,0),0)
lights=[lamp('Window','AREA',(-.63,.34,1.81),12,(1.,.74,.43),(.1,.0,2.06),.40),
        lamp('Crack','AREA',(.006,.048,1.56),.24,(1,.53,.18),(0,0,1.82),.046),
        lamp('Vent','AREA',(0,.17,.41),1.45,(1,.87,.52),(0,0,.83),.18)]
for h in [.74,1.09,1.42]: lights.append(lamp('Sun slit','AREA',(-.035,.152,h),.24,(1,.59,.31),(0,0,h+.055),.047))
pal={
# physical material, approximate average albedo for diffuse transport, UV repeat metres
'floor':((.36,.17,.069),.64),'leg':((.12,.045,.02),.65),'sill':((.63,.54,.4),.43),
'sage':((.168,.247,.16),.84),'beam':((.205,.12,.062),.39),'wall':((.21,.17,.14),.55),
'copper':((.4,.138,.05),.215),'band':((.21,.158,.108),.127),'steel':((.65,.6,.51),.29),
'soil':((.12,.08,.05),.38),'brass':((.57,.35,.09),.155),'crumb':((.57,.26,.049),.065)}
mats={}
for name,(color,repeat) in pal.items():
    m=mats[name]=bpy.data.materials.new(name);m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*color,1)
    if name in ('copper','band','brass','steel'): bs.inputs['Metallic'].default_value=.73
# Each object has metre-scale texture coordinates and an independent lightmap unwrap.
def mesh(name,v,f,bev=0,smooth=False):
    me=bpy.data.meshes.new(name);me.from_pydata([pos(*q) for q in v],[],f)
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    if bev: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=3,affect='EDGES',clamp_overlap=True)
    bm.to_mesh(me);bm.free();me.update()
    obj=bpy.data.objects.new(name,me);sc.collection.objects.link(obj);me.materials.append(mats[name])
    scale=pal[name][1];uv=me.uv_layers.new(name='UVMap')
    for face in me.polygons:
        n=face.normal; k=max(range(3),key=lambda i:abs(n[i]))
        face.use_smooth=smooth or (bev>0 and abs(n[k])<.9999)
        for i in face.loop_indices:
            xyz=me.vertices[me.loops[i].vertex_index].co
            u,v=(xyz[(k+1)%3],xyz[(k+2)%3])
            if k==1:u,v=v,-u
            if n[k]<0:u=-u
            if name=='beam' and k==2:u,v=v,-u
            uv.data[i].uv=(u/scale,v/scale)
    obj['tag']='prop' if name in ('floor','beam','sill','soil','copper') else 'back'
    return obj
def extrusion(m,points,z,d,bevel=0):
    n=len(points)
    return mesh(m,[(x,y,z+i*d/2) for i in [-1,1] for x,y in points],[tuple(range(n)),tuple(range(n,2*n))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],bevel)
def box(m,x,y,z,w,h,d,b=.0005):
    return extrusion(m,[(x+i*w*.5,y+j*h*.5) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],z,d,b)
def lathe(m,x,y,z,profile,vertical=False,n=28):
    v=[];f=[]
    for k,r in profile:
        for i in range(n):
            a=i*2*pi/n
            v.append((x+r*cos(a),y+k,z+r*sin(a)) if vertical else (x+r*cos(a),y+r*sin(a),z+k))
    for i in range(len(profile)-1):
        for j in range(n):
            a=i*n+j;b=i*n+(j+1)%n;f.append((a,b,b+n,a+n))
    obj=mesh(m,v,f+[tuple(range(n)),tuple(range(len(v)-n,len(v)))],0,True)
    # Continuous grain around the turned chair legs, with one wrap seam.
    me=obj.data;uv=me.uv_layers['UVMap']
    for face in me.polygons:
        if len(face.vertices)>4:
            face.use_smooth=False
            continue
        seam=min(i%n for i in face.vertices)==0 and max(i%n for i in face.vertices)==n-1
        for i in face.loop_indices:
            k,j=divmod(me.loops[i].vertex_index,n)
            u=1 if seam and j==0 else j/n
            if vertical: uv.data[i].uv=(profile[k][0]/.24+z*.36,u)
            else:
                # Match texel density through every radial seam. Align the
                # jacket and couplers to the axial distance along the run.
                period=2*pi*max(r for _,r in profile)
                uv.data[i].uv=((z+profile[k][0])/period + .31*y, u)
    obj['lathe']=n
    obj['tag']='turned' if vertical else 'pipe'
# Breakfast chair, seams, cabinet doors and chipped arch. There is no invisible wall at the opening.
# Cover the entire original kitchen from the window wall to the rear wall.
# The joints in each staggered course expose a dark subfloor.
for i in range(30):
    z=1.731+.119*i
    ends=[-2.19,-1.85+((i*7)%11)*.075,-.81+((i*5)%8)*.11,.62+((i*3)%7)*.069,1.31]
    for a,b in zip(ends,ends[1:]):
        board=box('floor',(a+b)/2,-.014,z,b-a-.00017,.028,.11878,.00032)
        for p in board.data.uv_layers['UVMap'].data:p.uv.x+=.173*i+a
        if z>2.5 or a>.45 or b<-.56:board['tag']='room'
box('floor',-.44,-.034,3.43,3.5,.016,3.55)['tag']='room'
for side in (-1,1):
    # A continuous return at the recessed cupboard connects to the skirting.
    box('sill',side*.806,.072,1.762,.027,.148,.166,.0017)
    box('sage',side*.731,.381,1.733,.145,.50,.221,.002)
    x=-2.182 if side==-1 else 1.302
    box('sill',x,.048,3.5,.016,.096,3.32,.0018)['tag']='room'
    a,b=(-2.19,-.815) if side==-1 else (.815,1.31)
    box('sill',(a+b)/2,.048,1.848,b-a,.096,.016,.0016)['tag']='room'
box('sill',-.44,.048,5.152,3.5,.096,.016,.0017)['tag']='room'
# Tuck the chair left of the cloth. Leave the entire .204 m hanging towel
# and the follow camera's orbit clear of the seat, even at the selvage.
chair_x=-.50
for x,z in [(-.27,2.011),(-.27,2.42),(.24,2.35),(.296,1.944)]:
    x+=chair_x
    lathe('leg',x,0,z,[(0,.0176),(.00048,.0184),(.002,.0196),(.0055,.0211),
        (.009,.02187),(.011,.022),(.0138,.0217),(.016,.0208),(.017,.0204),
        (.018,.0206),(.0203,.0218),(.021,.022),(.024,.0195),(.026,.0187),
        (.03,.0181),(.047,.0156),(.056,.015),(.065,.0154),(.070,.016),
        (.073,.0173),(.075,.020),(.078,.0216),(.082,.022),(.085,.0217),
        (.09,.0196),(.096,.017),(.16,.021),(.28,.025),(.30,.022),(.325,.024),(.45,.03)],True,n=64)
    lathe('brass',x,0,z,[(.0205,.0214),(.0212,.0222),(.022,.02284),(.023,.023),
        (.024,.0229),(.0247,.0223),(.0252,.0213),(.0254,.01865)],True,n=64)
box('leg',chair_x,.452,2.17,.67,.034,.58,.006)
for side in [-1,1]:
    profile=[(.048,-.005),(.043,.007),(.045,.016),(.036,.028),(.037,.033),(.034,.048),(.026,.056),(.027,.062),(.019,.072),(.011,.069),(.007,.077),(0,.082)]
    p=[(side*.82,-.005)]+[(side*(x+rng(-.002,.002)) if x else 0,y) for x,y in profile]+[(0,.134),(side*.82,.134)]
    extrusion('sill',p,1.674,.043,.00064)
    x=side*.34
    box('sage',x,.393,1.645,.678,.53,.10,.002)
    box('sage',x,.37,1.702,.67,.47,.03,.003)
    for a in [-1,1]:
        box('sage',x+a*.306,.37,1.723,.052,.47,.016,.002)
        box('sage',x,.37+a*.21,1.723,.56,.05,.016,.002)
    lathe('brass',side*.04,.46,1.73,[(0,.009),(.016,.006),(.022,.015),(.031,.014),(.037,.001)])
box('sill',0,.123,1.696,1.62,.018,.02,.001)
# Stamped spoon. Rolled, dished cross-sections, underside and burnished rim.
v=[];f=[];N=115;M=28
for j in range(N):
    t=j/(N-1);a=max(0,(t-.657)/.343);b=max(0,1-t/.18)
    r=.005-.0028*math.sin(t*3.7)+.013*math.sin(pi*a)**.68+.004*math.sin(pi*b)
    if j==0 or j==N-1:r=.0001
    y=.001+.006*sin(t*pi)**3+.007*a**4-.002*sin(a*pi)
    for i in range(M):
        u=sin(i*2*pi/M);x=u*r
        v.append((-.065+.103*t+x*.85,y+.0062*sin(pi*a)*u*u+.00065*cos(i*2*pi/M),2.061-.17*t+x*.515))
for j in range(N-1):
    for i in range(M):
        a=j*M+i;b=j*M+(i+1)%M;f.append((a,b,b+M,a+M))
mesh('steel',v,f,0,True)
# Foundation, poured sill, overhead slats, twin supply pipes and couplings.
for i in range(2):box('beam',-.049+.098*i,-.024,1.085,.09766,.048,1.19,.00095)
box('beam',-.158,-.027,1.09,.12,.05,1.19,.0013)
box('wall',0,-.074,1.09,.65,.036,1.19)
for side in [-1,1]:
    for i in range(5):
        box('wall',side*.262,.085,.593+i*.244,.075,.34,.243,.0032)
for i in range(11):
    box('beam',0,.214,.561+i*.107,.53,.032,.1047,.00091)
for x,y,r in [(-.116,.072,.016),(-.167,.116,.025),(-.185,.039,.012)]:
    lathe('copper',x,y,.455,[(0,r),(1.203,r)],n=96)
    for j in [.65,.978,1.355,1.573]:
        lathe('copper',x,y,j,[(-.026,r),(-.023,r+.003),(-.020,r+.004),(-.018,r+.0025),(.018,r+.0025),(.02,r+.004),(.023,r+.003),(.026,r)],n=80)
        lathe('band',x,y,j,[(-.006,r+.003),(-.005,r+.005),(.005,r+.005),(.006,r+.003)],n=80)
        for side in [-1,1]:
            lathe("brass",x,y,j+side*.0074,[(-.0012,r+.00255),(-.0006,r+.00365),(.0006,r+.00365),(.0012,r+.00255)],n=64)
        box('band',x,y/2-.003,j,.012,y-.006,.009,.0009)
        box('brass',x,.0002,j,.035,.003,.02,.0009)
for i in range(9):box('band',0,.057+i*.017,.503,.46,.008,.019,.0013)
for x in [-.226,-.103,.103,.226]:box('band',x,.1,.503,.009,.208,.023,.001)
for s in [-1,1]:
    box('wall',s*.53,.18,.49,.596,.61,.106,.004)
    box('soil',s*.355,-.024,.302,.406,.038,.328,.004)
for j in range(5): box('wall',0,-.015,.155+j*.075,.31,.03,.0746,.00048)
box('wall',0,.33,.49,1.54,.25,.10,.005)
# Course of stones at the base of the house and the raised far curb.
# Leave a clear garden route all the way back through the grille.
for side in (-1,1):
    box('wall',side*1.217,.127,.475,.80,.56,.073,.002)['tag']='room'
    box('soil',side*1.072,-.024,.296,1.053,.038,.359,.002)['tag']='room'
    box('wall',side*1.601,.052,.28,.045,.137,.355,.002)
for i in range(13):
    box('wall',(i-6)*.253,.032,-2.192,.252,.082,.153,.0025)['tag']='room'
# Weathered dividers in the far gutter. Physics reads the same layout.
maze=json.load(open(Path(__file__).with_name('maze.json')))
pitch=maze['step']; thickness=maze['thickness']
for i,(x,z,u,v) in enumerate(maze['walls']):
    a=maze['x']+(x+u)*.5*pitch; b=maze['z']-(z+v)*.5*pitch
    h=maze['height']+.002*sin(9*i)
    box('wall',a,h*.5-.003,b,abs(u-x)*pitch+thickness,h+.006,abs(v-z)*pitch+thickness,.0024)['tag']='maze'
# Stable canopy occluders. Detailed scanned leaves are instanced at runtime.
for x,z in [(-.52,.24),(.66,.16)]:
    lathe('leg',x,-.007,z,[(0,.059),(.12,.046),(.81,.043)],True)
    box('sage',x,.96,z,.86,.23,.97,.092)
# The original kitchen GLB supplies these surfaces at runtime. Include their
# occlusion and bounced light in the floor bake without drawing a second copy.
def proxy(m,x,y,z,w,h,d):
    box(m,x,y,z,w,h,d,0)['tag']='proxy'
proxy("wall",0,-.018,-1.35,3.3,.036,2.93)
proxy('floor',-.44,.742,2.86,1.72,.035,.96)
for x in (-1.20,.32):
    for z in (2.47,3.25):proxy('leg',x,.36,z,.070,.724,.070)
for x in (-2.205,1.325):proxy('sill',x,1.23,3.5,.03,2.46,3.32)
proxy('sill',-.44,1.23,5.175,3.5,2.46,.03)
proxy('sill',-.44,2.47,3.5,3.50,.02,3.32)
proxy('sill',-1.50,.35,1.823,1.365,.7,.03)
proxy('sill',1.065,.35,1.823,.49,.7,.03)
lights.append(lamp('Skylight','AREA',(-.48,1.18,1.91),38,(.87,.91,1),(-.57,0,3.6),1.37))
t0=time.time();say=lambda *a: print('##',round(time.time()-t0,2),*a,flush=True)


WEIGHT = {'table': .85, 'prop': 1, 'back': .22, 'room': .28, 'turned': 1.1, 'pipe': 1.32, 'maze': 1.26}
objs = [o for o in sc.objects if o.type == 'MESH' and o['tag'] in WEIGHT]
def select(items):
    bpy.ops.object.select_all(action='DESELECT')
    for o in items: o.select_set(True)
    bpy.context.view_layer.objects.active = items[0]
for o in objs:
    me = o.data
    if len(me.uv_layers) > 1:
        for l in list(me.uv_layers)[1:]: me.uv_layers.remove(l)
    if me.uv_layers: me.uv_layers[0].name = 'UVMap'
    else: me.uv_layers.new(name='UVMap')
    me.uv_layers.new(name='lm'); me.uv_layers.active = me.uv_layers['lm']
    if 'lathe' in o:
        # Keep one continuous lighting island around each turned profile.
        n=o['lathe']; uv=me.uv_layers['lm'];length=0; arc=[0]
        for k in range(n,len(me.vertices),n):
            length+=(me.vertices[k].co-me.vertices[k-n].co).length
            arc.append(length)
        for face in me.polygons:
            cap=len(face.vertices)>4
            seam=min(i%n for i in face.vertices)==0 and max(i%n for i in face.vertices)==n-1
            for i in face.loop_indices:
                k,j=divmod(me.loops[i].vertex_index,n)
                u=1 if seam and j==0 else j/n
                uv.data[i].uv=(.14*u,arc[k]) if not cap else (.22+.022*cos(2*pi*j/n),(.1 if k else 0)+.022*sin(2*pi*j/n))
    else:
        select([o]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
    me.calc_loop_triangles(); uv = np.empty(len(me.loops) * 2, 'f'); layer = me.uv_layers['lm']; layer.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    tri = np.array([t.loops for t in me.loop_triangles]); a, b, c = uv[tri[:, 0]], uv[tri[:, 1]], uv[tri[:, 2]]
    ua = np.abs((b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]).sum() / 2; wa = sum(p.area for p in me.polygons)
    uv *= (wa / max(ua, 1e-9)) ** .5 * WEIGHT[o['tag']]; layer.data.foreach_set('uv', uv.ravel())
select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', scale=True, margin_method='FRACTION', margin=4.0 / SIZE, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
say('packed', len(objs))
image = bpy.data.images.new('atlas', SIZE, SIZE, float_buffer=True, alpha=False)
def aim(materials, img):
    made = []
    for m in materials:
        n = m.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; m.node_tree.nodes.active = n; made.append((m, n))
    return made
copies = []
for o in objs:
    c = o.copy(); c.data = o.data.copy(); sc.collection.objects.link(c); copies.append(c)
select(copies); bpy.ops.object.join(); bakery = bpy.context.view_layer.objects.active; bakery.name = 'bakery'
# Only the UV receivers were duplicated. The kitchen proxies stay visible
# in Cycles as shadow casters for both passes, outside the atlas and export.
for o in objs: o.hide_render = True
occluders = [o for o in sc.objects if o.type == 'MESH' and o.get('tag') == 'proxy']
assert occluders and all(not o.hide_render and o.visible_shadow for o in occluders)
bakery.data.uv_layers.active = bakery.data.uv_layers['lm']
nodes = aim({s.material for s in bakery.material_slots}, image)
background = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND').inputs[1]; sky = background.default_value
def passes(ob, img, margin):
    total = None
    for name, sun, kinds in (('sun bounce', True, {'INDIRECT'}), ('sky, lamps', False, {'DIRECT', 'INDIRECT'})):
        bpy.data.objects['sun'].hide_render = not sun;
        for light in lights: light.hide_render=sun
        background.default_value = 0 if sun else sky
        select([ob]); assert 'FINISHED' in bpy.ops.object.bake(type='DIFFUSE', pass_filter=kinds, margin=margin, use_clear=True)
        px = np.empty(img.size[0] * img.size[1] * 4, 'f'); img.pixels.foreach_get(px); total = px if total is None else total + px; say(name)
    return total.reshape(img.size[1], img.size[0], 4)[..., :3]
light = passes(bakery, image, 6); assert np.isfinite(light).all() and light.max() > .05
span = min(3.5, float(np.percentile(light.max(axis=2), 99.8))); say('atlas p50/p99.8/max', np.percentile(light, 50), span, light.max())
c = np.clip(light / span, 0, 1); srgb = np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
out = bpy.data.images.new('out', SIZE, SIZE, alpha=False); out.colorspace_settings.name = 'Non-Color'
out.pixels.foreach_set(np.dstack([srgb, np.ones(srgb.shape[:2])]).astype('f').ravel()); out.filepath_raw = str(OUT / 'light.png'); out.file_format = 'PNG'; out.save()
for m, n in nodes: m.node_tree.nodes.remove(n)

# ---- six hemispheres at every probe
origin, spacing, counts = (-2.18, .006, -2.14), (.067,.039,.058), (53,5,127)
axes = [(1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 0, -1), (0, -1, 0), (0, 1, 0)]
nx, ny, nz = counts; cols = 256; rows = (nx * ny * nz * 6 + cols - 1) // cols; verts, faces, uvs = [], [], []
corner = ((0, 0), (1, 0), (1, 1), (0, 1)); quads = []
for a in axes:
    n = Vector(a); u = n.orthogonal().normalized(); v = n.cross(u); quads.append([(n + u * (2 * i - 1) + v * (2 * j - 1)) * .001 for i, j in corner])
for z in range(nz):
    for y in range(ny):
        for x in range(nx):
            p = Vector((origin[0] + x * spacing[0], -(origin[2] + z * spacing[2]), origin[1] + y * spacing[1]))
            for q in quads:
                r, k = divmod(len(faces), cols); f = len(verts); verts += [p + w for w in q]; faces.append((f, f + 1, f + 2, f + 3)); uvs += [((k + i) / cols, (r + j) / rows) for i, j in corner]
me = bpy.data.meshes.new('probes'); me.from_pydata(verts, [], faces); me.uv_layers.new().data.foreach_set('uv', np.asarray(uvs, 'f').ravel())
ob = bpy.data.objects.new('probes', me); sc.collection.objects.link(ob); white = bpy.data.materials.new('probe'); white.use_nodes = True; me.materials.append(white)
for ch in ('diffuse', 'glossy', 'transmission', 'shadow', 'volume_scatter'): setattr(ob, 'visible_' + ch, False)
faces_img = bpy.data.images.new('faces', cols * 2, rows * 2, float_buffer=True, alpha=False); aim([white], faces_img); sc.cycles.samples = 128
rgb = passes(ob, faces_img, 0).reshape(rows, 2, cols, 2, 3).mean(axis=(1, 3)).reshape(-1, 3)[:len(faces)].reshape(nz, ny, nx, 6, 3)
# Probes buried inside a cake see nothing. Fill them from their neighbours.
dead = rgb.max(axis=(3, 4)) < np.percentile(rgb.max(axis=(3, 4)), 50) * .08; say('buried probes', int(dead.sum()), 'of', dead.size)
for _ in range(8):
    if not dead.any(): break
    acc = np.zeros_like(rgb); cnt = np.zeros(dead.shape)
    for ax in range(3):
        for s in (-1, 1):
            ok = np.roll(~dead, s, ax); edge = [slice(None)] * 3; edge[ax] = 0 if s == 1 else -1; ok[tuple(edge)] = False
            acc += np.roll(rgb, s, ax) * ok[..., None, None]; cnt += ok
    fix = dead & (cnt > 0); rgb[fix] = acc[fix] / cnt[fix][:, None, None]; dead &= ~fix
rgb = rgb.reshape(-1, 6, 3); W = np.array([.2126, .7152, .0722]); lum = rgb @ W; delta = rgb[:, ::2] - rgb[:, 1::2]; d = lum[:, ::2] - lum[:, 1::2]
amp = np.linalg.norm(d, axis=1, keepdims=True); unit = d / np.maximum(amp, 1e-6); color = (delta * unit[:, :, None]).sum(axis=1); ambient = np.minimum(rgb[:, ::2], rgb[:, 1::2]).mean(axis=(1, 2))
rng = float(max(amp.max() / 2, color.max() / 2, ambient.max()))
packed = np.concatenate([np.c_[unit * .5 + .5, amp / 2 / rng], np.c_[color / 2 / rng, ambient / rng]]); np.rint(np.clip(packed, 0, 1) * 255).astype('uint8').tofile(OUT / 'probes.bin')
json.dump({'grid':{'origin':origin,'spacing':spacing,'counts':counts,'range':rng},'span':span,'samples':SAMPLES},open(OUT/'route.json','w'))
bpy.data.objects.remove(bakery); bpy.data.objects.remove(ob)
# Occlusion proxies for the trees are excluded from the final scene.
trees=objs[-4:]
for o in objs: o.hide_render=False; o.data.uv_layers.active_index=0; o.data.uv_layers['UVMap'].active_render=True
select([o for o in objs if o not in trees])
bpy.ops.object.join(); bpy.context.view_layer.objects.active.name='Under the floor'
bpy.ops.export_scene.gltf(filepath=str(OUT/'route.glb'),export_format='GLB',use_selection=True,export_yup=True,export_animations=False)
say('done')
