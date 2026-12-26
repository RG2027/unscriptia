import * as THREE from 'three'
import type { Layout } from '../../net'
import type { Built, Shape } from './tile.worker'
import { deckMat, houseMat, landMat, pathMat, roadMat, stoneMat, waterMat } from './materials'

// The tiles of the real map around the viewer: asked for, unpacked in a worker, put on the graphics chip a little at a time, and thrown away again.
export type Edge = { c: number; one: boolean; lift: boolean; w: number; L: number; za: number; zb: number; p: Float32Array; y: Float32Array | null; s: Float32Array; a: Node; b: Node; tile: string }
export type Node = { key: string; x: number; z: number; e: Edge[] }
export type Post = { x: number; z: number; face: number; nx: number; nz: number; cx: number; cz: number; w: number }
export type Board = { x: number; y: number; z: number; face: number; w: number; kind: number; name: string }
type House = { h: number; x0: number; z0: number; x1: number; z1: number; r: Float32Array }
export type Tile = { key: string; x: number; z: number; group: THREE.Group; edges: Edge[]; posts: Post[]; boards: Board[]; houses: House[]; grid: Map<number, House[]>; points: Float32Array[]; tanks: Float32Array; rooms: Float32Array }

export const tiles = new Map<string, Tile>(), nodes = new Map<string, Node>()
/** Goes up whenever tiles come or go, so that whoever uses them knows when to look again. */
export const state = { version: 0, waiting: 0 }
const root = new THREE.Group(); export const tileRoot = root
let worker: Worker | null = null, have: Set<string> | null = null
const asked = new Map<string, number>(), ready: { key: string; tile: Built }[] = [], failed = new Map<string, number>()
let queue: (() => void)[] = []

