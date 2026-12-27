import { clean, dice, type Hall } from './hall'
import type { Plan } from './shell'

// Rooms along a corridor and rooms of a flat: everything here lies along two directions, u to the right and v away from the viewer, turned as the building is turned. Whoever makes a plan with it says what goes against which wall; this file keeps things apart, off the doors and inside the outline.
export type Box = [number, number, number, number]
export type Tint = { wall: string; dado: string; floor: string; floorF: number }
/** Which wall a thing leans on: 0 the one at v0, 1 at u1, 2 at v1, 3 at u0. */
export type Edge = 0 | 1 | 2 | 3
export const FREE: Edge[] = [0, 1, 2, 3], hit = (a: Box, b: Box, m = 0) => a[0] < b[2] - m && a[2] > b[0] + m && a[1] < b[3] - m && a[3] > b[1] + m
const round = (v: number, k = 1000) => Math.round(v * k) / k
/** How the longest side of an outline is turned. */
export function along(r: number[]) { let best = 0, t = 0; for (let i = 0; i < r.length; i += 2) { const dx = r[(i + 2) % r.length] - r[i], dz = r[(i + 3) % r.length] - r[i + 1], L = Math.hypot(dx, dz); if (L > best) { best = L; t = Math.atan2(-dz, dx) } } return t }
export type Lean = { on?: Edge[]; /** Near this point; without it from the corners. */ near?: [number, number]; /** Room that stays free before it. */ before?: number; /** For what hangs or is taller than deep: the second number that the drawing gets. */ h?: number; /** In the middle of the wall. */ mid?: boolean; /** It may stand before a window. */ low?: boolean }
export class Site {
  items: Plan['items'] = []; walls: number[][] = []; signs: Hall['signs'] = []; seats: Hall['seats'] = []; ways: number[][] = []; tints: Tint[] = []; floors: [number, ...number[]][] = []; solid: Box[] = []; /** Of homes: beds (u, v, turn, width, home), sofas and desks (u, v, turn, home), tables. */ beds: number[][] = []; sofas: number[][] = []; desks: number[][] = []; tables: number[][] = []; keep: Box[] = []; panes: Box[] = []; /** What has been put down, without the room that is kept for people. */ things: Box[] = []; rnd: () => number
  private c: number; private s: number; private cell: number; private u0: number; private v0: number; private w: number; private d: number; private a: Uint8Array
  constructor(public ring: number[], public t: number, public H: number, seed: number) {
    this.rnd = dice(seed); this.c = Math.cos(t); this.s = Math.sin(t); const us: number[] = [], vs: number[] = []; for (let i = 0; i < ring.length; i += 2) { const [u, v] = this.from(ring[i], ring[i + 1]); us.push(u); vs.push(v) }
    this.u0 = Math.min(...us); this.v0 = Math.min(...vs); const L = Math.max(...us) - this.u0, W = Math.max(...vs) - this.v0; this.cell = L * W > 1200 ? .5 : L * W > 160 ? .25 : .125; this.w = Math.ceil(L / this.cell); this.d = Math.ceil(W / this.cell); this.a = new Uint8Array(this.w * this.d)
    for (let j = 0; j < this.d; j++) { const cut = (v: number) => { const o: number[] = []; for (let i = 0, k = us.length - 1; i < us.length; k = i++) if (vs[i] > v !== vs[k] > v) o.push((us[k] - us[i]) * (v - vs[i]) / (vs[k] - vs[i]) + us[i]); return o.sort((p, q) => p - q) }, lo = cut(this.v0 + (j + .04) * this.cell), hi = cut(this.v0 + (j + .96) * this.cell), on = (l: number[], u: number) => { let n = 0; for (const q of l) if (q < u) n++; return n % 2 === 1 }; for (let i = 0; i < this.w; i++) { const p = this.u0 + (i + .04) * this.cell, q = this.u0 + (i + .96) * this.cell; if (on(lo, p) && on(lo, q) && on(hi, p) && on(hi, q)) this.a[j * this.w + i] = 1 } }
  }
  /** From here into the plan, and back. */
  to(u: number, v: number): [number, number] { return [u * this.c + v * this.s, v * this.c - u * this.s] }
  from(x: number, z: number): [number, number] { return [x * this.c - z * this.s, x * this.s + z * this.c] }
  /** The largest fields that lie wholly inside the outline, one after the other, none smaller than `min` square metres. */
  fields(min: number, most = 4, thin = 2.2): Box[] {
    const out: Box[] = [], a = this.a.slice(), { w, d, cell } = this; for (let n = 0; n < most; n++) { let best = 0, B: [number, number, number, number] = [0, 0, 0, 0]; const up = new Int32Array(w); for (let j = 0; j < d; j++) { const st: number[] = []; for (let i = 0; i <= w; i++) { if (i < w) up[i] = a[j * w + i] ? up[i] + 1 : 0; const h = i < w ? up[i] : 0; while (st.length && up[st[st.length - 1]] >= h) { const H = up[st.pop()!], l = st.length ? st[st.length - 1] + 1 : 0; if (H * (i - l) > best && Math.min(H, i - l) * cell >= thin) { best = H * (i - l); B = [l, j - H + 1, i, j + 1] } if (i === w && !st.length) break } if (i < w) st.push(i) } }
      if (best * cell * cell < min) break; for (let j = B[1]; j < B[3]; j++) for (let i = B[0]; i < B[2]; i++) a[j * w + i] = 0; out.push([this.u0 + B[0] * cell, this.v0 + B[1] * cell, this.u0 + B[2] * cell, this.v0 + B[3] * cell]) } return out
  }
  put(what: string, u: number, v: number, /** Quarter turns: 0 looks to +v. */ q: number, w = 0, d = 0, n = 0) { const [x, z] = this.to(u, v); this.items.push([what, round(x), round(z), round(this.t + q * Math.PI / 2), round(w), round(d), n]) }
  sign(text: string, u: number, v: number, q: number, y: number, w: number) { const [x, z] = this.to(u, v); this.signs.push([text, round(x), round(z), round(this.t + q * Math.PI / 2), y, w]) }
  sit(u: number, v: number, q: number, pose: number, y: number, at: number, who = 0) { const [x, z] = this.to(u, v); this.seats.push([round(x), round(z), round(this.t + q * Math.PI / 2 + (this.rnd() - .5) * .16), pose, y, round(at), who]) }
  way(w: number, ...p: [number, number][]) { this.ways.push([w, ...p.flatMap(([u, v]) => this.to(u, v))].map(v => round(v))) }
  floor(b: Box, tint: number) { this.floors.push([tint, ...[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].flatMap(([u, v]) => this.to(u, v).map(q => round(q)))]) }
  /** A wall with gaps in it: where, how wide, how high, and the drawing of the door. sort: 10 outside, 11 between rooms. */
  wall(u0: number, v0: number, u1: number, v1: number, sort: number, tint: number, gaps: [number, number, number][] = [], other = tint) {
    const L = Math.hypot(u1 - u0, v1 - v0); if (L < .05) return; const p = (k: number) => this.to(u0 + (u1 - u0) * k / L, v0 + (v1 - v0) * k / L), add = (a: number, b: number, lo: number, hi: number) => { if (b - a > .02) this.walls.push([...p(a), ...p(b), lo, hi, sort, tint, other].map(v => round(v))) }
    let k = 0; for (const [at, w, h] of [...gaps].sort((a, b) => a[0] - b[0])) { add(k, at - w / 2, 0, this.H); if (h < this.H - .05) add(at - w / 2, at + w / 2, h, this.H); k = at + w / 2 } add(k, L, 0, this.H)
  }
  /** A railing: one sees over it and does not walk through. */
  rail(u0: number, v0: number, u1: number, v1: number) { const a = this.to(u0, v0), b = this.to(u1, v1); this.walls.push([...a, ...b, 0, 0, 12, 0, 0].map(v => round(v))) }
  /** Keeps the floor before and behind a door free. */
  door(u: number, v: number, /** 0 in a wall along u, 1 in one along v. */ q: number, w: number, deep = 1) { this.keep.push(q % 2 ? [u - deep, v - w / 2 - .08, u + deep, v + w / 2 + .08] : [u - w / 2 - .08, v - deep, u + w / 2 + .08, v + deep]) }
  free(b: Box, room: Box | null = null, m = .01) { if (room && (b[0] < room[0] - m || b[1] < room[1] - m || b[2] > room[2] + m || b[3] > room[3] + m)) return false; return !this.solid.some(q => hit(b, q, m)) && !this.keep.some(q => hit(b, q, m)) }
  set(what: string, room: Box, u: number, v: number, q: number, w: number, d: number, n = 0) { const s = q % 2 !== 0, b: Box = s ? [u - d / 2, v - w / 2, u + d / 2, v + w / 2] : [u - w / 2, v - d / 2, u + w / 2, v + d / 2]; if (!this.free(b, room)) return false; this.solid.push(b); this.things.push(b); this.put(what, u, v, q, w, d, n); return true }
  /** Puts something against a wall of the room, where there is space for it. Answers where, and which way it looks. */
  lean(what: string, room: Box, w: number, d: number, n = 0, o: Lean = {}): [number, number, number, Edge] | null {
    const [u0, v0, u1, v1] = room, near = o.near; let best: [number, number, number, Edge] | null = null, bv = 1e9
    for (const e of o.on ?? FREE) { const flat = e === 0 || e === 2, a0 = flat ? u0 : v0, a1 = flat ? u1 : v1; if (a1 - a0 < w + .04) continue; const N = Math.max(1, Math.round((a1 - a0 - w - .04) / .1)); for (let k = 0; k <= N; k++) { const a = a0 + w / 2 + .02 + (a1 - a0 - w - .04) * k / N, u = flat ? a : e === 1 ? u1 - d / 2 - .02 : u0 + d / 2 + .02, v = flat ? e === 0 ? v0 + d / 2 + .02 : v1 - d / 2 - .02 : a, b: Box = flat ? [u - w / 2, v - d / 2, u + w / 2, v + d / 2] : [u - d / 2, v - w / 2, u + d / 2, v + w / 2]
      const val = near ? Math.hypot(u - near[0], v - near[1]) : o.mid ? Math.abs(a - (a0 + a1) / 2) : Math.min(a - a0, a1 - a); if (val >= bv || !this.free(b, room)) continue; const f = o.before ?? .5, F: Box = e === 0 ? [b[0] + .1, b[3], b[2] - .1, b[3] + f] : e === 2 ? [b[0] + .1, b[1] - f, b[2] - .1, b[1]] : e === 1 ? [b[0] - f, b[1] + .1, b[0], b[3] - .1] : [b[2], b[1] + .1, b[2] + f, b[3] - .1]
      if (f && (F[0] < u0 - .01 || F[1] < v0 - .01 || F[2] > u1 + .01 || F[3] > v1 + .01 || this.solid.some(q => hit(F, q, .01)))) continue; if (!o.low && this.panes.some(q => hit(b, q, .01))) continue; bv = val; best = [u, v, e === 0 ? 0 : e === 2 ? 2 : e === 1 ? 3 : 1, e] } }
    if (!best) return null; const [u, v, q] = best, s = q % 2 !== 0; this.solid.push(s ? [u - d / 2, v - w / 2, u + d / 2, v + w / 2] : [u - w / 2, v - d / 2, u + w / 2, v + d / 2]); this.things.push(this.solid[this.solid.length - 1]); const back = o.h ? d / 2 : 0, B = q === 0 ? [0, -back] : q === 2 ? [0, back] : q === 1 ? [-back, 0] : [back, 0]; this.put(what, u + B[0], v + B[1], q, w, o.h ?? d, n); return best
  }
  plan(name: string, x: number, z: number, hall: Omit<Hall, 'signs' | 'seats' | 'domes' | 'tints' | 'floors'>): Plan { return { name, kind: 'hall', x, z, h: round(this.H), outline: this.ring, floors: [], walls: this.walls, items: this.items, shops: [], ways: this.ways, halls: [], hall: { ...hall, domes: [], signs: this.signs, seats: this.seats.sort((a, b) => a[5] - b[5]).slice(0, 420), tints: this.tints, floors: this.floors } } }
}
/** An outline of the city, seen from its own middle. */
export function middle(r: number[]) { const world = clean(r), xs = world.filter((_, i) => !(i % 2)), zs = world.filter((_, i) => i % 2), X = round((Math.min(...xs) + Math.max(...xs)) / 2, 10), Z = round((Math.min(...zs) + Math.max(...zs)) / 2, 10); return { X, Z, ring: world.map((v, i) => round(v - (i % 2 ? Z : X))) } }
