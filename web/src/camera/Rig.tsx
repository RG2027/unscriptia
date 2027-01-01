import { led } from '../where'
import { heard } from '../scene/heard'
import { meter } from '../sound/meter'
import { MapControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { scenes, skip, stop } from './director'
import { connect, get, now, set, small, toast, type Agent, townMinutes, useStore, world } from '../net'
import { loose, travel, trip } from '../find/nav'
import { cover } from '../panels/slide'
import { origin } from '../scene/bend'
import { seen, whereIs } from '../scene/People'
import { inside, lines, onTrain, PLAT, stationFloors, stationsNear } from '../scene/rails'
import { rise } from '../scene/real/landmarks'
import { laneAt, roofAt, sight, stands } from '../scene/real/tiles'
import { byDoor, indoors, open, roomNear, roomOf, type Room } from '../scene/rooms'
import { aboard, out } from '../scene/aboard'
import { brake, wheel } from '../scene/drive'
import { air } from '../scene/air'
import { boatOf, leaves, ROUTES } from '../scene/ferry'
import { onMetro, tube, tubeNews } from '../scene/tube'
import { road } from '../scene/road'
import { choices } from '../scene/ride'
import { foot, hop, land, leave, sill, solid, stride } from '../scene/foot'
import { act, DEEDS, hands, ready, seat, view, zoom } from '../scene/play'
import { boxBehind, past, shown, wallBehind } from '../scene/shown'
import { arrive, company, steps } from '../play/together'
import { others } from '../play/others'
import { pace } from '../scene/Pace'

/** Is the camera above the roof or the footbridge that somebody stands under? Then the height of that station above the ground (a viaduct), else -1. over: from which height above the platform. */
function roofed(from: THREE.Vector3, to: THREE.Vector3, over = 4.1) {
  for (const f of stationsNear(to.x, to.z, 1)) { const up = to.y - f.y; if (up < 0 || up > 6 || from.y - f.y < PLAT + over) continue; const [x, z] = f.in(to.x, to.z); if (Math.abs(x - f.cx) < f.s.half + 6 && f.s.plats.some(p => inside(p, x, z))) return f.y } return -1
}
/** The height of the station whose platform lies right below, or -1. */
function shelter(p: THREE.Vector3) { for (const f of stationsNear(p.x, p.z, 1)) { const [x, z] = f.in(p.x, p.z); if (p.y > f.y && p.y < f.y + PLAT + 7 && f.s.plats.some(q => inside(q, x, z))) return f.y } return -1 }
/** Does a ticket window or a police booth of a station stand in between? */
function boothed(from: THREE.Vector3, to: THREE.Vector3) {
  return stationsNear(to.x, to.z, 14).some(f => { const [x, z] = f.in(to.x, to.z), [a, b] = f.in(from.x, from.z), dx = a - x, dz = b - z, L = dx * dx + dz * dz || 1; return f.s.booths.some(([u, w]) => { const k = ((u - x) * dx + (w - z) * dz) / L; return k > 0 && k < 1.1 && Math.hypot(u - x, w - z) > 1.7 && Math.hypot(x + dx * k - u, z + dz * k - w) < 1.8 && to.y + (from.y - to.y) * k < f.y + 3.3 }) })
}
/** True if a building or a footbridge or a station roof stands between the camera and the person. */
function hidden(from: THREE.Vector3, to: THREE.Vector3) {
  return roofed(from, to) >= 0 || boothed(from, to) || sight(to.x, to.y, to.z, from.x, from.y, from.z) < from.distanceTo(to) - .3
}
/** The free distance from a person towards the camera. */
function free(to: THREE.Vector3, from: THREE.Vector3, sel: string | null, thin = true) {
  const far = from.distanceTo(to); let open = Math.min(far, sight(to.x, to.y, to.z, from.x, from.y, from.z))
  // Other people block the view too, except the one they talk with.
  const mate = sel ? world.agents.get(sel)?.act.with : null, dx = (from.x - to.x) / far, dz = (from.z - to.z) / far
  if (thin) seen.forEach((p, id) => { if (id === sel || id === mate) return; const x = p.x - to.x, z = p.z - to.z, k = x * dx + z * dz; if (k > .9 && k < far + .4 && Math.abs(x * dz - z * dx) < .55 && Math.abs(p.y + .9 - to.y) < 2) open = Math.min(open, k - .4) })
  return open
}
const soon = { x: 0, z: 0, face: 0, walked: 0, speed: 0 }, there = new THREE.Vector3(), eye = new THREE.Vector3()
/** Where somebody on foot will be in two seconds is known already: will a wall be in the way by then? */
function blockedSoon(a: Agent | undefined, who: { x: number; z: number }, T: THREE.Vector3, from: THREE.Vector3) {
  if (!a?.act.path || a.act.ride) return false
  whereIs(a, now() + 2.2, soon); const x = soon.x - who.x, z = soon.z - who.z; if (Math.hypot(x, z) > 5) return false; there.set(T.x + x, T.y, T.z + z); eye.set(from.x + x, from.y, from.z + z)
  return hidden(eye, there) || free(there, eye, a.id, false) < eye.distanceTo(there) - .3
}
/** A flight to another part of the city, started from the train line map. */
export const flight = { to: null as number | null, z: 0, ang: 0, view: [] as number[], k: 0, time: 1, from: new THREE.Vector3(), cam: new THREE.Vector3(), best: null as number[] | null, late: 0, spot: false, over: false }
export function flyTo(id: string) { const a = get().layout!.areas.find(q => q.id === id)!; loose(); set({ follow: false, sel: null, director: null }); Object.assign(flight, { spot: false, over: false, to: a.x, z: a.platform.z, ang: a.ang ?? 0, view: turned(STATION, a.ang ?? 0), k: -1, best: null, late: 0 }) }
/** A station: over the tracks, with the footbridge, both sides of the line and the trains in view. */
const STATION = [40, 2, 0, 152, 46, 74]
/** A view in the frame of a station (target, then camera), turned the way its tracks run. */
const turned = (w: number[], ang: number) => { const c = Math.cos(ang), s = Math.sin(ang), t = (a: number, b: number) => [a * c + b * s, b * c - a * s], [p, q] = t(w[0], w[2]), [u, v] = t(w[3], w[5]); return [p, w[1], q, u, w[4], v] }
/** Turns and raises a view of a real place until no house hides it. The more of the railway is in sight, the better. */
function clearView(x: number, z: number, own: number[], ang = 0) {
  const w = own, c = Math.cos(ang), s = Math.sin(ang), at = (a: number, b: number) => [a * c + b * s, b * c - a * s]; let best = turned(w, ang), most = -1
  // Some stations lie below a building: then a little further along the line, where the tracks come out.
  for (const shift of [0, -210, 210, -380, 380]) { if (shift && most > 2.4) break
  for (const up of [1, 1.5, 2.1]) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const [cx, cz] = at(shift + w[0] + (w[3] - w[0]) * sx, w[2] + (w[5] - w[2]) * sz), [mx, mz] = at(shift + w[0], w[2]), cy = w[4] * up, X = x + cx, Z = z + cz
    if (roofAt(X, Z) > cy - 5) continue
    let n = 0; for (const [a, b] of [[0, 0], [-60, 0], [60, 0], [-25, 0], [25, 0], [0, 14], [0, -14]]) { const q = at(shift + w[0] + a, w[2] + b), tx = x + q[0], tz = z + q[1]; if (roofAt(tx, tz) < 7 && sight(X, cy, Z, tx, 5, tz) > Math.hypot(X - tx, cy - 5, Z - tz) - 1) n += a || b ? 1 : 2 }
    n -= (up - 1) * 1.5; if (n > most + .01) { most = n; best = [mx, w[1], mz, cx, cy, cz] }
  } }
  return best
}
/** Flies to a house, a shop or a corner. close: down to the street in front of it. */
export function flyPlace(x: number, z: number, close = false) { stop(); loose(); set({ follow: false, sel: null, director: null }); Object.assign(flight, { spot: true, over: false, to: x, z, view: close ? [0, 2.4, 0, 9, 3.4, 13] : [0, 5, 0, 40, 36, 44], k: -1, best: null, late: 0 }) }
/** Looks from above along the first part of a way, from its start towards its goal. */
export function flyAbove(x: number, z: number, toX: number, toZ: number) { const d = Math.hypot(toX - x, toZ - z) || 1, a = (toX - x) / d, b = (toZ - z) / d, r = THREE.MathUtils.clamp(d * .55, 95, 170); flyPlace(x, z); Object.assign(flight, { over: true, z, view: [a * r * .8, 0, b * r * .8, -a * r * .75, r * 1.45, -b * r * .75] }) }
/** The side from which a place is seen best: nothing in front of it, and the camera in no house. */
function placeView(x: number, z: number, w: number[]) {
  const r = Math.hypot(w[3], w[5]), y0 = Math.max(2.4, Math.min(40, roofAt(x, z) + 1.5)); let best = w, most = -1e9
  for (const [i, up] of [1, 1.45, 2].entries()) for (let k = 0; k < 16; k++) {
    const a = Math.atan2(w[3], w[5]) + k * Math.PI / 8, d = r * [1, .85, .6][i], cx = Math.sin(a) * d, cz = Math.cos(a) * d, cy = w[4] * up, X = x + cx, Z = z + cz; if (roofAt(X, Z) > cy - 3) continue
    let n = -i * 1.2 - Math.min(k, 16 - k) * .04; for (const [p, q, h, v] of [[0, 0, y0, 3], [cx / d * 4, cz / d * 4, 1.5, 2], [cx / d * 9, cz / d * 9, 1, 1.2], [-cz / d * 9, cx / d * 9, 2.4, .8], [cz / d * 9, -cx / d * 9, 2.4, .8]]) if (sight(x + p, h, z + q, X, cy, Z) > Math.hypot(X - x - p, cy - h, Z - z - q) - .6) n += v
    if (n > most + .01) { most = n; best = [w[0], w[1], w[2], cx, cy, cz] }
  }
  return best
}
/** A cut: the camera is at once somewhere else. The picture fades for a moment. */
const cut = () => set(s => ({ cuts: s.cuts + 1 }))
/** The opening shot comes in from the sea and ends over the wall of Marine Drive, with the whole curve of the bay ahead: camera and target at its start, then at its end. */
const START = [[-6420, 150, 1010], [-7300, 10, 120]], HOME: [number, number, number][] = [[-6883, 30, 325], [-7293, 8, innerWidth < innerHeight ? 212 : 230]]
/** The point on the ground the camera looks at. Shadows and rain follow it. */
export const aim = new THREE.Vector3(...HOME[1])
/** How far the camera is from that point. Sounds get quieter with it. */
export const lens = { far: 160 }
/** The first look into a room: from above over its door, or from the door with the eyes of a visitor. Target, then camera. */
function roomView(r: Room, eye: boolean, tall: number, wide: number): [number, number, number, number, number, number] {
  const [X, Z, F] = r.at ?? [r.x, r.z, r.face], sx = Math.sin(F), sz = Math.cos(F), at = (d: number): [number, number] => [X + sx * d, Z + sz * d]
  if (!eye && r.lie && r.kind !== 'mall') { // all of it in the picture, the long side across a wide screen and along a tall one, seen from the side of the door
    const [x, z, t, L, W] = r.lie, up = Math.tan(19 * Math.PI / 180), a = wide > 1 ? t + Math.PI / 2 : t, front = Math.sin(F - a - 1e-3) , turn = Math.cos(F - a) < 0 || Math.abs(Math.cos(F - a)) < .05 && front < 0 ? a + Math.PI : a, across = wide > 1 ? L : W, along = wide > 1 ? W : L, d = Math.min(165, Math.max(r.kind === 'home' ? 7 : 11, (across * 1.04 + 3) / (up * wide) + along * .45, (along * .9 + 3) / up + along * .5)); return [x, .5, z, x + Math.sin(turn) * d * .55, d * .835, z + Math.cos(turn) * d * .55]
  }
  if (r.kind === 'home') { if (eye) { const [x, z] = at(-2.5), [cx, cz] = at(-1.15); return [x, 1.52, z, cx, 1.62, cz] } const d = (r.r * 1.3 + 3.6) * tall; return [r.cx + sx * .3, .5, r.cz + sz * .3, r.cx + sx * d * .62, d * .86, r.cz + sz * d * .62] }
  if (r.kind === 'hall') { if (eye && r.eye) { const [x, z, a] = r.eye; return [x + Math.sin(a) * 1.4, 1.55, z + Math.cos(a) * 1.4, x, 1.62, z] } if (eye) { const h = r.look ?? [r.cx, r.cz], [cx, cz] = at(-1.5), L = Math.hypot(h[0] - cx, h[1] - cz) || 1; return [cx + (h[0] - cx) / L * 1.4, 1.6, cz + (h[1] - cz) / L * 1.4, cx, 1.62, cz] } const [mx, mz, mr] = r.mid ?? [r.cx, r.cz, r.r], d = (Math.min(mr, 46) * 1.25 + 5) * tall; return [mx, .5, mz, mx + sx * d * .6, d * .95, mz + sz * d * .6] }
  const [x, z] = at(eye ? -10.4 : -30), [cx, cz] = at(eye ? -9 : 16); return eye ? [x, 1.72, z, cx, 1.68, cz] : [x, 0, z, cx, 50 * Math.min(1.5, tall), cz]
}
/** The camera behind his own character: how far it is now, and when he last turned it by hand. */
const cam = { d: 3, open: 3, n: 0 }, turned_ = { at: 0 }
/** The keys of whoever plays: up from the ground, what he does, and how he looks at it. True for a key that means nothing else. */
function played(e: KeyboardEvent) {
  if (e.key === ' ') { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur?.(); if (!get().room && !aboard.on) hop(); return !aboard.on?.driven }
  if (aboard.on?.driven && e.key.toLowerCase() === 'b') { wheel.horn = performance.now(); return true }
  if (!get().self) return false; if (!e.repeat && hands.key?.(e.key)) return true; if (e.key.toLowerCase() === 'v') { if (!e.repeat) view(!foot.back); return true } const d = DEEDS.find(q => q.key === e.key); if (!d || e.repeat || aboard.on) return false; act(d.id); return true
}
/** How far a view turns for each point that a finger or the mouse goes. */
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, TURN = .0042, qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler()
const UP = new THREE.Vector3(0, 1, 0), keys = new Set<string>(), v = new THREE.Vector3(), side = new THREE.Vector3()

