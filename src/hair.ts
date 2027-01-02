import * as T from 'three'
import {field, probeGLSL, turn} from './light.ts'
import {LAMPS} from './fit.ts'
export {turn}

export interface FurPart {
  is: 'head' | 'tail' | 'jaw' | 'palp' | 'leg'
  row?: number
  bone?: number
  long?: number
  t?: number
}
export type FurData = {
  widest: number
  lots: Float32Array
  bound?: T.Sphere
  part?: FurPart
  shared?: boolean
}
export interface FurGeometry extends T.InstancedBufferGeometry {
  attributes: Record<string, T.BufferAttribute>
  userData: FurData
}
export interface Strand {
  root: T.Vector3
  normal: T.Vector3
  lean: T.Vector3
  tint: T.Color
  under: T.Vector3
  length: number
  width: number
}
export type Sampler = (i: number, out: Strand) => false | void
export type Random = () => number

const SEG = 3
function strand() {
  const g = new T.InstancedBufferGeometry(),
    p: number[] = [],
    index: number[] = []
  for (let i = 0; i < SEG; i++) p.push(-1, i / SEG, 0, 1, i / SEG, 0)
  p.push(0, 1, 0)
  for (let i = 0; i < SEG - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  index.push(SEG * 2 - 2, SEG * 2 - 1, SEG * 2)
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setIndex(index)
  return g
}
const vertex = (shadow: boolean, fused = 0, on = fused ? 'part' : 'modelMatrix') => `
attribute vec3 root, normalDir, lean, tint, under;
attribute ${fused ? 'vec4' : 'vec3'} shape; // length, width, random${fused ? ', number of the part' : ''}
uniform vec2 screen;${
  fused
    ? `
uniform highp sampler2D boneTexture;
vec4 dot4(int i) { int w = textureSize(boneTexture, 0).x; return texelFetch(boneTexture, ivec2(i % w, i / w), 0); }`
    : ''
}
uniform vec3 wind;
uniform float puff;${
  fused
    ? ''
    : `
uniform vec4 gear;`
}
varying vec3 vTint, vTangent, vNormalW, vWorld, vLamp;
varying float vT, vRand, vCover;
${shadow ? '#include <common>' : '#include <common>\n#include <shadowmap_pars_vertex>'}
void main() {
  ${fused ? 'int n = int(shape.w + .5) * 4; mat4 part = mat4(dot4(n), dot4(n + 1), dot4(n + 2), dot4(n + 3));' : ''}
  ${fused ? `vec4 gear = dot4(${fused * 4 + 4});` : ''}
  float t = position.y, out1 = under.x < 0. ? gear.y : gear.x, when = abs(under.x);
  float free = when > 0. ? mix(1., under.y, smoothstep(when - .08, when, out1)) : 1., up = mix(.12, 1., free * free);
  vec3 dir = normalize(normalDir * (.75 + puff) * up + lean);
  // Gravity-free curl: hairs lift off the skin, then lie down along the lean.
  vec3 tip = normalize(normalDir * (.16 + puff) * up + lean * 1.35 + wind * (.4 + shape.z) * free);
  float len = shape.x * free;
  vec3 c = root + len * (dir * t + (tip - dir) * t * t * .5);
  vec3 tangent = normalize(dir + (tip - dir) * t);
  vec4 world = ${on} * vec4(c, 1.);
  vec3 tw = normalize(mat3(${on}) * tangent);
  vec3 eye = ${shadow ? 'vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])' : 'normalize(cameraPosition - world.xyz)'};
  vec3 side = normalize(cross(tw, eye) + 1e-6);
  float scale = length(${on}[0].xyz);
  float w = shape.y * scale * pow(max(1. - t, 0.), .75)${fused ? ` * dot4(${fused * 4 + 3}).w` : ''};
  vCover = 1.;
  ${
    shadow
      ? `w *= 1.5;
  // Never thinner than a dot of the shadow map either: fewer hairs cast, each one whole.
  // The choice is made for the hair, never for one corner of it, or it would stretch across the table.
  float dot1 = 2.4 / (projectionMatrix[0][0] * screen.x), kept = shape.y * scale * 1.1 / dot1; w = max(w, dot1);`
      : `
  // Never thinner than a pixel. A hair finer than that covers fewer samples instead, so it
  // thins out with distance and does not turn into a needle.
  float fine = w, dist = -(viewMatrix * world).z;
  w = max(w, dist * 2. / (projectionMatrix[1][1] * screen.y));
  vCover = fine / w;`
  }
  world.xyz += side * position.x * w * .5;
  vWorld = world.xyz; vTangent = tw; vT = t; vRand = shape.z;
  vNormalW = normalize(mat3(${on}) * normalDir);
  vTint = tint;
  vLamp = vec3(${LAMPS.shell}) * gear.z * under.z;
  gl_Position = projectionMatrix * viewMatrix * world;
  ${shadow ? 'if (fract(shape.z * 57.31) > kept) gl_Position = vec4(2., 2., 2., 1.);' : fused ? 'if (scale == 0.) gl_Position = vec4(2., 2., 2., 1.); // this part is drawn by somebody else' : ''}
  if (free < .03) gl_Position = vec4(2., 2., 2., 1.); // under the metal
  ${
    shadow
      ? ''
      : `
  vec3 transformedNormal = normalize(mat3(viewMatrix) * vNormalW);
  vec4 worldPosition = world;
  #include <shadowmap_vertex>`
  }
}`
const fragment = `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
${probeGLSL}
uniform float gloss, turn;
varying vec3 vTint, vTangent, vNormalW, vWorld, vLamp;
varying float vT, vRand, vCover;
void main() {
  vec3 T = normalize(vTangent), N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 albedo = vTint * (.72 + .56 * vRand);
  float deep = mix(.16, 1., smoothstep(0., .72, vT));
  vec3 ambient = bounce(vWorld, normalize(N + T * .35));
  vec3 col = albedo * ambient * deep;
  // Sky reflected along the strand.
  col += ambient * .028 * gloss * pow(max(1. - abs(dot(T, V)), 0.), 2.) * deep;
  // The window grazes the coat from behind. In the shade this edge is what parts a dark animal from dark wood.
  col += dot(ambient, vec3(.2126, .7152, .0722)) * vec3(.94, 1., 1.08) * pow(1. - clamp(dot(N, V), 0., 1.), 3.) * (N.y * .4 + .6) * smoothstep(.1, .8, vT);
  #if NUM_DIR_LIGHTS > 0
    vec3 L = normalize((vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz);
    float shadow = 1.;
    #if NUM_DIR_LIGHT_SHADOWS > 0
      DirectionalLightShadow s = directionalLightShadows[0];
      shadow = coatShadow(directionalShadowMap[0], s.shadowMapSize.x, s.shadowBias, turn, .0002, vDirectionalShadowCoord[0]); shadow = mix(1., shadow, s.shadowIntensity);
    #endif
    #if NUM_DIR_LIGHT_SHADOWS > 1
      s = directionalLightShadows[1];
      shadow = min(shadow, coatShadow(directionalShadowMap[1], s.shadowMapSize.x, s.shadowBias, turn, .0009, vDirectionalShadowCoord[1]));
    #endif
    vec3 sun = directionalLights[0].color * shadow;
    float TL = dot(T, L), TV = dot(T, V);
    float sinL = sqrt(max(0., 1. - TL * TL)), sinV = sqrt(max(0., 1. - TV * TV));
    float wrap = clamp(dot(N, L) * .6 + .4, 0., 1.);
    col += albedo * sun * RECIPROCAL_PI * mix(wrap, sinL * wrap, .5) * deep * 1.25;
    float aim = max(0., sinL * sinV - TL * TV);
    float shift = max(0., sinL * sinV - (TL + .12) * TV);
    float facing = smoothstep(-.25, .35, dot(N, L));
    col += sun * gloss * (.02 * pow(aim, 90.) + albedo * .2 * pow(shift, mix(18., 34., vRand))) * facing * deep;
    // Sun through the tips when it sits behind the animal.
    float behind = pow(max(0., dot(-V, L)), 3.);
    col += (albedo * .9 + .008) * sun * behind * smoothstep(.25, 1., vT) * .55;
  #endif
  col += (albedo + .02) * vLamp;
  gl_FragColor = vec4(col, clamp(vCover * 1.5 + .12 + (fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * turn, vec2(.06711056, .00583715)))) - .5) * .25, 0., 1.));
}`
const depth = `
#include <common>
#include <packing>
void main() { gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }`

export const screen = {value: new T.Vector2(1920, 1080)}
export const castSize = {value: new T.Vector2(2048, 2048)}
export const wind = {value: new T.Vector3()}
export const puff = {value: 0}
export const gear = {value: new T.Vector4()}
let look: T.ShaderMaterial | undefined,
  cast: T.ShaderMaterial | undefined,
  crowd: T.ShaderMaterial | undefined,
  crowdCast: T.ShaderMaterial | undefined,
  plain: T.ShaderMaterial | undefined
const strands = (vertexShader: string, worn = gear) =>
  new T.ShaderMaterial({
    lights: true,
    side: T.DoubleSide,
    alphaToCoverage: true,
    vertexShader,
    fragmentShader: fragment,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.lights),
      ...field,
      screen,
      wind,
      puff,
      turn,
      gear: worn,
      gloss: {value: 1},
    },
  })
export const fusedLook = (parts: number) => (crowd ??= strands(vertex(false, parts)))
export const fusedCast = (parts: number) =>
  (crowdCast ??= new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: vertex(true, parts),
    fragmentShader: depth,
    uniforms: {screen: castSize, wind, puff},
  }))
export const plainLook = () => (plain ??= strands(vertex(false), {value: new T.Vector4()}))
function materials() {
  look ??= strands(vertex(false))
  cast ??= new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexShader: vertex(true),
    fragmentShader: depth,
    uniforms: {screen: castSize, wind, puff, gear},
  })
  return {look, cast}
}

const lot = (x: number) => {
  x = Math.fround(x) * 57.31
  return x - Math.floor(x)
}
export const casting = (lots: ArrayLike<number>, kept: number) => {
  let a = 0,
    b = lots.length
  while (a < b) {
    const m = (a + b) >> 1
    if (lots[m] <= kept + 0.001) a = m + 1
    else b = m
  }
  return a
}
const across = new T.Vector3()
export const shaded = (
  {userData: {lots, widest}}: {userData: Pick<FurData, 'lots' | 'widest'>},
  at: T.Matrix4,
  sun: Pick<T.Camera, 'projectionMatrix'>,
) =>
  casting(
    lots,
    (widest * across.setFromMatrixColumn(at, 0).length() * 1.1 * sun.projectionMatrix.elements[0] * castSize.value.x) /
      2.4,
  )
let shelf: T.BufferGeometry[] | null = null,
  next = 0
export function alike<R>(list: T.BufferGeometry[], make: () => R): R {
  shelf = list
  next = 0
  try {
    return make()
  } finally {
    shelf = null
  }
}
function again(g: T.BufferGeometry) {
  const {lots} = g.userData as Partial<FurData>,
    c = lots ? new T.InstancedBufferGeometry() : new T.BufferGeometry()
  c.setIndex(g.index)
  for (const k in g.attributes)
    c.setAttribute(
      k,
      k === 'tint' ? new T.InstancedBufferAttribute(g.attributes.tint.array.slice(), 3) : g.attributes[k],
    )
  if (lots) (c as T.InstancedBufferGeometry).instanceCount = lots.length
  c.userData = g.userData
  return c
}
export function once<G extends T.BufferGeometry>(make: () => G): G {
  if (!shelf) return make()
  if (!shelf[next]) (shelf[next] = make()).userData.shared = true
  return again(shelf[next++]) as G
}
export const grow = (count: number, sample: Sampler, random: Random) => once(() => grown(count, sample, random))
function grown(count: number, sample: Sampler, random: Random) {
  const g = strand() as FurGeometry,
    data: Record<string, number[]> = {root: [], normalDir: [], lean: [], tint: [], shape: [], under: []}
  let widest = 0,
    longest = 0
  const box = new T.Box3()
  const out: Strand = {
    root: new T.Vector3(),
    normal: new T.Vector3(),
    lean: new T.Vector3(),
    tint: new T.Color(),
    under: new T.Vector3(),
    length: 1,
    width: 0.05,
  }
  let made = 0
  for (let i = 0; i < count; i++) {
    out.under.set(0, 1, 0)
    if (sample(i, out) === false) continue
    made++
    data.root.push(...out.root)
    data.normalDir.push(...out.normal)
    data.lean.push(...out.lean)
    data.under.push(...out.under)
    data.tint.push(out.tint.r, out.tint.g, out.tint.b)
    data.shape.push(out.length, out.width, random())
    widest = Math.max(widest, out.width)
    longest = Math.max(longest, out.length)
    box.expandByPoint(out.root)
  }
  const M = 2 ** 20,
    order = new Float64Array(made),
    lots = new Float32Array(made)
  for (let i = 0; i < made; i++) order[i] = Math.floor(lot(data.shape[i * 3 + 2]) * M) * M + i
  order.sort()
  for (let i = 0; i < made; i++) {
    lots[i] = Math.floor(order[i] / M) / M
    order[i] %= M
  }
  for (const k in data) {
    const all = new Float32Array(made * 3),
      from = data[k]
    for (let i = 0; i < made; i++) for (let c = 0; c < 3; c++) all[i * 3 + c] = from[order[i] * 3 + c]
    g.setAttribute(k, new T.InstancedBufferAttribute(all, 3))
  }
  g.instanceCount = made
  const bound = box.getBoundingSphere(new T.Sphere())
  bound.radius = Math.max(0, bound.radius) * 1.5 + longest * 1.5 + 2
  g.userData = {widest, lots, bound}
  return g
}
export function furMesh(geometry: FurGeometry) {
  const {look, cast} = materials(),
    mesh = new T.Mesh(geometry, look)
  mesh.customDepthMaterial = cast
  mesh.castShadow = mesh.receiveShadow = true
  const {lots, bound} = geometry.userData
  if (bound) geometry.boundingSphere = bound
  mesh.frustumCulled = !!bound
  mesh.onBeforeShadow = (renderer, object, camera, sun) => {
    geometry.instanceCount = shaded(geometry, mesh.matrixWorld, sun)
  }
  mesh.onAfterShadow = () => {
    geometry.instanceCount = lots.length
  }
  return mesh
}
