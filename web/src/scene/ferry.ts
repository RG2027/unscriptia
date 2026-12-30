import type { Act, Layout } from '../net'
import { type Place, type Pose, type Ride, type Seat } from './aboard'
import { weekday } from './real/busy'
import { clock } from './road'
import type { Spot } from './ride'

// The ferries: their real ways over the harbour and the creeks (OpenStreetMap), when they leave, where each boat is, and who sits where. No three.js here: the tests and the worker read this file too.
type P = [number, number]
/** From degrees to metres in the world: the same rule as in real/landmarks.ts. */
const at = (lat: number, lon: number): P => [-1000 - (lat - 18.88) * 110690, -2494.4 - (lon - 72.85) * 111320 * Math.cos(19.28 * Math.PI / 180)]
/** big: a wooden ferry with two decks, else an open launch. ends: its landings. v: metres a second. hours: first and last boat from the first landing. boats: how many are on the way, or `every`, seconds between two of them. wave: how much it rolls. */
export type Route = { id: string; name: string; ends: [string, string]; pts: P[]; big: boolean; v: number; rest: number; hours: [number, number]; boats?: number; every?: number; wave: number; bikes?: boolean; /** A white catamaran in place of the wooden boat: the same decks and seats. */ cat?: boolean; /** The hours at which boats leave the first landing, where a timetable is known; then hours and every count for nothing. */ at?: number[]; /** Closed on this day of the week: 0 is Sunday. */ shut?: number; /** No boats between these two dates, month and day: the high sea of the monsoon. */ rests?: [number, number]; /** Metres from the shore to the landing stage at both ends, and where its bridge meets the land. */ trim?: [number, number]; shore: [P, P] }
export const ROUTES: Route[] = [
  { id: 'elephanta', name: 'Elephanta ferry', ends: ['Gateway of India', 'Elephanta Island'], pts: [[18.92178, 72.83472], [18.9189, 72.83829], [18.91906, 72.83879], [18.94262, 72.91222], [18.94389, 72.91357], [18.97201, 72.92669], [18.97225, 72.92703], [18.97255, 72.9303], [18.97241, 72.93096]].map(q => at(q[0], q[1])), big: true, v: 5.2, rest: 75, hours: [9, 14], every: 360, wave: 1, shut: 1, trim: [24, 9], shore: [at(18.92180, 72.83469), [-11227, -11001]] },
  { id: 'mandwa', name: 'Mandwa ferry', ends: ['Gateway of India', 'Mandwa Jetty'], pts: [[18.92322, 72.834465], [18.923265, 72.834988], [18.923148, 72.835245], [18.922877, 72.835445], [18.922312, 72.835927], [18.91894, 72.83843], [18.810436, 72.883743], [18.809623, 72.884504], [18.808946, 72.88517], [18.808404, 72.88517], [18.808349, 72.884504], [18.808349, 72.88321]].map(q => at(q[0], q[1])), big: true, cat: true, v: 8.1, rest: 70, hours: [6.25, 20.25], at: [6.25, 7, 7.75, 8.25, 8.5, 9.25, 10, 10.25, 10.75, 11.25, 12, 12.25, 12.75, 13.25, 14, 14.25, 15, 15.5, 16, 16.25, 16.5, 17, 17.5, 18, 18.5, 19.25, 20.25], wave: .8, rests: [526, 831], shore: [[-5753, -852.5], [6931, -5974.5]] },
  { id: 'madh', name: 'Versova to Madh ferry', ends: ['Versova Jetty', 'Madh Jetty'], pts: [at(19.14363, 72.80343), at(19.14436, 72.80248)], big: false, v: 2.6, rest: 42, hours: [5, 24], boats: 2, wave: .35, bikes: true, shore: [[-30178.500, 2390], [-30282, 2519]] },
  { id: 'manori', name: 'Marve to Manori ferry', ends: ['Marve Jetty', 'Manori Jetty'], pts: [[19.19953, 72.79839], [19.19967, 72.79819], [19.19974, 72.79795], [19.19916, 72.79299], [19.19914, 72.79283]].map(q => at(q[0], q[1])), big: false, v: 3, rest: 50, hours: [5.5, 23], boats: 2, wave: .4, bikes: true, shore: [[-36359, 2928], [-36299, 3544]] },
  { id: 'gorai', name: 'Borivali to Gorai ferry', ends: ['Borivali Jetty', 'Gorai Jetty'], pts: [[19.23368, 72.82339], [19.2341, 72.82247], [19.23479, 72.82114], [19.23592, 72.81944], [19.23641, 72.81872]].map(q => at(q[0], q[1])), big: false, v: 3, rest: 50, hours: [5, 23], boats: 3, wave: .3, bikes: true, trim: [13, 0], shore: [[-40150.500, 304], [-40437, 802]] },
]
/** Half the width of a boat at its middle, how far it turns out, half the width of a landing stage, and half its length. */
export const SIZE = { big: { half: 2.62, turn: 17, stage: 2, long: 10 }, small: { half: 1.62, turn: 9, stage: 1.6, long: 7 } }
const len = (p: P[]) => { const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return s }
function on(p: P[], s: number[], d: number): P { let i = 1, j = s.length - 1; while (i < j) { const m = i + j >> 1; if (s[m] < d) i = m + 1; else j = m } const k = Math.max(0, Math.min(1, (d - s[i - 1]) / (s[i] - s[i - 1] || 1))); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k] }
/** The way of a boat, once round: it begins beside the first landing, goes over on the right, turns, lies beside the second landing with that on its right, and comes back. */
export type Loop = { r: Route; pts: P[]; s: number[]; /** Metres to the second landing, and once round. */ half: number; all: number; /** The two landing stages: their middle and the way from there to the water. */ stages: { x: number; z: number; turn: number }[]; /** Seconds over and back, and for one round with both rests. */ over: number; back: number; round: number }
const PULL = .16
/** Seconds for d metres from rest to rest, and the metres done after t of them. */
export const takes = (d: number, v: number) => d > v * v / PULL ? d / v + v / PULL : 2 * Math.sqrt(d / PULL)
export function gone(d: number, v: number, t: number) { const T = takes(d, v), top = Math.min(v, Math.sqrt(d * PULL)), up = top / PULL; return t <= 0 ? 0 : t >= T ? d : t < up ? PULL * t * t / 2 : t > T - up ? d - PULL * (T - t) ** 2 / 2 : top * (t - up / 2) }
const loops = new Map<string, Loop>()
export function loop(r: Route): Loop {
  const had = loops.get(r.id); if (had) return had; const { half, turn: R, stage } = r.big ? SIZE.big : SIZE.small, n = r.pts.length, away = R + half + stage + .4
  // The middle line without its corners, from where the boat has turned out to where it turns in.
  const s0 = len(r.pts), [cut, end] = r.trim ?? [0, 0], L = s0[n - 1] - cut - end, step = Math.min(12, L / 12), m = Math.max(2, Math.round(L / step)), raw = Array.from({ length: m + 1 }, (_, i) => on(r.pts, s0, cut + L * i / m)), w = Math.min(9, m >> 2), soft = raw.map((_, i) => { const k = Math.min(w, i, m - i); let x = 0, z = 0; for (let j = i - k; j <= i + k; j++) { x += raw[j][0]; z += raw[j][1] } return [x / (2 * k + 1), z / (2 * k + 1)] as P }), s1 = len(soft), L1 = s1[m], a = on(soft, s1, away), b = on(soft, s1, L1 - away)
  const mid = [a, ...soft.filter((_, i) => s1[i] > away + 4 && s1[i] < L1 - away - 4), b], dir = (i: number) => { const p = mid[Math.max(0, i - 1)], q = mid[Math.min(mid.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l] }
  // On the right of its way: x is to the left of whoever looks along z.
  const lane = (k: 1 | -1) => mid.map((p, i) => { const [dx, dz] = dir(i); return [p[0] - dz * R * k, p[1] + dx * R * k] as P }), bow = (p: P, dx: number, dz: number) => Array.from({ length: 15 }, (_, i) => { const f = Math.PI * (i + 1) / 16, c = Math.cos(f) * R, e = Math.sin(f) * R; return [p[0] - dz * c + dx * e, p[1] + dx * c + dz * e] as P })
  const [ax, az] = dir(0), [bx, bz] = dir(mid.length - 1), tipA = bow(a, -ax, -az), tipB = bow(b, bx, bz), pts: P[] = [...tipA.slice(7), ...lane(1), ...tipB, ...lane(-1).reverse(), ...tipA.slice(0, 8)], s = len(pts), all = s[s.length - 1], apex = tipA.slice(7).length + mid.length + 7
  const h = s[apex], over = takes(h, r.v), back = takes(all - h, r.v), stages = [{ p: a, x: -ax, z: -az }, { p: b, x: bx, z: bz }].map(q => ({ x: q.p[0] + q.x * away, z: q.p[1] + q.z * away, turn: Math.atan2(-q.x, -q.z) }))
  const out: Loop = { r, pts, s, half: h, all, stages, over, back, round: over + back + 2 * r.rest }; loops.set(r.id, out); return out
}
export const everyOf = (r: Route) => r.every ?? loop(r).round / r.boats!
/** When the boats leave the first landing, in seconds of a town day that begins at the hour of the start. */
const times = new Map<string, number[]>()
export function leaves(l: Pick<Layout, 'minute' | 'startHour'>, r: Route) { const key = r.id + l.minute + ' ' + l.startHour, had = times.get(key); if (had) return had; const h = l.minute * 60, out: number[] = [], e = r.at ? 1 : everyOf(r), put = (s: number) => out.push(((s - l.startHour * h) % (24 * h) + 24 * h) % (24 * h)); if (r.at) for (const a of r.at) put(a * h); else for (let s = r.hours[0] * h; s <= r.hours[1] * h; s += e) put(s); times.set(key, out); return out }
/** Where a boat is. leg 0: at the first landing or on the way from it, 1: the other way. left: seconds until it leaves or arrives. */
export type Boat = { id: string; r: Route; x: number; z: number; turn: number; v: number; leg: 0 | 1; stands: boolean; left: number; s: number; last: boolean }
/** Seconds that a big boat lies at the Gateway at the end of its round, until the last passenger is ashore. */
const EMPTIES = 22
function put(o: Loop, s: number, id: string): Boat | null {
  const { r } = o, over = s >= o.round; if (s < 0 || s >= o.round + (r.big ? EMPTIES : 0)) return null; let d = 0, v = 0, leg: 0 | 1 = 0, stands = true, left = 0; const run = (from: number, D: number, t: number, T: number) => { d = from + gone(D, r.v, t); v = (gone(D, r.v, t + .05) - gone(D, r.v, t - .05)) / .1; stands = false; left = T - t }
  if (over) { d = o.all; leg = 1 } else if (s < r.rest) left = r.rest - s; else if (s < r.rest + o.over) run(0, o.half, s - r.rest, o.over); else if (s < 2 * r.rest + o.over) { d = o.half; leg = 1; left = 2 * r.rest + o.over - s } else { leg = 1; run(o.half, o.all - o.half, s - 2 * r.rest - o.over, o.back) }
  const p = on(o.pts, o.s, d), a = on(o.pts, o.s, d < 2 ? d + o.all - 2 : d - 2), b = on(o.pts, o.s, d > o.all - 2 ? d + 2 - o.all : d + 2); return { id, r, x: p[0], z: p[1], turn: Math.atan2(b[0] - a[0], b[1] - a[1]), v, leg, stands, left, s, last: leg === 1 && !stands }
}
/** Today in Mumbai, as month and day: 526 is the 26th of May. */
export const today = { md: () => { const d = new Date(Date.now() + 19800000); return (d.getUTCMonth() + 1) * 100 + d.getUTCDate() } }
export const monsoon = (r: Route) => { const d = r.rests && today.md(); return !!d && d >= r.rests![0] && d <= r.rests![1] }
const shut = (l: Layout, r: Route, t: number) => r.shut !== undefined && weekday(l, t) === r.shut || monsoon(r)
/** One boat by its name: the route and the time it left, in whole seconds of the city's clock. */
export function boatOf(l: Layout, id: string, t: number): Boat | null { const [n, k] = id.split(' '), r = ROUTES.find(q => q.id === n); if (!r) return null; const day = l.minute * 1440, from = leaves(l, r)[+k]; if (from === undefined) return null; const s = ((t - from) % day + day) % day; return shut(l, r, t - s) ? null : put(loop(r), s, id) }
/** All boats that are on their way now. */
export function boats(l: Layout, t: number, only?: Route): Boat[] { return (only ? [only] : ROUTES).flatMap(r => leaves(l, r).flatMap((_, k) => boatOf(l, r.id + ' ' + k, t) ?? [])) }

// --- on board ---
/** Heights of the decks over the water, and how far one can walk on them: half the width, back and front. */
export const DECK = { low: 1.3, high: 3.62, top: 5.86, small: .62, roof: 2.72 }
/** Half the width of the hull at z, at the height of its deck. */
export function beam(big: boolean, z: number) { const [w, a, b] = big ? [2.62, -8.4, 10.2] : [1.62, -5.4, 6.6], m = big ? 1 : .6; if (z < a || z > b) return 0; const f = z > m ? 1 - ((z - m) / (b - m)) ** 2.3 : 1 - .2 * ((m - z) / (m - a)) ** 2; return w * Math.max(0, f) }
type Rect = [x0: number, x1: number, z0: number, z1: number]
/** Rows of benches: z of the middle, on both sides of the aisle. */
export const ROWS = { low: [-5.6, -4.2, -2.8, -1.4, 0, 1.4, 2.8], high: [-5.9, -4.6, -3.3, -2, -.7, .6, 1.9] }
const deckOf = (r: Route, part: number) => !r.big ? 'small' : part ? 'high' : 'low'
const solids: Record<string, Rect[]> = {
  low: [...ROWS.low.flatMap(z => [[.42, 2.7, z - .25, z + .3], [-2.7, -.42, z - .25, z + .3]] as Rect[]), [-.55, .55, -8.4, -6.9]],
  high: [...ROWS.high.flatMap(z => [[.42, 2.7, z - .25, z + .3], [-2.7, -.42, z - .25, z + .3]] as Rect[]), [-.5, .5, 4.9, 5.6], [-2.4, -1.3, 2.7, 4.2]],
  small: [[1.0, 2, -4.2, 3.3], [-2, -1.0, -4.2, 3.3], [-.4, .4, -1.5, .9], [-.4, .4, -5, -4.4], [-.3, .3, 1.8, 3.4]],
}
export function open(r: Route, part: number, x: number, z: number) { const d = deckOf(r, part), wide = d === 'high' ? (z > -7.4 && z < 5.7 ? 2.3 : 0) : beam(r.big, z) - .42; if (Math.abs(x) > wide || d === 'low' && (z > 8.4 || z < -7.6) || d === 'small' && (z > 4.9 || z < -4.9)) return false; return !solids[d].some(q => x > q[0] - .14 && x < q[1] + .14 && z > q[2] - .1 && z < q[3] + .1) }
/** Places for passengers: on the benches, then on their feet at the rail and in front. */
const kept = new Map<string, Spot[]>()
export function spots(r: Route, part: number): Spot[] {
  const d = deckOf(r, part), had = kept.get(d); if (had) return had; const out: Spot[] = []; let n = 0; const luck = () => (++n * .6180340) % 1, add = (x: number, z: number, face: number, look: number, a: number, b: number) => out.push({ x, z, face, look, much: a + (b - a) * luck(), door: d === 'small' ? 2.4 : 6 })
  if (d === 'small') { for (const s of [-1, 1]) for (let i = 0; i < 9; i++) add(s * 1.1, -3.7 + i * .8, -s * Math.PI / 2, 1, .05, .7); for (const [x, z, f] of [[.68, 2.2, .9], [-.68, 2.9, -.8], [.3, 4.0, .1], [-.5, 1.3, 2.4], [.5, -2.3, 1.2], [-.45, -2.9, -1.9], [.2, -3.4, 3]]) add(x, z, f, 0, .35, 1) }
  else { for (const z of ROWS[d]) for (const s of [-1, 1]) for (const x of [.72, 1.28, 1.84]) add(s * x, z, 0, 1, x > 1.5 ? .02 : .15, x > 1.5 ? .5 : .85); for (const [x, z, f] of d === 'low' ? [[1.3, 5.2, .9], [-1.2, 5.5, -1.1], [.5, 6.4, .2], [-.4, 4.4, -.4], [1.6, 4.2, 1.4], [-1.6, 4.3, -1.5]] : [[1.95, -6.9, 2.2], [-1.9, -6.9, -2.4], [.3, -7, 3.1], [1.95, 3.2, 1.5], [2, 4.4, 1.2], [.2, 3.4, .1]]) add(x, z, f, 0, .45, 1) }
  for (const q of out) if (d === 'high' && q.look === 1 && q.z > 1.8 && Math.abs(q.x) < 1.5) q.much = 9 // kept free for the people of the city
  kept.set(d, out); return out
}
/** Somebody of the city on the way: from the landing stage over the rail to one of the seats that are kept free, and out again at the other side. */
export function onFerry(l: Layout, act: Act, t: number): { x: number; z: number; h: number; face: number } {
  const [n, k, seat] = act.ride!.ferry!, r = ROUTES.find(q => q.id === n), T = Math.min(t, act.until), b = r && boatOf(l, n + ' ' + k, T), a = act.ride!.a ?? [act.x, act.z], stage = act.up ?? 1.12
  if (!b) { const k = Math.max(0, Math.min(1, (T - act.t0) / Math.max(1, act.until - act.t0))); return { x: a[0] + (act.x - a[0]) * k, z: a[1] + (act.z - a[1]) * k, h: stage, face: act.face } }
  const free = spots(r!, 1).filter(q => q.much > 1), q = free[seat % free.length], c = Math.cos(b.turn), s = Math.sin(b.turn), at = (x: number, z: number) => [b.x + x * c + z * s, b.z - x * s + z * c], f = float(b, T)
  const first = (T - act.t0) < (act.until - T), left = Math.max(0, first ? T - act.t0 : act.until - T), from = first ? a : [act.x, act.z], door = at(-beam(true, 6) + .35, 6), place = at(q.x, q.z), u = Math.min(1, left / 2.4), v = Math.max(0, Math.min(1, (left - 2.4) / 3)), way = v > 0 ? [door[0] + (place[0] - door[0]) * v, door[1] + (place[1] - door[1]) * v] : [from[0] + (door[0] - from[0]) * u, from[1] + (door[1] - from[1]) * u]
  return { x: way[0], z: way[1], h: v > 0 ? DECK.low + (DECK.high - DECK.low) * v + f.y - q.z * Math.sin(f.pitch) * v : stage + (DECK.low + f.y - stage) * u, face: v >= 1 ? b.turn + q.face : Math.atan2(door[0] - from[0], door[1] - from[1]) + (first ? 0 : Math.PI) }
}
export const floorOf = (r: Route, part: number) => DECK[deckOf(r, part) as 'low' | 'high' | 'small']
/** From a place to the landing: along the aisle to the gap in the rail, and over. */
export function way(r: Route, q: Spot, side: number): P[] { const w = beam(r.big, q.door); return [[q.x, q.z], ...(q.look === 1 ? [[r.big ? 0 : Math.sign(q.x) * .5, q.z - (r.big ? 0 : 0)] as P] : []), [0, q.door - .8], [side * (w - .3), q.door], [side * (w + 1.6), q.door + .4]] }
const PLACES: Record<'big' | 'small', (Place & { part: number })[]> = {
  big: [
    { id: 'upper', name: 'Sit on the upper deck', part: 1, x: 1.84, z: .62, yaw: .62, tilt: -.06, high: 1.2 }, { id: 'captain', name: 'Stand beside the captain', part: 1, x: 1.2, z: 4.7, yaw: -.12, tilt: -.1, high: 1.62 },
    { id: 'bow', name: 'Go to the bow', part: 0, x: .1, z: 7.3, yaw: .1, tilt: -.06, high: 1.6 }, { id: 'bench', name: 'Sit on the lower deck', part: 0, x: -1.84, z: 1.42, yaw: -.85, tilt: -.05, high: 1.2 }, { id: 'stern', name: 'Look back from the stern', part: 1, x: -.9, z: -7.0, yaw: 3.0, tilt: -.16, high: 1.6 },
  ],
  small: [{ id: 'seat', name: 'Take a seat', part: 0, x: 1.1, z: .9, yaw: -.95, tilt: -.08, high: 1.16 }, { id: 'bow', name: 'Go to the bow', part: 0, x: .1, z: 4.4, yaw: .05, tilt: -.08, high: 1.6 }, { id: 'stern', name: 'Stand beside the boatman', part: 0, x: .75, z: -4.1, yaw: -.12, tilt: -.1, high: 1.62 }],
}
/** How it lies on the water: it rolls and nods with the waves, and leans a little when it turns. */
export function float(o: Boat, t: number) { const w = o.r.wave, p = o.r.id.length * 1.7 + (+o.id.split(' ')[1]) * 2.1; return { y: w * (.09 * Math.sin(t * .83 + p) + .04 * Math.sin(t * 1.37 + p * 2)) - .02, pitch: w * (.02 * Math.sin(t * .83 + p + 1.2) + .009 * Math.sin(t * 1.7 + p)) - .006 * Math.min(1, o.v / 4), roll: w * (.028 * Math.sin(t * .61 + p) + .012 * Math.sin(t * 1.13 + p * 3)) } }
/** How full, 0 to 1. */
export function inFerry(r: Route, h: number, day: number) { const wk = day === 0 || day === 6; return r.big ? (h < 12 ? .95 : h < 16 ? .85 : .6) * (wk ? 1 : .72) : (h > 7 && h < 10.5 || h > 17 && h < 20.5 ? .95 : h < 6 || h > 22 ? .25 : .55) * (wk ? 1 : .9) }
export const ferrySeat = (b: { id: string; r: Route }): Seat => ({ kind: 'ferry', id: b.id, part: b.r.big ? 1 : 0 })
const words = (b: Boat) => ({ to: b.r.ends[b.leg === 0 ? 1 : 0], here: b.r.ends[b.leg] })
/** One boat for each way: the one that leaves next, or has the longest way before it. */
/** For each route the boat to get into, and for the long way to the island also the one that is nearly there. */
export function ferryChoices(l: Layout, t: number) { return ROUTES.flatMap(r => { const all = boats(l, t, r).filter(b => !(b.last && b.left < 25) && b.s < loop(r).round), best = all.sort((a, b) => Number(b.stands) - Number(a.stands) || (a.stands ? b.left - a.left : a.s - b.s))[0], soon = r.big ? all.filter(b => b !== best && !b.stands && b.leg === 0 && b.left > 40).sort((a, b) => a.left - b.left)[0] : undefined; return [best ?? null, ...(soon ? [soon] : [])].map(best => ({ r, boat: best ?? null, shut: shut(l, r, t), ...(best ? words(best) : { to: r.ends[1], here: r.ends[0] }) })) }) }
/** A ferry that lies beside its landing near a point: one can get in. */
export function ferryBeside(l: Layout, x: number, z: number, t: number): { seat: Seat; name: string } | null { for (const r of ROUTES) { if (!loop(r).stages.some(q => Math.hypot(q.x - x, q.z - z) < 40)) continue; const b = boats(l, t, r).find(b => b.stands && b.left > 1.5 && Math.hypot(b.x - x, b.z - z) < 38); if (b) return { seat: ferrySeat(b), name: `${r.name.split(' ferry')[0]} ferry to ${words(b).to}` } } return null }
export function ferryPose(l: Layout, id: string, t: number): Pose | null { const b = boatOf(l, id, t); return b && { x: b.x, z: b.z, turn: b.turn, moving: b.v, ...float(b, t) } }
/** A boat to ride in, on one of its decks. */
export function ferryRide(l: Layout, seat: Seat): Ride | null {
  const r = ROUTES.find(q => q.id === seat.id.split(' ')[0]); if (!r) return null; const list = PLACES[r.big ? 'big' : 'small'], part = seat.part
  return {
    seat, floor: floorOf(r, part), half: [r.big ? 2.7 : 1.7, r.big ? 8 : 5], away: [22, -14, 8], places: list, partFor: id => list.find(p => p.id === id)?.part ?? part,
    step: (x, z, dx, dz) => open(r, part, x + dx, z + dz) ? [x + dx, z + dz] : open(r, part, x + dx, z) ? [x + dx, z] : open(r, part, x, z + dz) ? [x, z + dz] : [x, z],
    pose: t => ferryPose(l, seat.id, t),
    news: t => { const b = boatOf(l, seat.id, t), title = b ? `Ferry to ${words(b).to}` : r.name; if (!b) return { title, text: '', left: 0, next: '', gone: `${r.ends[0]}. This boat rests now.` }; return { title, text: b.stands ? `At ${words(b).here}, leaves in ${clock(b.left)}` : `${words(b).to} in ${clock(b.left)}`, left: b.left, next: '', gone: b.last && b.left < 1.2 ? `${r.ends[0]}. You are ashore again.` : null } },
  }
}
