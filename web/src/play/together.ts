import { flight, flyPlace } from '../camera/Rig'
import { api, get, set, toast } from '../net'
import { aboard, sit, type Kind, type Seat } from '../scene/aboard'
import { foot, land } from '../scene/foot'
import { board } from '../scene/RideView'
import { NAMES, road, type Small } from '../scene/road'
import { byDoor, indoors, open, roomOf, rooms, type Room } from '../scene/rooms'
import { row } from './line'
import { at, crumb, led, others, OWN, placeOf, type Other, type Spot, type Trail } from './others'

// Going through the city together: to where a friend is, beside him in the street, through the same door and into the same train or rickshaw. The server is asked only where somebody far away is.
export const company = { /** With whom he goes, and the way that one has taken. */ trail: null as Trail | null, /** On the way through the air to somebody, or still getting down there. */ going: false }
const spot: Spot = { x: 0, z: 0, y: 0, turn: 0, sx: 0, sz: 0, st: 0, speed: 0 }, clock = () => performance.now() / 1000
const first = (o: Other) => o.who.name.split(' ')[0]
/** His own place in the words of the others. */
const mineAt = () => row()?.[6] ?? null
/** The nearest other player within reach: beside him in the street or in a room, or in the same vehicle. */
export function beside(): string {
  const r = row(), t = clock(); let best = '', d = r?.[6] && placeOf(r[6]) ? 30 : 4.5; if (!r) return ''
  for (const o of others.values()) { if (o.place !== r[6]) continue; const p = at(o, t, spot); if (!p) continue; const ride = !!placeOf(o.place), e = ride ? Math.hypot(p.sx - (r[7] ?? 0), p.sz - (r[8] ?? 0)) : Math.hypot(p.x - r[1], p.z - r[2]); if (e < d) { d = e; best = o.id } } return best
}
export function leave() { company.trail = null }
/** The door of a room that somebody has gone into: the malls and markets by their name, all others by what the map knows near him. */
function roomBy(id: string, x: number, z: number): Room | null {
  const base = id.replace(/\/\d+$/, ''), r = roomOf(id) ?? rooms(get().layout).find(q => q.id === id || q.id === base) ?? [...byDoor.list?.(x, z) ?? [], ...(byDoor.all?.(x, z, 30) ?? []).map(r => ({ r }))].map(q => q.r).find(q => q.id === base) ?? [byDoor.home?.(x, z, 30), byDoor.near?.(x, z, 60)?.r].find(q => q?.id === base) ?? null
  if (r?.hall) open(r); return roomOf(id) ?? r
}
/** Goes where he is: into the same vehicle or room, or beside him. True if that was possible from here. */
function go(o: Other): boolean {
  const p = at(o, clock(), spot), q = placeOf(o.place); if (!p) return false
  if (q) { board({ kind: q.kind as Kind, id: q.id, part: q.part }, 'door', true); company.going = false; moved = true; return true }
  if (o.place) { const r = roomBy(o.place.slice(2), p.x, p.z); if (!r) return false; if (get().aboard) set({ aboard: null }); if (foot.on) indoors.shot = { id: r.id, eye: true }; set({ room: r.id, sel: null, follow: false, director: null, dialog: null, aboard: null, walk: true }); return true }
  if (get().room) { set({ room: null }); return true } if (get().aboard) { set({ aboard: null }); return true }
  return land(p.x - Math.sin(p.turn) * 1.7, p.z - Math.cos(p.turn) * 1.7, p.turn, p.y)
}
let moved = false, tried = 0, lost = 0, wish = '', times = 0 // whatever cannot be reached is not tried again every moment
/** He gets in beside the others, not onto somebody's knees. */
function seatFree() {
  const R = aboard.on, at_ = mineAt(); if (!moved || !R || !at_) return; moved = false; const taken = [...others.values()].filter(o => o.place === at_).map(o => at(o, clock(), { ...spot })!).filter(Boolean); if (!taken.length) return
  const free = (q: { x: number; z: number }) => Math.min(...taken.map(p => Math.hypot(p.sx - q.x, p.sz - q.z))), best = R.places.filter(q => R.partFor(q.id) === R.seat.part && q.id !== 'captain').sort((a, b) => Math.min(1.2, free(b)) - Math.min(1.2, free(a)))[0]; if (best && free(aboard.me) < .6) sit(R, best.id, true)
}
/** The vehicle of another player that stands or crawls beside the viewer and has a place left: which one, and how it is called. */
export function liftBeside(x: number, z: number): { seat: Seat; name: string } | null {
  for (const o of others.values()) { const q = placeOf(o.place); if (!q || q.kind === 'bus' || q.id !== '@' + o.id) continue; const c = road.car(q.id); if (!c || c.v > 2 || Math.hypot(c.x - x, c.z - z) > 5.5) continue
    const room = q.kind === 'scooter' ? 1 : 3; if ([...others.values()].filter(k => k !== o && k.place === o.place).length < room) return { seat: { kind: q.kind as Kind, id: q.id, part: 0 }, name: `${first(o)}'s ${NAMES[q.kind as Small].toLowerCase()}` } } return null
}
/** Gets in with another player, on a place that is free. */
export const join = (seat: Seat) => { moved = true; board(seat, 'door') }
/** Goes along with somebody from now on. */
export function along(id: string) { const o = others.get(id); set({ dialog: null }); if (!o) return; company.trail = { to: id, pts: [], x: foot.x, z: foot.z, near: 1e9, when: clock() }; lost = 0; toast(`You go along with ${first(o)}. Walk by yourself at any time.`) }
/** Half a second of going together. */
export function follow() {
  seatFree(); const w = company.trail; if (!w || company.going) return; const o = others.get(w.to), t = clock(), s = get()
  if (!o) { if (!lost) lost = t; if (t - lost > 5 && t - tried > 8) { tried = t; void visit(w.to, true) } return } lost = 0
  const here = mineAt(); if (here === null || !at(o, t, spot)) return
  if (o.place !== here) { if (wish !== o.place) { wish = o.place; times = 0 } if (t - tried > 2.5 * 2 ** Math.min(4, times) && t - o.steps[0].t > .9) { tried = t; times++; w.pts.length = 0; go(o) } return } wish = ''
  if (here) return; const d = Math.hypot(spot.x - foot.x, spot.z - foot.z); if (d < w.near - .5 || d < 4) { w.near = d; w.when = t } else w.near = Math.min(w.near + .15, d)
  if ((d > 45 || t - w.when > 6) && !s.dialog) { w.pts.length = 0; w.near = 1e9; w.when = t; go(o) } // a wall or a crowd between them
}
/** What his feet do while he goes along with somebody and presses no key (camera/Rig.tsx). */
export function steps(): [number, number, boolean] | null {
  const w = company.trail, o = w && others.get(w.to); if (!w || !o || o.place || company.going || !at(o, clock(), spot)) return null; crumb(w, spot.x, spot.z); return led(w, foot.x, foot.z, foot.yaw)
}
/** To another player, wherever in the city he is. stay: and along with him. */
export async function visit(id: string, stay = false) {
  let p: { name: string; x: number; z: number; place: string } | undefined, name = ''
  try { const r = await api<{ players: { name: string; x: number; z: number; place: string }[]; name?: string }>('/players?id=' + encodeURIComponent(id)); p = r.players[0]; name = (p?.name ?? r.name ?? 'This player').split(' ')[0] } catch (e) { return toast((e as Error).message) }
  if (!p) { if (stay) leave(); return toast(`${name} is not in the city just now.`) }
  const q = placeOf(p.place), s = get(); set({ dialog: null, sel: null, follow: false }); company.trail = stay ? { to: id, pts: [], x: p.x, z: p.z, near: 1e9, when: clock() } : null
  const arrives = () => { company.going = false; lost = 0; tried = 0 }
  if (q && !OWN.test(q.kind)) { company.going = true; if (!s.walk) set({ walk: true }); foot.on = false; board({ kind: q.kind as Kind, id: q.id, part: q.part }, 'door'); moved = true; window.setTimeout(arrives, 1500); return toast(`You are with ${name}.`) }
  // Through the air to the place, then down beside him as soon as the streets stand there.
  const near = foot.on && !s.room && !s.aboard && Math.hypot(p.x - foot.x, p.z - foot.z) < 120; company.going = true; if (!near) { set({ room: null, aboard: null }); flyPlace(p.x, p.z, true) /* the camera ends the walk by itself when it takes off */ } const t0 = performance.now()
  const i = window.setInterval(() => {
    const t = performance.now() - t0, o = others.get(id); if (!near && flight.to !== null && t < 25000) return; if (!get().walk) set({ walk: true }); if (!foot.on && t < 30000) return
    if (o && (o.steps.length && go(o)) || t > (near ? 4000 : 34000)) { clearInterval(i); arrives(); if (o) toast(`You are with ${name}.`) }
  }, 400)
}
/** Into the city from where there is no ground, as over the sea where the page begins: to where he was last, or to the station that is near. */
export function arrive() {
  const s = get(), l = s.layout!, a = l.areas.find(q => q.id === s.here) ?? l.areas[0], [x, z] = s.last ?? [a.x, a.platform.z]; company.going = true; flyPlace(x, z, true); const t0 = performance.now()
  const i = window.setInterval(() => { const t = performance.now() - t0; if (flight.to !== null && t < 25000) return; if (!get().walk && t < 30000) set({ walk: true }); if (foot.on || t > 32000) { clearInterval(i); company.going = false } }, 300)
}
/** Where a place lies, for the lists: what somebody is doing there, in a word. */
export const doing = (place: string) => { const q = placeOf(place); return q ? ({ train: 'on a train', metro: 'on the metro', bus: 'on a bus', ferry: 'on a ferry', auto: 'in a rickshaw', taxi: 'in a taxi', scooter: 'on a scooter', car: 'in a car', plane: 'in a plane', stadium: 'in a stadium' } as Record<string, string>)[q.kind] ?? '' : place ? 'inside a house' : 'in the street' }
