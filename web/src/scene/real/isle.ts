// The ways on Elephanta island and at Mandwa that people walk on, from OpenStreetMap, in world metres: marks2.ts builds them, scenes.ts lets visitors walk there.
import { rise } from './landmarks'
type P = readonly [number, number]
export const PIER: P[] = [[-11227, -11001], [-10759, -11048], [-10598, -10940]], STEPS: P[] = [[-10598, -10940], [-10386, -10969], [-10299, -10986], [-10256, -11062]]
const WAY = [...PIER, ...STEPS.slice(1)], S = WAY.map((_, i) => WAY.slice(1, i + 1).reduce((a, q, j) => a + Math.hypot(q[0] - WAY[j][0], q[1] - WAY[j][1]), 0))
const END = WAY[WAY.length - 1], CAVE: P = [-10236, -11080]
/** The height of the pier and of the steps, which end level with the terrace before the great cave. */
export const tread = (x: number, z: number) => { const t = Math.max(0, 1 - Math.hypot(x - END[0], z - END[1]) / 45); return Math.max(1.12, rise(x, z) + .65 + (rise(...CAVE) - .2 - rise(...END)) * t * t * (3 - 2 * t)) }
export const LONG = S[S.length - 1]
/** A point on the way from the landing stage to the caves, `side` metres to the left of the middle, and its height. */
export function visit(d: number, side: number) {
  d = Math.max(0, Math.min(LONG, d)); let i = 1; while (i < S.length - 1 && S[i] < d) i++; const a = WAY[i - 1], b = WAY[i], L = S[i] - S[i - 1], dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, x = a[0] + dx * (d - S[i - 1]), z = a[1] + dz * (d - S[i - 1])
  return { x: x + dz * side, y: tread(x, z), z: z - dx * side, turn: Math.atan2(dx, dz) }
}

/** Mandwa: from the edge of the old jetty where the boats lie, along its deck, down to the land and onto the beach: x, z and height. The jetty has the place and the shape of OpenStreetMap. */
export const QUAY: readonly (readonly [number, number, number])[] = [[6933, -5968, 1.7], [6972, -5959, 1.7], [7141, -5916, 1.7], [7156, -5912, .1], [7190, -5922, .06], [7300, -5932, .06], [7352, -5917, .06], [7388, -5930, .06]]
const Q = QUAY.map((_, i) => QUAY.slice(1, i + 1).reduce((a, q, j) => a + Math.hypot(q[0] - QUAY[j][0], q[1] - QUAY[j][1]), 0))
export const FAR = Q[Q.length - 1]
/** The same as `visit`, at Mandwa. */
export function stroll(d: number, side: number) {
  d = Math.max(0, Math.min(FAR, d)); let i = 1; while (i < Q.length - 1 && Q[i] < d) i++; const a = QUAY[i - 1], b = QUAY[i], L = Q[i] - Q[i - 1], k = (d - Q[i - 1]) / L, dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L
  return { x: a[0] + (b[0] - a[0]) * k + dz * side, y: a[2] + (b[2] - a[2]) * k, z: a[1] + (b[1] - a[1]) * k - dx * side, turn: Math.atan2(dx, dz) }
}
