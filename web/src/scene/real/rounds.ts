import { lines, STAIR, frameOf, type Frame } from '../rails'
import { Parts } from '../geo'
import * as THREE from 'three'
import { route } from './rites'
import { barred } from './street'
import { along, roofAt, tiles, wetAt, type Edge } from './tiles'

// What everybody who goes from door to door needs: a bicycle, stretches of street to ride along, and free ground beside a station. Used by the dabbawalas and by the men of the early morning.
const PI = Math.PI
/** A heavy black bicycle with a carrier, as every tradesman rides it. What it carries is hung on by the caller. */
export function bicycle(seed: number) {
  const k = new Parts(seed), N = '#1b1c20', rod = (a: [number, number, number], b: [number, number, number], r = .014, c = N) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); k.cyl(r, r, L, c, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [q.x, q.y, q.z], 6) }
  for (const z of [-.56, .56]) { k.add(new THREE.TorusGeometry(.33, .02, 6, 22), '#17181b', { p: [0, .35, z], r: [0, PI / 2, 0] }); k.add(new THREE.TorusGeometry(.305, .008, 4, 22), '#b9bfc2', { p: [0, .35, z], r: [0, PI / 2, 0] }); for (let i = 0; i < 6; i++) k.slab(.006, .6, .006, '#a9afb2', [0, .35, z], [i * PI / 6, 0, 0]); k.cyl(.03, .03, .09, '#8b8f92', [0, .35, z], [0, 0, PI / 2], 7) }
  rod([0, .35, -.56], [0, .84, -.24]); rod([0, .3, -.06], [0, .92, -.26]); rod([0, .82, -.22], [0, .86, .36]); rod([0, .3, -.06], [0, .8, .38]); rod([0, .35, -.56], [0, .3, -.06]); rod([0, .35, .56], [0, 1.02, .34]); rod([-.28, 1.05, .28], [.28, 1.05, .28], .013, '#9aa0a3'); for (const s of [-1, 1]) { rod([s * .28, 1.05, .28], [s * .27, 1.04, .14], .017, '#17181b'); rod([s * .05, .35, -.56], [s * .1, .78, -.62], .009); k.slab(.07, .02, .05, '#3a2f2a', [s * .1, .3 - s * .13, -.06 + s * .05]) }
  k.box(.19, .07, .27, '#3a2a20', [0, .96, -.27], undefined, .03); k.slab(.24, .02, .44, '#4a4c50', [0, .79, -.62]); k.cyl(.05, .05, .06, '#fff0c8', [0, .94, .44], [PI / 2, 0, 0], 8); k.slab(.05, .05, .02, '#b8322a', [0, .7, -.86]); return k
}
export type Tour = { way: [number, number, number][]; L: number; n: number }
const at = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }, FOOT = 1.4
export const frameAt = (area: string, corr: string): Frame | null => { for (const s of lines?.stations ?? []) { const f = frameOf(s); if (f.area === area && f.key[0] === corr) return f } return null }
/** Is a piece of ground free of houses, roads and water? roads: x, z and half the width, again and again. */
const clear = (x: number, z: number, roads: number[]) => { for (let a = -5; a <= 5; a += 2.5) for (let b = -2.3; b <= 4.8; b += 2.3) if (roofAt(x + a, z + b) > 0 || wetAt(x + a, z + b)) return false; for (let i = 0; i < roads.length; i += 3) if (Math.hypot(Math.max(0, Math.abs(roads[i] - x) - 5), Math.max(0, z - 2.6 - roads[i + 1], roads[i + 1] - z - 4.7)) < roads[i + 2] + .2) return false; return ![-4.6, 0, 4.6].some(a => [-2, 1.2, 4.4].some(b => barred(x + a, z + b, .6))) }
/** Free ground beside the stations, looked for once and kept. */
export class Grounds {
  readonly found = new Map<string, [number, number] | null>()
  private search: { area: string; k: number; roads: number[] } | null = null
  /** Where they sort: the free ground nearest to the foot of the stairs, looked for bit by bit. The sources name the station, not the spot. */
  at(area: string, corr: string): [number, number] | null {
    const had = this.found.get(area); if (had !== undefined) return had; const f = frameAt(area, corr); if (!f?.s.bridge) return null; const b = f.s.bridge, [x, z] = f.out(b.x - STAIR - 4, b.z[0]), box = f.box
    if (this.search?.area !== area) { let ready = 0; const roads: number[] = []; for (const t of tiles.values()) { const a = Math.abs(t.x - x), c = Math.abs(t.z - z); if (a <= 250 && c <= 250) ready++; if (a > 430 || c > 430) continue; for (const e of t.edges) if (!e.lift && e.c < 6) for (let d = 0; d <= e.L; d += 3) { along(e, d, at); roads.push(at.x, at.z, e.w) } } if (!ready) return null; for (const r of lines?.sidings ?? []) if (Math.abs(r[0][0] - x) < 900 && Math.abs(r[0][1] - z) < 900) for (let i = 1; i < r.length; i++) { const [ax, az] = r[i - 1], [bx, bz] = r[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 3); for (let k = 0; k <= n; k++) roads.push(ax + (bx - ax) * k / n, az + (bz - az) * k / n, 2.4) } this.search = { area: area, k: 6, roads } }
    const S = this.search; for (let n = 0; n < 60; n++, S.k++) { if (S.k > 3600) { this.found.set(area, null); this.search = null; return null } const r = 2.6 * Math.sqrt(S.k), a = S.k * 2.39996, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r, [p, q] = f.in(X, Z); if (p > box[0] - 6 && p < box[1] + 6 && q > box[2] - 5 && q < box[3] + 5) continue; if (clear(X, Z, S.roads)) { this.found.set(area, [X, Z]); this.search = null; return [X, Z] } } return null
  }
  /** The streets that somebody takes with his bicycle, near the viewer. */
}
/** The stretches of street around the viewer that somebody rides along, always the same ones in the same place. */
export class Tours {
  tours: Tour[] = []; private seenAt = { x: 1e9, z: 0, t: 0 }
  constructor(private some: number) {}
  private idle = 0
  plan(x: number, z: number, t: number) {
    if (Math.hypot(x - this.seenAt.x, z - this.seenAt.z) < 60 && Math.abs(t - this.seenAt.t) < 25 && (this.tours.length || ++this.idle % 40)) return; this.seenAt = { x, z, t }; const list: { e: Edge; d: number }[] = []; for (const q of tiles.values()) if (Math.abs(q.x - x) < 330 && Math.abs(q.z - z) < 330) for (const e of q.edges) { if (e.lift || e.c < 2 || e.c > 5 || e.w < 2.4 || e.L < 25) continue; along(e, e.L / 2, at); const d = Math.hypot(at.x - x, at.z - z); if (d < 190 && Math.abs(Math.sin(at.x * 12.9898 + at.z * 78.233) * 43758.5453) % 1 < .3) list.push({ e, d }) }
    const used = new Set<Edge>(); this.tours = []; for (const { e } of list.sort((a, b) => a.d - b.d)) { if (this.tours.length >= 9 * this.some) break; if (used.has(e)) continue; const parts = route(e, 230), way: Tour['way'] = []; for (const p of parts) used.add(p.e); for (const { e: q, back } of parts) for (let d = 0; d < q.L; d += 2) { along(q, back ? q.L - d : d, at); const s = back ? -1 : 1, o = Math.max(.7, q.w >= 3.5 ? q.w - FOOT - .75 : q.w * .55), dx = at.dx * s, dz = at.dz * s; way.push([at.x + dz * o, at.z - dx * o, Math.atan2(dx, dz)]) } if (way.length > 20) { along(e, 0, at); this.tours.push({ way, L: way.length * 2, n: Math.floor(Math.abs(at.x * 3.1 + at.z * 7.7)) % 997 }) } }
  }
}
