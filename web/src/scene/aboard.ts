// Riding along in something that moves. This file knows no vehicle: each kind says for itself where it is, what is inside and where one can sit. Without imports: the timetable, the camera and the flat map read it too.
export type Kind = 'train' | 'bus' | 'auto' | 'taxi' | 'scooter' | 'car' | 'plane' | 'metro' | 'ferry' | 'stadium'
/** What the viewer rides in: the kind, which one of them, and which part of it (the coach of a train, 0 at the front). */
export type Seat = { kind: Kind; id: string; part: number }
export const same = (a: Seat | null, b: Seat | null) => !!a && !!b && a.kind === b.kind && a.id === b.id && a.part === b.part
/** The middle of the floor on the map, how it leans, and its speed in metres a second. */
export type Pose = { x: number; y: number; z: number; turn: number; pitch: number; roll: number; moving: number }
/** Eyes in the frame of the vehicle: x to its left, z to its front, the way they look (0 to the front, a quarter turn to the left) and how far up, and their height above the floor. */
export type View = { x: number; z: number; yaw: number; tilt: number; high: number }
export type Place = View & { id: string; name: string }
/** What stands in the bar below: a title, what comes next, and whether the ride is over. */
export type News = { title: string; text: string; /** Seconds until it stops, or goes on. */ left: number; /** The next stop, for the voice that calls it out. */ next: string; gone: string | null }
export interface Ride {
  seat: Seat
  /** Where it is at a time of the city's clock, or null when it runs no more. */
  pose(t: number): Pose | null
  /** Metres from its middle point up to the floor. */
  floor: number
  places: Place[]
  /** Another part of the same vehicle, if a place is only there. */
  partFor(place: string): number
  /** He drives it himself (drive.ts): the keys steer. */
  driven?: boolean
  /** One only sits in it: the keys do not walk. */
  seated?: boolean
  /** The place beside somebody whom the viewer rides along with, where there is just one. */
  beside?: View
  /** A step inside, stopped by walls and benches. */
  step(x: number, z: number, dx: number, dz: number): [number, number]
  news(t: number): News
  /** Half its width and half its length: no rain falls in there. */
  half: [number, number]
  /** A long lens that follows what happens, from the place called `camera`: a point in the frame of the vehicle, and how wide the picture is, in degrees. */
  lens?(t: number): { x: number; y: number; z: number; fov: number } | null
  /** Where the camera stands when one has got off: metres to its left, to its front, and up. */
  away: [number, number, number]
  /** Or where on the map the camera goes, when one gets off high up in the air. */
  home?: [number, number]
}
export const aboard = {
  /** What is ridden and drawn from inside, with the camera in it. */
  on: null as Ride | null,
  /** The clock of this frame. The vehicle, the people in it and the camera must read the same one: in two thousandths of a second a train goes three centimetres. */
  t: 0,
  at: null as Pose | null,
  me: { x: 0, z: 0, yaw: 0, tilt: 0, high: 1.6 } as View,
  /** Where he goes to, while he changes his place. */
  to: null as View | null,
  /** How many people are drawn in it. */
  heads: 0,
  /** The place he chose last. */
  place: '',
  /** A wish to the camera: he has got off, look at it from outside. */
  out: false,
  /** From where: the numbers of the last vehicle. */
  away: [17, -7, 7] as [number, number, number], home: null as [number, number] | null,
  /** He has got in with the one he follows, and wants to do so again. */
  along: false,
}
const eyes = ({ x, z, yaw, tilt, high }: View): View => ({ x, z, yaw, tilt, high })
/** Puts the viewer at one of the places, at once or on foot. */
export function sit(ride: Ride, id: string, now = false) { const p = ride.places.find(q => q.id === id) ?? ride.places[0]; aboard.place = p.id; if (now) { Object.assign(aboard.me, eyes(p)); aboard.to = null } else aboard.to = eyes(p) }
/** From the vehicle to the map and back. */
export function out(at: { x: number; z: number; turn: number }, x: number, z: number): [number, number] { const c = Math.cos(at.turn), s = Math.sin(at.turn); return [at.x + x * c + z * s, at.z - x * s + z * c] }
/** Where a stranger in the street goes when the vehicle that the viewer rides in comes: a step aside, out of its way. */
export function aside(x: number, z: number): [number, number] {
  const R = aboard.on, at = aboard.at; if (!R || !at || R.seat.kind === 'train' || Math.abs(x - at.x) > 26 || Math.abs(z - at.z) > 26) return [x, z]
  const [p, q] = into(at, x, z), wide = Math.max(.45, R.half[0]) + .55, far = q > 0 ? Math.max(0, q - Math.max(1, R.half[1])) : Math.max(0, -q - Math.max(1, R.half[1])) * 2, much = 1 - Math.min(1, Math.max(0, (far - 2) / (7 + (at.moving || 0) * .8))); if (Math.abs(p) > wide || !much) return [x, z]
  const k = (wide - Math.abs(p)) * much * much * (3 - 2 * much) * (p < 0 ? -1 : 1); return [x + Math.cos(at.turn) * k, z - Math.sin(at.turn) * k]
}
export function into(at: { x: number; z: number; turn: number }, x: number, z: number): [number, number] { const c = Math.cos(at.turn), s = Math.sin(at.turn), a = x - at.x, b = z - at.z; return [a * c - b * s, a * s + b * c] }
