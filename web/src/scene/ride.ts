import type { Layout, Line } from '../net'
import { out, type Place, type Ride, type Seat } from './aboard'
import { COACH, coachAt, corridors, inside, LONG, stationsNear, trainAt, trainsNear, type Running } from './rails'
import { holdOn } from './grips'
import { runFrom, startOf } from './timetable'

// The inside of a local train: which trains run now, what is inside a coach, where people stand and sit in it, and where the viewer can go. No three.js here: the tests read this file too.
/** The coaches from front to back, as on the Western line (irfca.org): C with the cab, B with the motors, A half first class. */
export const FORM = 'CBACBACBAABC'
export const kindOf = (coach: number) => FORM[coach] as 'A' | 'B' | 'C'
/** A coach inside, in metres from its middle: half its width at the wall, its doors, the middle of its two bays of benches, and the wall before the first class. */
export const IN = { x: 1.52, z: 10.1, doors: [-6.9, 0, 6.9], bays: [-3.45, 3.45], wall: 1.02, floor: .92, roof: 3.56 }
/** Where the cab begins, in the coaches that have one. */
const CAB = 8.2
/** Which end of a coach is a cab: 1 its front, -1 its back, else 0. */
export const cabOf = (coach: number) => coach === 0 ? 1 : coach === LONG - 1 ? -1 : 0
type Box = [x0: number, x1: number, z0: number, z1: number]
/** What stands in the way in a coach: benches, and walls across it. */
export function solids(coach: number): Box[] {
  const out: Box[] = [], cab = cabOf(coach); for (const s of [-1, 1]) { const x = (a: number, b: number): [number, number] => s > 0 ? [a, b] : [-b, -a]; for (const m of IN.bays) for (const e of [-1, 1]) out.push([...x(.5, 1.6), m + e * 1.2 - .44, m + e * 1.2 + .44]); for (const e of [-1, 1]) if (e !== cab) out.push([...x(.5, 1.6), e > 0 ? 9.5 : -10.4, e > 0 ? 10.4 : -9.5]) }
  if (cab) out.push([-2, 2, cab > 0 ? CAB : -10.4, cab > 0 ? 10.4 : -CAB]); if (kindOf(coach) === 'A') out.push([-2, 2, IN.wall - .05, IN.wall + .05]); return out
}
const boxes = new Map<number, Box[]>(), REACH = .2
/** Can somebody stand there? In a doorway one may stand up to its edge. */
export function free(coach: number, x: number, z: number) {
  let b = boxes.get(coach); if (!b) boxes.set(coach, b = solids(coach)); const door = IN.doors.some(d => Math.abs(z - d) < .55); if (Math.abs(x) > (door ? 1.52 : 1.3) || Math.abs(z) > 9.8) return false
  return !b.some(q => x > q[0] - REACH && x < q[1] + REACH && z > q[2] - REACH && z < q[3] + REACH)
}
/** A step in a coach: along the wall or the bench when the straight way is barred. */
export function step(coach: number, x: number, z: number, dx: number, dz: number): [number, number] { if (free(coach, x + dx, z + dz)) return [x + dx, z + dz]; if (free(coach, x + dx, z)) return [x + dx, z]; if (free(coach, x, z + dz)) return [x, z + dz]; return [x, z] }

/** Places for the viewer. The coach may be another one: first class is only in some. */
export const PLACES: Place[] = [
  { id: 'door', name: 'Stand at the door', x: 1.4, z: .08, yaw: .64, tilt: -.05, high: 1.6 },
  { id: 'other', name: 'Stand at the other door', x: -1.4, z: .08, yaw: -.64, tilt: -.05, high: 1.6 },
  { id: 'window', name: 'Sit by the window', x: 1.14, z: 2.36, yaw: 1.3, tilt: -.03, high: 1.2 },
  { id: 'crowd', name: 'Stand inside', x: .05, z: -4.9, yaw: .12, tilt: -.04, high: 1.62 },
  { id: 'first', name: 'Sit in first class', x: 1.2, z: 2.36, yaw: .5, tilt: -.05, high: 1.2 },
]
/** The coach for a place: the one he is in, unless that place is only in another. */
export function coachFor(id: string, coach: number) { const good = (c: number) => id === 'first' ? kindOf(c) === 'A' : kindOf(c) !== 'A'; for (let d = 0; d < LONG; d++) for (const c of [coach - d, coach + d]) if (c >= 0 && c < LONG && good(c)) return c; return coach }

