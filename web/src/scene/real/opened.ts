import * as THREE from 'three'
import type { Plan } from '../inside/shell'
import type { Room } from '../rooms'
import { deskFloors, floorsIn, storeys } from '../tall'
import { CASTS } from '../light'
import { rise } from './landmarks'
import { houseMat } from './materials'
import { siteMat, state, tiles, veil, type Tile } from './tiles'

// A house that one looks into from above stays where it stands. It is cut open over the floor that is shown, its other parts keep a roof at that height, and the houses close by are drawn lower where they would hide it. All of that is worked out once, when the door opens: afterwards it costs no more than the street did, and when the viewer leaves, everything is put back.
type House = Tile['houses'][number]
/** A house that is drawn lower than it is, and how high; `own`: the one that is open. */
type Low = { h: House; to: number; own: boolean }
/** Some rest above the wall of a room, in metres, and how fast the houses around may grow with their distance. */
const EDGE = 1.6, SLOPE = .85, FAR = 95
export const opened = {
  /** The city is to be seen around the open room. */ on: false,
  /** How high the floor lies that one looks at: the city goes down by that much, so that the room stays at zero. */ y: 0,
  /** The room that is open, its outline in the city, and how high the cut lies over its floor. */ room: '', ring: [] as number[], cut: 1.9, /** The hand-made building that it belongs to (stately.ts). */ mark: '',
  /** Goes up with every change. */ n: 0,
}
let areas: number[][] = [], box = [0, 0, 0, 0], own: House[] = [], ownAt: Tile | null = null
type Undo = () => void
let undo: Undo[] = [], made: { t: Tile; m: THREE.Mesh[] }[] = [], done = new WeakSet<object>(), lows = new WeakMap<Tile, { list: Low[]; grid: Map<number, Low[]> }>(), seen = -1

