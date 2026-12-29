import * as THREE from 'three'
import { get } from '../../net'
import { busy, carry, ground, left, loadOf, MILK, PAPERS, rides, SORT, type Load } from '../dawn'
import { during, lap, pedal } from '../dabba'
import { lacquerMat, Parts, solidMat } from '../geo'
import { Fleet, People } from './moving'
import { bicycle, frameAt, Grounds, Tours } from './rounds'
import { roofAt } from './tiles'

// The early morning as one sees it: piles of papers on the pavement and the people who sort them, the tempo with the milk, and bicycles with papers, milk and bread that stop at every door. Hours and places are in dawn.ts. Loaded with scenes.ts.
const PI = Math.PI, PAPER = '#cbc5b6', INK = '#57534b', HEAD = ['#b8322a', '#22222a', '#2a5f9e', '#1f7a5a', '#8a5a1f'], CRATE = ['#2f6fb0', '#c23a30', '#e0a32c', '#2f8f63'], KIND: Load[] = ['paper', 'milk', 'bread']
/** A grown man in plain clothes, the same for the same number. */
const man = (n: number) => { let id = 700 + (n % 997) * 5 + 3; for (let i = 0; i < 9 && (id * .618034) % 1 > .88; i++) id += 65; return id }
/** Folded papers, one on the other: the uppermost shows its name, a picture and columns. */
function pile(k: Parts, x: number, z: number, h: number, n: number, turn = 0, y = 0) {
  const c = Math.cos(turn), s = Math.sin(turn), on = (a: number, b: number): [number, number] => [x + a * c + b * s, z - a * s + b * c]; k.slab(.3, h, .4, PAPER, [x, y + h / 2, z], [0, turn, 0]); for (let i = 1; i < h / .05; i++) k.slab(.304, .006, .404, '#bdb7a8', [x, y + i * .05, z], [0, turn, 0])
  const top = y + h + .003, put = (w: number, d: number, col: string, a: number, b: number) => { const [X, Z] = on(a, b); k.slab(w, .004, d, col, [X, top, Z], [0, turn, 0]) }; put(.25, .045, HEAD[n % 5], 0, -.155); put(.13, .11, ['#7a8f9a', '#a08a6a', '#6f8a5f'][n % 3], -.06, -.05); for (let i = 0; i < 3; i++) put(.075, .012, INK, .09, -.09 + i * .035); for (let i = 0; i < 4; i++) for (const q of [-1, 0, 1]) put(.075, .01, INK, q * .092, .05 + i * .032)
}
/** What lies in front of one of them: every paper in a pile of its own, and the pages that belong inside. */
function piles(seed: number) { const k = new Parts(seed); k.slab(1.75, .012, 1.05, '#8f8a5a', [0, .008, 0]); for (let i = 0; i < 8; i++) pile(k, -.63 + i % 4 * .42, i < 4 ? -.25 : .24, [.34, .16, .26, .1, .2, .3, .08, .22][(i + seed) % 8], i + seed, ((i * 7 + seed) % 5 - 2) * .06, .014); return k }
/** Tied up with string, as it comes from the press. */
function bundle(k: Parts, x: number, y: number, z: number, n: number) { pile(k, x, z, .26, n, 0, y); k.slab(.31, .27, .008, '#cdb98a', [x, y + .133, z + .03]); k.slab(.008, .27, .41, '#cdb98a', [x + .02, y + .133, z]) }
function bundles() { const k = new Parts(94); for (let i = 0; i < 9; i++) bundle(k, -.36 + i % 3 * .36, i > 5 ? .27 : 0, i > 5 ? -.02 : -.24 + Math.floor(i / 3) * .46, i); return k }
const sheaf = () => { const k = new Parts(99); bundle(k, 0, 0, 0, 2); return k }
/** A flat plastic crate with sealed pouches in it. */
function crate(k: Parts, x: number, y: number, z: number, n: number, open: boolean) { const c = CRATE[n % 4]; k.slab(.4, .03, .54, c, [x, y + .015, z]); for (const s of [-1, 1]) { k.slab(.025, .15, .54, c, [x + s * .19, y + .09, z]); k.slab(.4, .15, .025, c, [x, y + .09, z + s * .26]); k.slab(.027, .035, .16, '#2a2c30', [x + s * .19, y + .12, z]) } if (open) for (let i = 0; i < 10; i++) { k.box(.075, .15, .2, '#f4f3ee', [x - .145 + i % 5 * .072, y + .11, z + (i < 5 ? -.12 : .12)], [0, 0, .08 * (i % 3 - 1)], .03); k.slab(.066, .03, .15, ['#3a78b8', '#3f9a5f', '#e08a2f'][n % 3], [x - .145 + i % 5 * .072, y + .185, z + (i < 5 ? -.12 : .12)]) } }
function crates() { const k = new Parts(95); for (let c = 0; c < 3; c++) { const h = [4, 3, 2][c]; for (let i = 0; i < h; i++) crate(k, -.46 + c * .46, i * .17, (c % 2) * .06, c + i * 2, i === h - 1) } return k }
const single = () => { const k = new Parts(96); crate(k, 0, 0, 0, 1, true); return k }
/** A small goods carrier with an open bed, crates on it. */
function tempo() {
  const k = new Parts(97), W = '#e9e8e2', D = '#1d1f23'; k.box(1.42, 1.02, 1.05, W, [0, 1.02, 1.25], undefined, .1); k.box(1.3, .5, .72, W, [0, 1.66, 1.12], undefined, .12); k.slab(1.2, .4, .03, '#26323a', [0, 1.55, 1.56], [-.42, 0, 0]); for (const s of [-1, 1]) { k.slab(.02, .34, .5, '#26323a', [s * .7, 1.52, 1.1]); k.slab(.03, .1, .16, D, [s * .8, 1.45, 1.5]); k.cyl(.085, .085, .03, '#fff3cf', [s * .5, .92, 1.785], [PI / 2, 0, 0], 12); k.slab(.12, .1, .02, '#b8261f', [s * .58, .66, -1.71]); for (const z of [1.15, -1.02]) { k.cyl(.27, .27, .16, D, [s * .62, .27, z], [0, 0, PI / 2], 16); k.cyl(.13, .13, .17, '#b9bdbf', [s * .62, .27, z], [0, 0, PI / 2], 10) } }
  k.slab(1.36, .12, .06, '#3a3d42', [0, .58, 1.8]); k.slab(1.3, .1, 3.3, D, [0, .46, 0]); k.slab(1.46, .06, 2.36, '#7f8488', [0, .62, -.52]); for (const s of [-1, 1]) k.slab(.04, .3, 2.36, W, [s * .72, .78, -.52]); k.slab(1.46, .3, .04, W, [0, .78, .65]); k.slab(1.4, .3, .04, W, [0, .5, -1.74], [.12, 0, 0]); k.slab(.42, .1, .02, '#efc53a', [0, .5, -1.785]); k.slab(.42, .1, .02, '#efc53a', [0, .74, 1.79])
  for (let i = 0; i < 27; i++) if (i % 9 < 9 - Math.floor(i / 9) * 2) crate(k, -.45 + i % 3 * .45, .66 + Math.floor(i / 9) * .17, .28 - Math.floor(i % 9 / 3) * .6, i * 5, i > 17 || i % 9 > 6 - Math.floor(i / 9)); return k
}
/** One bicycle for each trade, and one whose load is nearly gone. */
function loaded(what: Load, full: boolean) {
  const k = bicycle(98)
  if (what === 'paper') { if (full) { for (let i = 0; i < 2; i++) bundle(k, 0, .8 + i * .27, -.64, i + 2); for (const s of [-1, 1]) pile(k, s * .2, -.64, .3, s + 3, 0, .5) } k.box(.34, .3, .16, '#6a6a48', [0, .86, .42], undefined, .04); for (let i = 0; i < (full ? 7 : 3); i++) k.cyl(.022, .022, .36, i % 3 ? PAPER : '#cfc9ba', [-.12 + i * .04, 1.04 + i % 2 * .02, .42], [.12, 0, .06 * (i - 3)], 7) }
  else if (what === 'milk') { for (let i = 0; i < (full ? 3 : 1); i++) crate(k, 0, .8 + i * .17, -.66, i + 1, i === (full ? 2 : 0)); if (full) for (const s of [-1, 1]) { k.box(.2, .3, .24, ['#d8d3c4', '#9ab0c0'][s < 0 ? 0 : 1], [s * .3, .8, .3], undefined, .05); k.slab(.01, .2, .1, '#8a8578', [s * .28, .98, .3]) } }
  else { k.slab(.62, .06, .62, '#7a5a3a', [0, .83, -.66]); for (const s of [-1, 1]) { k.slab(.03, .26, .62, '#8d6a44', [s * .3, .97, -.66]); k.slab(.62, .26, .03, '#8d6a44', [0, .97, -.66 + s * .3]) } for (let i = 0; i < (full ? 32 : 9); i++) k.box(.13, .09, .13, i % 3 ? '#c98a4a' : '#d99d5c', [-.21 + i % 4 * .14, .92 + Math.floor(i / 16) * .1, -.87 + Math.floor(i / 4) % 4 * .14], undefined, .04); if (full) k.slab(.5, .02, .3, '#dcd8cc', [0, 1.11, -.55], [.05, 0, 0]) }
  return k
}
export class Morning {
  group = new THREE.Group(); private men: People; private streets: Tours; private grounds = new Grounds(); private bikes: Record<string, Fleet> = {}; private things: Record<'piles' | 'other' | 'bundles' | 'crates' | 'crate' | 'sheaf' | 'tempo', Fleet>; private all: Fleet[]; count = { men: 0, bikes: 0, tempos: 0 }
  constructor(base: THREE.Vector3, private some: number) {
    const near: [number, number][] = [[24, .06], [66, .16]], f = (k: Parts, n: number, size: number, paint: THREE.Material = lacquerMat) => new Fleet(k, n, base, paint, size, near); this.men = new People(Math.round(60 * some), base, true); this.streets = new Tours(some); for (const w of KIND) for (const full of [true, false]) this.bikes[w + full] = f(loaded(w, full), 12, 1.4)
    this.things = { piles: f(piles(3), 14, 1.2, solidMat), other: f(piles(6), 14, 1.2, solidMat), bundles: f(bundles(), 8, 1, solidMat), crates: f(crates(), 6, 1), crate: f(single(), 6, .5), sheaf: f(sheaf(), 6, .5, solidMat), tempo: f(tempo(), 6, 2.4) }; this.all = [...Object.values(this.bikes), ...Object.values(this.things)]; this.group.add(this.men.group, ...this.all.flatMap(q => q.m)); this.group.visible = false
    Object.assign((window as unknown as { town?: object }).town ?? {}, { morning: () => ({ ...this.count, tours: this.streets.tours.length, yards: PAPERS.map(y => [y.area, this.grounds.found.get(y.area)]) }) })
  }
  update(t: number, x: number, z: number, hour: number, cam: THREE.Camera, hush: (x: number, z: number) => boolean) {
    const on = hour > 4 && hour < 8.3 && !!get().layout, C = this.count = { men: 0, bikes: 0, tempos: 0 }; if (!on) { if (this.group.visible) { this.group.visible = false; ground.now = [] } return }
    this.group.visible = true; this.men.begin(cam); for (const f of this.all) f.begin(); const free: [number, number][] = [], T = this.things, put = (X: number, y: number, Z: number, turn: number, n: number, phase = 0, walk = 0, look = 0) => { if (hush(X, Z)) return; C.men++; this.men.put(X, y, Z, turn, man(n), phase, walk, look) }
    // --- papers beside the station ---
    const much = busy(hour); if (much > 0) for (const y of PAPERS) {
      const f = frameAt(y.area, y.corr); if (!f?.s.bridge) continue; const [fx, fz] = f.out(f.s.bridge.x, f.s.bridge.z[0]); if (Math.hypot(fx - x, fz - z) > 420) continue; const g = this.grounds.at(y.area, y.corr); if (!g || Math.hypot(g[0] - x, g[1] - z) > 200) continue; free.push(g); const [gx, gz] = g, many = Math.round(10 * much)
      for (let i = 0; i < many; i++) { const X = gx - 4 + i % 5 * 2 + (i * 7 % 3 - 1) * .1, back = i > 4, Z = gz + (back ? 1.55 : -1.35), a = back ? PI : 0; (i % 2 ? T.piles : T.other).put(X, .04, Z, a + (i * 5 % 3 - 1) * .05); if (i / 10 < .35 + this.some * .65) put(X + (i % 3 - 1) * .3, .05, Z + (back ? .82 : -.82), a, i * 3 + 11, t * 1.6 + i, 0, 9) }
      for (let i = 0; i < Math.round(3 * much); i++) T.bundles.put(gx - 3.6 + i * 1.5, .04, gz + .1, .2 - i * .17)
      for (let i = 0; i < Math.round(6 * Math.min(1, (SORT[1] - hour) / .7)); i++) { this.bikes['paper' + (hour > 4.7 + i * .08)].put(gx - 1.2 + i * 1.02, .04, gz + 3.8, .1 + i % 3 * .05); C.bikes++ }
      for (let i = 0; i < Math.round(3 * much * this.some + .4); i++) { const w = ((t * .75 + i * 4.3) % 13) / 6.5, u = w < 1 ? w : 2 - w, X = gx - 4.4 + u * 8.6, Z = gz + .55 - .35 * i, a = w < 1 ? PI / 2 : -PI / 2; put(X, .05, Z, a, i * 5 + 71, t * 4.6 + i, 1, w < 1 ? 7 : 0); if (w < 1) T.sheaf.put(X, 1.74, Z, a) }
    }
    // --- the milk, and from door to door ---
    if (during(hour, [4.4, 8.2])) { this.streets.plan(x, z, t); this.streets.tours.forEach((q, i) => {
      const load = loadOf(q.n); if (load === 'milk' && during(hour, MILK) && q.way.length > 14) {
        const [X, Z, a] = q.way[7], S = Math.sin(a), K = Math.cos(a), at = (e: number, l: number): [number, number] => [X + K * e + S * l, Z - S * e + K * l], pile = at(2.5, -2.3); if (Math.hypot(X - x, Z - z) < 160 && roofAt(...pile) <= 0) {
          free.push([X, Z]); C.tempos++; T.tempo.put(X - K * .1, .02, Z + S * .1, a); T.crates.put(pile[0], .1, pile[1], a); const c = carry(t + q.n), e = .5 + c.u * 1.25, [mx, mz] = at(e, -2.45 - Math.sin(c.u * PI) * .2), face = c.walks ? a + (c.back ? -1 : 1) * PI / 2 : c.back ? a : a + PI / 2; put(mx, e > 1 ? .1 : .04, mz, face, q.n + 3, t * 4.6, c.walks ? 1 : 0, c.back ? 0 : 7); if (!c.back) T.crate.put(mx, 1.78, mz, face)
          const [wx, wz] = at(3.3, -1.3); if (roofAt(wx, wz) <= 0) put(wx, .1, wz, Math.atan2(pile[0] - wx, pile[1] - wz), q.n + 9, t, 0, 12) } }
      if (!rides(q.n, hour)) return; const p = pedal(t / lap(q.L) + q.n * .37, q.L), k = Math.min(q.way.length - 2, Math.floor(p.d / 2)), [ax, az, a] = q.way[k], [bx, bz] = q.way[k + 1], u = Math.min(1, p.d / 2 - k), X = ax + (bx - ax) * u, Z = az + (bz - az) * u, S = Math.sin(a), K = Math.cos(a); if (Math.hypot(X - x, Z - z) > 150) return
      this.bikes[load + (left(q.n, hour) > .3)].put(X, .04, Z, a); C.bikes++; if (!p.stands) return put(X - S * .24, .12, Z - K * .24, a, q.n, 0, 0, 1); const e = .75 + p.door * 2.9, back = p.walks && this.returns(t, q.n, q.L); put(X + K * e - S * .3, .09, Z - S * e - K * .3, a + (back ? -1 : 1) * PI / 2, q.n, t * 5.4, p.walks ? 1 : 0, p.walks ? 0 : 12)
    }) }
    ground.now = free; this.men.end(); for (const f of this.all) f.end()
  }
  /** Is he on his way back to the bicycle? */
  private returns(t: number, n: number, L: number) { const d = (s: number) => pedal(s / lap(L) + n * .37, L).door; return d(t + .1) < d(t) }
  dispose() { ground.now = []; this.men.dispose(); for (const f of this.all) f.dispose() }
}
