import { grab } from '../files'
import type { Layout } from '../net'

// The tiles of the real map, drawn flat. Each one is read once, painted to a small canvas of its own, and thrown away when others are needed.
// The format is written by tools/city/build.py; the 3D city reads it in scene/real/tile.worker.ts.
export const SIZE = 500, MOST = 60
const AT_ONCE = 4, PIXELS = 18e6
type Road = { c: number; w: number; lift: boolean; p: Path2D }
type Built = { houses: Map<number, Path2D>; lit: Path2D; shade: Path2D; roads: Road[] }
/** over: the roads and houses that reach out of the tile, some for a kilometre. The tiles below them, in `spill`, paint them too. */
type Shapes = Built & { ground: Map<number, Path2D>; trees: Path2D; over: Built; spill: Set<string> }
type Tile = { key: string; x: number; z: number; shapes: Shapes; stale: boolean; cv: HTMLCanvasElement | null; px: number; dark: boolean; used: number; queued: boolean }

type Paint = { land: string; ground: string[]; houses: string[]; lit: string; shade: string; edge: string; roads: string[]; path: string; line: string; tree: string }
/** ground: water, grass, wood, wetland, sand, pitch, paved, salt, dirt, homes, building site. houses: small, flats, tower, office, shed, public, temple, unfinished. roads: from the motorway down to the lane. */
export const DAY: Paint = {
  land: '#f3ebda', ground: ['#a5cfdf', '#cfe2b1', '#b5d29a', '#bcd6bd', '#f4e1b0', '#bfdd9f', '#e9e2d6', '#e3e8e6', '#e6d8bb', '#f1e4d0', '#e8d9c0'],
  houses: ['#e0c6a4', '#dcbc96', '#d3ab8a', '#c5c3d0', '#cfcac2', '#dfb9a8', '#ea9f5c', '#d9cdb8'], lit: '', shade: 'rgba(92, 66, 48, .2)', edge: '#d9c9ae',
  roads: ['#f6bf5e', '#fad98a', '#fff3cf', '#ffffff', '#ffffff', '#fffdf8'], path: '#e3cfae', line: '#d8c6a8', tree: 'rgba(112, 156, 84, .62)',
}
export const NIGHT: Paint = {
  land: '#262b46', ground: ['#141b38', '#24393f', '#1e343a', '#22363f', '#3d3a48', '#27423f', '#2e3250', '#2c3452', '#34324a', '#2c304c', '#33334c'],
  houses: ['#3f4262', '#43466a', '#4b4d76', '#4a5078', '#3c4060', '#4d4666', '#c98a4a', '#3a3d5a'], lit: '#e6b566', shade: 'rgba(8, 10, 26, .4)', edge: '#1c2038',
  roads: ['#d79a4c', '#b98a55', '#8f7a62', '#6f6a70', '#626274', '#585a70'], path: '#4c4e68', line: '#1c2038', tree: 'rgba(58, 98, 82, .6)',
}

export const tiles = new Map<string, Tile>()
const asked = new Set<string>(), failed = new Map<string, number>()
let have: Set<string> | null = null, jobs: { t: Tile; f: () => void }[] = [], timer = 0, turn = 0
/** version goes up whenever a tile looks different, so that the map knows when to draw again. */
export const state = { version: 0, asked: 0, most: 0, held: 0 }

