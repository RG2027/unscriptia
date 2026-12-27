import type { Act, Layout } from '../net'
import { type Pose, type Ride, type Seat } from './aboard'
import { METRO_REST, metroLineOf, metroRide, metroStarts, type Shuttle } from './metros'
import { clock } from './road'
import { holdOn } from './grips'
import type { Spot } from './ride'

// The metro from inside: which trains run now, where each car is, where people sit and stand in it, and where the viewer can go. No three.js here: the tests read this file too.
/** Metres from car to car, from the middle of the viaduct to the middle of a track, and the height of the rails over the viaduct. */
export const CAR = 21.6, TRACK = 2.05, RAILS = .16
/** Cars of a train: four on line 1, six on the yellow and the red lines, three in Navi Mumbai. */
export const carsOf = (line: string) => line === '1' ? 4 : line === 'N1' ? 3 : 6
/** One line on its viaduct with its timetable. at: a point of the viaduct by its metres. D: the metres of the stops, each way from its own beginning. */
export type Plan = { s: Shuttle; total: number; at: (d: number) => { x: number; y: number; z: number; turn: number }; T: number; day: number; starts: Record<1 | -1, number[]>; D: Record<1 | -1, number[]>; names: Record<1 | -1, string[]> }
export type Way = 1 | -1
export function plan(l: { minute: number; startHour: number }, s: Shuttle, total: number, at: Plan['at']): Plan {
  const day = l.minute * 1440; return { s, total, at, day, T: s.at.reduce((q, d, i) => i ? q + metroRide(d - s.at[i - 1]) + METRO_REST : q, METRO_REST), D: { 1: s.at, [-1]: s.at.map(d => total - d).reverse() } as Plan['D'], names: { 1: s.names, [-1]: [...s.names].reverse() } as Plan['names'], starts: { 1: metroStarts(s.line, s.ends[0], l.startHour, day), [-1]: metroStarts(s.line, s.ends[1], l.startHour, day) } as Plan['starts'] }
}
/** Where a train is: metres from the beginning of its way, its speed, the stop where it stands or the one that comes, and the seconds until it leaves or arrives. */
export type Now = { d: number; v: number; leg: number; stands: boolean; left: number; last: boolean; s: number }
export function progress(p: Plan, way: Way, from: number, t: number): Now | null {
  let s = ((t - from) % p.day + p.day) % p.day; const all = s; if (s > p.T) return null; const D = p.D[way], n = D.length - 1; if (s < METRO_REST) return { d: D[0], v: 0, leg: 0, stands: true, left: METRO_REST - s, last: false, s: all }; s -= METRO_REST
  for (let i = 1; i <= n; i++) { const g = D[i] - D[i - 1], r = metroRide(g); if (s < r) { const u = s / r; return { d: D[i - 1] + u * u * (3 - 2 * u) * g, v: 6 * u * (1 - u) * g / r, leg: i, stands: false, left: r - s, last: i === n, s: all } } s -= r; if (s < METRO_REST) return { d: D[i], v: 0, leg: i, stands: true, left: METRO_REST - s, last: i === n, s: all }; s -= METRO_REST } return null
}
/** The middle of a car, 0 at the front. Trains keep to the left. The car looks the way it goes. */
export function car(p: Plan, way: Way, d: number, c: number, cars: number) {
  const e = d - (c - (cars - 1) / 2) * CAR, on = (m: number) => { const q = p.at(way > 0 ? m : p.total - m); return [q.x + Math.cos(q.turn) * TRACK * way, q.z - Math.sin(q.turn) * TRACK * way, q.y] }, k = Math.max(7.4, Math.min(p.total - 7.4, e)), a = on(k - 7.4), b = on(k + 7.4), turn = Math.atan2(b[0] - a[0], b[1] - a[1]); return { x: (a[0] + b[0]) / 2 + Math.sin(turn) * (e - k), z: (a[1] + b[1]) / 2 + Math.cos(turn) * (e - k), y: RAILS + (a[2] + b[2]) / 2, pitch: -Math.atan2(b[2] - a[2], 14.8), turn }
}
/** Seconds since the last train came to a stop, and until the next one comes. */
export function lately(p: Plan, way: Way, stop: number, t: number) { let come = METRO_REST * (stop ? 1 : 0); for (let i = 1; i <= stop; i++) come += metroRide(p.D[way][i] - p.D[way][i - 1]) + (i < stop ? METRO_REST : 0); let since = p.day, next = p.day; for (const from of p.starts[way]) { const s = ((t - from - come) % p.day + p.day) % p.day; since = Math.min(since, s); next = Math.min(next, p.day - s) } return { since, next } }
/** Who waits on a platform: place n of 44, metres outward from the middle of the viaduct and along it from the middle of the platform, the way he looks (0: to the train), and how far he has walked to the door of the train, 0 to 1. Null: nobody stands there. */
export function waiter(n: number, q: { since: number; next: number }, much: number, doors: number[]) {
  const u = (n * .6180340) % 1, v = (n * .7548777 + .13) % 1, w = (n * .5698403 + .4) % 1, came = q.since < METRO_REST ? 1 : (q.since - METRO_REST) / Math.max(1, q.since + q.next - METRO_REST); if (q.next > 1500 && q.since > METRO_REST || u > much * (.25 + .75 * came)) return null
  const along = (v - .5) * 118, out_ = 4.95 + w * 1.9, lift = Math.abs(Math.abs(along) - 10) < 1.3 && out_ > 5.8, door = doors.reduce((a, d) => Math.abs(d - along) < Math.abs(a - along) ? d : a, 1e9), way = Math.hypot(out_ - 3.3, door - along), go = q.since < METRO_REST ? (q.since - 1.6 - w * 3) * 1.25 / way : 0; if (go >= 1 || lift) return null; const k = Math.max(0, go); return { out: out_ + (3.3 - out_) * k, along: along + (door - along) * k, walk: k > 0, look: k > 0 ? Math.atan2(door - along, out_ - 3.3) : (u * 7 % 1 - .5) * 1.5, id: 1000 + n * 7919 % 1990 }
}
/** What runs now. The trains of the city fill it (real/moving.ts). */
export const tube = { plans: [] as Plan[] }
const read = (id: string) => { const [i, way, n] = id.split(' ').map(Number), p = tube.plans[i]; return p && (way === 1 || way === -1) && p.starts[way][n] !== undefined ? { p, way: way as Way, from: p.starts[way][n] } : null }
/** Every train that is on its way. */
export function running(t: number) { return tube.plans.flatMap((p, i) => ([1, -1] as Way[]).flatMap(way => p.starts[way].flatMap((from, n) => { const q = progress(p, way, from, t); return q ? [{ id: `${i} ${way} ${n}`, p, way, ...q }] : [] }))) }

