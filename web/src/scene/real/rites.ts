import * as THREE from 'three'
import { shut } from '../shut'
import { SPECK, type Air } from '../specks'
import { decor } from './decor'
import type { Fest, Meeting } from './feast'
import { litMat, type Mould } from './stalls'
import { grown } from './street'
import { along, roofAt, tiles, wetAt, type Edge } from './tiles'

// The two great festivals of the city outside their pandals: the farewell of Ganpati, through the lanes and into the sea, and the lamps before the doors on Diwali. All of it follows from the clock, so everybody sees the same. Loaded with events.ts.
const PI = Math.PI, man = (n: number) => grown(5 * (n % 190) + 2), wife = (n: number) => grown(5 * (n % 190) + 5), kid = (n: number) => 9003 + n % 900
type Put = (x: number, y: number, z: number, turn: number, id: number, phase: number, walk: number, look: number, size?: number) => void
/** The day of the farewell: the server says so (feasts.py). */
export const farewell = (f: Fest) => f?.id === 'ganpati' && f.stage === 'visarjan'
const mesh = (m: Mould) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(m.col, 4, true)); g.setAttribute('aB', new THREE.BufferAttribute(m.uv, 2, true)); g.setIndex(new THREE.BufferAttribute(m.i, 1)); const o = new THREE.Mesh(g, litMat); o.castShadow = true; o.receiveShadow = true; o.name = 'rite'; return o }

