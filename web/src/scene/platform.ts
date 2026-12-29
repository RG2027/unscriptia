import type { Layout, Line } from '../net'
import { out } from './aboard'
import { inTrain, leg, platform as full, weekday } from './real/busy'
import { IN, platformSide, runOf, seedOf } from './ride'
import { coachAt, COACH, DECK, inside, LONG, PLAT, platform, STAIR, type Frame, type Ref } from './rails'
import { late, runFrom, startOf } from './timetable'

// What happens on a platform when a train comes in: people step out and go up the stairs, over the bridge and down to the street, and those who waited get in. All of it follows from the timetable, so everybody sees the same. No three.js here: the tests read this file too.

// --- the coaches that are for some only ---
export type For = 'women' | 'part' | 'senior' | null
/** The number of a coach as the platforms count it, 1 at the end towards Churchgate or CSMT. */
export const number = (line: Pick<Line, 'way'>, coach: number) => line.way > 0 ? coach + 1 : LONG - coach
/** Coach 10 from Churchgate is for women, 11 has a part for them (Western Railway, 2022), and 7 has the rooms of the elderly and of those with a disability. */
export const forWhom = (line: Pick<Line, 'way'>, coach: number): For => ({ 10: 'women', 11: 'part', 7: 'senior' } as const)[number(line, coach) as 7] ?? null
/** Is this number a woman (moving.ts, People)? */
export const she = (id: number) => id % 5 < 2
/** The same person as a woman. */
export const woman = (id: number) => id - id % 5 + (id % 5) % 2
/** In which end of the coach the part for women is: 1 its front. */
export const partEnd = (line: Pick<Line, 'way'>) => line.way > 0 ? -1 : 1
/** Where a coach stands from its middle that is for women only: from and to, or null. */
export function herPlaces(line: Pick<Line, 'way'>, coach: number): [number, number] | null { const q = forWhom(line, coach), e = partEnd(line); return q === 'women' ? [-11, 11] : q === 'part' ? e > 0 ? [3.45, 11] : [-11, -3.45] : null }
/** May he use this door? */
export const welcome = (line: Pick<Line, 'way'>, coach: number, door: number, id: number) => { const h = herPlaces(line, coach); return forWhom(line, coach) !== 'senior' && (she(id) || !h || door < h[0] || door > h[1]) }

// --- trains at a platform ---
export type Door = { x: number; z: number; coach: number; at: number }
/** A train that stands at a station or left it a short while ago. at, until: when it stopped and when it goes. */
export type Halted = { id: string; line: Line; k: number; at: number; until: number; key: string; side: number; doors: Door[]; out: number; last: boolean; y: number }
/** So long after a train has come somebody from it may still be on the way out. */
const LATER = 240
const known = new Map<string, Halted | null>(); let when = 0
/** All trains that came to this station in the last minutes, and those that come within the next `ahead` seconds. */
export function halted(l: Layout, f: Frame, t: number, ahead = 0): Halted[] {
  if (when !== late.n) { known.clear(); when = late.n } const list: Halted[] = []; for (const line of l.trains.lines) {
    const n = line.stops?.findIndex(q => q[0] === f.area) ?? -1; if (n < 0) continue; const key = platform(f.area, line.corr ?? 'W', line.track); if (!f.tracks.some(q => q.key === key)) continue
    const s = line.stops[n], to = runFrom(l, line, t - s[2] + 1e-6 + ahead); for (let k = runFrom(l, line, t - s[2] - LATER); k < to; k++) { const id = `${f.key} ${line.id} ${k}`; let h = known.get(id); if (h === undefined) { if (known.size > 90) known.clear(); known.set(id, h = halt(l, f, line, k, n, key)) } if (h) list.push(h) }
  } return list
}
function halt(l: Layout, f: Frame, line: Line, k: number, n: number, key: string): Halted | null {
  const from = startOf(l, line, k), s = line.stops[n], at = from + s[2], until = from + s[3], tr = runOf(l, line.id, k, at + .5); if (!tr) return null; let side = 0; for (const c of [5, 3, 8, 1, 10]) if (!side) side = platformSide(coachAt(tr, ((LONG - 1) / 2 - c) * COACH)); if (!side) return null
  const doors: Door[] = []; let y = 0; for (let c = 0; c < LONG; c++) { const q = coachAt(tr, ((LONG - 1) / 2 - c) * COACH); y = q.y; for (const d of IN.doors) { const [x, z] = out(q, side * 1.75, d); if ([1.75, 2.6, 3.4, 4.8].some(far => { const [a, b] = f.in(...out(q, side * far, d)); return f.s.plats.some(p => inside(p, a, b)) })) doors.push({ x, z, coach: c, at: d }) } }
  if (!doors.length) return null
  // How many get out at each door: as full as the train came, and as much as goes on at this station.
  const g = leg(l, line, k, at), last = n === line.stops.length - 1, day = weekday(l, at), came = n ? inTrain(l, line, n - 1, g.h, day) : 0, many = last ? 10 * came : 8 * came * (.2 + .8 * full(f.area, g.h, day, f.key[0]))
  return { id: line.id + ' ' + k, line, k, at, until, key, side, doors, out: many, last, y }
}

