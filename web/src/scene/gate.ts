import type { EffectComposer, Pass } from 'postprocessing'
import * as THREE from 'three'
import { part } from '../arrive'
import { get, rank } from '../net'
import { state } from './real/tiles'

// Behind the cover of the page nothing is drawn: it would only cost time. Until the first streets stand, the shaders are handed to the graphics chip, which builds them side by side while the page works on (KHR_parallel_shader_compile). Then the picture opens. A change of quality goes the same way: the last picture stays until the new shaders are there.
export const gate = { /** Nothing is drawn. */ shut: true, /** The first streets stand. */ built: false, /** Pictures drawn since it opened. */ seen: 0, /** Shaders that the chip still builds although the picture is open. */ late: 0 }
type Quad = { material: THREE.Material; isMesh?: boolean }
/** The most that was still to come behind the cover: streets, and shaders. The train of the first page goes by it (arrive.ts). */
let streets = 0, paints = 0
function tell() { streets = Math.max(streets, state.waiting); paints = Math.max(paints, list.size); if (streets) part('streets', gate.built ? 1 : 1 - state.waiting / streets); if (gate.built && paints) part('paint', 1 - list.size / paints) }
let since = 0, sent = -1, when = 0, list = new Set<THREE.Material>(), level = '', things = new Set<THREE.Material>()
/** What the picture shows before its shader is there makes the page stand still until it is. So such a thing stays out of the picture for that moment, and comes in when its shader is ready. */
const late = new Set<THREE.Material>()
/** Shaders that are never thrown away: one station goes, the next one comes, and its boards and crowds need the same ones again. */
const held = new WeakSet<object>()
function hold(gl: THREE.WebGLRenderer) { for (const p of (gl.info.programs ?? []) as unknown as { usedTimes: number }[]) if (!held.has(p)) { held.add(p); p.usedTimes++ } }

/** For how long the picture may wait for shaders after the streets stand, and in all, in milliseconds: behind the cover, and before the eyes of the viewer. */
const PATIENCE = [5000, 2500], LONGEST = [10500, 4500]
/** Tells the chip about every shader that the scene needs now, whether it is in view or not. */
export function warm(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, composer: EffectComposer | null) {
  const was = gl.getRenderTarget(); gl.setRenderTarget(composer?.inputBuffer ?? null) // light is kept as it is in there, so the shaders differ from those of the screen
  const all = gl.compile(scene, camera); things = new Set(all); for (const p of composer?.passes ?? []) { const quads: Quad[] = []; for (const v of [p, ...Object.values(p)] as (Quad & { _mesh?: Quad; fullscreenMaterial?: THREE.Material; screen?: Quad })[]) { const q = v?._mesh ?? v?.screen; if (q?.isMesh && q.material?.isMaterial) quads.push(q) } if ((p as Pass).renderToScreen) gl.setRenderTarget(null); for (const q of quads) for (const m of gl.compile(q as unknown as THREE.Scene, camera)) all.add(m) }
  gl.setRenderTarget(was); hold(gl); return all
}
const built = (gl: THREE.WebGLRenderer, m: THREE.Material) => { const p = (gl.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram; return !p || p.isReady() }
/** Once a frame, before the picture. True while nothing is to be drawn. */
export function wait(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, composer: EffectComposer | null, post: boolean) {
  const now = performance.now(), s = get(); if (rank() !== level) { level = rank(); gate.shut = true; gate.built = false; gate.seen = 0; since = when = 0; sent = -1; for (const m of late) m.visible = true; late.clear(); gate.late = 0 } if (!gate.shut) { gate.seen++; if (late.size) { for (const m of late) if (built(gl, m)) { m.visible = true; late.delete(m) } gate.late = late.size } if (gate.seen % 120 === 0) hold(gl); return false }
  since ||= now; if (gate.built && !when) when = now
  // What came since the last time: tiles, a station. The last word is spoken when all of it stands.
  const here = !post || !!composer?.passes.length, key = state.version * 2 + +!!when; if (here && key !== sent && (when || key - sent > 7)) { sent = key; list = warm(gl, scene, camera, composer) }
  for (const m of list) if (built(gl, m)) list.delete(m)
  if (!s.ready) tell()
  if (when && here && (!list.size || now - when > PATIENCE[+s.ready]) || now - since > LONGEST[+s.ready] || s.status === 'lost') { gate.shut = false; for (const m of list) if (things.has(m) && m.visible) { m.visible = false; late.add(m) } gate.late = late.size; list.clear() } return gate.shut
}