/** Somebody in a coach. look: 0 on his feet, 1 sitting, 2 holding a strap, 3 leaning in the door. much: how full the train is when somebody is there for sure. door: the one he uses. */
export type Spot = { x: number; z: number; face: number; look: number; much: number; door: number; /** The place at the edge of an open door: 1 the front edge, -1 the back one, 0 between them. Whoever has it may hang out (hang.ts). */ edge?: number }
/** Rails under the ceiling with their handles: x, z. */
export function handles(coach: number) { const cab = cabOf(coach), out: [number, number][] = []; for (const s of [-1, 1]) for (let i = 0; i < 33; i++) { const z = -9.6 + i * .6; if (cab && z * cab > 7.8 || kindOf(coach) === 'A' && Math.abs(z - IN.wall) < .25) continue; out.push([s * .46, z]) } for (const d of IN.doors) for (const x of [-1.1, -.8, .8, 1.1]) for (const e of [-1, 1]) if (!(cab && (d + e * .72) * cab > 7.8) && !(kindOf(coach) === 'A' && Math.abs(d + e * .72 - IN.wall) < .35)) out.push([x, d + e * .72]); return out }
const spots = new Map<number, Spot[]>()
/** All places for people in a coach, the ones that are taken first at the front of the list: benches, then the doors, then the straps, then wherever there is room. */
export function spotsIn(coach: number): Spot[] {
  const had = spots.get(coach); if (had) return had; const out: Spot[] = [], cab = cabOf(coach), first = kindOf(coach) === 'A', near = (z: number) => IN.doors.reduce((a, d) => Math.abs(d - z) < Math.abs(a - z) ? d : a)
  let n = 0; const luck = () => (++n * .6180340) % 1
  const put = (x: number, z: number, face: number, look: number, from: number, to: number, edge?: number) => { if (cab && z * cab > CAB - .3) return; if (first && Math.abs(z - IN.wall) < .32) return; const d = first && z > IN.wall && near(z) === 0 ? 6.9 : near(z); out.push({ x, z, face, look, much: from + (to - from) * luck(), door: d, edge }) }
  for (const s of [-1, 1]) {
    for (const m of IN.bays) for (const e of [-1, 1]) for (const f of [-1, 1]) for (const w of [1.26, .76]) put(s * w, m + e * 1.2 + f * .2, f > 0 ? 0 : Math.PI, 1, w > 1 ? .02 : .1, w > 1 ? .28 : .42)
    for (const e of [-1, 1]) for (const w of [1.26, .76]) put(s * w, e * 9.72, e > 0 ? Math.PI : 0, 1, .05, .4)
    for (const d of IN.doors) { // in the open door: two who lean at its edges, one between them, then those behind
      put(s * 1.42, d + .5, s * 1.45, 3, .12, .5, 1); put(s * 1.36, d - .5, s * 1.75, 3, .3, .7, -1); put(s * 1.24, d + .02, s * 1.57, 0, .45, .85, 0); put(s * .86, d + .36, s * 1.3, 2, .4, .8); put(s * .82, d - .34, s * 1.9, 0, .5, .95)
      put(s * .5, d + .84, s * .7, 2, .35, .75); put(s * .5, d - .8, Math.PI - s * .6, 2, .42, .85); put(s * 1.0, d + .98, s * 2.6, 0, .55, .95); put(s * 1.02, d - 1.0, s * .5, 0, .6, 1)
    }
  }
  for (const d of IN.doors) { put(0, d + .12, .4, 0, .5, .9); put(.08, d - .5, 2.7, 0, .7, 1); put(-.06, d + .6, -.8, 0, .65, 1) }
  for (const m of IN.bays) { for (let i = 0; i < 6; i++) { const z = m - 1.5 + i * .6, s = i % 2 ? 1 : -1; put(s * .2, z, i % 3 ? (i % 2 ? 0 : Math.PI) : s * 1.4, i % 3 ? 2 : 0, .4, .95) } for (const s of [-1, 1]) for (const f of [-1, 1]) put(s * .82, m + f * .24, f > 0 ? Math.PI : 0, 0, .75, 1.05) }
  for (const e of [-1, 1]) for (const x of [-.3, .3]) { put(x, e * 8.6, e > 0 ? .3 : 2.9, 2, .5, .95); put(x * 1.6, e * 9.1, e > 0 ? 2.6 : .4, 0, .7, 1.05) }
  for (const q of out) if (q.look !== 1) q.much *= .82 // at the worst hour nobody finds room to turn
  // In first class the benches fill as well, and fewer stand.
  if (first) for (const q of out) if (q.z > IN.wall && q.look !== 1) q.much = q.much * .75 + .38
  const box = solids(coach); holdOn(out, [...handles(coach).map(([x, z]) => ({ x, z })), ...IN.doors.filter(d => !(cab && d * cab > 7.8)).map(z => ({ x: 0, z, pole: true }))], true, (x, z) => Math.abs(x) < 1.3 && Math.abs(z) < 9.8 && !box.some(b => x > b[0] - .1 && x < b[1] + .1 && z > b[2] - .1 && z < b[3] + .1)); spots.set(coach, out); return out
}
const mix = (a: number, b: number) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35); h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296 }
/** The number of whoever is at spot i between two stops, or -1. Most stay for the whole way, others change at each station. `seed`: the train and the coach. */
export function whoIs(q: Spot, i: number, seed: number, leg: number, much: number) { if (q.much > much) return -1; const moves = mix(i, 17) < (q.look === 1 ? .25 : .5), turn = moves ? leg : 0; return mix(seed + turn * 131, i) < (moves ? .86 : .95) ? 1000 + Math.floor(mix(seed + turn * 7, i + 400) * 1990) : -1 }
/** A number for a coach of a run. */
export const seedOf = (line: Line, k: number, coach: number) => (line.id.charCodeAt(0) * 31 + line.id.charCodeAt(line.id.length - 1) * 7 + line.track * 7919 + (k + 40) * 613 + coach * 71) | 0

