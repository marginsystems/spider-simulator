// One light model for everything that moves.
// The kitchen is baked in Cycles without direct sun. The sun stays live so that
// every hair, leg and swatter casts a real shadow.
import * as T from 'three'

// Two sun shadow maps. Light 0 covers the whole kitchen and is drawn once.
// Light 1 follows the spider at a tenth of a millimetre per texel. It adds no
// light of its own. Its shadow multiplies the sun in every material.
const sunLine = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^;]*;/
const chunk = T.ShaderChunk.lights_fragment_begin
if (!sunLine.test(chunk)) throw new Error('Three.js light chunk changed')
T.ShaderChunk.lights_fragment_begin = chunk.replace(sunLine, line => line + `
    #if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
      directLight.color *= getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
    #endif`)

function flat(rgba) {
  const t = new T.Data3DTexture(new Uint8Array(rgba), 1, 1, 1)
  t.needsUpdate = true
  return t
}
export const field = {
  probeA: {value: flat([128, 255, 128, 40])},
  probeB: {value: flat([60, 62, 66, 50])},
  probeOrigin: {value: new T.Vector3()},
  probeStep: {value: new T.Vector3(1, 1, 1)},
  probeCount: {value: new T.Vector3(1, 1, 1)},
  probeRange: {value: 1},
  sunView: {value: new T.Vector3(0, 1, 0)}
}
export function setProbes(buffer, grid) {
  const [x, y, z] = grid.counts, size = x * y * z * 4
  if (buffer.byteLength !== size * 2) throw new Error('Unexpected probe size')
  const volume = offset => {
    const t = new T.Data3DTexture(new Uint8Array(buffer, offset, size), x, y, z)
    t.minFilter = t.magFilter = T.LinearFilter
    t.needsUpdate = true
    return t
  }
  field.probeA.value = volume(0)
  field.probeB.value = volume(size)
  field.probeOrigin.value.fromArray(grid.origin)
  field.probeStep.value.fromArray(grid.spacing)
  field.probeCount.value.fromArray(grid.counts)
  field.probeRange.value = grid.range
}
export const probeGLSL = `
uniform highp sampler3D probeA, probeB;
uniform vec3 probeOrigin, probeStep, probeCount;
uniform float probeRange;
vec3 bounce(vec3 at, vec3 n) {
  vec3 uvw = (clamp((at - probeOrigin) / probeStep, vec3(0.), probeCount - 1.) + .5) / probeCount;
  vec4 a = texture(probeA, uvw), b = texture(probeB, uvw);
  vec3 toward = a.rgb * 2. - 1.;
  float strength = a.a * 2.;
  vec3 energy = b.rgb * 2.;
  vec3 tint = energy / max(dot(energy, vec3(.2126, .7152, .0722)), .015);
  float facing = dot(n, toward) * .5 + .5;
  return probeRange * (b.a * mix(vec3(1.), tint, .55) + facing * facing * strength * tint);
}`

// Feed the probes to a standard material on a moving object.
export function lit(material, {bounceScale = 1} = {}) {
  const previous = material.onBeforeCompile
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer)
    Object.assign(shader.uniforms, field)
    shader.fragmentShader = probeGLSL + '\n' + shader.fragmentShader.replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      {
        vec3 at = cameraPosition - vViewPosition * mat3(viewMatrix);
        vec3 wn = geometryNormal * mat3(viewMatrix);
        reflectedLight.indirectDiffuse = material.diffuseColor * bounce(at, wn) * ${bounceScale.toFixed(3)};
      }`)
  }
  material.customProgramCacheKey = () => 'lit' + bounceScale
  return material
}

// In a tight corner the lens backs into the cake, so whatever stands between it and
// the spider is cut away. xyz: the spider in view space, w: radius of the opening.
export const cutaway = {value: new T.Vector4(0, 0, -1, 0)}

// Static surfaces: the atlas already holds sky and bounce light, so the
// environment only supplies reflections, dimmed where the bake is dark.
export function baked(material, atlas, range) {
  material.lightMap = atlas
  material.lightMapIntensity = range * Math.PI
  material.onBeforeCompile = shader => {
    shader.uniforms.cutaway = cutaway
    shader.fragmentShader = 'uniform vec4 cutaway;\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (cutaway.w > 0.) { vec3 p = -vViewPosition; float t = dot(p, cutaway.xyz) / dot(cutaway.xyz, cutaway.xyz);
        if (t < .8 && length(p - cutaway.xyz * t) < cutaway.w * (.75 + .25 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))))) discard; }`).replace('#include <lights_fragment_maps>', T.ShaderChunk.lights_fragment_maps
      .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '')
      + `
      {
        float open = dot(lightMapTexel.rgb, vec3(.2126, .7152, .0722)) * ${range.toFixed(4)};
        radiance *= clamp(open * 2.6, .06, 1.15);
      }`)
  }
  material.customProgramCacheKey = () => 'baked'
  return material
}
