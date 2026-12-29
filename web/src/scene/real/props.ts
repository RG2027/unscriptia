import * as THREE from 'three'
import { crown, farTree, foliage, palmTop } from '../foliage'
import { glowMat, Parts, solidMat } from '../geo'
import { Swarm, thin, view, weld } from './far'
import { hides } from './opened'
import { tiles, type Tile } from './tiles'

// Trees, lamps, tanks and everything else that stands in the streets many times over: a few shapes, thousands of copies.
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3()
/** A stem that spreads at the root, with three branches into the crown. */
function stem(h: number, r: number) {
  const k = new Parts(3), C = '#6f5c4a'; k.cyl(r * .72, r, h, C, [0, h / 2, 0], undefined, 6); k.cyl(r, r * 1.7, .5, C, [0, .2, 0], undefined, 6); for (let i = 0; i < 3; i++) { const a = i * 2.1 + .4, L = 1.9; k.cyl(r * .3, r * .6, L, C, [Math.cos(a) * L * .32, h + L * .3, Math.sin(a) * L * .32], [Math.sin(a) * .75, 0, -Math.cos(a) * .75], 4) } return k.merged('solid')!
}
/** The stem of a palm leans a little and carries the rings of old leaves. */
function palmStem(h: number) { const k = new Parts(4), n = 5; for (let i = 0; i < n; i++) { const t = i / n, x = (q: number) => .5 * q * q - .5; k.cyl(.12 - t * .02, .15 - t * .025, h / n + .03, i % 2 ? '#8d7d69' : '#7d6d5b', [(x(t) + x(t + 1 / n)) / 2, h * (t + .5 / n), 0], [0, 0, -(x(t + 1 / n) - x(t)) / (h / n)], 6) } k.ball(.3, '#8a8a45', [0, h - .12, 0], [1, .7, 1], 'solid', 5); return k.merged('solid')! }
function lamp() { const k = new Parts(5, true); k.cyl(.06, .1, 7.4, '#5b6468', [0, 3.7, 0], undefined, 6); k.slab(.07, .07, 1.7, '#5b6468', [0, 7.35, .75], [-.08, 0, 0]); k.box(.26, .1, .62, '#ffe2ad', [0, 7.36, 1.6], undefined, .03, 'glow'); return k }
function post() { const k = new Parts(6, true); k.cyl(.06, .08, 3.4, '#3b4144', [0, 1.7, 0], undefined, 6); k.box(.34, .98, .24, '#26292c', [0, 3.4, 0], undefined, .04); k.box(.26, .5, .2, '#26292c', [0, 2.35, 0], undefined, .03); return k }
/** The shelter of a bus stop, open towards the road. */
function shelter() {
  const k = new Parts(7, true); for (const x of [-1.5, 1.5]) k.box(.09, 2.5, .09, '#b5bcbf', [x, 1.25, -.45], undefined, 0); k.box(3.6, .1, 1.5, '#c23a2c', [0, 2.55, 0], [.06, 0, 0], .03); k.slab(2.9, 1.1, .05, '#d9e0df', [0, 1.55, -.47]); k.slab(1.2, .9, .06, '#e8ae3c', [-.75, 1.58, -.44], undefined, 'glow'); k.box(2.6, .07, .4, '#8a8f92', [0, .47, -.2], undefined, .02); for (const x of [-1, 1]) k.box(.07, .45, .35, '#5b6468', [x, .22, -.2], undefined, 0)
  k.box(.07, 2.8, .07, '#5b6468', [2.1, 1.4, .35], undefined, 0); k.box(.62, .5, .06, '#c23a2c', [2.1, 2.75, .35], undefined, .02); return k
}
function tank(dark: boolean) { const k = new Parts(8); k.box(1.9, .5, 1.9, '#a59c8e', [0, .25, 0], undefined, 0); if (dark) { k.cyl(.68, .72, 1.25, '#26282b', [0, 1.1, 0], undefined, 12); k.cyl(.2, .62, .22, '#2e3034', [0, 1.83, 0], undefined, 12) } else k.box(1.8, 1.35, 1.8, '#b7ac9a', [0, 1.15, 0], undefined, .04); return k }
function room() { const k = new Parts(9); k.box(3, 2.5, 3.6, '#bdb2a0', [0, 1.25, 0], undefined, .03); k.slab(3.3, .14, 3.9, '#a79d8d', [0, 2.55, 0]); k.slab(.05, 1.9, .9, '#5d6b70', [1.51, .95, .5]); return k }

