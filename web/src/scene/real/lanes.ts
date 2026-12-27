import { MARK } from '../road'
import type { Agent } from '../../net'
import type { Way } from './busways'

// The strips of road that buses drive on, and the ways of those who ride now. Whatever stands at the kerb keeps out of them (street.ts). No three.js here.
const FOOT = 1.4
/** How far to the left of the middle of its road a bus drives. */
export const busSide = (half: number) => { const hw = half >= 3.5 ? half - FOOT : half; return Math.max(.6, Math.min(hw - 1.45, hw * .6)) }
const G = 24, key = (a: number, b: number) => (a + 9000) * 20000 + b + 9000
class Strips {
  private grid = new Map<number, number[]>(); private had = new Set<string>(); constructor(readonly id: string) {}
  add(ax: number, az: number, bx: number, bz: number, half: number) {
    const k = [ax, az, bx, bz].map(v => Math.round(v * 2)).join(); if (this.had.has(k)) return; this.had.add(k); const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / G)), seen = new Set<number>()
    for (let i = 0; i <= n; i++) for (const u of [-3, 3]) for (const v of [-3, 3]) { const c = key(Math.floor((ax + (bx - ax) * i / n + u) / G), Math.floor((az + (bz - az) * i / n + v) / G)); if (seen.has(c)) continue; seen.add(c); const q = this.grid.get(c); if (q) q.push(ax, az, bx - ax, bz - az, half); else this.grid.set(c, [ax, az, bx - ax, bz - az, half]) }
  }
  hit(x: number, z: number, r: number) { const q = this.grid.get(key(Math.floor(x / G), Math.floor(z / G))); if (!q) return false; for (let i = 0; i < q.length; i += 5) { const dx = q[i + 2], dz = q[i + 3], k = Math.max(0, Math.min(1, ((x - q[i]) * dx + (z - q[i + 1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(q[i] + dx * k - x, q[i + 1] + dz * k - z) < q[i + 4] + r) return true } return false }
}
let routes = new Strips(''), rides = new Strips('')
export const lanes = {
  /** Changes whenever other strips are kept free. */
  id: '', version: 0,
  /** All bus routes that are loaded. */
  buses(ways: Iterable<Way>, version: number) {
    if (routes.id === '' + version) return; routes = new Strips('' + version)
    for (const w of ways) for (const q of w.parts) for (let i = 1; i < q.x.length; i++) { const dx = q.x[i] - q.x[i - 1], dz = q.z[i] - q.z[i - 1], L = Math.hypot(dx, dz); if (L < .05) continue; const o = busSide(q.half[i - 1]) / L; routes.add(q.x[i - 1] + dz * o, q.z[i - 1] - dx * o, q.x[i] + dz * o, q.z[i] - dx * o, 1.3) }
    lanes.id = routes.id + '/' + rides.id; lanes.version++
  },
  /** The ways of those who ride within 600 m. */
  rides(who: Iterable<Agent>, x: number, z: number) {
    const on = [...who].filter(a => a.act.by && a.act.by !== 'ambulance' && a.act.path?.some(p => Math.hypot(p[0] - x, p[1] - z) < 600)), id = on.map(a => MARK + a.id + Math.round(a.act.t0)).sort().join(); if (id === rides.id) return
    rides = new Strips(id); for (const a of on) { const P = [...a.act.lead ?? [], ...a.act.path!]; for (let i = 1; i < P.length; i++) rides.add(P[i - 1][0], P[i - 1][1], P[i][0], P[i][1], a.act.by === 'bus' ? 1.3 : a.act.by === 'bike' ? .45 : .85) } lanes.id = routes.id + '/' + rides.id
  },
  /** Is it on the strip of a bus route? */
  routed: (x: number, z: number, r: number) => routes.hit(x, z, r),
  /** Would something of this radius stand in the way? */
  taken: (x: number, z: number, r: number) => routes.hit(x, z, r) || rides.hit(x, z, r),
}
