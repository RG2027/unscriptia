import * as THREE from 'three'
import { bench, DARK, lampPost, table, tree, WOOD } from '../buildings'
import { banyan, block, boat, cart, deco, garland, goods, palm, pane } from '../city'
import { bazaar, bed, fence, railway, seaRoad, stationHouse, stationRoad, STREETS, tent } from '../frame'
import { Parts, type V3 } from '../geo'
import type { Layout } from '../../net'
import type { AreaView, SignAt } from './types'

const PI = Math.PI, CREAM = '#f3e2be', LIT = '#ffcf87', HONEY = '#d8ae74', PALE = '#ecd2a0', STONE = '#b3a48e'
/** The outline of a pointed arch, for holes and for frames. */
function arch(w: number, h: number, x = 0, y = 0, s: THREE.Path = new THREE.Path()) { s.moveTo(x - w / 2, y); s.lineTo(x - w / 2, y + h * .62); s.quadraticCurveTo(x - w / 2, y + h * .86, x, y + h); s.quadraticCurveTo(x + w / 2, y + h * .86, x + w / 2, y + h * .62); s.lineTo(x + w / 2, y); s.closePath(); return s }

/** The Gateway: a wall of honey stone with three pointed arches and four towers, open to the sea on both sides. */
function gateway(k: Parts) {
  const W = 15.4, D = 7, H = 12.6, wall = new THREE.Shape([[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]].map(p => new THREE.Vector2(p[0], p[1])))
  for (const [x, w, h] of [[0, 4.8, 9.6], [-5.2, 2.5, 6], [5.2, 2.5, 6]]) wall.holes.push(arch(w, h, x) as THREE.Path)
  k.add(new THREE.ExtrudeGeometry(wall, { depth: D, bevelEnabled: false, curveSegments: 7 }), HONEY, { p: [0, 0, -D / 2] }, 'solid', .12)
  for (const f of [0, 1]) k.at([0, 0, 0], f * PI, () => {
    const z = D / 2
    // Raised frames around the arches, bands of carved stone, and screens of small windows.
    for (const [x, w, h, t] of [[0, 4.8, 9.6, .34], [-5.2, 2.5, 6, .24], [5.2, 2.5, 6, .24]]) for (let i = 0; i < 2; i++) { const s = new THREE.Shape(); arch(w + t * 2 * (i + 1), h + t * (i + 1), x, 0, s); s.holes.push(arch(w + t * 2 * i + .02, h + t * i, x) as THREE.Path); k.add(new THREE.ExtrudeGeometry(s, { depth: .3 - i * .14, bevelEnabled: false, curveSegments: 7 }), i ? PALE : '#c79a62', { p: [0, 0, z] }, 'solid', .08) }
    for (const s of [-1, 1]) { for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) { const x = s * 5.2 + (i - 1) * .92, y = 7.4 + r * 1.75; k.slab(.72, 1.36, .08, PALE, [x, y + .1, z + .04]); k.slab(.52, 1.1, .06, r ? LIT : '#6a5540', [x, y + .06, z + .1], undefined, r ? 'glow' : 'solid'); for (const o of [-.13, .13]) k.slab(.04, 1.1, .04, PALE, [x + o, y + .06, z + .14]); for (const o of [-.28, .1]) k.slab(.52, .04, .04, PALE, [x, y + o, z + .14]) } k.slab(3.2, .22, .2, '#c79a62', [s * 5.2, 6.75, z + .1]) }
    for (const [y, h, c, o] of [[10.95, .3, '#c79a62', .3], [11.5, .7, PALE, .14], [12.05, .34, '#c79a62', .42]] as const) k.slab(W + .2, h, .3, c, [0, y, z + o * .5]); for (let i = 0; i < 30; i++) k.slab(.2, .5, .16, HONEY, [-W / 2 + .4 + i * .505, 11.5, z + .3])
    for (let i = 0; i < 21; i++) k.box(.42, .72, .5, i % 2 ? PALE : HONEY, [-W / 2 + .5 + i * .72, 12.95, z - .3], undefined, .06)
  })
  for (const s of [-1, 1]) k.at([0, 0, 0], s * PI / 2, () => { for (let i = 0; i < 2; i++) { const z = W / 2; k.slab(1.7, 4.6, .08, PALE, [-1.5 + i * 3, 3.2, z + .02]); k.slab(1.3, 4.1, .06, '#6a5540', [-1.5 + i * 3, 3.1, z + .06]); for (let j = 0; j < 5; j++) k.slab(1.3, .07, .05, PALE, [-1.5 + i * 3, 1.6 + j * .75, z + .1]); for (const o of [-.35, 0, .35]) k.slab(.06, 4.1, .05, PALE, [-1.5 + i * 3 + o, 3.1, z + .1]) } })
  // The towers rise out of the wall and end in small pillared domes.
  for (const x of [-W / 2 + .15, -2.95, 2.95, W / 2 - .15]) for (const s of [-1, 1]) { const inner = Math.abs(x) < 4, r = inner ? .62 : .98, z = s * (D / 2 - .1), top = inner ? 14 : 14.6
    k.cyl(r, r * 1.1, top, HONEY, [x, top / 2, z], undefined, 8); for (const y of [.5, 4.2, 6.7, 9.2, 11.6]) k.cyl(r * 1.18, r * 1.18, .26, y === 6.7 ? '#c79a62' : PALE, [x, y, z], undefined, 8); k.cyl(r * 1.36, r * 1.05, .4, PALE, [x, top, z], undefined, 8)
    for (let i = 0; i < 6; i++) k.cyl(.07, .07, 1.2, PALE, [x + Math.cos(i * 1.047) * r * .78, top + .8, z + Math.sin(i * 1.047) * r * .78], undefined, 5); k.ball(.18, '#ffdf9e', [x, top + .75, z], undefined, 'glow', 6); k.cyl(r * 1.2, r * 1.2, .16, PALE, [x, top + 1.46, z], undefined, 8); k.add(new THREE.SphereGeometry(r * 1.06, 14, 6, 0, PI * 2, 0, PI / 2), '#c79a62', { p: [x, top + 1.52, z], s: [1, 1.15, 1] }); k.cyl(.03, .07, .8, '#e0b050', [x, top + 1.5 + r * 1.35, z], undefined, 5) }
  k.ball(4.2, HONEY, [0, 11.4, 0], [1, .62, .72], 'solid', 18); for (const x of [-5.2, 0, 5.2]) { k.ball(.26, '#ffdf9e', [x, x ? 5.2 : 8.2, 0], undefined, 'glow', 8); k.cyl(.02, .02, .9, DARK, [x, x ? 5.7 : 8.9, 0], undefined, 4); k.pool([x, x ? 5 : 8, 0], x ? 9 : 14) }
}
/** The Samrat: a palace of a hotel, with bay windows, corner towers and one great red dome. */
function samrat(k: Parts) {
  const W = 32.6, D = 10, f = D / 2, G = '#dccbae', R = '#b2543f', n = 5, fh = 3, H = 4.2 + n * fh
  k.box(W, H, D, G, [0, H / 2, 0], undefined, .15); k.box(W + .5, .5, D + .5, STONE, [0, .25, 0], undefined, .08)
  for (let i = 0; i <= n; i++) k.box(W + .3, i ? .18 : .4, D + .3, i ? CREAM : R, [0, 4.1 + i * fh, 0], undefined, .05)
  for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) {
    const x = -13 + j * 3.25, y = 4.2 + i * fh; if (j === 4) { for (const o of [-1.05, 0, 1.05]) pane(k, x + o, y + 1.65, f + .1, .78, 1.8, CREAM); k.box(4, .14, 1.3, CREAM, [x, y + .5, f + .6], undefined, .03); for (let q = 0; q < 11; q++) k.slab(.06, .62, .06, '#5b6a68', [x - 1.85 + q * .37, y + .86, f + 1.18]); k.slab(3.9, .08, .08, '#5b6a68', [x, y + 1.2, f + 1.18]); for (const o of [-1.9, 1.9]) k.box(.34, fh, .5, CREAM, [x + o, y + fh / 2, f + .16], undefined, .05); continue }
    if (j % 2) { k.cyl(.92, .92, fh - .3, i % 2 ? CREAM : G, [x, y + fh / 2, f + .1], undefined, 10); for (const a of [-.75, 0, .75]) k.at([x, y + 1.6, f + .1], a, () => { k.slab(.52, 1.5, .06, i * 3 + j & 1 || a ? LIT : '#5f7682', [0, 0, .92], undefined, i * 3 + j & 1 || a ? 'glow' : 'solid') }); if (i === n - 1) k.ball(.95, R, [x, y + fh - .1, f + .1], [1, .8, 1], 'solid', 10) }
    else { pane(k, x - .5, y + 1.6, f + .04, .72, 1.6, CREAM); pane(k, x + .5, y + 1.6, f + .04, .72, 1.6, CREAM); k.slab(2.2, .1, .7, CREAM, [x, y + .55, f + .35]); for (let q = 0; q < 7; q++) k.slab(.05, .55, .05, '#5b6a68', [x - 1 + q * .33, y + .85, f + .66]); k.slab(2.2, .06, .06, '#5b6a68', [x, y + 1.14, f + .66]) }
  }
  for (const b of [1, -1]) k.at([0, 0, 0], b > 0 ? PI : 0, () => { if (b < 0) return; for (let i = 0; i < n; i++) for (let j = 0; j < 12; j++) pane(k, -14.6 + j * 2.65, 5.8 + i * fh, f + .04, .9, 1.4, CREAM) })
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) for (const z of [-2.6, 0, 2.6]) k.at([s * W / 2, 5.8 + i * fh, z], s * PI / 2, () => pane(k, 0, 0, .04, .9, 1.4, CREAM))
  // Ground floor: a long arcade with lamplight behind it, and the door.
  for (let j = 0; j < 9; j++) { const x = -13 + j * 3.25, w = j === 4 ? 3 : 2.2, s = new THREE.Shape(); arch(w, j === 4 ? 3.6 : 3.1, 0, 0, s); k.add(new THREE.ShapeGeometry(s, 5), j === 4 ? '#ffe0ac' : LIT, { p: [x, .5, f + .08] }, 'glow'); const o = new THREE.Shape(); arch(w + .4, j === 4 ? 3.85 : 3.35, 0, 0, o); o.holes.push(arch(w, j === 4 ? 3.6 : 3.1) as THREE.Path); k.add(new THREE.ExtrudeGeometry(o, { depth: .22, bevelEnabled: false, curveSegments: 5 }), CREAM, { p: [x, .5, f + .02] }); k.slab(.06, 2.8, .06, CREAM, [x, 1.9, f + .14]); if (j % 2) { k.cyl(.34, .26, .5, '#b1623f', [x - 1.6, .7, f + .7], undefined, 9); k.puff(.42, '#6f8f4f', [x - 1.6, 1.3, f + .7]) } }
  k.box(6.4, .24, 3.2, R, [0, 4.3, f + 1.6], undefined, .08); for (const s of [-1, 1]) k.cyl(.12, .15, 4.1, CREAM, [s * 2.8, 2.1, f + 2.9], undefined, 9); for (let i = 0; i < 4; i++) k.slab(5.4 - i * .5, .13, 2 - i * .4, STONE, [0, .06 + i * .13, f + 1.4 - i * .2]); for (let i = 0; i < 9; i++) k.ball(.08, '#ffe2ae', [-2.8 + i * .7, 4.12, f + 3.05], undefined, 'glow', 5)
  const dome = (x: number, z: number, r: number, y: number, drum: number) => { k.cyl(r * .98, r * 1.04, drum, G, [x, y + drum / 2, z], undefined, 12); for (let i = 0; i < 8; i++) k.at([x, y + drum * .55, z], i * PI / 4, () => { k.slab(r * .42, drum * .62, .08, CREAM, [0, 0, r * .98]); k.slab(r * .28, drum * .5, .06, LIT, [0, 0, r * 1.02], undefined, 'glow') }); k.cyl(r * 1.16, r * 1.16, .24, CREAM, [x, y + drum, z], undefined, 14)
    const p: [number, number][] = [[1.08, 0], [1.12, .25], [1.02, .62], [.78, 1.02], [.42, 1.36], [.14, 1.54], [0, 1.6]]; k.add(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0] * r, q[1] * r)), 18), R, { p: [x, y + drum + .1, z] }, 'solid', .3); for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) { const [r0, y0] = p[j], [r1, y1] = p[j + 1], l = Math.hypot(r1 - r0, y1 - y0) * r; k.at([x, y + drum + .1, z], i * PI / 5, () => k.slab(.1, l + .05, .1, '#d98b6a', [0, (y0 + y1) / 2 * r, (r0 + r1) / 2 * r + .02], [Math.atan2(r1 - r0, y1 - y0), 0, 0])) }
    k.cyl(r * .13, r * .17, r * .5, CREAM, [x, y + drum + r * 1.75, z], undefined, 8); k.ball(r * .16, '#e0b050', [x, y + drum + r * 2.08, z], undefined, 'solid', 8); k.cyl(.02, .05, r * .5, '#e0b050', [x, y + drum + r * 2.35, z], undefined, 5) }
  k.box(9, 3, 8, G, [0, H + 1.5, -.4], undefined, .12); k.box(9.5, .3, 8.4, CREAM, [0, H + 3, -.4], undefined, .06); dome(0, -.4, 3.7, H + 3, 3.4); for (const s of [-1, 1]) for (const z of [3.6, -3.6]) dome(s * (W / 2 - 1.4), z, 1.45, H, 2.6)
  for (const s of [-1, 1]) for (let q = 0; q < 4; q++) { k.box(6.4 - q * .1, 1.1, .3, R, [s * 9, H + .4 + q * .75, f - .3 - q * .75], [-.75, 0, 0], .04); k.box(6.4, 1.1, .3, R, [s * 9, H + .4 + q * .75, -f + .3 + q * .75], [.75, 0, 0], .04) } for (const s of [-1, 1]) k.box(6.4, 2.6, 4.6, G, [s * 9, H + 1.3, 0], undefined, .1)
}
/** A passenger launch with a striped cloth roof. */
function launch(k: Parts, c: string) {
  k.at([0, 0, 0], 0, () => boat(k, c), 1.7); k.box(2.2, .1, 4.4, '#8a6a4a', [0, 1.3, .2], undefined, .03); for (const x of [-1, 1]) for (const z of [-1.6, .2, 2]) k.cyl(.04, .04, 1.9, CREAM, [x, 2.2, z], undefined, 6); for (let i = 0; i < 8; i++) k.box(2.6, .07, .58, i % 2 ? CREAM : c, [0, 3.2, -1.8 + i * .56], undefined, .03); for (const z of [-1, .2, 1.4]) k.slab(1.9, .08, .4, '#c79f6d', [0, 1.7, z]); for (let i = 0; i < 6; i++) k.ball(.07, '#ffdf9e', [-1.2 + i * .48, 3.05, 2.45], undefined, 'glow', 5); for (const s of [-1, 1]) for (const z of [-1, .4, 1.6]) k.add(new THREE.TorusGeometry(.24, .08, 5, 12), '#e07b2c', { p: [s * 1.5, 1.35, z], r: [0, PI / 2, 0] })
}
function front(l: Layout, ox: number) {
  const k = new Parts(31, ox)
  k.at([-20, 0, -4.5], 0, () => k.flood(() => samrat(k)))
  for (const [x, w, n, wall, trim] of [[-66, 14, 4, '#dcb3bf', '#7a4f94'], [-51, 14, 5, '#efd9a7', '#2f7f7a'], [29.6, 13.6, 4, '#b9d3b6', '#c8604a'], [50.6, 14, 5, '#f2dfc4', '#33506b'], [66, 13, 4, '#e8a08a', '#8a4a3a']] as const) k.at([x, 0, -4.5], 0, () => deco(k, w, 10, { floors: n, wall, trim }))
  // Café Albatross: tall glass doors, a round corner and a big white bird over the door.
  k.at([13.6, 0, -4.5], 0, () => {
    deco(k, 15, 10, { floors: 3, wall: '#a9cdd0', trim: '#33506b', ground: 'none' }); const f = 5; k.slab(14.2, 3.2, .1, '#33506b', [0, 1.75, f]); for (const x of [-5.3, -2.7, 2.7, 5.3]) { { k.slab(2.2, 2.5, .06, LIT, [x, 1.85, f + .08], undefined, 'glow'); k.aside(64 + x * 7, () => goods(k, x, 0.55, f + .13, 1.9, 1)) } for (const o of [-.55, 0, .55]) k.slab(.05, 2.5, .05, CREAM, [x + o, 1.85, f + .12]) } k.box(1.6, 2.7, .12, CREAM, [0, 1.4, f + .06], undefined, .04); k.slab(1.2, 1.9, .06, LIT, [0, 1.6, f + .15], undefined, 'glow')
    for (let i = 0; i < 28; i++) k.box(.5, .07, 1.7, i % 2 ? CREAM : '#33506b', [-6.75 + i * .5, 3.3, f + .85], [.24, 0, 0], .02); k.ball(.5, '#fffaf0', [0, 5.2, f + 1.15], [1.5, .8, .5], 'solid', 10); k.ball(.26, '#fffaf0', [.8, 5.5, f + 1.2], undefined, 'solid', 8); k.add(new THREE.ConeGeometry(.09, .5, 6), '#e8a33c', { p: [1.2, 5.45, f + 1.2], r: [0, 0, -PI / 2] }); for (const s of [-1, 1]) k.slab(2.1, .08, .55, '#e8e2d2', [s * 1.1 - .2, 5.75, f + 1.1], [0, 0, s * .38])
  })
  l.tables.filter(t => Math.abs(t[0] - ox) < 80).forEach(([x, z], i) => table(k, x - ox, z, '#f0e0c2', i % 2 ? undefined : '#33506b'))
  seaRoad(k, { free: [30], wall: [[-80, -14], [34, 46], [74, 80]], shore: 'blocks', bloom: ['#d9483a', '#f6ead2', '#d9698a'] })
  for (const [x, c, g] of [[-28, '#c8432f', 'corn'], [-54, '#2f7f7a', 'coconut'], [40, '#7a4f94', 'ice']] as const) cart(k, x, 22.4, 0, c, g)
  // The quay with the Gateway, its steps, its lamps and its boats.
  k.at([10, 0, 39], 0, () => k.flood(() => gateway(k))); for (let x = -13; x < 34; x += 2) { k.box(1.98, .34, .7, '#cbbfa8', [x, .12, 48.2], undefined, .07); k.slab(1.98, 2, .5, '#a89a84', [x, -.95, 48.5]) } for (const s of [-14, 34]) for (let z = 30; z < 48.4; z += 2) { k.box(.7, .34, 1.98, '#cbbfa8', [s, .12, z + .4], undefined, .07); k.slab(.5, 2, 1.98, '#a89a84', [s + Math.sign(s - 10) * .2, -.95, z + .4]) }
  for (let i = 0; i < 5; i++) k.slab(9, .24, .6, '#bdb09a', [10, -.12 - i * .24, 49 + i * .5]); for (const x of [-10.5, 30.5]) for (const z of [32, 40, 47]) lampPost(k, x, z); for (const x of [-6, 26]) { bed(k, x, 37.6, 1.6, ['#f0a02a', '#d9483a', '#f6ead2', '#d9698a'], .55); k.puff(.75, '#6f8f4f', [x, 1.35, 37.6]) }
  for (const [x, z, t, c] of [[-3, 52.6, 1.45, '#c8432f'], [22.5, 52.4, 1.7, '#2f7f94'], [36.6, 40, .1, '#e8ae3c'], [-17, 42, 3.1, '#5f8f56']] as const) k.at([x, -1.75, z], t, () => launch(k, c))
  // Koli Dock: planks on posts, nets, baskets of silver fish and painted boats.
  for (let x = 46.4; x < 74; x += .8) k.box(.76, .12, 13.4, k.pick(['#a8835c', '#997550', '#b58f66']), [x, .0, 36.4], undefined, .02); for (let x = 47; x < 74; x += 4.4) for (const z of [34, 38.4, 42.8]) k.cyl(.17, .2, 2.4, '#5d4636', [x, -1.3, z], undefined, 7)
  for (const [x, z] of [[49.5, 37], [56, 37.4], [67.4, 37]] as const) k.at([x, 0, z], 0, () => { for (const s of [-1.3, 1.3]) k.slab(.09, 2, .09, WOOD, [s, 1, 0]); k.slab(2.8, .07, .07, WOOD, [0, 2, 0]); for (let i = 0; i < 9; i++) k.slab(.02, 1.5, .02, '#8fa39a', [-1.2 + i * .3, 1.25, .02 + (i % 2) * .05], [0, 0, (i % 3 - 1) * .12]); for (let i = 0; i < 5; i++) k.slab(2.4, .02, .02, '#8fa39a', [0, .65 + i * .3, .06]); for (let i = 0; i < 5; i++) k.ball(.09, '#e07b2c', [-1.1 + i * .55, 1.95, .1], undefined, 'solid', 6) })
  for (const [x, z] of [[51.2, 42], [57, 42.1], [63.2, 42], [53.6, 34.4], [64, 34.2]] as const) { k.cyl(.48, .38, .36, '#a8835c', [x, .24, z], undefined, 12); for (let i = 0; i < 9; i++) k.ball(.13, i % 3 ? '#b9c4c6' : '#d98b7a', [x + Math.cos(i * 2.4) * .06 * i ** .8, .46 + (i % 2) * .05, z + Math.sin(i * 2.4) * .06 * i ** .8], [1.7, .5, .7], 'solid', 6) }
  k.at([70.4, 0, 38.4], -.3, () => { k.box(3, 2.4, 2.6, '#2f7f94', [0, 1.2, 0], undefined, .06); k.box(3.5, .14, 3.1, '#c8604a', [0, 2.5, 0], [.09, 0, 0], .03); k.slab(1.2, .9, .05, LIT, [-.5, 1.5, 1.32], undefined, 'glow') })
  for (const [x, z, t, c] of [[50, 46.4, 1.4, '#c8432f'], [57.6, 47, 1.7, '#e8ae3c'], [65.6, 46.6, 1.5, '#2f7f94'], [73, 47.6, 1.8, '#5f8f56']] as const) k.at([x, -1.35, z], t, () => { boat(k, c); k.cyl(.05, .06, 3.6, WOOD, [0, 2.2, .4], undefined, 6); garland(k, [0, 4, .4], [0, 1, -2.4], .2, ['#c8432f', '#e8ae3c', '#2f7f94', '#f6ead2'], 9, .08) }, 1.15)
  for (const x of [47.4, 60, 73]) { lampPost(k, x, 43); }
  return k
}
function inland(l: Layout, ox: number) {
  const k = new Parts(32, ox)
  for (const [x, z, w, n, c, t, turn] of [[-20, -30.8, 32, 3, '#d9b88f', '#8a4a3a', 0], [-20, -15.4, 32, 2, '#cfc3ae', '#b2543f', PI], [-59, -30.8, 26, 3, '#cfc7a0', '#5f7f56', 0], [-59, -15.6, 26, 3, '#dcb3bf', '#7a4f94', PI], [57, -30.8, 24, 3, '#e8a08a', '#2f7f7a', 0], [57, -15.6, 24, 4, '#e6cfa2', '#c8604a', PI]] as const) k.at([x, 0, z], turn, () => block(k, w, turn && x === -20 ? 4 : 6, n, c, t, x !== -20 || !turn))
  k.at([-20, 0, -38.5], PI, () => bazaar(k, 6, 'bangles'))
  const shop = (x: number, w: number, n: number, c: string, t: string) => k.at([x, 0, -38], PI, () => block(k, w, 7, n, c, t)); shop(-66, 13, 3, '#b9d3b6', '#8a4a3a'); shop(-51, 14, 2, '#f0b98d', '#33506b'); shop(9.4, 11.6, 3, '#efcf7c', '#c8604a'); shop(22, 11.6, 2, '#a9cdd0', '#8a4a3a'); shop(33.4, 7.6, 3, '#e0b796', '#2f7f7a'); shop(50, 13, 3, '#dcb3bf', '#5f7f56'); shop(65, 14, 2, '#efd9a7', '#7a4f94')
  stationRoad(k, [-68, -48, -36, -4, 4, 30, 46, 58, 72], [-68, -52, -30, -8, 6, 36, 52, 66]); for (const x of [8, 22, 34]) lampPost(k, x, -20.2); for (const x of [-66, -52, -30, -10, 48, 64]) lampPost(k, x, -25.6)
  for (const [x, z] of [[-47, -23.4], [47.4, -23.2], [-68, -23], [-20, -23]]) tree(k, x, z, 1.15, '#7f9a4a')
  for (const [x, w, n, c, t] of [[-14, 26, 2, '#cdb48c', '#8a4a3a'], [18, 24, 1, '#c9a990', '#5f7f56'], [52, 26, 2, '#d8c3a0', '#33506b'], [-52, 26, 3, '#d9b88f', '#2f7f7a']] as const) k.at([x, 0, -108], 0, () => block(k, w, 5, n, c, t, false))
  k.at([66, 0, -76], 0, () => block(k, 18, 22, 5, '#cfc3ae', '#b2543f')); return k
}
function garden(l: Layout, ox: number) {
  const k = new Parts(33, ox); railway(k, '#8fa88c', '#7c957c'); stationHouse(k, '#efd9a7', '#2f7f7a', '#94543f')
  // The bandstand: iron lace, eight posts and a striped cap.
  k.at([-44, 0, -76], 0, () => { k.cyl(4.2, 4.5, .8, STONE, [0, .4, 0], undefined, 16); k.cyl(4.3, 4.3, .12, '#c98f6a', [0, .84, 0], undefined, 16); for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8, x = Math.sin(a) * 3.8, z = Math.cos(a) * 3.8; k.cyl(.1, .13, 3.3, '#f3e2be', [x, 2.5, z], undefined, 8); k.ball(.12, '#ffdf9e', [x * .94, 3.7, z * .94], undefined, 'glow', 6); if (i !== 7 && i !== 3) k.at([0, 0, 0], a + PI / 8, () => { k.slab(2.8, .07, .07, '#2f7f7a', [0, 1.9, 3.5]); for (let j = 0; j < 8; j++) k.slab(.05, .9, .05, '#2f7f7a', [-1.25 + j * .36, 1.4, 3.5]) }); k.at([0, 0, 0], a + PI / 8, () => k.slab(3, .5, .1, '#2f7f7a', [0, 4, 3.55])) }
    tent(k, 4.2, 4.9, 2.2, '#c8604a'); k.cyl(.6, .8, .8, CREAM, [0, 6.35, 0], undefined, 8); k.ball(.66, '#c8604a', [0, 6.85, 0], [1, .9, 1], 'solid', 12); k.cyl(.03, .06, 1.2, '#e0b050', [0, 7.8, 0], undefined, 5); k.pool([0, 3.4, 0], 13); for (const s of [0, PI]) k.at([0, 0, 0], s, () => { for (let i = 0; i < 3; i++) k.slab(2.2, .22, .5, STONE, [0, .14 + i * .22, 5.4 - i * .42]) }) })
  l.benches.filter(b => Math.abs(b[0] - ox) < 80).forEach(([x, z, f]) => bench(k, x - ox, z, f, '#5f7f56'))
  for (let i = 0; i < 8; i++) { const a = i * PI / 4 + .2, x = -44 + Math.sin(a) * 9.4, z = -76 + Math.cos(a) * 7.6; bed(k, x, z, 1.15, [['#d9483a', '#f0a02a'], ['#f6ead2', '#d9698a']][i % 2]) }
  for (const [x, z, s] of [[-71, -62, 1], [-16.6, -62, .95], [-72, -90, 1.05], [-16.4, -84, .95]]) banyan(k, x, z, s); for (const x of [-62, -56, -34, -27]) palm(k, x, -89, k.rand(.95, 1.2)); for (const [x, z] of [[-64, -72], [-26, -72], [-62, -82], [-28, -82]]) tree(k, x, z, .95, '#7f9a4a')
  fence(k, -74, -13, -60.4, -44); for (const x of [-60, -30]) lampPost(k, x, -76)
  return k
}
const sign = (text: string, bg: string, ink: string, w: number, h: number, x: number, y: number, z: number, face = 0): SignAt => ({ text, bg, ink, w, h, p: [x, y, z] as V3, face })
export const view: AreaView = {
  parts: [front, inland, garden], open: [[-14, 34], [46, 74]],
  ground: [...STREETS, [-14, 34, 29.2, 48.4, .02, 'tile', 6], [4, 38, -66, -57.2, .05, 'tile', 5], [-75, -13.5, -94, -60.4, .04, 'grass', 9], [-45.4, -42.6, -70, -60, .06, 'path', 4], [-74, -14, -87.2, -84.8, .06, 'path', 4]],
  signs: [
    sign('The Samrat Hotel', '#b2543f', '#ffe9c4', 5.6, .62, -20, 4.72, 3.78), sign('Café Albatross', '#33506b', '#fff1d2', 6, .7, 13.6, 4.05, 1.42), sign('Colaba Causeway', '#7a4f94', '#ffe9c4', 7, .8, -20, 3.75, -43, PI),
    sign('Koli Dock', '#2f7f94', '#fff1d2', 2.4, .5, 70, 2.1, 39.9, -.3), sign('Colaba', '#f0b93a', '#2b2f45', 4.4, .8, 21, 5.4, -69.52), sign('Colaba', '#f0b93a', '#2b2f45', 2.6, .7, 13, 4.2, -88.4), sign('Colaba', '#f0b93a', '#2b2f45', 2.2, .55, 20, 2.9, -98.2), sign('Bandstand Garden', '#5f7f56', '#fff1d2', 4.6, .6, -44, 2.5, -60.2)],
  boxes: [[-20, -4.5, 16.5, 5, 24], [-58, -4.5, 15.5, 5, 18], [20, -4.5, 17, 5, 15], [58, -4.5, 15, 5, 18], [21, -75, 17.5, 6.6, 8], [-20, -30.8, 16, 3, 11], [-59, -30.8, 13, 3, 11], [-59, -15.6, 13, 3, 11], [57, -30.8, 12, 3, 11], [57, -15.6, 12, 3, 13], [-20, -15.4, 16, 2, 8], [-58, -38, 15, 3.6, 10], [20, -38, 18, 3.6, 10], [58, -38, 15, 3.6, 10], [-20, -38.5, 14, 2.4, 3.2], [66, -76, 9, 11, 17], [4.8, 39, 2, 3.7, 14], [15.2, 39, 2, 3.7, 14]],
}