// --- to the sea ---
/** Seconds for one family or mandal: from the road over the sand, the last aarti, into the water, back again. */
export const ROUND = 230, FAR = 58, DEEP = 15
/** How a group stands at a moment: metres from the edge of the water (below zero: in it), how deep they stand, how far the idol has gone down, what they do. */
export function sending(u: number) {
  const mix = (a: number, b: number, k: number) => a + (b - a) * Math.max(0, Math.min(1, k)), dip = (k: number) => k < .75 ? .28 * Math.sin(k / .75 * 3 * PI) ** 2 : (k - .75) / .25 * 1.9
  if (u < .4) return { d: mix(FAR, 5, u / .4), low: 0, sunk: 0, does: 'walk' as const }
  if (u < .54) return { d: 5, low: 0, sunk: 0, does: 'pray' as const }
  if (u < .64) { const k = (u - .54) / .1, d = mix(5, -DEEP, k); return { d, low: Math.max(0, -d / DEEP) * .95, sunk: 0, does: 'wade' as const } }
  if (u < .72) return { d: -DEEP, low: .95, sunk: dip((u - .64) / .08), does: 'dip' as const }
  const k = (u - .72) / .28, d = mix(-DEEP, FAR, k); return { d, low: Math.max(0, -d / DEEP) * .95, sunk: 9, does: 'back' as const }
}
/** The place where a beach meets the water, and the way there. */
export function shore(x: number, z: number, wet = wetAt): { x: number; z: number; a: number } | null {
  let best: { x: number; z: number; a: number } | null = null, near = 260; for (let i = 0; i < 16; i++) { const a = i * PI / 8, s = Math.sin(a), c = Math.cos(a); for (let d = 0; d < near; d += 6) if (wet(x + s * d, z + c * d)) { let e = d; while (e > 0 && wet(x + s * e, z + c * e)) e--; if (e < near) { near = e; best = { x: x + s * e, z: z + c * e, a } } break } } return best
}
class Farewell {
  private at: ReturnType<typeof shore> = null; private idols: THREE.Mesh[] = []; private still: THREE.Mesh[] = []; private many: number; private air: Air[] = []; private asked = 0
  constructor(public m: Meeting, private group: THREE.Group, private base: THREE.Vector3, some: number) { this.many = some > .9 ? 9 : some > .5 ? 6 : 3 }
  private place(side: number, d: number): [number, number] { const p = this.at!, s = Math.sin(p.a), c = Math.cos(p.a); return [p.x - s * d + c * side, p.z - c * d - s * side] }
  private set(o: THREE.Mesh, side: number, d: number, y: number, turn = 0) { const [x, z] = this.place(side, d); o.position.set(x - this.base.x, y, z - this.base.z); o.rotation.y = this.at!.a + turn }
  update(t: number, hour: number, put: Put) {
    this.air = []; if (!this.at) { if (t < this.asked) return; this.asked = t + 2; this.at = shore(this.m.x, this.m.z); if (!this.at) return
      for (const [name, v, side, d, turn, y] of [['arch', 2, 0, FAR + 4, PI, 0], ['mast_', 0, -26, 20, 0, 0], ['mast_', 0, 26, 20, 0, 0], ['kalash', 0, 13, 16, .4, 0], ['kalash', 0, -13, 17, -.4, 0], ['tank', 0, 30, 34, 0, 0]] as const) { const o = mesh(decor(name, v)); this.still.push(o); this.group.add(o); this.set(o, side, d, y, turn) } }
    const n = this.many, open = hour >= 11 || hour < .5, a = this.at.a
    for (let g = 0; g < n; g++) {
      const q = t / ROUND + g / n, lap = Math.floor(q), u = q - lap, h = (lap * 31 + g * 17) % 97, kind = [0, 1, 0, 2, 1, 0, 1, 0, 2][g % 9], side = (g - (n - 1) / 2) * 5.2 + (h % 5 - 2) * .35, s = sending(u), beat = t * (s.does === 'back' ? 5 : 5.6), go = s.does === 'walk' || s.does === 'back' || s.does === 'wade' ? .8 : 0, way = s.does === 'back' ? a + PI : a
      let o = this.idols[g]; if (!o || o.userData.kind !== kind) { if (o) { this.group.remove(o); o.geometry.dispose() } o = this.idols[g] = mesh(decor('idol', kind)); o.userData.kind = kind; this.group.add(o) }
      const up = [1.02, .78, 0][kind], y = up - s.low - s.sunk * [1, 1, .9][kind]; o.visible = open && s.sunk < 5; if (o.visible) this.set(o, side, s.d - [.45, 0, 0][kind], y); if (!open) continue
      const one = (dx: number, dd: number, id: number, look: number, turn = way, walk = go, wade = true) => { const d = s.d + dd, [x, z] = this.place(side + dx, d), low = wade ? Math.min(s.low, Math.max(0, -d / DEEP) * .95) : 0; if (!wade && d < 2.5) return void ((([X, Z]) => put(X, .05, Z, a, id, t * 3 + id, 0, look))(this.place(side + dx, Math.max(2.5, d)))); put(x, .05 - low, z, turn, id, beat + id, walk, look, id >= 9000 ? .82 : 1) }
      const gone = s.sunk > 5; if (kind === 0) { one(0, .1, man(h), gone ? 0 : 10); one(.75, .5, wife(h + 1), s.does === 'pray' ? 6 : 0) } else for (const [x, d] of kind === 1 ? [[-.75, -.55], [.75, -.55], [-.75, .6], [.75, .6]] : [[-1.25, -.9], [1.25, -.9], [-1.25, .9], [1.25, .9], [-.5, 1.7], [.5, 1.7]]) one(x, d, man(h + Math.round(x * 8 + d * 5) + 20), gone ? 0 : 2)
      // Those who stay on the sand: they dance on the way, clap at the aarti, and wave when it goes.
      const merry = s.does === 'walk' ? 4 : s.does === 'pray' ? 6 : s.does === 'back' ? 0 : 7; for (let i = 0; i < [3, 7, 10][kind]; i++) one((i % 3 - 1) * 1.1 + (i % 2) * .3, 2.6 + Math.floor(i / 3) * 1.05, i % 4 === 3 ? kid(h + i * 7) : i % 2 ? wife(h + i * 5) : man(h + i * 9), i % 5 === 4 && merry === 4 ? 7 : merry, way, s.does === 'back' || s.does === 'walk' ? .45 : 0, false)
      if (s.does === 'walk' && kind) { const [x, z] = this.place(side, s.d + 3); this.air.push({ k: SPECK.gulal, n: 26, x, y: 1.6, z, r: 1.6 }) } if (s.does === 'pray') { const [x, z] = this.place(side, s.d - .8); this.air.push({ k: SPECK.incense, n: 8, x, y: 1.2, z, r: .1 }) }
    }
    if (open) for (let i = 0; i < n * 5; i++) { const d = 7 + (i * 7) % 11, side = (i % 2 ? 1 : -1) * (n * 2.6 + 3 + (i * 13) % 17), [x, z] = this.place(side, d); put(x, .05, z, a + ((i * 5) % 7 - 3) * .12, i % 6 === 5 ? kid(i * 11) : i % 2 ? wife(i * 7) : man(i * 5), t * 2 + i, 0, i % 7 === 3 ? 10 : i % 9 === 4 ? 7 : 0, i % 6 === 5 ? .85 : 1) }
  }
  get airs() { return this.air } get pools(): [number, number, number, number][] { return this.at ? [[-26, 14], [26, 14], [0, 24], [0, 48]].map(([s, d]) => { const [x, z] = this.place(s, d); return [x, .1, z, 30] }) : [] }
  get state() { return this.at && { x: this.at.x, z: this.at.z, a: this.at.a, idols: this.idols.filter(o => o.visible).length } }
  dispose() { for (const o of [...this.idols, ...this.still]) { this.group.remove(o); o.geometry.dispose() } this.idols = []; this.still = [] }
}

