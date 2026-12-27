import type { Ride, Seat } from './aboard'
import { clock } from './road'
import type { Layout } from '../net'

// Riding in an aircraft that lands in Mumbai or leaves it. No three.js here: the tests read this file too.
/** An aircraft now. go: it comes in to land, or it has taken off. left: seconds until its wheels touch the runway, or until it is out of sight in the clouds. */
export type PlaneNow = { id: string; name: string; go: 'in' | 'out'; x: number; y: number; z: number; turn: number; pitch: number; v: number; left: number }
/** What the sky can tell. The aircraft of the city fill it (real/scenes.ts). */
export const air = { /** Height of the viewer in an aircraft, 0 on the ground and outside. */ high: 0, list: (_t: number) => [] as PlaneNow[], plane: (_id: string, _t: number): PlaneNow | null => null }
/** Up to here one sees the city well enough to ride along. */
export const TOP = 800
/** The cabin: metres from the ground under it to the floor, half its width, the rows of seats from the first to the last, the metres between them, and the wall to the cockpit. */
export const JET = { floor: 2.95, half: 1.84, first: 8.8, last: -9.6, pitch: .8, wall: 12.6, nose: 16.9 }
export const ROWS = Array.from({ length: Math.round((JET.first - JET.last) / JET.pitch) + 1 }, (_, i) => +(JET.first - i * JET.pitch).toFixed(2))
/** Middle of each seat, from the window to the aisle. */
export const SEATS_X = [1.44, .96, .48]
/** Where people sit: windows first, then the aisle, then in between. */
export const JET_SPOTS = ROWS.flatMap((z, i) => [1, -1].flatMap(s => SEATS_X.map((x, k) => ({ x: s * x, z: z - .08, face: 0, look: 1, much: [.02, .5, .2][k] + ((i * 6 + k + (s > 0 ? 3 : 0)) * .6180340 % 1) * .45, door: 11.4 }))))
export const FULL = .86
const high = (y: number) => y < 1 ? 'On the runway' : `${y < 100 ? Math.round(y) : Math.round(y / 10) * 10} m high`
/** Where the camera goes after a flight that does not end on the ground: the apron of the airport. */
export const APRON: [number, number] = [-24260, -4560]
export function planeRide(_: Layout, seat: Seat): Ride | null {
  let last: PlaneNow | null = null, touched = -99, was = 1e9
  return {
    seat, floor: JET.floor, half: [2, 18], away: [42, -34, 14], seated: true, partFor: () => 0, step: (x, z) => [x, z], home: APRON,
    places: [
      { id: 'door', name: 'Window seat on the left', x: 1.46, z: ROWS[1] + .06, yaw: 1.36, tilt: -.24, high: 1.17 }, { id: 'front', name: 'Look out in front, in the cockpit', x: 0, z: 14.6, yaw: 0, tilt: -.17, high: 1.58 },
      { id: 'wing', name: 'Window seat behind the wing', x: 1.46, z: ROWS[17] + .06, yaw: 1.2, tilt: -.16, high: 1.17 }, { id: 'right', name: 'Window seat on the right', x: -1.46, z: ROWS[1] + .06, yaw: -1.36, tilt: -.24, high: 1.17 }, { id: 'aisle', name: 'Aisle seat at the back', x: .46, z: ROWS[19], yaw: -.08, tilt: -.02, high: 1.2 },
    ],
    pose: t => {
      const o = air.plane(seat.id, t); if (!o) return null; last = o; if (o.y < .5 && was > .5 && was < 40) touched = t; was = o.y; const roll = o.y < .5 ? Math.min(1, o.v / 70) : 0, fly = 1 - roll, bump = t - touched
      const y = roll * .012 * (Math.sin(t * 21) + Math.sin(t * 33 + 1)) + fly * .05 * (Math.sin(t * .9) + .6 * Math.sin(t * 2.3 + 1)) + (bump >= 0 && bump < 3 ? .12 * Math.exp(-bump * 2.4) * Math.sin(bump * 9) : 0)
      return { x: o.x, y: Math.max(-.1, o.y + y), z: o.z, turn: o.turn, pitch: o.pitch + fly * .004 * Math.sin(t * .7) - (bump >= 0 && bump < 4 ? .02 * Math.exp(-bump) : 0), roll: fly * (.014 * Math.sin(t * .43) + .006 * Math.sin(t * 1.7 + 2)) + roll * .002 * Math.sin(t * 17), moving: o.v }
    },
    news: t => {
      const o = air.plane(seat.id, t), title = (o ?? last)?.name ?? 'Plane'; if (!o || o.y > TOP + 60) return { title, text: '', left: 0, next: '', gone: (o ?? last)?.go === 'out' ? 'The plane has climbed into the clouds. You are back at the airport.' : (last?.y ?? 0) > 30 ? 'The plane went out of sight. You are back at the airport.' : 'You have landed in Mumbai.' }
      const speed = `${Math.round(o.v * 3.6)} km/h`; return { title, text: o.y < 1 ? `On the runway, ${speed}` : `${high(o.y)}, ${speed}${o.go === 'in' ? `, lands in ${clock(o.left)}` : ', climbing'}`, left: o.left, next: '', gone: null }
    },
  }
}
