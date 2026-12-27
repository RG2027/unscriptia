import { faith, read, worldly } from './real/busy'
import { MARKS, spotOf } from './real/landmarks'
import type { Faith, Order } from './inside/hall'
import { floorsIn, storeys } from './tall'
import type { Room } from './rooms'

// Which buildings of the map are houses of worship, schools or colleges that one can go into: those that carry the name of one. The tests read this file too.
type House = { h: number; x0: number; z0: number; x1: number; z1: number; r: ArrayLike<number> }
type Board = { x: number; z: number; face: number; kind: number; name: string }
/** The wall of a house that a board hangs on: how far the board is from it. */
const gap = (r: ArrayLike<number>, x: number, z: number) => { let d = 1e9; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const bx = r[i] - r[j], bz = r[i + 1] - r[j + 1], t = Math.max(0, Math.min(1, ((x - r[j]) * bx + (z - r[j + 1]) * bz) / (bx * bx + bz * bz || 1))); d = Math.min(d, Math.hypot(x - r[j] - bx * t, z - r[j + 1] - bz * t)) } return d }
export function hallRoom(name: string, what: Order['what'], ring: number[], h: number, x: number, z: number, face: number): Room {
  const xs = ring.filter((_, i) => !(i % 2)), zs = ring.filter((_, i) => i % 2), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, id = `at:${Math.round(cx * 2)},${Math.round(cz * 2)}`
  return { id, floor: 0, base: id, name, kind: 'hall', area: '', x, z, face, r: Math.max(...ring.map((v, i) => i % 2 ? 0 : Math.hypot(v - cx, ring[i + 1] - cz))), outline: ring, cx, cz, doors: [[x, z, x + Math.sin(face) * 2, z + Math.cos(face) * 2]], hall: { name, what, ring, h, x, z, face }, day: read(x, z, 6, name)?.day, tall: what === 'school' || what === 'college' ? floorsIn(h) : 1 }
}
/** Is this the board of a school or a college? Schools of driving, dance and the like are shops. */
const classes = (b: Board): 'school' | 'college' | null => { const w = b.kind === 14 || b.kind === 11 || b.kind === 15 ? null : read(b.x, b.z, b.kind === 6 ? 5 : b.kind, b.name)?.what; return (w === 'school' || w === 'college') && !/driving|sailing|flying|motor|dance|music|swim|cricket|yoga|karate|beauty|hostel|bus stop|canteen|gate\b|ground/i.test(b.name) ? w : null }
/** Those of one tile, whose middle is X, Z: its houses lie around that point, its boards in the world. */
export function worship(boards: Board[], houses: House[], X: number, Z: number): Room[] {
  const out: Room[] = [], used = new Set<House>()
  for (const b of boards) {
    const own = /vidya? ?mandir|vidyalay|school|college|hospital|hall\b/i.test(b.name), off = own || b.kind !== 6 || worldly(b.name), learn = off ? classes(b) : null; if (!learn && off) continue; const x = b.x - X, z = b.z - Z; let best: House | null = null, d = .9; for (const h of houses) { if (x < h.x0 - 1 || x > h.x1 + 1 || z < h.z0 - 1 || z > h.z1 + 1) continue; const e = gap(h.r, x, z); if (e < d) { d = e; best = h } }
    if (!best || used.has(best) || (best.x1 - best.x0) * (best.z1 - best.z0) < 9 || Math.max(best.x1 - best.x0, best.z1 - best.z0) > 170) continue; used.add(best)
    out.push(hallRoom(b.name, learn ?? faith(b.name) as Faith, Array.from(best.r, (v, i) => Math.round((v + (i % 2 ? Z : X)) * 100) / 100), best.h, b.x, b.z, b.face))
  }
  return out
}
/** Houses with homes: small ones, flats and towers, and the workshops and homes of a lane. The front door is where the wall shows it (tile.worker.ts); the rooms between the houses of a lane have theirs in the longest wall. */
export type Lived = House & { sort: number; seed: number; wall: number; col: number }
export function homeOf(h: Lived, X: number, Z: number): Room | null {
  const r = h.r, m = r.length; let sum = 0; for (let i = 0, j = m - 2; i < m; j = i, i += 2) sum += r[j] * r[i + 1] - r[i] * r[j + 1]; let e = (h.wall - 1) * 2, most = 1.3; if (e < 0) { for (let i = 0; i < m; i += 2) { const L = Math.hypot(r[(i + 2) % m] - r[i], r[(i + 3) % m] - r[i + 1]); if (L > most) { most = L; e = i } } if (e < 0) return null }
  const a = sum > 0 ? (e + 2) % m : e, b = sum > 0 ? e : (e + 2) % m, L = Math.hypot(r[b] - r[a], r[b + 1] - r[a + 1]), t = h.col ? (h.col - .5) / Math.max(1, Math.round(L / 2.7 + 1e-4)) : .5, x = r[a] + (r[b] - r[a]) * t, z = r[a + 1] + (r[b + 1] - r[a + 1]) * t
  const o = hallRoom('A home', 'home', Array.from(r, (v, i) => Math.round((v + (i % 2 ? Z : X)) * 100) / 100), h.h, x + X, z + Z, Math.atan2(-(r[b + 1] - r[a + 1]), r[b] - r[a])); o.hall!.sort = h.sort; o.hall!.seed = h.seed; o.tall = Math.min(8, storeys(h.h)); o.id = o.base = 'home' + o.id; return o
}
/** All of them in one tile, for the tests. */
export const homes = (houses: Lived[], X: number, Z: number) => houses.filter(h => h.sort < 3).map(h => homeOf(h, X, Z)).filter(r => r !== null)
/** Famous ones that stand in the city as buildings of their own (real/landmarks.ts): width, depth, height, and how far the front lies before the middle. The sizes are estimates. The last number turns the door to another side: one does not enter a mosque through the wall that faces Mecca. */
const FAMOUS: Record<string, [Faith, number, number, number, number?]> = { siddhivinayak: ['temple', 17, 20, 7], mahalaxmi: ['temple', 17, 22, 7], hajiali: ['mosque', 21, 21, 8, Math.PI], mountmary: ['church', 17, 32, 9], iskcon: ['temple', 34, 30, 8], jivdani: ['temple', 18, 24, 7], chaitya: ['vihar', 15, 15, 7], pagoda: ['vihar', 84, 84, 9] }
export const famous: Room[] = MARKS.filter(m => FAMOUS[m.id]).map(m => { const [what, w, d, h, by = 0] = FAMOUS[m.id], [x, z] = spotOf(m.lat, m.lon), face = m.turn + by, c = Math.cos(face), s = Math.sin(face), at = (a: number, b: number) => [x + a * c + b * s, z - a * s + b * c], ring = m.id === 'pagoda' ? Array.from({ length: 28 }, (_, i) => { const t = i / 28 * Math.PI * 2; return at(Math.sin(t) * w / 2, Math.cos(t) * d / 2) }).flat() : [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].flatMap(([a, b]) => at(a, b)), [dx, dz] = at(0, d / 2); return hallRoom(m.name, what, ring, h, dx, dz, face) })
