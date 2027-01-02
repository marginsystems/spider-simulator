import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {field, lit, noise, probeGLSL} from '../src/light.ts'
import {ORIGIN} from './world.ts'
import {filmY, leaks, pipeLeaks, stain, waterMotion} from './leaks.ts'
import type {Bare, Patch, Piece} from './garden.ts'
import type {Pool} from './leaks.ts'
import type {Rest} from './picture.ts'

export type Scan =
  | 'oak_wood_planks'
  | 'rough_wood'
  | 'wood_peeling_paint_weathered'
  | 'rusty_metal_02'
  | 'rustic_stone_wall'
  | 'forest_floor'
export type Maps = [albedo: T.Texture, normal: T.Texture, arm: T.Texture]
export type Scans = Record<Scan, Maps>
type Mark = [x: number, y: number, z: number, width: number, depth: number, yaw: number, weight: number]
type Turned = [radius: number, along: number]
type Crust = {area: number; x: number; y: number; dx: number; dy: number; ex: number; ey: number}
type Road = T.Mesh<T.PlaneGeometry, T.Material>

const V = T.Vector3,
  {sin, cos, PI} = Math
const pool = `
  float spillEdge(vec2 p){
    float z=p.y-1.985;
    float edge=length(vec2(p.x*3.8,(z+.029*sin(p.x*28.)+.012)*19.));
    edge=min(edge,length((p-vec2(.063,1.896))*vec2(16.,25.)));
    return edge+.09*sin(p.x*103.+sin(z*162.))+.035*sin(p.x*332.+z*119.);
  }`

