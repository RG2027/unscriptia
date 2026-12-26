// The way along the real streets: A* over the roads in the map tiles, which are fetched while the search goes on. No page here: it runs in a worker, and in node for the tests.
export type Mode = 'walk' | 'ride'
/** pts: x, z and height of every point. joints: where one street ends and the next begins: point number, how many streets meet, and what the next one is (class of the road, steps, bridge). */
export type Way = { pts: number[]; length: number; time: number; joints: [i: number, streets: number, c: number, steps: number, lift: number][] }
type Edge = { c: number; one: boolean; steps: boolean; lift: boolean; p: number[]; L: number; a: number; b: number }
type Spot = { e: Edge; d: number; far: number; x: number; z: number }
/** Metres a second by class of road, 0 highway to 5 yard. Rickshaws and cars in Mumbai's traffic. */
const DRIVE = [11, 8.5, 7.5, 6.5, 5, 3.4], WALK = 1.3, TILE = 500
const keyOf = (x: number, z: number) => (Math.round(x * 20) + 4e6) * 1e7 + Math.round(z * 20) + 4e6

/** Only the roads of a packed tile, in metres of the city. The format is written by tools/city/build.py. */
export function roadsOf(buf: ArrayBuffer, ix: number, iz: number) {
  const v = new DataView(buf); if (v.getUint32(0, true) !== 0x31435355) throw new Error('not a tile')
  const nB = v.getUint16(4, true), nR = v.getUint16(6, true), X = ix * TILE + TILE / 2, Z = iz * TILE + TILE / 2, out: Omit<Edge, 'a' | 'b'>[] = []; let o = 16
  for (let b = 0; b < nB; b++) { const n = v.getUint8(o), holes = v.getUint8(o + 1) >> 4; o += 4 + n * 4; for (let i = 0; i < holes; i++) o += 1 + v.getUint8(o) * 4 }
  for (let k = 0; k < nR; k++) {
    const c = v.getUint8(o), f = v.getUint8(o + 1), n = v.getUint8(o + 3), p: number[] = []; o += 4; let L = 0
    for (let i = 0; i < n; i++, o += 4) { p.push(X + v.getInt16(o, true) / 20, Z + v.getInt16(o + 2, true) / 20, 0); if (i) L += Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2]) }
    if (f & 2) for (let i = 0; i < n; i++) p[i * 3 + 2] = v.getUint8(o++) / 10
    if (n > 1) out.push({ c, one: !!(f & 1), steps: !!(f & 4), lift: !!(f & 2), p, L })
  }
  return out
}
class Heap { private h: [number, number][] = []; get size() { return this.h.length }
  push(k: number, n: number) { const h = this.h; let i = h.length; h.push([k, n]); while (i) { const p = (i - 1) >> 1; if (h[p][0] <= k) break; h[i] = h[p]; i = p } h[i] = [k, n] }
  pop() { const h = this.h, top = h[0], x = h.pop()!; if (h.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= h.length) break; if (c + 1 < h.length && h[c + 1][0] < h[c][0]) c++; if (h[c][0] >= x[0]) break; h[i] = h[c]; i = c } h[i] = x } return top }
}
/** A station footbridge: x, z and height from the street on one side to the street on the other. */
export type Bridge = { p: [number, number, number][] }

