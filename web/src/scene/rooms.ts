import { get, type Layout } from '../net'

// The places that one can go into. Small, and without three.js: the flat map, the search and the camera ask it too. What stands inside is in scene/inside/, which is loaded when somebody looks in.
export type Room = { id: string; name: string; kind: 'home' | 'mall'; area: string; x: number; z: number; face: number; r: number; /** Its walls, x and z in turn. */ outline: number[]; /** The middle of the outline. */ cx: number; cz: number; /** Each door: x, z, and a point in front of it. */ doors: [number, number, number, number][] }
let of: Layout | null = null, list: Room[] = []
export function rooms(l = get().layout): Room[] {
  if (!l || l === of) return list; of = l
  list = Object.entries(l.places).filter(([, p]) => p.outline).map(([id, p]) => { const o = p.outline!, xs = o.filter((_, i) => !(i % 2)), zs = o.filter((_, i) => i % 2); return { id, name: p.name, kind: p.style as Room['kind'], area: p.area, x: p.x, z: p.z, face: p.face, r: p.r!, outline: o, cx: (Math.min(...xs) + Math.max(...xs)) / 2, cz: (Math.min(...zs) + Math.max(...zs)) / 2, doors: p.doors! } })
  return list
}
export function within(o: number[], x: number, z: number) { let on = false; for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) if (o[i + 1] > z !== o[j + 1] > z && x < (o[j] - o[i]) * (z - o[i + 1]) / (o[j + 1] - o[i + 1]) + o[i]) on = !on; return on }
/** The room that a point on the ground lies in. */
export function roomAt(x: number, z: number): Room | null { for (const q of rooms()) if (Math.abs(x - q.cx) < q.r + 8 && Math.abs(z - q.cz) < q.r + 8 && within(q.outline, x, z)) return q; return null }
export const roomOf = (id: string | null) => id ? rooms().find(q => q.id === id) ?? null : null
/** The nearest place that one can look into, not farther than `far` from its walls. */
export function roomNear(x: number, z: number, far = 45): Room | null { let best: Room | null = null, d = far; for (const q of rooms()) { const e = q.kind === 'home' ? Math.hypot(x - q.x, z - q.z) : within(q.outline, x, z) ? 0 : Math.min(...q.doors.map(o => Math.hypot(x - o[0], z - o[1]))); if (e < d) { d = e; best = q } } return best }
/** The camera's own say: what the inside of a room does to walls, light and sound is read from here. */
export const indoors = { /** The room whose walls stand and can be seen: then the city outside is left out. */ on: null as string | null, /** How high the walls are shown, in metres. */ cut: 99, /** The viewer stands in the room and looks around with his own eyes. */ eye: false, /** Walls that such a viewer cannot walk through: x, z, x, z. */ walls: null as number[][] | null, /** A wish to the camera: look at this room from above, or from the eyes of somebody in it. Without a room: stand before the door of the last one. */ shot: null as { id: string; eye: boolean; out?: boolean } | null }