// --- a car inside ---
/** Half its width at the wall, its doors and half their width, the floor over the rails, the ceiling, and where the cab begins in the first and the last car. */
export const TUBE = { x: 1.36, z: 10.25, doors: [-7.8, -2.6, 2.6, 7.8], door: .68, floor: .98, roof: 3.16, cab: 8.75 }
/** Benches along both walls, between the doors. */
export const BENCHES: [number, number][] = [[-6.95, -3.45], [-1.75, 1.75], [3.45, 6.95]]
/** 1: the cab is in front, -1: at the back, 0: none. */
export const cabIn = (c: number, cars: number) => c === 0 ? 1 : c === cars - 1 ? -1 : 0
export function open(c: number, cars: number, x: number, z: number) {
  const cab = cabIn(c, cars), door = TUBE.doors.some(d => Math.abs(z - d) < TUBE.door - .16); if (z * cab > TUBE.cab - .3 || Math.abs(z) > 9.95 || Math.abs(x) > (door ? 1.2 : 1.12)) return false; return !(Math.abs(x) > .72 && BENCHES.some(([a, b]) => z > a - .12 && z < b + .12))
}
export function tubeStep(c: number, cars: number, x: number, z: number, dx: number, dz: number): [number, number] { if (open(c, cars, x + dx, z + dz)) return [x + dx, z + dz]; if (open(c, cars, x + dx, z)) return [x + dx, z]; if (open(c, cars, x, z + dz)) return [x, z + dz]; return [x, z] }
/** Where the straps hang: x, z. */
export const STRAPS: [number, number][] = [-1, 1].flatMap(s => BENCHES.flatMap(([a, b]) => Array.from({ length: 6 }, (_, i): [number, number] => [s * .56, a + .3 + i * (b - a - .6) / 5])))
const kept = new Map<number, Spot[]>()
/** All places for people in a car: the benches first, then the corners at the doors, then the poles and straps. */
export function tubeSpots(cab: number): Spot[] {
  const had = kept.get(cab); if (had) return had; const out: Spot[] = [], near = (z: number) => TUBE.doors.reduce((a, d) => Math.abs(d - z) < Math.abs(a - z) ? d : a); let n = 0; const luck = () => (++n * .6180340) % 1
  const put = (x: number, z: number, face: number, look: number, from: number, to: number) => { if (z * cab > TUBE.cab - .45) return; out.push({ x, z, face, look, much: from + (to - from) * luck(), door: near(z) }) }
  for (const s of [-1, 1]) { for (const [a, b] of BENCHES) for (let i = 0; i < 7; i++) put(s * 1.0, a + (i + .5) * (b - a) / 7, -s * Math.PI / 2, 1, .02 + (i % 2) * .1, .34 + (i % 2) * .12)
    for (const d of TUBE.doors) for (const e of [-1, 1]) { put(s * 1.06, d + e * .44, s * Math.PI / 2 + e * .5, 0, .22, .62); put(s * .62, d + e * .62, s * 1.3, 2, .4, .85) }
    for (const [a, b] of BENCHES) for (let i = 0; i < 5; i++) put(s * .3, a + .35 + i * (b - a - .7) / 4 + s * .16, s * Math.PI / 2, 2, .34, .95) }
  for (const d of TUBE.doors) { put(.14, d + .2, 1.2, 2, .3, .8); put(-.16, d - .26, -1.4, 2, .45, .9); put(.05, d - .7, 2.9, 0, .7, 1.02) } for (const e of [-1, 1]) { put(.5, e * 9.4, e > 0 ? 2.6 : .5, 0, .4, .9); put(-.5, e * 9.6, e > 0 ? 3.6 : -.4, 0, .5, .95) }
  holdOn(out, [...STRAPS.map(([x, z]) => ({ x, z })), ...TUBE.doors.map(z => ({ x: 0, z, pole: true })), ...[-1, 1].flatMap(s => BENCHES.flatMap(b => b.map(z => ({ x: s * (TUBE.x - .47), z, pole: true }))))], false, (x, z) => Math.abs(x) < 1.1 && z * cab < TUBE.cab - .45 && !(Math.abs(x) > .6 && BENCHES.some(([a, b]) => z > a - .15 && z < b + .15))); kept.set(cab, out); return out
}
/** The way of a passenger from his place through the door to the platform. */
export function tubeWay(q: Spot, side: number): [number, number][] { const e = q.z > q.door ? .25 : -.25; return [[q.x, q.z], ...(q.look === 1 || Math.abs(q.z - q.door) > .8 ? [[Math.sign(q.x) * .34, q.z] as [number, number], [side * .3, q.door + e] as [number, number]] : []), [side * 1.36, q.door + e], [side * 2.7, q.door + e * 4]] }
/** How full a car is at an hour, 0 to 1. Line 1 is the fullest: it joins the Western and the Central Railway. day: 0 Sunday. */
export function inTube(line: string, h: number, day: number) {
  const C: [number, number][] = [[0, .05], [5.5, .1], [7, .4], [9, .95], [10.5, .85], [12, .45], [16, .5], [18, .92], [19.5, 1], [21, .6], [23, .2], [24, .05]]; let i = 1; while (i < C.length - 1 && C[i][0] < h) i++; const [a, u] = C[i - 1], [b, v] = C[i]; return (u + (v - u) * Math.max(0, Math.min(1, (h - a) / (b - a)))) * (line === '1' ? 1 : line === 'N1' ? .45 : .74) * (day === 0 ? .6 : day === 6 ? .8 : 1)
}
export const hourOf = (l: Layout, t: number) => (l.startHour + t / l.minute / 60) % 24

