import * as T from 'three'

export type Leak = {x: number; z: number; period: number; offset: number; r: number}
export type Pool = 'seep' | 'channel' | 'spill'
export type Ripples = {waves: T.IUniform<T.Vector4[]>; activeWaves: T.IUniform<number>}
type Tap = {point: T.Vector4; born: number; pool: Pool | null}
export type Bead = {age: number; y: number; radius: number; height: number}

export const filmY = -0.0018
export const leaks: Leak[] = [
  {x: -0.116, z: 1.378, period: 1.64, offset: 0.38, r: 0.00265},
  {x: -0.116, z: 1.001, period: 2.32, offset: 1.75, r: 0.00215},
]
const {min, max, sin, cos, hypot, sqrt} = Math
const g = 9.81
const capillary = 0.053
const limit = 12

export const stain = `
  float stainEdge(vec2 p){
    vec2 d=p-(p.y>1.19?vec2(${leaks[0].x},${leaks[0].z}):vec2(${leaks[1].x},${leaks[1].z}));
    float s=p.y>1.19?1.:1.23;
    d*=s;
    float r=length((d+vec2(.009,-.008))/vec2(.026,.036));
    r=min(r,length((d+vec2(.025,-.035))/vec2(.019,.029)));
    r=min(r,length((d+vec2(.037,.004))/vec2(.013,.021)));
    return r+.055*sin(d.y*361.+sin(d.x*223.))+.028*sin(d.x*717.+d.y*224.);
  }`

export function footprint(x: number, y: number, z: number): Pool | null {
  if (y > 0.0095) return null
  if (z > 0.515 && z < 1.665) {
    if (x > 0.093 && x < 0.229) return 'channel'
    if (x < -0.098 && x > -0.178 && y < 0.0075) {
      const d = leaks[z > 1.19 ? 0 : 1],
        s = z > 1.19 ? 1 : 1.23
      const a = (x - d.x) * s,
        b = (z - d.z) * s
      if (
        min(
          hypot((a + 0.009) / 0.026, (b - 0.008) / 0.036),
          hypot((a + 0.025) / 0.019, (b - 0.035) / 0.029),
          hypot((a + 0.037) / 0.013, (b + 0.004) / 0.021),
        ) < 1.045
      )
        return 'seep'
    }
  } else if (z > 1.85 && z < 2.075 && Math.abs(x) < 0.293) {
    const v = z - 1.985
    const edge = min(hypot(x * 3.8, (v + 0.029 * sin(x * 28) + 0.012) * 19), hypot((x - 0.063) * 16, (z - 1.896) * 25))
    if (edge + 0.09 * sin(x * 103 + sin(v * 162)) + 0.035 * sin(x * 332 + v * 119) < 1.026) return 'spill'
  }
  return null
}

export function waterMotion() {
  const pools = {} as Record<Pool, Ripples>
  for (const name of ['seep', 'channel', 'spill'] as const) {
    pools[name] = {waves: {value: Array.from({length: limit}, () => new T.Vector4())}, activeWaves: {value: 0}}
  }
  const taps = Array.from({length: limit}, (): Tap => ({point: new T.Vector4(), born: 0, pool: null}))
  let slot = 0,
    lastTime = -1,
    wet: Pool | null = null,
    lastX = 0,
    lastZ = 0,
    remaining = 0
  function strike(pool: Pool, x: number, z: number, t: number, strength: number) {
    const tap = taps[slot]
    tap.pool = pool
    tap.born = t
    tap.point.set(pool === 'channel' ? T.MathUtils.clamp(x, 0.099, 0.223) : x, z, 0, strength)
    slot = (slot + 1) % limit
  }
  function update(t: number, {x, y, z}: T.Vector3Like) {
    const pool = footprint(x, y, z),
      dx = x - lastX,
      dz = z - lastZ,
      d = hypot(dx, dz)
    if (t < lastTime) {
      wet = null
      for (const tap of taps) tap.pool = null
    }
    if (pool) {
      if (pool !== wet || d > 0.06) {
        strike(pool, x, z, t, 1.34)
        remaining = 0.007
      } else if (d > 0.000001) {
        while (remaining <= d) {
          const f = remaining / d,
            at = lastTime + (t - lastTime) * f
          for (const side of [-1, 1]) {
            const a = (0.007 * side) / d
            strike(pool, lastX + dx * f - dz * a, lastZ + dz * f + dx * a, at, side < 0 ? 0.88 : 1)
          }
          remaining += 0.018
        }
        remaining -= d
      }
    }
    wet = pool
    lastTime = t
    lastX = x
    lastZ = z
    for (const name in pools) pools[name as Pool].activeWaves.value = 0
    for (const tap of taps) {
      if (!tap.pool || t - tap.born >= 0.63) continue
      const pass = pools[tap.pool]
      tap.point.z = t - tap.born
      pass.waves.value[pass.activeWaves.value++].copy(tap.point)
    }
  }
  return {pools, update, limit}
}

