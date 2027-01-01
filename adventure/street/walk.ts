import * as T from 'three'
import bones from './bones.json' with {type: 'json'}
export function walking(buf: ArrayBuffer) {
  const values = new Float32Array(buf),
    stride = bones.length * 4 + 13,
    n = values.length / stride,
    times = Array.from({length: n}, (_, i) => i / (n - 1))
  const take = (offset: number, length: number) =>
    times.flatMap((_, i) => Array.from(values.subarray(i * stride + offset, i * stride + offset + length)))
  return new T.AnimationClip('walk', 1, [
    new T.VectorKeyframeTrack('DEF-hips.position', times, take(0, 3)),
    ...bones.map(
      (name, i) =>
        new T.QuaternionKeyframeTrack(
          T.PropertyBinding.sanitizeNodeName(name) + '.quaternion',
          times,
          take(3 + 4 * i, 4),
        ),
    ),
  ])
}
export function prepare(root: T.Object3D) {
  root.traverse(o => {
    o.name = o.name.replace(/^(man|woman)_/, '')
  })
  return root
}

type Foot = {
  foot: T.Object3D
  toe: T.Object3D
  rest: T.Quaternion
  toeRest: T.Quaternion
  ankle: T.Vector3
  positions: number[]
  rotations: number[]
}

export function groundedWalk(root: T.Object3D, bytes: ArrayBuffer) {
  const clip = walking(bytes),
    mixer = new T.AnimationMixer(root)
  const feet = ['R', 'L'].map((side): Foot => {
    const foot = root.getObjectByName('DEF-foot' + side)!,
      toe = root.getObjectByName('DEF-toe' + side)!
    return {
      foot,
      toe,
      rest: foot.getWorldQuaternion(new T.Quaternion()),
      toeRest: toe.quaternion.clone(),
      ankle: foot.getWorldPosition(new T.Vector3()),
      positions: [],
      rotations: [],
    }
  })
  mixer.clipAction(clip).play()
  const times = Array.from({length: 101}, (_, i) => i / 100)
  for (const t of times) {
    mixer.setTime(t % 1)
    feet.forEach(({foot, rest, ankle, positions, rotations}, k) => {
      const u = (t + k * 0.5) % 1
      const smooth = (a: number, b: number) => T.MathUtils.smoothstep(u, a, b)
      const pitch = -0.16 * (1 - smooth(0, 0.11)) + 0.56 * smooth(0.36, 0.63) - 0.72 * smooth(0.66, 0.91)
      const lift = 0.052 * Math.sin(Math.PI * smooth(0.56, 1))
      const world = foot.getWorldPosition(new T.Vector3())
      const lever = pitch < 0 ? -0.067 : 0.204
      const sole = ankle.y + 0.004
      world.y = lift + sole * Math.cos(pitch) + lever * Math.sin(pitch)
      const stance = 1 - smooth(0.39, 0.57) + smooth(0.91, 1)
      const plant = 0.246 - 1.276478 * (u > 0.91 ? u - 1 : u)
      world.z = T.MathUtils.lerp(world.z, plant + lever * (1 - Math.cos(pitch)) + sole * Math.sin(pitch), stance)
      positions.push(...foot.parent!.worldToLocal(world).toArray())
      const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), pitch).multiply(rest)
      rotations.push(...foot.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(q).toArray())
    })
  }
  mixer.stopAllAction()
  for (const {foot, toe, positions, rotations, toeRest} of feet) {
    clip.tracks = clip.tracks.filter(track => ![foot.name, toe.name].includes(track.name.split('.')[0]))
    clip.tracks.push(
      new T.VectorKeyframeTrack(foot.name + '.position', times, positions),
      new T.QuaternionKeyframeTrack(foot.name + '.quaternion', times, rotations),
      new T.QuaternionKeyframeTrack(toe.name + '.quaternion', [0, 1], [...toeRest.toArray(), ...toeRest.toArray()]),
    )
  }
  return clip
}
