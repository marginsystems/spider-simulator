import * as T from 'three'
import type {Part} from './skin.ts'

const width = 33,
  height = 9,
  depth = 33
const bytesPerGrid = width * height * depth * 4

export type Probes = Awaited<ReturnType<typeof loadProbes>>
type Sightline = T.IUniform<T.Vector4>

export async function loadProbes(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Crossing probes unavailable')
  const data = await response.arrayBuffer()
  if (data.byteLength !== bytesPerGrid * 2) throw new Error('Unexpected crossing probe size')
  function grid(offset: number) {
    const texture = new T.Data3DTexture(new Uint8Array(data, offset, bytesPerGrid), width, height, depth)
    texture.minFilter = texture.magFilter = T.LinearFilter
    texture.needsUpdate = true
    return {value: texture}
  }
  return {streetDirection: grid(0), streetColor: grid(bytesPerGrid)}
}

function clearView(shader: T.WebGLProgramParametersWithUniforms, sightline: Sightline) {
  shader.uniforms.sightline = sightline
  shader.fragmentShader =
    'uniform vec4 sightline;\n' +
    shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `
    #include <clipping_planes_fragment>
    if (sightline.w > 0.0 && cameraPosition.y > streetFrame[3].y) {
      vec3 line = mat3(viewMatrix) * (sightline.xyz + streetFrame[3].xyz - cameraPosition);
      float along = dot(-vViewPosition, line) / max(dot(line,line), .00001);
      if (along < .965) {
        float radius = sightline.w * max(.22,along) * smoothstep(.035,.23,1.0-along);
        float r = length(-vViewPosition - along * line);
        float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        if (r < radius * (.72 + noise * .45)) discard;
      }
    }`,
    )
}

export function lightActors(scene: T.Object3D, probes: Probes, sightline?: Sightline) {
  const configured = new Set<T.Material>()
  const streetFrame = {value: scene.matrixWorld}
  scene.traverse((object: Part) => {
    if (!object.isMesh || object.userData.road) return
    const material = object.material
    if (!material?.isMeshStandardMaterial || configured.has(material)) return
    configured.add(material)
    const previous = material.onBeforeCompile
    const key = material.customProgramCacheKey()
    const open = object.userData.pedestrian && sightline
    material.customProgramCacheKey = () => key + '|crossing-light' + (open ? '|clear-view' : '')
    material.onBeforeCompile = function (shader, renderer) {
      previous.call(this, shader, renderer)
      if (open) clearView(shader, sightline)
      Object.assign(shader.uniforms, probes)
      shader.uniforms.streetFrame = streetFrame
      shader.fragmentShader =
        `
        uniform mat4 streetFrame;
        uniform highp sampler3D streetDirection;
        uniform highp sampler3D streetColor;
      ` +
        shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `
        #include <lights_fragment_end>
        vec3 streetPoint = cameraPosition - vViewPosition * mat3(viewMatrix) - streetFrame[3].xyz;
        vec3 cell = (streetPoint - vec3(-2.0, 0.015, -7.5)) * vec3(8.0, 4.0, 4.0);
        vec3 uvw = (cell + 0.5) / vec3(33.0, 9.0, 33.0);
        vec4 field = texture(streetDirection, uvw);
        vec4 energy = texture(streetColor, uvw);
        vec3 incoming = field.xyz * 2.0 - 1.0;
        vec3 worldNormal = normal * mat3(viewMatrix);
        float cosine = max(dot(worldNormal, incoming), 0.0);
        float brightness = field.w * 2.0;
        vec3 tint = energy.rgb / max(dot(energy.rgb, vec3(0.2126,0.7152,0.0722)), 0.015);
        float visibility = smoothstep(0.09,1.1,brightness);
        reflectedLight.directDiffuse *= mix(0.32, 1.0, visibility);
        reflectedLight.directSpecular *= mix(0.48, 1.0, visibility);
        reflectedLight.indirectDiffuse = 0.72 * reflectedLight.indirectDiffuse +
          material.diffuseColor * (energy.a + 0.23 * cosine * brightness * tint);
      `,
        )
    }
  })
}
