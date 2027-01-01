import type { Room } from './rooms'
import { deskFloors } from './tall'
import { hosts } from './units'
import { busy, centreOf, venue, VENUES, type Venue } from './venues'
import { hallRoom } from './worship'

// Which houses of the map belong to the city itself: police stations, courts, post offices, fire stations, ward and other offices, libraries. The name on the board says it. Small, and without three.js: the tests read this file too.
export type Civic = 'police' | 'court' | 'post' | 'fire' | 'ward' | 'library' | 'airport' | 'jail' | Venue
/** The least room such a place needs, in square metres, and which picture one sees through its glass (real/fronts.ts). */
const LEAST: Record<Venue, number> = { cinema: 170, stage: 110, feast: 75, museum: 70, market: 90, centre: 150, works: 70, club: 42 }, PIC: Record<Venue, string> = { cinema: 'c', stage: 'z', feast: 'z', museum: 'a', market: 'g', centre: 'f', works: 'v', club: 'x' }
type House = { h: number; x0: number; z0: number; x1: number; z1: number; r: ArrayLike<number>; sort?: number }
type Board = { x: number; y?: number; z: number; face: number; kind: number; name: string; i?: number }
/** Homes, streets, halts and shops that only have such a word in their name. */
const NOT = /quarters?\b|\bvasahat|colony|\bchs\b|society|hospital|dispensary|health|maternity|clinic|\bground\b|\bcamp\b|canteen|bus (stop|station|depot)|\bstop\b|residen|gymkhana|\bclub\b|petrol|fuel|welfare|hotel|\bparade\b|tower|chambers|apartment|housing|\bgate\b|parking|temple|mandir|masjid|dargah|\b(road|lane|marg|nagar|chowk|signal|naka|circle|galli|flyover|bridge|metro)$|restaurant|\bbar\b|\bcafe\b|dosa|stores?\b|academy|classes|garden|badminton|tennis|toilet|\btea\b|stud(io|y cent)|marriage|employees|union|associates|solutions|consult|agency|agent|\bpvt\b|\bllp\b|equipment|safety|services\b|toy library|book ?(shop|store)|school|college|vidyalay|\biit\b|institute|university|computer|bank\b/i
const LET = /\bchambers?\b|\btowers?\b|business (park|cent|bay)|plaza|commercial (complex|cent|building)|trade cent|corporate|shopping|\bmall\b/i
/** Names that leave no doubt, as long as none of the second list stands beside them. */
const SURE = /police (station|stn|chowk[iy]|head ?quarters|hq)|post office|fire (station|brigade)|\bward office/i, YET = /quarters?\b(?<!head ?quarters)|colony|\bbus\b|recreation|temple|society|\bchs\b|hospital|school|building|bistro|\bbar\b|\b(office|station|chowki|brigade) (road|lane|marg|chowk|gate)$/i
/** What the words before the name of a real one are. `null`: something else. */
export function civic(n: string, kind: number): Civic | null {
  if (kind > 9 && kind !== 16 || kind === 6 || kind === 2 && !/station|court/i.test(n)) return null; if ((SURE.test(n) ? YET : NOT).test(n) && !(/^(central|public|district|city|municipal).*library$/i.test(n))) return null
  if (/police (station|stn|chow[kd]?i|chowk[iy]|head ?quarters|hq|commissioner|cp office|office)|commiss?ioner of police|superintendent of police|traffic police|^police$|chowky?\b.*police|police.*chowk[iy]|police station/i.test(n)) return 'police'
  if (/high court|sessions? court|session court|(magistrate|megistrate).*court|metropolitan magistrate|railway court|small causes?|family court|(civil|criminal)( panvel)? court|civil (court|&)|juvenile court|labour court|co-?operative court|district court|^(vasai|panvel|vikhroli|andheri|kurla|mulund|dindoshi|borivali|kalyan|mazgaon|esplanade|bandra|bhoiwda|sewri|thane|virar|bhiwandi) (cmm )?court|cmm court/i.test(n)) return 'court'
  if (/post office|\bg\.?p\.?o\.?\b|head post|sub post/i.test(n)) return 'post'
  if (/fire (brigade|station)|agni ?shaman/i.test(n)) return 'fire'
  if (/library|granthalay|vachanalay|reading room/i.test(n)) return 'library'
  if (/ward office|municipal (corporation|council|head|office|building)|mahanagar ?palika|gram ?panchayat|nagar ?parishad|panchayat samiti|tah?sil|tehsil|collector'?s? office|collectorate|mantralaya|\brto\b|regional transport|passport (office|seva)|income tax|aay?a?kar bhavan|customs? house|registrar|talathi|municipal corporation|zilla parishad$|\b(bmc|mcgm)\b.*\bward\b|citizen facilit|employment exchange|post master general/i.test(n) && !/\bmarket\b|\bhall\b|theatre|pool|pump/i.test(n)) return 'ward'
  return null
}
/** A shopping centre, a small mall or a big store that a second source confirms (tools/city/centres.py): its board, how many floors have shops (0: not known), and the shops that are known to be in it, one after the other with a bar between: the floor or x, the letter of units.ts, the name. */
export type Centre = [name: string, x: number, z: number, floors?: number, known?: string, /** Of a factory that the map shows without a board: the board, its height, the way it looks and its width. */ y?: number, face?: number, wide?: number]
/** Those of one tile, each with its house. `own`: the rooms that are known already. */
export function civics<H extends House>(boards: Board[], houses: H[], X: number, Z: number, own: Room[] = [], on = hosts(boards, houses, X, Z), /** Only these shopping centres and big stores (centredata.ts), and nothing else; without a list everything but them. */ sure?: Centre[], /** What those of the list are. */ list: 'centre' | 'works' | 'club' = 'centre'): { room: Room; house: H; /** Whether the whole house is theirs, or homes lie above it. */ whole: boolean }[] {
  const of = new Map<H, { b: Board; k: Civic }>(), out: { room: Room; house: H; whole: boolean }[] = [], rank = (k: Civic) => ['court', 'fire', 'police', 'post', 'ward', 'library', ...VENUES].indexOf(k)
  /** Office buildings with many tenants, of which such an office is one. */ const let_ = new Set<H>()
  boards.forEach((b, n) => { const h = on[n]; if (!h) return; if (LET.test(b.name)) let_.add(h); const k = sure ? (list !== 'centre' || venue(b.name, b.kind) === 'centre') && sure.some(c => c[0] === b.name && Math.hypot(c[1] - b.x, c[2] - b.z) < 3) ? list : null : civic(b.name, b.kind) ?? venue(b.name, b.kind); if (!k || !sure && k === 'centre') return; const q = of.get(h); if (!q || rank(k) < rank(q.k)) of.set(h, { b, k }) })
  for (const [h, { b, k }] of of) { if ((k === 'ward' || k === 'post' || k === 'library') && let_.has(h)) continue; const out_ = VENUES.includes(k) // where the city goes out
    let a = 0; const r = h.r; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; a = Math.abs(a / 2); if (a < (out_ ? LEAST[k as Venue] : 30) || h.h < 2.4 || Math.max(h.x1 - h.x0, h.z1 - h.z0) > 170) continue
    const ring = Array.from(r, (v, i) => Math.round((v + (i % 2 ? Z : X)) * 100) / 100), m = r.length; let sum = 0; for (let i = 0, j = m - 2; i < m; j = i, i += 2) sum += r[j] * r[i + 1] - r[i] * r[j + 1]; const turn = sum > 0 ? 1 : -1
    let best = 1e9, x = b.x, z = b.z, face = b.face, wide = 3, edge: number[] | null = null; for (let i = 0; i < m; i += 2) { const ax = r[i], az = r[i + 1], bx = r[(i + 2) % m] - ax, bz = r[(i + 3) % m] - az, L = Math.hypot(bx, bz); if (L < 1.8) continue; const t = ((b.x - X - ax) * bx + (b.z - Z - az) * bz) / (L * L), e = Math.min(.5, (k === 'fire' ? 2.4 : 1.7) / L), u = Math.max(e, Math.min(1 - e, t)), d = Math.hypot(b.x - X - ax - bx * Math.max(0, Math.min(1, t)), b.z - Z - az - bz * Math.max(0, Math.min(1, t))); if (d < best) { best = d; edge = [ax, az, bx / L, bz / L, L, u * L]; x = ax + bx * u + X; z = az + bz * u + Z; face = Math.atan2(bz / L * turn, -bx / L * turn); wide = Math.min(k === 'fire' ? 7.2 : out_ ? 6.4 : k === 'court' || k === 'ward' ? 5 : 3.6, 2 * Math.min(u, 1 - u) * L - .2) } }
    if (edge) { // Its front lies between those of the shops in the same wall (units.ts: each reaches half way to the next board, or four metres), and covers whole bays of the wall (real/tile.worker.ts), so that no painted board is cut in two.
      const [ax, az, cx, cz, L, s0] = edge, near = boards.filter((o, i) => on[i] === h && o !== b && o.name !== b.name && (o.y ?? 3) < 6 && o.kind < 10).map(o => [(o.x - X - ax) * cx + (o.z - Z - az) * cz, Math.abs((o.x - X - ax) * cz - (o.z - Z - az) * cx)]).filter(o => o[1] < 1.2 && Math.abs(o[0] - s0) > 1).map(o => o[0])
      const lo = Math.max(0, ...near.filter(o => o < s0).map(o => Math.min((o + s0) / 2, o + 4))), hi = Math.min(L, ...near.filter(o => o > s0).map(o => Math.max((o + s0) / 2, o - 4))), n = Math.max(1, Math.round(L / (h.sort === 4 ? 5 : h.sort === 3 ? 1.9 : 2.7))), cell = L / n; let at = (lo + hi) / 2, w = hi - lo, top = -1e9
      for (let i = 0; i < n; i++) for (let m = 1; m * cell <= Math.max(wide, cell) + .1 && i + m <= n; m++) { const p = i * cell, q = p + m * cell, v = Math.min(m * cell, wide) - Math.abs((p + q) / 2 - s0) * .6; if (p >= lo - .05 && q <= hi + .05 && v > top) { top = v; at = (p + q) / 2; w = m * cell } }
      wide = Math.max(1.6, Math.min(w, Math.max(wide, cell)) - .04); at = Math.max(Math.min(.9, L / 2), Math.min(L - Math.min(.9, L / 2), at)); x = ax + cx * at + X; z = az + cz * at + Z
    }
    const room = hallRoom(b.name, 'civic', ring, h.h, x, z, face); if (own.some(q => q.id === room.id)) continue; const whole = out_ ? h.h < 12 || (h.sort ?? 3) > 2 && !let_.has(h) : (h.sort ?? 3) > 2 || h.h < 21; room.hall!.civic = k; room.hall!.wide = Math.max(1.6, wide); room.hall!.front = Math.max(2.1, Math.min(k === 'fire' ? 3.3 : 3, (b.y ?? 3.5) > 6 ? 3 : (b.y ?? 3.5) - .05, h.h - .3)); room.hall!.trade = out_ ? PIC[k as Venue] : k === 'post' || k === 'ward' ? 'n' : 'a' // which picture one sees through the glass (real/fronts.ts)
    const c = k === 'centre' || k === 'works' || k === 'club' ? sure!.find(c => c[0] === b.name && Math.hypot(c[1] - b.x, c[2] - b.z) < 3)! : null; if (c) room.hall!.known = c[4]
    room.tall = k === 'club' ? 1 : k === 'works' ? h.h < 9 || (h.sort ?? 3) > 3 ? 1 : Math.min(c![3] || 4, deskFloors(h.h)) : c ? Math.min(c[3] || (centreOf(b.name) === 'mall' ? 4 : centreOf(b.name) === 'arcade' && whole ? 3 : 2), deskFloors(h.h)) : out_ ? k === 'museum' && whole ? Math.min(3, deskFloors(h.h)) : 1 : whole ? Math.min(k === 'court' || k === 'ward' ? 8 : k === 'police' || k === 'fire' ? 4 : 3, deskFloors(h.h)) : Math.min(2, deskFloors(h.h)); room.hall!.tall = room.tall; out.push({ room, house: h, whole })
  } return out
}
/** How busy such a place is at an hour, 0 to 1. Police and fire brigade never sleep; the others have their hours, and most rest on Sunday. */
export function open_(k: Civic, h: number, day: number) {
  const up = (a: number, w: number) => Math.exp(-(((h - a) / w) ** 2)), from = (a: number, b: number) => Math.max(0, Math.min(1, (h - a) / .6, (b - h) / .6)), sunday = day === 0
  if (VENUES.includes(k)) return busy(k as Venue, h, day)
  if (k === 'jail') return .55 + .2 * up(13, 3)
  if (k === 'airport') return .35 + .45 * up(8.5, 2.6) + .45 * up(20, 3)
  return k === 'police' ? .3 + .35 * up(12, 3) + .4 * up(19.5, 3) : k === 'fire' ? .45 + .3 * up(11, 4) : k === 'court' ? sunday || day === 6 ? 0 : from(10, 17.8) * (.6 + .4 * up(12, 1.6)) : k === 'post' ? sunday ? 0 : from(9, 17.4) * (.45 + .5 * up(11.5, 1.6)) : k === 'ward' ? sunday ? 0 : from(9.6, 18) * (.5 + .45 * up(12, 1.8)) : from(8, 21) * (.35 + .4 * up(11, 2) + .5 * up(18, 2)) * (sunday ? .7 : 1)
}
