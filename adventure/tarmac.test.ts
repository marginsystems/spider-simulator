import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {street} from './street/road.ts'
import {tarmac} from './street/tarmac.ts'
import {blockers} from '../src/light.ts'

test('the close detail of the road fits into its shader', () => {
  const images = [0, 1, 2, 3].map(() => new T.Texture()),
    {plane} = street(new T.Group(), images, new T.WebGLRenderTarget(4, 4)),
    shader = {
      uniforms: {} as Record<string, T.IUniform>,
      vertexShader: T.ShaderLib.standard.vertexShader,
      fragmentShader: T.ShaderLib.standard.fragmentShader,
    }
  tarmac(plane.material).onBeforeCompile(shader as T.WebGLProgramParametersWithUniforms, {} as T.WebGLRenderer)
  assert.equal(shader.uniforms.blockers, blockers)
  const code = shader.fragmentShader
  assert.ok(code.indexOf('float wet=') < code.indexOf('dry=1.-wet'))
  assert.ok(code.indexOf('#include <normal_fragment_maps>') < code.indexOf('dFdx(tarmacRelief)'))
  assert.ok(code.indexOf('dFdx(tarmacRelief)') < code.indexOf('vec3 surface='))
  assert.ok(code.indexOf('#include <lights_fragment_end>') < code.indexOf('toBody'))
})
