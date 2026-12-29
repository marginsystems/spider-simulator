import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {lit} from '../src/light.js'
import {NEST,spacing,depth as retreatDepth,lip} from './nest.js'

// Grounded placements in metres. The fern scan contains four separate plants,
// laid out in a grid for preview. Each geometry has its own local root.
// [x, z, scale, yaw, ground height, vertical growth]
const beds = {
  fern_02_a: [
    [.326,-1.947,.113,.75,0], [.777,-2.107,.18,3.11,.071], [.655,-1.799,.116,1.55,.074],
    [-.207,.403,.145,.81], [.255,.166,.26,5.1], [-.327,.181,.33,3.1],
    [.344,.37,.26,2.5], [.056,-1.926,.16,.63,0]
  ],
  fern_02_b: [
    // The upright fronds frame the view through the vent's central grille.
    [-.33,.255,.475,4.91,-.005,1.4], [.33,.255,.45,2.95,-.005,1.4],
    [.262,.334,.176,4.53], [-.276,.213,.204,1.62]
  ],
  fern_02_c: [
    [-.355,.388,.34,2.5], [.31,.195,.475,1.57,-.005,1.33], [-.231,.304,.16,.3],
    [-.31,.195,.475,1.96,-.005,1.31],
    [.216,.391,.117,1.2], [.235,-1.917,.15,1.3,0]
  ],
  fern_02_d: [
    [.464,-2.105,.189,5.72,.069], [.946,-1.794,.12,5.34,.07], [.337,-1.795,.105,3.34,.074],
    [.224,.244,.173,4.64], [-.196,.173,.105,1.25], [.471,.391,.25,1.52],
    [-.483,.155,.289,4.48], [.151,-1.946,.137,3.68,0]
  ]
}
const stones = [
  [.301,-1.922,.179,.78,-.005],[.353,-1.936,.148,1.98,-.006],[.946,-1.767,.162,.145,-.006],
  [-.191,.392,.174,.11], [.204,.412,.245,1.55], [-.237,.355,.318,.41],
  [.259,.366,.423,.73], [-.20,.261,.224,.66], [.209,.299,.259,3.11],
  [.253,.23,.337,5.4], [-.394,.308,.421,1.26], [-.354,.164,.267,4.8],
  [.414,.188,.368,2.77], [-.228,.177,.249,4.93], [.196,.197,.183,.28],
  [.077,-1.903,.18,3.78,-.004], [.219,-1.909,.22,.38,-.006],
  [.245,-1.887,.132,1.25,-.003]
]

function plant(root, mesh, positions, ground, preserveTransform = false) {
  // Never join the opposite curb or both sides of the tunnel into one bound.
  const cells = new Map()
  for (const placement of positions) {
    const [x,z] = placement
    const key = 3*Math.floor(z/.125) + (z < 0 && x > .275 ? 2 : x>0 ? 1 : 0)
    if (!cells.has(key)) cells.set(key,[])
    cells.get(key).push(placement)
  }
  for (const batch of cells.values()) {
    const group = new T.InstancedMesh(mesh.geometry, mesh.material, batch.length)
    group.name = mesh.name
    group.castShadow = group.receiveShadow = true
    const pose = new T.Matrix4()
    batch.forEach(([x,z,scale,yaw,y=ground,growth=1], i) => {
      pose.makeRotationY(yaw).scale(new T.Vector3(scale,scale*growth,scale)).setPosition(x,y,z)
      if (preserveTransform) pose.multiply(mesh.matrixWorld)
      group.setMatrixAt(i, pose)
    })
    group.computeBoundingSphere()
    root.add(group)
  }
}

