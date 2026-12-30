import { lanes } from './lanes'
import * as THREE from 'three'
import { hour, now as clock, type Rank } from '../../net'
import { corridors, inside, lines, stationsNear } from '../rails'
import { SHADE } from './far'
import { STUFF } from './kerb'
import { taken } from './landmarks'
import { rooms } from '../rooms'
import { MIRRORED } from '../light'
import { ground as dabba } from '../dabba'
import { ground as dawn } from '../dawn'
import { nooks } from '../evening'
import { lined } from '../lined'
import { pitch } from '../gully'
import { festival, lanes as pandals, revel, told } from './feast'
import { shapeOf, stuffMat, uFete, type Mould } from './stalls'
import { roofAt, state, tiles, type Tile } from './tiles'

// Everything along the kerb around the viewer, in one single mesh: it is put together again, a slice per frame, when he has gone some way. The places come with the tiles (kerb.ts).
const K = STUFF, STEP = 6
/** In the way of a station, a track or a landmark? Asked once for each thing. */
export function barred(x: number, z: number, wide: number) {
  if (taken(x, z)) return true
  for (const f of stationsNear(x, z, 14)) { const [p, s] = f.in(x, z), b = f.s.bridge; if (f.s.plats.some(g => inside(g, p, s)) || f.tracks.some(g => Math.abs(f.trackZ(p, g) - s) < 4 + wide)) return true; if (f.s.booths.some(o => Math.hypot(o[0] - p, o[1] - s) < 3.6 + wide) || (b.z.some(o => Math.abs(s - o) < 2.8 + wide) && p < b.x + 3 && p > b.x - 17.5)) return true }
  for (const c of corridors.values()) { const q = c.near(x, z); if (q.d > 40) continue; for (let t = 0; t < c.n; t++) { const o = c.at(q.v, t); if (Math.abs((x - o.x) * o.dz - (z - o.z) * o.dx) < 3.4 + wide) return true } } return false
}
/** The things of a tile that may stay, some hundreds a frame. */
const besides = (t: Tile) => { const [a, b] = t.key.split('_').map(Number); let n = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (tiles.has(a + i + '_' + (b + j))) n += 1 << (i + 1) * 3 + j + 1; return n }
/** A road belongs to one tile and may reach into the next, whose own map does not show it: takes away what stands on such a road, whenever another tile next door has come. */
function trim(t: Tile) {
  const n = besides(t); if (t.round === n) return; t.round = n; const S: number[] = [], a = t.clear!, out: number[] = []
  for (const q of tiles.values()) { const ox = q.x - t.x, oz = q.z - t.z; if (q === t || Math.abs(ox) > 510 || Math.abs(oz) > 510) continue; for (const e of q.edges) for (let i = 2; i < e.p.length; i += 2) { const x0 = e.p[i - 2] + ox, z0 = e.p[i - 1] + oz, x1 = e.p[i] + ox, z1 = e.p[i + 1] + oz; if (Math.min(x0, x1) < 252 && Math.max(x0, x1) > -252 && Math.min(z0, z1) < 252 && Math.max(z0, z1) > -252 && !(e.y && Math.min(e.y[i / 2 - 1], e.y[i / 2]) > 4.6)) S.push(x0, z0, x1 - x0, z1 - z0, e.w) } }
  for (let i = 0; i < a.length; i += STEP) { const x = a[i + 1] - t.x, z = a[i + 2] - t.z, more = a[i] <= K.auto ? 1.1 : .5; let on = false; for (let k = 0; k < S.length && !on; k += 5) { const dx = S[k + 2], dz = S[k + 3], q = Math.max(0, Math.min(1, ((x - S[k]) * dx + (z - S[k + 1]) * dz) / (dx * dx + dz * dz || 1))); on = Math.hypot(S[k] + dx * q - x, S[k + 1] + dz * q - z) < S[k + 4] + more } if (!on) for (let k = 0; k < STEP; k++) out.push(a[i + k]) }
  if (out.length < a.length) t.clear = new Float32Array(out)
}
function* sift(t: Tile): Generator<void> { const a = t.along, out: number[] = []; for (let i = 0; i < a.length; i += STEP) { const x = t.x + a[i + 1], z = t.z + a[i + 2], k = a[i], edge = Math.max(Math.abs(a[i + 1]), Math.abs(a[i + 2])) > 236; if (!barred(x, z, k === K.car || k === K.wall ? 1.4 : .6) && !(edge && roofAt(x, z) > 0)) out.push(k, x, z, a[i + 3], a[i + 4], a[i + 5]); yield } t.clear = new Float32Array(out) }
type Half = { mesh: THREE.Mesh<THREE.BufferGeometry>; near: number; at: THREE.Vector3 }
/** Somebody who stays: x, z, turn, number, pose (as in moving.ts), size, and from when to when. */
export type Stander = { x: number; z: number; turn: number; id: number; look: number; size: number; from: number; to: number; beat: number; walk?: number; y?: number; /** He sells nothing: he buys, sits or talks here, and stays away when the street is empty. */ idle?: boolean }
export class Street {
  group = new THREE.Group(); /** Bikes, cars and rickshaws that are parked: kind, x, z, turn, luck. */ parked: number[] = []; folk: Stander[] = []; version = 0
  private halves: Half[] = []; private on = 0; private at = new THREE.Vector3(1e9, 0, 0); private seen = -1; private when = 0; private job: Generator<void> | null = null; private reach: number; private fine: number; private some: number; private most: [number, number]; private key = ''; private look = 0; /** What hangs from the lamps in a festival: set when events.ts is there. */ hang: ((id: string) => { m: Mould[]; gate: Mould; y: number; out: number } | null) | null = null
  constructor(private level: Rank) {
    this.reach = { max: 200, high: 150, medium: 105, low: 62, ultra: 38 }[level]; this.fine = { max: 55, high: 38, medium: 28, low: 15, ultra: 8 }[level]; this.some = { max: 1, high: 1, medium: .92, low: .55, ultra: .32 }[level]; this.most = { max: [130000, 300000], ultra: [9000, 20000], high: [84000, 190000], medium: [52000, 120000], low: [17000, 38000] }[level] as [number, number]
    for (let i = 0; i < 2; i++) { const g = new THREE.BufferGeometry(), [v, x] = this.most, put = (n: string, a: THREE.TypedArray, k: number, norm: boolean) => g.setAttribute(n, new THREE.BufferAttribute(a, k, norm)); put('position', new Float32Array(v * 3), 3, false); put('normal', new Int8Array(v * 4), 4, true); put('aC', new Uint8Array(v * 4), 4, true); put('aB', new Uint16Array(v * 2), 2, true); g.setIndex(new THREE.BufferAttribute(new Uint32Array(x), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), this.reach + 6)
      const m = new THREE.Mesh(g, stuffMat), h: Half = { mesh: m, near: 0, at: new THREE.Vector3() }; m.castShadow = m.receiveShadow = true; m.visible = false; m.matrixAutoUpdate = false; let all = 0; m.onBeforeShadow = () => { all = g.drawRange.count; g.setDrawRange(0, h.near) }; m.onAfterShadow = () => { g.setDrawRange(0, all) }; m.layers.enable(MIRRORED); this.halves.push(h); this.group.add(m) }
  }
  /** room: milliseconds that may be spent in this frame. */
  update(x: number, z: number, room = 1) {
    if (!lines) return; const now = performance.now(), key = now > this.look ? this.events(x, z) : this.key; if (now > this.look) this.look = now + 1000
    if (!this.job && (key !== this.key || Math.hypot(x - this.at.x, z - this.at.z) > 20 || (this.seen !== state.version && now - this.when > 500))) { this.at.set(Math.round(x), 0, Math.round(z)); this.seen = state.version; this.when = now; this.key = key; this.job = this.build(this.at.x, this.at.z) }
    if (this.job) { const t0 = performance.now(); let n = 0; do { if (this.job.next().done) { this.job = null; break } } while (++n % 4 || performance.now() - t0 < room) }
  }
  /** Which festival it is, and the events nearby: their ground is kept free. */
  private busy: number[] = []; /** The doors of malls close by: the middle, the way out of it. Nobody parks or sells on their doorstep. */ private doors: number[] = []
  private events(x: number, z: number) { const t = clock(), f = festival(t); this.busy = []; for (const m of [...told().meetings?.values() ?? [], ...pandals(t, x, z, this.reach + 30)]) if (m.kind !== 'stadium' && t > m.at - 300 && t < m.until && Math.hypot(m.x - x, m.z - z) < this.reach + 30) this.busy.push(m.x, m.z); for (const [a, b] of [...dabba.now, ...dawn.now]) if (Math.hypot(a - x, b - z) < this.reach + 30) this.busy.push(a, b); uFete.value = f ? 1 : 0; this.doors = rooms().filter(q => q.kind === 'mall' && !q.floor && Math.abs(q.cx - x) < q.r + this.reach && Math.abs(q.cz - z) < q.r + this.reach).flatMap(q => q.doors.flatMap(([a, b, c, d]) => { const k = Math.hypot(c - a, d - b) || 1; return [a, b, (c - a) / k, (d - b) / k] })); return this.doors.length + '.' + f + (f && this.hang ? '!' : '') + this.busy.join() + lanes.id + 'r' + revel.id + 'q' + lined.id }
  private *build(x: number, z: number): Generator<void> {
    const fest = festival(clock()), lamp = fest && this.hang ? this.hang(fest) : null, busy = this.busy, doors = this.doors
    const R = this.reach, list: [number, Float32Array, number][] = [], parked: number[] = [], folk: Stander[] = []
    for (const t of [...tiles.values()]) { if (Math.abs(t.x - x) > 250 + R || Math.abs(t.z - z) > 250 + R) continue; if (!t.clear) yield* sift(t); trim(t); const a = t.clear!; for (let i = 0; i < a.length; i += STEP) { const d = Math.hypot(a[i + 1] - x, a[i + 2] - z); if (d < R) list.push([d, a, i]) } yield }
    list.sort((a, b) => a[0] - b[0]); yield
    const h = this.halves[1 - this.on], g = h.mesh.geometry, P = g.attributes.position.array as Float32Array, N = g.attributes.normal.array as Int8Array, C = g.attributes.aC.array as Uint8Array, B = g.attributes.aB.array as Uint16Array, I = g.index!.array as Uint32Array; let v = 0, n = 0, near = 0
    const copy = (m: Mould, X: number, y: number, Z: number, turn: number) => { const c = Math.cos(turn), s = Math.sin(turn), p = m.p, q = m.nor, ox = X - x, oz = Z - z; for (let k = 0, e = v * 3, f = v * 4, j = 0; k < p.length; k += 3, j += 4, e += 3, f += 4) { const px = p[k], pz = p[k + 2], nx = q[j], nz = q[j + 2]; P[e] = ox + px * c + pz * s; P[e + 1] = p[k + 1] + y; P[e + 2] = oz - px * s + pz * c; N[f] = nx * c + nz * s; N[f + 1] = q[j + 1]; N[f + 2] = nz * c - nx * s }
      C.set(m.col, v * 4); B.set(m.uv, v * 2); for (let k = 0; k < m.m; k++) I[n + k] = m.i[k] + v; v += m.n; n += m.m; }
    if (lamp) for (const t of tiles.values()) { const p = t.points[2]; if (p && Math.abs(t.x - x) < 250 + R && Math.abs(t.z - z) < 250 + R) for (let i = 0; i < p.length; i += 3) { const X = t.x + p[i], Z = t.z + p[i + 1], f = p[i + 2] / 255 * Math.PI * 2, m = lamp.m[i / 3 % 4]; if (Math.hypot(X - x, Z - z) > R || v + m.n > this.most[0] * .4 || n + m.m > this.most[1] * .4) continue; copy(m, X + Math.sin(f) * lamp.out, lamp.y, Z + Math.cos(f) * lamp.out, f); yield } }
    if (lamp) for (const f of stationsNear(x, z, R)) for (const [a, b, face] of f.s.booths) { const [X, Z] = f.out(a + Math.sin(face) * .85, b + Math.cos(face) * .85), m = lamp.gate; if (Math.hypot(X - x, Z - z) > R || v + m.n > this.most[0] * .45 || n + m.m > this.most[1] * .45) continue; copy(m, X, 3.05, Z, f.ang + face); yield } // and over the ticket windows of the stations
    for (const [d, a, i] of list) {
      const kind = a[i], X = a[i + 1], Z = a[i + 2], turn = a[i + 3], luck = a[i + 4], deep = a[i + 5]
      let off = false; for (let k = 0; k < busy.length; k += 2) if (Math.hypot(busy[k] - X, busy[k + 1] - Z) < (kind === K.wall || kind === K.gate ? 13 : 16)) off = true; for (const [a, b] of nooks.now) if (Math.hypot(a - X, b - Z) < 3.6) off = true; for (const [a, b, r] of [...revel.now, ...lined.now]) if (Math.hypot(a - X, b - Z) < r) off = true; for (const [a, b] of pitch.now) if (Math.hypot(a - X, b - Z) < 3.3) off = true; for (let k = 0; k < doors.length && !off; k += 4) { const dx = X - doors[k], dz = Z - doors[k + 1], u = doors[k + 2], w = doors[k + 3], far = dx * u + dz * w; off = far > -1 && far < 8.5 && Math.abs(dx * w - dz * u) < 7 } if (off || lanes.taken(X, Z, kind <= K.auto ? .92 : kind === K.wall || kind === K.gate ? 1.2 : .65)) continue // nothing stands where buses and riders drive
      if (kind <= K.auto) { parked.push(kind, X, Z, turn, luck); continue }
      if (kind !== K.wall && kind !== K.gate && (luck * 37.7) % 1 > this.some) continue; { const from = folk.length; people(folk, kind, X, Z, turn, luck, deep); for (let q = from + (kind >= K.veg && kind <= K.coconut ? 1 : 0); q < folk.length; q++) folk[q].idle = true }
      const pair = shapeOf(kind, Math.min(5, Math.floor(luck * 6))); if (!pair) continue; const m: Mould = pair[d < this.fine ? 0 : 1]; if (v + m.n > this.most[0] || n + m.m > this.most[1]) continue
      copy(m, X, .02, Z, turn); if (d < Math.min(SHADE, this.fine * 1.6)) near = n; yield
    }
    for (const [k, w] of [['position', 3], ['normal', 4], ['aC', 4], ['aB', 2]] as const) { const at = g.attributes[k] as THREE.BufferAttribute; at.clearUpdateRanges(); at.addUpdateRange(0, v * w); at.needsUpdate = true; if (this.level === 'low' || this.level === 'ultra') yield } g.index!.clearUpdateRanges(); g.index!.addUpdateRange(0, n); g.index!.needsUpdate = true
    g.setDrawRange(0, n); h.near = near; h.mesh.position.set(x, 0, z); h.mesh.updateMatrix(); h.mesh.matrixWorldNeedsUpdate = true; this.halves[this.on].mesh.visible = false; h.mesh.visible = n > 0; this.on = 1 - this.on; this.parked = parked; this.folk = folk; this.version++
  }
  dispose() { for (const h of this.halves) h.mesh.geometry.dispose() }
}
/** The number of somebody who wears no school uniform. */
export const grown = (id: number) => { while (id < 5000 && (id * .6180340) % 1 > .905) id += 15; return id }
const MAN = 2, WIFE = 5 // a number whose remainder by five is below two is a woman (moving.ts)
/** Those who belong to a thing: who sells, who buys, who sits on the wall. */
function people(out: Stander[], kind: number, x: number, z: number, turn: number, luck: number, room: number) {
  const c = Math.cos(turn), s = Math.sin(turn), n = Math.floor(luck * 9973), add = (a: number, b: number, t: number, id: number, look = 0, from = 7, to = 22.5, size = 1) => out.push({ x: x + a * c + b * s, z: z - a * s + b * c, turn: turn + t, id: grown(id), look, size, from, to, beat: (n % 97) * .13 + a }), man = 5 * (n % 180) + MAN, wife = 5 * (n % 170) + WIFE
  if (kind >= K.veg && kind <= K.coconut) {
    if (kind === K.cobbler) { add(-.15, -.1, 0, man, 1, 8, 20); if (n % 3 === 0) add(.1, .85, Math.PI, man + 35, 0, 9, 19); return } if (kind === K.cloth) { add(.75, -.3, -.2, n % 2 ? man : wife, 1, 7.5, 21); if (n % 3) add(-.5, 1, Math.PI, wife + 45, 0, 8, 20.5); return } if (kind === K.tailor) { add(0, -.6, 0, man, 1, 9, 20); return } if (kind === K.news) { add(.95, -.1, -.3, man, 1, 5.5, 13); if (n % 2) add(-.4, 1.05, Math.PI, man + 65, 0, 6, 11); return }
    const night = kind === K.snack || kind === K.chai || kind === K.paan || kind === K.chaat ? 23.6 : 21.5; add(kind === K.paan ? 0 : .1, kind === K.paan ? -.02 : -.82, 0, kind === K.flowers && n % 2 ? wife : man, kind === K.paan ? 1 : 0, 6.5, night)
    if (room > 3.2) { const m = n % 4; for (let i = 0; i < m; i++) add((i - (m - 1) / 2) * .7, 1.12 + (i % 2) * .22, Math.PI + ((n >> i) % 5 - 2) * .16, kind === K.veg || kind === K.flowers || kind === K.fruit ? (i % 3 ? man : wife) + 15 * (i + 1) : (i % 2 ? wife : man) + 15 * (i + 1), 0, 7.2 + i * 1.4, night - i * .8); if (kind === K.chai) { add(-1.15, .3, 1.2, man + 95, 1, 7, 22); if (n % 2) add(1.15, .3, -1.3, man + 110, 1, 8, 21) } } return
  }
  if (kind === K.bench) { if (n % 3) add(-.4, .02, 0, man, 1, 6.5, 21); if (n % 4 > 1) add(.35, .02, .1, wife, 1, 7, 20.5) } else if (kind === K.sit) add(0, 0, 0, n % 3 ? man : wife, 1, 7, 21.5); else if (kind === K.lean) add(0, 0, 0, man, 3, 8, 23); else if (kind === K.ring) { if (n % 3) add(0, .95, 0, man, 1, 6.5, 21); if (n % 2) add(.9, .2, 1.3, man + 25, 1, 16, 22) }
  else if (kind === K.talk) { const m = 2 + n % 3; for (let i = 0; i < m; i++) { const a = i / m * 6.283; add(Math.sin(a) * .55, Math.cos(a) * .55, a + Math.PI, (n % 5 === 0 ? wife : man) + 15 * i, 0, 7.5, 22.5) } }
}
/** Children go to school in the morning and come home at one or at half past five. */
export const schoolRun = () => { const h = hour(); return h > 6.6 && h < 8.1 || h > 12.3 && h < 13.6 || h > 16.8 && h < 18.1 }
