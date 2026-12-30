import { onlyTaxis, type Agent } from '../net'
import { whereIs, type Spot } from '../where'

// The vehicle that somebody of the city rides in along his way. No three.js here.
const at: Spot = { x: 0, z: 0, face: 0, walked: 0, speed: 0 }
/** Metres from its start, on past both ends in a straight line. */
function along(P: number[][], d: number): [number, number] {
  let left = d; for (let i = 1; i < P.length; i++) { const [a, b] = P[i - 1], [c, e] = P[i], l = Math.hypot(c - a, e - b); if (!l) continue; if (left <= l || i === P.length - 1) return [a + (c - a) * left / l, b + (e - b) * left / l]; left -= l } return [P[0][0], P[0][1]]
}
/** Seconds that a bus stands at the stop while he gets in (server: engine.py), and how it comes there: metres before the stop. */
export const WAIT = 7
const coming = (gone: number) => gone < 4.6 ? 32 * (1 - gone / 4.6) ** 2 : 0
/** What he has hired: a rickshaw in the suburbs, a taxi in the old city and for a few in the suburbs, or the back seat of a scooter. */
export const hired = (a: Agent): 'auto' | 'taxi' | 'scooter' => a.act.by === 'bike' ? 'scooter' : a.act.by === 'car' || a.act.by === 'cab' || a.act.path && onlyTaxis(a.act.path[0][0], a.act.path[0][1]) ? 'taxi' : 'auto'
/** Where it is at a time, for a vehicle with its axles `half` metres before and behind the middle. rest: seconds until it leaves. in: he sits in it. left: seconds to the end of the ride. */
export function lift(a: Agent, t: number, half: number, stops = false) {
  const act = a.act, W = act.path; if (act.kind !== 'walk' || !act.by || !W || W.length < 2) return null; const lead = stops ? act.lead ?? [] : [], P = lead.length ? [...lead, ...W] : W, off = lead.reduce((s, p, i) => s + Math.hypot(P[i + 1][0] - p[0], P[i + 1][1] - p[1]), 0); const gone = Math.max(0, t - act.t0); whereIs(a, t, at); const d = off + at.walked - (stops ? coming(gone) : 0), p = along(P, d - half), q = along(P, d + half), m = along(P, d), turn = Math.atan2(q[0] - p[0], q[1] - p[1])
  const slow = stops && gone < 4.6 ? 64 / 4.6 * (1 - gone / 4.6) : at.speed; return { x: (p[0] + q[0] + m[0] * 2) / 4, z: (p[1] + q[1] + m[1] * 2) / 4, turn, v: slow, rest: stops ? Math.max(0, WAIT - gone) : 0, in: !stops || gone > 5.2, left: Math.max(0, act.until - t), went: at.walked }
}
