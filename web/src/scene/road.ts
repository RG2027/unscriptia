import type { Layout } from '../net'
import type { News, Place, Ride, Seat } from './aboard'
import type { Spot } from './ride'

// Riding along on the road: the bus, and what is inside it. The traffic itself (real/moving.ts) lives in the browser and tells here what drives near the viewer. No three.js here: the tests read this file too.
/** Something that drives near the viewer. */
export type Mover = { id: string; x: number; y: number; z: number; turn: number; pitch: number; v: number }
/** Somebody's bus: his id follows the mark. */
export const MARK = 'a:'
/** A bus: its number, where it goes, its next stop and how many metres away that is, the seconds it still stands, and how many stops lie behind it. */
export type BusNow = Mover & { ref: string; to: string; next: string; far: number; rest: number; stops: number; /** Only for the one whom it carries: what he is on the way to, and the seconds until he gets off. */ note?: string; until?: number }
/** What the traffic can tell. `drive` moves one that is ridden on to a time of the city's clock, before anything else is drawn in this frame. */
export const road = { buses: () => [] as BusNow[], bus: (_id: string): BusNow | null => null, drive: (_id: string, _t: number) => {} }

/** The inside of the bus in metres, from the middle of its floor plan: x to the left, z to the front. */
export const BUS_IN = { x: 1.17, back: -5.08, front: 5.1, floor: .84, roof: 3.0, doors: [4.18, -.62], dw: 1.16, cab: 3.55 }
type Box = [x0: number, x1: number, z0: number, z1: number]
/** The rows of seats: the middle of a pair, x and z. */
export const PAIRS: [number, number][] = [...Array.from({ length: 10 }, (_, i) => [-.74, 2.72 - i * .77] as [number, number]), ...[2.72, 1.95, 1.18, .41, -1.78, -2.55, -3.32, -4.21].map(z => [.74, z] as [number, number])]
/** The bench at the back: five beside each other. */
export const LAST = -4.9
const B = BUS_IN, boxes: Box[] = [...PAIRS.map(([x, z]): Box => [x - .43, x + .43, z - .3, z + .3]), [-1.2, 1.2, -5.2, LAST + .22], [-1.2, .1, B.cab - .05, 5.2], [.1, 1.2, 4.86, 5.2]], REACH = .17
export function freeIn(x: number, z: number) { const door = B.doors.some(d => Math.abs(z - d) < .42); if (x > (door ? 1.15 : .95) || x < -.95 || z < B.back + .3 || z > B.front - .3) return false; return !boxes.some(q => x > q[0] - REACH && x < q[1] + REACH && z > q[2] - REACH && z < q[3] + REACH) }
export function stepIn(x: number, z: number, dx: number, dz: number): [number, number] { if (freeIn(x + dx, z + dz)) return [x + dx, z + dz]; if (freeIn(x + dx, z)) return [x + dx, z]; if (freeIn(x, z + dz)) return [x, z + dz]; return [x, z] }
export const BUS_PLACES: Place[] = [
  { id: 'door', name: 'Stand at the door', x: .98, z: -.6, yaw: 1.15, tilt: -.08, high: 1.58 },
  { id: 'window', name: 'Sit by the window', x: .9, z: 1.98, yaw: .75, tilt: -.05, high: 1.16 },
  { id: 'front', name: 'Look out at the front', x: .36, z: 3.9, yaw: -.05, tilt: -.1, high: 1.6 },
  { id: 'crowd', name: 'Stand at the back', x: 0, z: -3.9, yaw: 0, tilt: -.06, high: 1.62 },
]
/** Where people sit and stand in a bus: seats at the windows first, then the others, then the aisle from the middle door on. */
export const BUS_SPOTS: Spot[] = (() => {
  const o: Spot[] = []; let n = 0; const luck = () => (++n * .6180340) % 1, near = (z: number) => z > 1.9 ? B.doors[0] : B.doors[1]
  const put = (x: number, z: number, face: number, look: number, a: number, b: number) => o.push({ x, z, face, look, much: a + (b - a) * luck(), door: near(z) })
  for (const [x, z] of PAIRS) { const s = Math.sign(x); put(s * .95, z - .06, 0, 1, .03, .5); put(s * .53, z - .06, 0, 1, .16, .62) } for (const x of [-.94, -.47, 0, .47, .94]) put(x, LAST + .06, 0, 1, .1, .6)
  for (let i = 0; i < 17; i++) { const z = 2.95 - i * .43, s = i % 2 ? 1 : -1; put(s * .13, z, s * (i % 3 ? 1.45 : .5), 2, .48, .98) }
  put(.86, B.doors[1] + .1, 1.5, 2, .45, .7); put(.72, B.doors[1] - .3, 1.9, 0, .6, .95); put(.6, B.doors[0] - .2, 1.2, 2, .55, .9); return o
})()
/** The way of a passenger from his place through his door to the footpath. */
export function leaves(q: Spot): [number, number][] { const seat = q.look === 1, a: [number, number] = [q.x, q.z]; return [a, ...(seat && Math.abs(q.x) > .2 ? [[Math.sign(q.x) * .08, q.z] as [number, number]] : []), [.1, q.door + (q.z > q.door ? .1 : -.1)], [1.1, q.door], [2.1, q.door], [2.9, q.door + (q.z > q.door ? 1.1 : -1.1)]] }
/** How full a bus is at an hour, 0 to 1: the way to work and back, less at noon, nearly empty at night. day: 0 Sunday. */
export function inBus(h: number, day: number) { const C: [number, number][] = [[0, .06], [5, .08], [7, .5], [8.5, .92], [10, .85], [12, .5], [15, .48], [17, .74], [18.5, .98], [20, .8], [21.5, .42], [23, .16], [24, .06]]; let i = 1; while (i < C.length - 1 && C[i][0] < h) i++; const [a, p] = C[i - 1], [b, q] = C[i]; return (p + (q - p) * (h - a) / (b - a)) * (day === 0 ? .55 : day === 6 ? .78 : 1) }

