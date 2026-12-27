import { faith, read, worldly } from './real/busy'
import { MARKS, spotOf } from './real/landmarks'
import type { Faith, Order } from './inside/hall'
import { beds, deskFloors, floorsIn, storeys } from './tall'
import type { Room } from './rooms'
import { hosts } from './units'

// Which buildings of the map are houses of worship, schools or colleges that one can go into: those that carry the name of one. The tests read this file too.
type House = { h: number; x0: number; z0: number; x1: number; z1: number; r: ArrayLike<number> }
type Board = { x: number; y?: number; z: number; face: number; kind: number; name: string }
export function hallRoom(name: string, what: Order['what'], ring: number[], h: number, x: number, z: number, face: number): Room {
  const xs = ring.filter((_, i) => !(i % 2)), zs = ring.filter((_, i) => i % 2), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, id = `at:${Math.round(cx * 2)},${Math.round(cz * 2)}`
  return { id, floor: 0, base: id, name, kind: 'hall', area: '', x, z, face, r: Math.max(...ring.map((v, i) => i % 2 ? 0 : Math.hypot(v - cx, ring[i + 1] - cz))), outline: ring, cx, cz, doors: [[x, z, x + Math.sin(face) * 2, z + Math.cos(face) * 2]], hall: { name, what, ring, h, x, z, face }, day: read(x, z, 6, name)?.day, tall: what === 'school' || what === 'college' || what === 'hospital' ? floorsIn(h) : what === 'office' || what === 'hotel' ? Math.min(8, deskFloors(h)) : 1 }
}
/** Is this the board of a school or a college? Schools of driving, dance and the like are shops. */
const classes = (b: Board): 'school' | 'college' | null => { const w = b.kind === 14 || b.kind === 11 || b.kind === 15 ? null : read(b.x, b.z, b.kind === 6 ? 5 : b.kind, b.name)?.what; return (w === 'school' || w === 'college') && !/driving|sailing|flying|motor|dance|music|swim|cricket|yoga|karate|beauty|hostel|bus stop|canteen|gate\b|ground/i.test(b.name) ? w : null }
const care = (b: Board) => beds(b.name, b.kind) && read(b.x, b.z, b.kind === 6 ? 5 : b.kind, b.name)?.what === 'hospital'
/** Those of one tile, whose middle is X, Z: its houses lie around that point, its boards in the world. */
export function worship(boards: Board[], houses: House[], X: number, Z: number, on = hosts(boards, houses, X, Z)): Room[] {
  const out: Room[] = [], used = new Set<House>()
  boards.forEach((b, n) => {
    const own = /vidya? ?mandir|vidyalay|school|college|hospital|hall\b/i.test(b.name), off = own || b.kind !== 6 || worldly(b.name), learn = off ? classes(b) ?? (care(b) ? 'hospital' : null) : null; if (!learn && off) return; const best = on[n]
    if (!best || used.has(best) || (best.x1 - best.x0) * (best.z1 - best.z0) < 9 || Math.max(best.x1 - best.x0, best.z1 - best.z0) > 170 || learn === 'hospital' && (best.x1 - best.x0) * (best.z1 - best.z0) < 90) return; used.add(best); const own_ = learn === 'hospital' && (best as Lived).wall ? homeOf(best as Lived, X, Z) : null, at = own_ ?? b // the glass door under the green cross (tile.worker.ts), or else below the board
    out.push(hallRoom(b.name, learn ?? faith(b.name) as Faith, Array.from(best.r, (v, i) => Math.round((v + (i % 2 ? Z : X)) * 100) / 100), best.h, at.x, at.z, at.face))
  })
  return out
}
/** Houses with homes: small ones, flats and towers, and the workshops and homes of a lane. The front door is where the wall shows it (tile.worker.ts); the rooms between the houses of a lane have theirs in the longest wall. */
export type Lived = House & { sort: number; seed: number; wall: number; col: number }
export function homeOf(h: Lived, X: number, Z: number): Room | null {
  const r = h.r, m = r.length; let sum = 0; for (let i = 0, j = m - 2; i < m; j = i, i += 2) sum += r[j] * r[i + 1] - r[i] * r[j + 1]; let e = (h.wall - 1) * 2, most = 1.3; if (e < 0) { for (let i = 0; i < m; i += 2) { const L = Math.hypot(r[(i + 2) % m] - r[i], r[(i + 3) % m] - r[i + 1]); if (L > most) { most = L; e = i } } if (e < 0) return null }
  const a = sum > 0 ? (e + 2) % m : e, b = sum > 0 ? e : (e + 2) % m, L = Math.hypot(r[b] - r[a], r[b + 1] - r[a + 1]), t = h.col ? (h.col - .5) / Math.max(1, Math.round(L / (h.sort === 3 ? 1.9 : 2.7) + 1e-4)) : .5, x = r[a] + (r[b] - r[a]) * t, z = r[a + 1] + (r[b + 1] - r[a + 1]) * t
  const desk = h.sort === 3, o = hallRoom(desk ? 'Office building' : 'A home', desk ? 'office' : 'home', Array.from(r, (v, i) => Math.round((v + (i % 2 ? Z : X)) * 100) / 100), h.h, x + X, z + Z, Math.atan2(-(r[b + 1] - r[a + 1]), r[b] - r[a])); o.hall!.sort = h.sort; o.hall!.seed = h.seed; if (!desk) o.tall = Math.min(8, storeys(h.h)); o.id = o.base = (desk ? 'desk' : 'home') + o.id; return o
}
/** All of them in one tile, for the tests. */
export const homes = (houses: Lived[], X: number, Z: number) => houses.filter(h => h.sort < 3).map(h => homeOf(h, X, Z)).filter(r => r !== null)
/** An office building of the map, by the boards on its walls: its name if one of them tells it. Hotels, malls and halls look like offices on the map and are none: nothing. */
export function officeOf(h: Lived, boards: Board[], X: number, Z: number): Room | null {
  if (boards.some(b => /hotel|\binn\b|\bsuites?\b|treebo|\bfern\b|lodge|guest ?house|residency|resort|banquet|hospital|nursing|school|college|mall\b|shopping|cinema|multiplex|theatre|church|mandir|temple|masjid/i.test(b.name)) || Math.max(h.x1 - h.x0, h.z1 - h.z0) > 170) return null
  const r = homeOf(h, X, Z), own = boards.find(b => (b.y ?? 0) > 5) ?? boards.find(b => /\b(tower|towers|house|chambers?|centre|center|plaza|building|bldg|bhavan|bhawan|complex|corporate|arcade|square|point|hub|tech|techno\w*|infotech|business|estate|premises|one|world|heights|office|it park)\b/i.test(b.name) && !/bank|store|shop|restaurant|cafe|\bbar\b|service cent|showroom|dental|clinic|gym|salon|training/i.test(b.name)); if (r && own && !/prayer|gospel|\bgym\b|\beye\b|\bdeli\b|learning|pre.?school|convention|mission|ashram|play|kids|bhel|misal|juice|food|chicken|mutton|sweets|health|care cent|diagnos|classes|academy|institute|hair|beauty|salon|social\b/i.test(own.name)) { r.name = own.name; r.hall!.name = own.name } return r
}
/** Famous ones that stand in the city as buildings of their own (real/landmarks.ts): width, depth, height, and how far the front lies before the middle. The sizes are estimates. The last number turns the door to another side: one does not enter a mosque through the wall that faces Mecca. */
const FAMOUS: Record<string, [Faith, number, number, number, number?]> = { siddhivinayak: ['temple', 17, 20, 7], mahalaxmi: ['temple', 17, 22, 7], hajiali: ['mosque', 21, 21, 8, Math.PI], mountmary: ['church', 17, 32, 9], iskcon: ['temple', 34, 30, 8], jivdani: ['temple', 18, 24, 7], chaitya: ['vihar', 15, 15, 7], pagoda: ['vihar', 84, 84, 9] }
export const famous: Room[] = MARKS.filter(m => FAMOUS[m.id]).map(m => { const [what, w, d, h, by = 0] = FAMOUS[m.id], [x, z] = spotOf(m.lat, m.lon), face = m.turn + by, c = Math.cos(face), s = Math.sin(face), at = (a: number, b: number) => [x + a * c + b * s, z - a * s + b * c], ring = m.id === 'pagoda' ? Array.from({ length: 28 }, (_, i) => { const t = i / 28 * Math.PI * 2; return at(Math.sin(t) * w / 2, Math.cos(t) * d / 2) }).flat() : [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].flatMap(([a, b]) => at(a, b)), [dx, dz] = at(0, d / 2); return hallRoom(m.name, what, ring, h, dx, dz, face) })
