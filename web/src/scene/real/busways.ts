import type { Lines } from '../rails'

// The bus routes as data: which ones pass near a point, where a bus of each one is, and how often they come. No page here: the tests read this file too.
/** A piece of a route: the number of the route, metres from its start, points as steps of 25 cm from the middle of the cell, [point, width] where half the road is so many decimetres wide, and the stops in metres. */
type Piece = [route: number, s: number, points: number[], wide: number[], halts: number[]]
/** number, where it goes, minutes between two buses, first and last minute of the day. */
type Meta = [ref: string, to: string, every: number, first: number, last: number]
export type Stop = [name: string, x: number, z: number, turn: number, refs: string[]]
export type Cell = { r: Record<string, Meta>; p: Piece[]; s: Stop[] }
type Part = { s: number; end: number; x: Float32Array; z: Float32Array; at: Float32Array; half: Float32Array; halts: number[] }
export type Spot = { x: number; z: number; dx: number; dz: number; half: number }
/** Metres a second of a bus with its stops, and seconds it rests at the end of its line. */
export const PACE = 6.2, REST = 28
/** One route in one direction. */
export class Way {
  parts: Part[] = []; halts: number[] = []
  id: string; ref: string; to: string; shift: number; private first: number; private last: number
  /** Seconds between two buses. */
  every: number
  constructor(id: string, ref: string, to: string, every: number, shift: number, first = 0, last = 1439) { this.id = id; this.ref = ref; this.to = to; this.every = every; this.shift = shift; this.first = first; this.last = last }
  /** Does a bus run at this minute of the day? */
  open(minute: number) { const day = 1440; return ((minute - this.first) % day + day) % day <= ((this.last - this.first) % day + day) % day }
  add(s: number, x: number[], z: number[], half: number[], halts: number[]) {
    if (this.parts.some(q => q.s === s)) return; const at = [s]; for (let i = 1; i < x.length; i++) at.push(at[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]))
    this.parts.push({ s, end: at[at.length - 1], x: Float32Array.from(x), z: Float32Array.from(z), at: Float32Array.from(at), half: Float32Array.from(half), halts }); this.parts.sort((a, b) => a.s - b.s); this.halts = [...new Set(this.parts.flatMap(q => q.halts))].sort((a, b) => a - b)
  }
  drop(s: number) { this.parts = this.parts.filter(q => q.s !== s); this.halts = [...new Set(this.parts.flatMap(q => q.halts))].sort((a, b) => a - b) }
  /** The place s metres from the start, or false where the route is not loaded. */
  point(s: number, out: Spot) {
    for (const q of this.parts) { if (s < q.s - 1 || s > q.end + 1) continue
      const A = q.at; let lo = 0, hi = A.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (A[m] <= s) lo = m; else hi = m - 1 } const L = A[lo + 1] - A[lo] || 1, k = Math.max(0, Math.min(1, (s - A[lo]) / L)); out.dx = (q.x[lo + 1] - q.x[lo]) / L; out.dz = (q.z[lo + 1] - q.z[lo]) / L; out.x = q.x[lo] + (q.x[lo + 1] - q.x[lo]) * k; out.z = q.z[lo] + (q.z[lo + 1] - q.z[lo]) * k; out.half = q.half[lo]; return true }
    return false
  }
  /** The stretches of the route within r metres of a point. */
  near(x: number, z: number, r: number) {
    const out: [number, number][] = [], p: Spot = { x: 0, z: 0, dx: 0, dz: 0, half: 0 }
    for (const q of this.parts) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < q.x.length; i++) { a = Math.min(a, q.x[i]); b = Math.max(b, q.x[i]); c = Math.min(c, q.z[i]); d = Math.max(d, q.z[i]) } if (x < a - r || x > b + r || z < c - r || z > d + r) continue
      for (let s = q.s; ; s = Math.min(q.end, s + 25)) { this.point(s, p); if (Math.hypot(p.x - x, p.z - z) < r) { const o = out[out.length - 1]; if (o && s - o[1] < 30) o[1] = s; else out.push([s, s]) } if (s >= q.end) break } }
    return out.filter(q => q[1] - q[0] > 10)
  }
}
/** Two names of one place, as people write them on a board. */
export const plain = (n: string) => n.replace(/ Or /g, ' / ').replace(/[\s/]+$/, '')
/** All that is loaded. */
export class Ways {
  all = new Map<string, Way>(); version = 0; private cells = new Map<string, Cell>(); private size: number
  constructor(size: number) { this.size = size }
  has(key: string) { return this.cells.has(key) }
  put(key: string, c: Cell) {
    if (this.cells.has(key)) return; for (const s of c.s) s[0] = plain(s[0]); this.cells.set(key, c); this.version++; const [a, b] = key.split('_').map(Number), X = (a + .5) * this.size, Z = (b + .5) * this.size
    for (const [r, s, p, w, halts] of c.p) {
      const id = 'g' + r, m = c.r[r], x: number[] = [], z: number[] = [], half: number[] = []; let u = 0, v = 0; for (let i = 0; i < p.length; i += 2) { u += p[i]; v += p[i + 1]; x.push(X + u / 4); z.push(Z + v / 4) }
      for (let i = 0, k = 0, h = 40; i < x.length; i++) { if (w[k] === i) { h = w[k + 1]; k += 2 } half.push(h / 10) }
      let q = this.all.get(id); if (!q) this.all.set(id, q = new Way(id, m[0], plain(m[1]), Math.max(3, m[2]) * 60, r * 137.3 % (Math.max(3, m[2]) * 60), m[3], m[4])); q.add(s, x, z, half, halts)
    }
  }
  drop(key: string) { const c = this.cells.get(key); if (!c) return; this.cells.delete(key); this.version++; for (const [r, s] of c.p) { const q = this.all.get('g' + r); if (!q) continue; q.drop(s); if (!q.parts.length) this.all.delete('g' + r) } }
  keys() { return [...this.cells.keys()] }
  stops() { return [...this.cells.values()].flatMap(c => c.s) }
}
/** The older lines of our own, for places without a timetable, there and back. */
export function olden(B: Lines['buses']) {
  return B.flatMap((b, n) => [1, -1].map(way => { const w = new Way('o' + n + way, b.ref, way > 0 ? b.to : '', 170, n * 23 + (way > 0 ? 0 : 60)), P = way > 0 ? b.path : [...b.path].reverse(); let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); w.add(0, P.map(p => p[0]), P.map(p => p[1]), P.map(() => b.half), b.halts.map(h => way > 0 ? h : L - h)); return w }))
}
