import { heard, rolls, sparkAt } from '../heard'
import { wet } from '../weather'
import * as THREE from 'three'
import type { Layout } from '../../net'
import { glowMat, lacquerMat, Parts, seeded } from '../geo'
import { below, COACH, inside, lines, LONG, PLAT, trackZ, trainsAt } from '../rails'
import { cabFront, car, carriage, crowdGeometry, crowdMaterial, plate, rickshaw, rod, scooter, words } from '../vehicles'

import { METRO, type Metro } from './station'
import { along, nodes, signal, state, tiles, WALK, type Edge, type Node, type Post } from './tiles'

// Everything that moves on the real map and is not an agent: it runs in the browser only, and it keeps the rules of the road.
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3()
export class Fleet {
  m: THREE.InstancedMesh[]; n = 0
  constructor(k: Parts, public cap: number, public base: THREE.Vector3) { this.m = (['solid', 'glow'] as const).flatMap(q => { const g = k.merged(q); if (!g) return []; const o = new THREE.InstancedMesh(g, q === 'glow' ? glowMat : lacquerMat, cap); o.frustumCulled = false; o.castShadow = q === 'solid'; o.receiveShadow = true; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return [o] }) }
  begin() { this.n = 0 }
  put(x: number, y: number, z: number, turn: number, pitch = 0, long = 1) { if (this.n >= this.cap) return -1; M.compose(P.set(x - this.base.x, y, z - this.base.z), Q.setFromEuler(E.set(pitch, turn, 0, 'YXZ')), S.set(1, 1, long)); for (const o of this.m) o.setMatrixAt(this.n, M); return this.n++ }
  end() { for (const o of this.m) { o.count = this.n; o.visible = this.n > 0; o.instanceMatrix.needsUpdate = true } }
  tint(i: number, c: THREE.Color) { if (i >= 0) { this.m[0].setColorAt(i, c); if (this.m[0].instanceColor) this.m[0].instanceColor.needsUpdate = true } }
  dispose() { for (const o of this.m) { o.geometry.dispose(); o.dispose() } }
}
/** One coach of a twelve-coach local: white and purple, three wide doors on each side that never close. The sizes fit the platforms and the people who ride. */
function emu(end: 0 | 1 | -1, pan = false) {
  const k = new Parts(pan ? 64 : 60 + end), o = { L: 20.4, X: 1.61, floor: .92, foot: .84, roof: 3.56, doors: [-6.9, 0, 6.9], dw: 1.5, dh: 3.08, wins: [-9.1, -4.6, -3.4, -2.2, 2.2, 3.4, 4.6, 9.1], ww: .98, wy: [2.2, 3.02] as [number, number], skin: '#ece9e1', band: '#5f3f86', by: [1.12, 1.88] as [number, number], trim: '#e08a2c', ty: [1.91, 2.02] as [number, number], bay: [-3.45, 3.45], full: pan ? .8 : .62 }
  carriage(k, o, end); if (end) cabFront(k, o, end, 'LOCAL 12'); for (const z of [-7.4, -2.4, 2.4, 7.4]) k.box(1.5, .2, 1.4, '#8f908c', [0, 4.02, z], undefined, .05)
  if (pan) { for (const s of [-1, 1]) { k.slab(.05, .05, 1.3, '#5a5c60', [s * .45, 4.45, .2], [.62, 0, 0]); k.slab(.05, .05, 1.2, '#5a5c60', [s * .45, 5.08, .2], [-.6, 0, 0]); for (const z of [-.6, 1]) k.cyl(.05, .07, .2, '#8a4a34', [s * .45, 4.18, z], undefined, 7) } k.slab(1.8, .05, .3, '#5a5c60', [0, 5.42, -.2]) } return k
}
export class Trains {
  fleets: Fleet[]; group = new THREE.Group()
  constructor(base: THREE.Vector3) { this.fleets = [new Fleet(emu(1), 8, base), new Fleet(emu(-1), 8, base), new Fleet(emu(0), 60, base), new Fleet(emu(0, true), 32, base)]; this.group.add(...this.fleets.flatMap(f => f.m)) }
  update(l: Layout, t: number, x: number, reach: number) {
    this.fleets.forEach(f => f.begin()); const half = LONG * COACH / 2
    for (const tr of trainsAt(l, t, x - reach - half, x + reach + half)) for (let c = 0; c < LONG; c++) {
      const cx = tr.x + tr.line.way * ((LONG - 1) / 2 - c) * COACH, a = trackZ(cx + 5, tr.line.track), b = trackZ(cx - 5, tr.line.track); if (cx > lines!.tracks.x0 + 150) continue
      const turn = Math.atan2(10 * tr.line.way, (a - b) * tr.line.way), f = c === 0 ? 0 : c === LONG - 1 ? 1 : c % 3 === 1 ? 3 : 2; if (f === 3 && tr.moving > 3 && Math.abs(cx - x) < 130 && Math.random() < .0011 * (1 + wet.value * 2)) sparkAt(cx, 5.5, (a + b) / 2); this.fleets[f].put(cx, .1 + (tr.moving > .5 ? Math.sin(t * 6 + c) * .01 : 0), (a + b) / 2, turn, 0, Math.hypot(10, a - b) / 10) // the marks for the doors are measured along the map, so a slanted train is a little longer
    }
    this.fleets.forEach(f => f.end())
  }
  dispose() { this.fleets.forEach(f => f.dispose()) }
}
function metroCoach() { const k = new Parts(71), L = 21; k.box(2.9, 2.9, L, '#dfe5e8', [0, 1.95, 0], undefined, .2); k.slab(2.94, .28, L - .1, '#2d7fb8', [0, 1.15, 0]); k.slab(2.5, .4, L - .6, '#33363b', [0, .4, 0]); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) k.slab(.05, .95, i % 2 ? 1.5 : 1.9, '#dff0ff', [s * 1.46, 2.3, -8.7 + i * 2.5], undefined, 'glow'); for (const z of [-1, 1]) k.slab(2.2, 1.2, .05, '#22303a', [0, 2.5, z * (L / 2 + .01)]); return k }
export class MetroTrains {
  fleet: Fleet; group = new THREE.Group(); constructor(base: THREE.Vector3) { this.fleet = new Fleet(metroCoach(), 60, base); this.group.add(...this.fleet.m) }
  /** Two trains an hour of the town in each direction would be dull: here one passes every two minutes. They stop for a while every kilometre or so. */
  update(list: Metro[], t: number, x: number, z: number, reach: number) {
    this.fleet.begin(); for (const m of list) { if (m.box[0] > x + reach || m.box[1] < x - reach || m.box[2] > z + reach || m.box[3] < z - reach) continue
      const stops = Math.max(1, Math.round(m.total / 1100)), leg = m.total / stops, ride = leg / 13 + 9, T = stops * (ride + 18)
      for (const way of [1, -1]) for (let k = Math.floor((t - T) / 130); k <= t / 130; k++) { const s = t - k * 130 - (way > 0 ? 0 : 60); if (s < 0 || s > T) continue; const i = Math.floor(s / (ride + 18)), u = Math.min(1, (s - i * (ride + 18)) / ride), d = (i + u * u * (3 - 2 * u)) * leg; for (let c = 0; c < 6; c++) { const D = d - (c - 2.5) * 21.6; if (D < 0 || D > m.total) continue; const q = m.at(way > 0 ? D : m.total - D); if (Math.abs(q.x - x) + Math.abs(q.z - z) > reach * 1.4) continue; this.fleet.put(q.x + Math.cos(q.turn) * 2.05 * way, METRO + .16, q.z - Math.sin(q.turn) * 2.05 * way, q.turn) } } }
    this.fleet.end()
  }
  dispose() { this.fleet.dispose() }
}

