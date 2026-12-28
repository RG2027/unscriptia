import * as THREE from 'three'
import { Parts, solidMat } from '../geo'
import { many } from './far'
import { LINES } from './powerdata'
import { rod } from './rod'
import { arms, KINDS, type Mast, net, type Span } from './pylons'

// The high voltage lines: masts of steel angles with their arms and insulators, and the wires that hang between them. Where they stand is real (tools/city/power.py). Three shapes are drawn as often as needed, the wires as lines, and nothing is worked out while one stands still.
const STEEL = '#a3aaad', W = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler()
const beam = (k: Parts, a: number[], b: number[], t: number) => rod(k, a, b, t, STEEL)
/** fine: with every brace, for those close by. */
function mast(kind: number, fine: boolean) {
  const k = new Parts(41 + kind, true), K = KINDS[kind], { h, foot, waist, low } = K, half = (y: number) => y < low ? foot + (waist - foot) * y / low : y < h * .93 ? waist : waist * .3, t = h * (fine ? .0052 : .007)
  const Y = [0]; while (Y[Y.length - 1] < low - 1) Y.push(Math.min(low, Y[Y.length - 1] + Math.max(half(Y[Y.length - 1]) * (fine ? 1.9 : 3.4), 2.2))); const step = (h * .93 - low) / (fine ? 7 : 3); for (let y = low + step; y < h * .94; y += step) Y.push(y); Y.push(h)
  const C = (y: number, i: number): number[] => { const q = half(y) , a = [[1, 1], [-1, 1], [-1, -1], [1, -1]][i % 4]; return [a[0] * q, y, a[1] * q] }
  for (let j = 1; j < Y.length; j++) for (let i = 0; i < 4; i++) { const a = Y[j - 1], b = Y[j]; beam(k, C(a, i), C(b, i), t * (a < low ? 1.25 : 1)); if (b < h) beam(k, C(b, i), C(b, i + 1), t * .7); beam(k, C(a, i), C(b, i + 1), t * .62); if (fine) beam(k, C(a, i + 1), C(b, i), t * .62) }
  for (const a of arms(kind)) { const e = Math.sign(a.x), y = a.y, x = Math.abs(a.x) + .15, q = half(y), rise = K.rise; for (const z of [-1, 1]) { beam(k, [e * q, y, z * q], [e * x, y, 0], t * .8); beam(k, [e * q, y + rise, z * q], [e * x, y + .1, 0], t * .7); if (fine) for (const f of [.3, .6]) { const X = q + (x - q) * f, w = q * (1 - f); beam(k, [e * X, y, z * w], [e * X, y + rise * (1 - f), z * w], t * .5); beam(k, [e * X, y, -w], [e * X, y, w], t * .5) } }
    const n = fine ? 7 : 1; for (let i = 0; i < n; i++) k.cyl(.13, .15, fine ? .1 : a.hang, '#6b3a2c', [a.x, y - (fine ? .3 + i * (a.hang - .4) / n : a.hang / 2), 0], undefined, fine ? 7 : 4) }
  for (let i = 0; i < 4; i++) { const c = C(0, i); k.slab(1.1, .7, 1.1, '#a59c8e', [c[0], .25, c[2]]) } if (fine) { k.slab(.7, .5, .04, '#e8c23a', [0, 2.6, half(2.6) + .06]); k.slab(.46, .3, .05, '#b8322a', [0, 2.6, half(2.6) + .07]); for (const y of [3.4, 3.7, 4]) for (let i = 0; i < 4; i++) beam(k, C(y, i).map((v, j) => j === 1 ? v : v * 1.14), C(y, i + 1).map((v, j) => j === 1 ? v : v * 1.14), .03) }
  return k.merged('solid')!
}
const wire = new THREE.LineBasicMaterial({ color: '#3d4146', transparent: true, opacity: .85 }), M = new THREE.Matrix4(), S = new THREE.Vector3(1, 1, 1)
export class Power {
  group = new THREE.Group(); private sets: THREE.InstancedMesh[] = []; private lines = new THREE.LineSegments(new THREE.BufferGeometry(), wire); private at = [1e9, 1e9]; private all: { masts: Mast[]; spans: Span[] } | null = null; private fine: number
  constructor(level: string) { this.fine = { high: 420, medium: 260, low: 0 }[level] ?? 260; this.lines.frustumCulled = false }
  update(x: number, z: number, reach: number) {
    if (Math.hypot(x - this.at[0], z - this.at[1]) < 40) return; this.at = [x, z]; const L = this.all ??= net(LINES), R = reach + 160, near = L.masts.filter(m => Math.abs(m.x - x) < R && Math.abs(m.z - z) < R && Math.hypot(m.x - x, m.z - z) < R)
    this.group.visible = near.length > 0; if (!near.length) return; const X = Math.round(x), Z = Math.round(z); this.group.position.set(X, 0, Z)
    if (!this.sets.length) { for (let i = 0; i < KINDS.length * 2; i++) { const o = new THREE.InstancedMesh(mast(i >> 1, i % 2 === 0), many(solidMat), i % 2 ? 70 : 26); o.castShadow = i % 2 === 0; o.receiveShadow = false; o.frustumCulled = false; this.sets.push(o); this.group.add(o) } this.group.add(this.lines) }
    const n = this.sets.map(() => 0); near.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); for (const m of near) { let s = m.kind * 2 + (Math.hypot(m.x - x, m.z - z) < this.fine ? 0 : 1); if (n[s] >= this.sets[s].instanceMatrix.count) s = m.kind * 2 + 1; if (n[s] >= this.sets[s].instanceMatrix.count) continue; this.sets[s].setMatrixAt(n[s]++, M.compose(W.set(m.x - X, 0, m.z - Z), Q.setFromEuler(E.set(0, m.turn, 0)), S)) }
    this.sets.forEach((o, i) => { o.count = n[i]; o.visible = n[i] > 0; o.instanceMatrix.needsUpdate = true })
    const have = new Set(near), p: number[] = []; for (const s of L.spans) if (have.has(s.a) || have.has(s.b)) for (const w of s.wires()) { const [ax, ay, az, bx, by, bz, sag] = w, N = 10; let q = [ax - X, ay, az - Z]; for (let i = 1; i <= N; i++) { const t = i / N, r = [ax + (bx - ax) * t - X, ay + (by - ay) * t - sag * 4 * t * (1 - t), az + (bz - az) * t - Z]; p.push(...q, ...r); q = r } }
    this.lines.geometry.dispose(); this.lines.geometry = new THREE.BufferGeometry(); this.lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  }
  dispose() { for (const o of this.sets) { o.geometry.dispose(); o.dispose() } this.lines.geometry.dispose() }
}
