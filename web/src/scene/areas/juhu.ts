import * as THREE from 'three'
import { bench, DARK, lampPost, table, tree, WOOD } from '../buildings'
import { banyan, block, boat, cart, deco, garland, goods, hoarding, palm, wire } from '../city'
import { bed, fence, railway, seaRoad, stationHouse, stationRoad, STREETS, tent } from '../frame'
import { Parts, type V3 } from '../geo'
import type { Layout } from '../../net'
import type { AreaView, SignAt } from './types'

const PI = Math.PI, CREAM = '#f3e2be', LIT = '#ffcf87', STONE = '#b3a48e', SLOPE = .055, WHITE = '#f6f0e4'
export const height = (_x: number, z: number) => (z > 30 ? -(z - 30) * SLOPE : 0)

/** Chandni Studio: a round-roofed film hall with its big door open on a painted set. */
function studio(k: Parts) {
  const W = 26, D = 20, f = D / 2, H = 7; k.box(W, H, D, '#d9c4a0', [0, H / 2, 0], undefined, .08); k.slab(W + .3, .5, D + .3, STONE, [0, .25, 0]); const N = 14, edge = (i: number) => { const a = PI * i / N; return [Math.cos(a) * (W / 2 + .15), H + Math.sin(a) * 5.25] }; for (let i = 0; i < N; i++) { const [x0, y0] = edge(i), [x1, y1] = edge(i + 1); k.slab(Math.hypot(x1 - x0, y1 - y0) + .08, .16, D + .6, i % 2 ? '#7f9aa0' : '#8ba6ab', [(x0 + x1) / 2, (y0 + y1) / 2, 0], [0, 0, Math.atan2(y1 - y0, x1 - x0)]) }
  const s = new THREE.Shape(); s.moveTo(-W / 2, 0); s.absellipse(0, 0, W / 2, 5.1, PI, 0, true, 0); s.closePath(); for (const z of [-f + .1, f - .3]) k.add(new THREE.ExtrudeGeometry(s, { depth: .2, bevelEnabled: false, curveSegments: 12 }), '#d9c4a0', { p: [0, H, z] }, 'solid', .1)
  // A star of bulbs above the door.
  for (let i = 0; i < 10; i++) { const a = i * PI / 5, b = (i + 1) * PI / 5, r = i % 2 ? .75 : 1.8, q = i % 2 ? 1.8 : .75; for (let j = 0; j < 4; j++) { const t = j / 4; k.ball(.12, '#ffe2ae', [Math.sin(a) * r * (1 - t) + Math.sin(b) * q * t, H + 2.5 + Math.cos(a) * r * (1 - t) + Math.cos(b) * q * t, f + .06], undefined, 'glow', 5) } }
  k.slab(12.6, 6, .12, '#7a2f3a', [0, 3, f + .02]); k.slab(12, 5.6, .08, '#33506b', [0, 2.8, f + .08]); for (const x of [-1, 1]) { k.slab(6, 5.7, .2, '#c8604a', [x * 9.4, 2.85, f + .3]); for (let i = 0; i < 4; i++) k.slab(6, .14, .08, CREAM, [x * 9.4, .8 + i * 1.4, f + .43]) }
  // The set: a moon, paper hills, a balcony for the song, lamps and a camera on a crane.
  k.ball(1.1, '#ffeccb', [-2.6, 4.2, f + .16], [1, 1, .1], 'glow', 18); for (let i = 0; i < 16; i++) k.ball(.05, '#fffaf0', [-5.4 + (i * 2.7) % 10.8, 3 + (i * 1.3) % 2.3, f + .15], undefined, 'glow', 4); for (const [x, r, c] of [[-4, 2, '#5f7f8a'], [-1, 2.6, '#4a6a76'], [3, 2.2, '#5f7f8a']] as const) k.ball(r, c, [x, .2, f + .16], [1.4, .8, .06], 'solid', 16)
  k.box(2.8, 1.8, 1.2, '#d98b6a', [3.6, .9, f + 1], undefined, .05); for (let i = 0; i < 7; i++) k.cyl(.05, .07, .6, CREAM, [2.4 + i * .4, 2.1, f + 1.5], undefined, 6); k.slab(2.9, .1, .2, CREAM, [3.6, 2.44, f + 1.5]); k.puff(.5, '#6f8f4f', [2.2, .5, f + 1.9])
  for (const [x, z, t] of [[-5.6, 4.4, .7], [6.8, 4.6, -.8]] as const) k.at([x, 0, f + z], t + PI, () => { for (let i = 0; i < 3; i++) k.cyl(.03, .04, 2.8, DARK, [Math.cos(i * 2.1) * .4, 1.35, Math.sin(i * 2.1) * .4], [Math.sin(i * 2.1) * .28, 0, -Math.cos(i * 2.1) * .28], 5); k.box(.9, .9, .6, '#33343a', [0, 2.9, 0], undefined, .08); k.slab(.7, .7, .05, '#fff0c8', [0, 2.9, .33], undefined, 'glow'); for (const o of [-.6, .6]) k.slab(.4, .9, .04, '#33343a', [o, 2.9, .5], [0, o, 0]) })
  k.at([.4, 0, f + 5.4], 2.6, () => { k.box(1.3, .3, 1.3, DARK, [0, .3, 0], undefined, .05); for (const x of [-.6, .6]) for (const z of [-.6, .6]) k.cyl(.18, .18, .12, '#33343a', [x, .18, z], [0, 0, PI / 2], 9); k.cyl(.09, .12, 1.8, '#5b6a68', [0, 1.3, 0], undefined, 8); k.box(.16, .16, 4.4, '#e8ae3c', [0, 2.5, .7], [-.28, 0, 0], .03); k.box(.42, .5, .8, '#33343a', [0, 3.3, 2.9], undefined, .05); k.cyl(.17, .2, .4, '#1f2126', [0, 3.3, 3.4], [PI / 2, 0, 0], 10); for (const s of [-.2, .25]) k.cyl(.26, .26, .1, '#33343a', [0, 3.7, 2.9 + s], [0, 0, PI / 2], 12) }); k.pool([0, 3, f + 4], 15)
  for (const x of [-10.8, 11]) { k.box(1.3, 2, 1.1, '#8a5f3c', [x, 1, f + 2], undefined, .05); k.box(1, .8, .9, '#c8432f', [x + .2, 2.4, f + 2], undefined, .05) }
}
/** Mehfil: the white house of a film star, with a gate where people wait for a wave from the balcony. */
function mehfil(k: Parts) {
  k.box(19, 4, 8, WHITE, [0, 2.2, -1.6], undefined, .3); k.box(13, 3.8, 7, WHITE, [2, 6.2, -1.9], undefined, .3); k.box(7, 3, 6, WHITE, [4, 9.6, -2], undefined, .3); for (const [w, d, x, y, z] of [[20, 9, 0, 4.3, -1.4], [14.2, 8, 2, 8.2, -1.7], [8, 7, 4, 11.2, -1.9]] as const) k.box(w, .3, d, '#d9c4a0', [x, y, z], undefined, .1)
  for (let i = 0; i < 5; i++) { const x = -7.4 + i * 3.3; k.slab(2.4, 2.7, .08, '#8fa39a', [x, 2, 2.42]); k.slab(2.1, 2.4, .06, LIT, [x, 1.95, 2.46], undefined, 'glow'); k.slab(.06, 2.4, .05, WHITE, [x, 1.95, 2.5]) } for (let i = 0; i < 4; i++) { const x = -2.6 + i * 3; k.slab(2, 2.5, .06, LIT, [x, 6.1, 1.64], undefined, 'glow'); k.slab(.06, 2.5, .05, WHITE, [x, 6.1, 1.68]) } k.slab(5, 1.8, .06, LIT, [4, 9.6, 1.04], undefined, 'glow')
  // The balcony.
  k.cyl(3.6, 3.6, .3, '#d9c4a0', [2, 4.5, 1.6], undefined, 28); for (let i = 0; i < 15; i++) { const a = (i - 7) * .2; k.cyl(.06, .08, .85, WHITE, [2 + Math.sin(a) * 3.4, 5.06, 1.6 + Math.cos(a) * 3.4], undefined, 7) } for (let i = 0; i < 15; i++) { const a = (i - 7) * .2; k.at([2, 5.5, 1.6], a, () => k.slab(.74, .1, .2, '#d9c4a0', [0, 0, 3.4])) }
  for (const x of [-8.4, -5]) { k.cyl(.2, .24, 3.9, WHITE, [x, 2.1, 3.6], undefined, 10) } bed(k, -9.6, 4.4, 1, ['#d9698a', '#f6ead2']); bed(k, 9.8, 4.4, 1, ['#d9698a', '#f6ead2']); k.puff(1, '#6f8f4f', [11, 1, 0]); k.puff(1.1, '#6f8f4f', [-11, 1, -1])
  // The wall, the brass gate and the flowers that arrive every day.
  for (const s of [-1, 1]) { k.box(8.4, 1.7, .4, WHITE, [s * 8, .85, 6], undefined, .06); k.box(8.6, .18, .6, '#d9c4a0', [s * 8, 1.76, 6], undefined, .04); k.box(.9, 2.9, .9, WHITE, [s * 3.2, 1.45, 6], undefined, .08); k.ball(.36, '#ffdf9e', [s * 3.2, 3.2, 6], undefined, 'glow', 9); k.lamp([s * 3.2, 3, 6.4], 6); for (let i = 0; i < 14; i++) k.ball(.24, i % 3 ? '#6f8f4f' : '#d9487a', [s * (4.4 + i * .56), 1.95 + (i % 2) * .14, 6.1], undefined, 'solid', 6); for (let i = 0; i < 9; i++) { k.cyl(.04, .04, 2.2, '#c9a24a', [s * (.25 + i * .28), 1.2, 6], undefined, 5); k.ball(.07, '#e8c46a', [s * (.25 + i * .28), 2.34 + Math.sin(i * .35) * .2, 6], undefined, 'solid', 5) } for (const y of [.4, 2]) k.slab(2.6, .08, .08, '#c9a24a', [s * 1.4, y, 6]) }
  for (let i = 0; i < 7; i++) k.ball(.14, ['#f0a02a', '#d9483a', '#d9698a'][i % 3], [-1.6 + i * .5, .16, 6.5], undefined, 'solid', 6)
}
function front(l: Layout, ox: number) {
  const k = new Parts(61, ox)
  k.at([20, 0, -5.4], 0, () => mehfil(k))
  for (const [x, w, n, wall, trim] of [[-66, 14, 6, '#f2dfc4', '#2f7f7a'], [-51, 14, 5, '#a9cdd0', '#c8604a'], [51, 14, 6, '#efd9a7', '#33506b'], [66, 13, 5, '#dcb3bf', '#8a4a3a']] as const) k.at([x, 0, -4.5], 0, () => deco(k, w, 10, { floors: n, wall, trim, ground: 'plain' })); k.at([-31, 0, -4.5], 0, () => deco(k, 10, 10, { floors: 4, wall: '#b9d3b6', trim: '#8a4a3a' }))
  // Juhu Pav Bhaji: an iron plate as wide as a cart wheel, butter in towers, and steam.
  k.at([-17.6, 0, -4.5], 0, () => {
    deco(k, 15, 10, { floors: 2, wall: '#f0b98d', trim: '#c8432f', ground: 'none', tower: 1.8 }); const f = 5; k.slab(14.2, 3.2, .1, '#c8432f', [0, 1.75, f]); for (const x of [-4.8, 0, 4.8]) { { k.slab(4, 1.9, .06, LIT, [x, 2.2, f + .08], undefined, 'glow'); k.aside(43 + x * 7, () => goods(k, x, 0.72, f + .13, 3.6, 2)) } } k.box(6, 1, 1.1, '#8f9496', [3.4, .5, f + .7], undefined, .05); k.cyl(1.05, .95, .12, '#33343a', [2.2, 1.06, f + .7], undefined, 22); k.ball(.8, '#c8552f', [2.2, 1.12, f + .7], [1, .2, 1], 'solid', 14); for (let i = 0; i < 6; i++) k.ball(.1, i % 2 ? '#f5d77a' : '#6d8a4a', [2.2 + Math.cos(i) * .4, 1.28, f + .7 + Math.sin(i) * .4], undefined, 'solid', 5); for (let i = 0; i < 10; i++) k.box(.32, .2, .3, '#e0a868', [4 + (i % 5) * .38, 1.12 + Math.floor(i / 5) * .2, f + .7], undefined, .07); for (let i = 0; i < 3; i++) k.box(.3, .3, .3, '#f5d77a', [5.2 + i * .3, 1.16, f + .35], undefined, .04)
    for (let i = 0; i < 28; i++) k.box(.5, .07, 1.7, i % 2 ? CREAM : '#c8432f', [-6.75 + i * .5, 3.3, f + .85], [.24, 0, 0], .02)
  })
  l.tables.filter(t => Math.abs(t[0] - ox) < 80).forEach(([x, z], i) => table(k, x - ox, z, '#f0e0c2', i % 2 ? '#c8432f' : undefined))
  seaRoad(k, { free: [-20], wall: [], shore: 'none', bloom: ['#d9487a', '#f5bd3a', '#f6ead2'] })
  // The beach: a long row of palms, food carts, mats, parasols, boats, and a camel of painted wood for photos.
  const on = (x: number, z: number, fn: () => void, turn = 0) => k.at([x, height(x, z), z], turn, fn)
  for (let x = -77; x < 80; x += 6.4) palm(k, x + k.rand(-1.2, 1.2), 28.8 + k.rand(-.4, .8), k.rand(1, 1.35)); for (const [x, c, g] of [[-59.3, '#e0a33a', 'ice'], [-55, '#c8432f', 'bhel'], [-3.3, '#2f7f7a', 'ice'], [1.2, '#7a4f94', 'corn'], [50.7, '#d9698a', 'ice'], [55.2, '#2f7f94', 'coconut'], [25, '#e07b2c', 'chai']] as const) on(x, 33.4, () => cart(k, 0, 0, PI, c, g))
  for (const [x, z, a] of [[-48, 40, '#c8432f'], [-30, 38.4, '#2f7f94'], [-14, 42, '#e8ae3c'], [12, 40.6, '#7a4f94'], [36, 41, '#d9698a'], [64, 40, '#2f8f84']] as const) on(x, z, () => { k.cyl(.04, .05, 2.5, WOOD, [0, 1.2, 0], undefined, 6); tent(k, 2.2, 1.55, .62, a, CREAM, 10); k.slab(2.4, .05, 1.7, a, [1.6, .06, .3]); k.slab(2.4, .06, .24, CREAM, [1.6, .06, .8]) })
  for (const [x, z, t, c] of [[-70, 45, .4, '#c8432f'], [-34, 46.4, -.3, '#2f7f94'], [42, 46.6, .5, '#e8ae3c'], [73, 45, -.2, '#5f8f56']] as const) on(x, z, () => boat(k, c), t)
  on(-20, 34.4, () => { const S = '#c99a5a'; k.ball(1, S, [0, 1.75, 0], [1.35, .75, .7], 'solid', 14); k.ball(.52, S, [.1, 2.45, 0], [1, 1, .8], 'solid', 10); for (const x of [-.85, .85]) for (const z of [-.35, .35]) k.cyl(.12, .1, 1.4, S, [x, .7, z], undefined, 7); k.cyl(.17, .25, 1.4, S, [1.5, 2.5, 0], [0, 0, -.45], 8); k.ball(.32, S, [1.95, 3.15, 0], [1.35, .85, .8], 'solid', 9); k.box(1.1, .12, 1.3, '#c8432f', [.1, 2.62, 0], undefined, .04); garland(k, [1.35, 2.4, .3], [1.9, 2.8, .3], .25, ['#f0a02a', '#d9483a'], 8, .07); for (const z of [-.22, .22]) k.ball(.05, DARK, [2.15, 3.25, z], undefined, 'solid', 5) }, .5)
  on(24, 37.4, () => { for (let i = 0; i < 3; i++) k.box(1.6 - i * .45, .5, 1.6 - i * .45, '#d9b878', [0, .25 + i * .48, 0], undefined, .08); for (const a of [-1, 1]) for (const b of [-1, 1]) { k.cyl(.26, .3, .9, '#d9b878', [a * 1, .45, b * 1], undefined, 9); k.add(new THREE.ConeGeometry(.32, .4, 9), '#cfae6e', { p: [a, 1.08, b] }) } k.cyl(.015, .015, .7, WOOD, [0, 1.8, 0], undefined, 4); k.slab(.34, .2, .02, '#c8432f', [.18, 2.05, 0]) })
  const P: V3[] = [[-74, 0, 31], [-44, 0, 31], [-14, 0, 31], [16, 0, 31], [46, 0, 31], [76, 0, 31]]; P.forEach(p => k.cyl(.06, .09, 4.4, WOOD, [p[0], 2.2, p[2]], undefined, 6)); for (let i = 0; i < 5; i++) for (let s = 0; s < 3; s++) { const a = P[i][0] + s * 10; if (s) k.cyl(.05, .07, 4.2, WOOD, [a, 2.1, 31], undefined, 6); wire(k, [a, 4.2, 31], [a + 10, 4.2, 31], .8); for (let j = 0; j < 15; j++) { const t = j / 15; k.ball(.085, ['#ffdf9e', '#ff9c6a', '#9ed8c8', '#ffc46a'][j % 4], [a + 10 * t, 4.12 - Math.sin(t * PI) * .8, 31], undefined, 'glow', 5) } } for (let x = -60; x < 76; x += 17) k.pool([x, 3.6, 32.4], 12)
  return k
}
function inland(l: Layout, ox: number) {
  const k = new Parts(62, ox)
  for (const [x, z, w, n, c, t, turn] of [[-59, -30.8, 24, 4, '#efd9a7', '#c8604a', 0], [-59, -15.6, 24, 5, '#b9d3b6', '#33506b', PI], [20, -30.8, 32, 4, '#f2dfc4', '#2f7f7a', 0], [20, -16, 32, 2, '#e8a08a', '#8a4a3a', PI], [57, -30.8, 24, 4, '#a9cdd0', '#5f7f56', 0], [57, -15.6, 24, 5, '#cfc7a0', '#c8604a', PI]] as const) k.at([x, 0, z], turn, () => block(k, w, turn && x === 20 ? 4 : 6, n, c, t))
  const shop = (x: number, w: number, n: number, c: string, t: string) => k.at([x, 0, -38], PI, () => block(k, w, 7, n, c, t)); shop(-66, 13, 4, '#dcb3bf', '#7a4f94'); shop(-51, 14, 3, '#efcf7c', '#2f7f7a'); shop(-28.6, 16, 3, '#a9cdd0', '#c8604a'); shop(-11.4, 15, 4, '#f0b98d', '#33506b'); shop(12, 16, 3, '#cfc7a0', '#8a4a3a'); shop(29, 15, 4, '#efd9a7', '#5f7f56'); shop(51, 14, 3, '#e8a08a', '#33506b'); shop(66, 13, 4, '#b9d3b6', '#c8432f')
  stationRoad(k, [-68, -48, -38, -2.6, 4, 21, 38, 58, 72], [-75, -44.6, -30, -8, 6, 36, 52, 66]); for (const x of [-37, -20, -3]) lampPost(k, x, -23 + (x % 2 ? 2.6 : -2.6)); for (const x of [8, 22, 34, -66, -52, 48, 64]) lampPost(k, x, -25.6)
  for (const [x, z] of [[-47, -23.4], [47.4, -23.2], [-68, -23], [20, -23], [68, -23]]) tree(k, x, z, 1.15, '#7f9a4a'); for (const x of [-34, -24, -12]) palm(k, x, -20.4, .8)
  for (const [x, w, n, c, t] of [[-14, 26, 2, '#d8c3a0', '#33506b'], [18, 24, 3, '#cdb48c', '#8a4a3a'], [52, 26, 2, '#dcb3bf', '#5f7f56'], [-52, 26, 3, '#c9a990', '#2f7f7a']] as const) k.at([x, 0, -108], 0, () => block(k, w, 5, n, c, t, false)); hoarding(k, 65, 8.6, -64, 0, 11, 6, 3); k.at([65, 0, -76], 0, () => block(k, 20, 22, 5, '#f2dfc4', '#c8604a')); return k
}
function grove(l: Layout, ox: number) {
  const k = new Parts(63, ox); railway(k, '#c79a78', '#a9846a'); stationHouse(k, '#dcb3bf', '#7a4f94', '#94543f'); k.at([-60, 0, -80], 0, () => studio(k))
  l.benches.filter(b => Math.abs(b[0] - ox) < 80).forEach(([x, z, f]) => bench(k, x - ox, z, f, '#7a4f94')); for (const [x, z] of [[-40, -64], [-37, -71], [-39, -80], [-33, -76], [-27, -80], [-24, -71], [-19, -76], [-17, -66], [-16.6, -85], [-41, -90], [-34, -89], [-26, -89.4]]) palm(k, x, z, k.rand(1, 1.45)); banyan(k, -17, -90, .9); fence(k, -44, -13, -60.4, -28); bed(k, -30, -70, 1.1, ['#d9487a', '#f6ead2']); bed(k, -22.6, -66.6, 1, ['#f5bd3a', '#d9483a'])
  k.at([-35.4, 0, -76.4], .4, () => { for (const x of [-1.2, 1.2]) for (const z of [-.9, .9]) k.cyl(.06, .08, 2.5, WOOD, [x, 1.25, z], undefined, 6); for (const s of [-1, 1]) k.box(3.2, .16, 1.7, '#a8935a', [0, 2.8, s * .7], [s * .5, 0, 0], .04); k.box(2.4, .9, .7, '#a8744a', [0, .45, .7], undefined, .03); for (let i = 0; i < 12; i++) k.ball(.17, i % 3 ? '#8fa03f' : '#a8a84a', [-.95 + (i % 6) * .37, 1.05 + Math.floor(i / 6) * .22, .7], [1, 1.15, 1], 'solid', 7) }); return k
}
const sign = (text: string, bg: string, ink: string, w: number, h: number, x: number, y: number, z: number, face = 0): SignAt => ({ text, bg, ink, w, h, p: [x, y, z] as V3, face })
export const view: AreaView = {
  parts: [front, inland, grove], height, beach: { x0: -80, x1: 80, z0: 29.4, z1: 54, drop: SLOPE },
  ground: [...STREETS, [4, 38, -66, -57.2, .05, 'tile', 5], [-44, -13.5, -94, -60.4, .04, 'grass', 9], [-75, -45, -72, -57.2, .045, 'tile', 6], [-29.4, -26.6, -86, -60, .06, 'path', 4]],
  signs: [
    sign('Juhu Pav Bhaji', '#c8432f', '#fff1d2', 6, .7, -17.6, 4.05, 1.42), sign('Mehfil', '#c9a24a', '#4e3526', 2, .5, 14.4, 1.05, .84), sign('Chandni Film Studio', '#7a2f3a', '#ffeccb', 8, .9, -60, 6.7, -69.78),
    sign('Juhu', '#f0b93a', '#2b2f45', 4.4, .8, 21, 5.4, -69.52), sign('Juhu', '#f0b93a', '#2b2f45', 2.6, .7, 13, 4.2, -88.4), sign('Juhu', '#f0b93a', '#2b2f45', 2.2, .55, 20, 2.9, -98.2), sign('Coconut Grove', '#5f7f56', '#fff1d2', 4.6, .6, -28, 2.5, -60.2)],
  boxes: [[-59, -4.5, 15.5, 5, 21], [-23, -4.5, 13.5, 5, 14], [20, -7, 11, 4.4, 10], [58, -4.5, 15.5, 5, 21], [21, -75, 17.5, 6.6, 8], [-59, -30.8, 12, 3, 14], [-59, -15.6, 12, 3, 17], [20, -30.8, 16, 3, 14], [20, -16, 16, 2, 8], [57, -30.8, 12, 3, 14], [57, -15.6, 12, 3, 17], [-59, -38, 15, 3.6, 13], [-20, -38, 16.5, 3.6, 13], [20, -38, 17, 3.6, 13], [59, -38, 15, 3.6, 13], [-60, -80, 13.2, 10.2, 12], [65, -76, 10, 11, 17]],
}