export function wetEdge(shader: {fragmentShader: string}, id: string) {
  const wood = id === 'floor' || id === 'beam'
  shader.fragmentShader =
    pool +
    stain +
    '\n' +
    shader.fragmentShader
      .replace(
        '#include <clipping_planes_fragment>',
        `
      #include <clipping_planes_fragment>
      vec3 board=cameraPosition - vViewPosition * mat3(viewMatrix) - routeOrigin;
      if(cameraPosition.y<routeOrigin.y && board.y<-.0006)discard;`,
      )
      .replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      float porous=grain(board.xz*162.)-.5;
      float channelEdge=max(.098-board.x,board.y);
      float waterline=${
        id === 'floor'
          ? '1.-smoothstep(.87,1.19,spillEdge(board.xz)+porous*.21)'
          : '1.-smoothstep(.0004,.012,channelEdge+porous*.006)'
      };
      ${id === 'floor' ? '' : 'waterline*=smoothstep(.49,.54,board.z)*(1.-smoothstep(1.64,1.68,board.z));'}
      ${
        id === 'beam'
          ? `
        if(board.x<-.098 && board.y<.001){
          float seep=1.-smoothstep(.78,1.19,stainEdge(board.xz)+porous*.21);
          waterline=max(waterline,seep);
        }`
          : ''
      }
      diffuseColor.rgb*=mix(vec3(1.),vec3(.57,.63,.65),waterline);
      ${
        wood
          ? `
        // Splits interrupt individual fibres along the grain. Filter the
        // shortest ones out beyond the depth of field.
        vec2 mmWood=board.${id === 'beam' ? 'zx' : 'xz'}*1000.;
        float poreScale=seen(length(fwidth(mmWood))*.64);
        float run=grain(mmWood*vec2(.038,.82));
        float streak=grain(mmWood*vec2(.16,3.1));
        float split=smoothstep(.65,.92,run*.68+streak*.32)*poreScale;
        float ridge=grain(mmWood*vec2(.19,6.2))-.5;
        diffuseColor.rgb*=1.-.55*split+.24*ridge*seen(length(fwidth(mmWood))*4.);
      `
          : ''
      }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.23,waterline*.88);
      ${wood ? 'roughnessFactor+=split*.23;relief-=.10*split;' : ''}`,
      )
}

const vertex = `
  varying vec3 point;
  varying vec4 clipPoint;
  uniform vec3 routeOrigin;
  void main(){
    point=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
    // The beam sits 2 mm lower than the main floor. Project its
    // contact points into the same reflected camera as the street.
    vec3 reflected=vec3(point.x,2.*routeOrigin.y-point.y,point.z);
    clipPoint=projectionMatrix*viewMatrix*vec4(reflected,1.);
  }`
const fragment = `
  varying vec3 point;
  varying vec4 clipPoint;
  uniform sampler2D mirrorImage,bed,bedN;
  uniform vec3 routeOrigin;
  uniform vec4 waves[WAVE_CAPACITY],rings[2];
  uniform int activeWaves;
  uniform float clock;
  ${pool}
  ${stain}
  ${probeGLSL}
  // Two signed slopes and the height of the passing crest. The crest
  // focuses light on the bed even where the reflected rafters are dark.
  vec3 wake(vec2 p,vec4 source,float speed,float k) {
    vec2 d=p-source.xy;
    float r=length(d),age=source.z;
    float phase=r-.002-speed*age;
    if(phase>.012||phase<-.032)return vec3(0.);
    float envelope=(phase+.006)/(phase>-.006?.008:.015);
    float fade=source.w*exp(-envelope*envelope-3.17*age)*(1.-smoothstep(.44,.63,age));
    return vec3(d/max(.0005,r)*cos(phase*k),sin(phase*k))*fade;
  }
  void main(){
    vec2 p=point.xz-routeOrigin.xz;
    vec3 ray=normalize(cameraPosition-point);
    float t=clock;
    #ifdef SPILL
      #ifdef SEEP
      float edge=stainEdge(p);
      if(p.x>-.0987)discard;
      #else
      float edge=spillEdge(p);
      #endif
      if(edge>1.026)discard;
      float room=1.-smoothstep(.78,1.025,edge);
      vec2 slope=vec2(0.);
    #else
      float bank=min(p.x-.097,.225-p.x);
      float room=smoothstep(0.,.008,bank);
      vec2 q=vec2(p.x*130.,p.y*172.+t*3.7);
      vec2 detail=texture2D(bedN,p*4.4+vec2(.008*t,.081*t)).rg-.5;
      vec2 slope=vec2(.017*sin(q.x+.58*sin(q.y*.38)+t*.72),
                      .023*cos(q.y+1.86*sin(.43*q.x+t*.7))+.012*sin(q.x*.6+q.y*.58));
      slope+=.064*detail;
    #endif
    vec3 wave=vec3(0.);
    for(int i=0;i<activeWaves;i++){
      wave+=wake(p,waves[i],.146+.019*waves[i].w,519.);
    }
    #ifdef SEEP
      for(int i=0;i<2;i++)if(rings[i].z<.55){
        wave+=1.95*wake(p,rings[i],.193,623.);
        wave+=.57*wake(p,rings[i],.144,745.);
      }
    #endif
    float detailFade=1.-smoothstep(.0013,.0048,length(fwidth(p)));
    wave*=room*detailFade;
    slope*=room*detailFade;
    slope+=.155*wave.xy/(1.+.41*length(wave.xy));
    vec3 normal=normalize(vec3(-slope.x,1.,-slope.y));
    float cosine=clamp(dot(ray,normal),0.,1.);
    float fres=.021+.979*pow(1.-cosine,5.);
    // Project displacement in world space so turning the camera cannot
    // turn the ripple. Keep mirrors registered even on supersampled views.
    vec2 uv=clipPoint.xy/clipPoint.w*.5+.5;
    vec2 border=smoothstep(vec2(0.),vec2(.036),min(uv,1.-uv));
    vec2 warp=(viewMatrix*vec4(normal.x,0.,normal.z,0.)).xy;
    uv=clamp(uv+warp*(.154+.16*fres)*border.x*border.y,0.,1.);
    vec3 reflection=texture2D(mirrorImage,vec2(uv.x,1.-uv.y)).rgb;
    vec3 bounceLight=bounce(point,normal);
    float crest=clamp(wave.z,-1.,1.);
    float tilt=min(1.,length(wave.xy));
    float glint=clamp(.72*max(crest,0.)+.49*tilt+.20*dot(wave.xy,ray.xz),0.,1.);
    vec3 scatter=bounceLight*vec3(.32,.51,.59)*glint;
    #ifdef SPILL
      float rim=smoothstep(.903,1.,edge);
      float film=.22+.76*fres+.12*rim+.43*min(1.,tilt+abs(crest));
      vec3 color=reflection*(1.+.4*min(0.,crest))+scatter+rim*bounceLight*.23;
      gl_FragColor=vec4(color,min(1.,film)*(1.-smoothstep(.985,1.026,edge)));
    #else
      // The light aperture is the slatted grille, not a second sun.
      vec3 toward=normalize(vec3(.008,.058,.503)-(point-routeOrigin));
      vec3 shine=bounceLight*pow(max(0.,dot(normal,normalize(ray+toward))),146.)*.075;
      vec2 at=(p+normal.xz*.026-ray.xz*.011)*vec2(1.,-1.)/.55;
      vec3 base=texture2D(bed,at).rgb;
      vec3 rockN=texture2D(bedN,at).xyz*2.-1.;
      float a=sin(q.x*.73+cos(q.y*.55))*cos(q.y*.65+sin(q.x*.89));
      float b=sin(q.y*.21+t*.34+cos(q.x*.69))*cos(q.x*.71+sin(q.y*.57));
      float caustic=pow(clamp(.5+.5*a*b,0.,1.),3.);
      float depth=clamp(.32+.62*room-.35*base.r,0.,1.);
      vec3 tint=mix(vec3(.57,.81,.76),vec3(.20,.54,.59),depth);
      vec3 transmitted=(base*tint*(.85+.093*rockN.y+.43*caustic)+vec3(.02,.053,.066)*depth)*bounceLight;
      vec3 water=mix(transmitted*(1.+.35*crest),reflection,min(1.,fres*.89+.065+.24*tilt));
      gl_FragColor=vec4(water*(.68+.32*room)+shine+scatter*.68,1.);
    #endif
  }`

export function waterSurfaces(
  scene: T.Object3D,
  reflection: {texture: T.Texture},
  textures: {rustic_stone_wall: T.Texture[]},
) {
  const motion = waterMotion()
  const rings = leaks.map(() => new T.Vector4(0, 0, 5, 0))
  const drips = pipeLeaks(scene, rings)
  const [bed, normal] = textures.rustic_stone_wall
  const clock = {value: 0}
  function place(name: Pool, geometry: T.BufferGeometry) {
    const spill = name !== 'channel'
    const defines: {WAVE_CAPACITY: number; SPILL?: number; SEEP?: number} = {WAVE_CAPACITY: motion.limit}
    if (spill) defines.SPILL = 1
    if (name === 'seep') defines.SEEP = 1
    const material = new T.ShaderMaterial({
      uniforms: {
        ...field,
        clock,
        routeOrigin: {value: ORIGIN},
        ...motion.pools[name],
        rings: {value: rings},
        mirrorImage: {value: reflection.texture},
        bed: {value: bed},
        bedN: {value: normal},
      },
      defines,
      transparent: spill,
      depthWrite: !spill,
      vertexShader: vertex,
      fragmentShader: fragment,
    })
    const plane = new T.Mesh(geometry, material)
    plane.name = name
    scene.add(plane)
    return plane
  }
  const sheet = (w: number, d: number, x: number, y: number, z: number) =>
    new T.PlaneGeometry(w, d).rotateX(-PI / 2).translate(x, y, z)
  const seep = place('seep', mergeGeometries(leaks.map(({x, z}) => sheet(0.078, 0.108, x - 0.018, filmY, z + 0.018))))
  const spill = place('spill', sheet(0.65, 0.42, 0, 0.00016, 1.984))
  const channel = place('channel', sheet(0.129, 1.15, 0.161, -0.00055, 1.09))
  function update(t: number, p: T.Vector3Like) {
    clock.value = t
    motion.update(t, p)
    drips.update(t, p)
    seep.visible = drips.drops.visible
  }
  return {update, surfaces: [spill, channel, seep]}
}

function contactShadows(scene: T.Object3D, marks: Mark[]) {
  const base = new T.PlaneGeometry(2, 2).rotateX(-PI / 2)
  base.setAttribute(
    'weight',
    new T.InstancedBufferAttribute(
      Float32Array.from(marks, m => m[6]),
      1,
    ),
  )
  const shadow = new T.InstancedMesh(
    base,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `
      attribute float weight;
      varying float strength;
      varying vec2 offset;
      void main(){
        strength=weight; offset=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying float strength;
      varying vec2 offset;
      void main(){
        float r=dot(offset,offset);
        float shape=.72*exp(-4.8*r)+.28*exp(-2.8*r);
        gl_FragColor=vec4(vec3(.009,.005,.002),shape*strength*(1.-smoothstep(.7,1.,r)));
      }`,
    }),
    marks.length,
  )
  const m = new T.Object3D()
  marks.forEach(([x, y, z, w, d, yaw], i) => {
    m.position.set(x, y, z)
    m.scale.set(w, 1, d)
    m.rotation.y = yaw
    m.updateMatrix()
    shadow.setMatrixAt(i, m.matrix)
  })
  shadow.renderOrder = 2
  shadow.name = 'Crumbs, spool and riverbank contact'
  shadow.matrixAutoUpdate = false
  scene.add(shadow)
  return shadow
}

function add(scene: T.Object3D, name: string, geometry: T.BufferGeometry, material: T.Material) {
  const object = new T.Mesh(geometry, material)
  object.name = name
  object.castShadow = object.receiveShadow = true
  scene.add(object)
  return object
}

function pastry(kitchen: T.Object3D) {
  let food: Piece | undefined
  kitchen.traverse((obj: Bare | Piece) => {
    if (!food && obj.isMesh && /croissant/i.test(obj.material.name + ' ' + obj.name + ' ' + obj.parent!.name))
      food = obj
  })
  if (!food) return null
  const {map, normalMap, roughnessMap} = food.material
  const {
    index,
    attributes: {uv},
  } = food.geometry
  const patches: Crust[] = []
  for (let i = 0; i < (index?.count ?? uv.count); i += 3) {
    const a = index ? index.getX(i) : i,
      b = index ? index.getX(i + 1) : i + 1,
      c = index ? index.getX(i + 2) : i + 2
    const x = uv.getX(a),
      y = uv.getY(a)
    const dx = uv.getX(b) - x,
      dy = uv.getY(b) - y,
      ex = uv.getX(c) - x,
      ey = uv.getY(c) - y
    const area = Math.abs(dx * ey - dy * ex)
    if (area > 0) patches.push({area, x, y, dx, dy, ex, ey})
  }
  patches.sort((a, b) => b.area - a.area)
  if (!patches.length || !map) return null
  const material = lit(
    new T.MeshStandardMaterial({
      map,
      normalMap,
      normalScale: new T.Vector2(0.61, 0.61),
      roughnessMap,
      roughness: 0.96,
      vertexColors: true,
    }),
    {still: true},
  )
  const compile = material.onBeforeCompile
  material.onBeforeCompile = (shader, r) => {
    compile.call(material, shader, r)
    shader.fragmentShader =
      noise +
      '\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec3 sampleCrust=texture2D(map,vMapUv).rgb;
      vec3 crumb=(cameraPosition-vViewPosition*mat3(viewMatrix))*1000.;
      float grainPx=length(fwidth(crumb));
      float cell=grain(crumb*3.15);
      float hole=smoothstep(.63,.9,cell)*seen(grainPx*2.);
      float fleck=(grain(crumb*9.)-.5)*seen(grainPx*7.);
      vec3 crust=sampleCrust*.92+vec3(.029,.009,.003);
      vec3 torn=vec3(.74,.50,.25)*(.52+.6*sqrt(sampleCrust.r));
      diffuseColor.rgb=mix(crust,torn,vColor.r)*vColor.g*(1.-.63*hole+.33*fleck);
    `,
        )
        .replace('#include <color_fragment>', '')
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        float pit=(.094*hole-.019*fleck)*.001;
        vec3 tangentX=dFdx(vViewPosition),tangentY=dFdy(vViewPosition);
        vec3 crossX=cross(tangentY,normal),crossY=cross(normal,tangentX);
        float det=dot(tangentX,crossX);
        normal=normalize(normal*abs(det)-sign(det)*(dFdx(pit)*crossX+dFdy(pit)*crossY));
      `,
        )
  }
  material.customProgramCacheKey = () => 'baked-pastry-fragments'
  return {material, patches: patches.slice(0, 28)}
}

async function scatter(scene: T.Object3D, kitchen: T.Object3D, marks: Mark[], rest: Rest) {
  const source = pastry(kitchen)
  if (!source) return
  const pieces: T.BufferGeometry[] = []
  let seed = 15143
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const piles = [
    [-0.113, 2.11],
    [-0.087, 1.878],
    [-0.157, 1.805],
    [0.114, 2.063],
    [0.163, 1.954],
    [0.086, 1.831],
    [0.137, 1.753],
    [-0.048, 1.793],
    [0.076, 2.139],
    [-0.174, 2.013],
  ]
  for (const [cx, cz] of piles) {
    await rest()
    const tilt = rnd() * PI * 2
    const size = 0.0026 + rnd() * 0.0025
    for (let j = 0; j < 13; j++) {
      const phase = tilt + sin(j * 2.4) * 1.5
      const gap = j === 0 ? 0 : (0.003 + j * 0.0019) * (0.5 + rnd())
      const x = cx + gap * cos(phase),
        z = cz + gap * sin(phase)
      if (Math.abs(x) < 0.038 || z < 1.726) continue
      const yaw = tilt + 0.9 * (rnd() - 0.5)
      const w = size * (j === 0 ? 1 : j < 4 ? 0.29 + 0.37 * rnd() : 0.054 + 0.24 * rnd())
      const d = w * (0.33 + 0.55 * rnd())
      const h = Math.min(0.00365, w * (0.38 + 0.65 * rnd()))
      const n = w > 0.002 ? 28 : w > 0.00078 ? 16 : 9
      const geo = new T.SphereGeometry(1, n, Math.ceil(n * 0.62))
      const {position: p, uv} = geo.attributes
      const patch = source.patches[Math.floor(rnd() * source.patches.length)]
      const rgb: number[] = [],
        key = 6 * rnd(),
        torn = 0.24 + rnd() * 0.5
      for (let i = 0; i < p.count; i++) {
        const a = p.getX(i),
          b = p.getY(i),
          c = p.getZ(i)
        const lumps = sin(7 * a + 2 * b + key) * cos(4 * c - 3 * b) + 0.58 * sin(13 * c + 6 * a) * cos(13 * b + key)
        const lift = 0.49 + 0.44 * b + 0.11 * lumps - 0.23 * a * a + 0.12 * c
        const y = h * T.MathUtils.clamp(lift, -0.018, 1)
        const r = 1 + 0.14 * lumps
        p.setXYZ(i, w * (a * r + 0.15 * c), y, d * c * r)
        const u = 0.047 + 0.42 * uv.getX(i),
          v = 0.046 + 0.42 * uv.getY(i)
        uv.setXY(i, patch.x + u * patch.dx + v * patch.ex, patch.y + u * patch.dy + v * patch.ey)
        const flake = T.MathUtils.smoothstep(0.34 * a + 0.49 * b + 0.27 * lumps + torn, 0.27, 1.12)
        rgb.push(flake, 0.36 + 0.64 * T.MathUtils.smoothstep(lift, 0, 0.38), 1)
      }
      geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
      geo.computeVertexNormals()
      geo.computeBoundingBox()
      geo.rotateY(yaw)
      geo.translate(x, -geo.boundingBox!.min.y - 0.00002, z)
      pieces.push(geo)
      marks.push([x, 0.00018, z, w * 1.87, d * 2.16, yaw, 0.86])
    }
  }
  add(scene, 'Torn croissant crumbs', mergeGeometries(pieces), source.material).matrixAutoUpdate = false
}

function bobbin(scene: T.Object3D, textures: Scans, marks: Mark[]) {
  const spool = new T.Group()
  spool.position.set(0.036, 0.00596, 1.214)
  spool.rotation.y = 0.23
  scene.add(spool)
  const [map, normalMap, roughnessMap] = textures.oak_wood_planks
  const wood = lit(
    new T.MeshStandardMaterial({
      map,
      normalMap,
      roughnessMap,
      normalScale: new T.Vector2(0.38, 0.38),
      color: 0xdbb795,
      vertexColors: true,
      roughness: 0.77,
    }),
    {still: true},
  )
  const profile: Turned[] = [
    [1.08, -5.89],
    [1.19, -6],
    [4.85, -6],
    [5.29, -5.85],
    [5.66, -5.85],
    [5.94, -5.62],
    [6, -5.45],
    [6, -4.81],
    [5.77, -4.5],
    [5.56, -4.44],
    [2.58, -4.44],
    [2.37, -4.11],
    [2.37, 0],
  ]
  const section = [
    ...profile,
    ...profile
      .slice(0, -1)
      .reverse()
      .map(([x, y]): Turned => [x, -y]),
    profile[0],
  ]
  const turn = (pairs: Turned[]) =>
    new T.LatheGeometry(
      pairs.map(([r, y]) => new T.Vector2(r * 0.001, y * 0.001)),
      72,
    )
  const rim = turn(section)
  const {position: p, uv, normal: n} = rim.attributes
  const colors: number[] = []
  for (let i = 0; i < p.count; i++) {
    const radius = Math.hypot(p.getX(i), p.getZ(i))
    if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, 0.313 + p.getX(i) * 8, 0.63 + p.getZ(i) * 8)
    else uv.setXY(i, 0.313 + uv.getX(i) * 0.29, 0.63 + p.getY(i) * 8)
    const bore = T.MathUtils.smoothstep(radius, 0.001, 0.0028)
    const bevel = 0.94 + 0.055 * cos(radius * 18800)
    const light = (0.1 + 0.9 * bore) * bevel
    colors.push(light, light, light)
  }
  rim.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  add(spool, 'Turned oak bobbin', rim, wood).rotation.z = -PI / 2
  const satin = lit(
    new T.MeshPhysicalMaterial({
      roughness: 0.66,
      color: 0xe1d1b1,
      sheen: 1,
      sheenColor: 0xfff2ce,
      sheenRoughness: 0.49,
    }),
    {still: true},
  )
  const coil = turn([
    [2.3, -4.4],
    [4.12, -4.35],
    [4.44, -4.17],
    [4.31, -3.2],
    [4.02, -0.8],
    [4.12, 2.35],
    [4.32, 3.87],
    [4.16, 4.33],
    [2.3, 4.4],
  ])
  add(spool, 'Silk core', coil, satin).rotation.z = -PI / 2
  const line: T.Vector3[] = []
  for (let j = 0; j <= 52 * 20; j++) {
    const t = j / (52 * 20),
      theta = t * 52 * PI * 2
    const r = 0.00413 + 0.00032 * (2 * t - 1) ** 2 + 0.000024 * sin(theta * 1.38)
    line.push(new V(0.00826 * (t - 0.5), r * sin(theta), r * cos(theta)))
  }
  line.push(
    new V(0.0038, 0.003, 0.00375),
    new V(0.001, 0.0048, 0.0023),
    new V(-0.003, 0.0037, -0.0028),
    new V(-0.002, 0.0002, -0.0058),
    new V(-0.006, -0.0048, -0.008),
    new V(-0.011, -0.00587, -0.009),
    new V(-0.016, -0.0059, -0.012),
    new V(-0.014, -0.00589, -0.017),
  )
  const turnings = new T.TubeGeometry(new T.CatmullRomCurve3(line), 1500, 0.000085, 6, false)
  add(spool, 'Wound silk and loose end', turnings, satin)
  spool.updateMatrixWorld(true)
  spool.traverse(o => {
    o.matrixAutoUpdate = false
  })
  for (const x of [-0.0052, 0.0052])
    marks.push([0.036 + x * cos(0.23), 0.00007, 1.214 - x * sin(0.23), 0.0027, 0.0046, 0.23, 0.91])
  marks.push([0.036, 0.00006, 1.214, 0.011, 0.008, 0.23, 0.51])
}

function riverbank(garden: T.Object3D, marks: Mark[]) {
  const changed = new Set<T.Material>(),
    matrix = new T.Matrix4(),
    box = new T.Box3(),
    size = new V(),
    at = new V()
  garden.traverse((o: Bare | Piece | Patch) => {
    if (!o.isInstancedMesh || !/rock/i.test(o.name + ' ' + o.material.name)) return
    const m = o.material
    if (!changed.has(m)) {
      changed.add(m)
      const compile = m.onBeforeCompile,
        key = m.customProgramCacheKey()
      m.onBeforeCompile = (shader, r) => {
        compile.call(m, shader, r)
        shader.uniforms.routeOrigin = {value: ORIGIN}
        shader.fragmentShader =
          'uniform vec3 routeOrigin;\n' +
          shader.fragmentShader
            .replace(
              '#include <map_fragment>',
              `
            #include <map_fragment>
            vec3 rockPoint=cameraPosition-vViewPosition*mat3(viewMatrix)-routeOrigin;
            if(cameraPosition.y<routeOrigin.y && rockPoint.y<-.0006)discard;
            float soak=smoothstep(.49,.54,rockPoint.z)*(1.-smoothstep(1.65,1.68,rockPoint.z));
            float line=rockPoint.y+.0027*(diffuseColor.r-.28)+.00066*sin(411.*rockPoint.x+rockPoint.z*210.);
            float damp=soak*(1.-smoothstep(.0001,.0085,line));
            float wet=soak*(1.-smoothstep(-.0005,.0016,line));
            diffuseColor.rgb*=mix(vec3(1.),vec3(.56,.61,.65),damp);
            diffuseColor.rgb*=mix(vec3(1.),vec3(.49,.62,.67),wet);
          `,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `
            #include <roughnessmap_fragment>
            roughnessFactor=mix(mix(roughnessFactor,.36,damp),.15,wet);
          `,
            )
      }
      m.customProgramCacheKey = () => key + '-wet-riverbank'
      m.needsUpdate = true
    }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, matrix)
      box.copy(o.geometry.boundingBox!).applyMatrix4(matrix)
      box.getCenter(at)
      box.getSize(size)
      if (at.z < 0.52 || at.z > 1.68 || at.x < 0.11 || box.max.y < -0.00055) continue
      marks.push([at.x, -0.00049, at.z, size.x * 0.85, size.z * 0.83, 0, 0.83])
    }
  })
}

function gutters(scene: T.Object3D, textures: Scans) {
  const road = scene.getObjectByName('Street')!.children.find((o): o is Road => (o.userData as {road: boolean}).road)!
  const {width, height} = road.geometry.parameters
  const pavement = new T.PlaneGeometry(width, height, 5, 2)
  const {position, uv} = pavement.attributes
  const xs = [-width / 2, -1.654, -1.546, 1.546, 1.654, width / 2]
  const ys = [height / 2, road.position.z + 2.119, -height / 2]
  for (let i = 0; i < position.count; i++) {
    const x = xs[i % 6],
      y = ys[Math.floor(i / 6)]
    position.setXY(i, x, y)
    uv.setXY(i, 0.5 + x / width, 0.5 + y / height)
  }
  const ids = pavement.index!.array
  pavement.setIndex([...ids.slice(0, 36), ...ids.slice(42, 48), ...ids.slice(54)])
  road.geometry.dispose()
  road.geometry = pavement

  const [map, normalMap, roughnessMap] = textures.rusty_metal_02
  const steel = lit(
    new T.MeshStandardMaterial({
      map,
      normalMap,
      roughnessMap,
      color: 0xa19b92,
      metalness: 0.79,
      roughness: 0.58,
      vertexColors: true,
      normalScale: new T.Vector2(0.23, 0.23),
    }),
    {still: true},
  )
  const compile = steel.onBeforeCompile
  steel.onBeforeCompile = (s, r) => {
    compile.call(steel, s, r)
    s.fragmentShader = s.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec3 oxide=texture2D(map,vMapUv).rgb;
      diffuseColor.rgb*=mix(vec3(.44,.19,.073),vec3(.56+.83*sqrt(oxide.r)),smoothstep(.016,.095,oxide.r));
    `,
    )
  }
  steel.customProgramCacheKey = () => 'slotted-drain'
  const parts: T.BufferGeometry[] = []
  function grate(geometry: T.BufferGeometry, x: number, y: number, z: number) {
    if (geometry.index) geometry = geometry.toNonIndexed()
    geometry.translate(x, y, z)
    const {position: p, normal: n, uv} = geometry.attributes,
      shade: number[] = []
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i),
        b = p.getY(i),
        c = p.getZ(i)
      uv.setXY(i, (a + b * n.getX(i)) / 0.39, (c + b * n.getZ(i)) / 0.39)
      const light = 0.12 + 0.88 * T.MathUtils.smoothstep(b, -0.014, 0)
      shade.push(light, light, light)
    }
    geometry.setAttribute('color', new T.Float32BufferAttribute(shade, 3))
    parts.push(geometry)
  }
  for (const sign of [-1, 1]) {
    grate(new RoundedBoxGeometry(0.006, 0.018, 2.25, 1, 0.00073), sign * 0.052, -0.009, -0.995)
  }
  for (let i = 0; i < 10; i++) {
    const z = 0.13 - 0.225 * i
    for (let j = 0; j < 6; j++) {
      const bar = new RoundedBoxGeometry(0.098, 0.013, j ? 0.0085 : 0.012, 1, 0.00085)
      grate(bar, 0, -0.0069, z - 0.006 - 0.0375 * j)
    }
    for (const sign of [-1, 1]) {
      const nut = new T.CylinderGeometry(0.0027, 0.0033, 0.00086, 6)
      grate(nut, 0.041 * sign, -0.00003, z - 0.006)
    }
  }
  grate(new RoundedBoxGeometry(0.098, 0.013, 0.008, 1, 0.00084), 0, -0.0069, -2.116)
  const grille = mergeGeometries(parts),
    well = new T.BoxGeometry(0.109, 0.071, 2.25)
  well.setIndex(Array.from(well.index!.array).filter((_, i) => i < 12 || i >= 18))
  const inside = new T.MeshBasicMaterial({side: T.BackSide, color: 0x101619})
  for (const side of [-1, 1]) {
    const at = 1.6 * side
    const slot = add(road.parent!, 'Galvanized slot grille', grille, steel)
    slot.position.x = at
    slot.updateMatrix()
    slot.matrixAutoUpdate = false
    const pit = add(road.parent!, 'Storm drain shaft', well, inside)
    pit.position.set(at, -0.0365, -0.995)
    pit.updateMatrix()
    pit.matrixAutoUpdate = false
    pit.castShadow = false
  }
}

export async function dressPassage(
  scene: T.Object3D,
  kitchen: T.Object3D,
  garden: T.Object3D,
  textures: Scans,
  rest: Rest = () => {},
) {
  const marks: Mark[] = []
  await scatter(scene, kitchen, marks, rest)
  await rest()
  bobbin(scene, textures, marks)
  await rest()
  riverbank(garden, marks)
  gutters(scene, textures)
  await rest()
  return contactShadows(scene, marks)
}
