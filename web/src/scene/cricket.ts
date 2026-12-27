import { seeded } from './luck'
/** Neighbourhood cricket. One ball every ten seconds, worked out from the clock alone, so every visitor sees the same shot. */
export const PLAYERS = 11
const BALL = 10, smooth = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }
const FIELD = [[10.6, .3], [3, 6.2], [-4, -6.4], [-9.5, 5], [9, -6.6], [-12, -3.6], [12.6, 5.4]]
type Man = { x: number; z: number; face: number; walk: number }
/** Where the ball goes this time: how far, which way, and which fielder has to fetch it. */
function shot(n: number) {
  const r = seeded(n * 31 + 7); r(); const a = r() * 5.2 - 2.6, d = 5 + r() * 7, x = 4.4 + Math.cos(a) * -d * .9, z = Math.sin(a) * Math.min(8, d), high = r() < .3 ? 5 : .5
  const who = FIELD.reduce((p, q, i) => (Math.hypot(q[0] - x, q[1] - z) < Math.hypot(FIELD[p][0] - x, FIELD[p][1] - z) ? i : p), 1); return { x, z, high, who }
}
export function ball(t: number): [number, number, number] {
  const n = Math.floor(t / BALL), u = t - n * BALL, s = shot(n)
  if (u < 1.9) { const x = -10.5 + 5.4 * smooth(.3, 1.9, u); return [x, 1.1, .5] }
  if (u < 2.6) { const k = (u - 1.9) / .7; return [-5 + 9.3 * k, k < .72 ? 1.9 * (1 - (k / .72) ** 2) + .08 : .08 + Math.sin((k - .72) / .28 * 1.9) * .6, .5 - .4 * k] }
  if (u < 4.4) { const k = 1 - (1 - (u - 2.6) / 1.8) ** 2; return [4.3 + (s.x - 4.3) * k, .5 * (1 - k) + .1 + Math.sin(k * Math.PI) * s.high, .1 + (s.z - .1) * k] }
  if (u < 5.6) return [s.x, .1 + smooth(5, 5.6, u) * 1.1, s.z]
  if (u < 6.6) { const k = u - 5.6; return [s.x + (-4.4 - s.x) * k, 1.2 + Math.sin(k * Math.PI) * 2, s.z * (1 - k)] }
  return [-4.4 - 6.1 * smooth(7, 9.6, u), 1.1, .5 * smooth(6.6, 9, u)]
}
export function player(i: number, t: number): Man {
  const n = Math.floor(t / BALL), u = t - n * BALL, s = shot(n), E = Math.PI / 2
  // 0 bowls, 1 and 2 bat and run, 3 to 9 field, 10 is the umpire.
  if (i === 0) { const back = smooth(7, 9.6, u), run = smooth(.3, 1.9, u); return { x: -10.5 + 6 * (u < 7 ? run : 1 - back), z: .5, face: u > 6.9 && u < 9.6 ? -E : E, walk: u > .3 && u < 1.9 || u > 7 && u < 9.6 ? 1 : 0 } }
  if (i < 3) { const far = i === 1 ? 1 : -1, k = smooth(2.8, 4.9, u) - smooth(5, 6.8, u), on = u > 2.8 && u < 6.8; return { x: far * (4.3 - 8.6 * k), z: i === 1 ? -.55 : -1, face: on ? (u < 4.95 ? -far : far) * E : i === 1 ? -E : E, walk: on ? 1 : 0 } }
  if (i === 10) return { x: -6.6, z: -1.6, face: E, walk: 0 }
  const f = i - 3, [x, z] = FIELD[f]; if (f !== s.who) return { x, z, face: Math.atan2(4 - x, -z), walk: 0 }
  const k = smooth(2.7, 4.7, u) - smooth(6.8, 9.4, u), on = (u > 2.7 && u < 4.7) || (u > 6.8 && u < 9.4), dir = u < 5 ? 1 : -1
  return { x: x + (s.x - x) * k, z: z + (s.z - z) * k, face: on ? Math.atan2((s.x - x) * dir, (s.z - z) * dir) : Math.atan2(-4 - s.x, -s.z), walk: on ? 1 : 0 }
}
/** What a match has brought from one ball to another: runs, wickets, balls. The far shots are worth more, and now and then somebody is out. */
export function runs(from: number, to: number): [number, number, number] {
  let total = 0, out = 0, n = 0; for (let i = Math.max(from, to - 300); i < to && out < 10; i++) { const s = shot(i), d = Math.hypot(s.x - 4.3, s.z), luck = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1; n++; if (luck < .045) out++; else total += d > 10.6 ? (s.high > 1 ? 6 : 4) : d > 8 ? 2 : d > 6.4 ? 1 : 0 } return [total, out, n]
}