export const tubeSeat = (id: string, part: number): Seat => ({ kind: 'metro', id, part })
const nameOf = (line: string) => metroLineOf(line).name
/** What the passengers know. */
export function tubeNews(id: string, t: number) { const r = read(id), q = r && progress(r.p, r.way, r.from, t); if (!r || !q) return null; const N = r.p.names[r.way]; return { ...q, line: r.p.s.line, stop: N[q.leg], after: N[q.leg + 1] ?? '', to: N[N.length - 1], names: N } }
export function tubePose(id: string, c: number, t: number): Pose | null {
  const r = read(id), q = r && progress(r.p, r.way, r.from, t); if (!r || !q) return null; const o = car(r.p, r.way, q.d, c, carsOf(r.p.s.line)), s = Math.min(1, q.v / 17); return { x: o.x, y: o.y + s * .003 * Math.sin(t * 11.3), z: o.z, turn: o.turn, pitch: o.pitch + s * .0006 * Math.sin(t * 6.1), roll: s * (.0032 * Math.sin(t * 1.7) + .0014 * Math.sin(t * 5.2 + 1)), moving: q.v }
}
/** The best train of each line and way: with the longest way before it. */
export function tubeChoices(t: number) { const best = new Map<string, { id: string; left: number }>(); for (const q of running(t)) { const left = q.p.T - q.s, k = q.p.s.line + q.p.s.way + q.way; if (left > 100 && left > (best.get(k)?.left ?? 0)) best.set(k, { id: q.id, left }) } return [...best.values()].map(q => ({ id: q.id, ...tubeNews(q.id, t)! })) }
/** A metro that stands near a point: one can get in. */
export function tubeBeside(x: number, z: number, t: number): { seat: Seat; name: string } | null {
  let best: { seat: Seat; name: string } | null = null, d = 34; for (const q of running(t)) { if (!q.stands || q.last || q.left < 1) continue; const m = q.p.at(q.way > 0 ? q.d : q.p.total - q.d); if (Math.hypot(m.x - x, m.z - z) > 110) continue; const cars = carsOf(q.p.s.line); for (let c = 0; c < cars; c++) { const o = car(q.p, q.way, q.d, c, cars), e = Math.hypot(o.x - x, o.z - z); if (e < d) { d = e; const N = q.p.names[q.way]; best = { seat: tubeSeat(q.id, c), name: `${nameOf(q.p.s.line)} to ${N[N.length - 1]}` } } } } return best
}
/** How far the doors are open, 0 to 1. */
export const doorsAt = (q: { stands: boolean; left: number; last: boolean; leg: number }) => !q.stands ? 0 : Math.max(0, Math.min(1, (METRO_REST - q.left - .8) / 1.6, (q.left - .6) / 1.6))
/** A car of the metro to ride in. */
export function tubeRide(_: Layout, seat: Seat): Ride | null {
  const r = read(seat.id); if (!r) return null; const line = r.p.s.line, cars = carsOf(line), c = seat.part, N = r.p.names[r.way], title = `${nameOf(line)} to ${N[N.length - 1]}`
  return {
    seat, floor: TUBE.floor, half: [1.45, 10.7], away: [26, -12, 6], step: (x, z, dx, dz) => tubeStep(c, cars, x, z, dx, dz), partFor: id => id === 'front' ? 0 : cars > 3 && c === 0 ? 1 : c,
    places: [
      { id: 'door', name: 'Stand at the door', x: 1.0, z: 2.25, yaw: 1.36, tilt: -.14, high: 1.62 }, { id: 'inside', name: 'Stand inside', x: .02, z: -5.3, yaw: .06, tilt: -.05, high: 1.62 },
      { id: 'seat', name: 'Take a seat', x: -.98, z: -.5, yaw: 1.42, tilt: -.05, high: 1.16 }, { id: 'front', name: 'Look out in front', x: .3, z: 9.2, yaw: 0, tilt: -.12, high: 1.62 }, { id: 'other', name: 'Look out on the other side', x: -1.0, z: 2.25, yaw: -1.36, tilt: -.12, high: 1.62 },
    ],
    pose: t => tubePose(seat.id, c, t),
    news: t => { const n = tubeNews(seat.id, t); if (!n) return { title, text: '', left: 0, next: '', gone: `${N[N.length - 1]}. This train goes no further.` }; return { title, text: n.stands ? n.last ? `${n.stop}, the last station` : `At ${n.stop}, leaves in ${clock(n.left)}` : `Next: ${n.stop} in ${clock(n.left)}`, left: n.left, next: n.stands ? '' : n.stop, gone: n.last && n.stands && n.left < 1.5 ? `${n.stop}. This train goes no further.` : null } },
  }
}