// Keep every triangle and all original vertex attributes. Bin the packed
// signed-normalized positions once, before upload. Both trees then share one
// index buffer and one set of attributes per material, across all draw ranges.
function treeCells(source, divisions) {
  const position = source.attributes.position
  const data = position.array, stride = position.data?.stride ?? position.itemSize
  // An unpacked source asset can use arbitrary units. Draw that directly.
  if (!position.normalized || !(data instanceof Int16Array)) return [source]
  const offset = position.offset ?? 0
  const ids = source.index.array
  const cell = new Uint8Array(ids.length/3)
  const counts = new Uint32Array(divisions**3)
  const factor = divisions / 65536
  for (let i=0; i<ids.length; i+=3) {
    const v = ids[i]*stride + offset
    const x = Math.floor((data[v]+32768)*factor)
    const y = Math.floor((data[v+1]+32768)*factor)
    const z = Math.floor((data[v+2]+32768)*factor)
    const key = x + divisions*(y + divisions*z)
    cell[i/3] = key
    counts[key] += 3
  }
  const cursor = new Uint32Array(counts.length)
  for (let i=1; i<cursor.length; i++) cursor[i] = cursor[i-1]+counts[i-1]
  const sorted = new ids.constructor(ids.length)
  for (let i=0; i<ids.length; i+=3) {
    const key = cell[i/3], j = cursor[key]
    sorted[j] = ids[i]; sorted[j+1] = ids[i+1]; sorted[j+2] = ids[i+2]
    cursor[key] += 3
  }
  const index = new T.BufferAttribute(sorted,1)
  const point = new T.Vector3(), parts = []
  for (let i=0; i<counts.length; i++) {
    if (!counts[i]) continue
    const part = new T.BufferGeometry()
    for (const [key,attr] of Object.entries(source.attributes)) part.setAttribute(key,attr)
    part.setIndex(index)
    const end = cursor[i], start = end-counts[i]
    part.setDrawRange(start,counts[i])
    // A triangle may cross a cell edge. Bound all its corners, so no view
    // (including the mirror and shadow cameras) loses the overlapping part.
    const box = new T.Box3()
    for (let j=start; j<end; j++) {
      const v = sorted[j]*stride + offset
      box.expandByPoint(point.fromArray(data,v))
    }
    box.min.multiplyScalar(1/32767).clampScalar(-1,1)
    box.max.multiplyScalar(1/32767).clampScalar(-1,1)
    part.boundingBox = box.expandByScalar(.000001)
    part.boundingSphere = box.getBoundingSphere(new T.Sphere())
    parts.push(part)
  }
  return parts
}

function plantTrees(root,tree) {
  const parts = treeCells(tree.geometry, tree.material.alphaTest ? 6 : 3)
  for (const [x,z,scale,yaw] of [[-.52,.24,.39,-.37],[.66,.16,.37,2.38]]) {
    const pose = new T.Matrix4().makeRotationY(yaw).scale(new T.Vector3(scale,scale,scale))
    // Preserve the source node's Meshopt dequantization transform.
    pose.setPosition(x,-.004,z).multiply(tree.matrixWorld)
    for (const geometry of parts) {
      const piece = new T.Mesh(geometry,tree.material)
      piece.name = tree.name
      piece.castShadow = piece.receiveShadow = true
      piece.matrixAutoUpdate = false
      piece.matrix.copy(pose)
      root.add(piece)
    }
  }
}

function addMesh(root, name, geometry, material) {
  const mesh = new T.Mesh(geometry, lit(material, {still:true}))
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  return mesh
}

// Parameterise a continuous surface. The leaf samples one photographed blade
// from the tree's atlas, with the midrib following the crest of the curl.
function surface(w, h, point, uv) {
  const grid = new T.PlaneGeometry(1, 1, w, h)
  const a = grid.attributes
  for (let i=0; i<a.position.count; i++) {
    const s = a.uv.getX(i), t = a.uv.getY(i)
    const p = point(s,t)
    a.position.setXYZ(i,p.x,p.y,p.z)
    if (uv) a.uv.setXY(i,...uv(s,t))
  }
  grid.computeVertexNormals()
  return grid
}
const width = s => Math.pow(Math.sin(Math.PI*s), .59)
function leaf(s,t) {
  const r = width(s), v = 2*t-1
  const curl = .94 + .26*v - .37*v*v + .07*Math.abs(v) + .022*Math.sin(40*s+v)*v
  return new T.Vector3(.083+.124*s, .00015+.041*r*curl, -1.887+.035*r*v+.003*Math.sin(7*s))
}
function tube(points, radius, sides = 5) {
  return new T.TubeGeometry(new T.CatmullRomCurve3(points), points.length*2, radius, sides)
}

