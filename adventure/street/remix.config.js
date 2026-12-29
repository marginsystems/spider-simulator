// Origin and metre scale match the source bake. Only the first two rows
// cross the playable route. Every row uses three staggered walker slots.
export const crowd = {
  slowest: .78, laneSpread: .048, warning: .76,
  lanes: [.73, 1.40, 2.96, 4.36],
  wardrobe: [[1, 5, 7], [6, 2, 1], [0, 4, 3], [7, 0, 6]]
}

export const colors = {
  ring: 0xff6725,
  shirts: [0xedc875, 0xfe6026, 0x90c4c6, 0x68936a, 0x95222d, 0xeae6dd, 0x648ba9],
  trousers: [0x637993, 0x27364b, 0x4a4438, 0x966a53, 0x393944, 0x819da5],
  skin: [0xffe4d1, 0xa47056, 0xe6ae8a, 0x814e39, 0xfff6ea, 0xcc9572],
  hair: [0x331d13, 0x251a18, 0x98512f, 0xd1a56f, 0x71665b]
}

// Keep the whole approach, the central walking line and the rest strip dry.
export const puddles = [
  [.63, -.726, .43, .208], [-.59, -.694, .39, .187], [.51, -1.43, .297, .23],
  [-.64, -1.45, .45, .227], [-.85, -3.5, .61, .53], [.59, -4.03, .86, .26],
  [-.17, -5.07, .51, .39], [.68, -5.95, .7, .49], [-.36, -6.42, .42, .21]
]
