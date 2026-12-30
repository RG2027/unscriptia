// Two mornings of Mumbai: the flower market under the flyover at Dadar, and the line before Siddhivinayak, which is longest on Tuesdays. All pure, in the hours of the city's clock; it is drawn in real/bloom.ts.
import type { Layout } from '../net'
import { weekday } from './real/busy'

/** a: metres along the road, to the south; b: metres away from it, towards the houses in the west. The middle of the near carriageway is b = 0. */
export const MARKET = { id: 'Dadar flower market', x: -16268, z: -1611.2, turn: -.7534, from: -58, to: 46 }
/** a: metres along the front of the temple; b: metres out from it. */
export const TEMPLE = { id: 'Siddhivinayak', x: -16151.25, z: -434.9, turn: .607 }
const luck = (n: number) => { const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s) }, near = (v: number) => Math.max(0, Math.min(1, v)), soft = (v: number) => { v = near(v); return v * v * (3 - 2 * v) }
/** A value between the hours that are given, in a straight line. */
const line = (h: number, p: [number, number][]) => { for (let i = 1; i < p.length; i++) if (h < p[i][0]) { const [a, u] = p[i - 1], [b, v] = p[i]; return h <= a ? u : u + (v - u) * (h - a) / (b - a) } return p[p.length - 1][1] }

// --- the flowers ---
/** How many sit there and sell, 0 to 1: from four, all of them from five to nine, and a few until the evening. */
export const sells = (h: number) => line(h, [[0, 0], [3.5, 0], [4.2, .7], [5, 1], [9, 1], [11, .4], [12, .26], [19.5, .22], [21, 0], [24, 0]])
/** How many buy: most from five to eight, calm after ten. */
export const buys = (h: number) => line(h, [[0, 0], [3.7, 0], [4.4, .5], [5.3, 1], [8, 1], [10, .35], [12, .14], [16.5, .16], [18.5, .24], [20.6, 0], [24, 0]])
/** What is left of the heaps: full until seven, low at noon. */
export const heaps = (h: number) => line(h, [[0, 0], [3.7, .4], [4.8, 1], [7, 1], [10.5, .5], [13, .3], [21, .12], [24, 0]])
/** The lorries from the fields, and those who carry the bundles from them. */
export const loads = (h: number) => near(Math.min((h - 3.3) / .3, (7.4 - h) / .7))
/** Bulbs burn over the heaps until the sun is up, and again in the evening. */
export const bulbs = (h: number) => h > 3.4 && h < 6.6 || h > 18.2 && h < 20.8
/** The seller's place: where he sits, the way he looks, what he sells. Two rows back to back under the flyover, one to each road; the pillars stand between them. */
export type Seller = { a: number; b: number; turn: number; sort: number; id: number; early: number }
export const SORTS = ['marigolds', 'yellow marigolds', 'roses', 'white chrysanthemums', 'garlands', 'tuberoses', 'lotus and leaves'] as const
export const SELLERS: Seller[] = Array.from({ length: 2 }, (_, row) => { const out: Seller[] = []; for (let i = 0; i < 40; i++) { const a = MARKET.from + 2 + i * 2.55 + luck(i + row * 50) * .3; if (a > MARKET.to - 1) break; const u = luck(i * 3 + row * 71 + 5); out.push({ a, b: row ? -12.6 : -7.9, turn: row ? Math.PI : 0, sort: u < .24 ? 0 : u < .4 ? 1 : u < .55 ? 2 : u < .68 ? 3 : u < .82 ? 4 : u < .92 ? 5 : 6, id: i + row * 60, early: luck(i * 7 + row * 13) }) } return out }).flat()
/** In front of whoever sells there are his flowers, and before them those who buy. */
export const WARE = 1.15, BUYER = 2.3
/** Is this one there now? */
export const there = (s: Seller, h: number) => s.early < sells(h)
/** Somebody who goes from heap to heap: he looks for a while, then walks on. One round goes along the whole row and back. */
export function stroller(i: number, t: number): { a: number; b: number; turn: number; walks: boolean } {
  const row = i % 2, L = MARKET.to - MARKET.from - 6, stop = 7 + luck(i) * 6, step = 5.1 + luck(i + 9) * 5, v = .85 + luck(i + 3) * .35, way = step / v, beat = stop + way, N = Math.floor(L / step), s = t / beat + luck(i + 21) * 2 * N, n = Math.floor(s), f = (s - n) * beat, at = (k: number) => { k = ((k % (2 * N)) + 2 * N) % (2 * N); return k <= N ? k : 2 * N - k }, a0 = at(n), a1 = at(n + 1), walks = f > stop, k = walks ? (f - stop) / way : 0
  const lane = BUYER + (luck(i + 33) - .5) * .5, out = walks ? Math.sin(k * Math.PI) * .55 : 0, side = row ? -1 : 1; return { a: MARKET.from + 3 + (a0 + (a1 - a0) * k) * step, b: (row ? -12.6 : -7.9) + side * (lane + out), turn: walks ? (a1 > a0 ? Math.PI / 2 : -Math.PI / 2) : row ? 0 : Math.PI, walks }
}
/** Back and forth with a bundle on the head, from the lorry to the heaps. u: 0 at the lorry, 1 at the seller. */
export function carrier(t: number, far: number, v: number, off: number, rest = 4): { u: number; back: boolean; walks: boolean } { const way = far / v, all = 2 * (way + rest), s = (((t + off * all) % all) + all) % all; return s < rest ? { u: 0, back: false, walks: false } : s < rest + way ? { u: (s - rest) / way, back: false, walks: true } : s < 2 * rest + way ? { u: 1, back: true, walks: false } : { u: 1 - (s - 2 * rest - way) / way, back: true, walks: true } }

