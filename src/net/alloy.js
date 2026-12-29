// The metal of the bionic parts: dark, smooth and a little used. Paint goes first where a part is touched most, so every
// edge is worn down to thin bright steel. What it reflects is the kitchen, as dim as it is where the spider stands.
//
// `finish` says how a corner looks: `ridge` runs from 1 at one edge of a flat side to -1 at the next, `rim` is 1 at an end,
// `lamp` where light comes out, and `kind` is 0 for paint, 1 for bare metal and -1 for rubber.
import * as T from 'three'
import {lit, noise} from '../light.js'

const hex = c => new T.Color(c)
export const TONES = {steel: hex(0x8b8f96), brass: hex(0xc9924c), dark: hex(0x131217), rubber: hex(0x100d0c), shell: hex(0x2f373c), legs: hex(0x383642)}

// The plates trail behind a turn of the abdomen, the last one most: they spread on one side and close up on the other.
const TRAIL = {head: '\nattribute float plate; uniform vec2 flex;', body: `
      vec2 bow = flex * plate; transformed.z += bow.x * transformed.y - bow.y * transformed.x; transformed.y -= bow.x * (transformed.z + 5.6); transformed.x += bow.y * (transformed.z + 5.6);`}

export function alloy(lamp, {plates = false} = {}) {
  const energy = {value: 0}, flex = {value: new T.Vector2()}, light = {value: new T.Color(...lamp)}
  const metal = lit(new T.MeshStandardMaterial({vertexColors: true, metalness: .82, roughness: .4})), before = metal.onBeforeCompile
  metal.onBeforeCompile = function (s, renderer) {
    before.call(this, s, renderer)
    Object.assign(s.uniforms, {energy, light, flex})
    s.vertexShader = `attribute vec4 finish; varying vec4 vFinish; varying vec3 vMm;${plates ? TRAIL.head : ''}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vFinish = finish; vMm = position;${plates ? TRAIL.body : ''}`)
    s.fragmentShader = 'varying vec4 vFinish; varying vec3 vMm; uniform float energy; uniform vec3 light;\n' + noise + '\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      float px = length(fwidth(vMm)), chips = mix(.5, grain(vMm * 2.3) * .5 + grain(vMm * 7.) * .32 + grain(vMm * 19.) * .18, seen(px * 5.)), brushed = mix(.5, grain(vMm * vec3(46., 5., 46.)), seen(px * 24.));
      float ridge = abs(vFinish.x), thin = max(fwidth(ridge), .001);
      float used = max(smoothstep(.86 - thin, 1., ridge) * .82, vFinish.y), bare = vFinish.w < .5 ? used * used * mix(.3, .92, smoothstep(.38, .62, chips)) * step(-.5, vFinish.w) : 1.;
      if (vFinish.w < .5) diffuseColor.rgb = mix(diffuseColor.rgb * (.8 + .4 * chips), vec3(${TONES.steel.toArray().map(n => n.toFixed(3))}), bare);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.w < -.5 ? .82 : mix(roughness + .16 * (chips - .5), .3, bare) + .14 * (brushed - .5);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.w < -.5 ? 0. : mix(metalness, 1., bare);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += light * energy * vFinish.z;`)
      // The picture of the room was taken above the middle of the table. In the shade less of it is seen.
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      {
        vec3 spot = cameraPosition - vViewPosition * mat3(viewMatrix), way = reflect(-geometryViewDir, geometryNormal) * mat3(viewMatrix);
        radiance *= clamp(dot(bounce(spot, way), vec3(.2126, .7152, .0722)) * 2.2, .12, 1.3);
      }`)
  }
  metal.customProgramCacheKey = () => plates ? 'alloy plates' : 'alloy'
  let cast // their shadow bends with them
  if (plates) {
    cast = new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking}); cast.customProgramCacheKey = () => 'alloy plates shadow'
    cast.onBeforeCompile = s => { s.uniforms.flex = flex; s.vertexShader = TRAIL.head + '\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + TRAIL.body) }
  }
  return {metal, energy, flex, cast}
}

// Puts corners and faces together into one shape. A `row` is a line of corners, and `skin` closes the space between two.
export function forge() {
  const at = [], tint = [], finish = [], index = []
  const corner = (x, y, z, tone, ridge = 0, rim = 0, lamp = 0, kind = 0) => { at.push(x, y, z); tint.push(tone.r, tone.g, tone.b); finish.push(ridge, rim, lamp, kind); return at.length / 3 - 1 }
  function skin(a, b, turned = false) { for (let i = 1; i < a.length; i++) { const f = [a[i - 1], a[i], b[i - 1], b[i - 1], a[i], b[i]]; if (turned) f.reverse(); index.push(...f) } }
  function geometry() {
    const g = new T.BufferGeometry(), set = (name, list, n) => g.setAttribute(name, new T.Float32BufferAttribute(list, n))
    set('position', at, 3); set('color', tint, 3); set('finish', finish, 4); g.setIndex(index); g.computeVertexNormals(); return g
  }
  // Turned on a lathe around X, beside the point (y, z): a pin, a washer, a lens. `profile` is a list of [x, radius, tone, rim, lamp, kind].
  function knob(y, z, side, profile, around = 20) {
    let last = null
    for (const [x, r, tone, rim = 0, lamp = 0, kind = 1] of profile) {
      const row = Array.from({length: around + 1}, (_, i) => { const a = i / around * Math.PI * 2; return corner(x * side, y + r * Math.cos(a), z + r * Math.sin(a), tone, 0, rim, lamp, kind) })
      if (last) skin(last, row, side < 0); last = row
    }
  }
  return {at, tint, finish, index, corner, skin, knob, geometry}
}
