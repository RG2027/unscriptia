import * as THREE from 'three'
import { lacquerMat, Parts } from '../geo'
import { many } from './far'
import type { Street } from './street'

// What stands at the kerb: motorbikes in rows and cars. Light shapes.
const N = '#1b1c20', W = '#ffffff', G = '#33424a'
type Q3 = [number, number, number]; const ACROSS: Q3 = [0, 0, Math.PI / 2]
/** Both have a dark patch under them in place of a real shadow. */
const under = (k: Parts, w: number, d: number) => k.paint(-w / 2, w / 2, -d / 2, d / 2, '#3d3b36', .012)
export function bike() {
  const k = new Parts(31); under(k, .34, 1.8); for (const z of [.64, -.6]) k.cyl(.27, .27, .07, '#17181a', [0, .28, z], ACROSS, 9)
  k.slab(.16, .26, .42, '#6b6f72', [0, .44, .02]); k.slab(.2, .2, .46, W, [0, .84, .22], [-.14, 0, 0]); k.slab(.2, .07, .74, N, [0, .83, -.38], [.08, 0, 0]); k.slab(.17, .15, .5, W, [0, .72, -.52], [.2, 0, 0]); k.slab(.05, .74, .05, '#b9bdbf', [0, .62, .56], [-.36, 0, 0]); k.slab(.6, .03, .03, N, [0, 1.06, .42]); k.slab(.15, .17, .1, '#f1ecdb', [0, .92, .54]); return k
}
/** The scooter of half the city: a shield before the knees, a floor, a round back. */
export function moped() {
  const k = new Parts(33); under(k, .4, 1.65); for (const z of [.6, -.52]) k.cyl(.22, .22, .09, '#17181a', [0, .23, z], ACROSS, 9)
  k.slab(.42, .62, .07, W, [0, .66, .42], [-.28, 0, 0]); k.slab(.26, .14, .4, W, [0, .5, .6]); k.slab(.34, .07, .5, '#4a4d50', [0, .32, .12]); k.slab(.36, .34, .72, W, [0, .56, -.44], [.08, 0, 0]); k.slab(.28, .09, .72, N, [0, .79, -.38], [.03, 0, 0]); k.slab(.3, .16, .14, W, [0, 1, .34]); k.slab(.62, .035, .035, N, [0, 1.06, .32]); k.slab(.16, .1, .03, '#f6f1e0', [0, 1, .425]); return k
}
/** A small car from boxes with slanted ends: enough from five steps away. */
export function hatch() {
  const k = new Parts(32), R: [number, number, number] = [0, 0, Math.PI / 2], ring = (pts: [number, number][], w0: number, w1: number, y0: number, color: string, top: string | null = null) => {
    const g = new THREE.BufferGeometry(), p: number[] = [], ymax = Math.max(...pts.map(q => q[1])), wide = (y: number) => w0 + (w1 - w0) * (y - y0) / (ymax - y0 || 1), n = pts.length; for (let i = 0; i < n; i++) { const [z0, a] = pts[i], [z1, b] = pts[(i + 1) % n], A = wide(a), B = wide(b); p.push(-A, a, z0, B, b, z1, A, a, z0, -A, a, z0, -B, b, z1, B, b, z1) } for (const s of [1, -1]) for (let i = 1; i < n - 1; i++) { const t = [pts[0], pts[i], pts[i + 1]]; if (s < 0) t.reverse(); for (const [z, y] of t) p.push(s * wide(y), y, z) }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); k.add(g, top ?? color, {}, 'solid', .1) }
  ring([[1.86, .3], [-1.84, .3], [-1.9, .62], [-1.82, .92], [.95, .94], [1.78, .76], [1.92, .5]], .78, .82, .3, W); ring([[1.0, .93], [-1.62, .92], [-1.36, 1.36], [-.95, 1.42], [.1, 1.42]], .78, .6, .92, G); ring([[.12, 1.415], [-1.3, 1.37], [-1.2, 1.46], [-.05, 1.47]], .62, .58, 1.37, W)
  for (const s of [-1, 1]) { for (const z of [1.2, -1.2]) { k.cyl(.3, .3, .18, '#17181a', [s * .74, .3, z], R, 9); k.cyl(.17, .17, .02, '#a5a7a8', [s * .84, .3, z], R, 6) } k.slab(.3, .13, .06, '#f1ecdb', [s * .55, .66, 1.86]); k.slab(.14, .22, .06, '#a83226', [s * .68, .78, -1.86]); k.slab(.03, .5, .05, W, [s * .71, 1.17, -.42]) } k.slab(1.5, .14, .06, N, [0, .42, 1.92]); k.slab(1.5, .14, .06, N, [0, .42, -1.88]); k.slab(.42, .1, .03, '#e9e6da', [0, .52, 1.955]); return k
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color()
const PAINT = ['#8d1f26', '#1f2226', '#24344f', '#c9cac8', '#6b7074', '#17181b', '#9aa0a3', '#2f4b43', '#e4e2da'], CARS = ['#e8e6e0', '#c8cbcd', '#8b9094', '#e8e6e0', '#3b4046', '#7d2028', '#2c456b', '#bfae92']
/** The bikes and cars among what stands at the kerb (kerb.ts, street.ts). */
export class Parked {
  group = new THREE.Group(); private sets: THREE.InstancedMesh[]; private seen = 0; private reach: number
  constructor(level: string) {
    this.reach = { max: 200, high: 150, medium: 100, low: 55, ultra: 32 }[level] ?? 100; const cap = level === 'max' ? [230, 95, 230] : [150, 60, 150]
    this.sets = [bike(), hatch(), moped()].map((k, i) => { const o = new THREE.InstancedMesh(k.merged('solid')!, many(lacquerMat, true), cap[i]); o.castShadow = i === 1; o.receiveShadow = true; o.frustumCulled = false; o.count = 0; o.setColorAt(0, C.set(W)); this.group.add(o); return o })
  }
  update(street: Street, x: number, z: number) {
    if (this.seen === street.version) return; this.seen = street.version; const n = [0, 0, 0], q = street.parked; this.group.position.set(Math.round(x), 0, Math.round(z)); const { x: ax, z: az } = this.group.position
    for (let i = 0; i < q.length; i += 5) { const kind = q[i], a = q[i + 1], b = q[i + 2], luck = q[i + 4]; if (kind > 1 || Math.hypot(a - x, b - z) > this.reach) continue; const set = kind ? 1 : (luck * 53) % 1 > .45 ? 2 : 0, o = this.sets[set]; if (n[set] >= o.instanceMatrix.count) continue
      o.setMatrixAt(n[set], M.compose(P.set(a - ax, .02, b - az), Q.setFromEuler(EU.set(0, q[i + 3], kind ? 0 : -.13, 'YXZ')), S)); o.setColorAt(n[set]++, C.set(kind ? CARS[Math.floor(luck * 7.99)] : PAINT[Math.floor(luck * 97) % 9])) }
    this.sets.forEach((o, i) => { o.count = n[i]; o.visible = n[i] > 0; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true })
  }
  dispose() { for (const o of this.sets) { o.geometry.dispose(); o.dispose() } }
}
