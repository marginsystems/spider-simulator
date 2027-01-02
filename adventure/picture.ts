import {FileLoader, ImageBitmapLoader, Texture, TextureLoader} from 'three'
import type {Loader, WebGLRenderer} from 'three'
import type {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {LOOK} from '../src/phone.ts'
import {shrink} from './shrink.ts'
import type {Order, Shrunk} from './shrink.ts'

export type Tally = (name: string) => (event: ProgressEvent) => void
export type Pause = () => Promise<void>
export type Rest = () => void | Promise<void>
export type Sent = {sent?: () => void}
export type Closable = Partial<Pick<ImageBitmap, 'close'>> | null | undefined
export type Slot = Texture | {isTexture?: undefined} | null | undefined
export type Resource = {dispose(): void; image?: Closable}
export type Size = [width: number, height: number]
interface PictureOptions {
  flip?: boolean
  size?: Size | null
  whole?: boolean
  most?: number
  tally?: Tally
}
type Again = () => Promise<ImageBitmap>
type Card = Pick<WebGLRenderer, 'initTexture'>

const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent
export const lanes = (n: number) => {
  const ends = Array.from({length: n}, () => Promise.resolve())
  let turn = 0
  return <X>(work: () => Promise<X>) => {
    const lane = turn++ % n,
      run = ends[lane].then(work)
    ends[lane] = run.then(
      () => {},
      () => {},
    )
    return run
  }
}
const inTurn = lanes(2)
const known = new WeakMap<object, Again>()
const gone = new Map<Texture['source'], {again: Again; worn: Set<Texture>}>()
const old =
  (/^((?!chrome|android).)*safari/i.test(agent) && Number(agent.match(/Version\/(\d+)/)?.[1] ?? 0) < 17) ||
  Number(agent.match(/Firefox\/(\d+)/)?.[1] ?? 98) < 98
const able = typeof createImageBitmap !== 'undefined' && !old

export async function picture(
  url: string,
  {flip = false, size = null, whole = false, most = 2048, tally}: PictureOptions = {},
): Promise<Texture> {
  const fetched = async (heard?: (event: ProgressEvent) => void) =>
    (await (new FileLoader().setResponseType('blob') as Loader).loadAsync(url, heard)) as Blob
  const file = await fetched(tally?.(url))
  if (able)
    try {
      if (!LOOK.from) return await unpacked(file, flip, size)
      const open = (from: Blob) => shrunk({file: from, flip, most: whole ? Infinity : most, size})
      return dressed(remember(await open(file), async () => open(await fetched())))
    } catch (e) {
      console.info('Unpacked in place instead:', (e as Error).message)
    }
  const from = URL.createObjectURL(file)
  try {
    const {image} = (await new TextureLoader().loadAsync(from)) as {image: HTMLImageElement}
    check(image, size)
    return Object.assign(new Texture(), {
      image: LOOK.from && !whole ? halved(image) : image,
      flipY: flip,
      needsUpdate: true,
    })
  } finally {
    URL.revokeObjectURL(from)
  }
}
function check({width, height}: {width: number; height: number}, size: Size | null) {
  if (size && (width !== size[0] || height !== size[1])) throw new Error('Expected a picture of ' + size.join(' by '))
}
function halved(image: HTMLImageElement) {
  const small = document.createElement('canvas')
  small.width = image.width / 2
  small.height = image.height / 2
  const g = small.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(image, 0, 0, small.width, small.height)
  return small
}
async function aside(order: Order) {
  const {default: Shrinker} = await import('./shrinker.ts?worker&inline'),
    worker = new Shrinker()
  try {
    return await new Promise<ImageBitmap>((done, failed) => {
      worker.onerror = worker.onmessageerror = () => failed(new Error('The worker stopped'))
      worker.onmessage = ({data: {image, why}}: MessageEvent<Shrunk>) => (image ? done(image) : failed(new Error(why)))
      worker.postMessage(order)
    })
  } finally {
    worker.terminate()
  }
}
const shrunk = (order: Order) =>
  inTurn(() =>
    aside(order).catch((e: Error) => {
      console.info('Unpacked beside the game:', e.message)
      return shrink(order)
    }),
  )
const dressed = (image: ImageBitmap) => Object.assign(new Texture(), {image, flipY: false, needsUpdate: true})
function remember(image: ImageBitmap, open: Again) {
  known.set(image, async () => remember(await open(), open))
  return image
}
async function unpacked(file: Blob, flip: boolean, size: Size | null) {
  const image = await createImageBitmap(file, {
    imageOrientation: flip ? 'flipY' : 'none',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  })
  try {
    check(image, size)
  } catch (e) {
    image.close()
    throw e
  }
  const texture = dressed(image)
  texture.userData.sent = () => {
    const still = new Image(),
      from = URL.createObjectURL(file)
    still.onload = () => {
      URL.revokeObjectURL(from)
      if (texture.image !== image) return
      texture.image = still
      texture.flipY = flip
      image.close()
    }
    still.src = from
  }
  return texture
}

class SmallPictures extends ImageBitmapLoader {
  override load(
    url: string,
    onLoad?: (image: ImageBitmap) => void,
    _onProgress?: (event: ProgressEvent) => void,
    onError?: (error: unknown) => void,
  ) {
    void (async () => {
      const file = await (await fetch(url)).blob(),
        open = () => shrunk({file, flip: false, most: 1024, size: null})
      return remember(await open(), open)
    })().then(onLoad, onError)
  }
}
export function small(loader: GLTFLoader) {
  return LOOK.from && able
    ? loader.register(parser => {
        parser.textureLoader = new SmallPictures()
        return {name: 'small pictures'}
      })
    : loader
}

export function send(card: Card, textures: Iterable<Texture>) {
  const shared = new Map<Texture['source'], Set<Texture>>()
  for (const t of textures) shared.set(t.source, (shared.get(t.source) ?? new Set()).add(t))
  return [...shared.values()].map(worn => () => {
    for (const t of worn) {
      card.initTexture(t)
      ;(t.userData as Sent).sent?.()
    }
    letGo(worn)
  })
}
function letGo(worn: Set<Texture>) {
  const [first] = worn,
    image = first.image as ImageBitmap | null,
    again = image && known.get(image)
  if (!again) return
  const {source} = first
  gone.set(source, {again, worn})
  for (const t of worn)
    t.addEventListener('dispose', function left() {
      t.removeEventListener('dispose', left)
      worn.delete(t)
      if (!worn.size && gone.get(source)?.worn === worn) gone.delete(source)
    })
  first.image = null
  image.close()
}
export async function sendAgain(card: Card, goesOn = () => {}) {
  await Promise.all(
    [...gone.values()].map(async ({again, worn}) => {
      try {
        const image = await again().catch(again),
          [first] = worn
        goesOn()
        if (!first) return image.close()
        first.image = image
        for (const t of worn) {
          t.needsUpdate = true
          card.initTexture(t)
        }
        first.image = null
        image.close()
      } catch (e) {
        console.error(e)
      }
    }),
  )
}