function read(buf: ArrayBuffer, ix: number, iz: number): Shapes {
  const v = new DataView(buf); if (v.getUint32(0, true) !== 0x31435355) throw new Error('not a tile'); let o = 16
  const u8 = () => v.getUint8(o++), u16 = () => { o += 2; return v.getUint16(o - 2, true) }, i16 = () => { o += 2; return v.getInt16(o - 2, true) / 20 }, H = SIZE / 2
  const nB = v.getUint16(4, true), nR = v.getUint16(6, true), nG = v.getUint16(8, true), nP = v.getUint16(10, true), ring = (n: number) => { const r = new Array<number>(n * 2); for (let i = 0; i < n * 2; i++) r[i] = i16(); return r }
  const draw = (p: Path2D, r: number[], close: boolean, by = 0) => { for (let i = 0; i < r.length; i += 2) if (i) p.lineTo(r[i] + by, r[i + 1] - by); else p.moveTo(r[i] + by, r[i + 1] - by); if (close) p.closePath() }
  const of = (m: Map<number, Path2D>, k: number) => { let p = m.get(k); if (!p) m.set(k, p = new Path2D()); return p }, built = (): Built => ({ houses: new Map(), lit: new Path2D(), shade: new Path2D(), roads: [] })
  const s: Shapes = { ...built(), ground: new Map(), trees: new Path2D(), over: built(), spill: new Set() }
  /** Notes which other tiles a shape lies on, step by step along its sides. */
  const out = (r: number[], m: number) => { let far = false; for (let i = 0; i < r.length; i += 2) if (Math.abs(r[i]) + m > H || Math.abs(r[i + 1]) + m > H) { far = true; break } if (!far) return false; const put = (x: number, z: number) => { for (const [a, b] of [[x - m, z - m], [x + m, z - m], [x - m, z + m], [x + m, z + m]]) s.spill.add((ix + Math.floor(a / SIZE + .5)) + '_' + (iz + Math.floor(b / SIZE + .5))) }; put(r[0], r[1]); for (let i = 2; i < r.length; i += 2) { const dx = r[i] - r[i - 2], dz = r[i + 1] - r[i - 1], n = Math.ceil(Math.hypot(dx, dz) / 90); for (let k = 1; k <= n; k++) put(r[i - 2] + dx * k / n, r[i - 1] + dz * k / n) } return true }
  for (let i = 0; i < nB; i++) { const n = u8(), kh = u8(), hc = u8(), seed = u8(), h = hc > 100 ? 100 + (hc - 100) * 2 : hc, rings = [ring(n)]; for (let k = kh >> 4; k > 0; k--) rings.push(ring(u8())); const by = Math.min(16, 1 + h * .16); for (const t of out(rings[0], 0) || out(rings[0].map((q, j) => q + (j % 2 ? -by : by)), 0) ? [s, s.over] : [s]) { draw(t.shade, rings[0], true, by); for (const r of rings) { draw(of(t.houses, kh & 15), r, true); if (seed % 10 < 3) draw(t.lit, r, true) } } }
  for (let i = 0; i < nR; i++) { const c = u8(), f = u8(), w = u8() / 10, r = ring(u8()), lift = !!(f & 2); if (lift) o += r.length / 2; for (const t of out(r, w / 2 + 1) ? [s, s.over] : [s]) { let q = t.roads.find(a => a.c === c && a.lift === lift && Math.abs(a.w - w) < .5); if (!q) t.roads.push(q = { c, w, lift, p: new Path2D() }); draw(q.p, r, false) } }
  for (let i = 0; i < nG; i++) { const p = of(s.ground, u8()), n = u8(); for (let k = 0; k < n; k++) draw(p, ring(u16()), true) }
  for (let i = 0; i < nP; i++) { const k = u8(), size = 1.9 + u8() / 200, x = i16(), z = i16(); if (k < 2) { s.trees.moveTo(x + size, z); s.trees.arc(x, z, size, 0, 6.2832) } }
  s.spill.delete(ix + '_' + iz); return s
}
/** Paints a tile in small steps, so that a slow processor stays free for the visitor. The old picture stays until the new one is done. */
function paint(t: Tile, px: number, dark: boolean) {
  const cv = document.createElement('canvas'), k = px / SIZE, C = dark ? NIGHT : DAY, thin = 1 / k; cv.width = cv.height = px; const g = cv.getContext('2d', { alpha: false })!; t.queued = true; t.stale = false
  const step = (f: () => void) => jobs.push({ t, f }), from: [Built, number, number][] = [[t.shapes, 0, 0]]; for (const n of tiles.values()) if (n.shapes.spill.has(t.key)) from.push([n.shapes.over, n.x - t.x, n.z - t.z])
  const each = (f: (s: Built) => void) => { for (const [s, x, z] of from) { g.translate(x, z); f(s); g.translate(-x, -z) } }
  // Local x grows to the south and z to the west, so a tile is turned: north up, west left.
  step(() => { g.fillStyle = C.land; g.fillRect(0, 0, px, px); g.setTransform(0, k, -k, 0, px / 2, px / 2); g.lineJoin = g.lineCap = 'round'; for (const c of [9, 8, 7, 6, 10, 3, 1, 2, 5, 4, 0]) { const p = t.shapes.ground.get(c); if (p) { g.fillStyle = C.ground[c]; g.fill(p, 'evenodd') } } })
  // Lanes first, so that the great roads lie on top, and the edge of every road below all of them.
  const roads = from.flatMap(([s, x, z]) => s.roads.map(r => ({ r, x, z }))).sort((a, b) => b.r.c - a.r.c || a.r.w - b.r.w)
  const road = ({ r, x, z }: typeof roads[number], casing: boolean) => { const small = r.c > 5, w = small ? Math.max(1.4, r.w * .6) : r.w; if (small && k < .8 || casing && (small || k < .8)) return; g.strokeStyle = casing ? C.line : small ? C.path : C.roads[r.c]; g.lineWidth = casing ? w + 2.2 * Math.max(.7, thin) : Math.max(w, thin * (r.c < 2 ? 2 : 1)); g.translate(x, z); g.stroke(r.p); g.translate(-x, -z) }
  const low = roads.filter(q => !q.r.lift), high = roads.filter(q => q.r.lift); step(() => low.forEach(q => road(q, true))); step(() => low.forEach(q => road(q, false)))
  if (k >= 1) step(() => { g.fillStyle = C.shade; each(s => g.fill(s.shade)) }); step(() => each(s => { for (const [c, p] of s.houses) { g.fillStyle = C.houses[c] ?? C.houses[0]; g.fill(p, 'evenodd') } if (dark) { g.fillStyle = C.lit; g.globalAlpha = k < 1 ? .6 : .8; g.fill(s.lit, 'evenodd'); g.globalAlpha = 1 } }))
  step(() => { if (k >= 1) { g.fillStyle = C.tree; g.fill(t.shapes.trees) } high.forEach(q => road(q, true)); high.forEach(q => road(q, false)); t.cv = cv; t.px = px; t.dark = dark; t.queued = false; state.version++ })
  work()
}
function work() { if (!timer) timer = window.setTimeout(() => { timer = 0; if (document.hidden) return; const t0 = performance.now(); while (jobs.length && performance.now() - t0 < 5) jobs.shift()!.f(); if (jobs.length) work() }, 12) }
/** How sharp a tile must be at this many pixels for a metre. */
const sharp = (k: number) => (k < .62 ? 256 : k < 1.4 ? 512 : k < 3 ? 1024 : 1536)
function drop(t: Tile) { tiles.delete(t.key); jobs = jobs.filter(j => j.t !== t) }