// --- the line ---
/** The hours of the temple. Tuesdays it opens at a quarter past three at night and closes half past twelve; the first half hour of Wednesday still belongs to it. Between these times the door is shut for a prayer. */
export const TUESDAY: [number, number][] = [[3.25, 4.75], [5.5, 12.25], [12.5, 20.75], [22, 24.5]]
export const OTHER: [number, number][] = [[5.5, 12.25], [12.5, 19.3], [20, 21.85]]
/** day: 0 is Sunday, from midnight on (see `temple`). */
export const lets = (day: number, h: number) => (day === 2 ? TUESDAY : OTHER).some(([a, b]) => h >= a && h < b)
/** How many stand in the line, 0 to 1. On Tuesdays it is there before the door opens, longest from seven to eleven and again in the evening; on other days it is short, and Saturdays and Sundays a little longer. */
export function queue(day: number, h: number): number {
  if (day === 2) return line(h, [[0, 0], [1.6, 0], [3.2, .5], [4.7, .62], [7, .95], [9, 1], [11, .92], [14, .62], [16, .66], [18.5, 1], [20.5, .85], [22, .6], [23.6, .3], [24, .22], [24.5, 0]])
  return (day === 0 || day === 6 ? 1.35 : 1) * line(h, [[0, 0], [4.9, 0], [5.5, .13], [8, .2], [10.5, .19], [13.5, .1], [16.5, .12], [19, .22], [21, .12], [21.8, 0], [24, 0]])
}
/** The way of the line, from the door outwards: to and fro between the rails, and on Tuesdays its end lies out towards the road. */
const ROWS = 9, LONG = 27, A0 = 1.5, B0 = 18.4, GAP = 1.5
export const RAILS = { rows: ROWS, long: LONG, a: A0, b: B0, gap: GAP }
export const WAY: readonly (readonly [number, number])[] = [[1.5, 17.2], ...Array.from({ length: ROWS }, (_, i) => [[A0 + (i % 2 ? LONG : 0), B0 + i * GAP], [A0 + (i % 2 ? 0 : LONG), B0 + i * GAP]] as [number, number][]).flat(), [36, B0 + ROWS * GAP - GAP], [45, 18.5], [50, 6]]
const Q = WAY.map((_, i) => WAY.slice(1, i + 1).reduce((s, p, j) => s + Math.hypot(p[0] - WAY[j][0], p[1] - WAY[j][1]), 0))
export const FAR = Q[Q.length - 1], SPACE = .78, MOST = Math.floor(FAR / SPACE) - 2
/** d metres from the door along the line. turn: the way one looks, towards the door. */
export function spot(d: number): { a: number; b: number; turn: number } { d = Math.max(0, Math.min(FAR, d)); let i = 1; while (i < Q.length - 1 && Q[i] < d) i++; const p = WAY[i - 1], q = WAY[i], k = (d - Q[i - 1]) / (Q[i] - Q[i - 1] || 1); return { a: p[0] + (q[0] - p[0]) * k, b: p[1] + (q[1] - p[1]) * k, turn: Math.atan2(p[0] - q[0], p[1] - q[1]) } }
/** So many the door lets in each hour of the city, one after the other: with every one of them the whole line takes a step, from the front to the back. */
export const RATE = 240
/** From midnight on, by the calendar: the day of the city itself ends at four in the morning. The night after a Tuesday still counts as Tuesday, with hours past 24. */
export function temple(l: Pick<Layout, 'startHour' | 'minute'>, t: number): { day: number; h: number } { const h = (((l.startHour + t / l.minute / 60) % 24) + 24) % 24, w = weekday(l, t), day = h < 4 ? (w + 1) % 7 : w; return day === 3 && h < .5 ? { day: 2, h: h + 24 } : { day, h } }
/** How many have gone in since the temple opened that day. */
export const served = (day: number, h: number) => (day === 2 ? TUESDAY : OTHER).reduce((n, [a, b]) => n + Math.max(0, Math.min(h, b) - a) * RATE, 0)
/** Number i of the line, counted from the door, after `gone` have gone in. who: the ticket, which stays the same while he moves up. */
export function waits(i: number, gone: number, beat = 2.5): { a: number; b: number; turn: number; who: number; walks: boolean } {
  const n = Math.floor(gone + 1e-6), f = Math.max(0, Math.min(1, ((gone - n) * beat - i / MOST * (beat - .8)) / .75)), p = spot((i + 1 - soft(f)) * SPACE + .3); return { ...p, who: i + n, walks: f > 0 && f < 1 }
}
/** Somebody of the city who stands in the line with this ticket. */
export function onLine(l: Layout, ticket: number, t: number): { x: number; z: number; face: number; walked: number; speed: number } { const { day, h } = temple(l, t), gone = Math.min(served(day, h), ticket + .999), i = Math.max(0, ticket - Math.floor(gone + 1e-6)), p = waits(i, gone, l.minute * 60 / RATE), [x, z] = place(TEMPLE, p.a, p.b); return { x, z, face: p.turn + TEMPLE.turn, walked: gone * SPACE, speed: p.walks ? 1 : 0 } }
/** From metres along and away to a point of the world. */
export const place = (s: { x: number; z: number; turn: number }, a: number, b: number): [number, number] => { const S = Math.sin(s.turn), C = Math.cos(s.turn); return [s.x + b * S + a * C, s.z + b * C - a * S] }
/** Those who come out again with the sweet of the temple, past the flower stalls to the road. */
export const OUT: readonly (readonly [number, number])[] = [[-6.5, 17.2], [-9.4, 19], [-10, 25], [-17, 30.5], [-20, 41]]
const O = OUT.map((_, i) => OUT.slice(1, i + 1).reduce((s, p, j) => s + Math.hypot(p[0] - OUT[j][0], p[1] - OUT[j][1]), 0))
export function leaves(i: number, n: number, t: number): { a: number; b: number; turn: number; id: number } { const L = O[O.length - 1], v = 1.05, s = t * v / L + i / n + luck(i) * .3 / n, r = Math.floor(s), d = (s - r) * L; let j = 1; while (j < O.length - 1 && O[j] < d) j++; const p = OUT[j - 1], q = OUT[j], k = (d - O[j - 1]) / (O[j] - O[j - 1]), w = (luck(i + 7) - .5) * 1.2; const T = Math.atan2(q[0] - p[0], q[1] - p[1]); return { a: p[0] + (q[0] - p[0]) * k + Math.cos(T) * w, b: p[1] + (q[1] - p[1]) * k - Math.sin(T) * w, turn: T, id: i + r * 31 } }
/** Stalls with flowers, coconuts and sweets for the offering, beside the line. */
export const STALLS = [0, 1, 2, 3].map(i => ({ a: -4.6, b: 19.2 + i * 2.7 }))
/** They sell while the line stands. */
export const stalls = (day: number, h: number) => queue(day, h) > .04
export { luck }