// --- through the lanes ---
type Step = { x: number; z: number; a: number }
const PACE = .42, TRAIN = 26, spot = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }
/** A lane that the mandal takes: no main road, no footpath, no bridge, wide enough. */
const fits = (e: Edge) => !e.lift && e.c >= 2 && e.c <= 5 && e.w >= 2.8
type Part = { e: Edge; back: boolean }
/** From a piece of lane on and on, the straightest way at every corner, until it is long enough. */
export function route(from: Edge, long = 260): Part[] {
  const out: Part[] = [{ e: from, back: false }], used = new Set([from]); let L = from.L;
  /** The way one walks at the end, or at the beginning, of a piece. */
  const dir = (e: Edge, back: boolean, end: boolean) => { const n = e.p.length / 2, i = end ? n - 2 : 0, at = (k: number) => { const q = back ? n - 1 - k : k; return [e.p[q * 2], e.p[q * 2 + 1]] }, [x0, z0] = at(i), [x1, z1] = at(i + 1), l = Math.hypot(x1 - x0, z1 - z0) || 1; return [(x1 - x0) / l, (z1 - z0) / l] }
  for (const end of [true, false]) while (L < long) { const at = end ? out[out.length - 1] : out[0], node = at.back === end ? at.e.a : at.e.b, [ux, uz] = dir(at.e, at.back, end); let best: Part | null = null, most = .3
    for (const e of node.e) { if (used.has(e) || !fits(e) || e.a === e.b || !tiles.has(e.tile)) continue; const back = end ? e.b === node : e.a === node, [vx, vz] = dir(e, back, !end), k = ux * vx + uz * vz; if (k > most) { most = k; best = { e, back } } }
    if (!best) break; used.add(best.e); L += best.e.L; if (end) out.push(best); else out.unshift(best) }
  return out
}
/** The idol goes to the water on a decorated float, with the drums before it. Nothing drives in that lane meanwhile. */
class March {
  private way: Step[] = []; private float: THREE.Mesh; private drums: THREE.Mesh[]; private air: Air[] = []; readonly since: number; readonly L: number; private r: number; readonly tiles: string[]
  constructor(parts: Part[], t: number, private group: THREE.Group, private base: THREE.Vector3, private some: number) {
    this.since = t; this.r = Math.min(...parts.map(q => q.e.w)) - .4; this.tiles = [...new Set(parts.map(q => q.e.tile))]
    for (const { e, back } of parts) for (let d = 0; d < e.L; d += 1) { along(e, back ? e.L - d : d, spot); const s = back ? -1 : 1; this.way.push({ x: spot.x, z: spot.z, a: Math.atan2(spot.dx * s, spot.dz * s) }) } this.L = this.way.length
    // Round the corners: nobody turns on his heel with a float.
    const w = this.way, soft = w.map((_, i) => { let x = 0, z = 0, n = 0, s = 0, c = 0; for (let k = -4; k <= 4; k++) { const q = w[i + k]; if (!q || w[i - k] === undefined) continue; x += q.x; z += q.z; s += Math.sin(q.a); c += Math.cos(q.a); n++ } return { x: x / n, z: z / n, a: Math.atan2(s, c) } }); this.way = soft
    this.float = mesh(decor('float')); this.drums = [0, 1, 2].map(i => mesh(decor('dhols', i))); for (const o of [this.float, ...this.drums]) { o.visible = false; group.add(o) }
    shut.more = parts.map(({ e }) => { along(e, e.L / 2, spot); return { x: spot.x, z: spot.z, r: 1 } })
  }
  private p(d: number, side: number): [number, number, number] { const w = this.way, i = Math.max(0, Math.min(w.length - 1, Math.round(d))), q = w[i], f = d - i, s = Math.sin(q.a), c = Math.cos(q.a); return [q.x + s * f + c * side, q.z + c * f - s * side, q.a] }
  update(t: number, put: Put) {
    this.air = []; const on = t - this.since > 20, s = TRAIN * .4 + (t * PACE) % Math.max(1, this.L - TRAIN), k = Math.min(1, (this.r - .6) / 2.4), set = (o: THREE.Mesh, d: number) => { o.visible = on && d > 0 && d < this.L; const [x, z, a] = this.p(d, 0); o.position.set(x - this.base.x, .06, z - this.base.z); o.rotation.y = a }; set(this.float, s); this.drums.forEach((o, i) => { set(o, s + 7.6 + i * 1.7); o.scale.x = k }); if (!on) return
    const one = (d: number, side: number, id: number, look: number, walk = .35, turn = 0, size = 1) => { if (s + d < 1 || s + d > this.L - 1) return; const [x, z, a] = this.p(s + d, side * k); put(x, .06, z, a + turn, id, t * 4.6 + id * 1.3, walk, look, size) }
    for (let r = 0; r < 3; r++) for (const c of [-1.5, -.5, .5, 1.5]) one(7.6 + r * 1.7, c * 1.25, man(300 + r * 9 + c * 4), 5) // dhol and tasha
    const many = Math.round(22 * (.35 + this.some * .65)); for (let i = 0; i < many; i++) one(13.6 + (i % 6) * 1.05 + (i * 7 % 5) * .12, ((i * 5) % 7 - 3) * .7, i % 5 === 4 ? kid(i * 13) : i % 3 ? man(i * 11 + 40) : wife(i * 7 + 40), i % 4 === 1 ? 7 : 4, .2, Math.sin(t * .7 + i) * .9, i % 5 === 4 ? .84 : 1)
    for (let i = 0; i < many * .8; i++) one(-5.2 - (i % 5) * 1.1, ((i * 3) % 7 - 3) * .72, i % 6 === 5 ? kid(i * 17) : i % 2 ? wife(i * 5 + 90) : man(i * 9 + 90), i % 5 === 2 ? 6 : 0, .5)
    for (const c of [-1, 1]) for (let i = 0; i < 3; i++) one(-2.6 + i * 2.4, c * 2.35, man(500 + i * 7 + c), 0, .5) // they walk beside the float with a rope
    for (const d of [15, 11]) { const [x, z] = this.p(s + d, 0); this.air.push({ k: SPECK.gulal, n: 34, x, y: 1.8, z, r: 2.2 }) } const [x, z] = this.p(s, 0); this.air.push({ k: SPECK.petal, n: 60, x, y: 5, z, r: 2 }, { k: SPECK.incense, n: 10, x, y: 2.4, z, r: .4 })
  }
  get airs() { return this.air } get state() { return { L: this.L, x: this.float.position.x + this.base.x, z: this.float.position.z + this.base.z, a: this.float.rotation.y, on: this.float.visible } } get pools(): [number, number, number, number][] { return this.float.visible ? [[this.float.position.x + this.base.x, .1, this.float.position.z + this.base.z, 20]] : [] }
  dispose() { for (const o of [this.float, ...this.drums]) { this.group.remove(o); o.geometry.dispose() } shut.more = [] }
}

