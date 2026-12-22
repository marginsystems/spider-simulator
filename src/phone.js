// What a phone or tablet gets. A browser there closes the page when it takes too much memory, and the full
// kitchen takes over a gigabyte. So it gets the same kitchen with smaller pictures, cut by tools/phone.mjs.
// A computer always gets the full game. `?phone=1` shows the phone's version there, `?phone=0` the full one.
export const isPhone = (search, coarse) => { const asked = new URLSearchParams(search).get('phone'); return asked === null ? coarse : asked !== '0' }
export const LOOKS = {
  full: {from: '', dpr: 1.75, samples: 4, sun: 4096, close: 2048, film: 512},
  phone: {from: 'phone/', dpr: 1.5, samples: 2, sun: 2048, close: 1024, film: 256}
}
export const PHONE = typeof window !== 'undefined' && isPhone(location.search, matchMedia('(pointer:coarse)').matches)
export const LOOK = LOOKS[PHONE ? 'phone' : 'full']
// The files of the kitchen. The light probes are small and the same for everyone.
export const files = look => [look.from + 'world.glb', look.from + 'light.webp', look.from + 'sky.webp', 'probes.bin']