// --- people of the city ---
const soft = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
export type Up = { x: number; z: number; /** The height of the feet. */ h: number; face: number; dx: number; dz: number; moving: number; walked: number; speed: number }
/** Which train somebody is in, and the car. */
export function tubeWith(ride: Act['ride']): Seat | null { const m = ride?.metro, i = m ? tube.plans.findIndex(p => p.s.line === '1') : -1; if (!m || i < 0) return null; const S = tube.plans[i].starts[m[0] as Way]; let n = 0; S.forEach((s, j) => { if (Math.abs(s - m[1]) < Math.abs(S[n] - m[1])) n = j }); return tubeSeat(`${i} ${m[0]} ${n}`, m[2]) }
/** Somebody on the stairs of a metro station, or in a train of line 1: in through the door, a place beside it, and out again. */
export function onMetro(act: Act, t: number): Up | null {
  const r = act.ride!, T = Math.min(t, act.until); if (r.steps) {
    const P = r.steps, D = P.map((p, i) => i ? Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1], p[2] - P[i - 1][2]) : 0), all = D.reduce((a, b) => a + b, 0), k = Math.max(0, Math.min(1, (T - act.t0) / Math.max(.1, act.until - act.t0))); let d = k * all, i = 1; while (i < P.length - 1 && d > D[i]) d -= D[i++]
    const a = P[i - 1], b = P[i], f = Math.min(1, d / (D[i] || 1)), dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, lift = L < .05 || L === 1 && !dx && !dz; return { x: a[0] + dx * f, z: a[1] + dz * f, h: a[2] + (b[2] - a[2]) * f, face: lift ? act.face : Math.atan2(dx, dz), dx: dx / L, dz: dz / L, moving: 0, walked: k * all, speed: k < 1 && !lift ? all / (act.until - act.t0) : 0 }
  }
  const m = r.metro, a = r.a; if (!m || !a) return null; const p = tube.plans.find(q => q.s.line === '1'), way = m[0] as Way, q = p && progress(p, way, m[1], T), top = act.up ?? 12.64
  if (!p || !q) { const k = Math.max(0, Math.min(1, (T - act.t0 - 9) / Math.max(1, act.until - act.t0 - 14))); return { x: a[0] + (act.x - a[0]) * k, z: a[1] + (act.z - a[1]) * k, h: top, face: act.face, dx: 0, dz: 1, moving: 0, walked: 0, speed: 0 } } // where no trains are drawn, as on the flat map
  const c = car(p, way, q.d, m[2], carsOf('1')), s = Math.sin(c.turn), o = Math.cos(c.turn), at = (x: number, z: number) => [c.x + x * o + z * s, c.z - x * s + z * o], inn = soft((T - act.t0 - .2) / 2.4), out = soft((act.until - .2 - T) / 2.4), k = Math.min(inn, out), door = at(1.9, m[3]), place = at(.62, m[3] + .3), from = inn < 1 ? a : [act.x, act.z]
  const u = Math.min(1, k * 2), v = Math.max(0, k * 2 - 1), x = k < .5 ? from[0] + (door[0] - from[0]) * u : door[0] + (place[0] - door[0]) * v, z = k < .5 ? from[1] + (door[1] - from[1]) * u : door[1] + (place[1] - door[1]) * v, floor = c.y + TUBE.floor
  return { x, z, h: k < .5 ? top : floor, face: k >= 1 ? c.turn + Math.PI / 2 + .35 : k <= 0 ? act.face : inn < 1 ? c.turn - Math.PI / 2 : c.turn + Math.PI / 2, dx: s, dz: o, moving: q.v, walked: k * 3, speed: k > 0 && k < 1 ? 1.2 : 0 }
}
