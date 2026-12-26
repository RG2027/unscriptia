import * as THREE from 'three'
import type { Layout } from '../../net'
import { lacquerMat, Parts, seeded, solidMat } from '../geo'
import { inside, stationsNear } from '../rails'
import { taken } from './landmarks'
import { along, roofAt, state, tiles, type Edge } from './tiles'

// What stands at the kerb: motorbikes in rows, cars, hand carts and crates. Light shapes, always at the same spots, never on a path, in a road or in a house.
const N = '#1b1c20', W = '#ffffff', G = '#33424a'
type Q3 = [number, number, number]; const ACROSS: Q3 = [0, 0, Math.PI / 2]
/** Both have a dark patch under them in place of a real shadow. */
const under = (k: Parts, w: number, d: number) => k.paint(-w / 2, w / 2, -d / 2, d / 2, '#3d3b36', .012)
function bike() {
  const k = new Parts(31); under(k, .34, 1.8); for (const z of [.64, -.6]) k.cyl(.27, .27, .07, '#17181a', [0, .28, z], ACROSS, 9)
  k.slab(.16, .26, .42, '#6b6f72', [0, .44, .02]); k.slab(.2, .2, .46, W, [0, .84, .22], [-.14, 0, 0]); k.slab(.2, .07, .74, N, [0, .83, -.38], [.08, 0, 0]); k.slab(.17, .15, .5, W, [0, .72, -.52], [.2, 0, 0]); k.slab(.05, .74, .05, '#b9bdbf', [0, .62, .56], [-.36, 0, 0]); k.slab(.6, .03, .03, N, [0, 1.06, .42]); k.slab(.15, .17, .1, '#f1ecdb', [0, .92, .54]); return k
}
/** The scooter of half the city: a shield before the knees, a floor, a round back. */
function moped() {
  const k = new Parts(33); under(k, .4, 1.65); for (const z of [.6, -.52]) k.cyl(.22, .22, .09, '#17181a', [0, .23, z], ACROSS, 9)
  k.slab(.42, .62, .07, W, [0, .66, .42], [-.28, 0, 0]); k.slab(.26, .14, .4, W, [0, .5, .6]); k.slab(.34, .07, .5, '#4a4d50', [0, .32, .12]); k.slab(.36, .34, .72, W, [0, .56, -.44], [.08, 0, 0]); k.slab(.28, .09, .72, N, [0, .79, -.38], [.03, 0, 0]); k.slab(.3, .16, .14, W, [0, 1, .34]); k.slab(.62, .035, .035, N, [0, 1.06, .32]); k.slab(.16, .1, .03, '#f6f1e0', [0, 1, .425]); return k
}
/** A small car from boxes with slanted ends: enough from five steps away. */
function hatch() {
  const k = new Parts(32), R: [number, number, number] = [0, 0, Math.PI / 2], ring = (pts: [number, number][], w0: number, w1: number, y0: number, color: string, top: string | null = null) => {
    const g = new THREE.BufferGeometry(), p: number[] = [], ymax = Math.max(...pts.map(q => q[1])), wide = (y: number) => w0 + (w1 - w0) * (y - y0) / (ymax - y0 || 1), n = pts.length; for (let i = 0; i < n; i++) { const [z0, a] = pts[i], [z1, b] = pts[(i + 1) % n], A = wide(a), B = wide(b); p.push(-A, a, z0, B, b, z1, A, a, z0, -A, a, z0, -B, b, z1, B, b, z1) } for (const s of [1, -1]) for (let i = 1; i < n - 1; i++) { const t = [pts[0], pts[i], pts[i + 1]]; if (s < 0) t.reverse(); for (const [z, y] of t) p.push(s * wide(y), y, z) }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); k.add(g, top ?? color, {}, 'solid', .1) }
  ring([[1.86, .3], [-1.84, .3], [-1.9, .62], [-1.82, .92], [.95, .94], [1.78, .76], [1.92, .5]], .78, .82, .3, W); ring([[1.0, .93], [-1.62, .92], [-1.36, 1.36], [-.95, 1.42], [.1, 1.42]], .78, .6, .92, G); ring([[.12, 1.415], [-1.3, 1.37], [-1.2, 1.46], [-.05, 1.47]], .62, .58, 1.37, W)
  for (const s of [-1, 1]) { for (const z of [1.2, -1.2]) { k.cyl(.3, .3, .18, '#17181a', [s * .74, .3, z], R, 9); k.cyl(.17, .17, .02, '#a5a7a8', [s * .84, .3, z], R, 6) } k.slab(.3, .13, .06, '#f1ecdb', [s * .55, .66, 1.86]); k.slab(.14, .22, .06, '#a83226', [s * .68, .78, -1.86]); k.slab(.03, .5, .05, W, [s * .71, 1.17, -.42]) } k.slab(1.5, .14, .06, N, [0, .42, 1.92]); k.slab(1.5, .14, .06, N, [0, .42, -1.88]); k.slab(.42, .1, .03, '#e9e6da', [0, .52, 1.955]); return k
}
/** A hand cart under a cloth: fruit on two, coconuts on one, vegetables on the last. */
function barrow(kind: number) {
  const k = new Parts(40 + kind), R: [number, number, number] = [0, 0, Math.PI / 2], cloth = ['#2f6f9a', '#c9702c', '#3f7f56', '#8d3b46'][kind], goods = [['#e08a2c', '#d8a23a'], ['#b8372c', '#d9c04a'], ['#6f9a3c', '#8fae4c'], ['#7a4f8a', '#cc4433']][kind], r = seeded(kind + 3)
  k.slab(1.9, .1, 1.05, '#8d6a48', [0, .82, 0]); k.slab(1.9, .16, .05, '#a07a52', [0, .92, .52]); for (const x of [-.62, .62]) for (const z of [-.5, .5]) k.cyl(.3, .3, .05, '#2b2a28', [x, .3, z], R, 8); for (const x of [-.85, .85]) k.slab(.05, 1.5, .05, '#6b5238', [x, 1.55, -.45]); k.slab(2.3, .04, 1.7, cloth, [0, 2.3, 0], [.12, 0, 0]); k.slab(2.3, .2, .03, cloth, [0, 2.1, .84])
  for (let i = 0; i < 6; i++) { const x = -.72 + (i % 3) * .72, z = i < 3 ? -.22 : .26; k.add(new THREE.ConeGeometry(.33, .3, 6), goods[i % 2], { p: [x, 1.02, z], r: [0, r() * 3, 0] }) } k.slab(.3, .3, .3, '#c9a24a', [1.2, .15, .35]); return k
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), at = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }, C = new THREE.Color()
const PAINT = ['#8d1f26', '#1f2226', '#24344f', '#c9cac8', '#6b7074', '#17181b', '#9aa0a3', '#2f4b43', '#e4e2da'], CARS = ['#e8e6e0', '#c8cbcd', '#8b9094', '#e8e6e0', '#3b4046', '#7d2028', '#2c456b', '#bfae92']
export class Parked {
  group = new THREE.Group(); private sets: THREE.InstancedMesh[]; private at = new THREE.Vector3(1e9, 0, 0); private seen = -1; private when = 0; private reach: number
  constructor(private l: Layout, level: string) {
    this.reach = { high: 150, medium: 100, low: 55 }[level] ?? 100; const cap = [130, 60, 12, 12, 12, 12, 130]
    this.sets = [bike(), hatch(), barrow(0), barrow(1), barrow(2), barrow(3), moped()].map((k, i) => { const o = new THREE.InstancedMesh(k.merged('solid')!, i < 2 || i > 5 ? lacquerMat : solidMat, cap[i]); o.castShadow = i > 0 && i < 6; o.receiveShadow = true; o.frustumCulled = false; o.count = 0; if (i < 2 || i > 5) o.setColorAt(0, C.set(W)); this.group.add(o); return o })
  }
  update(x: number, z: number, clean: (x: number, z: number) => boolean) {
    const t = performance.now(); if (Math.hypot(x - this.at.x, z - this.at.z) < 22 && (this.seen === state.version || t - this.when < 700)) return
    this.at.set(Math.round(x), 0, Math.round(z)); this.seen = state.version; this.when = t; this.group.position.copy(this.at); const R = this.reach, n = this.sets.map(() => 0), roads: Edge[] = [], ways = new Map<string, number[]>(), cell = (a: number, b: number) => Math.floor(a / 8) + ':' + Math.floor(b / 8)
    for (const q of tiles.values()) if (Math.abs(q.x - x) < 250 + R && Math.abs(q.z - z) < 250 + R) for (const e of q.edges) { along(e, e.L / 2, at); if (Math.hypot(at.x - x, at.z - z) > R + e.L / 2) continue; if (e.c <= 5 && !e.lift && !e.y) roads.push(e); for (let d = 0; ; d += 2.5) { along(e, Math.min(d, e.L), at); const k = cell(at.x, at.z); let w = ways.get(k); if (!w) ways.set(k, w = []); w.push(at.x, at.z, e.c >= 6 ? 1.5 : e.w); if (d >= e.L) break } }
    // The places of the neighbourhood stay free: doors, stalls, benches.
    const keep: [number, number, number][] = []; for (const p of Object.values(this.l.places)) if (p.style === 'stall' && Math.abs(p.x - x) < R + 9 && Math.abs(p.z - z) < R + 9) keep.push([p.x + Math.sin(p.face) * 1.5, p.z + Math.cos(p.face) * 1.5, 5]); for (const h of [...this.l.homes, ...this.l.plots, ...this.l.nooks]) if (Math.abs(h.x - x) < R + 9 && Math.abs(h.z - z) < R + 9) keep.push([h.door[0], h.door[1], 3]); for (const [a, b] of this.l.seats as number[][]) if (Math.abs(a - x) < R && Math.abs(b - z) < R) keep.push([a, b, 2.2])
    const free = (a: number, b: number, r: number) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const w = ways.get(cell(a + i * 8, b + j * 8)); if (w) for (let k = 0; k < w.length; k += 3) if (Math.hypot(w[k] - a, w[k + 1] - b) < w[k + 2] + r) return false } return roofAt(a, b) === 0 }
    for (const e of roads) {
      along(e, 0, at); const seed = Math.abs(Math.round((at.x + (tiles.get(e.tile)?.x ?? 0)) * 7 + at.z * 13)) % 99991, r = seeded(seed + 1)
      for (const side of [1, -1]) for (let d = 5 + r() * 4; d < e.L - 5;) {
        const q = r(), kind = q < (e.c < 4 ? .5 : .42) ? 0 : q < (e.c < 3 ? .53 : .66) ? 1 : q < .7 ? 2 : -1, many = kind === 0 ? 2 + Math.floor(r() * 7) : 1, step = kind === 0 ? .78 : 5, tone = r(), lean = (r() - .5) * .3
        if (kind < 0) { d += 6 + r() * 16; continue }
        for (let i = 0; i < many && d < e.L - 4; i++, d += step) {
          const wob = r(), paint = r(); along(e, d, at); const off = (e.w + (kind === 0 ? 1.35 : kind === 1 ? 1.25 : 1.3)) * side, a = at.x + at.dz * off, b = at.z - at.dx * off; if (Math.hypot(a - x, b - z) > R) continue
          const ux = at.dx, uz = at.dz, ok = kind === 1 ? free(a, b, .85) && free(a + ux * 1.8, b + uz * 1.8, .85) && free(a - ux * 1.8, b - uz * 1.8, .85) && !roofAt(a + uz * side, b - ux * side) : free(a, b, 1) && !roofAt(a + uz * side * 1.1, b - ux * side * 1.1)
          if (!ok || !clean(a, b) || taken(a, b) || keep.some(k => Math.hypot(k[0] - a, k[1] - b) < k[2]) || stationsNear(a, b, 14).some(f => { const [p, s] = f.in(a, b); return f.s.plats.some(g => inside(g, p, s)) || f.tracks.some(g => Math.abs(f.trackZ(p, g) - s) < 4) })) continue
          const set = kind === 2 ? 2 + Math.floor(tone * 3.99) : kind === 0 && paint > .45 ? 6 : kind, o = this.sets[set]; if (n[set] >= o.instanceMatrix.count) continue; const face = Math.atan2(ux, uz), turn = kind === 1 ? face + (side > 0 ? 0 : Math.PI) + (wob - .5) * .06 : kind === 0 ? face - side * Math.PI / 2 + lean + (wob - .5) * .16 + (wob < .06 ? Math.PI : 0) : face - side * Math.PI / 2
          o.setMatrixAt(n[set], M.compose(P.set(a - this.at.x, .02, b - this.at.z), Q.setFromEuler(EU.set(0, turn, kind === 0 ? -.13 : 0, 'YXZ')), S)); if (kind < 2) o.setColorAt(n[set], C.set(kind ? CARS[Math.floor(paint * 7.99)] : PAINT[Math.floor(paint * 97) % 9])); n[set]++
        } d += kind === 0 ? 2.5 + r() * 9 : 1 + r() * 8
      }
    }
    this.sets.forEach((o, i) => { o.count = n[i]; o.visible = n[i] > 0; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true })
  }
  dispose() { for (const o of this.sets) { o.geometry.dispose(); o.dispose() } }
}
