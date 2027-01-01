import { away } from '../../files'
import { CLUBS } from '../clubdata'
import { CRAFTS } from '../craftdata'
import * as THREE from 'three'
import type { Layout } from '../../net'
import type { Built, Shape } from './tile.worker'
import { gate } from '../gate'
import { toss } from './arrive'
import { uNight, uTime } from '../geo'
import { COURT_LINES } from './courtpaint'
import { COURT_PAINT } from './courts'
import { FLAG_MOVES, FLAG_PAINT } from './flag'
import { CASTS, MIRRORED, share } from '../light'
import { booked } from '../booking'
import { cuts, rise } from './landmarks'
import { lines, metroHalts } from '../rails'
import { metroIn } from './viaduct'
import { HOLY } from './spots'
import { layers, NAMED } from './photos'
import { deckMat, houseMat, landMat, pathMat, roadMat, stoneMat, waterMat } from './materials'

// The tiles of the real map around the viewer: asked for, unpacked in a worker, put on the graphics chip a little at a time, and thrown away again.
export type Edge = { c: number; one: boolean; lift: boolean; w: number; L: number; za: number; zb: number; p: Float32Array; y: Float32Array | null; s: Float32Array; a: Node; b: Node; tile: string }
export type Node = { key: string; x: number; z: number; e: Edge[] }
export type Post = { x: number; z: number; face: number; nx: number; nz: number; cx: number; cz: number; w: number }
export type Board = { x: number; y: number; z: number; face: number; w: number; kind: number; name: string; /** Which board of its tile it is, counted before any is left out. */ i?: number }
type House = { /** Its kind as in the tiles (docs/MAP.md) and its number of luck. */ sort: number; seed: number; /** The wall with the front door and its window column, from 1; 0 where none is painted. */ wall: number; col: number; h: number; x0: number; z0: number; x1: number; z1: number; r: Float32Array; /** Of a house round a courtyard: what it is, and the corners of the courtyard. */ core?: { sort: number; r: Float32Array } }
export type Tile = { key: string; x: number; z: number; group: THREE.Group; edges: Edge[]; posts: Post[]; boards: Board[]; houses: House[]; /** Bridges and ramps. */ lifts: { e: Edge; x0: number; x1: number; z0: number; z1: number }[]; grid: Map<number, House[]>; points: Float32Array[]; tanks: Float32Array; rooms: Float32Array; /** What stands along the roads (kerb.ts), and the same without what is in the way of a station or a track, once that is known. */ along: Float32Array; clear?: Float32Array; /** Which tiles next to it were there when `clear` was last looked through. */ round?: number; /** How many of the trees and palms are from the map; the others were added along the roads. */ own: number[]; yard?: THREE.Mesh }