export class Graph {
  private nodes: { x: number; z: number; e: Edge[] }[] = []; private ids = new Map<number, number>(); private tiles = new Map<string, Edge[]>(); private asked = new Map<string, Promise<void>>(); private bridges: Bridge[]; private built = new Set<Bridge>(); private load: (key: string) => Promise<ArrayBuffer | null>
  loaded = 0
  /** load gives the bytes of a tile, or null where there is none. */
  constructor(load: (key: string) => Promise<ArrayBuffer | null>, bridges: Bridge[] = []) { this.load = load; this.bridges = bridges }
  private node(x: number, z: number) { const k = keyOf(x, z); let i = this.ids.get(k); if (i === undefined) { this.ids.set(k, i = this.nodes.length); this.nodes.push({ x, z, e: [] }) } return i }
  private edge(q: Omit<Edge, 'a' | 'b'>) { const n = q.p.length, e: Edge = { ...q, a: this.node(q.p[0], q.p[1]), b: this.node(q.p[n - 3], q.p[n - 2]) }; this.nodes[e.a].e.push(e); if (e.b !== e.a) this.nodes[e.b].e.push(e); return e }
  private need(key: string) {
    let p = this.asked.get(key); if (p) return p
    this.asked.set(key, p = this.load(key).then(b => { const [ix, iz] = key.split('_').map(Number); this.tiles.set(key, b ? roadsOf(b, ix, iz).map(q => this.edge(q)) : []); if (b) this.loaded++ }).catch(e => { this.asked.delete(key); throw e })); return p
  }
  private around(x: number, z: number, r: number) { const out: string[] = []; for (let a = Math.floor((x - r) / TILE); a <= Math.floor((x + r) / TILE); a++) for (let b = Math.floor((z - r) / TILE); b <= Math.floor((z + r) / TILE); b++) out.push(a + '_' + b); return out }
  private use = (e: Edge, m: Mode) => m === 'walk' || (e.c <= 5 && !e.steps)
  /** Seconds along a road. On foot, big roads feel longer than they are, so that lanes are preferred. */
  private cost = (e: Edge, m: Mode) => m === 'ride' ? e.L / DRIVE[e.c] : e.L / WALK * (e.steps ? 1.6 : e.c === 0 ? 1.5 : e.c === 1 ? 1.15 : 1)
  /** The streets closest to a point, one per place, the nearest first. */
  private snap(x: number, z: number, m: Mode) {
    const all: Spot[] = []; for (const k of this.around(x, z, 320)) for (const e of this.tiles.get(k) ?? []) {
      if (!this.use(e, m) || (e.lift && m === 'ride') || (e.c === 0 && m === 'walk')) continue; const p = e.p; let best: Spot | null = null, s = 0
      for (let i = 3; i < p.length; i += 3) { const dx = p[i] - p[i - 3], dz = p[i + 1] - p[i - 2], q = Math.hypot(dx, dz) || 1e-6, t = Math.max(0, Math.min(1, ((x - p[i - 3]) * dx + (z - p[i - 2]) * dz) / (q * q))), X = p[i - 3] + dx * t, Z = p[i - 2] + dz * t, far = Math.hypot(X - x, Z - z); if (!best || far < best.far) best = { e, d: s + q * t, far, x: X, z: Z }; s += q }
      if (best && best.far < 600) all.push(best)
    }
    return all.sort((a, b) => a.far - b.far).slice(0, 7)
  }
  /** The points of a road between two distances from its start, backwards if d1 is smaller. */
  private cut(e: Edge, d0: number, d1: number) {
    const p = e.p, lo = Math.min(d0, d1), hi = Math.max(d0, d1), out: number[][] = []; let s = 0
    const at = (i: number, k: number) => [p[i - 3] + (p[i] - p[i - 3]) * k, p[i - 2] + (p[i + 1] - p[i - 2]) * k, p[i - 1] + (p[i + 2] - p[i - 1]) * k]
    for (let i = 3; i < p.length; i += 3) { const q = Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2]); if (s + q >= lo && s <= hi && q) { if (!out.length) out.push(at(i, Math.max(0, (lo - s) / q))); out.push(at(i, Math.min(1, (hi - s) / q))) } s += q }
    return d1 < d0 ? out.reverse() : out
  }
  /** Footbridges of the stations join both sides of the railway for people on foot. */
  private async join(b: Bridge) {
    if (this.built.has(b)) return; this.built.add(b); const feet = [b.p[0], b.p[b.p.length - 1]]; await Promise.all(feet.flatMap(f => this.around(f[0], f[1], 160)).map(k => this.need(k)))
    const long = (p: number[][]) => p.reduce((s, q, i) => i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0), up = b.p.length > 4 ? b.p.slice(1) : b.p; this.edge({ c: 6, one: false, steps: true, lift: true, p: up.flat(), L: long(up) })
    if (up !== b.p) { const p = b.p.slice(0, 2), [x, z] = p[1]; this.tiles.get(Math.floor(x / 500) + '_' + Math.floor(z / 500))?.push(this.edge({ c: 6, one: false, steps: false, lift: false, p: p.flat(), L: long(p) })) } // a footpath from the stairs to a street further away
    for (const f of feet) for (const s of this.snap(f[0], f[1], 'walk').filter(s => !s.e.lift).slice(0, 2)) for (const to of [0, s.e.L]) { const p = [[f[0], f[1], 0], ...this.cut(s.e, s.d, to)].flat(); if (p.length > 5) this.edge({ c: 6, one: false, steps: false, lift: false, p, L: s.far + Math.abs(to - s.d) }) }
  }
  async route(from: [number, number], to: [number, number], m: Mode, limit = m === 'walk' ? 9000 : 28000): Promise<Way | null> {
    const line = Math.hypot(to[0] - from[0], to[1] - from[1]); if (line > limit) return null
    // The tiles along the straight line are asked for at once, the others when the search gets there.
    const first = new Set([...this.around(...from, 320), ...this.around(...to, 320)]); for (let i = 0, n = Math.ceil(line / 250); i <= n; i++) for (const k of this.around(from[0] + (to[0] - from[0]) * i / n, from[1] + (to[1] - from[1]) * i / n, m === 'walk' ? 120 : 200)) first.add(k)
    await Promise.all([...first].map(k => this.need(k)))
    if (m === 'walk') for (const b of this.bridges) { const [x, z] = b.p[0]; if (Math.hypot(x - from[0], z - from[1]) + Math.hypot(x - to[0], z - to[1]) < line + 1800) await this.join(b) }
    const A = this.snap(...from, m), B = this.snap(...to, m); if (!A.length || !B.length) return null
    const walk = (s: Spot) => (s.far + Math.max(0, s.far - 15) * 9) / WALK, fast = m === 'walk' ? WALK : DRIVE[0], same = new Map(B.map(b => [b.e, b]))
    // Everything counts in seconds. Node numbers below 0 are the goal, reached over street -1 - n.
    const g = new Map<number, number>(), prev = new Map<number, { n: number; e: Edge; s?: Spot }>(), done = new Set<number>(), heap = new Heap(), h = (n: number) => n < 0 ? 0 : Math.hypot(this.nodes[n].x - to[0], this.nodes[n].z - to[1]) / fast
    const reach = (n: number, c: number, p: { n: number; e: Edge; s?: Spot }) => { if (c < (g.get(n) ?? 1e12)) { g.set(n, c); prev.set(n, p); heap.push(c + h(n), n) } }
    const START = 1e9, goals = new Map<number, { i: number; b: Spot }[]>(); B.forEach((b, i) => { for (const n of [b.e.a, b.e.b]) { const l = goals.get(n) ?? []; if (!l.some(q => q.i === i)) l.push({ i, b }); goals.set(n, l) } })
    A.forEach(a => {
      const u = this.cost(a.e, m) / (a.e.L || 1), w = walk(a), b = same.get(a.e); if (m === 'walk' || !a.e.one) reach(a.e.a, w + a.d * u, { n: START, e: a.e, s: a }); reach(a.e.b, w + (a.e.L - a.d) * u, { n: START, e: a.e, s: a })
      if (b && (m === 'walk' || !a.e.one || b.d >= a.d)) reach(-1 - B.indexOf(b), w + Math.abs(b.d - a.d) * u + walk(b), { n: START, e: a.e, s: a })
    })
    let end = 0, steps = 0
    while (heap.size) {
      const [, n] = heap.pop(); if (done.has(n)) continue; done.add(n); if (n < 0) { end = n; break } if (++steps > 400000) return null
      const N = this.nodes[n], c = g.get(n)!, more = this.around(N.x, N.z, N.e.length < 2 ? 700 : 200).filter(k => !this.tiles.has(k)); if (more.length) await Promise.all(more.map(k => this.need(k))) // a street lies in the tile of its middle, often next door
      for (const { i, b } of goals.get(n) ?? []) { const back = b.e.b === n && b.e.a !== n; if (m === 'ride' && back && b.e.one) continue; reach(-1 - i, c + (back ? b.e.L - b.d : b.d) * this.cost(b.e, m) / (b.e.L || 1) + walk(b), { n, e: b.e }) }
      for (const e of N.e) { if (!this.use(e, m)) continue; const o = e.a === n ? e.b : e.a; if (o === n || done.has(o) || (m === 'ride' && e.one && e.a !== n)) continue; reach(o, c + this.cost(e, m) + (m === 'ride' && N.e.length > 2 ? 3 : 0), { n, e }) }
    }
    if (!end) return null
    // Back from the goal, then the points in the right order.
    const goal = B[-1 - end], chain: { n: number; e: Edge; from: number; s?: Spot }[] = []; for (let n = end; n !== START;) { const p = prev.get(n)!; chain.push({ n, e: p.e, from: p.n, s: p.s }); n = p.n } chain.reverse()
    const pts: number[] = [], joints: Way['joints'] = [], add = (q: number[][]) => { for (const [x, z, y] of q) { const k = pts.length; if (k && Math.hypot(pts[k - 3] - x, pts[k - 2] - z) < .05) continue; pts.push(x, z, y) } }; let time = 0
    for (const { n, e, from: f, s } of chain) {
      const d0 = s ? s.d : e.a === f ? 0 : e.L, d1 = n < 0 ? goal.d : e.a === n && !(e.a === e.b) ? 0 : e.L; joints.push([Math.max(0, pts.length / 3 - 1), f === START ? 1 : this.nodes[f].e.filter(q => this.use(q, m)).length, e.c, +e.steps, +e.lift]); add(this.cut(e, d0, d1)); time += Math.abs(d1 - d0) / (m === 'ride' ? DRIVE[e.c] : WALK) + (m === 'ride' && f !== START && this.nodes[f].e.length > 2 ? 3 : 0)
    }
    if (!pts.length) pts.push(goal.x, goal.z, 0)
    const off = A.find(a => a === chain[0].s)!.far + goal.far; let length = 0; for (let i = 3; i < pts.length; i += 3) length += Math.hypot(pts[i] - pts[i - 3], pts[i + 1] - pts[i - 2])
    return { pts, length, time: time + off / WALK, joints }
  }
}