/** A run that is on its way now, as the scenery takes it. */
export function runOf(l: Layout, id: string, k: number, t: number): Running | null { const line = l.trains.lines.find(q => q.id === id), on = line && corridors.get(line.corr ?? 'W'); if (!line || !on || !line.stops) return null; const q = trainAt(l, line, k, t); if (!q) return null; const p = on.at(q.v, line.track); return { line, k, ...q, x: p.x, z: p.z, on } }
/** The middle of a coach, with the little it rolls and shakes at speed. */
export function pose(tr: Running, coach: number, t: number) { const q = coachAt(tr, ((LONG - 1) / 2 - coach) * COACH), s = Math.min(1, tr.moving / 17); return { x: q.x, y: q.y + .1 + s * (.006 * Math.sin(t * 9.1) + .004 * Math.sin(t * 14.3 + 1)), z: q.z, turn: q.turn, pitch: q.pitch + s * .0011 * Math.sin(t * 5.3), roll: s * (.0052 * Math.sin(t * 1.9) + .0024 * Math.sin(t * 4.7 + 2)), moving: tr.moving } }
/** A train that stands near a point, and its coach that is closest to it: one can get in. */
export function waiting(l: Layout, t: number, x: number, z: number): { seat: Seat; name: string } | null {
  let best: { seat: Seat; name: string } | null = null, d = 34
  for (const q of trainsNear(l, t, x, z, 60)) { if (q.moving > .4 || news(l, q.line, q.k, t).last) continue; for (let c = 0; c < LONG; c++) { const p = coachAt(q, ((LONG - 1) / 2 - c) * COACH), e = Math.hypot(p.x - x, p.z - z); if (e < d) { d = e; best = { seat: seatIn(q.line.id, q.k, coachFor('door', c)), name: q.line.name } } } }
  return best
}
/** On which side of a standing coach the platform is: 1 left, -1 right, 0 none. */
export function platformSide(at: { x: number; z: number; turn: number }) { for (const far of [2.6, 3.4, 4.8]) for (const s of [1, -1]) { const [x, z] = out(at, s * far, 0); for (const f of stationsNear(x, z, 4)) { const [a, b] = f.in(x, z); if (f.s.plats.some(p => inside(p, a, b))) return s } } return 0 }

