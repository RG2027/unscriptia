import * as THREE from 'three'
import { bench, DARK, lampPost, table, tree, WOOD } from '../buildings'
import { banyan, block, boat, cart, deco, garland, goods, hoarding, palm, pane, wire } from '../city'
import { bazaar, fence, pitch, railway, seaRoad, stationHouse, stationRoad, STREETS } from '../frame'
import { Parts, type V3 } from '../geo'
import type { Layout } from '../../net'
import type { AreaView, SignAt } from './types'

const PI = Math.PI, CREAM = '#f3e2be', LIT = '#ffcf87', BRICK = '#b0644a', STONE = '#b3a48e', SLOPE = .055, GOLD = ['#f0a02a', '#f5bd3a', '#e8812a']
export const height = (x: number, z: number) => (x < -38 && z > 30 ? -(z - 30) * SLOPE : 0)

/** The cotton mill: brick halls under a saw-tooth roof, and a chimney that you can see from the train. */
function mill(k: Parts) {
  const W = 29, D = 21, f = D / 2, H = 7.4; k.box(W, H, D, BRICK, [0, H / 2, 0], undefined, .08); k.slab(W + .3, .6, D + .3, STONE, [0, .3, 0])
  for (const [y, h] of [[3.9, .22], [7.2, .4]]) k.slab(W + .3, h, D + .3, '#d99a70', [0, y, 0])
  for (const [turn, w, dist] of [[0, W, f], [PI, W, f], [PI / 2, D, W / 2], [-PI / 2, D, W / 2]] as const) k.at([0, 0, 0], turn, () => { const n = Math.floor(w / 3); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 3; for (const y of [2.2, 5.5]) { if (turn === -PI / 2 && y < 3 && Math.abs(x) < 2) continue; k.slab(1.9, 2.3, .08, '#d99a70', [x, y, dist + .02]); k.slab(1.6, 2, .06, (i * 7 + y * 2) % 3 < 2 ? LIT : '#5f7682', [x, y, dist + .06], undefined, (i * 7 + y * 2) % 3 < 2 ? 'glow' : 'solid'); for (const o of [-.4, 0, .4]) k.slab(.05, 2, .05, DARK, [x + o, y, dist + .1]); for (const o of [-.5, 0, .5]) k.slab(1.6, .05, .05, DARK, [x, y + o, dist + .1]) } k.box(.5, H, .3, '#a2583f', [x + 1.5, H / 2, dist + .08], undefined, .04) } })
  // Saw teeth: a steep glass side to the north and a long tiled side to the south.
  for (let i = 0; i < 7; i++) { const x = -W / 2 + 2.07 + i * 4.14, s = new THREE.Shape([[-2.05, 0], [2.05, 0], [-1.7, 2.7]].map(p => new THREE.Vector2(p[0], p[1]))); k.add(new THREE.ExtrudeGeometry(s, { depth: D - .4, bevelEnabled: false }), BRICK, { p: [x, H, -f + .2] }, 'solid', .1); k.slab(4.7, .14, D, i % 2 ? '#8d4a38' : '#99533f', [x + .22, H + 1.44, 0], [0, 0, -.623]); for (let j = 0; j < 7; j++) k.slab(.08, 2.1, 2.3, j % 3 ? LIT : '#7f9aa0', [x - 1.96, H + 1.3, -f + 1.9 + j * 2.88], [0, 0, -.12], j % 3 ? 'glow' : 'solid') }
  // The big door to the lane, the water tower and the chimney.
  k.at([-W / 2, 0, 0], -PI / 2, () => { k.slab(4.6, 4.3, .12, '#d99a70', [0, 2.15, .04]); k.slab(3.8, 3.7, .08, DARK, [0, 1.85, .1]); k.slab(1.8, 3.4, .1, '#2f7f7a', [-2.1, 1.75, .3], [0, .5, 0]); k.slab(1.8, 3.4, .1, '#2f7f7a', [2.1, 1.75, .3], [0, -.5, 0]); k.slab(3, 2.9, .05, '#e8b878', [0, 1.6, .15], undefined, 'glow'); k.pool([0, 4.4, 1.5], 9); for (let i = 0; i < 5; i++) k.box(.95, .7, .8, i % 2 ? '#f6ead2' : '#efe0c0', [4.2 + (i % 3) * 1, .38 + Math.floor(i / 3) * .7, 1.1], undefined, .18) })
  k.at([W / 2 - 3.4, 0, -f + 3.6], 0, () => { k.box(3, 5, 3, BRICK, [0, 2.5 + H, 0], undefined, .06); const h = 25; for (let i = 0; i < 10; i++) { const r = 1.35 - i * .062; k.cyl(r - .062, r, h / 10 + .02, i % 2 ? '#a65a42' : BRICK, [0, H + 4 + (i + .5) * h / 10, 0], undefined, 14) } for (const q of [.12, .5, .9]) k.cyl(1.42 - q * .6, 1.42 - q * .6, .4, CREAM, [0, H + 4 + h * q, 0], undefined, 14); k.cyl(1.05, .8, .8, '#8d4a38', [0, H + 4 + h, 0], undefined, 14) })
  k.at([-W / 2 + 4, H + 2.6, f - 4], 0, () => { for (const x of [-1, 1]) for (const z of [-1, 1]) k.slab(.14, 4, .14, '#5b6a68', [x, 1, z]); k.cyl(1.7, 1.7, 2.2, '#5f8f8a', [0, 4, 0], undefined, 14); k.add(new THREE.ConeGeometry(1.95, .9, 14), '#4f7a76', { p: [0, 5.5, 0] }) })
}
/** The theatre: a drum of a building with a fan of fins and a play on every board. */
function theatre(k: Parts) {
  const f = 5; k.box(24, 9.5, 10, '#d98b6a', [0, 4.75, 0], undefined, .2); k.box(24.3, .5, 10.3, CREAM, [0, 9.6, 0], undefined, .1); k.cyl(6.4, 6.4, 12, '#e8a884', [0, 6, 1], undefined, 32); for (const y of [4.6, 11.8]) k.cyl(6.65, 6.65, .4, CREAM, [0, y, 1], undefined, 32)
  for (let i = 0; i < 9; i++) { const a = (i - 4) * .27; k.at([0, 0, 1], a, () => { k.box(.34, 7.6, .7, i % 2 ? CREAM : '#7a2f3a', [0, 8.4, 6.5], undefined, .08); if (i < 8) k.at([0, 0, 0], .135, () => k.slab(1.25, 5.6, .06, LIT, [0, 8, 6.42], undefined, 'glow')) }) }
  k.cyl(7.4, 7.4, .5, '#7a2f3a', [0, 4.1, 1.4], undefined, 32); for (let i = 0; i < 27; i++) { const a = (i - 13) * .085; k.ball(.09, '#ffe2ae', [Math.sin(a) * 7.3, 3.82, 1.4 + Math.cos(a) * 7.3], undefined, 'glow', 5) } for (let i = 0; i < 5; i++) k.at([0, 0, 1], (i - 2) * .36, () => { k.slab(1.7, 2.8, .08, '#5a2a34', [0, 1.5, 6.4]); k.slab(1.4, 2.5, .06, LIT, [0, 1.45, 6.46], undefined, 'glow') })
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const x = s * (8 + i * 2.5); k.box(1.9, 2.9, .12, DARK, [x, 2.2, f + .06], undefined, .03); k.slab(1.7, 2.7, .05, ['#2f7f94', '#e8a33c', '#7a4f94', '#c8432f'][(s + 1) + i], [x, 2.2, f + .13]); if (i) { k.ball(.42, '#f6ead2', [x, 2.6, f + .14], [1, 1.25, .15], 'solid', 10); for (const o of [-.15, .15]) k.ball(.07, DARK, [x + o, 2.7, f + .2], [1, .6, .3], 'solid', 6) } else { k.ball(.38, '#8d5834', [x, 2.5, f + .14], [1, 1.2, .15], 'solid', 10); k.ball(.42, '#1d1716', [x, 2.8, f + .13], [1, .8, .15], 'solid', 10) } k.slab(1.3, .22, .04, CREAM, [x, 1.3, f + .17]); for (const y of [6.6]) pane(k, x, y + .4, f + .04, 1.3, 1.7) }
  for (let i = 0; i < 3; i++) k.cyl(7 - i * .4, 7.2 - i * .4, .16, STONE, [0, .08 + i * .14, 1.2], undefined, 32); k.pool([0, 3.6, 8.6], 14)
}
function front(l: Layout, ox: number) {
  const k = new Parts(41, ox)
  k.at([20, 0, -4.5], 0, () => theatre(k))
  for (const [x, w, n, wall, trim] of [[-66, 14, 4, '#b9d3b6', '#8a4a3a'], [-51, 14, 3, '#efcf7c', '#c8604a'], [-10, 13, 4, '#dcb3bf', '#33506b'], [51, 14, 5, '#a9cdd0', '#8a4a3a'], [66, 13, 4, '#f0b98d', '#2f7f7a']] as const) k.at([x, 0, -4.5], 0, () => deco(k, w, 10, { floors: n, wall, trim }))
  // Aai's Misal House: brass pots in the window and a long board of prices.
  k.at([-24.4, 0, -4.5], 0, () => {
    deco(k, 14, 10, { floors: 2, wall: '#f0c98a', trim: '#a33a2e', ground: 'none', tower: 1.8 }); const f = 5; k.slab(13.2, 3.2, .1, '#a33a2e', [0, 1.75, f]); for (const x of [-4.8, 0, 4.8]) { { k.slab(3.6, 2.2, .06, LIT, [x, 2.05, f + .08], undefined, 'glow'); k.aside(38 + x * 7, () => goods(k, x, 0.72, f + .13, 3.2, 2)) } for (const o of [-.9, .9]) k.slab(.06, 2.2, .05, CREAM, [x + o, 2.05, f + .12]) } k.box(5.2, 1, .8, '#a8744a', [-4, .5, f + .5], undefined, .04); for (let i = 0; i < 5; i++) { k.cyl(.3, .24, .42, '#d9a441', [-5.8 + i * .9, 1.22, f + .5], undefined, 12); k.cyl(.33, .33, .05, '#e8bd62', [-5.8 + i * .9, 1.44, f + .5], undefined, 12); k.ball(.24, ['#c8432f', '#8fa84a', '#e8c88a'][i % 3], [-5.8 + i * .9, 1.42, f + .5], [1, .4, 1], 'solid', 8) }
    for (let i = 0; i < 26; i++) k.box(.5, .07, 1.7, i % 2 ? CREAM : '#a33a2e', [-6.25 + i * .5, 3.3, f + .85], [.24, 0, 0], .02); garland(k, [-6.4, 3.1, f + 1.75], [0, 3.1, f + 1.75], .35, GOLD, 26, .075); garland(k, [0, 3.1, f + 1.75], [6.4, 3.1, f + 1.75], .35, GOLD, 26, .075)
  })
  l.tables.filter(t => Math.abs(t[0] - ox) < 80).forEach(([x, z], i) => table(k, x - ox, z, '#e9d9b8', i % 2 ? undefined : '#a33a2e'))
  seaRoad(k, { free: [-20], wall: [[-38, 80]], shore: 'blocks', bloom: ['#f0a02a', '#f5bd3a', '#d9483a'] })
  for (const [x, c, g] of [[-6, '#e0a33a', 'chai'], [22, '#2f7f7a', 'coconut'], [55, '#c8432f', 'corn']] as const) cart(k, x, 22.4, 0, c, g)
  // Dadar Chowpatty: a fishing beach with drying boats, a view deck and paper lanterns.
  const on = (x: number, z: number, fn: () => void, turn = 0) => k.at([x, height(x, z), z], turn, fn)
  for (const [x, z, t, c] of [[-71.5, 41.5, .4, '#2f7f94'], [-66.6, 42.6, .2, '#e8ae3c'], [-44.4, 42, -.35, '#c8432f'], [-57.4, 45.4, 1.4, '#5f8f56']] as const) on(x, z, () => { boat(k, c); k.cyl(.05, .06, 3.4, WOOD, [0, 2.1, .4], undefined, 6) }, t)
  on(-73.4, 33, () => cart(k, 0, 0, PI, '#7a4f94', 'bhel')); on(-53, 34.6, () => cart(k, 0, 0, PI, '#e07b2c', 'corn')); for (const [x, z] of [[-60.6, 38.6], [-48, 38]] as const) on(x, z, () => { k.slab(2.3, .04, 1.7, '#c8604a', [0, .06, 0]); k.slab(2.3, .05, .2, CREAM, [0, .06, .6]) })
  k.at([-58, 0, 30.3], 0, () => { for (const s of [-1, 1]) { k.cyl(.09, .13, 5, WOOD, [s * 7, 2.5, 0], undefined, 7); k.cyl(.09, .13, 5, WOOD, [s * 14.4, 2.5, 0], undefined, 7) } for (const [a, b] of [[-14.4, -7], [-7, 7], [7, 14.4]]) { wire(k, [a, 4.8, 0], [b, 4.8, 0], .8); for (let i = 1; i < (b - a) / 1.5; i++) { const t = i / ((b - a) / 1.5); k.ball(.24, ['#e8a33c', '#d9483a', '#f6ead2', '#d9698a'][i % 4], [a + (b - a) * t, 4.5 - Math.sin(t * PI) * .8, 0], [1, 1.25, 1], 'glow', 8) } } }); for (const x of [-68, -48]) k.pool([x, 3.4, 31.4], 12)
  for (const x of [-77, -69, -47, -40.6]) palm(k, x, 28.4, k.rand(.95, 1.15)); return k
}
function inland(l: Layout, ox: number) {
  const k = new Parts(42, ox)
  k.at([59, 0, -22], 0, () => mill(k))
  for (const [x, z, w, n, c, t, turn] of [[-59, -30.8, 24, 3, '#e8a08a', '#33506b', 0], [-59, -15.6, 24, 4, '#efd9a7', '#8a4a3a', PI], [20, -30.8, 32, 3, '#cfc7a0', '#c8604a', 0], [20, -15.6, 32, 3, '#a9cdd0', '#8a4a3a', PI]] as const) k.at([x, 0, z], turn, () => block(k, w, 6, n, c, t))
  // The flower market: seven stalls wide, with hills of marigolds on the road side.
  k.at([-20, 0, -38.5], PI, () => { bazaar(k, 7, 'flowers'); for (let i = 0; i < 8; i++) { const x = -14.6 + i * 4.15, c = [GOLD, ['#f6ead2', '#fff6e2'], ['#d9483a', '#c8432f'], ['#d9698a', '#e88aa8']][i % 4]; k.cyl(.95, .7, .4, '#a8744a', [x, .2, 5.1], undefined, 12); for (let j = 0; j < 34; j++) { const a = j * 2.39996, q = .86 * Math.sqrt((j + .5) / 34); k.ball(.13, c[j % c.length], [x + Math.cos(a) * q, .42 + (1 - q) * .62, 5.1 + Math.sin(a) * q], undefined, 'solid', 5) } } for (let i = 0; i < 6; i++) garland(k, [-16.4 + i * 5.45, 3.5, 3.2], [-10.95 + i * 5.45, 3.5, 3.2], .7, i % 2 ? GOLD : ['#f6ead2', '#d9483a'], 30, .085) })
  const shop = (x: number, w: number, n: number, c: string, t: string) => k.at([x, 0, -38], PI, () => block(k, w, 7, n, c, t)); shop(-66, 13, 3, '#f0b98d', '#2f7f7a'); shop(-51, 14, 4, '#cfc7a0', '#8a4a3a'); shop(11, 14, 3, '#e8a08a', '#5f7f56'); shop(28, 17, 4, '#d9b88f', '#33506b'); shop(51, 14, 3, '#efcf7c', '#7a4f94'); shop(66, 13, 3, '#b9d3b6', '#c8604a')
  stationRoad(k, [-68, -48, -38, -2.6, 4, 19.4, 38, 58, 72], [-68, -52, -30, -8, 6, 36, 52, 66]); for (const x of [-37, -20, -3]) lampPost(k, x, -23 + (x % 2 ? 2.6 : -2.6)); for (const x of [8, 22, 34]) lampPost(k, x, -25.4)
  for (let i = 0; i < 4; i++) { const x = -34 + i * 9; wire(k, [x, 5.5, -27.6], [x + 2, 5.5, -18.2], .8); for (let j = 1; j < 14; j++) { const t = j / 14; k.ball(.12, GOLD[j % 3], [x + t * 2, 5.36 - Math.sin(t * PI) * .8, -27.6 + 9.4 * t], undefined, 'solid', 5) } }
  for (const [x, z] of [[-47, -23.4], [-68, -23], [20, -23]]) tree(k, x, z, 1.15, '#7f9a4a')
  for (const [x, w, n, c, t] of [[-14, 26, 3, '#c9a990', '#8a4a3a'], [18, 24, 2, '#cdb48c', '#5f7f56'], [52, 26, 3, '#d9b88f', '#33506b'], [-52, 26, 2, '#d8c3a0', '#2f7f7a']] as const) k.at([x, 0, -108], 0, () => block(k, w, 5, n, c, t, false))
  hoarding(k, 65, 8.6, -64, 0, 11, 6, 2); k.at([65, 0, -76], 0, () => block(k, 20, 22, 4, '#dcb3bf', '#8a4a3a')); return k
}
function park(l: Layout, ox: number) {
  const k = new Parts(43, ox); railway(k, '#d3a07c', '#c08a6a'); stationHouse(k, '#e8b48c', '#8a4a3a', '#99533f')
  pitch(k, -47, -76.4, 16, 9); fence(k, -74, -13, -60.4, -44)
  // Mallakhamb: tall polished poles where gymnasts train, with a mat of red earth, and a rope.
  k.paint(-30, -17.6, -82.6, -74.6, '#b5714e', .08); for (const [x, z] of [[-27.4, -79.6], [-24, -77.6], [-20.6, -79.6]]) { k.cyl(.12, .24, 3.6, '#a8683c', [x, 1.8, z], undefined, 12); k.cyl(.07, .1, .3, '#a8683c', [x, 3.72, z], undefined, 10); k.ball(.16, '#b87a48', [x, 3.95, z], undefined, 'solid', 10); k.cyl(.5, .6, .14, STONE, [x, .09, z], undefined, 12) }
  l.benches.filter(b => Math.abs(b[0] - ox) < 80).forEach(([x, z, f]) => bench(k, x - ox, z, f, '#8a6a4a'))
  // A small pavilion with a score board that somebody still paints by hand.
  k.at([-69.4, 0, -76], PI / 2, () => { k.box(9, .6, 3.4, STONE, [0, .3, 0], undefined, .06); for (let i = 0; i < 3; i++) k.slab(8.4, .3, .8, '#c9a77a', [0, .75 + i * .32, .9 - i * .8]); for (const x of [-4, 0, 4]) k.cyl(.09, .11, 3.6, CREAM, [x, 2.2, -1.4], undefined, 7); for (let i = 0; i < 11; i++) k.box(.86, .08, 3.6, i % 2 ? CREAM : '#2f7f7a', [-4.3 + i * .86, 4.1, -.2], [-.16, 0, 0], .02) })
  k.at([-54, 0, -90.4], 0, () => { for (const s of [-1.7, 1.7]) k.slab(.14, 3.4, .14, WOOD, [s, 1.7, 0]); k.slab(4.4, 2.2, .14, '#2f4a42', [0, 2.6, .06]); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) k.slab(.42, .3, .04, CREAM, [-1.6 + i * .64, 3.25 - r * .62, .15]) })
  for (const [x, z, s] of [[-71, -62.4, 1], [-16, -62.6, 1.05], [-71, -90, 1.1], [-16.8, -89.4, .95], [-36, -90.6, .9]]) banyan(k, x, z, s); for (const x of [-62, -46, -26]) tree(k, x, -89, 1, '#7f9a4a'); return k
}
const sign = (text: string, bg: string, ink: string, w: number, h: number, x: number, y: number, z: number, face = 0): SignAt => ({ text, bg, ink, w, h, p: [x, y, z] as V3, face })
export const view: AreaView = {
  parts: [front, inland, park], pitch: [-47, -76.4], height, beach: { x0: -80, x1: -38, z0: 29.4, z1: 54, drop: SLOPE },
  ground: [...STREETS, [4, 38, -66, -57.2, .05, 'tile', 5], [-75, -13.5, -94, -60.4, .04, 'grass', 9], [-45.4, -42.6, -67, -60, .06, 'path', 4]],
  signs: [
    sign('Natya Griha', '#7a2f3a', '#ffeccb', 6, .8, 20, 4.9, 3.62), sign("Aai's Misal House", '#a33a2e', '#fff1d2', 6, .7, -24.4, 4.05, 1.1), sign('Dadar Flower Market', '#e8812a', '#fff6e2', 8, .85, -20, 3.95, -43.3, PI), sign('Old Cotton Mill', '#7a4030', '#ffe9c4', 5, .7, 43.75, 5.1, -22, -PI / 2),
    sign('Shivaji Park', '#5f7f56', '#fff1d2', 4.6, .6, -44, 2.5, -60.2), sign('Dadar', '#f0b93a', '#2b2f45', 4.4, .8, 21, 5.4, -69.52), sign('Dadar', '#f0b93a', '#2b2f45', 2.6, .7, 13, 4.2, -88.4), sign('Dadar', '#f0b93a', '#2b2f45', 2.2, .55, 20, 2.9, -98.2)],
  boxes: [[-59, -4.5, 15.5, 5, 16], [-20, -4.5, 17, 5, 13], [20, -4.5, 12, 6, 13], [58, -4.5, 15.5, 5, 18], [59, -22, 14.7, 10.7, 11], [-59, -30.8, 12, 3, 11], [-59, -15.6, 12, 3, 13], [20, -30.8, 16, 3, 11], [20, -15.6, 16, 3, 11], [21, -75, 17.5, 6.6, 8], [-59, -38, 15, 3.6, 12], [20, -38, 17, 3.6, 12], [58, -38, 15, 3.6, 10], [-20, -38.5, 16, 2.4, 3.2], [65, -76, 10, 11, 14]],
}
