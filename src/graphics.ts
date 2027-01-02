export type Pause = () => Promise<number | void>
type Sync = Pick<WebGL2RenderingContext, 'fenceSync' | 'flush' | 'getSyncParameter' | 'deleteSync' | 'isContextLost'> &
  Readonly<Record<'SYNC_GPU_COMMANDS_COMPLETE' | 'SYNC_STATUS' | 'SIGNALED', number>>

export const LONGEST = 60
export const TRIES = 4
export const ASKED: WebGLContextAttributes = {
  alpha: true,
  depth: true,
  stencil: false,
  antialias: false,
  premultipliedAlpha: true,
  preserveDrawingBuffer: false,
  powerPreference: 'high-performance',
  failIfMajorPerformanceCaveat: false,
}

export function createCatchUp(gl: Sync, frame: Pause) {
  return async () => {
    const drawn = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    await frame()
    for (let waited = 1; drawn && waited < LONGEST && !gl.isContextLost(); waited++) {
      if (gl.getSyncParameter(drawn, gl.SYNC_STATUS) === gl.SIGNALED) break
      await frame()
    }
    gl.deleteSync(drawn)
  }
}

export async function wakeGraphics<Context>(ask: () => Context | null, rest: Pause) {
  for (let tries = 1; !ask() && tries < TRIES; tries++) await rest()
}
