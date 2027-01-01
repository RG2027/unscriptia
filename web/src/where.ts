import { get, type Agent } from './net'
import { onLine } from './scene/bloom'
import { onFerry } from './scene/ferry'
import { onTrain } from './scene/rails'
import { onMetro } from './scene/tube'

// Where people are. No three.js here: the 3D city and the flat map (light/) both read this file.
export type Spot = { x: number; z: number; face: number; walked: number; speed: number; /** Height of the bridge below a train. */ y?: number; /** How high the feet are, on the stairs or the platform of a metro, or in it. */ h?: number }
/** Who goes along with a player, and where the 3D city draws him now: behind that player (scene/Along.tsx). */
export const led = new Map<string, { x: number; z: number; turn: number; y: number; speed: number }>()
/** Where someone is right now. The server sends only the path and its start time. */
export function whereIs(a: Agent, t: number, out: Spot) {
  const act = a.act; out.h = act.up
  if (act.kind === 'along') { const q = led.get(a.id); if (q) { out.x = q.x; out.z = q.z; out.h = q.y; out.face = q.turn; out.speed = q.speed; return out } }
  if (act.ride && (act.ride.metro || act.ride.steps)) { const q = onMetro(act, t); if (q) { out.x = q.x; out.z = q.z; out.h = q.h; out.face = q.face; out.walked = q.walked; out.speed = q.speed; return out } }
  if (act.ride?.ferry) { const q = onFerry(get().layout!, act, t); out.x = q.x; out.z = q.z; out.h = q.h; out.face = q.face; out.speed = 0; return out }
  if (act.ride?.queue !== undefined) { const q = onLine(get().layout!, act.ride.queue, Math.min(t, act.until)); out.x = q.x; out.z = q.z; out.h = .06; out.face = q.face; out.walked = q.walked; out.speed = q.speed; return out }
  // In the doorway of a coach, looking out over the city.
  if (act.ride?.line) { const q = onTrain(get().layout!, act, t); if (q) { out.x = q.x; out.z = q.z; out.y = q.y; out.face = q.face; out.speed = 0; return out } }
  if (act.kind !== 'walk' || !act.path) { out.x = act.x; out.z = act.z; out.face = act.face; out.speed = 0; return out }
  const P = act.path, total = P.reduce((s, p, i) => i ? s + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0, 0), gone = Math.max(0, t - act.t0); let d = 0, left = gone
  for (const [at, wait] of act.waits ?? []) { if (left * act.speed! <= at) break; left = Math.max(at / act.speed!, left - wait) }
  const held = left < gone && (act.waits ?? []).some(w => Math.abs(w[0] - left * act.speed!) < .01); d = Math.min(total, left * act.speed!)
  const point = (dist: number) => {
    let left = Math.max(0, Math.min(total, dist))
    for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (left <= l || i === P.length - 1) { const k = l ? Math.min(1, left / l) : 0; return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k] } left -= l }
    return P[0]
  }
  const r = Math.min(.7, d, total - d), p = point(d - r), q = point(d + r), dx = q[0] - p[0], dz = q[1] - p[1], n = Math.hypot(dx, dz)
  // Round the corners, and keep to one side of the path so people pass each other.
  const side = (((a.home * 7) % 5) / 5 - .1) * (act.by ? 0 : .4) * Math.min(1, Math.min(d, total - d) / 2.2)
  out.x = (p[0] + q[0]) / 2 + (n ? -dz / n * side : 0); out.z = (p[1] + q[1]) / 2 + (n ? dx / n * side : 0); if (n > .01) out.face = Math.atan2(dx, dz)
  out.walked = d; out.speed = d < total && !held ? act.speed! : 0
  return out
}