// --- ways over a station ---
/** Points in the frame of the station, with the height of the floor there. */
export type Way = { p: [number, number, number][]; L: number }
const way = (p: [number, number, number][]): Way => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return { p, L } }
/** Somebody `d` metres along a way: where, how high, and the way he looks, on the map. */
export function along(f: Frame, w: Way, d: number): { x: number; y: number; z: number; turn: number } {
  let i = 1; d = Math.max(0, Math.min(w.L, d)); for (; i < w.p.length - 1; i++) { const n = Math.hypot(w.p[i][0] - w.p[i - 1][0], w.p[i][1] - w.p[i - 1][1]); if (d <= n) break; d -= n }
  const a = w.p[i - 1], b = w.p[i], u = Math.min(1, d / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1)), [x, z] = f.out(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u); return { x, z, y: a[2] + (b[2] - a[2]) * u, turn: Math.atan2(b[0] - a[0], b[1] - a[1]) + f.ang }
}
/** The two edges of a platform at one x, or null beyond its end. */
function span(p: [number, number][], x: number): [number, number] | null { const z: number[] = []; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][0] > x !== p[j][0] > x) z.push(p[i][1] + (p[j][1] - p[i][1]) * (x - p[i][0]) / (p[j][0] - p[i][0])); return z.length > 1 ? [Math.min(...z), Math.max(...z)] : null }
/** From a point of a platform to the stairs, over the bridge and down to the street. `r`: two numbers from 0 to 1 that spread the people. Null where no stairs lead down to this platform. */
export function wayOut(f: Frame, x: number, z: number, r: number, r2: number, home = true): Way | null {
  const { s, y } = f, b = s.bridge, low = b.x - STAIR + .8, up = b.x - 1.4, top = DECK + y, on = (q: number, e = 0) => s.plats.find(p => { const h = span(p, q); return h && z > h[0] - 2.4 - e && z < h[1] + 2.4 + e }), plat = on(x) ?? on(x, 2); if (!plat) return null
  const at = span(plat, low) ?? span(plat, low - 1.5); if (!at) return null; const foot = b.feet.filter(q => q > at[0] - .5 && q < at[1] + .5).sort((p, q) => Math.abs(p - z) - Math.abs(q - z))[0]; if (foot === undefined) return null
  const p: [number, number, number][] = [[x, z, PLAT + y]], side = (q: number): number => { const h = span(plat, q) ?? at, mid = (h[0] + h[1]) / 2, half = (h[1] - h[0]) / 2, s = z > mid ? 1 : -1; return mid + s * Math.max(.2, Math.min(half - 1.1, half * .35 + r * half * .5)) }, end = low - 1.6 - r2 * 1.4, step = end > x ? 9 : -9
  for (let q = x + step * .3; step > 0 ? q < end : q > end; q += step) p.push([q, side(q), PLAT + y]) // along the platform, past the stairs on his own side
  const j = foot + (r - .5) * 1.5; p.push([end, (side(end) + j) / 2, PLAT + y], [low, j, PLAT + y], [up, j, top]); if (!home) return way(p)
  const exit = b.z[r2 < .5 ? 0 : 1], X = b.x + (r - .5) * 1.8, J = exit + (r - .5) * 1.4; p.push([X, j, top], [X, J, top], [up, J, top], [low, J, 0], [low - 6, J + (exit === Math.max(...b.z) ? 3 : -3), 0]); return way(p)
}

