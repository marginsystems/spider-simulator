import {T, bare, kitchen, loadCook, quiet, stage, still} from './stage.ts'

type Range = [least: number, most: number]
type Single = 'gap' | 'late' | 'lean' | 'twist' | 'turn' | 'up' | 'jump' | 'low' | 'foot' | 'slip' | 'left' | 'hip'
type Strike = Record<Exclude<Single, 'turn'> | 'x' | 'z' | 'yaw', number> & {
  flex: Range
  off: Range
  turn?: number
  lowest?: string
}

const gltf = await loadCook(),
  deg = 180 / Math.PI,
  tips = [
    'R_Finger1',
    'R_Finger2',
    'R_Finger3',
    'R_Finger4',
    'R_Finger11',
    'R_Finger21',
    'R_Finger31',
    'R_Finger41',
    'R_Finger12',
    'R_Finger22',
    'R_Finger32',
    'R_Finger42',
    'R_Forearm',
    'R_Hand',
    'L_Hand',
  ],
  v = new T.Vector3(),
  e = new T.Vector3()
const mm = (v: number) => (v * 1000).toFixed(1),
  rolls = (
    process.argv
      .find(a => a.startsWith('--roll='))
      ?.slice(7)
      .split(',') ?? [undefined]
  ).map(r => (r === undefined ? r : +r))
for (const roll of rolls)
  for (const [where, bvh] of rolls.length > 1
    ? ([['bare', bare]] as const)
    : ([
        ['bare', bare],
        ['laid', kitchen],
      ] as const)) {
    const rows: Strike[] = [],
      {swatter, actor} = stage(gltf, bvh, undefined, roll)
    for (const speed of [1.6])
      for (const x of [-0.84, -0.42, 0, 0.42, 0.84])
        for (const z of [-0.46, -0.23, 0, 0.23, 0.46])
          for (const yaw of [-0.45, 0, 0.45]) {
            const p = new T.Vector3(x, 0.003, z),
              DT = 1 / 60,
              row: Strike = {
                x,
                z,
                yaw,
                gap: 0,
                late: 0,
                lean: 0,
                twist: 0,
                low: 9,
                left: 0,
                foot: 0,
                slip: 0,
                hip: 9,
                jump: 0,
                flex: [9e3, -9e3],
                off: [9e3, -9e3],
                up: 0,
              }
            for (let i = 0; i < 90; i++) actor.update(DT)
            swatter.start(p, speed)
            swatter.yaw = yaw
            const feet: number[][][] = []
            let was: T.Vector3 | null = null
            for (let i = 0; i < 400; i++) {
              swatter.update(DT, p, still, true, quiet)
              actor.update(DT)
              const {phase, t} = swatter,
                {say} = actor.body
              if (phase === 'away') break
              if ((phase === 'lock' && t > 0.12) || phase === 'slam' || phase === 'stay') {
                row.gap = Math.max(row.gap, actor.gap)
                row.lean = Math.max(row.lean, say.lean * deg)
                row.twist = Math.max(row.twist, Math.abs(say.twist) * deg)
                row.foot = Math.max(row.foot, ...say.foot)
                row.left = Math.max(row.left, say.left)
                row.flex = [Math.min(row.flex[0], say.flex!), Math.max(row.flex[1], say.flex!)]
                row.off = [Math.min(row.off[0], say.off!), Math.max(row.off[1], say.off!)]
                row.turn = Math.max(row.turn ?? 0, Math.abs(say.turn!))
                row.up = Math.max(row.up, actor.body.at('R_Forearm', v).y - actor.body.at('R_UpperArm', e).y)
                if (actor.ground.feet.every(f => f.k >= 1)) feet.push(actor.ground.feet.map(f => [f.x, f.z]))
                actor.body.at('R_Forearm', v)
                if (was && phase !== 'slam') row.jump = Math.max(row.jump, v.distanceTo(was))
                was = v.clone()
                if (phase === 'stay')
                  for (const n of tips) {
                    actor.body.at(n, v)
                    if (Math.abs(v.x) > 0.86 || v.z > 0.48) continue
                    const top = bvh.raycastFirst({origin: v}).point.y
                    if (v.y - top < row.low) {
                      row.low = v.y - top
                      row.lowest = n
                    }
                  }
                row.hip = Math.min(row.hip, actor.body.at('Pelvis', v).z)
              } else row.late = Math.max(row.late, phase === 'hover' && t > 1.35 / speed - 0.05 ? actor.gap : 0)
            }
            for (const g of feet)
              for (const k of [0, 1])
                row.slip = Math.max(row.slip, Math.hypot(g[k][0] - feet[0][k][0], g[k][1] - feet[0][k][1]))
            rows.push(row)
          }
    const top = (k: Single) => Math.max(...rows.map(q => q[k]!)),
      span = (k: 'flex' | 'off') =>
        `${Math.min(...rows.map(q => q[k][0])).toFixed(0)}..${Math.max(...rows.map(q => q[k][1])).toFixed(0)}`,
      mid = (k: 'flex' | 'off') =>
        (rows.map(q => Math.max(-q[k][0], q[k][1])).sort((a, b) => a - b) as number[])[rows.length >> 1].toFixed(0)
    console.log(
      `${where}${roll === undefined ? '' : ' roll ' + roll}: ${rows.length} strikes; hand off the handle by up to ${mm(top('gap'))} mm (${rows.filter(q => q.gap > 0.002).length} over 2 mm), before the lock ${mm(top('late'))} mm; lean up to ${top('lean').toFixed(0)}; wrist bends ${span('flex')} (middle ${mid('flex')}), sideways ${span('off')} (middle ${mid('off')}), forearm twist ${top('turn').toFixed(0)} degrees; elbow over shoulder ${mm(top('up'))} mm, moves ${mm(top('jump'))} mm in a frame; joints ${mm(Math.min(...rows.map(q => q.low)))} mm over the table; foot short ${mm(top('foot'))} mm, slid ${mm(top('slip'))} mm; left hand short ${mm(top('left'))} mm; hips to z ${Math.min(...rows.map(q => q.hip)).toFixed(3)}`,
    )
    if (process.argv.includes('-v'))
      for (const r of rows)
        console.log(
          `x ${r.x} z ${r.z} yaw ${r.yaw}: gap ${mm(r.gap)} late ${mm(r.late)} lean ${r.lean.toFixed(0)} flex ${r.flex.map(v => v.toFixed(0))} off ${r.off.map(v => v.toFixed(0))} turn ${r.turn!.toFixed(0)} up ${mm(r.up)} jump ${mm(r.jump)} low ${mm(r.low)} ${r.lowest}`,
        )
  }