// --- lamps before the doors ---
/** Clay lamps and rangoli at the foot of the houses along the lanes, in one mesh around the viewer. */
class Doorsteps {
  private o: THREE.Mesh | null = null; private at = new THREE.Vector3(1e9, 0, 0); private job: Generator<void> | null = null; count = 0
  constructor(private group: THREE.Group, private base: THREE.Vector3, private reach: number) {}
  update(x: number, z: number, ms: number) { if (!this.job && Math.hypot(x - this.at.x, z - this.at.z) > this.reach * .35) { this.at.set(x, 0, z); this.job = this.make(x, z) } if (this.job) { const t0 = performance.now(); while (performance.now() - t0 < ms) if (this.job.next().done) { this.job = null; break } } if (this.o) this.o.position.set(this.o.userData.x - this.base.x, 0, this.o.userData.z - this.base.z) }
  private *make(x: number, z: number): Generator<void> {
    const R = this.reach, list: [Mould, number, number, number][] = []; let v = 0, n = 0
    for (const t of [...tiles.values()]) { if (Math.abs(t.x - x) > 250 + R || Math.abs(t.z - z) > 250 + R) continue; for (const e of t.edges) { if (e.lift || e.c < 1 || e.c > 6 || e.L < 8) continue; for (let d = 5 + (e.L * 7) % 4, k = 0; d < e.L - 3; d += 5.5, k++) { along(e, d, spot); if (Math.hypot(spot.x - x, spot.z - z) > R) continue; for (const s of [-1, 1]) { const nx = spot.dz * s, nz = -spot.dx * s; for (let w = e.w + .3; w < e.w + 12; w += .4) { const X = spot.x + nx * w, Z = spot.z + nz * w; if (roofAt(X, Z) <= 0) continue; if (roofAt(X - nx * .75, Z - nz * .75) > 0) break; const luck = Math.abs(Math.sin(X * 12.9898 + Z * 78.233) * 43758.5453) % 1; if (luck > .82) break; const m = decor('step', Math.floor(luck * 100) % 4); list.push([m, X - nx * .62, Z - nz * .62, Math.atan2(-nx, -nz)]); v += m.n; n += m.m; break } } if (k % 6 === 5) yield } } yield }
    const P = new Float32Array(v * 3), N = new Int8Array(v * 4), A = new Uint8Array(v * 4), B = new Uint16Array(v * 2), I = new Uint32Array(n); let a = 0, b = 0
    for (const [m, X, Z, turn] of list) { const c = Math.cos(turn), s = Math.sin(turn), p = m.p, q = m.nor; for (let k = 0, e = a * 3, f = a * 4, j = 0; k < p.length; k += 3, j += 4, e += 3, f += 4) { P[e] = X - x + p[k] * c + p[k + 2] * s; P[e + 1] = p[k + 1] + .03; P[e + 2] = Z - z + p[k + 2] * c - p[k] * s; N[f] = q[j] * c + q[j + 2] * s; N[f + 1] = q[j + 1]; N[f + 2] = q[j + 2] * c - q[j] * s } A.set(m.col, a * 4); B.set(m.uv, a * 2); for (let k = 0; k < m.m; k++) I[b + k] = m.i[k] + a; a += m.n; b += m.m; if (a % 9 === 0) yield }
    const old = this.o; this.count = list.length; if (n) { const o = mesh({ p: P, nor: N, col: A, uv: B, i: I, n: v, m: n } as unknown as Mould); o.castShadow = false; o.userData = { x, z }; this.o = o; this.group.add(o) } else this.o = null; if (old) { this.group.remove(old); old.geometry.dispose() }
  }
  dispose() { this.job = null; if (this.o) { this.group.remove(this.o); this.o.geometry.dispose(); this.o = null } this.at.set(1e9, 0, 0); this.count = 0 }
}