const clock = (s: number) => s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s` : `${Math.ceil(s)} s`
const far = (m: number) => m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`
/** A city bus to ride in. */
export function busRide(_: Layout, seat: Seat): Ride | null {
  if (!road.bus(seat.id)) return null; let last: { name: string; text: string } | null = null
  return {
    seat, floor: B.floor, places: BUS_PLACES, partFor: () => 0, step: stepIn, half: [1.25, 5.3], away: [9, -6, 5],
    pose: t => { road.drive(seat.id, t); const o = road.bus(seat.id); if (!o) return null; const s = Math.min(1, o.v / 9); return { x: o.x, z: o.z, y: o.y + .07 + s * (.007 * Math.sin(t * 8.3) + .005 * Math.sin(t * 13.1 + 1)), turn: o.turn, pitch: o.pitch + s * .0016 * Math.sin(t * 5.1), roll: s * (.004 * Math.sin(t * 2.3) + .002 * Math.sin(t * 6.1 + 2)), moving: o.v } },
    news: (): News => {
      const o = road.bus(seat.id); if (!o) return { title: last?.name ?? 'Bus', text: '', left: 0, next: '', gone: 'This bus has reached the end of its line.' }
      const title = `Bus ${o.ref}${o.to ? ` to ${o.to}` : ''}`; last = { name: title, text: '' }
      return { title, text: o.note !== undefined ? `${o.note ? o.note[0].toUpperCase() + o.note.slice(1) : 'On the way'}. ${o.rest > 0 ? 'People get in' : `Gets off in ${clock(o.until ?? 0)}`}` : o.rest > 0 ? `At ${o.next || 'a stop'}, goes on in ${Math.ceil(o.rest)} s` : o.next ? `Next stop: ${o.next}, ${far(o.far)}` : 'On its way', left: o.rest > 0 ? o.rest : o.far / 6, next: o.rest > 0 ? '' : o.next, gone: null }
    },
  }
}
/** The seat of somebody in his bus: x and z in its frame, always at a window. */
export function seatOf(id: string): [number, number] { let n = 0; for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0; const i = 2 + n % 5; return [-.95, PAIRS[i][1] - .06] }
/** A bus that stands or crawls beside the viewer. */
export function busBeside(x: number, z: number): { seat: Seat; name: string } | null { let best: BusNow | null = null, d = 26; for (const o of road.buses()) { if (o.v > 3.5 || o.id.startsWith(MARK)) continue; const e = Math.hypot(o.x - x, o.z - z); if (e < d) { d = e; best = o } } return best && { seat: { kind: 'bus', id: best.id, part: 0 }, name: `Bus ${best.ref}` } }
/** The buses around, the closest first, each number and way once. */
export function busesNear(x: number, z: number): BusNow[] { const had = new Set<string>(); return road.buses().filter(o => !o.id.startsWith(MARK)).map(o => ({ o, d: Math.hypot(o.x - x, o.z - z) })).sort((a, b) => a.d - b.d).filter(({ o }) => { const k = o.ref + o.to; if (had.has(k)) return false; had.add(k); return true }).slice(0, 5).map(q => q.o) }
