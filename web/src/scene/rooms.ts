import { get, type Layout } from '../net'

// The places that one can go into. Small, and without three.js: the flat map, the search and the camera ask it too. What stands inside is in scene/inside/, which is loaded when somebody looks in.
export type Room = { id: string; /** Which floor it is, and the ground floor of the same building. */ floor: number; base: string; name: string; kind: 'home' | 'mall'; area: string; /** The part of the city it lies in, for a place that no lane of the people here leads to. */ town?: string; x: number; z: number; face: number; r: number; /** Its walls, x and z in turn. */ outline: number[]; /** The middle of the outline. */ cx: number; cz: number; /** Each door: x, z, and a point in front of it. */ doors: [number, number, number, number][] }
/** What stands beside the plans (tools/city/inside.py): the floors that only viewers go to, and whole malls that the people of the city do not know. The server has no work with them. */
type More = { id: string; floors: { id: string; floor: number; name: string }[] } & Partial<Pick<Room, 'name' | 'town' | 'x' | 'z' | 'face' | 'r' | 'outline' | 'doors'>>
let of: Layout | null = null, list: Room[] = [], more: More[] = [], asked = ''
const make = (id: string, name: string, kind: Room['kind'], area: string, p: { x: number; z: number; face: number; r?: number; outline?: number[]; doors?: Room['doors'] }, floor = 0, base = id): Room => { const o = p.outline!, xs = o.filter((_, i) => !(i % 2)), zs = o.filter((_, i) => i % 2); return { id, floor, base, name, kind, area, x: p.x, z: p.z, face: p.face, r: p.r!, outline: o, cx: (Math.min(...xs) + Math.max(...xs)) / 2, cz: (Math.min(...zs) + Math.max(...zs)) / 2, doors: p.doors! } }
export function rooms(l = get().layout): Room[] {
  if (l?.city?.inside && asked !== l.city.inside) { const v = asked = l.city.inside; fetch(`/inside/${v}/rooms.json`).then(r => { if (!r.ok) throw 0; return r.json() }).then((q: More[]) => { more = q; of = null }).catch(() => { setTimeout(() => { if (asked === v) asked = '' }, 20000) }) }
  if (!l || l === of) return list; of = l
  list = Object.entries(l.places).filter(([, p]) => p.outline).map(([id, p]) => make(id, p.name, p.style as Room['kind'], p.area, p, p.floor ?? 0, p.floor ? Object.keys(l.places).find(k => id.startsWith(k + '_') && l.places[k].style === 'mall' && !l.places[k].floor) ?? id : id))
  for (const q of more) { let g = list.find(r => r.id === q.id); if (!g) { if (!q.outline) continue; g = { ...make(q.id, q.name!, 'mall', '', q as Parameters<typeof make>[4]), town: q.town }; list.push(g) } for (const f of q.floors) list.push({ ...g, id: f.id, floor: f.floor, name: f.name, base: g.id, doors: [] }) }
  return list
}
export function within(o: number[], x: number, z: number) { let on = false; for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) if (o[i + 1] > z !== o[j + 1] > z && x < (o[j] - o[i]) * (z - o[i + 1]) / (o[j + 1] - o[i + 1]) + o[i]) on = !on; return on }
/** The floors of the same building, from the highest down. */
export const floorsOf = (r: Room) => rooms().filter(q => q.base === r.base).sort((a, b) => b.floor - a.floor)
/** The room that a point lies in, on the ground or on the floor that is named. */
export function roomAt(x: number, z: number, floor = 0): Room | null { for (const q of rooms()) if (q.floor === floor && Math.abs(x - q.cx) < q.r + 8 && Math.abs(z - q.cz) < q.r + 8 && within(q.outline, x, z)) return q; return null }
export const roomOf = (id: string | null) => id ? rooms().find(q => q.id === id) ?? null : null
/** The nearest place that one can look into, not farther than `far` from its walls. */
export function roomNear(x: number, z: number, far = 45): Room | null { let best: Room | null = null, d = far; for (const q of rooms()) { if (q.floor || Math.abs(x - q.cx) > q.r + far || Math.abs(z - q.cz) > q.r + far) continue; const e = q.kind === 'home' ? Math.hypot(x - q.x, z - q.z) : within(q.outline, x, z) ? 0 : Math.min(...q.doors.map(o => Math.hypot(x - o[0], z - o[1]))); if (e < d) { d = e; best = q } } return best }
/** The camera's own say: what the inside of a room does to walls, light and sound is read from here. */
export const indoors = { /** The room whose walls stand and can be seen: then the city outside is left out. */ on: null as string | null, /** How high the walls are shown, in metres. */ cut: 99, /** The viewer stands in the room and looks around with his own eyes. */ eye: false, /** Walls that such a viewer cannot walk through: x, z, x, z. */ walls: null as number[][] | null, /** A wish to the camera: look at this room from above, or from the eyes of somebody in it. Without a room: stand before the door of the last one. */ shot: null as { id: string; eye: boolean; out?: boolean } | null }
