import * as THREE from 'three'
import type { Layout } from '../../net'
import { bench, BLOOM, DARK, lampPost, table, tree, WOOD } from '../buildings'
import { banyan, block, boat, cart, deco, garland, goods, hoarding, palm, wire } from '../city'
import { bazaar, bed, fence, pitch, railway, seaRoad, stationRoad, STREETS } from '../frame'
import { Parts, type V3 } from '../geo'
import type { AreaView, SignAt } from './types'

const BUFF = '#dcb47e', RED = '#a85a42', CREAM = '#f3e2be', STONE = '#b3a48e', LIT = '#ffcf87', PI = Math.PI
const SLOPE = .055
export const height = (x: number, z: number) => (x < -42 && z > 30 ? -(z - 30) * SLOPE : 0)

/** A pointed Gothic arch: a striped frame around a dark or lit opening. */
function arch(k: Parts, x: number, y: number, z: number, w: number, h: number, inside: string, lit: boolean, frame = RED) {
  const shape = (ww: number, hh: number) => { const s = new THREE.Shape(); s.moveTo(-ww / 2, 0); s.lineTo(ww / 2, 0); s.lineTo(ww / 2, hh * .58); s.quadraticCurveTo(ww / 2, hh * .84, 0, hh); s.quadraticCurveTo(-ww / 2, hh * .84, -ww / 2, hh * .58); s.closePath(); return s }
  k.add(new THREE.ExtrudeGeometry(shape(w + .36, h + .3), { depth: .1, bevelEnabled: false, curveSegments: 4 }), frame, { p: [x, y - .02, z] }, 'solid', .1)
  k.add(new THREE.ExtrudeGeometry(shape(w + .1, h + .1), { depth: .06, bevelEnabled: false, curveSegments: 4 }), CREAM, { p: [x, y - .02, z + .06] }, 'solid', .1)
  k.add(new THREE.ShapeGeometry(shape(w, h), 4), inside, { p: [x, y, z + .13] }, lit ? 'glow' : 'solid', .4); k.slab(.07, h * .8, .06, CREAM, [x, y + h * .4, z + .15])
}
function spire(k: Parts, x: number, y: number, z: number, r: number, h: number, body: number) {
  k.cyl(r, r * 1.05, body, BUFF, [x, y + body / 2, z], undefined, 8); for (const b of [.08, .5, .95]) k.cyl(r * 1.16, r * 1.16, .28, b === .5 ? RED : CREAM, [x, y + body * b, z], undefined, 8)
  k.add(new THREE.ConeGeometry(r * 1.22, h, 8), '#8f8f86', { p: [x, y + body + h / 2, z] }); k.ball(r * .22, '#e0b050', [x, y + body + h, z], undefined, 'solid', 6)
}
/** The great station: our own Gothic palace of trains, with a ribbed dome, a clock and striped arches. */
function station(k: Parts, w: number, d: number) {
  const f = d / 2, wing = (w - 16) / 2
  k.box(w + 1.2, .7, d + 1.2, STONE, [0, .35, 0], undefined, .1)
  for (const s of [-1, 1]) {
    const cx = s * (8 + wing / 2); k.box(wing, 11.4, d - 2, BUFF, [cx, 5.7, -.6], undefined, .12); const n = 7
    for (const y of [5.1, 10]) k.box(wing + .3, .34, d - 1.6, y > 6 ? CREAM : RED, [cx, y, -.6], undefined, .06)
    for (let i = 0; i < n; i++) {
      const x = cx - wing / 2 + (i + .5) * wing / n, z = f - 1.62; arch(k, x, .7, z, 2, 3.9, i % 2 ? '#4a3a36' : LIT, i % 2 === 0)
      for (const o of [-.62, .62]) arch(k, x + o, 5.8, z, .86, 3.2, (i + (o > 0 ? 1 : 0)) % 3 ? LIT : '#4f5a60', !!((i + (o > 0 ? 1 : 0)) % 3)); k.cyl(.13, .13, 3.6, CREAM, [x - wing / n / 2, 2.4, f - 1.4], undefined, 7)
      k.box(wing / n * .55, 1.1, .5, i % 2 ? CREAM : BUFF, [x, 11.6, f - 1.9], undefined, .06); k.add(new THREE.ConeGeometry(.5, .9, 4), RED, { p: [x, 12.5, f - 1.9], r: [0, PI / 4, 0] })
      k.at([x, 0, -f + .02], PI, () => { arch(k, 0, .7, -.4, 2, 3.8, '#4a3a36', false); arch(k, 0, 5.9, -.4, 1.2, 3, LIT, true) })
    }
    { const half = (d - 4) / 2, rise = 3.2, len = Math.hypot(half, rise), a = Math.atan2(rise, half), rows = 7; for (const q of [-1, 1]) for (let i = 0; i < rows; i++) { const t = (i + .5) / rows; k.slab(wing - .8, .14, len / rows * 1.2, i % 2 ? '#94543f' : '#a05c45', [cx, 11.45 + rise * (1 - t) + .06, -.6 + q * half * t], [q * a, 0, 0]) } k.slab(wing - .8, .2, .4, CREAM, [cx, 11.45 + rise + .1, -.6]); for (const e of [-1, 1]) k.add(new THREE.CylinderGeometry(.01, half * 1.02, rise, 4, 1), BUFF, { p: [cx + e * (wing / 2 - .6), 11.45 + rise / 2, -.6], r: [0, PI / 4, 0], s: [.05, 1, 1.4] }) }
    // End pavilion with a steep pyramid roof.
    const ex = s * (w / 2 - 3.2); k.box(6.4, 14.5, d - .4, BUFF, [ex, 7.25, 0], undefined, .12); for (const y of [5.1, 10, 14.4]) k.box(6.8, .36, d, y === 5.1 ? RED : CREAM, [ex, y, 0], undefined, .06)
    arch(k, ex, .7, f - .22, 2.8, 4.1, '#4a3a36', false); for (const o of [-1.5, 0, 1.5]) arch(k, ex + o, 5.9, f - .22, 1, 3.3, LIT, true); for (const o of [-1.1, 1.1]) arch(k, ex + o, 10.7, f - .22, 1.2, 2.9, o * s > 0 ? LIT : '#4f5a60', o * s > 0)
    k.add(new THREE.ConeGeometry(4.6, 7, 4), '#8f8f86', { p: [ex, 18, f - 4], r: [0, PI / 4, 0] }); k.ball(.24, '#e0b050', [ex, 21.6, f - 4], undefined, 'solid', 7); for (const a of [-1, 1]) spire(k, ex + a * 3, 13.6, f - .4, .5, 2.6, 2.4)
    spire(k, s * 7.4, 0, f + 1.3, 1.05, 5.4, 18.5); spire(k, s * 7.4, 10, -f + 1.4, .8, 3.6, 6)
  }
  // Middle block, great gable and clock.
  k.box(14.4, 16, d + 1.4, BUFF, [0, 8, .7], undefined, .14); for (const y of [5.4, 10.6, 15.8]) k.box(14.8, .4, d + 1.9, y === 10.6 ? RED : CREAM, [0, y, .7], undefined, .07)
  for (const o of [-4.1, 0, 4.1]) arch(k, o, .7, f + 1.36, o ? 2.4 : 3.6, o ? 4 : 4.5, o ? LIT : '#5a4238', !!o); for (let i = 0; i < 5; i++) arch(k, -4.4 + i * 2.2, 6, f + 1.36, 1.5, 3.8, i % 2 ? '#4f5a60' : LIT, i % 2 === 0)
  for (let i = 0; i < 4; i++) k.slab(9 - i * .8, .18, 2.4 - i * .5, STONE, [0, .09 + i * .18, f + 2.6 - i * .25])
  const g = new THREE.Shape([[-5.4, 0], [5.4, 0], [0, 6.6]].map(p => new THREE.Vector2(p[0], p[1]))); k.add(new THREE.ExtrudeGeometry(g, { depth: 1.4, bevelEnabled: false }), BUFF, { p: [0, 15.9, f - .1] }, 'solid', .1)
  for (const s of [-1, 1]) k.box(8.7, .4, 1.8, CREAM, [s * 2.75, 19.3, f + .6], [0, 0, -s * .885], .06)
  k.cyl(2.2, 2.2, .3, RED, [0, 13.2, f + 1.45], [PI / 2, 0, 0], 28); k.cyl(1.9, 1.9, .34, '#fff3d6', [0, 13.2, f + 1.5], [PI / 2, 0, 0], 28); k.dial(1.75, '#ffe9bd', [0, 13.2, f + 1.69])
  for (let i = 0; i < 12; i++) k.slab(.1, .34, .04, DARK, [Math.sin(i * PI / 6) * 1.45, 13.2 + Math.cos(i * PI / 6) * 1.45, f + 1.72], [0, 0, -i * PI / 6]); arch(k, 0, 16.4, f + 1.32, 1.7, 3.2, LIT, true)
  // Drum and ribbed dome, with a figure that holds up a lamp.
  k.cyl(5.5, 5.9, 2.2, BUFF, [0, 17, -1], undefined, 8); k.cyl(4.9, 5, 5, BUFF, [0, 20.4, -1], undefined, 8); for (const y of [18.2, 22.9]) k.cyl(5.35, 5.35, .42, y > 20 ? CREAM : RED, [0, y, -1], undefined, 8)
  for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8; k.at([Math.sin(a) * 4.62, 18.7, -1 + Math.cos(a) * 4.62], a, () => { arch(k, 0, 0, -.02, 1.9, 3.7, i % 3 ? LIT : '#4f5a60', !!(i % 3)) }); const b = i * PI / 4; spire(k, Math.sin(b) * 5.2, 19, -1 + Math.cos(b) * 5.2, .34, 1.7, 4.4) }
  const prof: [number, number][] = [[5.05, 0], [5.05, .5], [4.95, 1.7], [4.5, 3.4], [3.6, 5.1], [2.4, 6.6], [1.1, 7.7], [.55, 8.1], [0, 8.2]]; k.add(new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), 32), '#a9aa98', { p: [0, 23.1, -1] }, 'solid', .3)
  for (let i = 0; i < 16; i++) { const a = i * PI / 8; for (let j = 1; j < 7; j++) { const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], l = Math.hypot(r1 - r0, y1 - y0); k.at([0, 23.1, -1], a, () => k.slab(.22, l + .08, .2, '#c9c4aa', [0, (y0 + y1) / 2, (r0 + r1) / 2 + .04], [Math.atan2(r1 - r0, y1 - y0), 0, 0])) } }
  k.cyl(.7, .9, .9, CREAM, [0, 31.6, -1], undefined, 8); k.cyl(.32, .55, 2, '#e8dcc0', [0, 33, -1], undefined, 8); k.ball(.3, '#e8dcc0', [0, 34.3, -1], undefined, 'solid', 8); k.cyl(.09, .1, 1.3, '#e8dcc0', [.4, 34.4, -1], [0, 0, -.35], 6); k.ball(.2, '#ffdf9e', [.65, 35.1, -1], undefined, 'glow', 8)
}