function geometry(s: Shape, uv: number, box?: [number, number]) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.n, 4, true)); g.setAttribute('aU', new THREE.BufferAttribute(s.u, uv)); g.setAttribute('aK', new THREE.BufferAttribute(s.k, 4)); g.setIndex(new THREE.BufferAttribute(s.i, 1))
  void box; g.computeBoundingSphere(); return g
}
function mesh(t: Tile, s: Shape, uv: number, m: THREE.Material, order: number, cast = false) {
  if (!s.i.length) return
  const o = new THREE.Mesh(geometry(s, uv), m); o.renderOrder = order; o.castShadow = cast; o.receiveShadow = true; o.matrixAutoUpdate = false; t.group.add(o)
}
const node = (x: number, z: number) => { const key = Math.round(x * 20) + ',' + Math.round(z * 20); let n = nodes.get(key); if (!n) nodes.set(key, n = { key, x, z, e: [] }); return n }
const CELL = 25
/** Makes one tile part of the world. The heavy meshes follow one by one in the next frames. */
function add(key: string, b: Built) {
  const [ix, iz] = key.split('_').map(Number), X = ix * 500 + 250, Z = iz * 500 + 250, t: Tile = { key, x: X, z: Z, group: new THREE.Group(), edges: [], posts: [], boards: [], houses: [], grid: new Map(), points: b.points, tanks: b.tanks, rooms: b.rooms }
  t.group.position.set(X, 0, Z); root.add(t.group); tiles.set(key, t)
  for (let i = 0, d = b.edges; i < d.length;) {
    const [c, f, w, L, za, zb, n, up] = d.subarray(i, i + 8); i += 8; const p = new Float32Array(n * 2), s = new Float32Array(n); for (let k = 0; k < n; k++) { p[k * 2] = d[i++]; p[k * 2 + 1] = d[i++]; if (k) s[k] = s[k - 1] + Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]) }
    const y = up ? d.slice(i, i + n) : null; if (up) i += n
    const e: Edge = { c, one: !!(f & 1), lift: !!up, w, L, za, zb, p, y, s, a: node(X + p[0], Z + p[1]), b: node(X + p[n * 2 - 2], Z + p[n * 2 - 1]), tile: key }; t.edges.push(e); e.a.e.push(e); if (e.b !== e.a) e.b.e.push(e)
  }
  for (let i = 0, d = b.posts; i < d.length; i += 8) t.posts.push({ x: X + d[i], z: Z + d[i + 1], face: d[i + 2], nx: X + d[i + 3], nz: Z + d[i + 4], cx: X + d[i + 5], cz: Z + d[i + 6], w: d[i + 7] })
  for (const q of b.boards) t.boards.push({ x: X + q[0], y: q[1], z: Z + q[2], face: q[3], w: q[4], kind: q[5], name: q[6] })
  for (let i = 0, d = b.solid; i < d.length;) { const n = d[i + 1], h: House = { h: d[i], x0: d[i + 2], z0: d[i + 3], x1: d[i + 4], z1: d[i + 5], r: d.subarray(i + 6, i + 6 + n * 2) }; i += 6 + n * 2; t.houses.push(h); for (let a = Math.floor(h.x0 / CELL); a <= Math.floor(h.x1 / CELL); a++) for (let c = Math.floor(h.z0 / CELL); c <= Math.floor(h.z1 / CELL); c++) { const k = a * 1000 + c, l = t.grid.get(k); if (l) l.push(h); else t.grid.set(k, [h]) } }
  const live = (f: () => void) => queue.push(() => { if (tiles.get(key) === t) f() })
  live(() => { mesh(t, b.land, 2, landMat, -9); mesh(t, b.water, 2, waterMat, -8); mesh(t, b.walk, 4, pathMat, -7); mesh(t, b.tar, 4, roadMat, -6) }); live(() => { mesh(t, b.deck, 4, deckMat, 0, true); mesh(t, b.extra, 2, stoneMat, 0, true) }); for (const w of b.walls) live(() => mesh(t, w, 2, houseMat, 0, true))
  live(() => { state.version++ }); state.version++
}
function drop(t: Tile) {
  tiles.delete(t.key); root.remove(t.group); t.group.children.forEach(o => (o as THREE.Mesh).geometry.dispose())
  for (const e of t.edges) for (const n of [e.a, e.b]) { n.e = n.e.filter(q => q !== e); if (!n.e.length) nodes.delete(n.key) }
  state.version++
}
/** Called every frame. reach: how far around the viewer the city is loaded. */
export function stream(l: Layout, x: number, z: number, reach: number) {
  if (!worker) { worker = new Worker(new URL('./tile.worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = e => { asked.delete(e.data.key); if (e.data.error) failed.set(e.data.key, performance.now() + 6000); else ready.push(e.data) } }
  have ??= new Set(l.city.has.split(' '))
  const far = (k: string) => { const [a, b] = k.split('_').map(Number); return Math.hypot(Math.max(0, Math.abs(a * 500 + 250 - x) - 250), Math.max(0, Math.abs(b * 500 + 250 - z) - 250)) }
  for (const t of [...tiles.values()]) if (far(t.key) > reach + 260) drop(t)
  const want: [number, string][] = []; for (let a = Math.floor((x - reach) / 500); a <= Math.floor((x + reach) / 500); a++) for (let b = Math.floor((z - reach) / 500); b <= Math.floor((z + reach) / 500); b++) { const k = a + '_' + b; if (have.has(k) && !tiles.has(k) && !asked.has(k) && !ready.some(r => r.key === k) && (failed.get(k) ?? 0) < performance.now()) { const d = far(k); if (d < reach) want.push([d, k]) } }
  want.sort((p, q) => p[0] - q[0]); for (const [, k] of want) { if (asked.size >= 6) break; asked.set(k, performance.now()); worker.postMessage({ key: k, url: `${location.origin}/city/${l.city.v}/${k}.bin` }) }
  state.waiting = want.length + asked.size + ready.length + (queue.length ? 1 : 0)
  // Never more than a few milliseconds of work in one frame.
  const t0 = performance.now(); while (performance.now() - t0 < 4 && (queue.length || ready.length)) { if (queue.length) queue.shift()!(); else { const r = ready.shift()!; if (!tiles.has(r.key) && far(r.key) < reach + 260) add(r.key, r.tile) } }
}
export function clear() { for (const t of [...tiles.values()]) drop(t); queue = []; ready.length = 0 }
/** How many of the nearest tiles stand already: the place is shown when these do. */
export const stands = (l: Layout, x: number, z: number) => { have ??= new Set(l.city.has.split(' ')); const k = Math.floor(x / 500) + '_' + Math.floor(z / 500); return !have.has(k) || (tiles.has(k) && !queue.length) }

const near = (x: number, z: number) => tiles.get(Math.floor(x / 500) + '_' + Math.floor(z / 500))
/** How far one can see from a point towards another before a house is in the way. */
export function sight(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0), done = new Set<House>(); let best = len
  for (let i = 0, n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 8) + 1; i <= n; i++) {
    const k = i / n, x = x0 + (x1 - x0) * k, z = z0 + (z1 - z0) * k
    for (const t of new Set([near(x, z), near(x + 60, z), near(x - 60, z), near(x, z + 60), near(x, z - 60)])) {
      if (!t) continue; const cx = Math.floor((x - t.x) / CELL), cz = Math.floor((z - t.z) / CELL)
      for (const h of t.grid.get(cx * 1000 + cz) ?? []) {
        if (done.has(h)) continue; done.add(h); const ax = x0 - t.x, az = z0 - t.z, dx = x1 - x0, dz = z1 - z0, r = h.r, m = r.length
        for (let j = 0; j < m; j += 2) { const ex = r[(j + 2) % m] - r[j], ez = r[(j + 3) % m] - r[j + 1], D = dx * ez - dz * ex; if (Math.abs(D) < 1e-9) continue; const u = ((r[j] - ax) * ez - (r[j + 1] - az) * ex) / D, w = ((r[j] - ax) * dz - (r[j + 1] - az) * dx) / D; if (u > 0 && u < 1 && w >= 0 && w <= 1 && y0 + (y1 - y0) * u < h.h + .2) best = Math.min(best, u * len) }
      }
    }
  }
  return best
}
/** The roof above a point, or 0 in the open. */
export function roofAt(x: number, z: number) {
  const t = near(x, z); if (!t) return 0; const a = x - t.x, b = z - t.z; let top = 0
  for (const h of t.grid.get(Math.floor(a / CELL) * 1000 + Math.floor(b / CELL)) ?? []) { if (a < h.x0 || a > h.x1 || b < h.z0 || b > h.z1) continue; let on = false; const r = h.r; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > b !== r[j + 1] > b && a < (r[j] - r[i]) * (b - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; if (on) top = Math.max(top, h.h) }
  return top
}
/** A point on a road: x, z, height and direction from a to b. */
export function along(e: Edge, d: number, out: { x: number; z: number; y: number; dx: number; dz: number }) {
  const t = tiles.get(e.tile), s = e.s; let i = 1; while (i < s.length - 1 && s[i] < d) i++
  const L = s[i] - s[i - 1] || 1, k = Math.max(0, Math.min(1, (d - s[i - 1]) / L)), p = e.p, dx = p[i * 2] - p[i * 2 - 2], dz = p[i * 2 + 1] - p[i * 2 - 1]
  out.x = (t?.x ?? 0) + p[i * 2 - 2] + dx * k; out.z = (t?.z ?? 0) + p[i * 2 - 1] + dz * k; out.y = e.y ? e.y[i - 1] + (e.y[i] - e.y[i - 1]) * k : 0; out.dx = dx / L; out.dz = dz / L; return out
}
export const WALK = 24
/** Seconds since the traffic at this corner had to stop, 0 to 60: the same rule as on the server. People cross below WALK. */
export const signal = (x: number, z: number, t: number) => (((t + x * .37 + z * .61) % 60) + 60) % 60