/** The red city bus. */
function cityBus() {
  const k = new Parts(81), R = '#c5281f', G = '#2f3f48'; k.box(2.4, 2.55, 10.4, R, [0, 1.75, 0], undefined, .2); k.slab(2.44, .3, 10.3, '#f1e6cf', [0, 1.35, 0]); k.box(2.3, .16, 10, '#e9e2d2', [0, 3.05, 0], undefined, .06); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) if (!(s < 0 && i === 7)) k.slab(.05, .85, 1.02, i % 3 ? '#ffe0ac' : G, [s * 1.21, 2.2, -4.3 + i * 1.18], undefined, i % 3 ? 'glow' : 'solid')
  k.slab(2.1, 1.25, .05, G, [0, 2, 5.21]); k.slab(1.8, .8, .05, G, [0, 2.2, -5.21]); k.slab(1.7, .3, .06, '#ffb648', [0, 2.82, 5.22], undefined, 'glow'); for (const z of [4.1, -.4]) { // folding doors: two leaves of glass in a frame, and the step below
    k.slab(.03, 2.08, 1.12, '#3a3c42', [-1.205, 1.52, z]); k.slab(.3, .06, 1.1, '#8b8f92', [-1.12, .5, z]); for (const o of [-.27, .27]) { k.slab(.03, 1.96, .5, '#b9241c', [-1.222, 1.54, z + o]); k.slab(.02, 1.02, .38, G, [-1.24, 1.92, z + o]); k.slab(.02, .5, .38, G, [-1.24, .98, z + o]); k.slab(.03, .5, .025, '#c9c6bd', [-1.25, 1.5, z + o * .3]) } }
  for (const s of [-1, 1]) { k.slab(.02, .035, 9, '#c9c6bd', [s * 1.235, 2.12, -.1]); k.slab(.02, .05, 10.2, '#8f1f18', [s * 1.215, .82, 0]); k.box(.1, .36, .2, '#26282e', [s * 1.36, 2.3, 5.15], undefined, .04); k.slab(.3, .03, .03, '#26282e', [s * 1.25, 2.5, 5.14]); k.slab(.02, .75, .02, '#1b1c20', [s * .45, 1.78, 5.25], [0, 0, s * .5]) } k.slab(.03, 1.2, .03, '#1b1c20', [0, 2, 5.24]); for (const z of [5.29, -5.23]) k.slab(.6, .14, .02, '#efc53a', [0, .56, z]); k.box(2.42, .22, .2, '#d8d3c6', [0, .55, 5.18], undefined, .05); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) if ((i + (s > 0 ? 0 : 1)) % 2) { k.ball(.1, i % 3 ? '#8d5834' : '#b5794c', [s * .85, 2.2, -4 + i * 1.18], [.9, 1.2, 1], 'solid', 8); k.ball(.106, '#1d1716', [s * .85, 2.235, -4.02 + i * 1.18], [.92, 1.05, 1], 'solid', 7) }
  for (const z of [3.1, -3.2]) for (const s of [-1, 1]) { k.cyl(.58, .58, .03, '#1b1c20', [s * 1.2, .56, z], [0, 0, Math.PI / 2], 20); k.cyl(.48, .48, .26, '#1c1d20', [s * 1.1, .48, z], [0, 0, Math.PI / 2], 20); k.cyl(.27, .27, .27, '#9a968c', [s * 1.11, .48, z], [0, 0, Math.PI / 2], 14); k.cyl(.1, .12, .3, '#5a5c60', [s * 1.12, .48, z], [0, 0, Math.PI / 2], 8) } for (const s of [-1, 1]) { k.ball(.13, '#fff0c8', [s * .9, .85, 5.2], [1, 1, .4], 'glow', 7); k.slab(.24, .14, .05, '#ff5a3c', [s * .95, .9, -5.22], undefined, 'glow') } return k
}
/** A wheel with its tyre, rim and hub. */
function wheel(k: Parts, x: number, z: number, r: number, w: number) { const R: [number, number, number] = [0, 0, Math.PI / 2], s = Math.sign(x); k.cyl(r, r, w, '#1c1d20', [x, r, z], R, 18); k.cyl(r * .58, r * .58, w + .02, '#a8a59b', [x, r, z], R, 14); k.cyl(r * .3, r * .36, w + .05, '#5a5c60', [x + s * .01, r, z], R, 8) }
/** A goods truck as they are painted in India: a wooden crown over the windscreen, bright panels on the sides, flowers, peacock feathers and a polite request on the tail. */
function truck() {
  const k = new Parts(82), O = '#e08a2c', G = '#3f5560', N = '#1b1c20', Y = '#f0bd35', R = '#b8322a', B = '#23608c', D = '#2b2d33', disc = (r: number, c: string, x: number, y: number, z: number, s: [number, number, number] = [1, 1, 1], turn = 0) => k.add(new THREE.CircleGeometry(r, 12), c, { p: [x, y, z], s, r: [0, 0, turn] }, 'solid', 0)
  const flower = (x: number, y: number, z: number, r: number, a: string, b: string) => { for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; disc(r * .42, i % 2 ? a : b, x + Math.cos(t) * r * .62, y + Math.sin(t) * r * .62, z, [1.25, .72, 1], t) } disc(r * .3, Y, x, y, z + .003) }
  // frame and cab
  for (const s of [-1, 1]) k.slab(.14, .2, 5.9, D, [s * .42, .72, .1]); k.box(2.1, .86, 1.7, O, [0, 1.08, 2.5], undefined, .1); k.box(2.1, .14, 1.72, O, [0, 2.46, 2.49], undefined, .06); k.slab(2, .92, .06, O, [0, 1.95, 1.69])
  for (const s of [-1, 1]) {
    k.slab(.09, .95, .1, O, [s * 1, 1.95, 3.29]); k.slab(.08, .95, .1, O, [s * 1, 1.95, 1.72]); k.slab(.03, .9, 1.42, G, [s * 1.0, 1.98, 2.5]); k.slab(.05, .9, .04, N, [s * 1.01, 1.98, 2.86]); k.slab(.05, .05, 1.5, Y, [s * 1.045, 1.53, 2.5]); k.slab(.012, .74, .02, N, [s * 1.052, 1.12, 1.98]); k.slab(.012, .74, .02, N, [s * 1.052, 1.12, 3.02]); k.slab(.03, .035, .16, '#c9c6bd', [s * 1.06, 1.36, 2.14])
    rod(k, [s * 1.02, 2.3, 3.3], [s * 1.26, 2.2, 3.4], .014, .014, N, 5); rod(k, [s * 1.02, 1.62, 3.3], [s * 1.26, 1.72, 3.4], .014, .014, N, 5); k.box(.2, .42, .06, N, [s * 1.27, 1.96, 3.4], undefined, .025); k.slab(.16, .36, .01, '#b9c8ce', [s * 1.27, 1.96, 3.366])
    k.cyl(.54, .54, .4, D, [s * .86, .47, 2.3], [0, 0, Math.PI / 2], 18); k.slab(.36, .05, 1.2, D, [s * .98, 1.0, -2]); for (const e of [-1, 1]) k.slab(.36, .05, .34, D, [s * .98, .9, -2 + e * .7], [e * .7, 0, 0]); k.slab(.36, .42, .02, N, [s * .95, .46, -2.72]); k.slab(.06, .05, 1.9, '#8b8f92', [s * 1.08, .62, .3]); k.slab(.06, .05, 1.9, '#8b8f92', [s * 1.08, .4, .3]); k.box(.5, .42, .9, s > 0 ? '#3b4a5a' : D, [s * .78, .55, .5], undefined, .06)
  }
  k.slab(1.9, .9, .04, G, [0, 1.98, 3.31]); k.slab(.05, .9, .05, O, [0, 1.98, 3.325]); for (const s of [-1, 1]) k.slab(.016, .52, .016, N, [s * .4, 1.84, 3.345], [0, 0, s * .6])
  k.slab(1.5, .34, .03, N, [0, 1.17, 3.355]); for (let i = 0; i < 4; i++) k.slab(1.44, .03, .04, '#c9c6bd', [0, 1.05 + i * .08, 3.36]); k.box(2.2, .24, .16, Y, [0, .66, 3.36], undefined, .04); for (let i = 0; i < 6; i++) k.slab(.14, .235, .01, N, [-.92 + i * .368, .66, 3.443], [0, 0, .5]); plate(k, .66, 3.452, true)
  k.slab(2.1, .4, .07, R, [0, 2.7, 3.2]); k.slab(1.98, .3, .02, Y, [0, 2.7, 3.24]); k.slab(1.9, .23, .02, B, [0, 2.7, 3.25]); for (let i = 0; i < 5; i++) flower(-.72 + i * .36, 2.7, 3.265, .1, '#f3e8d2', '#e0567f'); for (let i = 0; i < 17; i++) k.ball(.045, i % 2 ? '#f0a020' : '#e8662c', [-.9 + i * .1125, 1.545 - .1 * (1 - ((i - 8) / 8) ** 2), 3.38], undefined, 'solid', 5)
  // the body: planks and posts, an open top with sacks under a sheet
  k.slab(2.2, .12, 4.4, '#6b4a30', [0, .96, -.7]); for (const s of [-1, 1]) { for (let j = 0; j < 4; j++) k.slab(.06, .37, 4.4, [O, B, O, R][j], [s * 1.08, 1.2 + j * .385, -.7]); for (let i = 0; i < 5; i++) k.slab(.05, 1.6, .1, Y, [s * 1.125, 1.77, -2.84 + i * 1.07]); k.at([s * 1.114, 0, 0], s * Math.PI / 2, () => { for (let i = 0; i < 4; i++) flower(-s * (-2.3 + i * 1.07), 1.97, .004, .15, '#f3e8d2', '#e0567f') }) }
  k.slab(2.2, 1.6, .07, O, [0, 1.77, 1.46]); k.box(2.06, .5, 4.2, '#7c7a58', [0, 2.52, -.7], undefined, .2); for (const z of [-2, -.7, .6]) k.slab(2.1, .03, .03, '#d8c9a0', [0, 2.775, z])
  // the tail
  k.at([0, 0, -2.88], Math.PI, () => {
    k.slab(2.2, 1.66, .05, O, [0, 1.77, 0]); k.slab(2.1, .3, .012, R, [0, 2.4, .028]); words(k, 'HORN OK PLEASE', 0, 2.4, .037, .034, '#fbe9b8'); k.slab(2.04, .98, .012, Y, [0, 1.7, .026]); k.slab(1.96, .9, .012, '#1f7a78', [0, 1.7, .03]); k.slab(.04, 1.0, .02, Y, [0, 1.7, .032])
    for (const s of [-1, 1]) { flower(s * .5, 1.68, .042, .24, '#f3e8d2', '#e0567f'); for (const e of [-1, 1]) for (const f of [-1, 1]) { const x = s * .5 + e * .34, y = 1.68 + f * .27, t = e * f > 0 ? -.8 : .8; disc(.12, '#2f9a4e', x, y, .038, [.62, 1.2, 1], t); disc(.07, Y, x, y, .041, [.8, 1.1, 1], t); disc(.042, B, x, y, .044) } }
    for (let i = 0; i < 10; i++) k.slab(.2, .09, .01, i % 2 ? '#fbe9b8' : R, [-.95 + i * .211, 1.06, .03]); for (const s of [-1, 1]) { k.slab(.2, .12, .03, '#ff5a3c', [s * .9, .9, .045], undefined, 'glow'); k.slab(.3, .2, .03, D, [s * .9, .9, .02]); rod(k, [s * .7, 2.56, .04], [s * .7, 2.0, .07], .012, .012, '#8b8f92', 4) } plate(k, .78, .05, true); k.box(2, .14, .1, D, [0, .6, 0], undefined, .02)
  })
  for (const s of [-1, 1]) { wheel(k, s * .95, 2.3, .45, .28); wheel(k, s * .93, -2, .45, .36); k.cyl(.17, .17, .03, '#c9c6bd', [s * .8, .95, 3.35], [Math.PI / 2, 0, 0], 14); k.ball(.13, '#fff0c8', [s * .8, .95, 3.36], [1, 1, .4], 'glow', 8); k.slab(.1, .1, .03, '#f0912c', [s * .99, .95, 3.36]) } return k
}
/** The white van of the hospital. */
export function ambulance() {
  const k = new Parts(83), W = '#f4f2ec', G = '#3f5560', N = '#1b1c20', R = '#c8322a'
  k.hull([[-2.26, .42], [2.2, .42], [2.3, .6], [2.27, 1.12], [2.02, 1.36], [1.42, 2.2], [1.2, 2.33], [-2.12, 2.35], [-2.28, 2.2], [-2.3, .6]], 1.9, W, .09); k.slab(1.62, .98, .03, G, [0, 1.76, 1.745], [-.62, 0, 0]); for (const s of [-1, 1]) k.slab(.016, .6, .016, N, [s * .36, 1.6, 1.88], [-.62, 0, s * .5])
  for (const s of [-1, 1]) {
    k.slab(.02, .2, 4.3, R, [s * .952, 1.2, -.05]); k.slab(.02, .05, 4.3, '#2d5fa8', [s * .952, 1.04, -.05]); k.slab(.016, .52, .82, G, [s * .952, 1.8, .92]); k.slab(.018, .52, .05, W, [s * .954, 1.8, 1.1]); k.slab(.016, .5, 1.0, '#dfe6e6', [s * .952, 1.8, -1.45]); for (const z of [1.42, .42, -.7]) k.slab(.01, 1.6, .015, N, [s * .953, 1.35, z]); for (const z of [.55, -.55]) k.slab(.03, .035, .16, N, [s * .96, 1.4, z]); k.slab(.03, .03, 1.9, '#8b8f92', [s * .955, 1.5, -1.4])
    k.at([s * .964, 0, -.14], s * Math.PI / 2, () => words(k, 'AMBULANCE', 0, 1.8, 0, .024, R)); rod(k, [s * .93, 1.5, 1.5], [s * 1.08, 1.56, 1.56], .014, .014, N, 5); k.box(.14, .24, .08, N, [s * 1.1, 1.62, 1.56], undefined, .03); k.slab(.11, .2, .01, '#b9c8ce', [s * 1.1, 1.62, 1.516])
    for (const z of [1.45, -1.45]) { k.cyl(.43, .43, .04, N, [s * .94, .38, z], [0, 0, Math.PI / 2], 20); k.slab(.12, .26, .02, N, [s * .87, .3, z - .47]); wheel(k, s * .87, z, .36, .22) }
    k.ball(.13, s > 0 ? '#ff4a3c' : '#6fa0ff', [s * .45, 2.46, .9], [1.7, .8, 1], 'glow', 8); k.ball(.13, '#fff0c8', [s * .7, .88, 2.27], [1.2, .9, .4], 'glow', 8); k.slab(.14, .3, .05, '#ff5a3c', [s * .75, .92, -2.31], undefined, 'glow'); k.slab(.66, .5, .02, G, [s * .38, 1.82, -2.305])
  }
  k.box(1.5, .06, .3, D2, [0, 2.38, .9], undefined, .02); k.slab(1.1, .16, .03, N, [0, .92, 2.3]); k.box(1.86, .24, .16, '#3a3c42', [0, .56, 2.28], undefined, .05); k.box(1.86, .2, .12, '#3a3c42', [0, .5, -2.3], undefined, .04); k.slab(.015, 1.7, .01, N, [0, 1.4, -2.303]); k.slab(.04, .2, .04, N, [.1, 1.3, -2.32]); plate(k, .56, 2.37); k.at([0, 0, 0], Math.PI, () => { plate(k, .72, 2.32); words(k, 'AMBULANCE', 0, 2.17, 2.318, .02, R) })
  k.at([0, 1.2, 2.25], 0, () => words(k, 'AMBULANCE', 0, 0, .03, .024, R)); return k
}
const D2 = '#2b2d33'