export const edgeOf = (r: ArrayLike<number>, x: number, z: number) => { let d = 1e9; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const bx = r[i] - r[j], bz = r[i + 1] - r[j + 1], t = Math.max(0, Math.min(1, ((x - r[j]) * bx + (z - r[j + 1]) * bz) / (bx * bx + bz * bz || 1))); d = Math.min(d, Math.hypot(x - r[j] - bx * t, z - r[j + 1] - bz * t)) } return d }
export const holds = (r: ArrayLike<number>, x: number, z: number) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on }
/** How high the floor of a room lies over the street. */
export function floorOf(r: Room): number {
  const n = r.level ?? r.floor; if (n <= 0) return 0; if (!r.hall) return n * 4.8 // the floors of a mall, as its open halls show them (inside/shell.ts)
  const h = r.hall.h, what = r.hall.what, all = what === 'home' ? storeys(h) : what === 'office' || what === 'hotel' ? deskFloors(h) : Math.max(floorsIn(h), r.tall ?? 1); return n * Math.max(2.8, Math.min(4.8, h / Math.max(1, all)))
}
/** Opens a house. The city follows in the next frames (`tend`). */
export function openUp(r: Room, plan: Plan, cut: number) {
  shut(); opened.room = r.id; opened.mark = r.mark ?? ''; opened.ring = plan.outline.map((v, i) => v + (i % 2 ? plan.z : plan.x)); opened.cut = cut; opened.y = rise(r.cx, r.cz) + floorOf(r) + .1; opened.n++; own = []; ownAt = null; seen = -1
  const xs = opened.ring.filter((_, i) => !(i % 2)), zs = opened.ring.filter((_, i) => i % 2); box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
  // where the floor is open: the rooms themselves; without a list of them the whole outline
  areas = pieces(plan.hall?.floors?.length ? plan.hall.floors.map(f => grown(f.slice(1), .13)) : r.kind === 'mall' ? plan.floors.map(f => grown(f.slice(1), .16)) : [plan.outline]).map(p => p.map((v, i) => v + (i % 2 ? plan.z : plan.x)))
}
/** How the rooms of a plan lie: the middle in the city, the way of their long side, and half the length and the width. */
export function lying(p: Plan): [number, number, number, number, number] {
  const F = p.hall?.floors?.length ? p.hall.floors.map(f => f.slice(1)) : [p.outline], P = F.flat(), big = p.hall?.floors?.length ? F.reduce((a, b) => area(b) > area(a) ? b : a) : p.outline; let L = 0, t = 0; for (let i = 0; i < big.length; i += 2) { const dx = big[(i + 2) % big.length] - big[i], dz = big[(i + 3) % big.length] - big[i + 1], l = Math.hypot(dx, dz); if (l > L) { L = l; t = Math.atan2(dx, dz) } }
  const span = (a: number) => { const s = Math.sin(a), c = Math.cos(a); let lo = 1e9, hi = -1e9; for (let i = 0; i < P.length; i += 2) { const v = P[i] * s + P[i + 1] * c; lo = Math.min(lo, v); hi = Math.max(hi, v) } return [lo, hi] }
  let u = span(t), v = span(t + Math.PI / 2); if (v[1] - v[0] > u[1] - u[0]) { t += Math.PI / 2; u = v; v = span(t + Math.PI / 2) } const a = (u[0] + u[1]) / 2, b = (v[0] + v[1]) / 2, s = Math.sin(t), c = Math.cos(t); return [a * s + b * c + p.x, a * c - b * s + p.z, t, (u[1] - u[0]) / 2, (v[1] - v[0]) / 2]
}
/** Puts the city back as it was. */
export function shut() {
  if (!opened.room) return; opened.room = ''; opened.on = false; opened.n++; for (const f of undo) f(); undo = []; for (const { t, m } of made) for (const o of m) { t.group.remove(o); if (o.material !== veil) o.geometry.dispose() } made = []; done = new WeakSet(); lows = new WeakMap(); state.version++
}
/** A rectangle a little larger on every side; anything else stays as it is. */
function grown(r: number[], by: number) { if (r.length !== 8) return r; const x = (r[0] + r[2] + r[4] + r[6]) / 4, z = (r[1] + r[3] + r[5] + r[7]) / 4, ux = r[2] - r[0], uz = r[3] - r[1], vx = r[6] - r[0], vz = r[7] - r[1], U = Math.hypot(ux, uz) || 1, V = Math.hypot(vx, vz) || 1; return r.map((v, i) => { const dx = r[i - i % 2] - x, dz = r[i - i % 2 + 1] - z, a = Math.sign(dx * ux + dz * uz), b = Math.sign(dx * vx + dz * vz); return v + by * (i % 2 ? a * uz / U + b * vz / V : a * ux / U + b * vx / V) }) }
/** An outline a little farther out, corner by corner. */
function wider(r: ArrayLike<number>, by: number) { let a = 0; const n = r.length, o: number[] = []; for (let i = 0, j = n - 2; i < n; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; const s = a > 0 ? by : -by; for (let i = 0; i < n; i += 2) { const p = (i + n - 2) % n, q = (i + 2) % n, ax = r[i] - r[p], az = r[i + 1] - r[p + 1], bx = r[q] - r[i], bz = r[q + 1] - r[i + 1], A = Math.hypot(ax, az) || 1, B = Math.hypot(bx, bz) || 1, nx = az / A + bz / B, nz = -ax / A - bx / B, k = Math.min(3, 2 / Math.max(.2, nx * nx + nz * nz)); o.push(r[i] + nx * s * k, r[i + 1] + nz * s * k) } return o }
/** Shapes with corners that go in, as pieces that have none. All of them turn the same way. */
export function pieces(list: number[][]): number[][] {
  const out: number[][] = [], round = (p: number[]) => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; if (a < 0) { const q: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) q.push(p[i], p[i + 1]); return q } return p }
  for (const r of list) { if (r.length === 8 || r.length === 6) { out.push(round(r)); continue } const v = Array.from({ length: r.length / 2 }, (_, i) => new THREE.Vector2(r[i * 2], r[i * 2 + 1])); for (const t of THREE.ShapeUtils.triangulateShape(v, [])) out.push(round(t.flatMap(i => [v[i].x, v[i].y]))) } return out
}
const area = (p: number[]) => { let a = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1]; return Math.abs(a) / 2 }
/** What of a shape without inner corners lies on one side of a line. */
function half(p: number[], ax: number, az: number, bx: number, bz: number, side: 1 | -1) {
  const o: number[] = [], f = (x: number, z: number) => ((bx - ax) * (z - az) - (bz - az) * (x - ax)) * side; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const a = f(p[j], p[j + 1]), b = f(p[i], p[i + 1]); if (a > 0 !== b > 0) { const k = a / (a - b); o.push(p[j] + (p[i] - p[j]) * k, p[j + 1] + (p[i + 1] - p[j + 1]) * k) } if (b > 0) o.push(p[i], p[i + 1]) } return o
}
/** What is left of some shapes when others are taken out of them. */
export function without(from: number[][], holes: number[][]) {
  let left = from; for (const h of holes) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < h.length; i += 2) { x0 = Math.min(x0, h[i]); x1 = Math.max(x1, h[i]); z0 = Math.min(z0, h[i + 1]); z1 = Math.max(z1, h[i + 1]) }
    left = left.flatMap(p => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); c = Math.min(c, p[i + 1]); d = Math.max(d, p[i + 1]) } if (a >= x1 || b <= x0 || c >= z1 || d <= z0) return [p]
      const out: number[][] = []; let rest = p; for (let i = 0, j = h.length - 2; i < h.length && rest.length > 4; j = i, i += 2) { const away = half(rest, h[j], h[j + 1], h[i], h[i + 1], -1); if (away.length > 4 && area(away) > .004) out.push(away); rest = half(rest, h[j], h[j + 1], h[i], h[i + 1], 1) } return out }) } return left
}
/** The houses of a tile that are drawn lower. */
function plan(t: Tile) {
  const old = lows.get(t); if (old) return old; const list: Low[] = [], grid = new Map<number, Low[]>(), R = opened.ring, top = opened.y + opened.cut, cx = (box[0] + box[2]) / 2, cz = (box[1] + box[3]) / 2, probes: [number, number][] = [[cx, cz]]; for (const a of areas) { let x = 0, z = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1] } probes.push([x / a.length * 2, z / a.length * 2]) }
  for (const h of t.houses) {
    const x0 = h.x0 + t.x, x1 = h.x1 + t.x, z0 = h.z0 + t.z, z1 = h.z1 + t.z; if (x0 > box[2] + FAR || x1 < box[0] - FAR || z0 > box[3] + FAR || z1 < box[1] - FAR) continue
    let mine = false, to = 1e9; if (x0 < box[2] + .5 && x1 > box[0] - .5 && z0 < box[3] + .5 && z1 > box[1] - .5) mine = probes.some(([x, z]) => holds(R, x, z) && holds(h.r, x - t.x, z - t.z)) || holds(R, (x0 + x1) / 2, (z0 + z1) / 2) && holds(h.r, (x0 + x1) / 2 - t.x, (z0 + z1) / 2 - t.z)
    if (mine) { own.push(h); ownAt = t; to = top } else { let d = 1e9; for (let i = 0; i < R.length; i += 2) { d = Math.min(d, edgeOf(h.r, R[i] - t.x, R[i + 1] - t.z)); if (holds(h.r, R[i] - t.x, R[i + 1] - t.z)) d = 0 } for (let i = 0; i < h.r.length; i += 2) d = Math.min(d, edgeOf(R, h.r[i] + t.x, h.r[i + 1] + t.z)); to = Math.max(2.6, top + EDGE + d * SLOPE); if (h.h <= to) continue }
    const q = { h, to, own: mine }; list.push(q); for (let a = Math.floor((h.x0 - 1.5) / 25); a <= Math.floor((h.x1 + 1.5) / 25); a++) for (let c = Math.floor((h.z0 - 1.5) / 25); c <= Math.floor((h.z1 + 1.5) / 25); c++) { const k = a * 1000 + c, l = grid.get(k); if (l) l.push(q); else grid.set(k, [q]) }
  }
  const out = { list, grid }; lows.set(t, out); return out
}
/** Which of the lower houses a point belongs to; `off`: how far outside its walls it may lie. */
function at(t: Tile, x: number, z: number, off = 1.2) { const l = plan(t).grid.get(Math.floor(x / 25) * 1000 + Math.floor(z / 25)); if (!l) return null; let best: Low | null = null, d = off; for (const q of l) { const e = holds(q.h.r, x, z) ? 0 : edgeOf(q.h.r, x, z); if (e < d || e === d && q.own) { d = e; best = q } if (!d) break } return best }
/** Is this spot of the city left out as long as the room is open? For all that stands many times over: trees, tanks, boards, fronts. x and z in the city, y over the ground, up: how high the thing itself is. */
export function hides(x: number, y: number, z: number, up = 0, wide = 0) {
  if (!opened.on || x < box[0] - FAR || x > box[2] + FAR || z < box[1] - FAR || z > box[3] + FAR) return false; const top = opened.y + opened.cut, d = holds(opened.ring, x, z) ? 0 : edgeOf(opened.ring, x, z); if (d < wide + .3 && y + up > top) return true
  if (y < .5 && up > 0) return y + up > top + EDGE + Math.max(0, d - wide) * SLOPE * 1.6 // a tree or a lamp in the street
  const t = tiles.get(Math.floor(x / 500) + '_' + Math.floor(z / 500)), q = t && at(t, x - t.x, z - t.z); return !!q && y > q.to - .4 && q.h.h > q.to
}
class Shape {
  p: number[] = []; n: number[] = []; u: number[] = []; k: number[] = []; c: number[] = []; i: number[] = []
  mesh(t: Tile, m: THREE.Material) {
    if (!this.i.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n), 4, true)); g.setAttribute('aU', new THREE.BufferAttribute(new Float32Array(this.u), 2)); g.setAttribute('aK', new THREE.BufferAttribute(new Uint8Array(this.k), 4)); if (this.c.length) g.setAttribute('aC', new THREE.BufferAttribute(new Int8Array(this.c), 4)); g.setIndex(this.i); g.computeBoundingSphere()
    const list = [new THREE.Mesh(g, m)]; if (m === houseMat) { const v = new THREE.Mesh(g, veil); v.renderOrder = -20; list.push(v) } for (const o of list) { o.matrixAutoUpdate = false; o.name = 'opened'; t.group.add(o); o.updateMatrixWorld(true) } list[0].castShadow = list[0].receiveShadow = true; list[0].layers.enable(CASTS); made.push({ t, m: list })
  }
}
type Attr = { array: ArrayLike<number> }
/** Takes some corners of a mesh over, cut off above `top`. */
function clip(S: Shape, g: THREE.BufferGeometry, tri: number[], top: number, push = 0) {
  const P = (g.attributes.position as Attr).array, N = (g.attributes.normal as Attr).array, U = (g.attributes.aU as Attr).array, K = (g.attributes.aK as Attr).array, C = (g.attributes.aC as Attr | undefined)?.array, o: { v: number; w: number; k: number }[] = []
  for (let i = 0; i < 3; i++) { const v = tri[i], w = tri[(i + 1) % 3], a = P[v * 3 + 1], b = P[w * 3 + 1]; if (a <= top) o.push({ v, w: v, k: 0 }); if (a <= top !== b <= top) o.push({ v, w, k: (top - a) / (b - a) }) } if (o.length < 3) return
  const from = S.p.length / 3; for (const { v, w, k } of o) { const L = (A: ArrayLike<number>, s: number, j: number) => A[v * s + j] + (A[w * s + j] - A[v * s + j]) * k; S.p.push(L(P, 3, 0) + N[v * 4] / 127 * push, L(P, 3, 1), L(P, 3, 2) + N[v * 4 + 2] / 127 * push); for (let j = 0; j < 4; j++) { S.n.push(N[v * 4 + j]); S.k.push(K[v * 4 + j]); if (C) S.c.push(C[v * 4 + j]) } S.u.push(L(U, 2, 0), L(U, 2, 1)) }
  for (let i = 2; i < o.length; i++) S.i.push(from, from + i - 1, from + i)
}
/** Leaves some triangles of a mesh out until the room is shut. */
function leave(g: THREE.BufferGeometry, out: number[]) {
  if (!out.length) return; const I = g.index!, a = I.array as Uint16Array, was = out.map(i => [a[i], a[i + 1], a[i + 2]]), send = () => { /* another change of this frame may still wait to be sent: its part stays in the list */ I.addUpdateRange(out[0], out[out.length - 1] + 3 - out[0]); I.needsUpdate = true }
  for (const i of out) a[i + 1] = a[i + 2] = a[i]; send(); undo.push(() => { out.forEach((i, n) => { [a[i], a[i + 1], a[i + 2]] = was[n] }); send() })
}
/** The houses of one mesh. Each is known by its middle and its number of luck, which all of its corners carry. */
function houses(t: Tile, m: THREE.Mesh) {
  const g = m.geometry, I = g.index!.array, K = (g.attributes.aK as Attr).array, C = (g.attributes.aC as Attr).array, P = (g.attributes.position as Attr).array, S = new Shape(), out: number[] = [], L = plan(t).list.filter(q => q.h.sort < 6).map(q => { const r = q.h.r, n = r.length / 2; let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i] / n; z += r[i + 1] / n } return { q, a: Math.round(x / 2), b: Math.round(z / 2) } }); if (!L.length) return
  let key = -1, now: Low | null = null, map = new Map<number, number>()
  for (let i = 0; i < I.length; i += 3) {
    const v = I[i], k = K[v * 4 + 1] * 65536 + (C[v * 4] + 128) * 256 + C[v * 4 + 1] + 128; if (k !== key) { key = k; map = new Map(); now = L.find(({ q, a, b }) => q.h.seed === K[v * 4 + 1] && Math.abs(a - C[v * 4]) < 2 && Math.abs(b - C[v * 4 + 1]) < 2)?.q ?? null } if (!now) continue
    const { h, to, own } = now, tri = [I[i], I[i + 1], I[i + 2]]; out.push(i); if (own) { if (K[v * 4] < 32) clip(S, g, tri, to, .14); continue }
    const less = h.h - to; for (const w of tri) { let n = map.get(w); if (n === undefined) { map.set(w, n = S.p.length / 3); const y = P[w * 3 + 1], U = (g.attributes.aU as Attr).array, wall = K[w * 4] < 32; S.p.push(P[w * 3], y > 0 ? y - less : 0, P[w * 3 + 2]); for (let j = 0; j < 4; j++) { S.n.push((g.attributes.normal as Attr).array[w * 4 + j]); S.k.push(j === 2 ? Math.min(255, to) : K[w * 4 + j]); S.c.push(C[w * 4 + j]) } S.u.push(U[w * 2], wall && U[w * 2 + 1] > 0 ? to : U[w * 2 + 1]) } S.i.push(n) }
  }
  leave(g, out); S.mesh(t, houseMat)
}
/** Temples, malls, houses that are being built, and all that hangs on walls or stands on roofs. */
function parts(t: Tile, m: THREE.Mesh) {
  const g = m.geometry, I = g.index!.array, P = (g.attributes.position as Attr).array, S = new Shape(), out: number[] = []; if (!plan(t).list.length) return; const x0 = box[0] - t.x - FAR, x1 = box[2] - t.x + FAR, z0 = box[1] - t.z - FAR, z1 = box[3] - t.z + FAR, low = opened.y - .25, R = opened.ring
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, y = Math.max(P[a + 1], P[b + 1], P[c + 1]); if (y < 1.2 && y < low || P[a] < x0 || P[a] > x1 || P[a + 2] < z0 || P[a + 2] > z1) continue
    const x = (P[a] + P[b] + P[c]) / 3, z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3, q = at(t, x, z, 1.6); if (!q || y <= q.to && !(q.own && y > low)) continue
    if (q.own) { const flat = Math.max(P[a + 1], P[b + 1], P[c + 1]) - Math.min(P[a + 1], P[b + 1], P[c + 1]) < .4; if (flat && holds(R, x + t.x, z + t.z) && y > low) { out.push(i); continue } if (y <= q.to) continue } out.push(i); clip(S, g, [I[i], I[i + 1], I[i + 2]], q.to)
  }
  leave(g, out); S.mesh(t, siteMat)
}
/** The roof over the parts of a house that are not shown, and over temples and malls that are drawn lower. */
function roofs(t: Tile) {
  const S = new Shape(), holes = areas.map(p => p.map((v, i) => v - (i % 2 ? t.z : t.x)))
  for (const { h, to, own } of plan(t).list) {
    if (!own && h.sort < 6) continue; const ring = own ? wider(h.r, .15) : Array.from(h.r), all = pieces([ring]), left = own ? without(all, holes) : all, y = own ? to - .02 : to, r = Math.max(h.x1 - h.x0, h.z1 - h.z0) / 2, near = (v: number) => Math.max(-127, Math.min(127, Math.round(v / 2)))
    for (const p of left) { const from = S.p.length / 3; for (let i = 0; i < p.length; i += 2) { S.p.push(p[i], y, p[i + 1]); S.n.push(0, 127, 0, 0); S.u.push(p[i], p[i + 1]); S.k.push((h.sort > 5 ? 3 : h.sort) | 32, h.seed, Math.min(255, to), 0); S.c.push(near((h.x0 + h.x1) / 2), near((h.z0 + h.z1) / 2), near(r), 0) } for (let i = 2; i < p.length / 2; i++) S.i.push(from, from + i, from + i - 1) }
  }
  S.mesh(t, houseMat)
}
/** Any other shape that stands over the open house, such as the roof of a station or a building that has a model of its own: what is higher than the cut goes. */
function carve(m: THREE.Mesh) {
  const g = m.geometry, p = g.attributes.position as THREE.BufferAttribute | undefined; if (!p || (m as unknown as THREE.InstancedMesh).isInstancedMesh || !g.index && p.count > 3e5) return; const M = m.matrixWorld, v = new THREE.Vector3(), s = g.boundingSphere ?? (g.computeBoundingSphere(), g.boundingSphere!), c = v.copy(s.center).applyMatrix4(M), off = root(m), k = M.getMaxScaleOnAxis() * s.radius
  if (c.x - off.x + k < box[0] - 1 || c.x - off.x - k > box[2] + 1 || c.z - off.z + k < box[1] - 1 || c.z - off.z - k > box[3] + 1) return
  const made_ = !g.index; if (made_) g.setIndex(Array.from({ length: p.count }, (_, i) => i)); const I = g.index!.array, out: number[] = [], top = opened.y + opened.cut, e = M.elements, X = (i: number) => e[0] * p.getX(i) + e[4] * p.getY(i) + e[8] * p.getZ(i) + e[12] - off.x, Y = (i: number) => e[1] * p.getX(i) + e[5] * p.getY(i) + e[9] * p.getZ(i) + e[13] - off.y, Z = (i: number) => e[2] * p.getX(i) + e[6] * p.getY(i) + e[10] * p.getZ(i) + e[14] - off.z
  for (let i = 0; i < I.length; i += 3) { const y = Math.max(Y(I[i]), Y(I[i + 1]), Y(I[i + 2])); if (y <= opened.y - .2) continue; const x = (X(I[i]) + X(I[i + 1]) + X(I[i + 2])) / 3, z = (Z(I[i]) + Z(I[i + 1]) + Z(I[i + 2])) / 3; if (x < box[0] - 1 || x > box[2] + 1 || z < box[1] - 1 || z > box[3] + 1) continue; const deep = holds(opened.ring, x, z), d = edgeOf(opened.ring, x, z); if (deep && d > .4 || y > top && (deep || d < .9)) out.push(i) }
  leave(g, out); if (made_) undo.push(() => { g.setIndex(null) })
}
/** A famous building of its own model, when one of its rooms is open: all of it is cut off at the height of the room, so that no wing and no arcade stands before it. */
function trim(m: THREE.Mesh) {
  const g = m.geometry, p = g.attributes.position as THREE.BufferAttribute; if ((m as unknown as THREE.InstancedMesh).isInstancedMesh || !p) return; const made_ = !g.index; if (made_) g.setIndex(Array.from({ length: p.count }, (_, i) => i))
  const I = g.index!.array, off = root(m), e = m.matrixWorld.elements, top = opened.y + opened.cut - .02, Y = (i: number) => e[1] * p.getX(i) + e[5] * p.getY(i) + e[9] * p.getZ(i) + e[13] - off.y, out: number[] = [], names = Object.keys(g.attributes), into = names.map(() => [] as number[]), put = (v: number, w: number, k: number) => names.forEach((n, j) => { const a = g.attributes[n] as THREE.BufferAttribute; for (let c = 0; c < a.itemSize; c++) { const x = a.getComponent(v, c); into[j].push(x + (a.getComponent(w, c) - x) * k) } })
  for (let i = 0; i < I.length; i += 3) { const y = [Y(I[i]), Y(I[i + 1]), Y(I[i + 2])]; if (Math.max(...y) <= top) continue; out.push(i); if (Math.min(...y) >= top) continue; const o: [number, number, number][] = []; for (let j = 0; j < 3; j++) { const v = I[i + j], w = I[i + (j + 1) % 3], a = y[j], b = y[(j + 1) % 3]; if (a <= top) o.push([v, v, 0]); if (a <= top !== b <= top) o.push([v, w, (top - a) / (b - a)]) } for (let n = 2; n < o.length; n++) for (const q of [o[0], o[n - 1], o[n]]) put(...q) }
  leave(g, out); if (made_) undo.push(() => { g.setIndex(null) }); if (!into[0].length) return
  const c = new THREE.BufferGeometry(); names.forEach((n, j) => { const a = g.attributes[n] as THREE.BufferAttribute, K = a.array.constructor as Float32ArrayConstructor, t = new THREE.BufferAttribute(new K(into[j].length), a.itemSize, a.normalized); into[j].forEach((v, i) => t.setComponent(Math.floor(i / a.itemSize), i % a.itemSize, v)); c.setAttribute(n, t) }); c.computeBoundingSphere(); const o = new THREE.Mesh(c, m.material); o.name = 'opened'; o.matrixAutoUpdate = false; o.matrix.copy(m.matrix); o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; const home = m.parent!; done.add(o); home.add(o); o.updateMatrixWorld(true); undo.push(() => { home.remove(o); c.dispose() })
}
/** Where the zero of the city lies in the drawn world now. */
const zero = new THREE.Vector3(); let city: THREE.Object3D | null = null
const root = (_: THREE.Object3D) => zero.setFromMatrixPosition(city!.matrixWorld)
/** Works on what has come since the last frame. `others`: groups with models of their own. True when something was changed. */
export function tend(base: THREE.Object3D, others: THREE.Object3D[]) {
  if (!opened.on || seen === state.version) return false; seen = state.version; city = base; let any = false
  for (const t of tiles.values()) { if (t.x - 250 > box[2] + FAR || t.x + 250 < box[0] - FAR || t.z - 250 > box[3] + FAR || t.z + 250 < box[1] - FAR) continue; for (const o of [...t.group.children] as THREE.Mesh[]) { if (done.has(o) || o.name === 'opened') continue; if (o.material === houseMat) houses(t, o); else if (o.material === siteMat) parts(t, o); else if (o.material === veil) { done.add(o); continue } done.add(o); any = true } if (!done.has(t)) { done.add(t); roofs(t); any = true } }
  const all: THREE.Mesh[] = []; for (const g of others) g.traverse(o => { if ((o as THREE.Mesh).isMesh && !done.has(o)) all.push(o as THREE.Mesh) }); for (const o of all) { done.add(o); if (opened.mark && o.parent?.name === 'mark ' + opened.mark) trim(o); else carve(o); any = true } return any
}
/** The houses that are open now, for whoever tests. */
export const open_ = () => ({ own, at: ownAt, areas, box, made })
