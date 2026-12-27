import type { Room } from './rooms'
import { hosts, spell, units } from './units'
import { hallRoom } from './worship'

// Which houses of the map are hotels: those with the board of one, large enough for a desk and some rooms. The letters of the shops say which board that is (tradedata.ts). Small, and without three.js: the tests read this file too.
type House = { h: number; x0: number; z0: number; x1: number; z1: number; r: ArrayLike<number>; sort?: number }
type Board = { x: number; y?: number; z: number; face: number; kind: number; name: string; i?: number }
const SLEEPS = /\bhotels?\b|\binns?\b|\bsuites?\b|residency|guest ?house|\blodg|resort|\boyo\b|fab ?(hotel|express)|treebo|\brooms\b|dormitor|home ?stay|hospitality/i
/** On the map these are called hotels too, and nobody sleeps there: eating houses, classes, offices, streets. */
const NOT = /restaurant|\brestro|\bmess\b|biryani|bhojan|khanaval|poli bhaji|kendra|\bcafe\b|\bbar\b|lunch|dhaba|snack|sweets|caterer|juice|kitchen|college|school|institute|academy|management|hospital(?!ity)|clinic|bhavan mess|\broad\b|\bmarg\b|sector|\bnagar\b|gate\b|parking|banquet|\blawns?\b|\bclub\b|\bgym\b|office|mohammadi|udupi|\bchs\b|society/i
/** The hotels of one tile, each with its house. `own`: the rooms that are known already; a house of worship is none. */
export function inns<H extends House>(boards: Board[], letters: string, houses: H[], X: number, Z: number, own: Room[] = [], on = hosts(boards, houses, X, Z)): { room: Room; house: H }[] {
  if (!letters) return []; const said = spell(letters), of = new Map<H, { b: Board; n: number }[]>(), full = new Map<H, number>(), all = new Map<H, number>(), out: { room: Room; house: H }[] = []
  boards.forEach((b, n) => { const h = on[n]; if (!h) return; all.set(h, (all.get(h) ?? 0) + 1); const k = said[b.i ?? n]; if (k !== 'z') { if (k && k !== '.') full.set(h, (full.get(h) ?? 0) + 1); return } if (NOT.test(b.name)) return; const l = of.get(h); if (l) l.push({ b, n }); else of.set(h, [{ b, n }]) })
  for (const [h, list] of of) {
    let a = 0; const r = h.r; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; a = Math.abs(a / 2); const named = list.some(q => SLEEPS.test(q.b.name))
    if (a < 80 || h.h < 2.6 || Math.max(h.x1 - h.x0, h.z1 - h.z0) > 130 || (named ? full.get(h) ?? 0 : all.get(h)! - list.length) > (named ? 9 : 0) || (h.sort ?? 3) < 3 && h.h > 32 /* a tower of homes, where somebody lets a flat */) continue
    const q = list.find(q => SLEEPS.test(q.b.name) && (q.b.y ?? 3) <= 6) ?? list.find(q => SLEEPS.test(q.b.name)) ?? list[0], ring = Array.from(r, (v, i) => Math.round((v + (i % 2 ? Z : X)) * 100) / 100)
    // Its front is where a shop with this board would have its own (units.ts): between its neighbours, not wider than eight metres. A board high on the wall gets the door below it, if nobody else is there.
    const near = boards.map((b, n) => ({ b, n })).filter(o => on[o.n] === h), low = near.map(o => o.b === q.b && (o.b.y ?? 3) > 6 ? { ...o.b, y: 3.3 } : o.b), mark = near.map(o => o.b === q.b ? 'z' : said[o.b.i ?? o.n] ?? '.').join(''), front = units(low.map((b, i) => ({ ...b, i })), mark, [h], X, Z, hallRoom, low.map(() => h)).find(o => o.name === q.b.name && Math.hypot(o.x - q.b.x, o.z - q.b.z) < 8)
    const o = front?.outline, room = hallRoom(q.b.name.replace(/\s*[-–|,]\s*hotels?( near.*| in .*)?$/i, ''), 'hotel', ring, h.h, front?.x ?? q.b.x, front?.z ?? q.b.z, front?.face ?? q.b.face); if (own.some(p => p.id === room.id)) continue
    if (front && o) { room.hall!.front = front.hall!.front; room.hall!.wide = Math.min(8, Math.hypot(o[2] - o[0], o[3] - o[1])) } out.push({ room, house: h })
  } return out
}