const at = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }, ahead = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }
type Car = { kind: number; e: Edge | null; way: 1 | -1; s: number; v: number; max: number; len: number; x: number; z: number; y: number; turn: number; tone: number; stuck: number; lane: number }
type Bus = { id: string; line: number; way: 1 | -1; s: number; v: number; rest: number; halt: number; x: number; z: number; turn: number; gone: boolean }
export type Body = { x: number; z: number }
/** Width of the footpath inside a main road, as in the worker. */
const FOOT = 1.4
const KINDS = ['auto', 'car', 'scooter', 'truck'] as const, LEN = [2.6, 4, 1.9, 6.6], RANGE = 240
export class Traffic {
  group = new THREE.Group(); private fleets: Fleet[]; private cars: Car[] = []; private busy: Fleet; private buses = new Map<string, Bus>(); private roads: Edge[] = []; private sum: number[] = []; private seen = -1; private at = { x: 1e9, z: 0 }; private r = seeded(5); private paths: { s: number[]; total: number }[] = []; beams: [number, number, number, number][] = []; private stops: Post[] = []
  constructor(public base: THREE.Vector3, n: number) {
    this.fleets = [new Fleet(rickshaw(), n, base), new Fleet(car(), n, base), new Fleet(scooter(), n, base), new Fleet(truck(), 12, base)]; this.busy = new Fleet(cityBus(), 26, base); this.group.add(...[...this.fleets, this.busy].flatMap(f => f.m))
    for (let i = 0; i < n; i++) { const q = this.r(), kind = q < .5 ? 0 : q < .74 ? 1 : q < .95 ? 2 : 3; this.cars.push({ kind, e: null, way: 1, s: 0, v: 0, max: (kind === 3 ? 6.5 : kind === 2 ? 9 : 7.6) + this.r() * 2, len: LEN[kind], x: 0, z: 0, y: 0, turn: 0, tone: Math.floor(this.r() * 7), stuck: 0, lane: this.r() }) }
  }
  /** Which roads may a car use? */
  private static fit = (e: Edge, kind: number) => e.c <= (kind === 3 ? 3 : kind === 1 ? 4 : 5) && e.w >= (kind === 3 ? 3.4 : e.one ? 1.6 : kind === 1 ? 2.5 : 1.9)
  private gather(x: number, z: number) {
    if (this.seen === state.version && Math.hypot(this.at.x - x, this.at.z - z) < 40) return; this.seen = state.version; this.at = { x, z }; this.roads = []; this.sum = []; this.stops = []; let s = 0
    for (const t of tiles.values()) { if (Math.abs(t.x - x) > RANGE + 260 || Math.abs(t.z - z) > RANGE + 260) continue; for (const e of t.edges) { if (e.c > 5 || e.L < 14 || e.w < 1.9) continue; along(e, e.L / 2, at); if (Math.hypot(at.x - x, at.z - z) > RANGE) continue; this.roads.push(e); s += e.L * [3, 3, 3, 2, 1, .5][e.c]; this.sum.push(s) } for (const p of t.posts) if (Math.hypot(p.x - x, p.z - z) < RANGE + 60) this.stops.push(p) }
  }
  private place(c: Car, first: boolean, cam: THREE.Camera) {
    if (!this.roads.length) return
    for (let i = 0; i < 6; i++) { const v = this.r() * this.sum[this.sum.length - 1]; let lo = 0, hi = this.sum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (this.sum[m] < v) lo = m + 1; else hi = m } const e = this.roads[lo]; if (!Traffic.fit(e, c.kind)) continue; const s = 4 + this.r() * (e.L - 8), d = Math.hypot(along(e, s, at).x - this.at.x, at.z - this.at.z); if (!first && d < 120) continue
      P.set(at.x - this.base.x, 1, at.z - this.base.z); if (!first && d < 200) { cam.getWorldDirection(S); const dx = at.x - (cam.position.x), dz = at.z - cam.position.z; if (dx * S.x + dz * S.z > 0) continue }
      if (this.cars.some(o => o !== c && o.e && Math.hypot(o.x - at.x, o.z - at.z) < 7)) continue; c.e = e; c.way = e.one || this.r() < .5 ? 1 : -1; c.s = s; c.v = 3; c.stuck = 0; this.spot(c, 1); return }
  }
  private spot(c: Car, k: number) {
    const e = c.e!; along(e, c.s, at); const dx = at.dx * c.way, dz = at.dz * c.way, hw = e.w >= 3.5 ? e.w - FOOT : e.w, wide = hw > 5 && !e.one, off = e.one ? hw > 3 ? (c.lane < .5 ? -1 : 1) * hw * .42 : 0 : wide ? hw * (c.lane < .5 ? .3 : .7) : Math.max(.95, Math.min(hw * .5, hw - .9))
    const x = at.x + dz * off, z = at.z - dx * off, t = Math.atan2(dx, dz); let d = t - c.turn; d = Math.atan2(Math.sin(d), Math.cos(d)); if (k === 1) { c.x = x; c.z = z; c.turn = t } else { c.x += (x - c.x) * k; c.z += (z - c.z) * k; c.turn += d * Math.min(1, k * .8) } c.y += (at.y - c.y) * (k === 1 ? 1 : .3)
  }
  private onward(c: Car) {
    const e = c.e!, n: Node = c.way > 0 ? e.b : e.a, list = n.e.filter(q => q !== e && Traffic.fit(q, c.kind) && !(q.one && q.b === n && q.a !== n)); along(e, c.way > 0 ? e.L : 0, at); const hx = at.dx * c.way, hz = at.dz * c.way
    let best: Edge | null = null, w = 0; for (const q of list) { const out = q.a === n ? 1 : -1; along(q, out > 0 ? 0 : q.L, ahead); const dot = (ahead.dx * hx + ahead.dz * hz) * out; if (dot < -.85) continue; const m = (dot > .8 ? 3 : 1) * [4, 4, 4, 3, 1.2, .5][q.c]; w += m; if (this.r() * w < m) best = q }
    const over = c.way > 0 ? c.s - e.L : -c.s; if (!best) { if (list.length || e.one) { c.e = null; return } c.way = -c.way as 1; c.s = c.way > 0 ? over : e.L - over; return }
    c.e = best; c.way = best.a === n ? 1 : -1; c.s = c.way > 0 ? over : best.L - over
  }
  /** Room in front of something at x, z that looks along dx, dz. */
  private room(x: number, z: number, dx: number, dz: number, len: number, me: unknown, people: Body[]) {
    let free = 60; for (const o of this.cars) { if (o === me || !o.e) continue; const a = o.x - x, b = o.z - z, k = a * dx + b * dz; if (k < 0 || k > 32 || Math.abs(a * dz - b * dx) > 1.25 + k * .02) continue; if (Math.sin(o.turn) * dx + Math.cos(o.turn) * dz < -.5) continue; free = Math.min(free, k - (len + o.len) / 2 - .9) }
    for (const o of this.buses.values()) { if (o === me) continue; const a = o.x - x, b = o.z - z, k = a * dx + b * dz; if (k < 0 || k > 32 || Math.abs(a * dz - b * dx) > 1.8 || Math.sin(o.turn) * dx + Math.cos(o.turn) * dz < -.3) continue; free = Math.min(free, k - (len + 10.6) / 2 - 1) }
    for (const o of people) { const a = o.x - x, b = o.z - z, k = a * dx + b * dz; if (k > 0 && k < 16 && Math.abs(a * dz - b * dx) < 1.5) free = Math.min(free, k - len / 2 - 1.6) } return free
  }
  update(l: Layout, t: number, raw: number, x: number, z: number, people: Body[], cam: THREE.Camera, dark: number, hush: (x: number, z: number, w: number) => boolean) {
    const dt = Math.min(raw, .08); this.gather(x, z); this.beams = []; [...this.fleets, this.busy].forEach(f => f.begin()); const tones = ['#e8e4da', '#8fa39a', '#a33a4e', '#33506b', '#c9c4b8', '#4f5458', '#b5b9bb'], col = new THREE.Color()
    let nr = 0; for (const c of this.cars) {
      const id = 'c' + nr++; if (!c.e || !tiles.has(c.e.tile) || Math.hypot(c.x - x, c.z - z) > RANGE + 25 || c.stuck > 14) { const first = !c.e && c.v === 0; c.e = null; this.place(c, first, cam); if (!c.e) continue }
      const e = c.e, dx = Math.sin(c.turn), dz = Math.cos(c.turn); let free = this.room(c.x, c.z, dx, dz, c.len, c, people); const end = c.way > 0 ? e.zb : e.za, left = c.way > 0 ? e.L - c.s : c.s, n = c.way > 0 ? e.b : e.a
      if (end > .1) { const d = left - end - 2.9 - c.len / 2; if (d > -1.2 && signal(n.x, n.z, t) < WALK) free = Math.min(free, Math.max(0, d)) } else if (n.e.length > 2 && left < 9) free = Math.min(free, 3.4 + left) // slower into a corner
      const want = Math.min(c.max * [1.25, 1.2, 1.1, 1, .72, .55][e.c], Math.sqrt(Math.max(0, 7.6 * Math.max(0, free - .3)))); c.v += THREE.MathUtils.clamp(want - c.v, -9 * dt, 2.6 * dt); if (free < .3) c.v = 0; c.stuck = c.v < .2 && !(end > .1 && signal(n.x, n.z, t) < WALK + 4) ? c.stuck + dt : 0; c.s += c.v * c.way * dt; if (c.s > e.L || c.s < 0) this.onward(c); if (!c.e) continue; this.spot(c, 1 - Math.exp(-dt * (2 + c.v))); if (below(c.x, c.z)) continue; rolls(id, KINDS[c.kind], c.x, c.y, c.z, c.turn, c.v, c.len, free < 3.2, dt)
      if (hush(c.x, c.z, c.len / 2 + .7)) continue; const f = this.fleets[c.kind], i = f.put(c.x, .07 + c.y, c.z, c.turn); if (c.kind === 1 || c.kind === 2) f.tint(i, col.set(tones[c.tone])); if (dark > .05) this.beams.push([c.x + Math.sin(c.turn) * (c.len / 2 + 2.3), c.y + .13, c.z + Math.cos(c.turn) * (c.len / 2 + 2.3), c.turn])
    }
    this.runBuses(l, t, dt, x, z, people, dark, hush); [...this.fleets, this.busy].forEach(f => f.end())
  }
  /** The bus lines: from the stand at the station to the end of the line and back, one every few minutes. They stop at their halts and at red lights. */
  private runBuses(_l: Layout, t: number, dt: number, x: number, z: number, people: Body[], dark: number, hush: (x: number, z: number, w: number) => boolean) {
    const B = lines!.buses; if (!this.paths.length) this.paths = B.map(b => { const s = [0]; for (let i = 1; i < b.path.length; i++) s.push(s[i - 1] + Math.hypot(b.path[i][0] - b.path[i - 1][0], b.path[i][1] - b.path[i - 1][1])); return { s, total: s[s.length - 1] } })
    const point = (n: number, d: number) => { const { s, total } = this.paths[n], p = B[n].path; d = Math.max(0, Math.min(total, d)); let i = 1; while (i < s.length - 1 && s[i] < d) i++; const k = (d - s[i - 1]) / (s[i] - s[i - 1] || 1), L = s[i] - s[i - 1] || 1; at.x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k; at.z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k; at.dx = (p[i][0] - p[i - 1][0]) / L; at.dz = (p[i][1] - p[i - 1][1]) / L; return at }
    const EVERY = 170, V = 6.2; B.forEach((b, n) => {
      const st = lines!.stations[b.at]; if (st && Math.hypot(st.x - x, 0) > 2600) return; const { total } = this.paths[n], T = total / V + 34
      for (const way of [1, -1] as const) for (let k = Math.floor((t - n * 23 - T) / EVERY); k * EVERY + n * 23 <= t; k++) {
        const id = n + ':' + way + ':' + k; if (this.buses.has(id) || this.buses.size >= this.busy.cap) continue; const age = t - n * 23 - k * EVERY - (way > 0 ? 0 : 60); if (age < 0 || age > T) continue; const d = way > 0 ? Math.max(0, age - 28) * V : total - age * V; if (d < 0 || d > total) continue; const q = point(n, d); if (Math.hypot(q.x - x, q.z - z) > 330) continue
        if ([...this.buses.values()].some(o => Math.hypot(o.x - q.x, o.z - q.z) < 14)) continue; this.buses.set(id, { id, line: n, way, s: d, v: way > 0 && age < 28 ? 0 : 5, rest: way > 0 && age < 28 ? 28 - age : 0, halt: -1, x: q.x, z: q.z, turn: Math.atan2(q.dx * way, q.dz * way), gone: false })
      }
    })
    for (const o of [...this.buses.values()]) {
      const b = B[o.line], { total } = this.paths[o.line], hw = b.half >= 3.5 ? b.half - FOOT : b.half; if (Math.hypot(o.x - x, o.z - z) > 420) { this.buses.delete(o.id); continue }
      const dx = Math.sin(o.turn), dz = Math.cos(o.turn); let free = this.room(o.x, o.z, dx, dz, 10.6, o, people)
      for (const p of this.stops) { const a = p.cx - o.x, c = p.cz - o.z, k = a * dx + c * dz; if (k > 0 && k < 34 && Math.abs(a * dz - c * dx) < p.w + 1.5 && -Math.sin(p.face) * dx - Math.cos(p.face) * dz > .6 && signal(p.nx, p.nz, t) < WALK) free = Math.min(free, k - 8.3) }
      const next = b.halts.filter(h => (h - o.s) * o.way > -.5 && h !== o.halt).sort((p, q) => (p - q) * o.way)[0]; if (next !== undefined) { const d = (next - o.s) * o.way; free = Math.min(free, d + .4); if (d < 1 && o.v < .6) { o.halt = next; o.rest = 9 } }
      if (o.way < 0) free = Math.min(free, o.s + .4); if (o.rest > 0) { o.rest -= dt; o.v = 0 } else { const want = Math.min(9, Math.sqrt(Math.max(0, 6 * Math.max(0, free - .2)))); o.v += THREE.MathUtils.clamp(want - o.v, -8 * dt, 1.7 * dt); if (free < .2) o.v = 0 }
      o.s += o.v * o.way * dt; if (o.s > total - 1) { this.buses.delete(o.id); continue } if (o.way < 0 && o.s < 1.2) { if (o.halt !== -9) { o.halt = -9; o.rest = 22 } else if (o.rest <= 0) { this.buses.delete(o.id); continue } }
      point(o.line, o.s); const ux = at.dx * o.way, uz = at.dz * o.way, side = Math.max(.6, Math.min(hw - 1.45, hw * .6)), k = 1 - Math.exp(-dt * (.8 + o.v * .55)); let d = Math.atan2(ux, uz) - o.turn; d = Math.atan2(Math.sin(d), Math.cos(d)); o.x += (at.x + uz * side - o.x) * k; o.z += (at.z - ux * side - o.z) * k; o.turn += d * k * .8; rolls('b' + o.id, 'bus', o.x, 0, o.z, o.turn, o.v, 10.6, free < 3 && o.rest <= 0, dt)
      if (hush(o.x, o.z, 5.4)) continue; this.busy.put(o.x, .07, o.z, o.turn); if (dark > .05) this.beams.push([o.x + Math.sin(o.turn) * 7.6, .13, o.z + Math.cos(o.turn) * 7.6, o.turn])
    }
  }
  /** For the crowd: is something driving close by? */
  near(x: number, z: number) { return this.cars.some(c => c.e && Math.hypot(c.x - x, c.z - z) < 4) }
  dispose() { this.fleets.forEach(f => f.dispose()); this.busy.dispose() }
}

