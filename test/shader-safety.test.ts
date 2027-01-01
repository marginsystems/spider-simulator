import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'
import type {IUniform} from 'three'
import type {Level} from '../src/world.ts'

interface Snippet {
  uniforms: Record<string, IUniform>
  fragmentShader: string
}

const SRC = new URL('../src/', import.meta.url)
const UNCLAMPED = /\bpow\(\s*1(?:\.0?)?\s*-(?!\s*clamp\()[^,;]*\bdot\(/g

const unclamped = (code: string) => [...code.matchAll(UNCLAMPED)].map(m => code.slice(0, m.index).split('\n').length)

test('the check tells an unclamped fresnel base from a clamped one', () => {
  assert.deepEqual(unclamped('pow(1.0 - max(dot(n, v), 0.0), 3.0)'), [1])
  assert.deepEqual(unclamped('\npow(1.-abs(dot(n,v)),3.)'), [2])
  assert.deepEqual(unclamped('pow(max(1.0 - max(dot(n, v), 0.0), 0.0), 3.0)'), [])
  assert.deepEqual(unclamped('pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0)'), [])
  assert.deepEqual(unclamped('pow(1.0 - r, 1.6) * dot(n, v)'), [])
})

test('no shader raises an unclamped 1.0 - dot() to a power', () => {
  const files = readdirSync(SRC, {recursive: true, encoding: 'utf8'}).filter(f => f.endsWith('.ts'))
  assert.ok(files.includes('hair.ts'))
  assert.deepEqual(
    files.flatMap(f => unclamped(readFileSync(new URL(f, SRC), 'utf8')).map(line => `${f}:${line}`)),
    [],
  )
})

test('the lamp for the shade shines on what lives, not on what is part of the room', async () => {
  const T = await import('three'),
    {lit} = await import('../src/light.ts')
  const made = (how?: {still?: boolean}) => {
    const m = lit(new T.MeshStandardMaterial(), how),
      s: Snippet = {uniforms: {}, fragmentShader: '#include <lights_fragment_end>'}
    ;(m.onBeforeCompile as (shader: Snippet) => void)(s)
    return [s.fragmentShader, m.customProgramCacheKey()]
  }
  const [alive, a] = made(),
    [still, b] = made({still: true})
  assert.ok(!alive.includes('#define STILL') && /\n#define STILL\n/.test(still))
  assert.ok(alive.includes('#ifndef STILL'))
  assert.notEqual(a, b)
  assert.match(readFileSync(new URL('world.ts', SRC), 'utf8'), /lit\(m, \{still: true\}\)/)
})

test("indoors nothing beside or behind the sun's shadow picture is in full sun", async () => {
  const T = await import('three'),
    {baked} = await import('../src/light.ts'),
    {createSun} = await import('../src/sun.ts')
  assert.ok('INDOORS' in baked(new T.MeshStandardMaterial({name: 'plaster'}), null, 1, true).defines!)
  assert.ok(
    !('INDOORS' in (baked(new T.MeshStandardMaterial({name: 'plaster'}), null, 1).defines ?? {})),
    'the street has no walls round it',
  )
  assert.match(
    T.ShaderChunk.lights_fragment_begin,
    /defined\( INDOORS \)[\s\S]{0,240}directLight\.color = vec3\( 0\. \)/,
  )
  const level = JSON.parse(readFileSync(new URL('../public/data/level.json', import.meta.url), 'utf8')) as Level,
    light = createSun()
  light.rise(new T.Vector3(...level.sun).normalize(), 1, {sun: 1024, close: 1024})
  const {near, far} = light.sun.shadow.camera,
    dir = light.sun.position.clone().sub(light.sun.target.position).normalize()
  for (const x of [-1.75, 1.75])
    for (const y of [-0.76, 1.7])
      for (const z of [-1.02, 2.3]) {
        const side = new T.Vector3(0, 1, 0).cross(dir).normalize(),
          top = dir.clone().cross(side),
          p = new T.Vector3(x, y, z).sub(light.sun.target.position)
        if (Math.abs(p.dot(side)) > 1.3 || Math.abs(p.dot(top)) > 1) continue
        const deep = 2.2 - p.dot(dir)
        assert.ok(deep > near && deep < far, `the corner ${[x, y, z]} is ${deep.toFixed(2)} m deep`)
      }
  for (const [x, y] of [
    [0.3, -0.3],
    [0.9, -0.3],
    [1.2, -0.3],
  ]) {
    const p = new T.Vector3(x, y, 2.3),
      t = (1.7 - y) / dir.y,
      deep = 2.2 - p.addScaledVector(dir, t).sub(light.sun.target.position).dot(dir)
    assert.ok(deep > near, `at ${x} the ceiling is ${deep.toFixed(2)} m deep`)
  }
})

test('what is not a number never gets into the picture of the past', async () => {
  const T = await import('three'),
    {createSteady} = await import('../src/steady.ts'),
    u = {value: null}
  let made!: string
  createSteady(
    (uniforms, shader) => ((made = shader), {uniforms, dispose() {}}),
    {texture: null},
    {frame: u, depth: u, pixel: {value: new T.Vector2()}},
    new T.PerspectiveCamera(),
    'float blurOf(float d){return 0.;}',
    'float metres(float z){return z;}',
  ).dispose()
  assert.match(
    made,
    /float k=there\?keep:0\.;if\(!there\)uv=vUv;[^]*vec4 old=earlier\(uv\)/,
    'nothing is looked up outside the picture',
  )
  assert.match(
    made,
    /bool broken\(vec4 v\)\{return any\(equal\(floatBitsToUint\(v\)&0x7f800000u,uvec4\(0x7f800000u\)\)\);\}/,
  )
  assert.deepEqual(
    [...made.matchAll(/gl_FragColor=([^;]+);/g)].map(m => m[1]),
    ['broken(result)?vec4(0.):result'],
  )
})
