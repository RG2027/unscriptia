import type { Layout } from '../net'
import { aboard, type Place, type Ride, type Seat } from './aboard'
import { fixture, play, score } from './match'
import { ARENAS, type Arena } from './real/arenalist'
import { chairs, edge, isStep, on, pieces, tiersOf } from './real/stands'
import { clock } from './road'

// A visit to a stadium. It is a ride that stays where it is: one takes a seat, looks round, changes the place, or walks over the grass.
/** The seat nearest to a direction from the middle of the field: which tier, and how far up in it. x, y, z from the middle, and the way one looks from it. */
export function seatAt(a: Arena, way: number, tier: number, share: number) {
  let best = { d: 1e9, x: 0, y: 0, z: 0, face: 0 }; for (const s of a.stands) { const T = tiersOf(s), t = T[Math.min(T.length - 1, tier < 0 ? T.length - 1 : tier)], row = Math.round((t.rows - 1) * share), k = t.k0 + (t.k1 - t.k0) * (row + .5) / t.rows; for (let i = 0; i < pieces(s); i++) { if (isStep(i)) continue; const [x, z] = on(s, i, .5, k), w = Math.atan2(x, z), d = Math.abs(Math.atan2(Math.sin(w - way), Math.cos(w - way))); if (d < best.d) best = { d, x, y: t.y0 + (t.y1 - t.y0) * row / t.rows, z, face: Math.atan2(-x, -z) } } } return best
}
function places(a: Arena): Place[] {
  const main = a.stands.reduce((p, q) => (q.a.length > p.a.length ? q : p)), [mx, mz] = on(main, pieces(main) >> 1, .5, 0), whole = main.closed || main.a.length > 110, long = a.turn, seat = (id: string, name: string, way: number, tier: number, share: number, tilt: number): Place => { const q = seatAt(a, way, tier, share); return { id, name, x: q.x + Math.sin(q.face) * .12, z: q.z + Math.cos(q.face) * .12, yaw: q.face, tilt, high: q.y + 1.16 } }
  const own = whole ? long + .95 : Math.atan2(mx, mz), end = whole ? long + Math.PI + .12 : Math.atan2(mx, mz) + .35, rope = own + .25, d = edge(a, rope) - (a.sport === 'cricket' ? 4.6 : 1), x = Math.sin(rope) * d, z = Math.cos(rope) * d
  const lens = seat('camera', 'Through the long lens', whole ? long : end, -1, .3, -.2); return [seat('seat', 'A seat in the lower stand', own, 0, .62, -.1), seat('high', main.tiers > 1 ? 'Up in the upper stand' : 'The last row', end, -1, main.tiers > 1 ? .45 : .92, -.24), { ...lens, high: lens.high + .5 }, { id: 'rope', name: a.sport === 'cricket' ? 'Down at the rope' : 'Beside the field', x, z, yaw: Math.atan2(-x, -z), tilt: 0, high: 1.62 }, { id: 'middle', name: 'In the middle of the field', x: Math.cos(a.turn) * 5 - Math.sin(a.turn) * 3, z: -Math.sin(a.turn) * 5 - Math.cos(a.turn) * 3, yaw: a.turn + .5, tilt: 0, high: 1.62 }]
}
const known = new Map<string, Place[]>()
export const arenaOf = (id: string) => ARENAS.findIndex(a => a.id === id)
export function stadiumRide(l: Layout, seat: Seat): Ride | null {
  const i = arenaOf(seat.id), a = ARENAS[i]; if (!a) return null; let p = known.get(a.id); if (!p) known.set(a.id, p = places(a)); const R = 1.6
  return {
    seat, floor: 0, places: p, partFor: () => 0, half: [0, -1], away: [Math.min(a.long, 120) * .62, -Math.min(a.long, 120) * .95, 74], pose: () => ({ x: a.x, y: 0, z: a.z, turn: 0, pitch: 0, roll: 0, moving: 0 }),
    /** From a seat one looks; on the grass one walks. */
    get seated() { return aboard.me.high > 1.7 || !!aboard.to },
    step(x, z, dx, dz) { const X = x + dx, Z = z + dz, w = Math.atan2(X, Z), far = edge(a, w) - R, d = Math.hypot(X, Z); return d < far ? [X, Z] : [X / d * far, Z / d * far] },
    /** As on television: from high behind the bowler, close to whoever has the ball. */
    lens(t) { const m = fixture(l, i, t), y = m && t > m.at ? play(m, t) : null, c = p!.find(q => q.id === 'camera')!, [u, h, v] = y?.ball ?? [0, 0, 0], s = Math.sin(a.turn), k = Math.cos(a.turn), X = u * s + v * k, Z = u * k - v * s, d = Math.hypot(X - c.x, Z - c.z, c.high), wide = a.sport === 'cricket' ? Math.hypot(u, v) < 13 ? 13 : 20 : 26; return { x: X, y: Math.min(h, 14) * .8 + .8, z: Z, fov: y ? 2 * Math.atan(wide / 2 / d) * 180 / Math.PI : 34 } },
    news(t) { const m = fixture(l, i, t); if (!m) return { title: a.name, text: 'No match is planned', left: 0, next: '', gone: null }; const s = score(m, t); return { title: t < m.at ? a.name : s.big, text: t < m.at ? `${m.home.name} v ${m.away.name} begins in ${clock(m.at - t)}` : s.small, left: Math.max(0, m.at - t), next: '', gone: null } },
  }
}
/** The stadium that one looks at, not farther than `far` from the edge of its field. */
export function stadiumNear(x: number, z: number, far = 90): Arena | null { let best: Arena | null = null, d = far; for (const a of ARENAS) { const e = Math.hypot(a.x - x, a.z - z) - Math.min(a.long, a.wide) / 2; if (e < d) { d = e; best = a } } return best }
/** How high somebody sits who has a seat in a stadium, or null for any other place. */
export function rowAt(x: number, z: number): number | null { const a = ARENAS.find(q => Math.abs(q.x - x) < 125 && Math.abs(q.z - z) < 125); if (!a) return null; let best: number | null = null, d = .5; for (const q of chairs(a, x - a.x, 5, z - a.z)) { const e = Math.hypot(q.x + a.x - x, q.z + a.z - z); if (e < d) { d = e; best = q.y } } return best }
