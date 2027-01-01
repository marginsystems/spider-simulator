declare const __VERSION__: string
declare const __PORTAL__: string
declare const __Y8_APP__: string
declare const __Y8_GAME__: string
declare const __WAY_DOWN__: number
declare const __SIZES__: Record<string, number>
declare const OWA: OpenWebArcade
declare const errs: string[]

interface ArcadeScore {
  unit: 'pts'
  checkpoint?: boolean
}

interface ArcadeSession {
  server: string
  ticket: string
}

interface ArcadeGhost {
  data: string
  name?: string
  rank?: number
  ms?: number
  verified?: boolean
}

interface ArcadeGhosts {
  list(query: {board: string; limit: number}): Promise<ArcadeGhost[]>
  save(stamp: number, data: string, options: {board: string}): boolean | Promise<boolean>
}

interface OpenWebArcade {
  score?(points: number, options: ArcadeScore): void
  open?(address: string): void
  ghosts?: ArcadeGhosts
  realtime?: {session(): Promise<ArcadeSession>}
}

interface Window {
  OWA?: OpenWebArcade
  webkitAudioContext?: typeof AudioContext
}

interface Element {
  setAttribute(name: string, value: string | number | boolean): void
}

interface CSSStyleDeclaration {
  setProperty(property: string, value: string | number | null, priority?: string): void
}

interface Storage {
  setItem(key: string, value: string | number): void
}
