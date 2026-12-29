import * as THREE from 'three'
import { get } from '../../net'
import { bearers, during, ground, lap, pedal, roundOf, works, YARDS, type Yard } from '../dabba'
import { lacquerMat, Parts } from '../geo'
import { frameOf, lines, STAIR, type Frame } from '../rails'
import { weekday } from './busy'
import { dayOff } from './feast'
import { Fleet, People } from './moving'
import { route } from './rites'
import { along, roofAt, tiles, wetAt, type Edge } from './tiles'

// The dabbawalas as one sees them: men in white with a cap, bicycles hung with lunch boxes, crates of forty on the head, and the sorting on the ground beside the station. Where and when is said in dabba.ts. Loaded with scenes.ts.
const PI = Math.PI, STEEL = '#c3c8ca', CODE = ['#c8432f', '#e8ae3c', '#2f7fae', '#3f8f5a', '#f2efe6', '#7a3f8c'], man = (n: number) => { const k = n * 7 % 600; return 29000 + k - k % 5 + 2 + n % 3 }
/** A lunch box: steel or in a cloth bag, with its painted mark on the lid. */
function box(k: Parts, x: number, y: number, z: number, n: number) { const bag = n % 3 === 1; k.cyl(.078, .078, .22, bag ? ['#5a4a7a', '#7a3a30', '#3f5a4a', '#8a6a3a'][n % 4] : STEEL, [x, y, z], undefined, 8); k.cyl(.08, .08, .02, bag ? '#d8d2c2' : '#dfe3e4', [x, y + .115, z], undefined, 8); k.cyl(.04, .04, .01, CODE[n % 6], [x, y + .13, z], undefined, 5) }
/** The long wooden crate with forty of them. */
function crate() { const k = new Parts(91), W = '#a5703f'; k.slab(.66, .04, 2.1, W, [0, .06, 0]); for (const s of [-1, 1]) { k.slab(.035, .2, 2.1, '#8f5f36', [s * .33, .14, 0]); k.slab(.7, .2, .035, '#8f5f36', [0, .14, s * 1.05]); k.slab(.12, .05, .5, W, [s * .2, .02, 0]) } for (let i = 0; i < 40; i++) box(k, -.24 + i % 4 * .16, .2 + (i % 7 === 3 ? .03 : 0), -.92 + Math.floor(i / 4) * .204, i * 5 + i % 4); return k }
/** His bicycle, with boxes on the handlebar and on both sides of the carrier. */
function cycle(many: number) {
  const k = new Parts(92), N = '#1b1c20', rod = (a: [number, number, number], b: [number, number, number], r = .014, c = N) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); k.cyl(r, r, L, c, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [q.x, q.y, q.z], 6) }
  for (const z of [-.56, .56]) { k.add(new THREE.TorusGeometry(.33, .02, 6, 22), '#17181b', { p: [0, .35, z], r: [0, PI / 2, 0] }); k.add(new THREE.TorusGeometry(.305, .008, 4, 22), '#b9bfc2', { p: [0, .35, z], r: [0, PI / 2, 0] }); for (let i = 0; i < 6; i++) k.slab(.006, .6, .006, '#a9afb2', [0, .35, z], [i * PI / 6, 0, 0]); k.cyl(.03, .03, .09, '#8b8f92', [0, .35, z], [0, 0, PI / 2], 7) }
  rod([0, .35, -.56], [0, .84, -.24]); rod([0, .3, -.06], [0, .92, -.26]); rod([0, .82, -.22], [0, .86, .36]); rod([0, .3, -.06], [0, .8, .38]); rod([0, .35, -.56], [0, .3, -.06]); rod([0, .35, .56], [0, 1.02, .34]); rod([-.28, 1.05, .28], [.28, 1.05, .28], .013, '#9aa0a3'); for (const s of [-1, 1]) { rod([s * .28, 1.05, .28], [s * .27, 1.04, .14], .017, '#17181b'); rod([s * .05, .35, -.56], [s * .1, .78, -.62], .009); k.slab(.07, .02, .05, '#3a2f2a', [s * .1, .3 - s * .13, -.06 + s * .05]) }
  k.box(.19, .07, .27, '#3a2a20', [0, .96, -.27], undefined, .03); k.slab(.24, .02, .44, '#4a4c50', [0, .79, -.62]); k.cyl(.05, .05, .06, '#fff0c8', [0, .94, .44], [PI / 2, 0, 0], 8); k.slab(.05, .05, .02, '#b8322a', [0, .7, -.86])
  for (let i = 0; i < many; i++) { const s = i % 2 ? 1 : -1; if (i < many * .7) box(k, s * (.17 + (i >> 1) % 2 * .15), .44 + Math.floor(i / 8) % 3 * .25, -.84 + (i >> 2) % 3 * .19, i * 3 + 1); else box(k, s * (.12 + (i >> 1) % 3 * .12), .84 - i % 3 * .02, .37 + (i >> 1) % 2 * .1, i * 7) } return k
}
/** The handcart that two of them push from the station into the streets. */
function cart() { const k = new Parts(93), W = '#8f5f36'; k.slab(1.05, .07, 2.7, W, [0, .72, 0]); for (const s of [-1, 1]) { k.add(new THREE.TorusGeometry(.42, .03, 6, 20), '#2a2420', { p: [s * .6, .46, 0], r: [0, PI / 2, 0] }); for (let i = 0; i < 4; i++) k.slab(.02, .8, .04, W, [s * .6, .46, 0], [i * PI / 4, 0, 0]); k.slab(.05, .05, 1.1, W, [s * .42, .8, -1.8], [-.12, 0, 0]); k.slab(.04, .16, 2.7, W, [s * .52, .82, 0]) } k.cyl(.03, .03, 1.2, '#4a4c50', [0, .46, 0], [0, 0, PI / 2], 7); k.slab(.95, .045, .045, W, [0, .88, -2.3]); for (let i = 0; i < 66; i++) box(k, -.4 + i % 6 * .16, .88 + (i > 41 ? .24 : 0), (i > 41 ? -.6 : -1.18) + Math.floor((i > 41 ? i - 42 : i) / 6) * .19 + (i > 41 ? .2 : 0), i * 5 + 2); return k }
type Tour = { way: [number, number, number][]; L: number; n: number }
const at = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }, FOOT = 1.4
/** Is a piece of ground free of houses, roads and water? roads: x, z and half the width, again and again. */
const clear = (x: number, z: number, roads: number[]) => { for (let a = -5; a <= 5; a += 2.5) for (let b = -2.3; b <= 4.8; b += 2.3) if (roofAt(x + a, z + b) > 0 || wetAt(x + a, z + b)) return false; for (let i = 0; i < roads.length; i += 3) if (Math.hypot(Math.max(0, Math.abs(roads[i] - x) - 5), Math.max(0, z - 2.6 - roads[i + 1], roads[i + 1] - z - 4.7)) < roads[i + 2] + .2) return false; return true }
export class Dabbawalas {
  group = new THREE.Group(); private men: People; private full: Fleet; private light: Fleet; private crates: Fleet; private carts: Fleet; private tours: Tour[] = []; private at = { x: 1e9, z: 0, t: 0 }; private yards = new Map<string, [number, number] | null>(); count = { men: 0, crates: 0, cycles: 0 }
  constructor(base: THREE.Vector3, private some: number) { this.men = new People(Math.round(70 * some), base, true); this.full = new Fleet(cycle(30), 26, base, lacquerMat, 1.4, [[26, .06], [70, .16]]); this.light = new Fleet(cycle(8), 26, base, lacquerMat, 1.4, [[26, .06], [70, .16]]); this.crates = new Fleet(crate(), 40, base, lacquerMat, 1.4, [[20, .07], [60, .2]]); this.carts = new Fleet(cart(), 4, base, lacquerMat, 2.4, [[26, .08], [70, .2]]); this.group.add(this.men.group, ...this.full.m, ...this.light.m, ...this.crates.m, ...this.carts.m); Object.assign((window as unknown as { town?: object }).town ?? {}, { dabba: () => ({ ...this.count, tours: this.tours.length, yards: YARDS.map(y => [y.area, this.yards.get(y.area)]) }) }) }
  private frame(y: { area: string; corr: string }): Frame | null { for (const s of lines?.stations ?? []) { const f = frameOf(s); if (f.area === y.area && f.key[0] === y.corr) return f } return null }
  private search: { area: string; k: number; roads: number[] } | null = null
  /** Where they sort: the free ground nearest to the foot of the stairs, looked for bit by bit. The sources name the station, not the spot. */
  private yard(y: Yard): [number, number] | null {
    const had = this.yards.get(y.area); if (had !== undefined) return had; const f = this.frame(y); if (!f) return null; const b = f.s.bridge, [x, z] = f.out(b.x - STAIR - 4, b.z[0]), box = f.box
    if (this.search?.area !== y.area) { let ready = 0; const roads: number[] = []; for (const t of tiles.values()) { const a = Math.abs(t.x - x), c = Math.abs(t.z - z); if (a <= 250 && c <= 250) ready++; if (a > 430 || c > 430) continue; for (const e of t.edges) if (!e.lift && e.c < 6) for (let d = 0; d <= e.L; d += 3) { along(e, d, at); roads.push(at.x, at.z, e.w) } } if (!ready) return null; this.search = { area: y.area, k: 6, roads } }
    const S = this.search; for (let n = 0; n < 60; n++, S.k++) { if (S.k > 3600) { this.yards.set(y.area, null); this.search = null; return null } const r = 2.6 * Math.sqrt(S.k), a = S.k * 2.39996, X = x + Math.sin(a) * r, Z = z + Math.cos(a) * r, [p, q] = f.in(X, Z); if (p > box[0] - 6 && p < box[1] + 6 && q > box[2] - 5 && q < box[3] + 5) continue; if (clear(X, Z, S.roads)) { this.yards.set(y.area, [X, Z]); this.search = null; return [X, Z] } } return null
  }
  /** The streets that somebody takes with his bicycle, near the viewer. */
  private idle = 0
  private plan(x: number, z: number, t: number) {
    if (Math.hypot(x - this.at.x, z - this.at.z) < 60 && Math.abs(t - this.at.t) < 25 && (this.tours.length || ++this.idle % 40)) return; this.at = { x, z, t }; const list: { e: Edge; d: number }[] = []; for (const q of tiles.values()) if (Math.abs(q.x - x) < 330 && Math.abs(q.z - z) < 330) for (const e of q.edges) { if (e.lift || e.c < 2 || e.c > 5 || e.w < 2.4 || e.L < 25) continue; along(e, e.L / 2, at); const d = Math.hypot(at.x - x, at.z - z); if (d < 190 && Math.abs(Math.sin(at.x * 12.9898 + at.z * 78.233) * 43758.5453) % 1 < .3) list.push({ e, d }) }
    const used = new Set<Edge>(); this.tours = []; for (const { e } of list.sort((a, b) => a.d - b.d)) { if (this.tours.length >= 9 * this.some) break; if (used.has(e)) continue; const parts = route(e, 230), way: Tour['way'] = []; for (const p of parts) used.add(p.e); for (const { e: q, back } of parts) for (let d = 0; d < q.L; d += 2) { along(q, back ? q.L - d : d, at); const s = back ? -1 : 1, o = Math.max(.7, q.w >= 3.5 ? q.w - FOOT - .75 : q.w * .55), dx = at.dx * s, dz = at.dz * s; way.push([at.x + dz * o, at.z - dx * o, Math.atan2(dx, dz)]) } if (way.length > 20) { along(e, 0, at); this.tours.push({ way, L: way.length * 2, n: Math.floor(Math.abs(at.x * 3.1 + at.z * 7.7)) % 997 }) } }
  }
  update(t: number, x: number, z: number, hour: number, cam: THREE.Camera, hush: (x: number, z: number) => boolean) {
    const l = get().layout, C = this.count = { men: 0, crates: 0, cycles: 0 }; if (!l) return; const on = hour > 8.3 && hour < 18.2 && works(weekday(l, t), dayOff(t)); this.men.begin(cam); for (const f of [this.full, this.light, this.crates, this.carts]) f.begin(); const free: [number, number][] = []
    const put = (X: number, y: number, Z: number, turn: number, n: number, phase = 0, walk = 0, look = 0) => { if (hush(X, Z)) return; C.men++; this.men.put(X, y, Z, turn, man(n), phase, walk, look + 200) }, down = (f: Fleet, X: number, y: number, Z: number, turn: number, pitch = 0) => { f.put(X, y, Z, turn, pitch) }
    if (on) {
      const clock = (s: number) => ((l.startHour + s / l.minute / 60) % 24 + 24) % 24
      for (const y of YARDS) {
        const f = this.frame(y); if (!f) continue; const [fx, fz] = f.out(f.s.bridge.x, f.s.bridge.z[0]), far = Math.hypot(fx - x, fz - z); if (far > y.reach + 200) continue
        // --- by bicycle around the station ---
        const round = roundOf(y, hour); if (round && far < y.reach) { this.plan(x, z, t); const heavy = round === 'fetch' ? hour > 9.2 : round === 'bring' ? hour < 12.75 : round === 'empty' ? hour > 14 : hour < 17.3
          this.tours.forEach((q, i) => { if (round === 'bring' && i % 4 === 3) { const s = ((t * .95 + q.n * 7) % (q.L - 8)) + 4, [X, Z, a] = q.way[Math.floor(s / 2)], S = Math.sin(a), K = Math.cos(a), r = s % 2; down(this.carts, X + S * r - K * .5, .03, Z + K * r + S * .5, a); C.cycles++; for (const e of [-1, 1]) put(X + S * (r - 2.7) + K * (e * .3 - .5), .05, Z + K * (r - 2.7) - S * (e * .3 - .5), a, q.n + e, t * 5 + e, .8, 10); return } // two behind a handcart
            const p = pedal(t / lap(q.L) + q.n * .37, q.L), k = Math.min(q.way.length - 2, Math.floor(p.d / 2)), [ax, az, a] = q.way[k], [bx, bz] = q.way[k + 1], u = Math.min(1, p.d / 2 - k), X = ax + (bx - ax) * u, Z = az + (bz - az) * u, S = Math.sin(a), K = Math.cos(a); if (Math.hypot(X - x, Z - z) > 150) return; down(heavy ? this.full : this.light, X, .04, Z, a); C.cycles++
            if (!p.stands) return put(X - S * .24, SEAT, Z - K * .24, a, q.n, 0, 0, 1); const e = .75 + p.door * 2.9; put(X + K * e - S * .3, .09, Z - S * e - K * .3, a + (p.walks && !goes(t, q) ? -1 : 1) * PI / 2, q.n, t * 5.4, p.walks ? 1 : 0, p.walks ? 0 : 12) }) }
        if (far > 420) continue
        // --- crates on the platforms ---
        for (const b of bearers(l, f, t, clock)) if (Math.hypot(b.x - x, b.z - z) < 130) { put(b.x, b.y + .01, b.z, b.turn, b.n + 40, b.gone * 5.1, b.walks ? 1 : 0, b.crate.y > b.y + 1 ? 7 : 0); down(this.crates, b.crate.x, b.crate.y, b.crate.z, b.crate.turn); C.crates++ }
        // --- sorting on the ground ---
        const s = y.sorts.find(q => during(hour, q)), g = s && this.yard(y); if (!s || !g || Math.hypot(g[0] - x, g[1] - z) > 220) continue; free.push(g); const [gx, gz] = g, k = Math.min(1, Math.min(hour - s[0], s[1] - hour) / .25), many = Math.round((5 + 7 * this.some) * (.4 + .6 * k)), rows = Math.round(2 + 4 * k)
        for (let i = 0; i < rows; i++) { down(this.crates, gx - 3.4 + i % 3 * 3.1, .04, gz - 1.1 + Math.floor(i / 3) * 2.6, PI / 2 + (i * 7 % 3 - 1) * .06); C.crates++ } for (let i = 0; i < 7; i++) { down(i % 3 ? this.full : this.light, gx - 4.6 + i * 1.05, .04, gz + 3.7, .1 + i % 3 * .05); C.cycles++ }
        for (let i = 0; i < many; i++) { const beat = t / 7 + i * .37, step = Math.floor(beat), u = beat - step, sp = (j: number): [number, number] => { const h = Math.abs(Math.sin(j * 127.1 + i * 311.7) * 43758.5) % 1, c = Math.floor(h * rows); return [gx - 3.4 + c % 3 * 3.1 + (h * 13 % 1 - .5) * 1.7, gz - 1.1 + Math.floor(c / 3) * 2.6 + (h * 7 % 1 < .5 ? .78 : -.78)] }, [ax, az] = sp(step), [bx, bz] = sp(step + 1), L = Math.hypot(bx - ax, bz - az), v = Math.min(1, Math.max(0, (u - .62) / .38)), c = Math.round((ax - gx + 3.4) / 3.1)
          if (v > 0 && L > .6) put(ax + (bx - ax) * v, .05, az + (bz - az) * v, Math.atan2(bx - ax, bz - az), i + 80, v * L * 5, 1); else put(ax, .05, az, Math.atan2(gx - 3.4 + c * 3.1 - ax, Math.round((az - gz + 1.1) / 2.6) * 2.6 - 1.1 + gz - az), i + 80, t * 2, 0, i % 3 ? 12 : 9) }
      }
    }
    ground.now = free; this.men.end(); for (const f of [this.full, this.light, this.crates, this.carts]) f.end()
  }
  dispose() { ground.now = []; this.men.dispose(); for (const f of [this.full, this.light, this.crates, this.carts]) f.dispose() }
}
/** So high his feet hang when he sits on the saddle. */
const SEAT = .12
/** On the way to the door, or back from it? */
const goes = (t: number, q: Tour) => pedal((t + .3) / lap(q.L) + q.n * .37, q.L).door >= pedal(t / lap(q.L) + q.n * .37, q.L).door
