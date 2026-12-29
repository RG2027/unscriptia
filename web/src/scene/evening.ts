import { VADA } from './vadadata'

// The evening of Mumbai: who is on the sand of its beaches, and who stands at a stall for vada pav. All pure, in the hours of the city's clock; it is drawn in real/evening.ts.

/** Metres in the world; +z is the sea. half: so far the crowd reaches to both sides, n: so many people when it is fullest, stalls: how many stand in the row (real/marks2.ts). */
export type Beach = { id: string; x: number; z: number; half: number; n: number; stalls: number }
export const BEACHES: Beach[] = [{ id: 'Juhu', x: -25108.3, z: 15.9, half: 84, n: 270, stalls: 14 }, { id: 'Girgaon Chowpatty', x: -9257.5, z: 1409.2, half: 74, n: 260, stalls: 12 }, { id: 'Aksa', x: -33731, z: 3232.3, half: 46, n: 80, stalls: 6 }, { id: 'Versova', x: -28871.7, z: 1414.5, half: 42, n: 70, stalls: 5 }]
const luck = (n: number) => { const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s) }
/** Somebody by number: a man, a woman or a child, the same for the same number (the colours of the clothes follow from it in vehicles.ts). */
export function who(n: number, kind: 'any' | 'man' | 'woman' | 'child' = 'any'): number {
  for (let i = 0; i < 80; i++) { const id = 300 + Math.floor(luck(n + i * 31.7) * 4800), she = id % 5 < 2, child = id * .618034 % 1 >= .93; if (kind === 'child' ? child : !child && (kind === 'any' || she === (kind === 'woman')) && id * .618034 % 1 < .88) return id } return 303
}
/** look: 0 stands or walks, 1 sits, 12 holds something in both hands. */
export type One = { x: number; z: number; turn: number; id: number; walk: number; pace: number; look: number }
export type Group = { x: number; z: number; mat: number; folk: One[] }
/** So much of the crowd has to be there before this group comes, and so it comes one after another. */
const STEP = .035
export const sizeOf = (b: Beach, i: number) => 2 + Math.floor(luck(i * 7.3 + b.n) * luck(i * 3.1 + 2) * 6)
/** Those who sit in the sand in rings: families, friends, couples. `much`: how full the beach is, 0 to 1. `more`: does it fill up now? `sea`: where the water begins at this x, seen from the row of stalls. */
export function groups(b: Beach, much: number, more: boolean, some: number, sea: (dx: number) => number): Group[] {
  const out: Group[] = [], want = b.n * .62 * some; let sum = 0; for (let i = 0; sum < want; i++) {
    const n = sizeOf(b, i), at = sum / want; sum += n; const u = (much - at) / STEP; if (u <= 0) continue
    const dx = (luck(i * 5.77 + 1) + luck(i * 2.13 + 8) - 1) * b.half, far = Math.max(14, sea(dx) - 5), dz = 9 + Math.pow(luck(i * 9.1 + 3), 1.35) * Math.min(58, far - 9), there = u >= 1, sx = Math.round((dx / 6) + (b.stalls % 2 ? 0 : .5)) * 6 - (b.stalls % 2 ? 0 : 3) + 3, k = Math.min(1, u), x = there ? dx : Math.max(-b.stalls * 3, Math.min(b.stalls * 3, sx)) * (1 - k) + dx * k, z = there ? dz : 3.4 + (dz - 3.4) * k, way = Math.atan2(dx - x, dz - z) + (more ? 0 : Math.PI), spin = luck(i * 4.4) * 6.28, r = .55 + n * .13, folk: One[] = []
    for (let q = 0; q < n; q++) { const a = spin + q / n * 6.283, child = n > 3 && q === 2, id = who(i * 17 + q * 3.3 + b.half, child ? 'child' : n === 2 ? q ? 'woman' : 'man' : 'any'); folk.push(there ? { x: b.x + x + Math.sin(a) * r, z: b.z + z + Math.cos(a) * r, turn: n === 2 ? .12 - q * .24 : a + Math.PI, id, walk: 0, pace: 0, look: 1 } : { x: b.x + x + Math.cos(way) * (q % 2 - .5) * .9 - Math.sin(way) * Math.floor(q / 2) * .9, z: b.z + z - Math.sin(way) * (q % 2 - .5) * .9 - Math.cos(way) * Math.floor(q / 2) * .9, turn: way, id, walk: 1, pace: 4.6, look: 0 }) }
    out.push({ x: b.x + x, z: b.z + z, mat: there ? n > 2 ? 1 + i % 4 : 0 : 0, folk })
  } return out
}
/** Those who walk along the water, stand at the stalls, and the children who run about. */
export function others(b: Beach, much: number, some: number, t: number, sea: (dx: number) => number): One[] {
  const out: One[] = [], n = b.n * some * much; for (let i = 0; i < n * .17; i++) { // by the water, alone or two and two
    const two = i >> 1, v = .8 + luck(two + 9) * .4, L = b.half * 1.7, w = (t * v / L + luck(two * 3.7)) % 2, u = w < 1 ? w : 2 - w, dx = (u - .5) * L, dz = Math.max(12, sea(dx) - 2.2 - luck(two) * 5) + (i % 2) * .75, e = 1.5, slope = (sea(dx + e) - sea(dx - e)) / (2 * e); out.push({ x: b.x + dx, z: b.z + dz, turn: Math.atan2(w < 1 ? 1 : -1, (w < 1 ? 1 : -1) * (Math.abs(slope) < 1 ? slope : 0)), id: who(two * 5 + i + 400), walk: 1, pace: v * 4.9, look: 0 }) }
  for (let i = 0; i < n * .15; i++) { const s = i * 5 % b.stalls, row = Math.floor(i / b.stalls); out.push({ x: b.x + (s - (b.stalls - 1) / 2) * 6 + (luck(i) - .5) * 3.4, z: b.z + 1.75 + row * .8 + luck(i + 40) * .35, turn: row % 2 ? luck(i + 3) * 6.28 : Math.PI + (luck(i + 7) - .5) * .7, id: who(i * 3 + 900), walk: 0, pace: 0, look: row % 2 || i % 3 === 0 ? 12 : 0 }) }
  for (let i = 0; i < n * .05; i++) { const g = Math.floor(i / 3), r = 2.6 + g % 3, cx = (luck(g + 70) - .5) * b.half, cz = Math.max(16, sea(cx) - 12 - luck(g + 5) * 10), a = t * 2.1 / r * (g % 2 ? 1 : -1) + i * 1.3; out.push({ x: b.x + cx + Math.sin(a) * r, z: b.z + cz + Math.cos(a) * r, turn: a + (g % 2 ? 1 : -1) * Math.PI / 2, id: who(i * 11 + 50, 'child'), walk: 1, pace: 9, look: 0 }) }
  return out
}
/** The one with the balloons, on his way up and down between the mats. */
export function balloons(b: Beach, i: number, t: number): One { const L = b.half * 1.2, w = (t * .55 / L + i * .37) % 2, u = w < 1 ? w : 2 - w; return { x: b.x + (u - .5) * L, z: b.z + 7 + i * 9 + Math.sin(u * 9 + i) * 2, turn: w < 1 ? Math.PI / 2 : -Math.PI / 2, id: who(i + 333, 'man'), walk: 1, pace: 3.2, look: 2 } }

/** The hours in which one eats vada pav: a little at breakfast, more at noon, and most on the way home. 0 to 1. */
export function hungry(h: number) { const P = [0, .1, 6.5, .1, 8.5, .45, 10.5, .25, 13, .5, 15, .35, 17, .8, 18.7, 1, 20.3, .8, 22, .35, 24, .1]; for (let i = 2; i < P.length; i += 2) if (h <= P[i]) return P[i - 1] + (P[i + 1] - P[i - 1]) * (h - P[i - 2]) / (P[i] - P[i - 2]); return .1 }
/** Is the stall with the number i open? Midnight counts as 24. */
export const open = (i: number, h: number, day: number) => { const [, , , a, b, shut] = VADA[i]; return day !== shut && h >= a && h < b }
/** The ground of the stalls near the viewer, kept free in the street (street.ts). */
export const nooks: { now: [number, number][] } = { now: [] }
export { VADA }