/** Concrete, bricks, nets, tin sheets and steel of buildings that are not finished. The kinds are in sites.ts. Openings are cut out, so a net is two triangles. */
export const siteMat = new THREE.MeshStandardMaterial({ roughness: .95, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide })
siteMat.onBeforeCompile = (s, r) => {
  share(s); s.uniforms.uNight = uNight; s.uniforms.uTime = uTime; s.uniforms.tWall = layers(r, 'wall'); s.vertexShader = 'attribute vec2 aU; attribute vec4 aK; varying vec2 vU; varying vec4 vK; varying vec3 vP; uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vU = aU; vK = aK; vP = position;').replace('#include <project_vertex>', FLAG_MOVES)
  s.fragmentShader = NAMED + FLAG_PAINT + COURT_LINES + `uniform float uNight, uTime; uniform sampler2DArray tWall; varying vec2 vU; varying vec4 vK; varying vec3 vP; float gLamp = 0.; vec3 gGlow = vec3(0.);
    float dice(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float mild(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y); }
    float bar(float x, float step_, float w) { float d = abs(fract(x / step_ + .5) - .5) * step_, a = fwidth(x) * .7; return 1. - smoothstep(w, w + a, d); }\n` + s.fragmentShader.replace('#include <color_fragment>', `vec3 c = vK.rgb / 255.; int f = int(vK.w + .5); float wide = max(fwidth(vU.x), fwidth(vU.y)), n = mild(vP.xz * .6 + vP.y * .9); vec2 pg = vU / (f == 1 ? 2.6 : 2.4); vec3 pic = texture(tWall, vec3(pg, f == 1 ? W_BRICK : f == 3 ? W_SHEET : W_CONCRETE)).rgb * 2.; float fine = 1. - smoothstep(.02, .12, wide);
    if (f == 0) { c *= (.84 + .28 * n) * mix(vec3(1.), pic, .9); }
    else if (f == 1) { c *= pic * (.86 + .2 * n);
      vec2 w = vec2(abs(vU.x - 2.), vU.y); if (w.x < .8 && w.y > .95 && w.y < 2.25) discard; if (w.x < .95 && w.y > .8 && w.y < 2.4) c = vec3(.66, .63, .57); }
    else if (f == 2) { float fold = mild(vec2(vU.x * .5 + sin(vU.y * .3) * .6, vU.y * .22)), seam = max(bar(vU.x, 3.2, .04), bar(vU.y, 4., .05)); if (dice(floor(vU * vec2(9., 9.))) > .82 && wide < .16) discard; if (mild(vU * .34 + 5.) > .83) discard; c *= .66 + .62 * fold; c = mix(c, c * .6, seam); }
    else if (f == 3) { c *= pic; c = mix(c, vec3(.45, .3, .2), smoothstep(.72, .9, mild(vU * vec2(.9, 1.6) + vP.xz * .1)) * .5); c *= mix(.82, 1.06, dice(vec2(floor(vU.x / 1.05), vK.x + floor(vP.x * .17)))); }
    else if (f == 4) { vec2 q = vec2(fract(vU.x / 1.7) , fract(vU.y / 1.7)); float x = min(abs(q.x - q.y), abs(q.x + q.y - 1.)) , e = min(min(q.x, 1. - q.x), min(q.y, 1. - q.y)); if (wide < .7) { if (min(x * .7, e) > .06 + wide * .3) discard; } else c *= .8; }
    else if (f == 5) { float p = max(bar(vU.x, 1.7, .05), max(bar(vU.y, 1.75, .045), bar(vU.x + vU.y, 10., .05) )); if (p < .5) { if (wide < .5 || dice(gl_FragCoord.xy) > .12) discard; } c *= .8 + .4 * mild(vU * 3.); }
    else if (f == 6) gLamp = 1.;
    else if (f == 16) { c = tiranga(vU, uTime, vK.x); gGlow = c * .42; } // a flag that flies at night is lit
    else if (f == 7) { if (bar(vU.x + .1, .13, .016 + wide * .25) < .5) discard; }
    else if (f == 9) { vec2 q = vU / vec2(1.6, 2.1), i = floor(q); float line = max(bar(vU.x, 1.6, .045), max(bar(vU.y, 2.1, .06), bar(vU.y, 4.2, .16))), up = clamp(vP.y / 26., 0., 1.); vec3 sky = mix(c * .62, vec3(.66, .77, .84), up * .5 + .22 * mild(vec2(vP.x + vP.z, vP.y) * .13)); sky *= .84 + .3 * dice(i) * fine; c = mix(sky, vec3(.74, .75, .74), line * .7); float on = step(.24, dice(floor(vec2(vU.x / 4.8, vU.y / 4.2)) + 3.)); gGlow = mix(vec3(1., .82, .56), vec3(.8, .92, 1.), step(.8, dice(floor(vU / 9.)))) * on * (1. - line) * (.3 + .32 * dice(i + 7.)); }
    else if (f == 10) { vec2 q = vec2((fract(vU.x / 3.1) - .5) * 3.1, mod(vU.y, 4.3) - 1.); float hw = .62, top = 1.7, d = q.y < top ? abs(q.x) - hw : length(vec2(q.x, (q.y - top) * .8)) - hw, a = max(wide * .7, .01); c *= .88 + .16 * n; float frame = 1. - smoothstep(.16 - a, .16 + a, abs(d - .08) + .08), hole = (1. - smoothstep(-a, a, d)) * step(0., q.y) * step(q.y, top + .85); float low = step(-.1, q.y); c = mix(c, c * .72 + .1, frame * low * .8); float on = step(.35, dice(floor(vec2(vU.x / 3.1, vU.y / 4.3)) + 2.)); c = mix(c, vec3(.2, .22, .24), hole * .92); gGlow = vec3(1., .72, .38) * hole * on * .55 + c * .16 * (1. - hole); }
    else if (f == 11) { vec2 e = vU; vec3 a2 = c.gbr, b2 = vec3(1.) - c * .7; float w1 = sin(e.x * .9 + 2. * sin(e.y * .5 + c.r * 9.)) , w2 = length(e - vec2(4.5 + 1.6 * sin(c.g * 20.), 3.6)) - 1.9; vec3 pic = mix(c * 1.1, a2, smoothstep(-.1, .1, w1 + (e.y - 3.4) * .5)); pic = mix(pic, b2, 1. - smoothstep(0., .12, w2)); float rim = min(min(e.x, 9. - e.x), e.y); pic = mix(vec3(.9), pic, smoothstep(.16, .22, rim)); c = pic; gGlow = pic * .55; }
    else if (f == 12) { float j = max(bar(vU.x, 3.2, .025), bar(vU.y, 1.5, .025)); c *= .93 + .1 * dice(floor(vU / vec2(3.2, 1.5))) * fine + .05 * n; c *= 1. - .3 * j * fine; gGlow = c * .05; }
    else if (f == 13) { float s1 = mild(vP.xz * 3.1 + vP.y * 2.), s2 = dice(floor(vP.xz * 7. + vP.y * 5.)); bool bed = c.r > c.g * 1.02 || c.b > .7; vec3 leaf = vec3(.24, .36, .17); c = bed ? mix(leaf, c, step(.42, mix(.6, s2, 1. - smoothstep(.05, .3, wide)))) : c; c *= .62 + .6 * s1; }
    else if (f == 14) { c *= .9 + .12 * n; gGlow = c * .34; }${COURT_PAINT}
    else if (f == 15) { float g = bar(vU.y, .9, .06) * fine; c *= (.88 + .14 * n) * (1. - .3 * g); gGlow = c * .3; }
    else if (f == 8) { vec2 q = vU / vec2(.24, .09); vec2 e = fract(q); c *= .7 + .5 * dice(floor(q)) * fine; c *= 1. - fine * .5 * (1. - smoothstep(0., .12, min(min(e.x, 1. - e.x), min(e.y, 1. - e.y)))); }
    diffuseColor.rgb = c * c * 1.1;`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += (gLamp * vK.rgb / 255. * 2.2 + gGlow * gGlow * 2.6) * uNight;')
}
/** How near the fences, cranes and heaps of a tile must be to be drawn. */
const YARD = 420

