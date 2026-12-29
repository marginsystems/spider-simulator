// The kitchen's bounce light where the cook stands. The game's own grid ends at the edge of the table; this one goes on from there,
// down to the floor and up to the ceiling, in the same form, baked in Blender by tools/cook/light.py.
import * as T from 'three'
import {get} from '../fetch.js'
export async function loadProbes(url) {
  const file = await get(url, {priority: 'low'}), head = new Float32Array(file, 0, 10), [ox, oy, oz, sx, sy, sz, nx, ny, nz, range] = head, size = nx * ny * nz * 4; if (file.byteLength !== 40 + size * 2) throw new Error('Unexpected probe size')
  const volume = offset => { const t = new T.Data3DTexture(new Uint8Array(file, offset, size), nx, ny, nz); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t }, a = volume(40), b = volume(40 + size), u = value => ({value})
  return {uniforms: {probeA: u(a), probeB: u(b), probeOrigin: u(new T.Vector3(ox, oy, oz)), probeStep: u(new T.Vector3(sx, sy, sz)), probeCount: u(new T.Vector3(nx, ny, nz)), probeRange: u(range)}, dispose() { a.dispose(); b.dispose() }}
}
