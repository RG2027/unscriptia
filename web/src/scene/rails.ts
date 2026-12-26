import type { Layout } from '../net'

// The railway: the same timetable as on the server (layout.trains), and the shape of the footbridge at every station.
export const COACHES = 5, DECK = 6.5
const ease = (k: number) => k * k * (3 - 2 * k)
export const stopX = (l: Layout, i: number) => l.areas.find(a => a.x === i * 160)?.platform.x ?? i * 160 + 20
/** A train that left station i during leg j: its middle at time t, and whether it moves. */
export function trainAt(l: Layout, i: number, j: number, dir: number, t: number) {
  const { leg, dwell } = l.trains, n = Math.max(0, Math.floor(t / leg) - j), k = ease(Math.max(0, (t / leg - j - n) * leg - dwell) / (leg - dwell)), at = i + dir * n, a = stopX(l, at)
  return { x: a + (stopX(l, at + dir) - a) * k, moving: k > 0 && k < 1 ? 1 : 0 }
}
/** Every train of one direction between two points of the coast. */
export function trainsAt(l: Layout, t: number, dir: 1 | -1, from: number, to: number) {
  const j = Math.floor(t / l.trains.leg), every = l.trains.every, out: { x: number; moving: number }[] = []
  for (let i = Math.floor(from / 160) - 2; i <= Math.ceil(to / 160) + 2; i++) if ((((i - dir * j) % every) + every) % every === 0) out.push(trainAt(l, i, j, dir, t))
  return out
}
/** Height of the station footbridge and its two stairs. x is in area coordinates. */
export function bridgeHeight(x: number, z: number) {
  if (z > -90.8 || z < -100 || x > -1.5 || x < -11.8) return 0
  if (x < -9.4) return DECK
  return Math.abs(z + 92) < 1.1 || Math.abs(z + 98.8) < 1.1 ? DECK * (-1.5 - x) / 7.9 : 0
}
/** True inside the stairs, the footbridge or a platform roof: no place to look through. x is in area coordinates. */
export function stationBlocks(x: number, y: number, z: number) {
  const up = bridgeHeight(x, z); if (up && Math.abs(y - up) < 1) return true
  if (x < -1 || x > 53) return false
  return (Math.abs(z + 98.8) < 1.9 && y > 3.2 && y < 4.2) || (y > 5 && Math.abs(Math.hypot((z + 88.4) / 4.6, (y - 5.3) / 2.45) - 1) < .16)
}