/** The tiles in a part of the map with an edge of m metres around it, and whether they cover all of it. Asks for what is missing in the part itself, a few at a time, but for nothing when it is so big that it needs too many. k: pixels of the screen for a metre. */
export function visible(l: Layout, x0: number, x1: number, z0: number, z1: number, m: number, k: number, dark: boolean, calm: boolean): { list: Tile[]; all: boolean; near: boolean } {
  const a0 = Math.floor(x0 / SIZE), a1 = Math.floor(x1 / SIZE), b0 = Math.floor(z0 / SIZE), b1 = Math.floor(z1 / SIZE), none = { list: [], all: false, near: false }
  if ((a1 - a0 + 1) * (b1 - b0 + 1) > MOST) return none
  have ??= new Set(l.city.has.split(' ')); turn++
  const list: Tile[] = [], want: [number, string][] = [], px = sharp(k), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; let all = true
  for (let a = Math.floor((x0 - m) / SIZE); a <= Math.floor((x1 + m) / SIZE); a++) for (let b = Math.floor((z0 - m) / SIZE); b <= Math.floor((z1 + m) / SIZE); b++) {
    const key = a + '_' + b, seen = a >= a0 && a <= a1 && b >= b0 && b <= b1, t = tiles.get(key); if (!have.has(key)) { all = false; continue }
    if (t) { if (seen) t.used = turn; if (t.cv) list.push(t); else all = false; if (seen && calm && !t.queued && (t.px !== px || t.dark !== dark || t.stale && !asked.size)) paint(t, px, dark) } else { all = false; if (seen && !asked.has(key) && (failed.get(key) ?? 0) < performance.now()) want.push([Math.hypot((a + .5) * SIZE - mx, (b + .5) * SIZE - mz), key]) }
  }
  if (calm) for (const [, key] of want.sort((p, q) => p[0] - q[0])) {
    if (asked.size >= AT_ONCE) break; asked.add(key); state.asked++; state.most = Math.max(state.most, asked.size)
    grab(`/city/${l.city.v}/${key}.bin`).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer() }).then(b => {
      const [a, c] = key.split('_').map(Number), t: Tile = { key, x: a * SIZE, z: c * SIZE, shapes: read(b, a, c), stale: false, cv: null, px: 0, dark, used: turn, queued: false }; tiles.set(key, t); for (const k of t.shapes.spill) { const n = tiles.get(k); if (n) n.stale = true } room(); paint(t, px, dark)
    }).catch(() => { failed.set(key, performance.now() + 8000) }).finally(() => { asked.delete(key); state.version++ })
  }
  return { list, all, near: true }
}
/** Keeps the memory small: what was not seen for longest goes first. */
function room() {
  const old = [...tiles.values()].sort((a, b) => a.used - b.used); let sum = old.reduce((s, t) => s + t.px * t.px, 0)
  for (const t of old) { if (tiles.size <= MOST && sum <= PIXELS) break; if (t.used === turn && tiles.size <= MOST) break; sum -= t.px * t.px; drop(t) }
  state.held = tiles.size
}
/** True while tiles are on their way or being painted. */
export const waiting = () => asked.size > 0 || jobs.length > 0
/** Goes on with the painting after the page was hidden. */
export const wake = () => { if (jobs.length) work() }