const TOPS = ['#c8432f', '#e07b2c', '#e8ae3c', '#5f8f56', '#2f7f94', '#7a4f94', '#d9698a', '#f3e8d2', '#f6ead2', '#2f8f84', '#8fa86a', '#a9cbd2'], LOWS = ['#2f3448', '#4a4648', '#8a6a4a', '#3f5a4e', '#c9b48a', '#33506b'], SKINS = ['#e2b48c', '#c58a5c', '#a2683f', '#8d5834', '#6f4326'], HAIRS = ['#1d1716', '#241b19', '#2f211b', '#8f8a84']
type Walker = { e: Edge | null; way: 1 | -1; s: number; side: 1 | -1; v: number; x: number; z: number; y: number; turn: number; steps: number; at: number; cross: number; size: number; wish: number; stand: { x: number; z: number; face: number; track: number } | null }
/** Strangers. They keep to the footpath, go round the corner on their own side, and cross only on the stripes when the light lets them. */
export class Crowd {
  group = new THREE.Group(); private m: THREE.InstancedMesh[]; private list: Walker[] = []; private roads: Edge[] = []; private sum: number[] = []; private seen = -1; private at = { x: 1e9, z: 0 }; private r = seeded(8)
  constructor(public base: THREE.Vector3, public n: number) {
    const mat = crowdMaterial(), c = new THREE.Color(); this.m = [false, true].map(saree => { const g = crowdGeometry(saree), pick = (tones: string[]) => { const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(tones[Math.floor(this.r() * tones.length)]).toArray(a, i * 3); return new THREE.InstancedBufferAttribute(a, 3) }
      g.setAttribute('aTop', pick(TOPS)); g.setAttribute('aLow', pick(saree ? TOPS : LOWS)); g.setAttribute('aSkin', pick(SKINS)); g.setAttribute('aHair', pick(HAIRS)); g.setAttribute('aPose', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); const o = new THREE.InstancedMesh(g, mat, n); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return o })
    this.group.add(...this.m); for (let i = 0; i < n; i++) this.list.push({ e: null, way: 1, s: 0, side: 1, v: .95 + this.r() * .55, x: 0, z: 0, y: 0, turn: 0, steps: this.r() * 9, at: this.r(), cross: 0, size: .93 + this.r() * .14, wish: this.r(), stand: null })
  }
  private gather(x: number, z: number) {
    if (this.seen === state.version && Math.hypot(this.at.x - x, this.at.z - z) < 30) return; this.seen = state.version; this.at = { x, z }; this.roads = []; this.sum = []; let s = 0
    for (const t of tiles.values()) { if (Math.abs(t.x - x) > 400 || Math.abs(t.z - z) > 400) continue; for (const e of t.edges) { if (e.L < 6 || e.lift) continue; along(e, e.L / 2, at); if (Math.hypot(at.x - x, at.z - z) > 130 + e.L / 2) continue; this.roads.push(e); s += e.L * [1.6, 1.6, 1.6, 1.8, 1.4, 1.1, 1.1, .5][e.c]; this.sum.push(s) } }
  }
  /** How far from the middle of the road somebody walks. */
  private off = (e: Edge) => e.w >= 3.5 && e.c <= 5 ? e.w - FOOT / 2 : e.c >= 6 ? Math.max(.1, e.w * .45) : Math.max(.3, e.w - .55)
  private place(w: Walker, i: number, first: boolean) {
    w.stand = null; const st = lines!.stations.find(s => Math.abs(s.x - this.at.x) < 240)
    if (st && i % 10 < 4) { const p = st.plats[Math.floor(this.r() * st.plats.length)], xs = p.map(q => q[0]), zs = p.map(q => q[1]); for (let k = 0; k < 14; k++) { const x = Math.min(...xs) + this.r() * (Math.max(...xs) - Math.min(...xs)), z = Math.min(...zs) + this.r() * (Math.max(...zs) - Math.min(...zs)); if (!inside(p, x, z) || (x > st.bridge.x - 16 && x < st.bridge.x + 2)) continue; let track = 0, d = 99; for (let q = 0; q < 4; q++) { const a = Math.abs(trackZ(x, q) - z); if (a < d) { d = a; track = q } } if (d < 2.9) continue; w.stand = { x, z, face: (trackZ(x, track) > z ? 0 : Math.PI) + (this.r() - .5) * 1.4, track }; w.e = null; w.x = x; w.z = z; return } }
    if (!this.roads.length) return; for (let k = 0; k < 5; k++) { const v = this.r() * this.sum[this.sum.length - 1], e = this.roads[this.sum.findIndex(q => q >= v)]; if (!e) continue; const s = this.r() * e.L; along(e, s, at); const d = Math.hypot(at.x - this.at.x, at.z - this.at.z); if (d > 135 || (!first && d < 75)) continue; w.e = e; w.s = s; w.way = this.r() < .5 ? 1 : -1; w.side = this.r() < .5 ? 1 : -1; w.cross = 0; along(e, s, at); const o = this.off(e) * w.side * w.way; w.x = at.x + at.dz * o; w.z = at.z - at.dx * o; w.y = at.y; return }
  }
  update(t: number, raw: number, x: number, z: number, busy: number, named: Body[], away: Map<number, number>, hush: (x: number, z: number, w: number) => boolean) {
    const dt = Math.min(raw, .1), n = [0, 0]; let close = 0; this.gather(x, z)
    this.list.forEach((w, i) => {
      if (w.at > busy) return; const first = !w.e && !w.stand && w.x === 0; if (w.stand ? Math.hypot(w.stand.x - x, w.stand.z - z) > 220 : !w.e || !tiles.has(w.e.tile) || Math.hypot(w.x - x, w.z - z) > 150) { w.e = null; this.place(w, i, first) }
      let walk = 0, y = .05, X = w.x, Z = w.z; if (w.stand) { y = PLAT + .01; X = w.stand.x; Z = w.stand.z; w.turn = w.stand.face; const s = away.get(w.stand.track) ?? 99; if (s < 40 + w.wish * 90 && w.at * 1.7 < 1.2 - s / 130) return }
      else if (w.e) {
        const e = w.e, end = w.way > 0 ? e.zb : e.za, left = w.way > 0 ? e.L - w.s : w.s, node = w.way > 0 ? e.b : e.a, o = this.off(e); walk = 1
        if (!w.cross && end > .1 && w.wish < .4 && Math.abs(left - end) < .35) { const s = signal(node.x, node.z, t); if (s > .8 && s < WALK - o * 2 / 1.2 - .5) { w.cross = .001; w.wish = this.r() } else walk = 0 }
        along(e, w.s, at); const nx = at.dz * w.way * w.side, nz = -at.dx * w.way * w.side; let g: number
        if (w.cross) { w.cross += 1.35 * dt; if (w.cross >= o * 2) { w.cross = 0; w.side = -w.side as 1; g = o; X = at.x - nx * o; Z = at.z - nz * o } else { g = o - w.cross; X = at.x + nx * g; Z = at.z + nz * g } w.turn = Math.atan2(-nx, -nz) }
        else {
          if (walk) w.s += w.v * w.way * dt; X = at.x + nx * o; Z = at.z + nz * o; if (walk) w.turn += Math.atan2(Math.sin(Math.atan2(at.dx * w.way, at.dz * w.way) - w.turn), Math.cos(Math.atan2(at.dx * w.way, at.dz * w.way) - w.turn)) * Math.min(1, dt * 7); else w.turn = Math.atan2(-nx, -nz)
          if (w.s > e.L || w.s < 0) { // round the corner, always along the same row of houses
            const back = Math.atan2(-at.dx * w.way, -at.dz * w.way); let best: Edge = e, bd = 9, out: 1 | -1 = w.way > 0 ? -1 : 1; for (const q of node.e) { if (q === e || q.lift) continue; const d: 1 | -1 = q.a === node ? 1 : -1; along(q, d > 0 ? 0 : q.L, ahead); let a = (Math.atan2(ahead.dx * d, ahead.dz * d) - back) * -w.side; a = ((a % 6.2832) + 6.2832) % 6.2832; if (a < bd) { bd = a; best = q; out = d } }
            w.e = best; w.way = out; w.s = out > 0 ? .01 : best.L - .01; if (best === e) w.side = -w.side as 1; w.wish = this.r()
          }
        }
        const k = 1 - Math.exp(-dt * 5), mx = (X - w.x) * k, mz = (Z - w.z) * k; w.x += mx; w.z += mz; w.steps += Math.hypot(mx, mz); w.y += (at.y - w.y) * k; X = w.x; Z = w.z; y = .05 + w.y; if (Math.hypot(mx, mz) < .15 * dt) walk = 0
        for (const p of named) { const dx = X - p.x, dz = Z - p.z, d = Math.hypot(dx, dz); if (d < 1) { const q = (1 - d) * .8 / Math.max(d, .01); X += dx * q; Z += dz * q } }
        if (below(X, Z)) return
      } else return
      if (Math.hypot(X - x, Z - z) < 40) close++; if (hush(X, Z, .75)) return; const f = i % 5 < 2 ? 1 : 0, a = n[f]++, m = this.m[f]; if (a >= this.n) return; m.setMatrixAt(a, M.compose(P.set(X - this.base.x, y, Z - this.base.z), Q.setFromEuler(E.set(0, w.turn, 0)), S.setScalar(w.size))); (m.geometry.attributes.aPose as THREE.InstancedBufferAttribute).setXYZ(a, w.steps * 5.1 + i, walk, 0)
    })
    heard.crowd = close; this.m.forEach((m, i) => { m.count = n[i]; m.instanceMatrix.needsUpdate = true; (m.geometry.attributes.aPose as THREE.InstancedBufferAttribute).needsUpdate = true })
  }
  dispose() { this.m.forEach(m => { m.geometry.dispose(); m.dispose() }) }
}
export const knots = nodes
