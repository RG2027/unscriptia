// Where every track and every station lies. Lines: W Western, C Central, H Harbour, K the branch of Central from Kalyan to Badlapur, T Trans-Harbour, V its branch from Turbhe to Vashi, U Nerul to Uran. No page here: the tests read this file too.
export const DECK = 6.5, LONG = 12, COACH = 20.7
export const inside = (p: [number, number][], x: number, z: number) => { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) on = !on; return on }
export const PLAT = .9, STAIR = 14
/** area: where the station belongs, if it is the second one there (two lines). */
export type Station = { id: string; area?: string; name: string; corr?: string; x: number; z?: number; s?: number; ang?: number; half: number; plats: [number, number][][]; bridge: { walk?: [number, number]; x: number; z: [number, number]; feet: number[] }; booths: [number, number, number, string][]; name_side: [number, number] }
/** The tracks and the stations of the real map. Loaded when somebody first goes there. */
export type Lines = {
  stations: Station[]
  buses: { at: number; side: number; ref: string; to: string; real: boolean; path: [number, number][]; half: number; halts: number[] }[]
  metro: [number, number, number?][][]; tracks: { x0: number; step: number; z: number[][]; y?: number[] }; sidings: [number, number][][]
  /** The other lines: the middle every `step` metres, and there how far each of four tracks lies to its left, in decimetres. Where only two are laid, 2 and 3 repeat them. y: metres above the ground, on bridges and viaducts. */
  corridors?: Record<string, { n: number; step: number; p: [number, number][]; o: number[][]; y?: number[]; /** The line on whose tracks this one begins. */ on?: string }>
  /** Stations of the metro: name, x, z, the way the track runs, and the number of the line. */
  metrostops?: [string, number, number, number, string][]
}
export let lines: Lines | null = null
export function setLines(d: Lines) {
  corridors.clear(); frames.clear(); also.clear(); corridors.set('W', new Corridor('W', d)); for (const id in d.corridors ?? {}) corridors.set(id, new Corridor(id, d))
  for (const s of d.stations) if (!s.plats.length) also.set(areaOf(s), [...(also.get(areaOf(s)) ?? []), s.corr ?? 'W']); return lines = { ...d, stations: d.stations.filter(s => s.plats.length) }
}
/** Where a track lies at this x of the Western line. Tracks: 0 slow north, 1 slow south, 2 fast north, 3 fast south. */
export function trackZ(x: number, track: number) {
  if (!lines) return 0
  const { x0, step, z } = lines.tracks, row = z[track], k = Math.max(0, Math.min(row.length - 1.001, (x0 - x) / step)), i = Math.floor(k); return (row[i] + (row[i + 1] - row[i]) * (k - i)) / 10
}
export type On = { x: number; z: number; y: number; dx: number; dz: number }
/** The two long bridges of the Western line, over the arms of Vasai creek: x from and to (OpenStreetMap). The track climbs to them. */
const CREEKS = [[-49519, -50902], [-51621, -52165]]
/** One line. A place on it is v, as in the timetable: x on the Western line, minus the metres from CSMT on the others. dx, dz: the way in which v grows, towards the south end. */
export class Corridor {
  n: number; step: number; v0: number; lo: number; hi: number; name: string
  /** The middle of the line, its left side, and the real metres from its south end, at every step. */
  p: [number, number][] = []; side: [number, number][] = []; arc: number[] = [0]; private o: number[][] | null = null; private h: number[] | null = null
  id: string
  constructor(id: string, d: Lines) {
    this.id = id; const q = id === 'W' ? null : d.corridors![id], t = d.tracks; this.name = LINE[id]?.name ?? id; this.n = q ? q.n : t.z.length; this.step = q ? q.step : t.step; this.v0 = q ? 0 : t.x0; this.base = q?.on ?? ''
    if (q) { this.p = q.p; this.o = q.o; this.h = q.y ?? null } else { for (let i = 0; i < t.z[0].length; i++) this.p.push([t.x0 - i * t.step, t.z.reduce((s, z) => s + z[i], 0) / t.z.length / 10]); this.h = t.y ?? this.p.map(([x]) => Math.max(0, ...CREEKS.map(([a, b]) => 6.2 - .02 * Math.max(0, x - a, b - x)))) }
    const P = this.p, N = P.length; for (let i = 0; i < N; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; this.side.push([(b[1] - a[1]) / L, -(b[0] - a[0]) / L]); if (i) this.arc.push(q ? i * q.step : this.arc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])) }
    this.hi = this.v0; this.lo = this.v0 - (N - 1) * this.step
  }
  /** Where track `t` lies at v. Beyond its ends the line goes straight on. */
  at(v: number, t: number): On {
    const N = this.p.length, u = (this.v0 - v) / this.step, i = Math.max(0, Math.min(N - 2, Math.floor(u))), k = u - i, h = this.h ? this.h[i] + (this.h[i + 1] - this.h[i]) * Math.max(0, Math.min(1, k)) : 0
    if (!this.o) { const d = .5; return { x: v, z: trackZ(v, t), y: h, ...unit(1, (trackZ(v + d, t) - trackZ(v - d, t)) / 2 / d) } }
    // A smooth curve through the points, so that the rails have no corners.
    const P = this.p, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], e = P[Math.min(N - 1, i + 2)], c_ = Math.max(0, Math.min(1, k)), curve = (j: 0 | 1) => { const m = (c[j] - a[j]) / (i ? 2 : 1), n = (e[j] - b[j]) / (i < N - 2 ? 2 : 1), q = c_ * c_; return [(2 * q * c_ - 3 * q + 1) * b[j] + (q * c_ - 2 * q + c_) * m + (3 * q - 2 * q * c_) * c[j] + (q * c_ - q) * n + (k - c_) * (k < 0 ? m : n), (6 * q - 6 * c_) * b[j] + (3 * q - 4 * c_ + 1) * m + (6 * c_ - 6 * q) * c[j] + (3 * q - 2 * c_) * n] }
    const [x, mx] = curve(0), [z, mz] = curve(1), d = unit(-mx, -mz), O = this.o, w = (O[i][t] + (O[i + 1][t] - O[i][t]) * c_) / 10, slope = (O[i + 1][t] - O[i][t]) / 10 / this.step
    return { x: x - d.dz * w, z: z + d.dx * w, y: h, ...unit(d.dx + d.dz * slope, d.dz - d.dx * slope) }
  }
  /** Where this line begins on the tracks of another one: up to which step each track lies on one of those. */
  private lead: number[] | null = null; private base: string
  /** True where a track has the same rails as another one with a lower number, or one of the line that this one leaves. */
  twin(v: number, t: number) {
    if (this.base) { const b = corridors.get(this.base); this.lead ??= b ? Array.from({ length: this.n }, (_, k) => { let i = 0; for (; i < 80; i++) { const p = this.at(this.v0 - i * this.step, k), q = b.near(p.x, p.z); if (Math.min(...Array.from({ length: b.n }, (_, m) => { const r = b.at(q.v, m); return Math.hypot(r.x - p.x, r.z - p.z) })) > .9) break } return i }) : null; if (this.lead && (this.v0 - v) / this.step < this.lead[t]) return true }
    if (!this.o || t < 2) return false; const O = this.o[Math.max(0, Math.min(this.o.length - 1, Math.round((this.v0 - v) / this.step)))]; return Math.abs(O[t] - O[t - 2]) < 12
  }
  private metres(v: number) { const u = (this.v0 - v) / this.step, i = Math.max(0, Math.min(this.arc.length - 2, Math.floor(u))); return this.arc[i] + (this.arc[i + 1] - this.arc[i]) * (u - i) }
  /** Real metres along the track from v to w, plus where v grows. */
  between(v: number, w: number) { return this.o ? w - v : this.metres(v) - this.metres(w) }
  /** The place that is d real metres further along the track. */
  go(v: number, d: number) {
    if (this.o) return v + d
    const A = this.arc, m = this.metres(v) - d; let lo = 0, hi = A.length - 2; while (lo < hi) { const q = (lo + hi + 1) >> 1; if (A[q] <= m) lo = q; else hi = q - 1 } return this.v0 - (lo + (m - A[lo]) / (A[lo + 1] - A[lo])) * this.step
  }
  /** The point of the line closest to a place: v there, how far to its left the place is, and the distance. */
  near(x: number, z: number) {
    const P = this.p, J = 12; let best = 0, d = 1e18; const see = (i: number) => { const q = (P[i][0] - x) ** 2 + (P[i][1] - z) ** 2; if (q < d) { d = q; best = i } }
    for (let i = 0; i < P.length; i += J) see(i); for (let i = Math.max(0, best - J), e = Math.min(P.length - 1, best + J); i <= e; i++) see(i)
    let far = Math.sqrt(d), u = best, left = 0; for (const i of [best - 1, best]) if (i >= 0 && i < P.length - 1) { const [ax, az] = P[i], bx = P[i + 1][0] - ax, bz = P[i + 1][1] - az, L = Math.hypot(bx, bz) || 1, k = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / L / L)), q = Math.hypot(x - ax - bx * k, z - az - bz * k); if (q <= far + 1e-6) { far = q; u = i + k; left = ((x - ax) * bz - (z - az) * bx) / L } }
    return { v: this.v0 - u * this.step, left, d: far }
  }
}
const unit = (x: number, z: number) => { const n = Math.hypot(x, z) || 1; return { dx: x / n, dz: z / n } }
/** The lines as they are shown on maps and boards. */
export const LINE: Record<string, { name: string; board: string; color: string }> = { W: { name: 'Western line', board: 'WESTERN RAILWAY LINE', color: '#7a4f94' }, C: { name: 'Central line', board: 'CENTRAL RAILWAY LINE', color: '#c8432f' }, K: { name: 'Badlapur line', board: 'CENTRAL RAILWAY LINE', color: '#d9762f' }, H: { name: 'Harbour line', board: 'HARBOUR LINE', color: '#1f8a5b' }, T: { name: 'Trans-Harbour line', board: 'TRANS-HARBOUR LINE', color: '#2f7f94' }, V: { name: 'Vashi line', board: 'TRANS-HARBOUR LINE', color: '#4b7fd1' }, U: { name: 'Uran line', board: 'URAN LINE', color: '#a8841f' } }
export const corridors = new Map<string, Corridor>()
/** Which side of the railway: 2 west, 1 east. */
export function sideOf(x: number, z: number) { let best = 1e9, side = 1; for (const c of corridors.values()) { const q = c.near(x, z); if (q.d < best) { best = q.d; side = q.left > 0 ? 2 : 1 } } return side }