export const tiles = new Map<string, Tile>(), nodes = new Map<string, Node>()
/** Goes up whenever tiles come or go, so that whoever uses them knows when to look again. */
export const state = { version: 0, waiting: 0, /** Up to here every tile stands. */ full: 0, /** This frame has had its share of new tiles. */ busy: false, /** Above 0 while water is on screen: counts frames down. */ water: 0 }
const root = new THREE.Group(); root.matrixAutoUpdate = false; export const tileRoot = root
let worker: Worker | null = null, have: Set<string> | null = null
const asked = new Map<string, number>(), ready: { key: string; tile: Built }[] = [], failed = new Map<string, number>()
let queue: (() => void)[] = []

function geometry(s: Shape, uv: number, box?: [number, number]) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.n, 4, true)); g.setAttribute('aU', new THREE.BufferAttribute(s.u, uv)); g.setAttribute('aK', new THREE.BufferAttribute(s.k, 4)); if (s.c.length) g.setAttribute('aC', new THREE.BufferAttribute(s.c, 4)); g.setIndex(new THREE.BufferAttribute(s.i, 1))
  void box; g.computeBoundingSphere(); return g
}
/** The walls are drawn twice: first only how far away they are, which costs next to nothing, then their paint. So the costly paint of walls, roads and fields is worked out only where it is seen. */
/** Bytes that go to the graphics chip in this frame. */
let sent = 0
const AT = new THREE.Vector3(), EYE = new THREE.Vector3()
export const veil = new THREE.MeshBasicMaterial({ colorWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })
function mesh(t: Tile, s: Shape, uv: number, m: THREE.Material, order: number, cast = false) {
  if (!s.i.length) return
  const g = geometry(s, uv), o = new THREE.Mesh(g, m); sent += s.p.byteLength * 2; if (m === houseMat) { const v = new THREE.Mesh(g, veil); v.renderOrder = -20; v.matrixAutoUpdate = false; v.matrixWorldNeedsUpdate = true; t.group.add(v) } o.renderOrder = order; o.castShadow = cast; if (cast) { o.layers.enable(CASTS); o.layers.enable(MIRRORED) } if (m === waterMat) { const b = g.boundingSphere!; o.onBeforeRender = (_, __, cam) => { if (AT.copy(b.center).applyMatrix4(o.matrixWorld).distanceTo(EYE.setFromMatrixPosition(cam.matrixWorld)) - b.radius < 240) state.water = 3 } } // ponds far away do without a mirror
  o.receiveShadow = true; o.matrixAutoUpdate = false; o.matrixWorldNeedsUpdate = true; t.group.add(o)
}
/** The places of worship in one tile, seen from its middle. */
const holy = (tx: number, tz: number) => HOLY.filter(q => Math.abs(q[1] - tx) < 262 && Math.abs(q[2] - tz) < 262).map(q => [q[0], q[1] - tx, q[2] - tz])
/** Where nothing may be put in one tile: the doors, plots, benches and stalls of the people who live here, as x, z, r from its middle. */
function keep(l: Layout, tx: number, tz: number) {
  const out: number[] = [], put = (x: number, z: number, r: number) => { if (Math.abs(x - tx) < 262 && Math.abs(z - tz) < 262) out.push(x - tx, z - tz, r) }
  for (const p of Object.values(l.places)) { if (p.style === 'stall') put(p.x + Math.sin(p.face) * 1.3, p.z + Math.cos(p.face) * 1.3, 4.4); if (p.board) put(p.board[0], p.board[1], 2); if (p.cart) put(p.cart[0], p.cart[1], 2.6) }
  for (const h of l.homes) put(h.door[0], h.door[1], 2.2); for (const h of l.nooks) { put(h.x, h.z, 2.4); put(h.door[0], h.door[1], 2) } for (const h of l.plots) { put(h.x, h.z, 5.2); put(h.door[0], h.door[1], 2.4) } for (const [x, z] of l.seats) put(x, z, 2.2); return out
}
/** The nearest station, seen from the middle of a tile. */
const hub = (l: Layout, tx: number, tz: number) => { let d = 1e9, r: number[] = []; for (const a of l.areas) { const q = Math.hypot(a.x - tx, a.platform.z - tz); if (q < d) { d = q; r = [a.x - tx, a.platform.z - tz] } } return r }
const node = (x: number, z: number) => { const key = Math.round(x * 20) + ',' + Math.round(z * 20); let n = nodes.get(key); if (!n) nodes.set(key, n = { key, x, z, e: [] }); return n }
export const CELL = 25
/** Makes one tile part of the world. The heavy meshes follow one by one in the next frames. */
function add(key: string, b: Built) {
  const [ix, iz] = key.split('_').map(Number), X = ix * 500 + 250, Z = iz * 500 + 250, t: Tile = { key, x: X, z: Z, group: new THREE.Group(), edges: [], posts: [], boards: [], houses: [], lifts: [], grid: new Map(), points: b.points, tanks: b.tanks, rooms: b.rooms, along: b.along, own: b.own }
  t.group.position.set(X, 0, Z); t.group.updateMatrix(); t.group.matrixAutoUpdate = false; root.add(t.group); t.group.updateMatrixWorld(true); tiles.set(key, t)
  for (let i = 0, d = b.edges; i < d.length;) {
    const [c, f, w, L, za, zb, n, up] = d.subarray(i, i + 8); i += 8; const p = new Float32Array(n * 2), s = new Float32Array(n); for (let k = 0; k < n; k++) { p[k * 2] = d[i++]; p[k * 2 + 1] = d[i++]; if (k) s[k] = s[k - 1] + Math.hypot(p[k * 2] - p[k * 2 - 2], p[k * 2 + 1] - p[k * 2 - 1]) }
    const y = up ? d.slice(i, i + n) : null; if (up) i += n
    const e: Edge = { c, one: !!(f & 1), lift: !!up, w, L, za, zb, p, y, s, a: node(X + p[0], Z + p[1]), b: node(X + p[n * 2 - 2], Z + p[n * 2 - 1]), tile: key }; t.edges.push(e); if (up) { const q = { e, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }; for (let k = 0; k < n; k++) { q.x0 = Math.min(q.x0, p[k * 2] - w); q.x1 = Math.max(q.x1, p[k * 2] + w); q.z0 = Math.min(q.z0, p[k * 2 + 1] - w); q.z1 = Math.max(q.z1, p[k * 2 + 1] + w) } t.lifts.push(q) } e.a.e.push(e); if (e.b !== e.a) e.b.e.push(e)
  }
  for (let i = 0, d = b.posts; i < d.length; i += 8) t.posts.push({ x: X + d[i], z: Z + d[i + 1], face: d[i + 2], nx: X + d[i + 3], nz: Z + d[i + 4], cx: X + d[i + 5], cz: Z + d[i + 6], w: d[i + 7] })
  for (const q of b.boards) if (q[5] >= 10 || q[1] > 5 || !booked(X + q[0], Z + q[2])) t.boards.push({ x: X + q[0], y: q[1], z: Z + q[2], face: q[3], w: q[4], kind: q[5], name: q[6], i: q[7] })
  for (const [name, x, z, , , y, face, w] of [...CRAFTS[key] ?? [], ...CLUBS[key] ?? []]) if (y) t.boards.push({ x, y, z, face: face!, w: w!, kind: 4, name, i: 1e6 }) // factories whose board the map does not show (tools/city/crafts.py)
  for (let i = 0, d = b.solid, j = 0; i < d.length; j += 4) { const n = d[i + 1], h: House = { sort: b.sorts[j], seed: b.sorts[j + 1], wall: b.sorts[j + 2], col: b.sorts[j + 3], h: d[i], x0: d[i + 2], z0: d[i + 3], x1: d[i + 4], z1: d[i + 5], r: d.subarray(i + 6, i + 6 + n * 2) }; i += 6 + n * 2; t.houses.push(h); for (let a = Math.floor(h.x0 / CELL); a <= Math.floor(h.x1 / CELL); a++) for (let c = Math.floor(h.z0 / CELL); c <= Math.floor(h.z1 / CELL); c++) { const k = a * 1000 + c, l = t.grid.get(k); if (l) l.push(h); else t.grid.set(k, [h]) } }
  for (let i = 0, d = b.cores; i < d.length; i += 3 + d[i + 2]) t.houses[d[i]].core = { sort: d[i + 1], r: d.subarray(i + 3, i + 3 + d[i + 2]) }
  const live = (f: () => void) => queue.push(() => { if (tiles.get(key) === t) f() })
  live(() => { mesh(t, b.tar, 4, roadMat, -13); mesh(t, b.walk, 4, pathMat, -12); mesh(t, b.water, 2, waterMat, -11); mesh(t, b.land, 2, landMat, -10) }); live(() => { mesh(t, b.deck, 4, deckMat, 0, true); mesh(t, b.extra, 2, stoneMat, 0, true) }); for (const w of b.walls) live(() => mesh(t, w, 2, houseMat, 0, true))
  live(() => { mesh(t, b.raw, 2, siteMat, 0, true); if (b.yards.i.length) { mesh(t, b.yards, 2, siteMat, 0, true); t.yard = t.group.children[t.group.children.length - 1] as THREE.Mesh; t.yard.visible = false } }); live(() => { state.version++ }); state.version++
}
function drop(t: Tile) {
  tiles.delete(t.key); root.remove(t.group); toss(...t.group.children.map(o => () => (o as THREE.Mesh).geometry.dispose()))
  for (const e of t.edges) for (const n of [e.a, e.b]) { n.e = n.e.filter(q => q !== e); if (!n.e.length) nodes.delete(n.key) }
  state.version++
}
/** The open grounds of a tile, where cricket is played and festivals are held: no tree, bed or bench stands in their middle. */
const grounds = (l: Layout, tx: number, tz: number) => (l.city.grounds ?? []).filter(g => Math.abs(g[0] - tx) < 265 && Math.abs(g[1] - tz) < 265).flatMap(g => [g[0] - tx, g[1] - tz, Math.min(15, g[2])])
/** The worker is called as soon as the code is there: it loads while the map is still on its way. */
export function hire() { if (!worker) { worker = new Worker(new URL('./tile.worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = e => { asked.delete(e.data.key); if (e.data.error) failed.set(e.data.key, performance.now() + 6000); else ready.push(e.data) } } }
let since: number | undefined
/** Called every frame. reach: how far around the viewer the city is loaded. */
export function stream(l: Layout, x: number, z: number, reach: number) {
  hire(); have ??= new Set(l.city.has.split(' '))
  const far = (k: string) => { const [a, b] = k.split('_').map(Number); return Math.hypot(Math.max(0, Math.abs(a * 500 + 250 - x) - 250), Math.max(0, Math.abs(b * 500 + 250 - z) - 250)) }
  for (const t of [...tiles.values()]) if (far(t.key) > reach + 260) drop(t); else if (t.yard) t.yard.visible = far(t.key) < Math.min(YARD, reach * .7)
  const want: [number, string][] = []; for (let a = Math.floor((x - reach) / 500); a <= Math.floor((x + reach) / 500); a++) for (let b = Math.floor((z - reach) / 500); b <= Math.floor((z + reach) / 500); b++) { const k = a + '_' + b; if (have.has(k) && !tiles.has(k) && !asked.has(k) && !ready.some(r => r.key === k) && (failed.get(k) ?? 0) < performance.now()) { const d = far(k); if (d < reach) want.push([d, k]) } }
  // The houses make room for the metro, so its lines come first; if they are late, the houses do not wait for ever.
  const now = performance.now(); since ??= now; const early = !lines && now < since + 6000
  want.sort((p, q) => p[0] - q[0]); if (!early) for (const [, k] of want) { if (asked.size >= 6) break; asked.set(k, performance.now()); worker!.postMessage({ key: k, url: `${location.origin}/city/${l.city.v}/${k}.bin`, away: away(`/city/${l.city.v}/${k}.bin`), cut: [...cuts(+k.split('_')[0] * 500 + 250, +k.split('_')[1] * 500 + 250), ...grounds(l, +k.split('_')[0] * 500 + 250, +k.split('_')[1] * 500 + 250)], holy: holy(+k.split('_')[0] * 500 + 250, +k.split('_')[1] * 500 + 250), keep: keep(l, +k.split('_')[0] * 500 + 250, +k.split('_')[1] * 500 + 250), hub: hub(l, +k.split('_')[0] * 500 + 250, +k.split('_')[1] * 500 + 250), metro: metroIn(lines?.metro ?? [], metroHalts, +k.split('_')[0] * 500 + 250, +k.split('_')[1] * 500 + 250) }) }
  state.full = Math.min(reach - 40, ...want.map(q => q[0]), ...[...asked.keys(), ...ready.map(r => r.key)].map(far)); state.waiting = want.length + asked.size + ready.length + (queue.length ? 1 : 0)
  // Never more than a few milliseconds of work in one frame.
  const t0 = performance.now(); sent = 0; while (performance.now() - t0 < (gate.shut ? 12 : 3) && (sent < 1e6 || gate.shut) && (queue.length || ready.length)) { if (queue.length) queue.shift()!(); else { const r = ready.shift()!; if (!tiles.has(r.key) && far(r.key) < reach + 260) add(r.key, r.tile) } }
  state.busy = performance.now() - t0 > 2 || sent > 3e5
}
export function clear() { for (const t of [...tiles.values()]) drop(t); queue = []; ready.length = 0 }
/** How many of the nearest tiles stand already: the place is shown when these do. */
/** Is there such a tile on the map at all? */
export const mapped = (k: string) => have?.has(k) ?? true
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
  const t = near(x, z), hill = rise(x, z); if (!t) return hill; const a = x - t.x, b = z - t.z; let top = hill
  for (const h of t.grid.get(Math.floor(a / CELL) * 1000 + Math.floor(b / CELL)) ?? []) { if (a < h.x0 || a > h.x1 || b < h.z0 || b > h.z1) continue; let on = false; const r = h.r; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > b !== r[j + 1] > b && a < (r[j] - r[i]) * (b - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; if (on) top = Math.max(top, h.h) }
  return top
}
/** The houses that stand within `r` metres of a point. */
export function housesAt(x: number, z: number, r: number, each: (h: { h: number; r: Float32Array }, tx: number, tz: number) => void) {
  const done = new Set<House>(); for (const t of new Set([near(x - r, z - r), near(x + r, z - r), near(x - r, z + r), near(x + r, z + r), near(x - 40, z), near(x + 40, z), near(x, z - 40), near(x, z + 40)])) if (t) { const a = x - t.x, b = z - t.z; for (let i = Math.floor((a - r) / CELL); i <= Math.floor((a + r) / CELL); i++) for (let j = Math.floor((b - r) / CELL); j <= Math.floor((b + r) / CELL); j++) for (const h of t.grid.get(i * 1000 + j) ?? []) if (!done.has(h) && a > h.x0 - r && a < h.x1 + r && b > h.z0 - r && b < h.z1 + r) { done.add(h); each(h, t.x, t.z) } }
}
/** Is there water at this point, or nothing at all? */
export function wetAt(x: number, z: number) {
  const t = near(x, z); if (!t) return true; const a = x - t.x, b = z - t.z; for (const o of t.group.children as THREE.Mesh[]) if (o.material === waterMat) {
    const p = o.geometry.attributes.position.array, I = o.geometry.index!.array; for (let i = 0; i < I.length; i += 3) { const u = I[i] * 3, v = I[i + 1] * 3, w = I[i + 2] * 3, f = (p[v] - p[u]) * (b - p[u + 2]) - (p[v + 2] - p[u + 2]) * (a - p[u]), g = (p[w] - p[v]) * (b - p[v + 2]) - (p[w + 2] - p[v + 2]) * (a - p[v]), h = (p[u] - p[w]) * (b - p[w + 2]) - (p[u + 2] - p[w + 2]) * (a - p[w]); if ((f >= 0 && g >= 0 && h >= 0) || (f <= 0 && g <= 0 && h <= 0)) return true }
  } return false
}
/** Is a road here, so that somebody on foot may cross the tracks? */
export function roadAt(x: number, z: number) { const t = near(x, z), a = x - (t?.x ?? 0), b = z - (t?.z ?? 0); return !!t && t.edges.some(e => { for (let i = 1; i < e.s.length; i++) { const p = e.p, x0 = p[i * 2 - 2], z0 = p[i * 2 - 1], ex = p[i * 2] - x0, ez = p[i * 2 + 1] - z0, k = Math.max(0, Math.min(1, ((a - x0) * ex + (b - z0) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(x0 + ex * k - a, z0 + ez * k - b) < e.w / 2 + 1.5) return true } return false }) }
/** The road under a point that is `y` high: which one, how many metres from its start, how far to its left the point is, which way it runs there, and how high it is. */
export function laneAt(x: number, z: number, y: number): { e: Edge; s: number; off: number; dx: number; dz: number } | null {
  let best: { e: Edge; s: number; off: number; dx: number; dz: number } | null = null, far = 1e9
  for (const t of tiles.values()) { if (Math.abs(t.x - x) > 420 || Math.abs(t.z - z) > 420) continue; const a = x - t.x, b = z - t.z; for (const e of t.edges) { const p = e.p; for (let i = 1; i < e.s.length; i++) {
    const x0 = p[i * 2 - 2], z0 = p[i * 2 - 1], ex = p[i * 2] - x0, ez = p[i * 2 + 1] - z0; if (Math.min(x0, x0 + ex) > a + 14 || Math.max(x0, x0 + ex) < a - 14 || Math.min(z0, z0 + ez) > b + 14 || Math.max(z0, z0 + ez) < b - 14) continue
    const L = Math.hypot(ex, ez) || 1, k = Math.max(0, Math.min(1, ((a - x0) * ex + (b - z0) * ez) / (L * L))), d = Math.hypot(x0 + ex * k - a, z0 + ez * k - b), h = e.y ? e.y[i - 1] + (e.y[i] - e.y[i - 1]) * k : 0; if (d > e.w + 1 || Math.abs(h - y) > 2 || d - e.w > far) continue
    far = d - e.w; best = { e, s: e.s[i - 1] + L * k, off: ((a - x0) * ez - (b - z0) * ex) / L, dx: ex / L, dz: ez / L } } } } return best
}
/** A point on a road: x, z, height and direction from a to b. */
export function along(e: Edge, d: number, out: { x: number; z: number; y: number; dx: number; dz: number }) {
  const t = tiles.get(e.tile), s = e.s; let i = 1; while (i < s.length - 1 && s[i] < d) i++
  const L = s[i] - s[i - 1] || 1, k = Math.max(0, Math.min(1, (d - s[i - 1]) / L)), p = e.p, dx = p[i * 2] - p[i * 2 - 2], dz = p[i * 2 + 1] - p[i * 2 - 1]
  out.x = (t?.x ?? 0) + p[i * 2 - 2] + dx * k; out.z = (t?.z ?? 0) + p[i * 2 - 1] + dz * k; out.y = e.y ? e.y[i - 1] + (e.y[i] - e.y[i - 1]) * k : 0; out.dx = dx / L; out.dz = dz / L; return out
}
/** The ground is flat and painted, so whoever is a few centimetres over it stands on it: in the low sun his shadow would else begin beside his feet. */
export const treads = (y: number) => y > .02 && y < .075 ? .02 : y
/** The height of the road at a point for somebody who was at height `was` before: he stays on the bridge or under it, whichever he took. Without it: the bridge that has its middle line here. */
export function deckAt(x: number, z: number, was = -1) {
  let top = 0; for (const t of tiles.values()) if (Math.abs(t.x - x) < 420 && Math.abs(t.z - z) < 420) for (const { e, x0: l, x1: r, z0: u, z1: d } of t.lifts) {
    const a = x - t.x, b = z - t.z, p = e.p, y = e.y!; if (a < l || a > r || b < u || b > d) continue; for (let i = 1; i < e.s.length; i++) {
      const x0 = p[i * 2 - 2], z0 = p[i * 2 - 1], ex = p[i * 2] - x0, ez = p[i * 2 + 1] - z0, k = Math.max(0, Math.min(1, ((a - x0) * ex + (b - z0) * ez) / (ex * ex + ez * ez || 1)))
      if (Math.hypot(x0 + ex * k - a, z0 + ez * k - b) > (was < 0 ? .7 : e.w)) continue; const h = y[i - 1] + (y[i] - y[i - 1]) * k; if (h > top && (was < 0 || h < 1.3 || Math.abs(h - was) < 1.3)) top = h
    }
  }
  return top
}
export const WALK = 24
/** Seconds since the traffic at this corner had to stop, 0 to 60: the same rule as on the server. People cross below WALK. */
export const signal = (x: number, z: number, t: number) => (((t + x * .37 + z * .61) % 60) + 60) % 60
