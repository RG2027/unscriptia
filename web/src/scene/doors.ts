import { get } from '../net'
import { tiles, type Tile } from './real/tiles'
import { byDoor, open, within, type Room } from './rooms'
import { famous, hallRoom, homeOf, officeOf, worship, type Lived } from './worship'
import { read } from './real/busy'
import { hosts, units } from './units'
import { inns } from './inns'
import { civics, type Centre } from './civics'
import { CLUBS } from './clubdata'
import { CRAFTS } from './craftdata'
import { booked, booking } from './booking'

// The houses of worship, the schools and the colleges that one can go into: every building of the map that carries the name of one. Their doors are worked out here from what the city has loaded anyway, and their rooms are made when somebody opens one (inside/make.ts). Nothing about them is stored, and nothing is asked from the server.
const known = new WeakMap<Tile, Room[]>()
/** What is sold behind the boards. It comes a moment after the city, in a file of its own. */
let trades: Record<string, string> | null = null, centres: Record<string, Centre[]> = {}
Promise.all([import('./tradedata'), import('./centredata')]).then(([m, c]) => { centres = c.CENTRES; trades = m.TRADES }, () => { /* the city stands without its shops */ })
/** The rooms of a tile. `all` false: those behind shop boards only if they are known already, for many tiles are asked at once. */
const of = (t: Tile, all = true): Room[] => {
  let out = known.get(t); if (out && ((all ? (out as { done?: boolean }).done : (out as { inns?: boolean }).inns || !trades))) return out; const on = hosts(t.boards, t.houses, t.x, t.z); if (!out) { known.set(t, out = worship(t.boards, t.houses, t.x, t.z, on)); for (const q of civics(t.boards, t.houses, t.x, t.z, out, on)) if (!booked(q.room.x, q.room.z)) { out.push(q.room); if (q.whole) doorOf.set(q.house, null) } }
  if (trades && !(out as { inns?: boolean }).inns) { (out as { inns?: boolean }).inns = true; for (const [list, what] of [[centres[t.key], 'centre'], [CRAFTS[t.key], 'works'], [CLUBS[t.key], 'club']] as const) if (list) for (const q of civics(t.boards, t.houses, t.x, t.z, out, on, list, what)) if (!booked(q.room.x, q.room.z)) { out.push(q.room); if (q.whole) doorOf.set(q.house, null) } for (const q of inns(t.boards, trades[t.key] ?? '', t.houses, t.x, t.z, out, on)) if (!booked(q.room.x, q.room.z)) { out.push(q.room); doorOf.set(q.house, null) } }
  if (trades && all) { const own = out.slice(), beds = own.filter(r => r.hall!.what === 'hotel'); out.push(...units(t.boards, trades[t.key] ?? '', t.houses, t.x, t.z, hallRoom, on).filter(r => !own.some(q => q.name === r.name && Math.hypot(q.x - r.x, q.z - r.z) < 30) && !booked(r.cx, r.cz) && !booked(r.x, r.z) && !(r.hall!.trade === 'z' && beds.some(q => within(q.outline, r.cx, r.cz)))), ...booking.filter(r => r.x >= t.x - 250 && r.x < t.x + 250 && r.z >= t.z - 250 && r.z < t.z + 250)); (out as { done?: boolean }).done = true } return out
}
/** The rooms of one tile, or nothing while they are still to be found: `may` says whether there is time for that now. */
export function shopsOf(t: Tile, may: boolean): Room[] | null { const out = known.get(t) as (Room[] & { done?: boolean }) | undefined; return out?.done ? out : may && trades ? of(t) : null }
/** All of them that lie within `far` metres, as far as the city around is loaded. */
export function halls(x: number, z: number, far: number): Room[] {
  const out = famous.filter(r => Math.hypot(r.cx - x, r.cz - z) < far + r.r); for (const t of tiles.values()) if (Math.abs(t.x - x) < 250 + far && Math.abs(t.z - z) < 250 + far) for (const r of of(t, far < 300)) if (Math.hypot(r.cx - x, r.cz - z) < far + r.r) out.push(r); return out
}
byDoor.near = (x, z, far) => { let best: Room | null = null, d = far; for (const r of halls(x, z, far)) { const e = within(r.outline, x, z) ? 0 : Math.hypot(x - r.x, z - r.z); if (e < d) { d = e; best = r } } return best && { r: best, d } }
/** The front that somebody on foot stands before: for a shop its whole width counts, for other houses the door. */
byDoor.front = (x, z, far) => { let best: Room | null = null, d = far; for (const r of halls(x, z, 300)) { const o = r.outline, e = r.hall?.what === 'shop' ? span(x, z, o[0], o[1], o[2], o[3], .5) : Math.hypot(x - r.x, z - r.z); if (e < d) { d = e; best = r } } return best }
const span = (x: number, z: number, ax: number, az: number, bx: number, bz: number, off: number) => { const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, m = Math.min(off / L, .5), t = Math.max(m, Math.min(1 - m, ((x - ax) * dx + (z - az) * dz) / L / L)); return Math.hypot(x - ax - dx * t, z - az - dz * t) }
/** Houses that are something else, by the boards on them. A shop on the ground floor of a high house leaves the homes above it. */
const other = /^(office|works|mall|market|cinema|school|college|hospital|temple|mosque|church|gurudwara|jain|vihar|agiary|synagogue)$/
const doorOf = new WeakMap<object, Room | null>()
byDoor.home = (x, z, far) => {
  let best: Lived | null = null, at: Tile | null = null, d = far; for (const t of tiles.values()) { if (Math.abs(t.x - x) > 290 + far || Math.abs(t.z - z) > 290 + far) continue; const X = x - t.x, Z = z - t.z; for (const h of t.houses) { if (h.sort > 3 || X < h.x0 - d || X > h.x1 + d || Z < h.z0 - d || Z > h.z1 + d || (h.x1 - h.x0) * (h.z1 - h.z0) < 7) continue; const e = within(h.r as unknown as number[], X, Z) ? 0 : edge(h.r, X, Z); if (e < d) { d = e; best = h; at = t } } }
  if (!best || !at || booked(best.x0 / 2 + best.x1 / 2 + at.x, best.z0 / 2 + best.z1 / 2 + at.z, 3)) return null; let r = doorOf.get(best); if (r === undefined) { const t = at, h = best; r = h.sort === 3 ? officeOf(h, t.boards.filter(b => edge(h.r, b.x - t.x, b.z - t.z) < .9), t.x, t.z) : homeOf(h, t.x, t.z); if (r && h.sort < 3 && t.boards.some(b => edge(h.r, b.x - t.x, b.z - t.z) < .9 && (h.h < 5 ? b.kind < 10 && b.kind !== 1 && !!read(b.x, b.z, b.kind, b.name) : other.test(read(b.x, b.z, b.kind, b.name)?.what ?? '')))) r = null; doorOf.set(h, r) } return r
}
const edge = (r: ArrayLike<number>, x: number, z: number) => { let d = 1e9; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const bx = r[i] - r[j], bz = r[i + 1] - r[j + 1], t = Math.max(0, Math.min(1, ((x - r[j]) * bx + (z - r[j + 1]) * bz) / (bx * bx + bz * bz || 1))); d = Math.min(d, Math.hypot(x - r[j] - bx * t, z - r[j + 1] - bz * t)) } return d }
byDoor.list = (x, z) => halls(x, z, 1600).map(r => ({ r, d: Math.hypot(r.cx - x, r.cz - z) })).sort((a, b) => a.d - b.d)
/** The trades of the houses of the city: courts, cinemas, markets, police stations and museums. */
const CITY = 'JCMPU'
/** Is somebody of the city in this house now? Pupils and teachers are in their school; who prays stands at the door for all who see them from the street, and inside for those who look in. */
export function visits(r: Room, place: string | undefined) {
  const p = place ? get().layout?.places[place] : undefined; if (!p || !r.hall) return false; if (p.trade) return r.hall.what === (p.trade === 'H' ? 'hospital' : p.trade === 'O' ? 'office' : CITY.includes(p.trade) ? 'civic' : p.trade === 'L' ? 'hotel' : 'shop') && Math.hypot(p.x - r.x, p.z - r.z) < 1.5
  return (r.hall.what === 'school' || r.hall.what === 'college' ? /school|college/ : r.hall.what === 'hospital' ? /_clinic$/ : r.hall.what === 'office' ? /_office$/ : r.hall.what === 'shop' || r.hall.what === 'hotel' || r.hall.what === 'civic' ? /^$/ : /_(temple|steps|church|mosque|mandir)$|temple|dargah/).test(place!) && Math.hypot(p.x - r.x, p.z - r.z) < 34
}
/** The restaurant or shop in a street that somebody is in, opened for the viewer who follows them. */
export function behind(act: { kind: string; place?: string } | undefined): string | null {
  const p = act && act.kind !== 'walk' && act.place ? get().layout?.places[act.place] : undefined; if (!p?.trade) return null; const r = p.trade === 'O' ? byDoor.home?.(p.x, p.z, 2) : halls(p.x, p.z, 6).find(q => visits(q, act!.place)); if (!r || !visits(r, act!.place)) return null; open(r); return r.id
}