export function Rig() {
  const controls = useRef<any>(null), { camera, size, gl, scene, events } = useThree(), touched = useRef(false), held = useRef(false), intro = useRef(0), shift = useRef([0, 0]), wanted = useRef(0), talk = useRef(0), ride = useRef({ t0: 0, end: 0 }), shot = useRef(0), test = useRef({ at: 0, bad: 0, n: 0, cuts: 0 }), stood = useRef({ on: false, p: new THREE.Vector3(), t: new THREE.Vector3() }), swing = useRef({ at: 0, by: 0, wall: 0 }), sel = useStore(s => s.sel)
  // A small handle for tests and screenshots: town.look(camera x, y, z, target x, y, z)
  useEffect(() => { Object.assign(window, { town: { aboard, wheel, laneAt, connect, others, led, pace, foot, land, roof: roofAt, air, tube: { get plans() { return tube.plans }, news: tubeNews }, ferry: { boat: (id: string, t: number) => boatOf(get().layout!, id, t), leaves: (id: string) => leaves(get().layout!, ROUTES.find(q => q.id === id)!) }, road, rides: () => choices(get().layout!, now()), fly: flyTo, door: (x: number, z: number, eye = true, home = false) => { const r = home ? byDoor.home?.(x, z, 60) ?? null : roomNear(x, z, 60); if (r) { if (r.hall) open(r); indoors.shot = { id: r.id, eye }; set({ room: r.id, sel: null, follow: false }) } return r }, room: (id: string | null, eye = false) => { if (id) indoors.shot = { id, eye }; set({ room: id, sel: null, follow: false }) }, indoors, heard, meter, lines: () => lines, origin, world, get, set, seen, gl, scene, camera, time: (h: number) => { const l = get().layout!, m = townMinutes() % 1440; world.offset += ((h * 60 - m + 1440) % 1440) * l.minute }, look: (...n: number[]) => { touched.current = true; wanted.current = 0; set({ follow: false }); camera.position.set(n[0], n[1], n[2]); controls.current.target.set(n[3], n[4], n[5]) } } }) }, [])
  useEffect(() => {
    camera.position.set(...HOME[0]); controls.current?.target.set(...HOME[1])
    const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '')
    const down = (e: KeyboardEvent) => { if (typing() || e.ctrlKey || e.metaKey) return; if (foot.on && !get().dialog && played(e)) return; keys.add(e.key.toLowerCase()); if (/^(w|a|s|d|q|e|arrow)/.test(e.key.toLowerCase())) { touched.current = true; flight.to = null; stop(); loose(); if (!/^(q|e)$/.test(e.key) && !aboard.on) set({ follow: false }) } if (e.key === 'Escape') set(s => ({ sel: null, dialog: null, follow: false, room: s.sel || s.dialog ? s.room : null, walk: s.sel || s.dialog || s.room || s.aboard ? s.walk : false, aboard: s.sel || s.dialog ? s.aboard : null })) }
    const up = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase()), blur = () => keys.clear()
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur)
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur) }
  }, [])
  useEffect(() => { ride.current.t0 = 0; if (sel) { touched.current = true; flight.to = null; wanted.current = get().director ? 0 : small() ? 8.6 : 6.8; swing.current.at = 0 } }, [sel])
  // The controls disconnect and connect again whenever this function changes. In the middle of a drag they would then miss the release of the button and ignore the mouse from then on, so it must stay the same function for good.
  const steer = useCallback(() => { touched.current = true; flight.to = null; wanted.current = 0; stop(); loose() }, [])
  // What the controls do not do themselves: let go of somebody when the view is dragged away, and never keep a button held that was released elsewhere.
  useEffect(() => {
    const el: HTMLElement = events.connected ?? gl.domElement, down = new Map<number, { x: number; y: number; move: boolean; far?: boolean }>()
    const press = (e: PointerEvent) => { down.set(e.pointerId, { x: e.clientX, y: e.clientY, move: e.pointerType === 'touch' ? down.size === 0 : e.button === 0 && !(e.ctrlKey || e.metaKey || e.shiftKey) }); if (down.size > 1) down.forEach(p => (p.move = false)) }
    const drop = () => { const ids = [...down.keys()]; down.clear(); held.current = false; ids.forEach(pointerId => el.dispatchEvent(new PointerEvent('pointercancel', { pointerId }))) }
    const drag = (e: PointerEvent) => {
      const p = down.get(e.pointerId); if (!p) return
      if (e.pointerType === 'mouse' && !e.buttons) return drop()
      if (!p.far && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return; p.far = true
      if (aboard.on) { const m = aboard.me; turned_.at = performance.now(); if (aboard.place === 'with') aboard.place = 'look'; m.yaw += (e.clientX - p.x) * TURN; m.tilt = THREE.MathUtils.clamp(m.tilt + (e.clientY - p.y) * TURN * .8, -1, .9); if (aboard.to) { aboard.to.yaw = m.yaw; aboard.to.tilt = m.tilt } p.x = e.clientX; p.y = e.clientY; return }
      if (foot.on && down.size > 1 && foot.back && !get().room) { const [a, b] = [...down.values()], was = Math.hypot(a.x - b.x, a.y - b.y); p.x = e.clientX; p.y = e.clientY; const is = Math.hypot(a.x - b.x, a.y - b.y); if (was > 8 && is > 8) zoom(was / is); return }
      if (foot.on && !get().room) { turned_.at = performance.now(); foot.yaw += (e.clientX - p.x) * TURN; foot.tilt = THREE.MathUtils.clamp(foot.tilt + (e.clientY - p.y) * TURN * .8, -1.2, 1.2); p.x = e.clientX; p.y = e.clientY; return }
      held.current = true; if (p.move && get().follow) set({ follow: false })
    }
    const release = (e: PointerEvent) => { down.delete(e.pointerId); if (!down.size) held.current = false }
    const wheel = (e: WheelEvent) => { if (foot.on && !aboard.on && (!get().room || indoors.eye && shown.pulled)) { e.preventDefault(); e.stopImmediatePropagation(); zoom(Math.exp(Math.max(-1, Math.min(1, e.deltaY * (e.deltaMode ? .03 : .0012))))) } }; el.addEventListener('wheel', wheel, { passive: false, capture: true })
    el.addEventListener('pointerdown', press); addEventListener('pointermove', drag); addEventListener('pointerup', release); addEventListener('pointercancel', release); addEventListener('blur', drop)
    return () => { el.removeEventListener('wheel', wheel, { capture: true }); el.removeEventListener('pointerdown', press); removeEventListener('pointermove', drag); removeEventListener('pointerup', release); removeEventListener('pointercancel', release); removeEventListener('blur', drop) }
  }, [events.connected, gl]) // the same element that the controls listen to
  /** The eyes of whoever rides along: they go with the vehicle, and on foot inside it. */
  const ridden = (dt: number, T: THREE.Vector3) => {
    const R = aboard.on!, at = aboard.at!, m = aboard.me, typed = (a: string, b: string) => keys.has(a) || keys.has(b) ? 1 : 0, f = typed('w', 'arrowup') - typed('s', 'arrowdown'), l = typed('a', 'arrowleft') - typed('d', 'arrowright')
    if ((f || l) && !R.seated) { aboard.to = null; const n = 1.7 * dt / Math.hypot(f, l), s = Math.sin(m.yaw), k = Math.cos(m.yaw); [m.x, m.z] = R.step(m.x, m.z, (s * f + k * l) * n, (k * f - s * l) * n); m.high += (1.6 - m.high) * Math.min(1, dt * 4); aboard.place = 'walk' }
    if (R.driven) { // the keys and the stick are his hands and feet; the view comes round behind him by itself
      wheel.gas = THREE.MathUtils.clamp(f + foot.stick[1], -1, 1); wheel.left = THREE.MathUtils.clamp(l + foot.stick[0], -1, 1); wheel.stop = keys.has(' ') || brake.on; foot.yaw = at.turn + m.yaw
      if (aboard.to === null) { m.yaw -= Math.max(-.12, Math.min(.12, wheel.v * wheel.bend * dt * (foot.back ? .8 : 0))); if (performance.now() - turned_.at > 1400) { m.yaw *= Math.exp(-dt * 2.6); m.tilt += ((foot.back ? -.1 : R.places[0].tilt) - m.tilt) * (1 - Math.exp(-dt * 2)) } } }
    const to = aboard.to; if (to) { const k = 1 - Math.exp(-dt * 5); let d = to.yaw - m.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); m.x += (to.x - m.x) * k; m.z += (to.z - m.z) * k; m.high += (to.high - m.high) * k; m.yaw += d * k; m.tilt += (to.tilt - m.tilt) * k; if (Math.hypot(to.x - m.x, to.z - m.z) + Math.abs(d) < .01) aboard.to = null }
    const lens_ = aboard.place === 'camera' && !aboard.to ? R.lens?.(aboard.t) : null; if (lens_) { const dx = lens_.x - m.x, dz = lens_.z - m.z, k = 1 - Math.exp(-dt * 7), d = Math.atan2(dx, dz) - m.yaw; m.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * k; m.tilt += (Math.atan2(lens_.y - m.high, Math.hypot(dx, dz)) - m.tilt) * k }
    qa.setFromEuler(eu.set(at.pitch, at.turn, at.roll, 'YXZ')); camera.position.set(m.x, R.floor + m.high, m.z).applyQuaternion(qa); camera.position.x += at.x; camera.position.y += at.y; camera.position.z += at.z
    camera.quaternion.copy(qa).multiply(qb.setFromEuler(eu.set(m.tilt, m.yaw + Math.PI, 0, 'YXZ'))); camera.getWorldDirection(v); T.copy(camera.position).addScaledVector(v, 9); myself(R, at, m, f || l && !R.seated ? 1.7 : 0); aim.copy(T); if (lens_) aim.set(at.x + lens_.x, 1, at.z + lens_.z); lens.far = Math.max(9, Math.min(140, camera.position.y)); air.high = R.seat.kind === 'plane' ? Math.max(.1, camera.position.y - 4) : 0; const deep = air.high > 12 ? 6500 : 2200, close = R.seat.kind === 'plane' ? .2 : .1
    const eyes = camera as THREE.PerspectiveCamera, angle = lens_ ? THREE.MathUtils.lerp(eyes.fov, lens_.fov, 1 - Math.exp(-dt * 3)) : size.height > size.width ? 74 : 60; if (Math.abs(eyes.fov - angle) > .01 || eyes.near !== close || eyes.far !== deep) { eyes.fov = angle; eyes.near = close; eyes.far = deep; eyes.updateProjectionMatrix() }
  }
  /** Whoever plays a character of his own sees himself in the vehicle too: from behind in a train or a bus, and from outside on a scooter, in a rickshaw or a taxi. */
  const myself = (R: NonNullable<typeof aboard.on>, at: NonNullable<typeof aboard.at>, m: typeof aboard.me, speed: number) => {
    const kind = R.seat.kind, open = /^(auto|taxi|scooter|car)$/.test(kind), who = get().self; if (!foot.back || !get().walk || !who || !open && !/^(train|metro|bus|ferry)$/.test(kind) || aboard.place === 'with') return
    const sits = !!R.seated || m.high < 1.36, [x, z] = out(at, m.x, m.z); Object.assign(shown, { where: 'ride', x, z, y: at.y + R.floor + (sits ? m.high - 1.05 * who.look.height - .1 : 0), turn: m.yaw, speed, sits })
    v.set(0, 0, 1).applyQuaternion(camera.quaternion); if (open) { const far = R.driven ? kind === 'car' ? 2.6 : .9 : 0, k = foot.back + 1.9 + far; eye.set(at.x, at.y + 1.5, at.z); side.copy(eye).addScaledVector(v, k); side.y += .7 + far * .1; const d = Math.min(1, Math.max(.3, (sight(eye.x, eye.y, eye.z, side.x, side.y, side.z) - .4) / eye.distanceTo(side))); camera.position.lerpVectors(eye, side, d); camera.position.y = Math.max(camera.position.y, at.y + .4); return }
    const c = Math.cos(m.tilt), k = boxBehind([R.half[0] - .22, R.half[1] - .3], m.x, m.z, -Math.sin(m.yaw) * c, -Math.cos(m.yaw) * c, Math.min(1.9, foot.back)); camera.position.addScaledVector(v, k); camera.position.y = Math.min(camera.position.y, at.y + R.floor + 2.05)
  }
  /** The eyes of whoever walks through the city. */
  const walked = (dt: number, T: THREE.Vector3) => {
    foot.folk = seen; shown.where = 'street'; shown.pulled = false
    const typed = (a: string, b = a) => keys.has(a) || keys.has(b) ? 1 : 0, f = typed('w', 'arrowup') - typed('s', 'arrowdown') + foot.stick[1], l = typed('a') - typed('d') + foot.stick[0], turn = typed('q', 'arrowleft') - typed('e', 'arrowright'); foot.yaw += turn * dt * 1.9
    const to = f || l ? null : steps(); stride(dt, to ? to[0] : f, to ? to[1] : l, to ? to[2] : keys.has('shift') || Math.hypot(foot.stick[0], foot.stick[1]) > .95); const bob = calm ? 0 : Math.sin(foot.gone * 4.4) * .022 * Math.min(1, foot.speed / 2)
    camera.quaternion.setFromEuler(eu.set(foot.tilt, foot.yaw + Math.PI, 0, 'YXZ')); T.set(foot.x + Math.sin(foot.yaw) * 5, foot.y + 1.2, foot.z + Math.cos(foot.yaw) * 5)
    if (foot.back && get().self) { // from behind, over the right shoulder; a wall brings the camera closer, and it goes back softly
      const L = to ? to[1] : l; if (L && (to || Math.abs(f) + Math.abs(l) > .2) && !turn && performance.now() - turned_.at > 900) foot.yaw += L * dt * .75 // the view comes round by itself after whoever runs to the side
      const h = get().self!.look.height, s = Math.sin(foot.yaw), c = Math.cos(foot.yaw), side_ = size.width > size.height ? Math.min(.42, foot.back * .13) : 0; eye.set(foot.x, foot.eye - 1.62 + (foot.act?.what === 'sit' ? seat.on ? 1.2 + seat.high : .8 : 1.38) * h, foot.z); there.set(-c * side_, 0, s * side_); v.set(0, 0, 1).applyQuaternion(camera.quaternion)
      const way = (k: number, out: THREE.Vector3) => out.copy(eye).addScaledVector(there, Math.min(1, k)).addScaledVector(v, k); let open = cam.open; if (cam.n++ % 2 === 0) { open = foot.back; way(open, side); open = Math.min(open, sight(eye.x, eye.y, eye.z, side.x, side.y, side.z) - .35); for (let k = .35; k < open; k += .3) { way(k, side); if (solid(side.x, side.y, side.z)) { open = k - .25; break } } cam.open = open } // looked up in every other frame: that is enough for a walker, and half the work
      open = Math.max(.25, open); cam.d = open < cam.d ? open : cam.d + (open - cam.d) * (1 - Math.exp(-dt * 3.5)); way(cam.d, camera.position); const roof = roofed(camera.position, eye, 3); if (roof >= 0) camera.position.y = Math.min(camera.position.y, roof + PLAT + 2.9); camera.position.y = Math.max(camera.position.y, foot.y + .25, rise(camera.position.x, camera.position.z) + .3); T.set(foot.x, foot.y + 1.2, foot.z)
    } else camera.position.set(foot.x, foot.eye + bob, foot.z)
    aim.copy(T); lens.far = 9; air.high = 0
    const eyes = camera as THREE.PerspectiveCamera, angle = size.height > size.width ? 74 : 60; if (eyes.fov !== angle || eyes.near !== .1 || eyes.far !== 2200) { eyes.fov = angle; eyes.near = .1; eyes.far = 2200; eyes.updateProjectionMatrix() }
  }
  /** Keeps the chosen person in the free part of the screen, beside or above the panels, wherever a finger has left them. */
  const frame = (dt: number) => {
    const tx = (cover.right - cover.left) / 2, ty = Math.max(0, Math.min(cover.up, size.height * .62) - 64) / 2, s = shift.current, k = Math.min(1, dt * 5); s[0] += (tx - s[0]) * k; s[1] += (ty - s[1]) * k
    const cam = camera as THREE.PerspectiveCamera; if (Math.abs(s[0]) + Math.abs(s[1]) > .5) cam.setViewOffset(size.width, size.height, s[0], s[1], size.width, size.height); else if (cam.view?.enabled) cam.clearViewOffset()
  }
  useFrame(() => { if (shown.pulled) { camera.position.copy(shown.eye); shown.pulled = false } }, -2) // before the controls read where the camera is
  useFrame((_, raw) => {
    const c = controls.current; if (!c) return
    const dt = Math.min(raw, .1), T = c.target as THREE.Vector3, { sel, follow } = get() // the store itself: what the page has drawn can be a frame old
    if (get().director) touched.current = true // the opening shot is over
    if (aboard.on && aboard.at) { if (flight.to !== null || trip.on || get().director || get().room || get().replay) set({ aboard: null }); else { c.enabled = false; touched.current = true; wanted.current = 0; ridden(dt, T); frame(dt); return } }
    if (get().walk || foot.on) {
      const s = get(), busy = flight.to !== null || trip.on || s.director || s.replay || s.follow && s.sel
      if (!s.walk || busy) { foot.on = false; if (s.walk) set({ walk: false }); else { cut(); const a = foot.yaw, view = [0, 2.4, 0, -Math.sin(a) * 15, 9, -Math.cos(a) * 15]; T.set(foot.x, foot.y + 2.4, foot.z); camera.position.set(foot.x + view[3], foot.y + 9, foot.z + view[5]); Object.assign(flight, { spot: true, over: false, to: foot.x, z: foot.z, view, k: -1, best: null, late: 0 }) } }
      else {
        if (!foot.on && !s.room) { camera.getWorldDirection(v); if (land(T.x, T.z, Math.atan2(v.x, v.z), T.y > 5 ? T.y - 1 : 0)) { cut(); ready(); cam.d = foot.back; foot.tilt = foot.back ? -.17 : 0; touched.current = true; wanted.current = 0; stood.current.on = false } else if (company.going) { /* on his way, and the street is not there yet */ } else if (s.self) arrive(); else { set({ walk: false }); toast('There is no ground to stand on here. Look at a street first.') } }
        if (foot.on && aboard.out && aboard.at) { const q = aboard.at, [x, z] = [out(q, 3, 0), out(q, -3, 0)].sort((a, b) => stationFloors(...b).length - stationFloors(...a).length || Math.sign(aboard.away[0]) * (a[0] === b[0] ? 0 : 1))[0]; aboard.out = false; aboard.at = null; if (land(x, z, Math.atan2(q.x - x, q.z - z), q.y)) cut(); else { foot.on = false; set({ walk: false }) } }
        if (foot.on && !s.room) { c.enabled = false; walked(dt, T); frame(dt); return }
        if (foot.on && indoors.on !== s.room) { c.enabled = false; walked(0, T); frame(dt); return } // the door is still being opened
      }
    }
    if (!c.enabled) c.enabled = true
    if (aboard.out && aboard.at) { // off again: a little way from the track, looking after it
      const q = aboard.at; aboard.out = false; aboard.at = null; cut(); if (aboard.home && q.y > 25) return flyPlace(...aboard.home)
      const [l, f, up] = aboard.away, view = [0, 2.4, 0, 0, up, 0], [x, z] = out(q, l, f); view[3] = x - q.x; view[5] = z - q.z; T.set(q.x, q.y + 2.4, q.z); camera.position.set(x, q.y + up, z); Object.assign(flight, { spot: true, over: false, to: q.x, z: q.z, view, k: -1, best: null, late: 0 }) }
    const R = roomOf(indoors.on), shotIn = indoors.shot, wish = shotIn && roomOf(shotIn.id); if (R && !follow && flight.to !== null) set({ room: null }) // whoever flies away leaves the room
    if (shotIn && wish && (shotIn.out ? !R : R?.id === wish.id)) { indoors.shot = null; indoors.eye = !!R && shotIn.eye; stood.current.on = false; touched.current = true; flight.to = null; cut(); const p = follow && sel && !shotIn.out ? seen.get(sel) : null
      if (p) { const f = wish.face; T.set(p.x, 1.1, p.z); camera.position.set(p.x + Math.sin(f) * 5, 7.4, p.z + Math.cos(f) * 5); wanted.current = 0 }
      else if (shotIn.out) { const d = wish.doors[0], fx = d[2] - d[0], fz = d[3] - d[1], n = Math.hypot(fx, fz) || 1, home = wish.kind === 'home', k = home ? 9 : 24, view = [0, home ? 1.6 : 4, 0, fx / n * k, home ? 3.4 : 9, fz / n * k]; T.set(d[0], view[1], d[1]); camera.position.set(d[0] + view[3], view[4], d[1] + view[5]); Object.assign(flight, { spot: true, over: false, to: d[0], z: d[1], view, k: -1, best: null, late: 0 }) }
      else { const w = roomView(wish, shotIn.eye, Math.max(1, 1.35 * size.height / size.width), size.width / size.height); if (foot.on && shotIn.eye && wish.hall?.what === 'shop') { const [x, z] = sill(wish, foot.x, foot.z, .9); w[0] = x - Math.sin(wish.face) * 1.4; w[2] = z - Math.cos(wish.face) * 1.4; w[3] = x; w[5] = z } T.set(w[0], w[1], w[2]); camera.position.set(w[3], w[4], w[5]) } }
    if (foot.on && R && indoors.eye && !indoors.locked) { // out again by the way he came in
      const shop = R.hall?.what === 'shop', P = camera.position, D = shop ? [...sill(R, P.x, P.z, 0), ...sill(R, P.x, P.z, -1)] : R.doors.reduce((a, q) => Math.hypot(q[0] - P.x, q[1] - P.z) < Math.hypot(a[0] - P.x, a[1] - P.z) ? q : a, R.doors[0] ?? [1e9, 0, 1e9, 1]), n = Math.hypot(D[2] - D[0], D[3] - D[1]) || 1, ox = (D[2] - D[0]) / n, oz = (D[3] - D[1]) / n, f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) + foot.stick[1]
      camera.getWorldDirection(v); if (Math.hypot(D[0] - P.x, D[1] - P.z) < (shop ? .8 : 1.5) && (v.x * ox + v.z * oz) * f > .4) { leave(D[0] + ox * .6, D[1] + oz * .6, Math.atan2(ox, oz)); set({ room: null }) }
    }
    if (!R || follow) indoors.eye = false; const E = indoors.eye
    c.maxDistance = E ? 1.6 : R ? R.kind === 'home' ? 60 : 200 : 460; c.minDistance = R ? 1.2 : 2.2; c.maxPolarAngle = E ? 2.3 : 1.53; c.rotateSpeed = E ? -.32 : .6; c.panSpeed = E ? 4.5 : 1
    if (c.mouseButtons.LEFT !== (E ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN)) { c.mouseButtons = E ? { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN } : { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }; c.touches = E ? { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN } : { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE } } // in a room one looks around by dragging, as in a street view
    if (travel(dt, T, camera.position, cut)) { touched.current = true; wanted.current = 0; flight.to = null } else if (flight.to !== null) {
      touched.current = true; wanted.current = 0; if (flight.k < 0) {
        // To another part of the line it is too far to fly: cut to a place close by, and fly the last bit.
        const way = Math.hypot(flight.to - T.x, flight.z - T.z); if (way > 1400) { cut(); const w = flight.view, s = 260; T.set(flight.to + w[0] + s * .3, w[1], flight.z + w[2]); camera.position.set(flight.to + w[3] + s, w[4] + s * .4, flight.z + w[5] + s * .3) }
        flight.k = 0; flight.from.copy(T); flight.cam.copy(camera.position); flight.time = matchMedia('(prefers-reduced-motion: reduce)').matches ? .01 : 1.8 + Math.min(5, (way > 1400 ? 260 : way) / 190) }
      flight.k = Math.min(1, flight.k + dt / flight.time); const q = flight.k, e = q * q * q * (q * (q * 6 - 15) + 10), up = Math.sin(q * Math.PI) * Math.min(26, Math.hypot(flight.to - flight.from.x, flight.z - flight.from.z) * .1)
      const w = flight.view
      // The houses there have to stand before it is known which side is open. Then the end of the flight moves over to the best view.
      flight.late += dt; if (!flight.best && (flight.late > 6 || stands(get().layout!, flight.to + w[3], flight.z + w[5]) && stands(get().layout!, flight.to, flight.z))) flight.best = flight.over ? [...w] : flight.spot ? placeView(flight.to, flight.z, w) : clearView(flight.to, flight.z, STATION, flight.ang)
      if (flight.best) for (let i = 0; i < 6; i++) w[i] += (flight.best[i] - w[i]) * (1 - Math.exp(-dt * 2.6))
      const there = !!flight.best && Math.abs(flight.best[3] - w[3]) + Math.abs(flight.best[4] - w[4]) + Math.abs(flight.best[5] - w[5]) < .6
      T.lerpVectors(flight.from, v.set(flight.to + w[0], w[1], flight.z + w[2]), e); camera.position.lerpVectors(flight.cam, v.set(flight.to + w[3], w[4], flight.z + w[5]), e); camera.position.y += up; if (q >= 1 && there) flight.to = null
    } else if (!touched.current) {
      // The opening shot, then a slow drift along the wall.
      if (get().ready) intro.current += dt; const k = 1 - Math.pow(1 - Math.min(1, intro.current / 8), 3); T.set(...START[1] as [number, number, number]).lerp(v.set(...HOME[1]), k); camera.position.set(...START[0] as [number, number, number]).lerp(v.set(...HOME[0]), k)
      side.copy(camera.position).sub(T).applyAxisAngle(UP, Math.max(0, intro.current - 8) * .004); camera.position.copy(T).add(side)
    } else {
      const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0) + (E ? foot.stick[1] : 0), r = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) - (E ? foot.stick[0] : 0), u = (keys.has('e') ? 1 : 0) - (keys.has('q') ? 1 : 0)
      camera.getWorldDirection(v); v.y = 0; v.normalize(); side.set(-v.z, 0, v.x); const speed = (E ? foot.on && foot.back && get().self && !keys.has('shift') && Math.hypot(foot.stick[0], foot.stick[1]) < .95 ? 2.2 : 3.6 : camera.position.distanceTo(T) * .85) * dt
      if (f || r) { v.multiplyScalar(f * speed).addScaledVector(side, r * speed); T.add(v); camera.position.add(v) }
      if (u && !E) camera.position.y = THREE.MathUtils.clamp(camera.position.y + u * speed, 1, 320)
      const who = follow && sel ? seen.get(sel) : null, D = get().director
      if (!D) shot.current = 0
      else if (!D.who) { // a view over the city, turning slowly
        if (shot.current !== D.n) { shot.current = D.n; const [x, z, raw, turn] = scenes(get().layout!, D.area)[D.view], w = clearView(x, z, raw, turn); T.set(x + w[0], w[1], z + w[2]); camera.position.set(x + w[3], w[4], z + w[5]); for (let i = 0; i < 12 && roofAt(camera.position.x, camera.position.z) > camera.position.y - 2; i++) camera.position.y += 5 }
        side.copy(camera.position).sub(T).applyAxisAngle(UP, dt * (D.n % 2 ? .022 : -.022)); camera.position.copy(T).add(side)
      }
      if (who) {
        const a = world.agents.get(sel!), k = 1 - Math.exp(-dt * 4.5); const mate = a?.act.kind === 'talk' && a.act.with ? seen.get(a.act.with) : null; v.set(who.x, who.y + (a?.act.pose === 'sit' ? 1 : 1.25), who.z); if (mate) { v.x += (mate.x - who.x) / 2; v.z += (mate.z - who.z) / 2 }
        // Somebody in another part of the city: go there at once, not in a dash over all the roofs.
        if (!D && !get().replay && T.distanceTo(v) > 260) { cut(); T.copy(v); const f = (a?.act.face ?? 0) + .8; camera.position.set(v.x + Math.sin(f) * 9, v.y + 3, v.z + Math.cos(f) * 9) }
        // A replay and every shot of the Director start with a cut, not with a dash through the whole city.
        if (D ? shot.current !== D.n : get().replay && T.distanceTo(v) > 30) {
          T.copy(v); const face = a?.act.face ?? 0
          // Somebody who builds is seen over the shoulder, with the new thing in front of them. Everyone else is seen from the front.
          const builds = D ? a?.act.kind === 'build' : get().replay!.events.some(e => e.type === 'thing_added' && e.agent === sel), line = mate ? Math.atan2(mate.x - who.x, mate.z - who.z) - face : 0, far = D ? (small() ? 8.4 : mate ? 6 : 4.8 + (D.n % 3) * 1.1) : 6.4, high = D ? .7 + (D.n % 4) * .5 : 2
          if (D) { shot.current = D.n; ride.current.t0 = 0; if (mate) talk.current = a!.act.t0 }
          let best = 0
          for (const q of mate ? [line + 1.57, line - 1.57, line + 1.1, line - 1.1, line + 2, line - 2, 0] : builds ? [2.3, -2.3, 1.8, -1.8, Math.PI, .9, -.9] : [.95, -.95, 1.5, -1.5, .3, 2.2, -2.2, Math.PI]) { camera.position.set(v.x + Math.sin(face + q) * far, v.y + high, v.z + Math.cos(face + q) * far); if (!D) { if (!hidden(camera.position, T)) break; continue }
            const open = hidden(camera.position, T) ? .5 : free(T, camera.position, sel); if (open > best) { best = open; side.copy(camera.position) } if (open >= far - .2) break }
          // No side is free: come closer, in front of whatever is in the way.
          if (D) { side.sub(T); camera.position.copy(T).addScaledVector(side.normalize(), Math.max(1.9, best - .4)); const q = test.current; test.current = { at: performance.now() + 350, bad: 0, n: D.n, cuts: q.n === D.n ? q.cuts + 1 : 0 } }
        }
        // The area may still be loading at the cut, and people walk behind things. Then the Director cuts again.
        if (D && performance.now() > test.current.at) { const early = performance.now() - D.since < 1300, q = test.current, far = camera.position.distanceTo(T); q.at = performance.now() + (early ? 300 : 700); q.bad = hidden(camera.position, T) || free(T, camera.position, sel) < far - .3 || (!early && blockedSoon(a, who, T, camera.position)) ? q.bad + 1 : 0; if (q.bad > (early ? 0 : 1)) { if (q.cuts > 5) skip(); else shot.current = 0 } }
        const fast = a?.act.ride ? T.distanceTo(v) < 3 ? 1 : Math.max(k, 1 - Math.exp(-dt * 14)) : k // a train is too quick for a soft follow
        v.sub(T).multiplyScalar(fast); T.add(v); camera.position.add(v)
        // A building in the way: walk around the person to the nearest open side instead of looking through walls.
        const W = swing.current, clock = performance.now() / 1000
        // On a train: travel beside the open door, a little ahead, and look back at the face. Close to the coach: the posts and the other track are only a metre away. Afterwards, back to the usual distance.
        const r = a?.act.ride?.line ? onTrain(get().layout!, a.act, now()) : a?.act.ride?.metro ? onMetro(a.act, now()) : null, R = ride.current
        if (r) { W.by = 0; W.at = clock + .3; if (R.t0 !== a!.act.t0) { R.t0 = a!.act.t0; R.end = clock + 2.6; wanted.current = 0 } if (clock < R.end) { const n = small() ? 7.4 : 5; v.set(r.dx * n + Math.sin(r.face) * 1.9, .6, r.dz * n + Math.cos(r.face) * 1.9); side.copy(camera.position).sub(T).lerp(v, 1 - Math.exp(-dt * 3.2)); camera.position.copy(T).add(side) } }
        else if (a?.act.by === 'bus') { if (R.t0 !== a.act.t0) { R.t0 = a.act.t0; wanted.current = 15 } } // room for the whole bus
        else if (R.t0) { R.t0 = 0; wanted.current = small() ? 8.6 : 6.8 }
        if (R) { W.by = 0; W.at = clock + .3 } // in a room the walls go down instead (scene/RoomView.tsx)
        if (held.current) { W.by = 0; W.at = clock + 5 } // whoever turns the view by hand keeps it for a while
        if (clock > W.at) {
          W.at = clock + .3; W.by = 0; side.copy(camera.position).sub(T)
          // Two people talking are seen from the side, with both faces in view.
          const ask = mate && talk.current !== a!.act.t0; if (ask) { talk.current = a!.act.t0; if (small() && side.length() < 9) wanted.current = 9.6; const line = Math.atan2(mate.x - who.x, mate.z - who.z), here = Math.atan2(side.x, side.z); let best = 9; for (const s of [1, -1]) { let q = line + s * Math.PI / 2 - here; q = Math.atan2(Math.sin(q), Math.cos(q)); v.copy(side).applyAxisAngle(UP, q).add(T); if (Math.abs(q) < Math.abs(best) && !hidden(v, T)) best = q } if (best < 9) W.by = best }
          // Walls that are in no list are found on the real shapes, twice in a row, so that a post that passes by does not turn the camera.
          const wall = !D && side.length() < 14 && free(T, camera.position, sel, false) < side.length() - .4; W.wall = wall ? W.wall + 1 : 0; const shut = (p: THREE.Vector3) => hidden(p, T) || (W.wall > 1 && free(T, p, sel, false) < side.length() - .4)
          if (!W.by && shut(camera.position)) for (let i = 1; i <= 9 && !W.by; i++) for (const s of [1, -1]) { v.copy(side).applyAxisAngle(UP, s * i * .35).add(T); if (!shut(v)) { W.by = s * i * .35 + s * .15; break } }
        }
        else if (D && !r) W.by += dt * (D.n % 2 ? .03 : -.03) // a slow turn keeps the picture alive
        if (Math.abs(W.by) > .01) { const q = W.by * (1 - Math.exp(-dt * 3)); W.by -= q; side.copy(camera.position).sub(T).applyAxisAngle(UP, q); camera.position.copy(T).add(side) }
        if (wanted.current) { side.copy(camera.position).sub(T); const d = side.length(), n = THREE.MathUtils.lerp(d, wanted.current, 1 - Math.exp(-dt * 3)); side.multiplyScalar(n / d); if (side.y > n * .5 && !R) side.y = THREE.MathUtils.lerp(side.y, n * .3, dt * 2); camera.position.copy(T).add(side); if (Math.abs(d - wanted.current) < .15) wanted.current = 0 }
      }
    }
    const C = get().layout?.city, x = C ? THREE.MathUtils.clamp(T.x, C.x1 + 60, C.x0 - 60) : T.x, z = C ? THREE.MathUtils.clamp(T.z, C.z0 + 60, C.z1 - 60) : T.z; camera.position.x += x - T.x; camera.position.z += z - T.z; T.x = x; T.z = z; if (R && !(follow && sel)) { const o = R.outline, x0 = Math.min(...o.filter((_, i) => !(i % 2))), x1 = Math.max(...o.filter((_, i) => !(i % 2))), z0 = Math.min(...o.filter((_, i) => i % 2)), z1 = Math.max(...o.filter((_, i) => i % 2)), a = THREE.MathUtils.clamp(T.x, x0, x1), b = THREE.MathUtils.clamp(T.z, z0, z1); camera.position.x += a - T.x; camera.position.z += b - T.z; T.x = a; T.z = b } { const hill = rise(T.x, T.z), y = THREE.MathUtils.clamp(T.y, hill - 1, hill + 30); if (hill > 0) camera.position.y += y - T.y; T.y = y } // on a hill the view goes up and down with the ground
    // Under the roof of a platform the camera stays below it, and it never ends up inside a house.
    const P = camera.position; const roof = follow && sel && !R ? roofed(P, T, 3) : -1; if (roof >= 0) P.y += (roof + PLAT + 2.9 - P.y) * Math.min(1, dt * 5); else if (!follow && !R && !held.current) { const s = shelter(P); if (s >= 0) { const h = P.y - s - PLAT, to = h > 3 && h < 4.4 ? 3 : h >= 4.4 && h < 6.6 ? 6.6 : h; P.y += (to - h) * Math.min(1, dt * 4) } } // a free view does not stop with its nose at a roof either
    const top = !R && (!follow || !sel) && P.y < 190 ? roofAt(P.x, P.z) : 0; if (top > P.y - 1.5) P.y += (top + 2 - P.y) * Math.min(1, dt * 6); if (camera.position.y < .5) camera.position.y = .5
    c.update()
    const L = stood.current; if (!E) L.on = false; else if (!L.on) L.on = true; else { // whoever stands in a room turns on the spot, and walks through doors but not through walls
      side.copy(T).sub(L.t).add(L.p).sub(P); P.add(side); T.add(side); const x0 = L.p.x, z0 = L.p.z, dx = P.x - x0, dz = P.z - z0, far = Math.hypot(dx, dz), s = (ax: number, az: number, bx: number, bz: number, u: number, w: number) => (bx - ax) * (w - az) - (bz - az) * (u - ax)
      if (far > 1e-4) { const x = P.x + dx / far * .35, z = P.z + dz / far * .35; if (indoors.walls?.some(([px, pz, qx, qz]) => s(px, pz, qx, qz, x0, z0) * s(px, pz, qx, qz, x, z) < 0 && s(x0, z0, x, z, px, pz) * s(x0, z0, x, z, qx, qz) < 0)) { P.x -= dx; P.z -= dz; T.x -= dx; T.z -= dz } else if (foot.on && get().self) { const [a, b] = past(indoors.blocks, x0, z0, P.x, P.z); T.x += a - P.x; T.z += b - P.z; P.x = a; P.z = b } } T.y += 1.66 - P.y; P.y = 1.66
    } if (E) { L.p.copy(P); L.t.copy(T) }
    if (E && foot.on && foot.back && get().self) { // in a room he is seen from behind as well, as far as its walls allow
      const near = shown.where === 'room', dx = P.x - shown.x, dz = P.z - shown.z, way = Math.hypot(dx, dz); camera.getWorldDirection(v); const look = Math.atan2(v.x, v.z), turn = !near ? look : way > .004 ? Math.atan2(dx, dz) : shown.turn, d = Math.atan2(Math.sin(turn - shown.turn), Math.cos(turn - shown.turn))
      Object.assign(shown, { where: 'room', x: P.x, z: P.z, y: 0, turn: near ? shown.turn + d * Math.min(1, dt * 11) : turn, speed: near && way < 1 ? shown.speed + (way / Math.max(dt, .004) - shown.speed) * Math.min(1, dt * 12) : 0, pulled: true }); if (shown.speed > .3) foot.act = null; shown.eye.copy(P)
      const flat = Math.hypot(v.x, v.z) || 1, room_ = Math.max(0, wallBehind(indoors.bounds, P.x, P.z, -v.x / flat, -v.z / flat, Math.min(foot.back, 3.1) * flat + .3) - .3) / flat, to = room_ < 1.15 ? 0 : room_, k = near ? cam.d = to < cam.d ? to : cam.d + (to - cam.d) * (1 - Math.exp(-dt * 3.5)) : cam.d = to /* with a wall at his back one looks with his eyes, or there would be nothing but hair in the picture */; P.addScaledVector(v, -k); P.y = Math.min(indoors.high - .25, Math.max(.25, P.y))
    }
    aim.copy(T); lens.far = camera.position.distanceTo(T); air.high = 0
    const eyes = camera as THREE.PerspectiveCamera, close = THREE.MathUtils.clamp(lens.far * .02, R ? .12 : .3, 4), angle = E ? R!.kind === 'home' || R!.hall?.what === 'home' ? 62 : 50 : 38; if (Math.abs(eyes.fov - angle) > .05) { eyes.fov += (angle - eyes.fov) * Math.min(1, dt * 8); eyes.updateProjectionMatrix() } if (Math.abs(eyes.near - close) > .04 * close || eyes.far !== 2200) { eyes.near = close; eyes.far = 2200; eyes.updateProjectionMatrix() }
    frame(dt)
  })
  return <MapControls ref={controls} makeDefault enableDamping dampingFactor={.09} minDistance={2.2} maxDistance={460} maxPolarAngle={1.53} zoomSpeed={.9} rotateSpeed={.6} onStart={steer} />
}
