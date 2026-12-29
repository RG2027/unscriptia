import * as THREE from 'three'
import { get } from '../../net'
import { bearers, during, ground, lap, pedal, roundOf, works, YARDS } from '../dabba'
import { lacquerMat, Parts } from '../geo'
import { weekday } from './busy'
import { dayOff } from './feast'
import { Fleet, People } from './moving'
import { bicycle, frameAt, Grounds, Tours, type Tour } from './rounds'

// The dabbawalas as one sees them: men in white with a cap, bicycles hung with lunch boxes, crates of forty on the head, and the sorting on the ground beside the station. Where and when is said in dabba.ts. Loaded with scenes.ts.
const PI = Math.PI, STEEL = '#c3c8ca', CODE = ['#c8432f', '#e8ae3c', '#2f7fae', '#3f8f5a', '#f2efe6', '#7a3f8c'], man = (n: number) => { const k = n * 7 % 600; return 29000 + k - k % 5 + 2 + n % 3 }
/** A lunch box: steel or in a cloth bag, with its painted mark on the lid. */
function box(k: Parts, x: number, y: number, z: number, n: number) { const bag = n % 3 === 1; k.cyl(.078, .078, .22, bag ? ['#5a4a7a', '#7a3a30', '#3f5a4a', '#8a6a3a'][n % 4] : STEEL, [x, y, z], undefined, 8); k.cyl(.08, .08, .02, bag ? '#d8d2c2' : '#dfe3e4', [x, y + .115, z], undefined, 8); k.cyl(.04, .04, .01, CODE[n % 6], [x, y + .13, z], undefined, 5) }
/** The long wooden crate with forty of them. */
function crate() { const k = new Parts(91), W = '#a5703f'; k.slab(.66, .04, 2.1, W, [0, .06, 0]); for (const s of [-1, 1]) { k.slab(.035, .2, 2.1, '#8f5f36', [s * .33, .14, 0]); k.slab(.7, .2, .035, '#8f5f36', [0, .14, s * 1.05]); k.slab(.12, .05, .5, W, [s * .2, .02, 0]) } for (let i = 0; i < 40; i++) box(k, -.24 + i % 4 * .16, .2 + (i % 7 === 3 ? .03 : 0), -.92 + Math.floor(i / 4) * .204, i * 5 + i % 4); return k }
/** His bicycle, with boxes on the handlebar and on both sides of the carrier. */
function cycle(many: number) {
  const k = bicycle(92); for (let i = 0; i < many; i++) { const s = i % 2 ? 1 : -1; if (i < many * .7) box(k, s * (.17 + (i >> 1) % 2 * .15), .44 + Math.floor(i / 8) % 3 * .25, -.84 + (i >> 2) % 3 * .19, i * 3 + 1); else box(k, s * (.12 + (i >> 1) % 3 * .12), .84 - i % 3 * .02, .37 + (i >> 1) % 2 * .1, i * 7) } return k
}
/** The handcart that two of them push from the station into the streets. */
function cart() { const k = new Parts(93), W = '#8f5f36'; k.slab(1.05, .07, 2.7, W, [0, .72, 0]); for (const s of [-1, 1]) { k.add(new THREE.TorusGeometry(.42, .03, 6, 20), '#2a2420', { p: [s * .6, .46, 0], r: [0, PI / 2, 0] }); for (let i = 0; i < 4; i++) k.slab(.02, .8, .04, W, [s * .6, .46, 0], [i * PI / 4, 0, 0]); k.slab(.05, .05, 1.1, W, [s * .42, .8, -1.8], [-.12, 0, 0]); k.slab(.04, .16, 2.7, W, [s * .52, .82, 0]) } k.cyl(.03, .03, 1.2, '#4a4c50', [0, .46, 0], [0, 0, PI / 2], 7); k.slab(.95, .045, .045, W, [0, .88, -2.3]); for (let i = 0; i < 66; i++) box(k, -.4 + i % 6 * .16, .88 + (i > 41 ? .24 : 0), (i > 41 ? -.6 : -1.18) + Math.floor((i > 41 ? i - 42 : i) / 6) * .19 + (i > 41 ? .2 : 0), i * 5 + 2); return k }
export class Dabbawalas {
  group = new THREE.Group(); private men: People; private full: Fleet; private light: Fleet; private crates: Fleet; private carts: Fleet; private streets: Tours; private grounds = new Grounds(); count = { men: 0, crates: 0, cycles: 0 }
  constructor(base: THREE.Vector3, private some: number) { this.streets = new Tours(some); this.men = new People(Math.round(70 * some), base, true); this.full = new Fleet(cycle(30), 26, base, lacquerMat, 1.4, [[26, .06], [70, .16]]); this.light = new Fleet(cycle(8), 26, base, lacquerMat, 1.4, [[26, .06], [70, .16]]); this.crates = new Fleet(crate(), 40, base, lacquerMat, 1.4, [[20, .07], [60, .2]]); this.carts = new Fleet(cart(), 4, base, lacquerMat, 2.4, [[26, .08], [70, .2]]); this.group.add(this.men.group, ...this.full.m, ...this.light.m, ...this.crates.m, ...this.carts.m); Object.assign((window as unknown as { town?: object }).town ?? {}, { dabba: () => ({ ...this.count, tours: this.streets.tours.length, yards: YARDS.map(y => [y.area, this.grounds.found.get(y.area)]) }) }) }
  update(t: number, x: number, z: number, hour: number, cam: THREE.Camera, hush: (x: number, z: number) => boolean) {
    const l = get().layout, C = this.count = { men: 0, crates: 0, cycles: 0 }; if (!l) return; const on = hour > 8.3 && hour < 18.2 && works(weekday(l, t), dayOff(t)); this.men.begin(cam); for (const f of [this.full, this.light, this.crates, this.carts]) f.begin(); const free: [number, number][] = []
    const put = (X: number, y: number, Z: number, turn: number, n: number, phase = 0, walk = 0, look = 0) => { if (hush(X, Z)) return; C.men++; this.men.put(X, y, Z, turn, man(n), phase, walk, look + 200) }, down = (f: Fleet, X: number, y: number, Z: number, turn: number, pitch = 0) => { f.put(X, y, Z, turn, pitch) }
    if (on) {
      const clock = (s: number) => ((l.startHour + s / l.minute / 60) % 24 + 24) % 24
      for (const y of YARDS) {
        const f = frameAt(y.area, y.corr); if (!f) continue; const [fx, fz] = f.out(f.s.bridge.x, f.s.bridge.z[0]), far = Math.hypot(fx - x, fz - z); if (far > y.reach + 200) continue
        // --- by bicycle around the station ---
        const round = roundOf(y, hour); if (round && far < y.reach) { this.streets.plan(x, z, t); const heavy = round === 'fetch' ? hour > 9.2 : round === 'bring' ? hour < 12.75 : round === 'empty' ? hour > 14 : hour < 17.3
          this.streets.tours.forEach((q, i) => { if (round === 'bring' && i % 4 === 3) { const s = ((t * .95 + q.n * 7) % (q.L - 8)) + 4, [X, Z, a] = q.way[Math.floor(s / 2)], S = Math.sin(a), K = Math.cos(a), r = s % 2; down(this.carts, X + S * r - K * .5, .03, Z + K * r + S * .5, a); C.cycles++; for (const e of [-1, 1]) put(X + S * (r - 2.7) + K * (e * .3 - .5), .05, Z + K * (r - 2.7) - S * (e * .3 - .5), a, q.n + e, t * 5 + e, .8, 10); return } // two behind a handcart
            const p = pedal(t / lap(q.L) + q.n * .37, q.L), k = Math.min(q.way.length - 2, Math.floor(p.d / 2)), [ax, az, a] = q.way[k], [bx, bz] = q.way[k + 1], u = Math.min(1, p.d / 2 - k), X = ax + (bx - ax) * u, Z = az + (bz - az) * u, S = Math.sin(a), K = Math.cos(a); if (Math.hypot(X - x, Z - z) > 150) return; down(heavy ? this.full : this.light, X, .04, Z, a); C.cycles++
            if (!p.stands) return put(X - S * .24, SEAT, Z - K * .24, a, q.n, 0, 0, 1); const e = .75 + p.door * 2.9; put(X + K * e - S * .3, .09, Z - S * e - K * .3, a + (p.walks && !goes(t, q) ? -1 : 1) * PI / 2, q.n, t * 5.4, p.walks ? 1 : 0, p.walks ? 0 : 12) }) }
        if (far > 420) continue
        // --- crates on the platforms ---
        for (const b of bearers(l, f, t, clock)) if (Math.hypot(b.x - x, b.z - z) < 130) { put(b.x, b.y + .01, b.z, b.turn, b.n + 40, b.gone * 5.1, b.walks ? 1 : 0, b.crate.y > b.y + 1 ? 7 : 0); down(this.crates, b.crate.x, b.crate.y, b.crate.z, b.crate.turn); C.crates++ }
        // --- sorting on the ground ---
        const s = y.sorts.find(q => during(hour, q)), g = s && this.grounds.at(y.area, y.corr); if (!s || !g || Math.hypot(g[0] - x, g[1] - z) > 220) continue; free.push(g); const [gx, gz] = g, k = Math.min(1, Math.min(hour - s[0], s[1] - hour) / .25), many = Math.round((5 + 7 * this.some) * (.4 + .6 * k)), rows = Math.round(2 + 4 * k)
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
