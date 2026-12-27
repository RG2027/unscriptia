import type { EffectComposer, Pass } from 'postprocessing'
import * as THREE from 'three'
import { get } from '../net'
import { state } from './real/tiles'

// Behind the cover of the page nothing is drawn: it would only cost time. Until the first streets stand, the shaders are handed to the graphics chip, which builds them side by side while the page works on (KHR_parallel_shader_compile). Then the picture opens. A change of quality goes the same way: the last picture stays until the new shaders are there.
export const gate = { /** Nothing is drawn. */ shut: true, /** The first streets stand. */ built: false, /** Pictures drawn since it opened. */ seen: 0 }
type Quad = { material: THREE.Material; isMesh?: boolean }
let since = 0, sent = -1, when = 0, list = new Set<THREE.Material>(), level = ''

/** For how long the picture may wait for shaders after the streets stand, and in all, in milliseconds: behind the cover, and before the eyes of the viewer. */
const PATIENCE = [5000, 2500], LONGEST = [10500, 4500]
/** Tells the chip about every shader that the scene needs now, whether it is in view or not. */
export function warm(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, composer: EffectComposer | null) {
  const was = gl.getRenderTarget(); gl.setRenderTarget(composer?.inputBuffer ?? null) // light is kept as it is in there, so the shaders differ from those of the screen
  const all = gl.compile(scene, camera); for (const p of composer?.passes ?? []) { const quads: Quad[] = []; for (const v of [p, ...Object.values(p)] as (Quad & { _mesh?: Quad; fullscreenMaterial?: THREE.Material; screen?: Quad })[]) { const q = v?._mesh ?? v?.screen; if (q?.isMesh && q.material?.isMaterial) quads.push(q) } if ((p as Pass).renderToScreen) gl.setRenderTarget(null); for (const q of quads) for (const m of gl.compile(q as unknown as THREE.Scene, camera)) all.add(m) }
  gl.setRenderTarget(was); return all
}
const built = (gl: THREE.WebGLRenderer, m: THREE.Material) => { const p = (gl.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram; return !p || p.isReady() }
/** Once a frame, before the picture. True while nothing is to be drawn. */
export function wait(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, composer: EffectComposer | null, post: boolean) {
  const now = performance.now(), s = get(); if (s.level !== level) { level = s.level; gate.shut = true; gate.built = false; gate.seen = 0; since = when = 0; sent = -1 } if (!gate.shut) { gate.seen++; return false }
  since ||= now; if (gate.built && !when) when = now
  // What came since the last time: tiles, a station. The last word is spoken when all of it stands.
  const here = !post || !!composer?.passes.length, key = state.version * 2 + +!!when; if (here && key !== sent && (when || key - sent > 7)) { sent = key; list = warm(gl, scene, camera, composer) }
  for (const m of list) if (built(gl, m)) list.delete(m)
  if (when && here && (!list.size || now - when > PATIENCE[+s.ready]) || now - since > LONGEST[+s.ready] || s.status === 'lost') { gate.shut = false; list.clear() } return gate.shut
}