function front(l: Layout, ox: number) {
  const k = new Parts(21, ox)
  // The Art Deco row.
  const row: [number, number, number, string, string, any?][] = [[-67, 14, 5, '#f0b98d', '#8a4a3a'], [-51.2, 15, 4, '#b9d3b6', '#2f7f7a'], [-12, 16, 5, '#f2dfc4', '#c8604a'], [6.6, 8, 4, '#a9cdd0', '#33506b', { tower: 2 }], [33.9, 8, 5, '#efcf7c', '#8a4a3a', { tower: 2 }], [46.6, 8, 4, '#e8a08a', '#2f7f7a', { tower: 2 }], [73, 6, 4, '#efd9a7', '#5f7f56', { tower: 1.6 }]]
  for (const [x, w, n, wall, trim, o] of row) k.at([x, 0, -4.5], 0, () => deco(k, w, 10, { floors: n, wall, trim, ...o }))
  // Irani café: lit corner room, bentwood chairs, striped shade.
  k.at([-29, 0, -4.5], 0, () => {
    deco(k, 13, 10, { floors: 3, wall: '#e9d2a2', trim: '#2f6f6b', ground: 'none' }); const f = 5
    k.slab(12.4, 3.2, .1, '#2f6f6b', [0, 1.75, f]); for (const x of [-4.6, -2.1, 2.1, 4.6]) { { k.slab(2.1, 2.3, .06, LIT, [x, 1.95, f + .08], undefined, 'glow'); k.aside(68 + x * 7, () => goods(k, x, 0.55, f + .13, 1.8, 1)) } for (const o of [-.52, 0, .52]) k.slab(.06, 2.3, .05, CREAM, [x + o, 1.95, f + .12]); k.slab(2.1, .06, .05, CREAM, [x, 2.5, f + .12]); k.slab(2.2, .5, .3, '#8a4a3a', [x, .55, f + .15]) }
    k.box(1.3, 2.6, .12, '#e0a33a', [0, 1.35, f + .06], undefined, .04); k.slab(.95, 1.6, .06, LIT, [0, 1.7, f + .15], undefined, 'glow'); for (let i = 0; i < 25; i++) k.box(.5, .07, 1.7, i % 2 ? CREAM : '#2f6f6b', [-6 + i * .5, 3.25, f + .85], [.24, 0, 0], .02)
    for (const x of [-5.9, 5.9]) { k.cyl(.3, .22, .45, '#b1623f', [x, .23, f + 1], undefined, 10); k.puff(.42, '#6f8f4f', [x, .85, f + 1]) }
  })
  // The cinema: a stepped tower of fins and a ring of bulbs over the door.
  k.at([20, 0, -4.5], 0, () => {
    const f = 5; k.box(17, 11, 10, '#e79c86', [0, 5.5, 0], undefined, .3); for (const s of [-1, 1]) { k.cyl(2.3, 2.3, 11, '#e79c86', [s * 6.6, 5.5, f - 1.2], undefined, 24); for (const y of [5.6, 7.4, 9.2, 10.9]) k.cyl(2.42, 2.42, .22, CREAM, [s * 6.6, y, f - 1.2], undefined, 24); for (const y of [6.4, 8.2]) for (const a of [-.7, 0, .7]) k.at([s * 6.6, y, f - 1.2], a, () => k.slab(1, 1.1, .06, LIT, [0, 0, 2.32], undefined, 'glow')) }
    for (let i = 0; i < 5; i++) { const h = [12.5, 14.5, 17, 14.5, 12.5][i]; k.box(1.15, h - 4, 1.1, i % 2 ? CREAM : '#c8604a', [-2.6 + i * 1.3, 4 + (h - 4) / 2, f + .1], undefined, .25) } for (const o of [-1.96, -.66, .66, 1.96]) k.slab(.12, 8.5, .08, '#ffd58a', [o, 9, f + .5], undefined, 'glow')
    k.box(12.6, .9, 3, '#7a2f3a', [0, 3.75, f + 1.3], undefined, .4); for (let i = 0; i < 27; i++) k.ball(.09, '#ffe2ae', [-6 + i * .46, 3.32, f + 2.72], undefined, 'glow', 5); k.slab(11.6, .5, .06, '#ffeccb', [0, 3.78, f + 2.82], undefined, 'glow')
    k.slab(12, 3.2, .1, '#5a2a34', [0, 1.7, f]); for (const x of [-3.6, -1.2, 1.2, 3.6]) k.slab(1.8, 2.5, .06, LIT, [x, 1.35, f + .07], undefined, 'glow'); for (const s of [-1, 1]) { k.box(1.5, 2.1, .1, DARK, [s * 7.3, 2, f + 1.35], undefined, .03); k.slab(1.3, 1.9, .05, ['#2f7f94', '#e8a33c'][(s + 1) / 2], [s * 7.3, 2, f + 1.41]); k.ball(.3, '#8d5834', [s * 7.3, 2.2, f + 1.42], [1, 1.2, .15], 'solid', 9); k.slab(1.1, .22, .04, CREAM, [s * 7.3, 1.35, f + 1.44]) }
    k.box(17.2, .5, 10.2, CREAM, [0, 11.1, 0], undefined, .12)
  })
  k.at([60, 0, -4.5], 0, () => { deco(k, 18, 10, { floors: 6, wall: '#f4e6cc', trim: '#8a4a3a', ground: 'plain', tower: 4.4 }); k.box(6, .3, 2.6, '#8a4a3a', [0, 3.3, 6.2], undefined, .1); for (const s of [-1, 1]) { k.cyl(.12, .15, 3.2, CREAM, [s * 2.6, 1.6, 7.2], undefined, 10); k.cyl(.34, .26, .5, '#b1623f', [s * 3.4, .25, 6.4], undefined, 10); k.puff(.5, '#6f8f4f', [s * 3.4, 1, 6.4]) } for (let i = 0; i < 9; i++) k.ball(.08, '#ffe2ae', [-2.4 + i * .6, 3.1, 7.4], undefined, 'glow', 5) })
  l.tables.filter(t => Math.abs(t[0] - ox) < 80).forEach(([x, z], i) => table(k, x - ox, z, ['#f0e0c2', '#d98b6a', '#e9d9b8'][i % 3], i % 2 ? undefined : i > 2 ? '#8a4a3a' : '#2f7f7a'))
  seaRoad(k, { free: [-20, 30], wall: [[-42, 80]], shore: 'blocks' })
  for (const [x, c, g] of [[-31, '#c8432f', 'corn'], [-1, '#2f7f7a', 'coconut'], [24.5, '#7a4f94', 'ice'], [55, '#e0a33a', 'chai']] as const) cart(k, x, 22.4, 0, c, g)
  // Chowpatty: carts, mats, boats on the sand, strings of lamps.
  const on = (x: number, z: number, fn: () => void, turn = 0) => k.at([x, height(x, z), z], turn, fn)
  on(-64.3, 33.5, () => cart(k, 0, 0, PI, '#c8432f', 'bhel')); on(-55.7, 33.5, () => cart(k, 0, 0, PI, '#2f7f7a', 'ice')); on(-50, 35.6, () => cart(k, 0, 0, PI, '#e0a33a', 'corn')); on(-72.6, 33.2, () => cart(k, 0, 0, PI, '#7a4f94', 'coconut'))
  for (const [x, z, c] of [[-68, 38.4, '#c8604a'], [-58.5, 39.8, '#2f7f94'], [-50.5, 38.4, '#e0a33a'], [-63.2, 41.4, '#7a4f94']] as const) on(x, z, () => { k.slab(2.3, .04, 1.7, c, [0, .06, 0]); k.slab(2.3, .05, .2, CREAM, [0, .06, .6]) })
  for (const [x, z, t, c] of [[-73.5, 43.5, .5, '#2f7f94'], [-48, 43.8, -.4, '#c8432f'], [-52.6, 45, -.2, '#e8ae3c']] as const) on(x, z, () => boat(k, c), t)
  const poles: V3[] = [[-74, 0, 30.4], [-65, 0, 30.4], [-56, 0, 30.4], [-47, 0, 30.4]]; poles.forEach(p => k.cyl(.05, .07, 3.6, WOOD, [p[0], 1.8, p[2]], undefined, 6)); for (let i = 0; i < 3; i++) wire(k, [poles[i][0], 3.55, 30.4], [poles[i][0] + 9, 3.55, 30.4], .7); for (let i = 0; i < 3; i++) for (let j = 0; j <= 16; j++) { const t = j / 16; k.ball(.075, ['#ffdf9e', '#ff9c6a', '#9ed8c8', '#ffc46a'][j % 4], [poles[i][0] + 9 * t, 3.5 - Math.sin(t * PI) * .7, 30.4], undefined, 'glow', 5) }
  for (const x of [-62.6, -57.4]) k.box(.24, 4.6, .24, '#c8604a', [x, 2.3, 30.3], undefined, .05); k.box(6.2, 1, .14, '#c8604a', [-60, 3.95, 30.26], undefined, .06); garland(k, [-62.6, 4.6, 30.4], [-57.4, 4.6, 30.4], -.5, ['#f0a02a', '#f5bd3a', '#d9483a'], 22, .1); for (const x of [-77, -70, -61, -51.5, -44]) palm(k, x, 28.6, k.rand(.9, 1.15)); for (const p of poles.slice(0, 3)) k.pool([p[0] + 4.5, 3, 31.5], 9)
  return k
}
function lane(ox: number) {
  const k = new Parts(22, ox)
  // Behind the homes and the gaps at the ends of the lane.
  for (const [x, z, w, d, n, c, t, turn] of [[-59, -30.8, 24, 6, 3, '#d9b88f', '#8a4a3a', 0], [57, -30.8, 24, 6, 3, '#cfc7a0', '#5f7f56', 0], [-59, -15.6, 24, 6, 3, '#e0a98a', '#2f7f7a', PI], [57, -15.6, 24, 6, 4, '#e6cfa2', '#c8604a', PI]] as const) k.at([x, 0, z], turn, () => block(k, w, d, n, c, t))
  // The Station Road row.
  const shop = (x: number, w: number, n: number, c: string, t: string, z = -38, d = 7, front = true) => k.at([x, 0, z], PI, () => block(k, w, d, n, c, t, front))
  shop(-39.6, 4.6, 2, '#c9cfb0', '#8a4a3a'); shop(-18, 5.6, 2, '#e8a08a', '#33506b'); shop(5.6, 7.6, 3, '#efcf7c', '#c8604a'); shop(35, 8, 3, '#b9d3b6', '#8a4a3a'); shop(47.6, 8.6, 2, '#f0b98d', '#2f7f7a'); shop(70.6, 6, 3, '#dcb3bf', '#5f7f56'); shop(-9.5, 9, 2, '#d8c3a0', '#c8604a', -36.6, 3.8, false)
  k.at([-28, 0, -38], PI, () => { block(k, 11, 7, 2, '#c98570', '#33506b', false); const f = 3.5; k.slab(10.4, 2.9, .1, '#33506b', [0, 1.6, f]); for (const x of [-3.1, 3.1]) { k.slab(3.6, 1.9, .06, LIT, [x, 1.75, f + .08], undefined, 'glow'); k.aside(100 + x * 7, () => goods(k, x, 0.2, f + .13, 3.3, 1)) } k.box(1.2, 2.3, .1, '#8a4a3a', [0, 1.15, f + .1], undefined, .03); for (const s of [-1, 1]) for (let i = 0; i < 15; i++) k.slab(.16, .4 + (i % 4) * .06, .26, BLOOM[i % 5], [s * 3.1 - 1.55 + i * .22, 1.05, f + .28], [0, 0, i % 6 ? 0 : .12]); for (const s of [-1, 1]) { k.slab(3.4, .75, .8, '#a8744a', [s * 3.1, .38, f + .7]); for (let i = 0; i < 12; i++) k.slab(.24, .09 * (1 + i % 3), .34, BLOOM[(i * 2) % 5], [s * 3.1 - 1.4 + i * .255, .8, f + .7]) } k.box(10.4, .1, 1.5, '#33506b', [0, 3.15, f + .7], [.2, 0, 0], .02) })
  k.at([-9.5, 0, -40.2], PI, () => { const f = 1.2; k.box(5, 2.9, 2.2, '#e0a33a', [0, 1.45, -.4], undefined, .08); k.slab(4.4, 1.3, .08, '#5a3b27', [0, 1.75, .74]); k.slab(4.2, 1.1, .05, LIT, [0, 1.8, .79], undefined, 'glow'); k.box(4.8, .95, .6, '#c8432f', [0, .5, .95], undefined, .04); for (let i = 0; i < 12; i++) k.ball(.13, i % 2 ? '#c98945' : '#e8c88a', [-1.9 + i * .34, 1.06, .95], [1, .75, 1], 'solid', 7); k.cyl(.4, .3, .22, '#4a4648', [1.8, 1.1, .9], undefined, 14); for (let i = 0; i < 10; i++) k.box(.52, .07, 1.5, i % 2 ? CREAM : '#c8432f', [-2.34 + i * .52, 2.95, f + .2], [.25, 0, 0], .02); k.lamp([0, 2.6, 1.6], 5) })
  k.at([20, 0, -38], PI, () => { const f = 3.5; k.box(19, 9.4, 7, '#d8a27c', [0, 4.7, 0], undefined, .1); for (const y of [.4, 4.6, 9]) k.box(19.4, .36, 7.4, CREAM, [0, y, 0], undefined, .08); for (let i = 0; i < 9; i++) { const x = -8.2 + i * 2.05; if (i !== 4) arch(k, x, .8, f, 1.2, 2.9, i % 3 ? LIT : '#4f5a60', !!(i % 3), CREAM); arch(k, x, 5.3, f, 1.1, 2.7, i % 2 ? LIT : '#4f5a60', !!(i % 2), CREAM) } k.box(5, 11.6, 1.2, '#d8a27c', [0, 5.8, f + .3], undefined, .1); arch(k, 0, .2, f + .92, 2, 3.7, '#5a4238', false, CREAM); arch(k, 0, 5.4, f + .92, 1.8, 3.2, LIT, true, CREAM); k.box(5.6, .4, 1.8, CREAM, [0, 11.6, f + .3], undefined, .08); k.cyl(1.5, 1.7, .8, CREAM, [0, 12.1, f - .6], undefined, 14); k.ball(1.6, '#8fa39a', [0, 12.4, f - .6], [1, 1.1, 1], 'solid', 14); k.cyl(.04, .06, 2.4, DARK, [0, 15, f - .6], undefined, 6); for (let i = 0; i < 3; i++) k.slab(4 - i * .5, .14, 1.3 - i * .35, STONE, [0, .07 + i * .14, f + 1.7 - i * .15]) })
  k.at([60, 0, -38], PI, () => { block(k, 13, 7, 1, '#b98a63', '#5b6a68', false); const f = 3.5; k.slab(5.6, 2.9, .08, DARK, [-2.6, 1.5, f + .02]); k.slab(5, 2.3, .05, '#e8b878', [-2.6, 1.5, f + .07], undefined, 'glow'); k.slab(2.6, 2.6, .1, '#a5552f', [2.3, 1.35, f + .5], [0, -.6, 0]); k.box(12.6, .1, 1.6, '#5b6a68', [0, 3.2, f + .75], [.2, 0, 0], .02); k.box(2.4, .12, .9, '#c79a62', [-2.4, .82, f + 1.9], undefined, .02); for (const a of [-1, 1]) for (const b of [-.3, .3]) k.slab(.1, .8, .1, WOOD, [-2.4 + a, .4, f + 1.9 + b]); for (let i = 0; i < 12; i++) k.cyl(.14, .14, 2.4, '#a87a4c', [4.8, .16 + Math.floor(i / 4) * .25, f + .5 + (i % 4) * .29], [0, 0, PI / 2], 7); for (let i = 0; i < 6; i++) k.slab(.18, 2.6, .05, ['#c79a62', '#a87a4c'][i % 2], [5.9 - i * .22, 1.3, f + .25], [-.1, 0, 0]) })
  // Phool Galli: flower and fruit stalls under one long patchwork roof.
  k.at([-59, 0, -38.5], PI, () => bazaar(k, 6, 'mixed'))
  cart(k, 43.8, -45.5, 0, '#2f7f7a', 'chai'); k.box(1.7, .1, .4, '#a8744a', [40.9, .42, -45.2], undefined, .03); for (const s of [-.7, .7]) k.slab(.08, .4, .35, DARK, [40.9 + s, .2, -45.2])
  stationRoad(k, [-66, -46.5, -34, -21, 3.2, 31, 38.5, 52.6, 69], [-68, -54, -26, -8, 8, 36, 52, 66]); for (const x of [-37, -18, -3, 18, 37]) lampPost(k, x, -23 + (x % 2 ? 2.6 : -2.6))
  // Flags and lamps across the lane.
  for (let i = 0; i < 8; i++) { const x = -33 + i * 9.4; wire(k, [x, 5.55, -27.6], [x + 2, 5.55, -18.2], .8); for (let j = 1; j < 14; j++) { const t = j / 14; k.add(new THREE.ConeGeometry(.15, .28, 3), BLOOM[(i + j) % 5], { p: [x + t * 2, 5.4 - Math.sin(t * PI) * .8, -27.6 + 9.4 * t], r: [PI, 0, 0], s: [1, 1, .15] }, 'solid', 0) } }
  for (const [x, z] of [[-47, -23.4], [48, -23.2], [-68, -23], [68, -22.8]]) tree(k, x, z, 1.15, '#7f9a4a')
  for (const [x, w, n, c, t, z] of [[-14, 26, 1, '#cdb48c', '#8a4a3a', -108], [18, 24, 2, '#c9a990', '#5f7f56', -109], [50, 26, 1, '#d8c3a0', '#33506b', -108]] as const) k.at([x, 0, z], 0, () => block(k, w, 5, n, c, t, false))
  return k
}
function maidanAndStation(l: Layout, ox: number) {
  const k = new Parts(23, ox)
  k.at([21, 0, -75], 0, () => k.flood(() => station(k, 62, 17)))
  railway(k)
  k.at([27.5, 0, -93], PI, () => { k.box(2.4, .9, 1, '#c8432f', [0, .45, .2]); k.slab(2.5, .1, 1.1, CREAM, [0, .95, .2]); k.cyl(.2, .22, .34, '#b9bdbc', [-.6, 1.17, .2], undefined, 10); for (let i = 0; i < 6; i++) k.cyl(.05, .04, .1, '#c98945', [.05 + i * .15, 1.05, .2], undefined, 6) })
  for (const x of [4, 38, 46]) { k.box(1.1, .5, .7, '#8a5f3c', [x, .25, -86.2], undefined, .06); k.box(.8, .4, .6, '#2f7f94', [x + .1, .7, -86.2], undefined, .06); k.box(.6, .34, .5, '#c8432f', [x + 1.1, .17, -86], undefined, .05) }
  // Plaza: planters, a round island and flags.
  for (const x of [-6, 5, 13, 29, 37, 47]) { bed(k, x, -63.6, 1, ['#f0a02a', '#d9483a', '#f6ead2', '#d9698a'], .5); k.puff(.5, '#6f8f4f', [x, 1.15, -63.6]) }
  l.benches.filter(b => Math.abs(b[0] - ox) < 80).forEach(([x, z, f]) => bench(k, x - ox, z, f, '#8a6a4a'))
  // The Maidan: a pitch, nets, tents and old trees.
  pitch(k, -42, -77.4, 24, 9.4)
  for (const [x, z, s] of [[-71, -61.6, 1.05], [-15.6, -61.4, 1], [-72, -92.4, 1.1], [-15.4, -92.6, 1], [-44, -92.8, .9], [-73, -78, .95]]) banyan(k, x, z, s); for (const x of [-64, -57, -48, -28, -22]) palm(k, x, -93.2, k.rand(.95, 1.2)); for (const x of [-61, -46, -26]) tree(k, x, -61.2, .9, '#7f9a4a')
  fence(k, -74, -13.5, -60.2, -42)
  hoarding(k, 64.5, 9, -64, 0, 11, 6, 1); k.at([64.5, 0, -66.5], 0, () => block(k, 17, 5, 1, '#c9a990', '#33506b')); k.at([65, 0, -82], 0, () => block(k, 18, 14, 4, '#d9b88f', '#8a4a3a', false));
  return k
}
const sign = (text: string, bg: string, ink: string, w: number, h: number, x: number, y: number, z: number, face = 0): SignAt => ({ text, bg, ink, w, h, p: [x, y, z], face })
export const view: AreaView = {
  pitch: [-42, -77.4],
  parts: [front, (_l, ox) => lane(ox), maidanAndStation], height, beach: { x0: -80, x1: -42, z0: 29.4, z1: 54, drop: SLOPE }, clock: [21, 13.2, -64.76, 1.75], wheel: [-68.5, height(-68.5, 46), 45.5],
  ground: [
    ...STREETS, [-12, 56, -66, -57.2, .05, 'tile', 5], [-74.5, -13.5, -94, -60.4, .04, 'grass', 9], [-43.2, -40.8, -72, -60, .06, 'path', 4]],
  signs: [
    sign('Gulmohar Irani Café', '#2f6f6b', '#fff1d2', 7.4, .8, -29, 3.95, 1.18), sign('Hotel Sagarika', '#8a4a3a', '#ffe9c4', 5, .62, 60, 3.62, 3.1), sign('Second Page Books', '#33506b', '#ffe9c4', 6, .75, -28, 3.75, -41.75, PI), sign("Kaka's Vada Pav", '#c8432f', '#fff1d2', 4.2, .6, -9.5, 3.45, -41.3, PI),
    sign('Ward Office', '#f0e0c2', '#4e3526', 4, .55, 20, 4.62, -42.55, PI), sign('Teak & Tool Works', '#5b6a68', '#fff1d2', 6, .75, 60, 3.95, -41.75, PI), sign('Phool Galli Market', '#8a4a3a', '#ffe9c4', 7, .8, -59, 3.75, -43, PI), sign('Cutting Chai Corner', '#2f7f7a', '#fff1d2', 2, .32, 43.8, 2.34, -45.72),
    sign('CST', '#f3e2be', '#7a3f2c', 4.2, 1.1, 21, 5.75, -64.85), sign('CST', '#f0b93a', '#2b2f45', 2.6, .7, 13, 4.2, -88.4), sign('CST', '#f0b93a', '#2b2f45', 2.2, .55, 20, 2.9, -98.2), sign('CST', '#f0b93a', '#2b2f45', 2.6, .7, 13, 4.2, -88.45, PI), sign('Chowpatty Beach', '#c8604a', '#fff1d2', 4.6, .7, -60, 3.95, 30.36), sign('Samudra Talkies', '#ffeccb', '#7a2f3a', 9, .5, 20, 3.78, 3.36),
  ],
  boxes: [[-59, -4.5, 16.5, 5, 18], [-20.5, -4.5, 17, 5, 15], [20, -4.5, 18, 5, 15], [59, -4.5, 17.5, 5, 18], [21, -75, 31.5, 8.8, 17], [-59, -30.8, 12, 3, 11], [57, -30.8, 12, 3, 11], [-59, -15.6, 12, 3, 11], [57, -15.6, 12, 3, 13], [-29, -38, 13, 3.6, 9], [-9.5, -38, 5, 2.6, 6], [18, -38, 21, 3.6, 10], [58, -38, 16, 3.6, 8], [65, -76, 9, 12, 14]],
}