type Model = { /** Fine to coarse, each from its distance on. */ at: [number, [THREE.BufferGeometry, THREE.Material][]][]; dark?: [THREE.BufferGeometry, THREE.Material]; cap: number; reach: number; r: number; up: number }
/** Everything of one kind that stands near the viewer, whether he sees it or not. */
type Stock = { s: Swarm; cap: number; reach: number; r: number; up: number; n: number; m: Float32Array; p: Float32Array }
export class Props {
  group = new THREE.Group(); lamps: [number, number, number][] = []; private at = new THREE.Vector3(1e9, 0, 0); private seen = -1; private when = 0; private was = { x: 1e9, y: 0, z: 0, ax: 0, az: 0, turn: 0, tilt: 0 }
  private sets: Record<string, Stock> = {}
  private few: number
  constructor(level: string, rank = level) {
    this.few = { low: 5, medium: 2, high: 2 }[level] ?? 0
    const low = level === 'low', k = rank === 'ultra' ? .3 : rank === 'max' ? 1.3 : low ? .45 : level === 'medium' ? .8 : 1, tones = ['#8ea35c', '#7f9a5c', '#a3a85e'], green = foliage(level !== 'high'), models: Record<string, Model> = {}
    const A: [number, number, number, number][] = [[0, 5.1, 0, 2.1], [1.5, 4.3, .5, 1.45], [-1.3, 4.5, .9, 1.5], [.1, 4.2, -1.5, 1.5], [-.5, 6.3, -.2, 1.35]], B: typeof A = [[0, 4.6, 0, 2.3], [1.8, 5.2, -.7, 1.7], [-1.7, 5, .5, 1.8], [.2, 6.1, .7, 1.5]], wood = weld(stem(3.4, .22))
    // The leaves are cards with a picture: they are never welded, two corners at one point show different parts of it.
    for (const [name, seed, blobs, tone, fine] of [['treeA', 1, A, tones[0], false], ['treeB', 2, B, tones[1], true]] as const) { const mid: [THREE.BufferGeometry, THREE.Material] = [crown(seed, blobs, tone, low ? 6 : 9, fine), green]; models[name] = { at: [...(low ? [] : [[0, [[wood, solidMat], [crown(seed, blobs, tone, level === 'high' ? 15 : 12, fine), green]]]] as Model['at']), [low ? 0 : 30, [[wood, solidMat], mid]], [low ? 62 : 130, [[farTree(tone), green]]]], dark: mid, cap: low ? 900 : 3000, reach: 900 * k, r: 4.5, up: 4 } }
    const both = (p: Parts) => (['solid', 'glow'] as const).flatMap(q => { const g = p.merged(q); return g ? [[weld(g), q === 'glow' ? glowMat : solidMat] as [THREE.BufferGeometry, THREE.Material]] : [] }), one = (p: Parts, cap: number, reach: number, r: number, up: number, coarse?: [number, number]): Model => { const b = both(p); return { at: [[0, b], ...(coarse ? [[coarse[0], b.map(q => [thin(q[0], coarse[1]), q[1]])]] as Model['at'] : [])], dark: b[0], cap, reach: reach * k, r, up } }
    const top: [THREE.BufferGeometry, THREE.Material] = [palmTop(tones[2], 6.35, low ? 9 : 13), green]; models.palm = { at: [[0, [[weld(palmStem(6.4)), solidMat], top]]], dark: top, cap: 500, reach: 420 * k, r: 4.6, up: 4 }
    models.lamp = one(lamp(), 700, 380, 4.2, 3.7, [90, .16]); models.post = one(post(), 220, 320, 2, 2, [60, .16]); models.stop = one(shelter(), 70, 420, 2.4, 1.3, [70, .14])
    models.tankA = one(tank(true), 1600, 420, 1.6, 1, [80, .45]); models.tankB = one(tank(false), 1200, 420, 1.6, 1, [80, .45]); models.room = one(room(), 1200, 650, 2.7, 1.3, [120, .5])
    for (const [name, m] of Object.entries(models)) { const s = new Swarm(m.at.map(([from, parts]) => ({ from, parts })), m.cap, m.dark ?? null, false); this.sets[name] = { s, cap: m.cap, reach: m.reach, r: m.r, up: m.up, n: 0, m: new Float32Array(m.cap * 16), p: new Float32Array(m.cap * 4) }; this.group.add(...s.m) }
  }
  private put(name: string, d: number, x: number, y: number, z: number, turn: number, s: number, tall = 1) {
    const q = this.sets[name]; if (d > q.reach || q.n >= q.cap || hides(x, y, z, q.up * 2 * s * tall, name[0] === 't' && name[1] === 'r' || name === 'palm' ? 3.6 : 0)) return
    M.compose(P.set(x - this.at.x, y, z - this.at.z), Q.setFromEuler(E.set(0, turn, 0)), S.set(s, s * tall, s)).toArray(q.m, q.n * 16); q.p.set([x - this.at.x, y + q.up * s, z - this.at.z, q.r * s], q.n++ * 4)
  }
  /** Gathers what is near again when the viewer has moved on or new tiles have come, and picks what is in view whenever he has turned a little. */
  update(x: number, z: number, version: number, clean: (x: number, z: number) => boolean) {
    const now = performance.now(), v = view, w = this.was; if (Math.hypot(x - this.at.x, z - this.at.z) > 24 || (version !== this.seen && now - this.when > 500)) {
      this.at.set(Math.round(x), 0, Math.round(z)); this.seen = version; this.when = now; this.group.position.copy(this.at); this.lamps = []; for (const q of Object.values(this.sets)) q.n = 0; w.x = 1e9
      const list = [...tiles.values()].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); for (const t of list) this.tile(t, x, z, clean)
    }
    if (Math.abs(v.x - w.x) + Math.abs(v.y - w.y) + Math.abs(v.z - w.z) < 5 && Math.abs(v.ax - w.ax) + Math.abs(v.az - w.az) < 6 && Math.abs(Math.sin((v.turn - w.turn) / 2)) < .05 && Math.abs(v.tilt - w.tilt) < .08) return
    Object.assign(w, { x: v.x, y: v.y, z: v.z, ax: v.ax, az: v.az, turn: v.turn, tilt: v.tilt })
    for (const q of Object.values(this.sets)) { q.s.begin(); for (let i = 0; i < q.n; i++) q.s.put(M.fromArray(q.m, i * 16), this.at.x + q.p[i * 4], q.p[i * 4 + 1], this.at.z + q.p[i * 4 + 2], q.p[i * 4 + 3], 6); q.s.end() }
  }
  private tile(t: Tile, x: number, z: number, clean: (x: number, z: number) => boolean) {
    const each = (k: number, f: (X: number, Z: number, v: number, d: number) => void) => { const p = t.points[k], own = k < 2 ? t.own[k] * 3 : 1e9; if (p) for (let i = 0; i < p.length; i += 3) { if (i >= own && p[i + 2] % 7 < this.few) continue /* of the trees that the map does not know a weak computer draws fewer */; const X = t.x + p[i], Z = t.z + p[i + 1]; if (clean(X, Z)) f(X, Z, p[i + 2], Math.hypot(X - x, Z - z)) } }
    each(0, (X, Z, v, d) => { const s = .72 + (v % 32) / 50; this.put(v % 2 ? 'treeA' : 'treeB', d, X, 0, Z, v * .3, s, .9 + (v % 7) * .05); }); each(1, (X, Z, v, d) => this.put('palm', d, X, 0, Z, v * .3, .85 + (v % 20) / 50, .85 + (v % 13) / 30))
    each(2, (X, Z, v, d) => { const f = v / 255 * Math.PI * 2; this.put('lamp', d, X, 0, Z, f, 1); if (d < 300) this.lamps.push([X + Math.sin(f) * 1.6, 7.3, Z + Math.cos(f) * 1.6]) }); each(4, (X, Z, v, d) => this.put('stop', d, X, 0, Z, v / 255 * Math.PI * 2, 1))
    for (const p of t.posts) this.put('post', Math.hypot(p.x - x, p.z - z), p.x, 0, p.z, p.face, 1)
    const d = t.tanks; for (let i = 0; i < d.length; i += 3) this.put(i % 2 ? 'tankA' : 'tankB', Math.hypot(t.x + d[i] - x, t.z + d[i + 2] - z), t.x + d[i], d[i + 1], t.z + d[i + 2], i, 1)
    const r = t.rooms; for (let i = 0; i < r.length; i += 4) this.put('room', Math.hypot(t.x + r[i] - x, t.z + r[i + 2] - z), t.x + r[i], r[i + 1], t.z + r[i + 2], r[i + 3], 1)
  }
  /** The trees as they stand around the viewer, for the far shadows. */
  crowns() { return ['treeA', 'treeB'].map(k => ({ m: this.sets[k].m, n: this.sets[k].n, x: this.at.x, z: this.at.z })) }
  dispose() { for (const q of Object.values(this.sets)) q.s.dispose() }
}
