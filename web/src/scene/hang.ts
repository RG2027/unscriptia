import { into, out } from './aboard'
import { inside, stationsNear, type Frame } from './rails'

// Who hangs out of the open doors of a local train at the worst hours, as everybody in Mumbai knows it. No three.js here: the tests read this file too.

const near = (v: number) => Math.max(0, Math.min(1, v)), ease = (v: number) => { const k = near(v); return k * k * (3 - 2 * k) }
/** How many of the doors have people at their outer edge, 0 to 1, for a train that is so full (0.12 to 1). Nobody hangs out while there is room inside; in the rain some of them push in. */
export const crush = (much: number, wet = 0) => near((much - .76) / .2) * (1 - .5 * near(wet))
/** Two at the edges of a door, and one between them who stands. */
export const EDGES = [-1, 1, 0] as const
const mix = (a: number, b: number) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35); h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296 }
/** Does somebody stand at this edge of a door? door: its number from the back, side: 1 left. `k` from crush(). At the doors of the women and of the elderly far fewer do. */
export const outside = (seed: number, door: number, side: number, edge: number, k: number, few = false) => k > 0 && mix(seed, door * 9 + side * 3 + edge + 900) < k * (edge ? .94 : .8) * (few ? .3 : 1)
/** The next number who is no child in a school uniform (vehicles.ts): children don't hang out of our trains. */
export const adult = (id: number) => { while ((id * .6180340) % 1 > .905) id += 5; return id }
/** Where people stand as well when hardly anybody can get in any more: metres from the middle of the coach and from the middle of a door, and where they look. */
export const PACKED: [number, number, number][] = [-1, 1].flatMap(s => [[s * .36, .5, s * 1.1], [s * .36, -.45, s * 2], [s * .96, .93, s * 1.2], [s * .98, -.96, s * 1.9]] as [number, number, number][]).concat([[0, .04, 1.4], [-.04, 1.36, -.6], [.05, -1.55, 2.6]])
/** How far he leans out, 0 upright in the door to 1: only between the stations, and no two do it alike. */
export const leans = (speed: number, room: number, seed: number, door: number, edge: number) => ease((speed - 2) / 8) * near(room) * (edge ? .6 + .4 * mix(seed, door * 5 + edge + 70) : 0)
/** A place in the coach, a turn and a pose (vehicles.ts) for somebody who leans out so far. Both look a little the way the train goes. The outer hand holds the frame of the door. */
export function hanging(door: number, side: number, edge: number, a: number): { x: number; z: number; face: number; look: number } {
  return edge ? { x: side * (1.36 + .15 * a), z: door + edge * .54, face: side * (Math.PI / 2 - .12 - .26 * a), look: edge * side < 0 ? 30 : 31 } : { x: side * 1.32, z: door - .02, face: side * (Math.PI / 2 - .2), look: 0 }
}
/** Room beside a coach, 0 to 1, for whoever leans out of this side: none along a platform, and little while another train comes by. at: the middle of the coach. others: the coaches of the other trains. */
export function room(at: { x: number; z: number; turn: number }, side: number, others: { x: number; z: number }[] = [], stations: Frame[] = stationsNear(at.x, at.z, 60)) {
  let free = 1
  for (const f of stations) for (const p of f.s.plats) { let lo = 1e9, hi = -1e9; for (const [x] of p) { lo = Math.min(lo, x); hi = Math.max(hi, x) }
    for (const d of [2.2, 3.2]) for (const e of [-1, 1]) { const [x, z] = out(at, side * d, e * 10), [a, b] = f.in(x, z), q = Math.max(lo - a, a - hi, 0); if (q > 34) continue; const on = Math.max(lo + .5, Math.min(hi - .5, a)); if (inside(p, on, b) || inside(p, on, b + .8) || inside(p, on, b - .8)) free = Math.min(free, ease((q - 6) / 26)) } }
  for (const o of others) { const [x, z] = into(at, o.x, o.z), y = Math.abs(z); if (x * side > 2.5 && x * side < 4.9 && y < 44) free = Math.min(free, Math.max(ease((y - 24) / 20), near((x * side - 3.72) / 1.1))) }
  return free
}
