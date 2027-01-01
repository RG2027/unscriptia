import * as THREE from 'three'
import { get, now } from '../net'
import { doorAt, halted } from './platform'
import { onRails, stationFloors, stationsNear } from './rails'
import { rise } from './real/landmarks'
import { leafMat } from './geo'
import { houseMat, landMat, pathMat, roadMat, stoneMat, waterMat } from './real/materials'
import { deckAt, housesAt, roadAt, wetAt } from './real/tiles'
import { byDoor, rooms, type Room } from './rooms'
import { stage } from './light'
import { around, floorOf, push, sort } from './solid'

// Walking through the city on one's own feet: round the houses, up the stairs and over the footbridge of a station, along its platforms, and through any door that opens. All of it happens at the viewer; the server knows nothing of it.
export const foot = {
  on: false, x: 0, /** The height of the floor. */ y: 0, z: 0, /** How high the eyes are above the ground: they follow the floor softly. */ eye: 1.62, yaw: 0, tilt: 0, /** Metres a second now, and all the metres so far. */ speed: 0, gone: 0,
  /** What the thumb says on a phone: to the left, ahead. */ stick: [0, 0], /** A door that he walks against, for whoever opens it. */ door: null as Room | null, /** The open door of a train that he walks into: the train, the coach, and on which side of it he stands. */ train: null as { id: string; coach: number; side: number } | null, /** The people of the city, where they are now. */ folk: null as Map<string, { x: number; y: number; z: number }> | null, /** What stands in his way, in words. */ why: '', whyAt: 0,
  /** In the air: how high above the floor, and how fast upwards. */ up: 0, lift: 0, /** Which way his body is turned. */ turn: 0, /** How far behind him the camera is, for whoever sees himself. 0: he looks with his own eyes. */ back: 0,
  /** What he does where he stands: until he walks on, or until `until` (performance.now). */ act: null as { what: string; until: number } | null,
  /** 1, or less for somebody who is weak: he neither runs nor jumps. */ slow: 1,
}
/** Up from the ground, once. */
export const hop = () => { if (foot.slow === 1 && !foot.up && !foot.lift && (!foot.act || foot.act.what !== 'sit')) foot.lift = LEAP; foot.act = null }
const TRACK = 'The tracks are not for walking. The footbridge of the station takes you across.'
const HIGH = 1.62, WIDE = .27, STEP = .44, DROP = 1.3, FALL = 9.8, LEAP = 3.9 /* seventy-eight centimetres high: onto a wall, over no roof */
let list: ReturnType<typeof around> = [], seenAt = { x: 1e9, z: 0, y: 0, t: 0 }, press = 0, shut: string | null = null, doorSeen = 0
const FLAT = new Set<THREE.Material>([houseMat, roadMat, pathMat, landMat, waterMat, leafMat]), at: [number, number] = [0, 0]
const thin = (o: THREE.Mesh) => { const m = o.material as THREE.Material; return Array.isArray(m) || FLAT.has(m) || !m.depthWrite || !m.colorWrite || o.renderOrder < 0 || o.name === 'soft' }
const still = () => (stage.city?.children ?? []).filter(o => !MOVES.test(o.name) && (o.type === 'Group' || (o as THREE.Mesh).isMesh)), MOVES = /^(traffic|crowd|trains|metro|boards|moving|above|fronts)$/
function look(x: number, y: number, z: number, now = false, r = 3) { const t = performance.now(); if (!now && Math.hypot(x - seenAt.x, z - seenAt.z) < (r > 3 ? 2 : .8) && Math.abs(y - seenAt.y) < 1 && t - seenAt.t < 700) return; seenAt = { x, y, z, t }; const high = y > 1.1 && lifted(x, z, y); list = stage.city ? around(stage.city, still(), x, y, z, high ? o => thin(o) || o.material === stoneMat && o.parent?.parent?.name === 'tiles' /* a footbridge of the map that crosses the one of the station is no wall across it */ : thin, r) : [] }
/** Is there something solid at this point of the air? Only near him. */
export const solid = (x: number, y: number, z: number) => push(list, [x, z], .16, y - .12, y + .12)
/** Puts somebody who stands beside him out of a wall or a stall. */
export const aside = (p: [number, number], y: number) => push(list, p, .24, y + .35, y + 1.5)
/** The top of whatever stands at a point, below `top`: a bench, a wall. */
export const floorHere = (x: number, z: number, top: number) => floorOf(list, x, z, top)
/** The floor under a point for somebody who stood at height `was`, or null where there is none for him. */
function floor(x: number, z: number, was: number): number | null {
  const top = was + STEP; let best = Math.max(rise(x, z), deckAt(x, z, was)); if (best > top) best = -1; for (const h of stationFloors(x, z)) if ((h <= top || was < .1 && h < 1) && h > best) best = h // from the street one climbs onto a platform
  best = Math.max(best, floorOf(list, x, z, top)); return best < was - DROP ? null : Math.max(0, best)
}
const inRing = (r: ArrayLike<number>, x: number, z: number) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on }
/** Is he on a floor of a station? Then the houses that the map draws over it are not in the way. */
const lifted = (x: number, z: number, y: number) => stationFloors(x, z).some(h => h > .3 && Math.abs(h - y) < .3)
/** May somebody stand here? The words say why not. */
function closed(x: number, z: number, y: number): string {
  if (!lifted(x, z, y)) { let house = false; housesAt(x, z, .1, (h, tx, tz) => { if (h.h > y + .5 && inRing(h.r, x - tx, z - tz)) house = true }); if (house) return 'house'; const t = onRails(x, z); if (t >= 0 && Math.abs(t - y) < 1.2 && !roadAt(x, z)) return TRACK }
  if (y < .5 && deckAt(x, z, y) < .3 && wetAt(x, z)) return 'Here the water begins.'; return ''
}
/** May something stand here, on the ground of the street, half as wide as `w` and half as deep as `d` metres, with its front to `face`? The words say why not. own: what stands in the middle now is his. */
export function space(x: number, z: number, face: number, w: number, d: number, own = false): string {
  if (foot.y > .6) return 'Not up here. It has to stand in the street.'; const s = Math.sin(face), c = Math.cos(face)
  for (const i of [-1, -.5, 0, .5, 1]) for (const j of [-1, 0, 1]) { if (own && Math.abs(i) < 1 && !j) continue; const X = x + c * i * w + s * j * d, Z = z - s * i * w + c * j * d; if (roadAt(X, Z)) return 'Not on the road. Turn round, or go where there is more room.'; if (closed(X, Z, 0) || onRails(X, Z, 2) >= 0 || solid(X, .9, Z)) return 'There is not enough room here.' } return ''
}
/** Puts him on the free ground nearest to a point. False where there is none within 60 metres. */
export function land(x: number, z: number, yaw: number, y = 0) {
  look(x, y, z, true); for (let k = 0; k < 940; k++) {
    const r = .5 * k ** .7, a = k * 2.39996, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r, h = floor(X, Z, Math.max(y, ...stationFloors(X, Z).filter(q => q < 1.2)) + .02); if (h === null || closed(X, Z, h)) continue
    let free = true; housesAt(X, Z, .7, (q, tx, tz) => { if (q.h > h + .5 && !lifted(X, Z, h)) for (let i = 0, j = q.r.length - 2; i < q.r.length; j = i, i += 2) { const bx = q.r[i] - q.r[j], bz = q.r[i + 1] - q.r[j + 1], t = Math.max(0, Math.min(1, ((X - tx - q.r[j]) * bx + (Z - tz - q.r[j + 1]) * bz) / (bx * bx + bz * bz || 1))); if (Math.hypot(X - tx - q.r[j] - bx * t, Z - tz - q.r[j + 1] - bz * t) < .6) free = false } }); if (!free) continue
    Object.assign(foot, { x: X, z: Z, y: h, eye: h + HIGH, yaw, tilt: 0, speed: 0, on: true, door: null, why: '', stick: [0, 0], up: 0, lift: 0, turn: yaw, act: null }); press = 0; shut = null; return true
  } return false
}
/** Where he stands on the line of a front, and where that lies on the map: a shop is entered and left wherever he walks through. */
export function sill(r: Room, x: number, z: number, deep: number): [number, number] { const o = r.outline, dx = o[2] - o[0], dz = o[3] - o[1], L = Math.hypot(dx, dz) || 1, t = L < 1.6 ? .5 : Math.max(.8 / L, Math.min(1 - .8 / L, ((x - o[0]) * dx + (z - o[1]) * dz) / L / L)); return [o[0] + dx * t - Math.sin(r.face) * deep, o[1] + dz * t - Math.cos(r.face) * deep] }
/** Out of a door, with the street before him. */
export function leave(x: number, z: number, yaw: number) { if (!land(x, z, yaw)) foot.on = false }
/** One small step. True if it went anywhere. */
function pace(dx: number, dz: number) {
  const y = foot.y + foot.up; at[0] = foot.x + dx; at[1] = foot.z + dz; const up = lifted(foot.x, foot.z, foot.y)
  for (let n = 0; n < 3; n++) {
    if (!up) housesAt(at[0], at[1], WIDE, (h, tx, tz) => { if (h.h < y + .5) return; const r = h.r; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const bx = r[i] - r[j], bz = r[i + 1] - r[j + 1], X = at[0] - tx, Z = at[1] - tz, t = Math.max(0, Math.min(1, ((X - r[j]) * bx + (Z - r[j + 1]) * bz) / (bx * bx + bz * bz || 1))), ex = X - r[j] - bx * t, ez = Z - r[j + 1] - bz * t, d = Math.hypot(ex, ez); if (d < WIDE && d > 1e-4) { at[0] += ex / d * (WIDE - d); at[1] += ez / d * (WIDE - d) } } })
    if (!push(list, at, WIDE, y + STEP + .02, y + 1.72)) break
  }
  for (const p of foot.folk?.values() ?? []) { const ex = at[0] - p.x, ez = at[1] - p.z, d = Math.hypot(ex, ez); if (d < .48 && d > 1e-3 && Math.abs(p.y - y) < 1.3 && d < Math.hypot(foot.x - p.x, foot.z - p.z)) { const w = Math.hypot(dx, dz), s = ex * dz - ez * dx < 0 ? -1 : 1, k = Math.min(w * 1.5, .48 - d); at[0] += ex / d * k - ez / d * s * w * .7; at[1] += ez / d * k + ex / d * s * w * .7 } } // round the people of the city, on the side where he passes already
  const go = (x: number, z: number) => { const h = floor(x, z, y); if (h === null) return 'edge'; const no = h < foot.y - .5 && onRails(x, z, 3.4) >= 0 ? TRACK : closed(x, z, h); if (no) return no; foot.gone += Math.hypot(x - foot.x, z - foot.z); foot.x = x; foot.z = z; foot.up = foot.up || y - h > .3 ? Math.max(0, y - h) : 0; foot.y = h; return '' }
  const no = go(at[0], at[1]); if (!no) return true; if (no.length > 9) { foot.why = no; foot.whyAt = performance.now() } if (no !== 'edge' && closed(foot.x, foot.z, y)) { foot.x = at[0]; foot.z = at[1]; return true } // whoever is caught in something gets out of it
  return Math.abs(dx) > Math.abs(dz) ? !go(at[0], foot.z) || !go(foot.x, at[1]) : !go(foot.x, at[1]) || !go(at[0], foot.z)
}
/** A vehicle that he drives stands at x, z now and was at x0, z0 before: pushes it out of walls, stalls and poles, as round bodies along its length. Returns where it can be, how high the ground is there, and how far it was pushed; or the words for what stops it. */
export function wheels(x0: number, z0: number, y: number, x: number, z: number, turn: number, [w, long]: [number, number]): { x: number; z: number; y: number; push: number } | string {
  sort(2); look(x, y, z, false, 3.5 + long); const s = Math.sin(turn), c = Math.cos(turn), n = Math.max(2, Math.ceil(long / w)), up = lifted(x0, z0, y); let px = 0, pz = 0
  for (let k = 0; k < n; k++) for (let i = 0; i < 2; i++) {
    const d = -(long - w) + (long - w) * 2 * k / (n - 1), X = x + px + s * d, Z = z + pz + c * d; at[0] = X; at[1] = Z
    if (!up) housesAt(X, Z, w, (h, tx, tz) => { if (h.h < y + .5) return; const r = h.r; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const bx = r[i] - r[j], bz = r[i + 1] - r[j + 1], a = at[0] - tx, b = at[1] - tz, t = Math.max(0, Math.min(1, ((a - r[j]) * bx + (b - r[j + 1]) * bz) / (bx * bx + bz * bz || 1))), ex = a - r[j] - bx * t, ez = b - r[j + 1] - bz * t, e = Math.hypot(ex, ez); if (e < w && e > 1e-4) { at[0] += ex / e * (w - e); at[1] += ez / e * (w - e) } } })
    push(list, at, w, y + STEP + .02, y + 1.5); px += at[0] - X; pz += at[1] - Z; if (at[0] === X && at[1] === Z) break
  }
  const X = x + px, Z = z + pz, h = floor(X, Z, y); if (h === null) return 'edge'; const no = closed(X, Z, h) || h < y - .5 && onRails(X, Z, 3.4) >= 0 && !roadAt(X, Z) && TRACK; if (no && !closed(x0, z0, y)) return no; return { x: X, z: Z, y: h, push: Math.hypot(px, pz) }
}
/** Goes on for one frame. f, l: ahead and to the left, -1 to 1. */
export function stride(dt: number, f: number, l: number, fast: boolean) {
  sort(2); look(foot.x, foot.y, foot.z); const n = Math.min(1, Math.hypot(f, l)), want = n * (fast && foot.slow === 1 ? 5.4 : 2.1 * foot.slow); foot.speed += (want - foot.speed) * Math.min(1, dt * 9); const x0 = foot.x, z0 = foot.z
  if (n > .05) {
    const s = Math.sin(foot.yaw), c = Math.cos(foot.yaw), k = Math.hypot(f, l), dx = (s * f + c * l) / k, dz = (c * f - s * l) / k, way = foot.speed * dt, m = Math.max(1, Math.ceil(way / .1)); for (let i = 0; i < m; i++) if (!pace(dx * way / m, dz * way / m)) break
    if (foot.y > .6 && !foot.train) foot.train = gap(dt, dx, dz); door(dt, dx, dz)
  } else press = lean = 0
  if (foot.up || foot.lift) { foot.lift -= FALL * dt; foot.up += foot.lift * dt; if (foot.up <= 0) foot.up = foot.lift = 0 }
  if (Math.hypot(foot.x - x0, foot.z - z0) < .2 * dt) foot.speed *= .8; foot.eye += (foot.y + foot.up + HIGH - foot.eye) * (1 - Math.exp(-dt * 11))
  if (n > .05) foot.act = null; else if (foot.act && performance.now() > foot.act.until) foot.act = null
  const way = foot.back && n > .05 ? foot.yaw + Math.atan2(l, f) : foot.back ? foot.turn : foot.yaw, d = Math.atan2(Math.sin(way - foot.turn), Math.cos(way - foot.turn)); foot.turn += d * (foot.back ? 1 - Math.exp(-dt * 11) : 1)
}
/** Whoever walks against a door for a moment goes in. */
function door(dt: number, dx: number, dz: number) {
  const t = performance.now(); if (t - doorSeen > 140) { doorSeen = t; let best: Room | null = null, d = 1.25; const see = (r: Room, x: number, z: number, ix: number, iz: number) => { const e = Math.hypot(x - foot.x, z - foot.z); if (e < d && dx * ix + dz * iz > .55) { d = e; best = r } }
    if (foot.y < 1.4 && !foot.up) { const r = byDoor.front?.(foot.x, foot.z, d); if (r && dx * -Math.sin(r.face) + dz * -Math.cos(r.face) > .55) best = r; for (const q of rooms(get().layout)) if (!q.floor && Math.abs(q.cx - foot.x) < q.r + 6 && Math.abs(q.cz - foot.z) < q.r + 6) for (const [x, z, ox, oz] of q.doors) { const n = Math.hypot(ox - x, oz - z) || 1; see(q, x, z, (x - ox) / n, (z - oz) / n) } }
    near = best }
  if (!near) { press = 0; shut = null; return } if (near.id === shut) return; press += dt; if (press > .3) { press = 0; shut = near.id; foot.door = near }
}
let near: Room | null = null, lean = 0
/** Whoever walks on at the edge of a platform where a train stands with its door before him steps in. */
function gap(dt: number, dx: number, dz: number) { const l = get().layout, t = now(); for (const f of l ? stationsNear(foot.x, foot.z, 3) : []) { const q = doorAt(halted(l!, f, t), t, foot.x, foot.z, dx, dz); if (q) { lean += dt; if (lean < .25) return null; lean = 0; return q } } lean = 0; return null }
