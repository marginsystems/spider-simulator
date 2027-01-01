export interface Look {
  from: string
  first: number[]
  later: number[]
  dpr: number
  samples: number
  sun: number
  close: number
  film: number
}

export const isPhone = (search: string, coarse: boolean) => {
  const asked = new URLSearchParams(search).get('phone')
  return asked === null ? coarse : asked !== '0'
}
export const LOOKS: Record<'full' | 'phone', Look> = {
  full: {from: '', first: [1, 2], later: [3], dpr: 1.75, samples: 4, sun: 4096, close: 2048, film: 512},
  phone: {from: 'phone/', first: [1], later: [2], dpr: 1.5, samples: 4, sun: 2048, close: 1024, film: 256},
}
export const PHONE = typeof window !== 'undefined' && isPhone(location.search, matchMedia('(pointer:coarse)').matches)
export const LOOK = LOOKS[PHONE ? 'phone' : 'full']
const steps = (list: number[]) => list.map(n => `pictures-${n}.bin`)
export const files = (look: Pick<Look, 'from' | 'first'>) => [
  'kitchen.glb',
  ...steps(look.first),
  look.from + 'light.webp',
  'sky.webp',
  'probes.bin',
]
export const more = (look: Pick<Look, 'later'>) => steps(look.later)
export const PARTS = /^(kitchen|pictures-\d)\./
