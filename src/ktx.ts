type Bytes = Uint8Array<ArrayBuffer>
export type KtxFile = ArrayBuffer | Bytes
type View = {buffer?: ArrayBuffer; byteOffset?: number}
export type Mip = [entry: Bytes, image: Bytes, data: Bytes]
interface About {
  had: number
  dfd: Bytes
  kvd: Bytes
  sgd: Bytes
}
export type Place = [from: number, to: number]

export const HEAD = 80,
  ENTRY = 24,
  IMAGE = 20,
  INFO = 20

export function build(head: Bytes, about: About, sizes: Mip[]) {
  const count = sizes.length,
    {dfd, kvd, sgd} = about,
    books = sgd.length - INFO - about.had * IMAGE
  const at = (o: number, n: number) => Math.ceil(o / n) * n,
    book = INFO + count * IMAGE + books
  const oDfd = at(HEAD + count * ENTRY, 4),
    oKvd = kvd.length ? at(oDfd + dfd.length, 4) : 0,
    oSgd = at(kvd.length ? oKvd + kvd.length : oDfd + dfd.length, 8)
  const out = new Uint8Array(sizes.reduce((n, s) => n + s[2].length, oSgd + book)),
    v = new DataView(out.buffer)
  out.set(head)
  v.setUint32(40, count, true)
  v.setUint32(48, oDfd, true)
  v.setUint32(56, oKvd, true)
  v.setBigUint64(64, BigInt(oSgd), true)
  v.setBigUint64(72, BigInt(book), true)
  out.set(dfd, oDfd)
  if (kvd.length) out.set(kvd, oKvd)
  out.set(sgd.subarray(0, INFO), oSgd)
  out.set(sgd.subarray(INFO + about.had * IMAGE), oSgd + INFO + count * IMAGE)
  let o = oSgd + book
  for (let i = count; i--;) {
    const [entry, image, data] = sizes[i]
    out.set(entry, HEAD + i * ENTRY)
    v.setBigUint64(HEAD + i * ENTRY, BigInt(o), true)
    out.set(image, oSgd + INFO + i * IMAGE)
    out.set(data, o)
    o += data.length
  }
  return out
}
export function open(file: KtxFile) {
  const b = new Uint8Array(
      (file as View).buffer ?? (file as ArrayBuffer),
      (file as View).byteOffset ?? 0,
      file.byteLength,
    ),
    v = new DataView(b.buffer, b.byteOffset, b.byteLength),
    u64 = (o: number) => Number(v.getBigUint64(o, true)),
    part = (o: number, n: number) => b.subarray(o, o + n),
    had = v.getUint32(40, true)
  const about: About = {
    had,
    dfd: part(v.getUint32(48, true), v.getUint32(52, true)),
    kvd: part(v.getUint32(56, true), v.getUint32(60, true)),
    sgd: part(u64(64), u64(72)),
  }
  return {
    head: part(0, HEAD),
    about,
    sizes: Array.from({length: had}, (_, i): Mip => {
      const e = HEAD + i * ENTRY
      return [part(e, ENTRY), about.sgd.subarray(INFO + i * IMAGE, INFO + (i + 1) * IMAGE), part(u64(e), u64(e + 8))]
    }),
  }
}
const scaled = (head: Bytes, by: number) => {
  const out = head.slice(),
    v = new DataView(out.buffer)
  for (const o of [20, 24]) v.setUint32(o, by > 0 ? v.getUint32(o, true) << by : v.getUint32(o, true) >> -by, true)
  return out
}

export function smaller<F extends KtxFile>(file: F, drop: number): F | Bytes {
  const {head, about, sizes} = open(file)
  return drop > 0 ? build(scaled(head, -drop), about, sizes.slice(drop)) : file
}
export function rest(file: KtxFile, from: number, to: number) {
  const sizes = open(file).sizes.slice(from, to),
    out = new Uint8Array(sizes.reduce((n, s) => n + ENTRY + IMAGE + s[2].length, 0))
  let o = 0
  for (const s of sizes)
    for (const p of s) {
      out.set(p, o)
      o += p.length
    }
  return out
}
export function taller<F extends KtxFile>(file: F, piece: KtxFile): F | Bytes {
  const {head, about, sizes} = open(file),
    more: Mip[] = [],
    b = new Uint8Array(piece),
    v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  for (let o = 0; o < b.length;) {
    const n = Number(v.getBigUint64(o + 8, true)),
      data = o + ENTRY + IMAGE
    more.push([b.subarray(o, o + ENTRY), b.subarray(o + ENTRY, data), b.subarray(data, data + n)])
    o = data + n
  }
  return more.length ? build(scaled(head, more.length), about, [...more, ...sizes]) : file
}

export function pack(pieces: Uint8Array[]) {
  const out = new Uint8Array(pieces.reduce((n, p) => n + p.length, 4 + 4 * pieces.length)),
    v = new DataView(out.buffer)
  let o = 4 + 4 * pieces.length
  v.setUint32(0, pieces.length, true)
  pieces.forEach((p, i) => {
    v.setUint32(4 + 4 * i, p.length, true)
    out.set(p, o)
    o += p.length
  })
  return out
}
export function where(buffer: ArrayBuffer) {
  const v = new DataView(buffer),
    n = v.getUint32(0, true)
  let o = 4 + 4 * n
  return Array.from({length: n}, (_, i): Place => {
    const from = o
    o += v.getUint32(4 + 4 * i, true)
    return [from, o]
  })
}