export function bead(t: number, leak: Leak, out: Partial<Bead>) {
  const {period, offset, r} = leak
  const age = (t + offset) % period
  const release = capillary - 1.46 * r
  const duration = sqrt((2 * (release - filmY - r)) / g)
  const fall = age - period + duration
  out.age = age
  if (fall > 0) {
    out.y = release - 0.5 * g * fall * fall
    out.radius = r
    out.height = r * (1 + 0.46 * (1 - fall / duration) ** 4)
  } else {
    const f = age / (period - duration)
    const radius = r * Math.cbrt(f)
    out.radius = radius
    out.height = radius * (1 + 0.46 * f ** 4)
    out.y = capillary - out.height + 0.00022 * (1 - f)
  }
  return out as Bead
}

export function pipeLeaks(scene: T.Object3D, ring: T.Vector4[]) {
  const glass = new T.MeshPhysicalMaterial({
    color: 0xb1dce8,
    roughness: 0.065,
    clearcoat: 1,
    clearcoatRoughness: 0.046,
    ior: 1.333,
    opacity: 0.68,
    transparent: true,
    depthWrite: false,
  })
  const drops = new T.InstancedMesh(new T.SphereGeometry(1, 18, 12), glass, leaks.length * 12)
  const rim = new T.LatheGeometry(
    [
      [0.51, 0.02],
      [0.73, 0.21],
      [1, 1],
      [1.06, 0.88],
      [0.84, 0.08],
      [1.38, 0],
    ].map(([x, y]) => new T.Vector2(x, y)),
    64,
  )
  const pos = rim.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const theta = Math.atan2(pos.getZ(i), pos.getX(i))
    pos.setY(i, pos.getY(i) * (0.76 + 0.23 * cos(9 * theta) + 0.11 * sin(13 * theta)))
  }
  rim.computeVertexNormals()
  const crown = new T.InstancedMesh(rim, glass, leaks.length)
  for (const o of [drops, crown]) {
    o.instanceMatrix.setUsage(T.DynamicDrawUsage)
    o.boundingSphere = new T.Sphere(new T.Vector3(-0.116, 0.02, 1.19), 0.235)
    o.renderOrder = 1
    scene.add(o)
  }
  drops.name = 'Leaking joints and spray'
  crown.name = 'Splash crowns'
  const pose = new T.Object3D(),
    sample: Partial<Bead> = {}
  function place(o: T.InstancedMesh, x: number, y: number, z: number, w: number, h: number) {
    pose.position.set(x, y, z)
    pose.scale.set(w, h, w)
    pose.updateMatrix()
    o.setMatrixAt(o.count++, pose.matrix)
  }
  function update(t: number, p: T.Vector3Like) {
    drops.visible = crown.visible = p.z > 0.34 && p.z < 2.02
    drops.count = crown.count = 0
    if (!drops.visible) return
    for (let i = 0; i < leaks.length; i++) {
      const leak = leaks[i],
        {x, z, r} = leak
      const {age, y, radius, height} = bead(t, leak, sample)
      ring[i].set(x, z, age, r / 0.00265)
      if (radius > 0.00015) place(drops, x, y, z, radius, height)
      if (age > 0.125) continue
      if (age < 0.057) {
        const a = age / 0.057
        place(crown, x, filmY, z, r * (0.5 + 2.85 * a), r * (1.85 * sin(a * Math.PI) + 0.01))
      }
      const jet = age - 0.023
      if (jet > 0 && jet < 0.085) {
        const h = 0.5 * g * jet * (0.085 - jet)
        place(drops, x, filmY + h * 0.43, z, r * (0.7 - (0.42 * jet) / 0.085), 0.59 * h)
      }
      for (let j = 0; j < 10; j++) {
        const theta = 2.4 * j + 1.1 * i,
          k = ((j * 7) % 11) / 11
        const h = (0.28 + 0.29 * k) * age - 0.5 * g * age * age
        if (h < 0.00018) continue
        const d = r + (0.1 + 0.06 * cos(j * 3)) * age,
          w = r * (0.1 + 0.1 * sin(2 * j) ** 2)
        place(drops, x + cos(theta) * d, filmY + h, z + sin(theta) * d, w, w * (1 + 0.38 * k))
      }
    }
    drops.instanceMatrix.needsUpdate = true
    if (crown.count) crown.instanceMatrix.needsUpdate = true
  }
  return {drops, crown, update}
}
