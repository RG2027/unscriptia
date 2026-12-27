import { get } from '../net'
import { tiles, type Tile } from './real/tiles'
import { byDoor, within, type Room } from './rooms'
import { famous, worship } from './worship'

// The houses of worship, the schools and the colleges that one can go into: every building of the map that carries the name of one. Their doors are worked out here from what the city has loaded anyway, and their rooms are made when somebody opens one (inside/make.ts). Nothing about them is stored, and nothing is asked from the server.
const known = new WeakMap<Tile, Room[]>()
const of = (t: Tile): Room[] => { let out = known.get(t); if (!out) known.set(t, out = worship(t.boards, t.houses, t.x, t.z)); return out }
/** All of them that lie within `far` metres, as far as the city around is loaded. */
export function halls(x: number, z: number, far: number): Room[] {
  const out = famous.filter(r => Math.hypot(r.cx - x, r.cz - z) < far + r.r); for (const t of tiles.values()) if (Math.abs(t.x - x) < 250 + far && Math.abs(t.z - z) < 250 + far) for (const r of of(t)) if (Math.hypot(r.cx - x, r.cz - z) < far + r.r) out.push(r); return out
}
byDoor.near = (x, z, far) => { let best: Room | null = null, d = far; for (const r of halls(x, z, far)) { const e = within(r.outline, x, z) ? 0 : Math.hypot(x - r.x, z - r.z); if (e < d) { d = e; best = r } } return best && { r: best, d } }
byDoor.list = (x, z) => halls(x, z, 1600).map(r => ({ r, d: Math.hypot(r.cx - x, r.cz - z) })).sort((a, b) => a.d - b.d)
/** Is somebody of the city in this house now? Pupils and teachers are in their school; who prays stands at the door for all who see them from the street, and inside for those who look in. */
export function visits(r: Room, place: string | undefined) { const p = place ? get().layout?.places[place] : undefined; return !!p && !!r.hall && (r.hall.what === 'school' || r.hall.what === 'college' ? /school|college/ : /_(temple|steps|church|mosque|mandir)$|temple|dargah/).test(place!) && Math.hypot(p.x - r.x, p.z - r.z) < 34 }
