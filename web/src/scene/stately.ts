import { MARKS, spotOf } from './real/landmarks'
import type { Order } from './inside/hall'
import type { Room } from './rooms'
import { storeys } from './tall'
import { hallRoom } from './worship'

// The famous buildings that are drawn by hand (real/marks.ts, marks2.ts) and are no houses of worship: what one finds behind their doors. The walls here are those of the drawing; how the real rooms lie we do not know, and nothing in them is copied.
type Hall = { /** The drawing. */ of: string; name: string; what: Order['what']; civic?: Order['civic']; /** Corners as the drawing has them: x to the right, z to the front. */ r: number[]; h: number; /** The door, and how far it is turned from the front. */ door: [number, number, number?]; floors?: number; /** Homes: how high they are stacked. */ sort?: number }
const box = (w: number, d: number, x = 0, z = 0) => [x - w / 2, z - d / 2, x + w / 2, z - d / 2, x + w / 2, z + d / 2, x - w / 2, z + d / 2], round = (r: number, n = 24) => Array.from({ length: n }, (_, i) => [Math.sin(i / n * Math.PI * 2) * r, Math.cos(i / n * Math.PI * 2) * r]).flat()
const LIST: Hall[] = [
  { of: 'taj', name: 'Taj Mahal Tower, Hotel', what: 'hotel', r: box(33.4, 23.4, 55), h: 86, door: [55, 11.7] },
  { of: 'bmc', name: 'Municipal Corporation Building', what: 'civic', civic: 'ward', r: turned(box(49, 16.4), 17, 12, 2.05), h: 24, door: spun(0, 8.2, 17, 12, 2.05), floors: 3 },
  { of: 'museum', name: 'Chhatrapati Shivaji Maharaj Vastu Sangrahalaya', what: 'civic', civic: 'museum', r: [-30.6, -7.7, 30.6, -7.7, 30.6, 7.7, 9.8, 7.7, 9.8, 11.7, -9.8, 11.7, -9.8, 7.7, -30.6, 7.7], h: 14, door: [0, 11.7], floors: 2 },
  { of: 'townhall', name: 'Asiatic Society Town Hall', what: 'civic', civic: 'library', r: box(83, 33, 0, -6), h: 14, door: [0, 10.5] },
  { of: 'crawford', name: 'Crawford Market', what: 'civic', civic: 'market', r: [71, 56, 63, 24, 15, 35.6, -53.6, -49, -81, -27, -4.4, 65, 2, 67.4, 17, 67.4], h: 9, door: [-64.9, -47.9, Math.atan2(-60, -80)] },
  { of: 'bse', name: 'Stock Exchange', what: 'office', r: box(43.4, 39.4), h: 109, door: [-21.7, 0, -Math.PI / 2] },
  { of: 'planetarium', name: 'Nehru Planetarium', what: 'civic', civic: 'cinema', r: round(19.6), h: 8, door: [20, 0, Math.PI / 2] },
  { of: 'nehrucentre', name: 'Nehru Centre', what: 'civic', civic: 'museum', r: round(13.8), h: 60, door: [16.4, 0, Math.PI / 2], floors: 3 },
  { of: 'nmacc', name: 'Arts Centre', what: 'civic', civic: 'stage', r: [-91, -56, -133, -51, -139, -5, -145, 8, -154, 14, -170, 14, -182, 8, -192, -4, -195, 14, -171, 38, -158, 20, -147, 15, -124, 24, -89, -29], h: 38, door: [-112, -53.5, Math.atan2(-5, -42) ] },
  { of: 'worldone', name: 'World One', what: 'home', r: box(19.6, 19.6), h: 236, door: [0, -21.8, Math.PI], sort: 2 },
  { of: 'terminal_two', name: 'Airport Terminal 2', what: 'civic', civic: 'airport', r: box(148, 194, -168), h: 17, door: [-242, 0, -Math.PI / 2] },
  { of: 'terminal_one', name: 'Airport Terminal 1', what: 'civic', civic: 'airport', r: [-160, -168, -168, -136, -28, -47, 31, -16, 63, -2, 65, -18, 129, -123, 6, -196, -40, -213, -86, -218, -122, -236], h: 12, door: [-98, -91.5, Math.atan2(-89, 140)] },
  { of: 'racecourse', name: 'Mahalaxmi Racecourse Stand', what: 'office', r: box(95, 8.6, 0, -13), h: 10.5, door: [0, -17.3, Math.PI] },
]
function turned(r: number[], x: number, z: number, t: number) { const c = Math.cos(t), s = Math.sin(t), o: number[] = []; for (let i = 0; i < r.length; i += 2) o.push(x + r[i] * c + r[i + 1] * s, z - r[i] * s + r[i + 1] * c); return o }
function spun(a: number, b: number, x: number, z: number, t: number): [number, number, number] { const [u, v] = turned([a, b], x, z, t); return [u, v, t] }
/** Whoever looks for them finds them like any other house with a door. */
export const stately: Room[] = LIST.map(q => {
  const m = MARKS.find(o => o.id === q.of)!, [X, Z] = spotOf(m.lat, m.lon), r = turned(q.r, X, Z, m.turn).map(v => Math.round(v * 100) / 100), [x, z] = turned([q.door[0], q.door[1]], X, Z, m.turn), o = hallRoom(q.name, q.what, r, q.h, x, z, m.turn + (q.door[2] ?? 0)), H = o.hall!
  if (q.civic) { H.civic = q.civic; o.tall = H.tall = q.floors ?? 1 } if (q.sort !== undefined) { H.sort = q.sort; H.seed = 41; o.tall = Math.min(8, storeys(q.h)) } o.id = o.base = 'famous' + o.id; o.mark = q.of; return o
})
