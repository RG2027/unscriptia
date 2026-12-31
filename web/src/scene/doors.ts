import { get } from '../net'
import { mapped, tiles, type Tile } from './real/tiles'
import { byDoor, open, within, type Room } from './rooms'
import { famous, hallRoom, homeOf, officeOf, worship, type Lived } from './worship'
import { read } from './real/busy'
import { hosts, spell, units } from './units'
import { inns } from './inns'
import { civics, type Centre } from './civics'
import { CLUBS } from './clubdata'
import { CRAFTS } from './craftdata'
import { booked, booking } from './booking'
import { stately } from './stately'
import { restOf, shedOf, siteOf } from './rest'

// The houses of worship, the schools and the colleges that one can go into: every building of the map that carries the name of one. Their doors are worked out here from what the city has loaded anyway, and their rooms are made when somebody opens one (inside/make.ts). Nothing about them is stored, and nothing is asked from the server.
type Found = Room[] & { /** The rooms behind the shop boards are in it. */ done?: boolean; inns?: boolean; /** So are those of the boards whose house belongs to the tile beside it. */ far?: boolean }
const known = new WeakMap<Tile, Found>(), needs = new WeakMap<Tile, string[]>()
/** What is sold behind the boards. It comes a moment after the city, in a file of its own. */
let trades: Record<string, string> | null = null, centres: Record<string, Centre[]> = {}
Promise.all([import('./tradedata'), import('./centredata')]).then(([m, c]) => { centres = c.CENTRES; trades = m.TRADES }, () => { /* the city stands without its shops */ })
type Boards = Tile['boards']; type Houses = Tile['houses']; type On = (Houses[number] | null)[]
/** Whole houses first: worship, schools, hospitals and those of the city itself; then, once the letters are there, shopping centres, factories, studios and hotels. */
function whole(out: Room[], b: Boards, h: Houses, X: number, Z: number, on: On) { out.push(...worship(b, h, X, Z, on)); for (const q of civics(b, h, X, Z, out, on)) if (!booked(q.room.x, q.room.z)) { out.push(q.room); if (q.whole) doorOf.set(q.house, null) } }
function lists(out: Room[], b: Boards, h: Houses, X: number, Z: number, on: On, key: string, letters: string) {
  for (const [list, what] of [[centres[key], 'centre'], [CRAFTS[key], 'works'], [CLUBS[key], 'club']] as const) if (list) for (const q of civics(b, h, X, Z, out, on, list, what)) if (!booked(q.room.x, q.room.z)) { out.push(q.room); if (q.whole) doorOf.set(q.house, null) } for (const q of inns(b, letters, h, X, Z, out, on)) if (!booked(q.room.x, q.room.z)) { out.push(q.room); doorOf.set(q.house, null) }
}
const shops = (own: Room[], b: Boards, h: Houses, X: number, Z: number, on: On, letters: string) => { const beds = own.filter(r => r.hall!.what === 'hotel'); return units(b, letters, h, X, Z, hallRoom, on).filter(r => !own.some(q => q.name === r.name && Math.hypot(q.x - r.x, q.z - r.z) < 30) && !booked(r.cx, r.cz) && !booked(r.x, r.z) && !(r.hall!.trade === 'z' && beds.some(q => within(q.outline, r.cx, r.cz)))) }
/** The rooms of a tile. `all` false: those behind shop boards only if they are known already, for many tiles are asked at once. */
const of = (t: Tile, all = true): Found => {
  let out = known.get(t); if (out && (all ? out.done && (out.far || !beside(t)) : out.inns || !trades)) return out
  if (!out || !out.done) { const on = hosts(t.boards, t.houses, t.x, t.z); if (!out) { known.set(t, out = []); whole(out, t.boards, t.houses, t.x, t.z, on) } if (trades && !out.inns) { out.inns = true; lists(out, t.boards, t.houses, t.x, t.z, on, t.key, trades[t.key] ?? '') }
    if (trades && all) { out.push(...shops(out.slice(), t.boards, t.houses, t.x, t.z, on, trades[t.key] ?? ''), ...booking.filter(r => r.x >= t.x - 250 && r.x < t.x + 250 && r.z >= t.z - 250 && r.z < t.z + 250)); out.done = true; needs.set(t, reach(t, on)) } }
  if (all && out.done && !out.far && beside(t)) { out.far = true; const more = strays(t); if (more.length) { out = Object.assign([...out, ...more], { done: true, inns: true, far: true }); known.set(t, out) } } return out
}
/** Boards at the edge of a tile hang on houses that belong to the tile beside it: which tiles those are, and whether they are all here. */
const reach = (t: Tile, on: On) => { const out = new Set<string>(), I = Math.floor(t.x / 500), J = Math.floor(t.z / 500); t.boards.forEach((b, n) => { if (on[n] || b.kind > 9) return; const x = b.x - t.x, z = b.z - t.z, far = 130; for (const i of [0, x < far - 250 ? -1 : x > 250 - far ? 1 : 0]) for (const j of [0, z < far - 250 ? -1 : z > 250 - far ? 1 : 0]) if (i || j) out.add(`${I + i}_${J + j}`) }); return [...out] }
const beside = (t: Tile) => { const l = needs.get(t); return !!l && l.every(k => tiles.has(k) || !mapped(k)) }
function strays(t: Tile): Room[] {
  const out: Room[] = [], on = hosts(t.boards, t.houses, t.x, t.z), said = spell(trades![t.key]); let left = t.boards.filter((b, n) => !on[n] && b.kind < 10)
  for (const k of needs.get(t) ?? []) { const q = tiles.get(k); if (!q || !left.length) continue; const at = hosts(left, q.houses, q.x, q.z), mine = left.filter((_, n) => at[n]); if (!mine.length) continue; const b = mine.map((o, i) => ({ ...o, i })), on_ = at.filter(h => h !== null), h = [...new Set(on_)], letters = mine.map(o => said[o.i ?? -1] ?? '.').join(''), have = of(q).filter(r => r.hall!.what !== 'shop').map(r => r.id), new_: Room[] = []
    whole(new_, b, h, q.x, q.z, on_); lists(new_, b, h, q.x, q.z, on_, t.key, letters); new_.push(...shops(new_.slice(), b, h, q.x, q.z, on_, letters)); out.push(...new_.filter(r => !have.includes(r.id))); left = left.filter((_, n) => !at[n]) }
  const front = of(t).concat(...(needs.get(t) ?? []).map(k => tiles.get(k)).filter(q => q !== undefined).map(q => known.get(q) ?? [])); for (const r of out) if (r.hall!.what === 'shop' && front.some(q => q.hall!.what === 'shop' && !q.hall!.hid && Math.hypot(q.x - r.x, q.z - r.z) < 1.6)) r.hall!.hid = true // two boards on one spot: one front in the street is enough
  return out
}
/** The rooms of one tile, or nothing while they are still to be found: `may` says whether there is time for that now. */
export function shopsOf(t: Tile, may: boolean): Room[] | null { const out = known.get(t); return out?.done && (out.far || !may) ? out : may && trades ? of(t) : null }
/** The rooms of the buildings that are drawn by hand. */
const drawn = [...famous, ...stately]
/** All of them that lie within `far` metres, as far as the city around is loaded. */
export function halls(x: number, z: number, far: number): Room[] {
  const out = drawn.filter(r => Math.hypot(r.cx - x, r.cz - z) < far + r.r); for (const t of tiles.values()) if (Math.abs(t.x - x) < 250 + far && Math.abs(t.z - z) < 250 + far) for (const r of of(t, far < 300)) if (Math.hypot(r.cx - x, r.cz - z) < far + r.r) out.push(r); return out
}
byDoor.near = (x, z, far) => { let best: Room | null = null, d = far; for (const r of halls(x, z, far)) { const e = (within(r.outline, x, z) ? 0 : Math.hypot(x - r.x, z - r.z)) + (r.hall?.hid ? 1.5 : 0); if (e < d) { d = e; best = r } } return best && { r: best, d } }
/** The front that somebody on foot stands before: for a shop its whole width counts, for other houses the door. */
byDoor.front = (x, z, far) => { let best: Room | null = null, d = far; for (const r of halls(x, z, 300)) { if (r.hall?.hid) continue; const o = r.outline, e = r.hall?.what === 'shop' ? span(x, z, o[0], o[1], o[2], o[3], .5) : Math.hypot(x - r.x, z - r.z); if (e < d) { d = e; best = r } } if (!best) { const r = byDoor.home!(x, z, far); if (r && Math.hypot(x - r.x, z - r.z) < d) best = r /* the front door of any other house */ } return best }
const span = (x: number, z: number, ax: number, az: number, bx: number, bz: number, off: number) => { const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, m = Math.min(off / L, .5), t = Math.max(m, Math.min(1 - m, ((x - ax) * dx + (z - az) * dz) / L / L)); return Math.hypot(x - ax - dx * t, z - az - dz * t) }
/** Houses that are something else, by the boards on them. A shop on the ground floor of a high house leaves the homes above it. */
const other = /^(office|works|mall|market|cinema|school|college|hospital|temple|mosque|church|gurudwara|jain|vihar|agiary|synagogue)$/
const doorOf = new WeakMap<object, Room | null>()
/** The house at a point, or the nearest one within `far` metres. */
const houseAt = (x: number, z: number, far: number): [Lived, Tile] | null => {
  let best: Lived | null = null, at: Tile | null = null, d = far; for (const t of tiles.values()) { if (Math.abs(t.x - x) > 290 + far || Math.abs(t.z - z) > 290 + far) continue; const X = x - t.x, Z = z - t.z; for (const h of t.houses) { if (h.sort > 7 || X < h.x0 - d || X > h.x1 + d || Z < h.z0 - d || Z > h.z1 + d || (h.x1 - h.x0) * (h.z1 - h.z0) < 7) continue; const e = within(h.r as unknown as number[], X, Z) ? 0 : edge(h.r, X, Z); if (e < d) { d = e; best = h; at = t } } }
  return best && at && [best, at]
}
byDoor.all = (x, z, far) => {
  const own = byDoor.home!(x, z, far), it = houseAt(x, z, far); if (!it) return own ? [own] : []; const [h, t] = it, out = halls(x, z, 12 + Math.max(h.x1 - h.x0, h.z1 - h.z0)).filter(r => { const X = r.x - t.x, Z = r.z - t.z; return r.id !== own?.id && X > h.x0 - 2 && X < h.x1 + 2 && Z > h.z0 - 2 && Z < h.z1 + 2 && (edge(h.r, X, Z) < .9 || within(h.r as unknown as number[], X, Z)) }), seen = new Set<string>(), away = (r: Room) => Math.hypot(r.x - x, r.z - z) + (r.hall?.hid ? 1000 : 0) - (r.hall?.what !== 'shop' ? 2000 : 0)
  return [...out.filter(r => !seen.has(r.id) && seen.add(r.id)).sort((a, b) => away(a) - away(b)), ...(own ? [own] : [])]
}
byDoor.home = (x, z, far) => {
  const it = houseAt(x, z, far), best = it?.[0], at = it?.[1]
  if (!best || !at || booked(best.x0 / 2 + best.x1 / 2 + at.x, best.z0 / 2 + best.z1 / 2 + at.z, 3)) return null; let r = doorOf.get(best); if (r === undefined) { const t = at, h = best, on = t.boards.filter(b => edge(h.r, b.x - t.x, b.z - t.z) < .9), in_ = trades ? of(t).filter(q => q.x - t.x > h.x0 - 1 && q.x - t.x < h.x1 + 1 && q.z - t.z > h.z0 - 1 && q.z - t.z < h.z1 + 1 && edge(h.r, q.x - t.x, q.z - t.z) < .9) : []
    /** Somebody has the whole house, or a shop fills a low one. */ const full = in_.some(q => q.hall!.what !== 'shop') || h.h < 5 && in_.length > 0
    r = h.sort > 3 ? null : h.sort === 3 ? officeOf(h, on, t.x, t.z) : homeOf(h, t.x, t.z); if (r && h.sort < 3 && on.some(b => h.h < 5 ? b.kind < 10 && b.kind !== 1 && !!read(b.x, b.z, b.kind, b.name) : other.test(read(b.x, b.z, b.kind, b.name)?.what ?? ''))) r = null
    if (!trades) return r; if (!r && !full) r = h.sort === 7 ? siteOf(h, t.x, t.z) : h.sort === 4 ? shedOf(h, on, mills(t), t.x, t.z) : restOf(h, on, mills(t), t.x, t.z); doorOf.set(h, r) } return r
}
/** What the known factories of a tile and of those beside it make. */
const mills = (t: Tile) => { let s = ''; for (const i of [0, -1, 1]) for (const j of [0, -1, 1]) for (const q of CRAFTS[`${(t.x - 250) / 500 + i}_${(t.z - 250) / 500 + j}`] ?? []) s += q[4]?.[0] ?? ''; return s }
const edge = (r: ArrayLike<number>, x: number, z: number) => { let d = 1e9; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const bx = r[i] - r[j], bz = r[i + 1] - r[j + 1], t = Math.max(0, Math.min(1, ((x - r[j]) * bx + (z - r[j + 1]) * bz) / (bx * bx + bz * bz || 1))); d = Math.min(d, Math.hypot(x - r[j] - bx * t, z - r[j + 1] - bz * t)) } return d }
byDoor.list = (x, z) => halls(x, z, 1600).map(r => ({ r, d: Math.hypot(r.cx - x, r.cz - z) })).sort((a, b) => a.d - b.d)
/** The trades of the houses of the city: courts, cinemas, markets, police stations and museums. */
const CITY = 'JCMPU'
/** Is somebody of the city in this house now? Pupils and teachers are in their school; who prays stands at the door for all who see them from the street, and inside for those who look in. */
export function visits(r: Room, place: string | undefined) {
  const p = place ? get().layout?.places[place] : undefined; if (!p || !r.hall || r.hall.what === 'agiary' /* nobody is shown inside a fire temple */) return false; if (p.trade) return r.hall.what === (p.trade === 'H' ? 'hospital' : p.trade === 'O' ? 'office' : CITY.includes(p.trade) ? 'civic' : p.trade === 'L' ? 'hotel' : 'shop') && Math.hypot(p.x - r.x, p.z - r.z) < 1.5
  return (r.hall.what === 'school' || r.hall.what === 'college' ? /school|college/ : r.hall.what === 'hospital' ? /_clinic$/ : r.hall.what === 'office' ? /_office$/ : r.hall.what === 'shop' || r.hall.what === 'hotel' || r.hall.what === 'civic' ? /^$/ : /_(temple|steps|church|mosque|mandir)$|temple|dargah/).test(place!) && Math.hypot(p.x - r.x, p.z - r.z) < 34
}
/** The restaurant or shop in a street that somebody is in, opened for the viewer who follows them. */
export function behind(act: { kind: string; place?: string } | undefined): string | null {
  const p = act && act.kind !== 'walk' && act.place ? get().layout?.places[act.place] : undefined; if (!p?.trade) return null; const r = p.trade === 'O' ? byDoor.home?.(p.x, p.z, 2) : halls(p.x, p.z, 6).find(q => visits(q, act!.place)); if (!r || !visits(r, act!.place)) return null; open(r); return r.id
}