// --- who gets out ---
export type Walker = { x: number; y: number; z: number; turn: number; id: number; gone: number }
const rnd = (a: number, b: number) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35); h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296 }
const ways = new Map<string, Way | null>()
/** Everybody who has stepped out of a train and is on his way, less than r metres from a point: at most `most` of them. own: the coach that the viewer rides in, where its own people do this. */
export function leaving(f: Frame, h: Halted, t: number, x: number, z: number, r: number, most: number, own = -1): Walker[] {
  const list: Walker[] = [], s = t - h.at; if (s < .8 || !h.doors.length) return list
  for (let i = 0; i < h.doors.length && list.length < most; i++) { const d = h.doors[i]; if (Math.abs(d.x - x) + Math.abs(d.z - z) > r * 1.5 + s * 1.7 || d.coach === own && s < 14) continue
    const seed = seedOf(h.line, h.k, d.coach) + Math.round(d.at * 10), n = Math.floor(h.out * (.5 + rnd(seed, 3)) + rnd(seed, 4)); for (let j = 0; j < n && list.length < most; j++) {
      const from = 1 + j * .75 + rnd(seed, j + 9) * .5; if (s < from) break; const w0 = `${h.id} ${f.key} ${i} ${j}`; let w = ways.get(w0); if (w === undefined) { if (ways.size > 2500) ways.clear(); const [a, b] = f.in(d.x, d.z); ways.set(w0, w = wayOut(f, a, b, rnd(seed, j + 40), rnd(seed, j + 70))) } if (!w) continue
      const v = 1.15 + rnd(seed, j + 100) * .5, gone = (s - from) * v; if (gone > w.L) continue; const p = along(f, w, gone); if (Math.hypot(p.x - x, p.z - z) > r) continue; let id = 1000 + Math.floor(rnd(seed, j + 200) * 1985); if (!welcome(h.line, d.coach, d.at, id)) id = woman(id); list.push({ ...p, id, gone })
    } } return list
}

// --- who gets in ---
/** Somebody who waits: his spot, the way he looks, his number, and how patient he is (0 to 1). */
export type Waiter = { x: number; z: number; face: number; track: Ref; id: number; wish: number }
/** What he does when this train stands before him: null while he still waits, else where he is on the way to the door. in: he is in the train. since: when he came to his spot. */
export function boarding(h: Halted, w: Waiter, t: number, since = -1e9): { x: number; z: number; turn: number; gone: number; in: boolean } | null {
  if (h.last || t >= h.until + 2 || !h.doors.length) return null; const go = Math.max(h.at + 2.5 + w.wish * 6, since); if (t < go) return null
  let d: Door | null = null, best = 1e9; for (const q of h.doors) { const e = Math.hypot(q.x - w.x, q.z - w.z); if (e < best && welcome(h.line, q.coach, q.at, w.id)) { best = e; d = q } } if (!d) return null
  const v = Math.min(3.4, Math.max(1.2, best / Math.max(1, h.until - 1.5 - go))), gone = (t - go) * v; if (best / v > h.until - go) return null /* too far away: the next one */; const u = Math.min(1, gone / Math.max(.01, best)); return { x: w.x + (d.x - w.x) * u, z: w.z + (d.z - w.z) * u, turn: Math.atan2(d.x - w.x, d.z - w.z), gone, in: gone > best }
}
/** What somebody does s seconds after the last train has left, who wants to be at his spot `stays` seconds after it: the way he comes there, or for how many seconds he has been there; null while he is not in sight. */
export function coming(f: Frame, w: Waiter, stays: number, s: number): { x: number; y: number; z: number; turn: number; gone: number } | number | null {
  if (stays <= 0) return 1e9; const id = `${f.key} ${w.x.toFixed(1)} ${w.z.toFixed(1)}`; let q = ways.get(id); if (q === undefined) { if (ways.size > 2500) ways.clear(); const [a, b] = f.in(w.x, w.z); ways.set(id, q = wayOut(f, a, b, rnd(w.id, 1), rnd(w.id, 2), false)) }
  if (!q) return s >= stays ? s - stays : null; const v = 1.3, at = Math.max(stays, q.L / v + 1); if (s >= at) return s - at; const left = (at - s) * v; if (left > q.L) return null; const p = along(f, q, left); return { ...p, turn: p.turn + Math.PI, gone: q.L - left }
}
/** The door of a standing train that somebody on foot walks into: the train, the coach and the side, or null. */
export function doorAt(list: Halted[], t: number, x: number, z: number, dx: number, dz: number): { id: string; coach: number; side: number } | null {
  let best = null, d = 1.1; for (const h of list) if (t > h.at + .5 && t < h.until - .3 && !h.last) for (const q of h.doors) { const ex = q.x - x, ez = q.z - z, e = Math.hypot(ex, ez); if (e < d && (e < .5 || (ex * dx + ez * dz) / e > .35)) { d = e; best = { id: h.id, coach: q.coach, side: h.side } } } return best
}
