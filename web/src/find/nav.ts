import * as THREE from 'three'
import { sight } from '../scene/real/tiles'
import { get, set, toast } from '../net'
import { current, F, openPlace, put, type Leg, type Plan } from './state'
import { pointAt } from './words'

// Going along a way with the camera, quicker than in life: walking pace is for the clock in the panel, not for the viewer.
const PACE = { walk: 8, ride: 22, train: 85 }, BACK = { walk: [19, 14], ride: [36, 27], train: [92, 50] }
export const trip = { on: false, plan: null as Plan | null, leg: 0, d: 0, x: 0, y: 0, z: 0, face: 0, mode: 'walk' as Leg['mode'] }
let look = 0, tilt = 0, want = 0, tick = 0, test = 0, fresh = true, jump = false
export function go() { const p = current(); if (!p) return; Object.assign(trip, { on: true, plan: p, leg: 0, d: 0 }); fresh = true; tick = 1; set({ sel: null, follow: false }); put({ open: 'go', paused: false, step: 0 }) }
export function halt() { trip.on = false; if (F().open === 'go') put({ open: 'way' }) }
/** The hand on the view stops the journey, not the plan. */
export const loose = () => { if (trip.on && !F().paused) put({ paused: true }) }
export const resume = () => { fresh = true; put({ paused: false }) }
/** All steps of a plan in one row, with the leg they belong to. */
export const rows = (p: Plan) => p.legs.flatMap((l, leg) => l.steps.map(s => ({ ...s, leg })))
export function jumpTo(i: number) { const p = trip.plan; if (!p) return; const r = rows(p)[Math.max(0, i)]; if (!r) return; trip.leg = r.leg; trip.d = r.at; fresh = true; tick = 1; put({ paused: false }) }
/** Moves the traveller and the camera. True while it leads the camera. cut: called when the view jumps to another place. */
export function travel(dt: number, T: THREE.Vector3, cam: THREE.Vector3, cut: () => void) {
  if (!trip.on || !trip.plan) return false; const s = F(), legs = trip.plan.legs; if (s.open !== 'go') { trip.on = false; return false } if (!s.paused && (get().sel || get().director || get().replay)) { put({ paused: true }); return false } // somebody else leads the camera now
  let leg = legs[trip.leg]; const v = new THREE.Vector3()
  if (!s.paused) {
    trip.d += dt * PACE[leg.mode] * s.fast * (leg.mode === 'train' ? Math.min(1, .18 + Math.min(trip.d, leg.length - trip.d) / 500) : 1)
    if (trip.d >= leg.length) { if (trip.leg + 1 < legs.length) { trip.leg++; trip.d = 0; leg = legs[trip.leg]; if (Math.hypot(leg.pts[0] - trip.x, leg.pts[1] - trip.z) > 400) fresh = true } else { trip.on = false; const to = s.to; toast('You have arrived.'); if (to) openPlace(to); else put({ open: '' }); return false } }
  }
  const p = pointAt(leg.pts, leg.s, trip.d), ahead = pointAt(leg.pts, leg.s, Math.min(leg.length, trip.d + { walk: 12, ride: 26, train: 90 }[leg.mode])), back = trip.d + 1 >= leg.length ? pointAt(leg.pts, leg.s, trip.d - 8) : p
  if (Math.hypot(ahead[0] - back[0], ahead[1] - back[1]) > .5) trip.face = Math.atan2(ahead[0] - back[0], ahead[1] - back[1]); trip.x = p[0]; trip.z = p[1]; trip.y = p[2]; trip.mode = leg.mode
  if ((tick += dt) > .25) { tick = 0; const all = rows(trip.plan); let i = 0; all.forEach((q, k) => { if (q.leg < trip.leg || (q.leg === trip.leg && q.at <= trip.d + 1)) i = k }); const left = legs.slice(trip.leg).reduce((a, q) => a + q.length, 0) - trip.d, time = legs.slice(trip.leg + 1).reduce((a, q) => a + q.time, 0) + leg.time * (1 - trip.d / (leg.length || 1)); if (i !== s.step || Math.abs(left - s.left) > 4) put({ step: i, left, time }) }
  if (s.paused) return false
  const far = Math.hypot(p[0] - T.x, p[1] - T.z); if (fresh && far > 420) { cut(); jump = true } if (fresh) test = 0
  let q = trip.face - look; q = Math.atan2(Math.sin(q), Math.cos(q)); look += jump || (fresh && far < 1) ? q : q * (1 - Math.exp(-dt * (leg.mode === 'train' ? 1.5 : 2.2) * Math.sqrt(s.fast)))
  const [B, U] = BACK[leg.mode], k = leg.mode === 'walk' && innerWidth < 760 ? 1.25 : 1, at = (t: number) => v.set(p[0] - Math.sin(look) * B * k * (1 - .72 * t), p[2] + U * k * (1 + t * 1.1), p[1] - Math.cos(look) * B * k * (1 - .72 * t))
  // Between tall houses the camera climbs until it sees the street.
  if ((test -= dt) < 0) { test = .3; want = 1; for (const t of [0, .3, .6]) { at(t); if (sight(p[0], p[2] + 2, p[1], v.x, v.y, v.z) >= Math.hypot(v.x - p[0], v.y - p[2] - 2, v.z - p[1]) - .5) { want = t; break } } }
  tilt += (want - tilt) * (jump ? 1 : 1 - Math.exp(-dt * 1.8)); const soft = jump ? 1 : 1 - Math.exp(-dt * 4.2 * Math.sqrt(s.fast)); at(tilt); T.lerp(new THREE.Vector3(p[0], p[2] + 1.6, p[1]), soft); cam.lerp(v, soft); fresh = jump = false; return true
}
