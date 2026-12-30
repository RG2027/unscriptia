import type { Camera } from 'three'

/** What moves and makes a noise near the viewer, written by the scenery in every frame. The sound and the smoke read it. */
export type Kind = 'auto' | 'taxi' | 'car' | 'scooter' | 'bus' | 'truck' | 'van' | 'metro'
/** Where the lamps of each kind stand, as the bodies in vehicles.ts and moving.ts have them: out from the middle, up, and along. First the rear ones, then the headlights. */
export const LAMP: Partial<Record<Kind, [[number, number, number], [number, number, number]]>> = { auto: [[.5, .75, -1.37], [0, .91, 1.2]], taxi: [[.67, .97, -1.76], [.54, .81, 1.7]], car: [[.68, .87, -1.98], [.59, .76, 1.93]], scooter: [[0, .71, -.89], [0, 1, .47]], bus: [[.83, .85, -4.35], [.78, .85, 4.38]], truck: [[.9, .97, -3], [.8, 1.02, 3.42]], van: [[.75, .99, -2.35], [.7, .95, 2.39]] }
export type Mover = { id: string; kind: Kind; x: number; y: number; z: number; turn: number; v: number; len: number; stuck: boolean; pull: number; spin: number; seen: number }
const all = new Map<string, Mover>()
let frame = 0
export const heard = {
  movers: all,
  camera: null as Camera | null,
  /** Strangers within 40 metres of the middle of the picture. */
  crowd: 0,
  /** A stadium near by: how loud its crowd is, how much it shouts, and the last ball that met a bat. */
  arena: { much: 0, shout: 0, crack: null as null | { x: number; z: number; n: number } },
  /** Seconds until the next lightning, while it rains. */
  storm: 6,
  /** Brightness of a flash of lightning, 0 to 1. */
  flash: 0,
  /** Thunder on its way: when it starts (page time in ms) and how far off it is, in metres. */
  thunder: null as null | { at: number; far: number },
  /** The lamps on the roof of a fire engine at work. */
  beacon: null as null | { x: number; y: number; z: number; turn: number; k: number },
  /** The drums of a mandal on its way to the water, and how many crackers go off (0 to 1). */
  drums: null as null | [number, number], crackers: 0,
  /** The last spark at the overhead wire: where, its number, and when (page time in ms). */
  spark: null as null | { x: number; y: number; z: number; n: number; at: number },
}
/** Something with an engine is here now. `stuck` means that something stands in its way: a reason to use the horn. A speed below 0 means: work it out from the way it has come. */
export function rolls(id: string, kind: Kind, x: number, y: number, z: number, turn: number, v: number, len: number, stuck: boolean, dt: number) {
  let m = all.get(id); if (!m) all.set(id, m = { id, kind, x, y, z, turn, v, len, stuck, pull: 0, spin: 0, seen: frame })
  if (v < 0) v = dt > 0 ? m.v + (Math.min(25, Math.hypot(x - m.x, z - m.z) / dt) - m.v) * Math.min(1, dt * 4) : m.v
  if (dt > 0) { const d = turn - m.turn; m.spin += (Math.atan2(Math.sin(d), Math.cos(d)) / dt - m.spin) * Math.min(1, dt * 4) }
  if (dt > 0) m.pull += (Math.max(-6, Math.min(6, (v - m.v) / dt)) - m.pull) * Math.min(1, dt * 5)
  m.kind = kind; m.x = x; m.y = y; m.z = z; m.turn = turn; m.v = v; m.stuck = stuck; m.seen = frame
}
let sparks = 0
/** Now and then a train draws a spark from the wire. */
export function sparkAt(x: number, y: number, z: number) { const t = performance.now(); if (!heard.spark || t - heard.spark.at > 900) heard.spark = { x, y, z, n: ++sparks, at: t } }
/** Once a frame: forget what is gone. */
export function sweep() { for (const [id, m] of all) if (frame - m.seen > 2) all.delete(id); frame++ }
/** The number of the platform beside a track, by its key (tracks.ts), for the announcements. Written by the stations when they are built. */
export const platforms = new Map<string, number>()
