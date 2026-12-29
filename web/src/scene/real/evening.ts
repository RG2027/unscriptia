import * as THREE from 'three'
import { get } from '../../net'
import { balloons, BEACHES, groups, hungry, nooks, open, others, VADA, who, type Beach, type One } from '../evening'
import { lacquerMat, Parts, solidMat } from '../geo'
import { wet } from '../weather'
import { draws, weekday } from './busy'
import { Sheet } from './busboards'
import { Fleet, People } from './moving'
import { barred } from './street'
import { along, roofAt, tiles, wetAt, type Edge } from './tiles'

// The evening as one sees it: families on mats, walkers by the water, children, balloons and kites at the beaches, and the stalls that fry vada pav at their real places. Hours and places are in ../evening.ts. Loaded with scenes.ts.
const PI = Math.PI, STEEL = '#c3c8ca', at = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }
/** A stall: the wide pan with oil, a hill of vadas, pav in rows, the three chutneys, a bottle of gas, and a roof of tarpaulin with bulbs. +z looks at whoever buys. */
function stall(v: number) {
  const k = new Parts(110 + v), C = ['#c23a30', '#e0a32c', '#2f6fb0'][v], T = ['#2f5f9e', '#d9742c', '#3f7f4a'][v]; k.slab(2.1, .82, .85, C, [0, .43, 0]); k.slab(1.9, .3, .02, '#f2e6c8', [0, .48, .435]); k.slab(2.2, .05, .98, STEEL, [0, .87, 0]); k.slab(2.2, .28, .02, '#dfe6e8', [0, 1.02, .46])
  k.cyl(.16, .2, .1, '#2a2b2e', [-.68, .95, 0], undefined, 10); k.cyl(.36, .2, .16, '#26272a', [-.68, 1.07, 0], undefined, 16); k.cyl(.33, .33, .02, '#b9742a', [-.68, 1.14, 0], undefined, 16); for (let i = 0; i < 7; i++) k.ball(.052, '#c8862e', [-.68 + Math.sin(i * .9) * .2, 1.16, Math.cos(i * .9) * .2], undefined, 'solid', 7); for (let i = 0; i < 6; i++) k.ball(.03, '#ff9a3a', [-.68 + Math.sin(i * 1.05) * .19, .99, Math.cos(i * 1.05) * .19], undefined, 'glow', 5)
  k.slab(.62, .03, .5, '#b9bec0', [-.02, .91, -.08]); for (let i = 0; i < 26; i++) k.ball(.056, ['#d09238', '#c07f2c', '#dca347'][i % 3], [-.02 + (i % 5 - 2) * .105 * (i > 14 ? .7 : 1), .96 + (i > 14 ? .08 : 0) + (i > 22 ? .07 : 0), -.08 + (Math.floor(i / 5) % 3 - 1) * .13 * (i > 14 ? .6 : 1)], undefined, 'solid', 7)
  for (let i = 0; i < 24; i++) k.box(.1, .075, .1, i % 4 ? '#d8a262' : '#e3b478', [.44 + i % 4 * .104, .94 + Math.floor(i / 12) * .078, -.24 + Math.floor(i / 4) % 3 * .105], undefined, .035); for (const [i, c] of ['#a8321f', '#4f8a3a', '#7a4a24'].entries()) { k.cyl(.075, .065, .12, STEEL, [.42 + i * .18, .96, .28], undefined, 10); k.cyl(.066, .066, .01, c, [.42 + i * .18, 1.022, .28], undefined, 10) } k.box(.2, .02, .26, '#e9e4d4', [.93, .92, 0]); for (let i = 0; i < 5; i++) k.ball(.03, '#4f8f3a', [-.3 + i * .06, .92, .3], [1, .6, 2], 'solid', 6)
  k.cyl(.15, .15, .46, '#b8322a', [-.86, .27, -.62], undefined, 12); k.cyl(.07, .07, .1, '#8f2822', [-.86, .55, -.62], undefined, 8); for (const x of [-1.12, 1.12]) for (const z of [-.95, .62]) k.cyl(.022, .022, 2.35, '#8b9094', [x, 1.17, z], undefined, 6); k.slab(2.5, .03, 1.95, T, [0, 2.44, -.12], [.13, 0, 0]); for (let i = 0; i < 12; i++) k.slab(.2, .14, .012, i % 2 ? T : '#efe9da', [-1.13 + i * .205, 2.25, .83]); k.slab(2.24, 1.1, .02, T, [0, 1.75, -.98]); for (const x of [-.62, .55]) { k.cyl(.006, .006, .26, '#2a2b2e', [x, 2.2, .1], undefined, 4); k.ball(.055, '#fff0c4', [x, 2.05, .1], undefined, 'glow', 8) } return k
}
/** The same stall while it is shut: everything under a tarpaulin with a rope round it. */
function shut() { const k = new Parts(114); k.box(2.2, 1.12, 1.02, '#3f6f94', [0, .58, 0], undefined, .08); k.slab(2.24, .02, .05, '#d8cfae', [0, .72, .5]); k.slab(2.24, .02, .05, '#d8cfae', [0, .72, -.5]); for (const x of [-1.1, 1.1]) k.slab(.03, .02, 1.02, '#d8cfae', [x, .72, 0]); for (const [x, z] of [[-.7, .1], [.4, -.2], [.8, .3]]) k.box(.24, .1, .12, '#9a4a36', [x, 1.18, z]); return k }
const mat = (v: number) => { const k = new Parts(120 + v), C = ['#b5583a', '#4f7f94', '#c9a94e', '#7a5aa0'][v]; k.slab(2.5, .02, 2.1, C, [0, .01, 0]); for (let i = 0; i < 5; i++) k.slab(2.5, .022, .1, i % 2 ? '#efe6d0' : '#2f3a44', [0, .011, -.84 + i * .42]); k.box(.3, .22, .2, '#3a4a5a', [.5, .13, .2], undefined, .05); k.cyl(.035, .035, .22, '#dfeff2', [-.3, .13, .1], undefined, 8); for (const x of [-.1, .15]) { k.cyl(.1, .08, .02, '#f0ece0', [x, .035, -.2], undefined, 10); k.ball(.055, '#d8a24a', [x, .06, -.2], [1.2, .6, 1.2], 'solid', 6) } return k }
function bunch() { const k = new Parts(125), C = ['#e0453a', '#2f8fd0', '#f0c030', '#e0559a', '#4fa85a', '#8a5ac0']; for (let i = 0; i < 17; i++) { const a = i * 2.4, r = .16 + i * .034, y = 3 + (i * 7 % 9) * .13; k.ball(.17, C[i % 6], [Math.sin(a) * r, y, Math.cos(a) * r], [1, 1.2, 1], 'solid', 9); k.cyl(.003, .003, y - 2, '#d8d8d8', [Math.sin(a) * r * .5, (y + 1.95) / 2, Math.cos(a) * r * .5], [Math.cos(a) * r / (y - 2) * .9, 0, -Math.sin(a) * r / (y - 2) * .9], 3) } return k }
function kite() { const k = new Parts(126); for (const [i, c] of ['#e0453a', '#f0c030'].entries()) k.add(new THREE.CylinderGeometry(.62, .62, .012, 4, 1, false, i * PI, PI), c, { p: [0, 0, 0], r: [0, PI / 4, 0] }); for (let i = 0; i < 7; i++) k.slab(.09, .012, .16, i % 2 ? '#2f8fd0' : '#f2ead8', [0, 0, .75 + i * .2]); return k }
type Nook = { x: number; z: number; turn: number }
export class Evening {
  group = new THREE.Group(); private men: People; private stalls: Fleet[]; private shut: Fleet; private mats: Fleet[]; private bunch: Fleet; private kites: Fleet; private all: Fleet[]; private signs = new Sheet(2, 8, 384, 72, 2.2, .41, 12, 0); private spots = new Map<number, Nook | null>(); private water = new Map<string, number[]>(); count = { beach: 0, stall: 0, stalls: 0 }; seen: number[][] = []
  constructor(private base: THREE.Vector3, private some: number) {
    const f = (k: Parts, n: number, size: number, paint: THREE.Material = lacquerMat) => new Fleet(k, n, base, paint, size, [[26, .05], [70, .14]]); this.men = new People(Math.round(300 * some), base, true); this.stalls = [0, 1, 2].map(v => f(stall(v), 6, 1.6)); this.shut = f(shut(), 6, 1.3); this.mats = [0, 1, 2, 3].map(v => f(mat(v), 30, 1.4, solidMat)); this.bunch = f(bunch(), 4, 2); this.kites = new Fleet(kite(), 9, base, solidMat, 3, [[400, .1], [600, .2]]); this.all = [...this.stalls, this.shut, ...this.mats, this.bunch, this.kites]
    this.group.add(this.men.group, this.signs.mesh, ...this.all.flatMap(q => q.m)); this.group.visible = false; Object.assign((window as unknown as { town?: object }).town ?? {}, { evening: () => ({ ...this.count, spots: [...this.spots].map(([i, q]) => [VADA[i][2], q]), seen: this.seen }) })
  }
  /** Where the water begins, metres from the stalls, looked up once every ten metres along the beach. Null while the map is still on its way. */
  private sea(b: Beach): ((dx: number) => number) | null {
    let w = this.water.get(b.id); if (!w) { const n = Math.ceil(b.half * 2 / 10) + 1, all = [-b.half, 0, b.half].every(d => tiles.has(Math.floor((b.x + d) / 500) + '_' + Math.floor(b.z / 500)) && tiles.has(Math.floor((b.x + d) / 500) + '_' + Math.floor((b.z + 60) / 500))); if (!all) return null; w = Array.from({ length: n }, (_, i) => { const x = b.x - b.half + i * 10; for (let z = 4; z < 260; z += 4) if (wetAt(x, b.z + z)) return z; return 260 }); this.water.set(b.id, w) }
    return dx => { const v = Math.max(0, Math.min(w!.length - 1.001, (dx + b.half) / 10)), i = Math.floor(v); return w![i] + (w![i + 1] - w![i]) * (v - i) }
  }
  /** The free piece of pavement next to the place on the map. */
  private nook(i: number): Nook | null {
    const had = this.spots.get(i); if (had !== undefined) return had; const [x, z] = VADA[i], near: { e: Edge; d: number; far: number }[] = []; let ready = false
    for (const t of tiles.values()) { if (Math.abs(t.x - x) <= 250 && Math.abs(t.z - z) <= 250) ready = true; if (Math.abs(t.x - x) > 330 || Math.abs(t.z - z) > 330) continue; for (const e of t.edges) { if (e.lift || e.c > 5 || e.w < 2) continue; let best = 1e9, d = 0; for (let q = 0; q <= e.L; q += 3) { along(e, q, at); const far = Math.hypot(at.x - x, at.z - z); if (far < best) { best = far; d = q } } if (best < 70) near.push({ e, d, far: best }) } } if (!ready) return null
    for (const { e, d } of near.sort((a, b) => a.far - b.far).slice(0, 6)) for (let k = 0; k < 22; k++) { const q = d + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 2.5; if (q < 6 || q > e.L - 6) continue; along(e, q, at); const { x: ax, z: az, dx, dz } = at, side = Math.sign((x - ax) * dz - (z - az) * dx) || 1; for (const s of [side, -side]) for (const o of [e.w + .7, e.w + .2, e.w - .3]) {
      const nx = dz * s, nz = -dx * s, X = ax + nx * o, Z = az + nz * o; if ([-1.15, 0, 1.15].some(a => [-1, 0, .9].some(b => roofAt(X + dx * a - nx * b, Z + dz * a - nz * b) > 0)) || barred(X, Z, 1.2) || wetAt(X, Z)) continue; const got = { x: X, z: Z, turn: Math.atan2(-nx, -nz) }; this.spots.set(i, got); return got } }
    this.spots.set(i, null); return null
  }
  update(t: number, x: number, z: number, hour: number, cam: THREE.Camera, hush: (x: number, z: number) => boolean) {
    const l = get().layout, C = this.count = { beach: 0, stall: 0, stalls: 0 }; this.seen = []; if (!l) return; const shores = BEACHES.filter(b => Math.abs(b.x - x) < b.half + 260 && Math.abs(b.z - z) < 320), carts = VADA.map((v, i) => ({ i, d: Math.hypot(v[0] - x, v[1] - z) })).filter(q => q.d < 170).sort((a, b) => a.d - b.d).slice(0, 6)
    if (!shores.length && !carts.length) { if (this.group.visible) { this.group.visible = false; nooks.now = [] } return } this.group.visible = true; this.men.begin(cam); this.signs.begin(); for (const f of this.all) f.begin(); const day = weekday(l, t), put = (p: One, y: number) => { if (hush(p.x, p.z)) return false; this.men.put(p.x, y, p.z, p.turn, p.id, p.walk ? t * p.pace + p.id : t * .8 + p.id, p.walk, p.look === 1 ? 9 : p.look); return true }
    // --- the beaches ---
    for (const b of shores) {
      const sea = this.sea(b); if (!sea) continue; const now = draws('beach', hour, day) * (1 - .82 * wet.value), more = draws('beach', Math.min(23.9, hour + .2), day) >= draws('beach', hour, day), much = Math.min(1, now)
      for (const g of groups(b, much, more, this.some, sea)) { if (g.mat) this.mats[g.mat - 1].put(g.x, .035, g.z, g.folk[0].turn); for (const p of g.folk) if (put(p, .05)) C.beach++ } for (const p of others(b, much, this.some, t, sea)) if (put(p, .05)) C.beach++
      if (hour > 10.5 && hour < 23.8) for (let i = 0; i < b.stalls; i++) if (put({ x: b.x + (i - (b.stalls - 1) / 2) * 6 + Math.sin(t * .1 + i) * .5, z: b.z - 1.25, turn: Math.sin(t * .21 + i) * .3, id: who(i + 60, 'man'), walk: 0, pace: 0, look: 12 }, .05)) C.beach++
      if (hour > 15.5 && hour < 22.5 && wet.value < .3) for (let i = 0; i < Math.min(2, Math.ceil(b.n / 100)); i++) { const p = balloons(b, i, t); if (put({ ...p, look: 0 }, .05)) this.bunch.put(p.x + Math.cos(p.turn) * .3, .05, p.z - Math.sin(p.turn) * .3, Math.sin(t * .5) * .2) }
      if (hour > 15.6 && hour < 18.9 && wet.value < .3) for (let i = 0; i < Math.round(b.n / 32 * this.some + .4); i++) { const a = i * 2.4, sway = Math.sin(t * .4 + i) * 5; this.kites.put(b.x + Math.sin(a) * b.half * .7 + sway, 22 + i % 4 * 9 + Math.sin(t * .7 + i * 2) * 2.5, b.z + 25 + i % 3 * 16 + Math.cos(t * .33 + i) * 4, PI * .5 + Math.sin(t * .6 + i) * .4, -.75 + Math.sin(t * 1.1 + i) * .15) }
    }
    // --- vada pav ---
    const free: [number, number][] = []; for (const { i } of carts) {
      const g = this.nook(i); if (!g) continue; free.push([g.x, g.z]); const s = Math.sin(g.turn), c = Math.cos(g.turn), out = (a: number, b: number): [number, number] => [g.x + a * c + b * s, g.z - a * s + b * c], v = i * 7 % 3; if (!open(i, hour, day)) { this.shut.put(g.x, .06, g.z, g.turn); continue } C.stalls++
      this.stalls[v].put(g.x, .06, g.z, g.turn); const [bx, bz] = out(0, .87); this.signs.put(VADA[i][2], bx - this.base.x, 2.63, bz - this.base.z, g.turn, (q, w, h) => { q.fillStyle = ['#8f2f24', '#1f4e6b', '#245c46'][v]; q.fillRect(0, 0, w, h); q.strokeStyle = '#ffe9b8'; q.lineWidth = 4; q.strokeRect(5, 5, w - 10, h - 10); q.fillStyle = '#ffe9b8'; q.textAlign = 'center'; q.textBaseline = 'middle'; let px = 40; do q.font = `800 ${px--}px "Figtree Variable", "Noto Sans Devanagari", sans-serif`; while (q.measureText(VADA[i][2]).width > w - 34 && px > 12); q.fillText(VADA[i][2], w / 2, h / 2 + 2) })
      const [kx, kz] = out(-.62, -.72), [hx, hz] = out(.5, -.74); if (put({ x: kx, z: kz, turn: g.turn + Math.sin(t * .7 + i) * .15, id: who(i + 20, 'man'), walk: 0, pace: 0, look: 12 }, .07)) C.stall++; if (hungry(hour) > .3 && put({ x: hx, z: hz, turn: g.turn + Math.sin(t * .4 + i) * .2, id: who(i * 3 + 27, 'man'), walk: 0, pace: 0, look: 12 }, .07)) C.stall++
      const n = Math.round((2 + 9 * hungry(hour)) * (.55 + .45 * this.some) * (1 - .6 * wet.value) * (.75 + i * 13 % 5 * .12)); for (let q = 0; q < n; q++) { const j = i * 41 + q * 7 + Math.floor(t / 47 + q * .37) * 13, r = Math.abs(Math.sin(j * 12.9898) * 43758.5453) % 1, buys = q < 4, [px, pz] = buys ? out(-.8 + q * .55 + (r - .5) * .16, .98 + (q % 2) * .16) : out((q % 2 ? 1 : -1) * (1.35 + Math.floor((q - 4) / 2) * .62), .5 + (q * 5 % 3) * .38); if (put({ x: px, z: pz, turn: buys ? g.turn + PI + (r - .5) * .5 : g.turn + (q % 2 ? -1 : 1) * (1.2 + r * 1.4), id: who(j), walk: 0, pace: 0, look: buys && q % 2 ? 0 : 12 }, .07)) C.stall++ }
    }
    nooks.now = free; this.men.end(); this.signs.end(); for (const f of this.all) f.end()
  }
  dispose() { nooks.now = []; this.men.dispose(); this.signs.dispose(); for (const f of this.all) f.dispose() }
}