// --- stations: their shapes are kept in a frame of their own, -x along the line away from the city, +z to its left ---
/** A track beside a station: its line, its number there, and the key of its platform number. */
export type Ref = { c: Corridor; t: number; key: string }
export const platform = (area: string, corr: string, t: number) => area + ' ' + corr + t
/** Lines that share the platforms of an area with the line of its station. */
const also = new Map<string, string[]>()
export class Frame {
  key: string; cos: number; sin: number; ox: number; oz: number; ang: number; line: Corridor | undefined; area: string; tracks: Ref[]
  /** Metres above the ground, for a station on a viaduct. */
  y: number
  /** The middle of the station, and the box around its platforms, stairs and footbridge, in its own frame. */
  cx: number; box: [number, number, number, number]; private v: number
  s: Station
  constructor(s: Station) {
    this.s = s; const own = (s.corr ?? 'W') !== 'W', b = s.bridge; this.key = (s.corr ?? 'W') + s.id; this.line = corridors.get(s.corr ?? 'W'); this.ang = own ? s.ang ?? 0 : 0; this.cos = Math.cos(this.ang); this.sin = Math.sin(this.ang); this.ox = own ? s.x : 0; this.oz = own ? s.z ?? 0 : 0; this.cx = own ? 0 : s.x; this.v = own ? -(s.s ?? 0) : s.x; this.area = areaOf(s); this.tracks = [this.line, ...(also.get(this.area) ?? []).map(q => corridors.get(q))].flatMap(c => c ? Array.from({ length: c.n }, (_, t) => ({ c, t, key: platform(this.area, c.id, t) })) : []).filter((q, i, all) => !own || q.t < 2 || !q.c.twin(this.v, q.t) || all[i - 2]?.c !== q.c); const up = own && this.line ? this.line.at(this.v, 0).y : 0; this.y = up > 1.5 ? up : 0
    const xs = [...s.plats.flat().map(p => p[0]), b.x - STAIR - 2, b.x + 2], zs = [...s.plats.flat().map(p => p[1]), ...b.z.flatMap(z => [z - 2, z + 2])]; this.box = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
  }
  in(x: number, z: number): [number, number] { const a = x - this.ox, b = z - this.oz; return [a * this.cos - b * this.sin, a * this.sin + b * this.cos] }
  out(x: number, z: number): [number, number] { return [this.ox + x * this.cos + z * this.sin, this.oz - x * this.sin + z * this.cos] }
  /** Where a track lies at this x of the station. */
  trackZ(x: number, { c, t }: Ref) { if (!this.ox && !this.oz) return trackZ(x, t); let v = c === this.line ? this.v + x : c.near(...this.out(x, 0)).v, z = 0; for (let i = 0; i < 4; i++) { const p = c.at(v, t), q = this.in(p.x, p.z); v += x - q[0]; z = q[1] } return z }
  /** Metres from a point of the map to the box of the station. */
  far(x: number, z: number) { const [a, b] = this.in(x, z), q = this.box; return Math.hypot(Math.max(0, q[0] - a, a - q[1]), Math.max(0, q[2] - b, b - q[3])) }
}
/** The id of the area, as in the timetable. */
export const areaOf = (s: { id: string; area?: string }) => s.area ?? s.id
const frames = new Map<Station, Frame>()
export const frameOf = (s: Station) => { let f = frames.get(s); if (!f) frames.set(s, f = new Frame(s)); return f }
/** The stations around a point, the nearest first. */
export function stationsNear(x: number, z: number, r: number) { if (!lines) return []; const out: { f: Frame; d: number }[] = []; for (const s of lines.stations) { if (Math.abs(s.x - x) > r + 700) continue; const f = frameOf(s), d = f.far(x, z); if (d <= r) out.push({ f, d }) } return out.length > 1 ? out.sort((a, b) => a.d - b.d).map(q => q.f) : out.map(q => q.f) }
/** True on a platform. */
export const onPlatform = (x: number, z: number, r = 0) => stationsNear(x, z, r).some(f => { const [a, b] = f.in(x, z); return f.s.plats.some(p => inside(p, a, b)) })