// Three plies twist around a continuous cord. Its ends wrap over the
// entrance rims, with a heart loop and an over-under crossing at the middle.
function keepsake(home) {
  const path=new T.CatmullRomCurve3([
    [-22,21,-6],[-21,24,0],[-18,24,1],[-12,21,2],[-6,17.4,3.6],[-1,16,4.3],
    [1,16.4,4.4],[5.6,20.8,4.1],[7,24.4,3.4],[5.3,27,3],[2.4,26.8,3.2],
    [0,24.6,3.6],[-2.7,26.9,4],[-5.4,26.8,4.3],[-7.1,24.4,4.6],
    [-5.8,21,5],[-1,16.4,5.7],[1.2,15.9,5.9],[6,17.2,5],
    [12,21,2.6],[18,24,1],[21,24,0],[22,21,-6]
  ].map(([x,y,z])=>new T.Vector3(NEST.x+x*.001,y*.001,lip+z*.001)))
  const n=256,{normals,binormals}=path.computeFrenetFrames(n,false)
  const centers=path.getSpacedPoints(n),fibers=[]
  function offset(i,angle,r){
    return centers[i].clone().addScaledVector(normals[i],r*Math.cos(angle))
      .addScaledVector(binormals[i],r*Math.sin(angle))
  }
  function yarn(points,radius,sides,color){
    const geo=tube(points,radius,sides)
    const colors=new Float32Array(geo.attributes.position.count*3)
    const dye=new T.Color(color)
    for(let i=0;i<colors.length;i+=3)dye.toArray(colors,i)
    geo.setAttribute('color',new T.BufferAttribute(colors,3))
    fibers.push(geo)
  }
  const twist=2*Math.PI*25/n
  for(const [j,color] of [0xd62421,0xb30e12,0xeb4734].entries()){
    const ply=centers.map((_,i)=>offset(i,i*twist+2*Math.PI*j/3,.00029))
    yarn(ply,.000335,8,color)
  }
  // Fine, raised loops catch grazing light without an extra render pass.
  for(let j=0;j<72;j++){
    const k=j*79%(n-7)
    yarn(Array.from({length:7},(_,i)=>offset(k+i,j*2.4+i*.19,
      .00041+(.00029+.00018*Math.sin(j)**2)*Math.sin(Math.PI*i/6))),.000027,4,0xf56a51)
  }
  addMesh(home,'The red thread',mergeGeometries(fibers),new T.MeshPhysicalMaterial({
    vertexColors:true, roughness:.72,sheen:.77,sheenColor:0xee7357,sheenRoughness:.59
  }))
}

