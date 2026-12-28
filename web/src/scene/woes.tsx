import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { aim } from '../camera/Rig'
import { get, now, world, type Woe } from '../net'
import { lacquerMat, uTime } from './geo'
import { heard } from './heard'
import { CASTS, MIRRORED } from './light'
import { jam } from './real/busy'
import { floodMat, uFlood } from './real/materials'
import { along, state, tiles, type Edge } from './real/tiles'
import { shut, swell } from './shut'

// What a trouble of the city looks like (world/trouble.py): brown water over the street, and a fire engine before the market. The smoke is in Effects.tsx, the packed trains are in real/busy.ts, the dark houses in weather.ts.
/** How far the water reaches at most, in metres. */
export const POOL = 85
const at = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }
/** The trouble of this kind that is closest to the viewer and not further away than `far`. */
export function woe(kind: Woe['kind'], far: number): Woe | undefined { let best: Woe | undefined, d = far; const t = now(); for (const w of world.troubles.values()) { if (w.kind !== kind || t >= w.until) continue; const k = Math.hypot(w.x - aim.x, w.z - aim.z); if (k < d) { d = k; best = w } } return best }
/** Flat water in rings, so that its edge can lie softly on the ground. */
function pool() {
  const N = 48, R = [0, .35, .6, .8, 1], p: number[] = [], u: number[] = [], i: number[] = []; for (const r of R) for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2; p.push(Math.cos(a) * r * POOL, 0, Math.sin(a) * r * POOL); u.push(r, 0) }
  for (let r = 0; r < R.length - 1; r++) for (let k = 0; k < N; k++) { const a = r * N + k, b = r * N + (k + 1) % N; if (r) i.push(a, b, a + N); i.push(b, b + N, a + N) }
  const g = new THREE.BufferGeometry(), n = p.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [0, 1, 0]).flat(), 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aK', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4)); g.setIndex(i); return g
}
/** Where the engine stops: at the left side of the widest road close by. */
export function kerb(x: number, z: number) {
  let best: Edge | null = null, s = 0, v = 0; for (const t of tiles.values()) { if (Math.abs(t.x - x) > 400 || Math.abs(t.z - z) > 400) continue; for (const e of t.edges) { if (e.c > 5 || e.w < 2.4 || e.L < 14 || e.lift) continue; for (let d = 6; d < e.L - 5; d += 6) { along(e, d, at); const far = Math.hypot(at.x - x, at.z - z), k = Math.min(e.w, 7) * 3 - far; if (far < 90 && far > 9 && (!best || k > v)) { best = e; s = d; v = k } } } }
  if (!best) return null; along(best, s, at); const off = Math.max(0, best.w - (best.w >= 3.5 ? 2.8 : 1.4)); return { x: at.x + at.dz * off, z: at.z - at.dx * off, y: at.y, turn: Math.atan2(at.dx, at.dz) }
}
export function Woes() {
  const o = useMemo(() => { const g = new THREE.Group(), water = new THREE.Mesh(pool(), floodMat), red = new THREE.Mesh(new THREE.BufferGeometry(), lacquerMat); water.renderOrder = -5; water.visible = red.visible = false; red.castShadow = true; red.layers.enable(CASTS); red.layers.enable(MIRRORED); water.onBeforeRender = () => { state.water = 3 }; g.add(water, red); return { g, water, red, id: '', seen: -1, look: 0, asked: false, at: null as ReturnType<typeof kerb> } }, [])
  useEffect(() => () => { o.water.geometry.dispose(); o.red.geometry.dispose(); shut.list = []; shut.key = '' }, [o])
  useFrame((_, dt) => {
    const t = now(); let line = ''; for (const w of world.troubles.values()) if (w.kind === 'local' && t < w.until) line += w.line; jam.lines = line
    const f = woe('flood', 1500), k = f ? swell(t, f.at, f.until) : 0; uFlood.value = k; o.water.visible = k > .01; if (f) o.water.position.set(f.x, .05 + .17 * k, f.z)
    const b = woe('fire', 700); if (b && !o.asked) { o.asked = true; import('./inside/engine').then(m => { o.red.geometry = m.engine() }, () => { o.asked = false }) } if (!b) { o.red.visible = false; o.id = '' } else if ((o.look -= dt) < 0 && (o.id !== b.id || o.seen !== state.version && !o.at)) { o.look = 1; o.id = b.id; o.seen = state.version; o.at = kerb(b.x, b.z); if (o.at) { o.red.position.set(o.at.x, o.at.y + .07, o.at.z); o.red.rotation.y = o.at.turn } } if (b) o.red.visible = !!o.at
    const key = (f && k > .25 ? f.id : '') + (b && o.at ? '+' + b.id : ''); if (key !== shut.key) { shut.key = key; shut.list = [...f && k > .25 ? [{ x: f.x, z: f.z, r: POOL * .7 }] : [], ...b && o.at ? [{ x: o.at.x, z: o.at.z, r: 5 }] : []] }
    // Its lamps turn, red and blue, softly enough for everybody.
    heard.beacon = b && o.at ? { x: o.at.x, y: o.at.y + 2.6, z: o.at.z, turn: o.at.turn, k: uTime.value } : null
  })
  return get().level ? <primitive object={o.g} /> : null
}
/** Does water stand in the street here, deep enough to splash? */
export const flooded = (x: number, z: number) => { if (uFlood.value < .2) return false; const f = woe('flood', 1500); return !!f && Math.hypot(f.x - x, f.z - z) < POOL * .8 * uFlood.value }