/** What the festival does outside its grounds. */
export class Rites {
  private seas = new Map<string, Farewell>(); private march: March | null = null; private steps: Doorsteps; private look = 0
  constructor(private group: THREE.Group, private base: THREE.Vector3, private some: number) { this.steps = new Doorsteps(group, base, some > .9 ? 105 : some > .5 ? 80 : 50); Object.assign((window as unknown as { town?: object }).town ?? {}, { rites: () => this.state }) }
  update(f: Fest, seas: Meeting[], t: number, x: number, z: number, hour: number, put: Put, ms: number) {
    for (const [id, s] of this.seas) if (!seas.some(m => m.id === id)) { s.dispose(); this.seas.delete(id) } for (const m of seas) { let s = this.seas.get(m.id); if (!s) this.seas.set(m.id, s = new Farewell(m, this.group, this.base, this.some)); s.update(t, hour, put) }
    const out = farewell(f) && (hour > 15 || hour < .6); if (!out) this.end(); else if (t > this.look || t < this.look - 9) { this.look = t + 3; if (this.march && (this.march.tiles.some(k => !tiles.has(k)) || Math.hypot(this.march.state.x - x, this.march.state.z - z) > 420)) this.end(); if (!this.march) { let best: Part[] | null = null, near = 170; for (const q of tiles.values()) if (Math.abs(q.x - x) < 440 && Math.abs(q.z - z) < 440) for (const e of q.edges) { if (!fits(e) || e.L < 30) continue; along(e, e.L / 2, spot); const d = Math.hypot(spot.x - x, spot.z - z) - Math.min(60, e.L * .4); if (d < near) { const way = route(e); if (way.reduce((n, p) => n + p.e.L, 0) < 110) continue; near = d; best = way } } if (best) this.march = new March(best, t, this.group, this.base, this.some) } } this.march?.update(t, put)
    if (f?.id === 'diwali') this.steps.update(x, z, ms); else if (this.steps.count) this.steps.dispose()
  }
  private end() { this.march?.dispose(); this.march = null }
  get airs(): Air[] { return [...[...this.seas.values()].flatMap(s => s.airs), ...this.march?.airs ?? []] }
  get pools() { return [...[...this.seas.values()].flatMap(s => s.pools), ...this.march?.pools ?? []] }
  get state() { return { seas: [...this.seas.values()].map(s => s.state), march: this.march?.state ?? null, steps: this.steps.count } }
  /** Where the drums are, for the ears. */
  get drums(): [number, number] | null { return this.march?.state.on ? [this.march.state.x, this.march.state.z] : null }
  dispose() { for (const s of this.seas.values()) s.dispose(); this.end(); this.steps.dispose() }
}