const nameOf = (l: Layout, id: string) => l.areas.find(a => a.id === id)?.platform.name ?? l.areas.find(a => a.id === id)?.name ?? id
/** What the passengers know: the stop where the train stands or the one that comes, the seconds until it leaves or arrives, and whether it is the last. leg: how many stops lie behind. */
export function news(l: Layout, line: Line, k: number, t: number) {
  const S = line.stops, s = t - startOf(l, line, k); let i = 0; while (i < S.length - 1 && S[i][3] < s) i++; const stands = s >= S[i][2]
  return { leg: i, id: S[i][0], name: nameOf(l, S[i][0]), stands, left: Math.max(0, (stands ? S[i][3] : S[i][2]) - s), last: i === S.length - 1, after: i < S.length - 1 ? nameOf(l, S[i + 1][0]) : '', gone: s > S[S.length - 1][3] - 1.5 }
}
/** Trains that are on their way now and still have a good part of it before them: one or two for each line and way, the fast ones first. */
export function choices(l: Layout, t: number) {
  const best = new Map<string, { line: Line; k: number; left: number; score: number }>()
  for (const line of l.trains.lines) { if (!line.stops || !corridors.has(line.corr ?? 'W')) continue; const S = line.stops, end = S[S.length - 1][2], from = t - end, to = t - S[0][3]; for (let k = runFrom(l, line, from); startOf(l, line, k) <= to; k++) { const left = startOf(l, line, k) + end - t; if (left < 150) continue; const fast = /Fast/.test(line.name), key = (line.corr ?? 'W') + line.way + (line.corr === 'W' ? fast : ''), score = Math.min(left, 1500) + (fast ? 700 : 0) + S.length * 4; if ((best.get(key)?.score ?? -1) < score) best.set(key, { line, k, left, score }) } }
  const order = 'WCKTVHU'; return [...best.values()].sort((a, b) => order.indexOf(a.line.corr ?? 'W') - order.indexOf(b.line.corr ?? 'W') || b.score - a.score)
}
/** How full: in words. */
export const fullness = (much: number) => much > .85 ? 'packed' : much > .62 ? 'very full' : much > .4 ? 'full' : much > .22 ? 'some seats free' : 'nearly empty'
/** A seat in a run of a line, and back. */
export const seatIn = (line: string, k: number, coach: number): Seat => ({ kind: 'train', id: line + ' ' + k, part: coach })
export const runIn = (s: Seat): [string, number] => { const [line, k] = s.id.split(' '); return [line, Number(k)] }
const clock = (s: number) => s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s` : `${Math.ceil(s)} s`
/** A coach of a local train to ride in. */
export function trainRide(l: Layout, seat: Seat): Ride | null {
  const [id, k] = runIn(seat), line = l.trains.lines.find(q => q.id === id), coach = seat.part; if (!line?.stops) return null
  return {
    seat, half: [1.62, 10.3], away: [17, -7, 7], floor: IN.floor, places: PLACES, partFor: p => coachFor(p, coach), step: (x, z, dx, dz) => step(coach, x, z, dx, dz),
    pose: t => { const q = runOf(l, id, k, t); return q && pose(q, coach, t) },
    news: t => { const n = news(l, line, k, t); return { title: line.name, text: n.stands ? n.last ? `${n.name}, the last station` : `At ${n.name}, leaves in ${clock(n.left)}` : `Next: ${n.name} in ${clock(n.left)}`, left: n.left, next: n.stands ? '' : n.name, gone: n.gone ? `${n.name}. This train goes no further.` : null } },
  }
}