function shelterShadow(home){
  const plane=new T.PlaneGeometry(.145,.092).rotateX(-Math.PI/2)
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 mm;
      void main(){
        mm=position.xz*1000.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 mm;
      void main(){
        vec2 p=vec2(abs(mm.x)-21.,mm.y);
        float shade=1.-smoothstep(.55,1.22,length(mm/vec2(59.,37.)));
        float side=(1.-smoothstep(0.,6.,abs(abs(p.x)-18.)))*(1.-smoothstep(15.,24.,abs(p.y)));
        gl_FragColor=vec4(.01,.006,.003,.37*shade+.45*side);
      }`
  })
  const shadow=new T.Mesh(plane,material)
  shadow.name='Shelter contact'
  shadow.position.set(NEST.x,.000025,lip-.020)
  shadow.renderOrder=-1
  home.add(shadow)
}
function reunion(root, leaves) {
  const home = new T.Group()
  home.name = 'Two silk retreats'
  root.add(home)
  shelterShadow(home)
  const blade = leaves.clone()
  blade.color.setRGB(2.15,.78,.26)
  blade.alphaTest = 0
  blade.alphaToCoverage = false
  const curl = surface(56,28,leaf,(s,t) => [
    (256+144*s)/1024, (449+27*s+31*(2*t-1)*width(s))/1024
  ])
  addMesh(home,'Curled shelter leaf',curl,blade)
  const stem = Array.from({length:41}, (_,i) => leaf(i/40,.5))
  stem.unshift(new T.Vector3(.073,.0006,-1.878))
  const veins = [tube(stem,.00071,7)]
  for (let i=1;i<10;i++) for (const sign of [-1,1]) {
    const start = i*.086+.022*sign
    veins.push(tube(Array.from({length:13}, (_,j) => {
      const p = leaf(start+.11*j/12,.5+sign*.48*j/12)
      p.y -= .00009
      return p
    }),.00021))
  }
  addMesh(home,'Leaf veins',mergeGeometries(veins),new T.MeshStandardMaterial({color:0xc28227,roughness:.77}))

  // Two open-ended hammocks, big enough for a 21 mm jumping spider. Arching
  // strands follow the silk wall and its uneven lip around each entrance.
  const webs = [], strands = []
  for (const sign of [-1,1]) {
    const point = (s,t) => {
      const a = Math.PI*s
      const r = (1-.115*Math.sin(4*t)+.016*Math.cos(7*a+sign*3*t)+.011*Math.sin(13*a+9*t)) *
        Math.sqrt(Math.max(0,1-t**6))
      const rim = .00048*Math.sin(16*a+sign)*Math.exp(-9*t)
      return new T.Vector3(NEST.x+sign*spacing+.0187*r*Math.cos(a),
        .00008+.024*r*Math.sin(a),lip-retreatDepth*t+.002*sign*Math.cos(a)+rim)
    }
    webs.push(surface(48,22,point))
    for (let i=0;i<42;i++) {
      const depth = i < 5 ? i*.008 : (i-4)/38
      strands.push(tube(Array.from({length:24}, (_,j) => {
        const s = j/23
        const bend=Math.min(.058,depth,1-depth)
        return point(s,depth+bend*(.73*Math.sin(s*8+i*17+sign)+.23*Math.sin(s*19+i*.8)))
      }), i<5 ? .00019 : .000083))
    }
    for (let i=1;i<28;i++) {
      strands.push(tube(Array.from({length:13}, (_,j) =>
        point(i/28+.029*Math.sin(i*7+j*.6+sign)+.013*Math.sin(j*1.2+i)*Math.sin(j*Math.PI/12),j/12)),.000082))
    }
    for (let i=1;i<7;i++) {
      const p = point(.32+i*.05,.2)
      const q = leaf((p.x-.083)/.124,.77)
      strands.push(tube([p,p.clone().lerp(q,.5).addScalar(-.00045),q],.000074))
    }
    // Thread the lower margins together so the sides grip the asphalt.
    for(let i=0;i<13;i++){
      strands.push(tube(Array.from({length:19},(_,j)=>{
        const a=Math.PI*2*j/18+i*.32
        const r=.91-.057*i+.043*Math.sin(5*a+sign*i)
        return new T.Vector3(NEST.x+sign*spacing+.018*r*Math.cos(a),
          .00014+.00008*Math.sin(i*4+a*5),lip-.02+.02*r*Math.sin(a))
      }),.000082,4))
    }
  }
  const lace = addMesh(home,'Silk lining',mergeGeometries(webs),new T.MeshPhysicalMaterial({
    color:0xfcedd1, transparent:true, opacity:.54, side:T.DoubleSide, depthWrite:false,
    roughness:.7, sheen:.75, sheenColor:0xfff5e7
  }))
  lace.castShadow = false
  addMesh(home,'Woven silk',mergeGeometries(strands),new T.MeshStandardMaterial({color:0xfff8e6,roughness:.42}))

  keepsake(home)
}

export async function createGarden(scene) {
  const root = new T.Group()
  root.name = 'Garden'
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const load = async name => {
    const {scene} = await loader.loadAsync(new URL('path/'+name+'/model.glb',document.baseURI).href)
    scene.updateMatrixWorld(true)
    const meshes = []
    scene.traverse(o=>{ if (o.isMesh) meshes.push(o) })
    for (const m of new Set(meshes.map(o=>o.material))) {
      for (const t of Object.values(m)) if (t?.isTexture) t.anisotropy = 16
      if (m.transparent || m.alphaTest) {
        // Cutouts avoid sorting overlapping fronds and soften the edge with MSAA.
        Object.assign(m,{transparent:false,depthWrite:true,alphaTest:.43,alphaToCoverage:true,side:T.DoubleSide})
      }
      lit(m,{still:true})
    }
    return meshes
  }
  const [trees, ferns, rocks] = await Promise.all(['tree_small_02','fern_02','rock_07'].map(load))
  for (const tree of trees) plantTrees(root,tree)
  for (const fern of ferns) plant(root,fern,beds[fern.name],-.005)
  // Use the same scanned stone in small clusters along the damp wall.
  const bank = Array.from({length:28},(_,i)=>[
    .202+.017*Math.sin(i*1.87),.565+i*.039+.014*Math.sin(i*11),
    .126+.083*Math.cos(i*1.65),i*2.39,-.012-.006*Math.sin(i*3.3),1.28
  ])
  for (const rock of rocks) plant(root,rock,[...stones,...bank],-.011,true)
  reunion(root, trees.find(t=>t.material.name==='tree_small_02_leaves').material)
  root.dispose = () => {
    root.removeFromParent()
    const resources = new Set()
    root.traverse(o => {
      if (!o.isMesh) return
      if (o.isInstancedMesh) o.dispose()
      resources.add(o.geometry)
      resources.add(o.material)
      for (const t of Object.values(o.material)) if (t?.isTexture) resources.add(t)
    })
    for (const r of resources) { r.dispose(); r.image?.close?.() }
    root.clear()
  }
  scene.add(root)
  return root
}
