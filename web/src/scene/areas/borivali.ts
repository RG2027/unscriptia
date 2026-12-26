import * as THREE from 'three'
import { bench, DARK, lampPost, table, tree, WOOD } from '../buildings'
import { banyan, block, deco, garland, goods, hoarding, palm } from '../city'
import { bed, fence, railway, rock, seaRoad, stationHouse, stationRoad, STREETS } from '../frame'
import { Parts, type V3 } from '../geo'
import type { Layout } from '../../net'
import type { AreaView, SignAt } from './types'

const PI = Math.PI, CREAM = '#f3e2be', LIT = '#ffcf87', GOLD = '#e3aa34', DEEP = '#c98a24', RED = '#a83a2c', ROCK = '#8a7a68'

/** A cliff: a rough block whose faces stay flat, in layers, darker below. */
function crag(k: Parts, x: number, y: number, z: number, w: number, h: number, d: number, tone: string) {
  const g = new THREE.CylinderGeometry(.42, .5, 1, 11, 5).toNonIndexed(), p = g.attributes.position, o = k.rand(0, 9)
  // The same push for the same corner, so that no gap opens between the faces.
  for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), n = Math.sin(X * 23.7 + o + Y * 5) * Math.cos(Z * 19.3 - o + Y * 7), step = 1 + .05 * Math.sin((Y + .5) * 15.7); if (Math.hypot(X, Z) > .1) p.setXYZ(i, X * (step + n * .16), Y + (Y > .45 ? n * .1 : 0), Z * (step + n * .16)) }
  g.computeVertexNormals(); k.add(g, tone, { p: [x, y + h / 2, z], s: [w, h, d] }, 'solid', .42)
}
/** The Golden Pagoda: a bell on three terraces, a spire of rings, and eight small ones around it. */
function pagoda(k: Parts) {
  const bell = (s: number, seg: number) => {
    const P = [[4.9, 0], [5, .5], [4.6, .9], [4.55, 1.5], [4.3, 2.6], [3.7, 4], [2.7, 5.4], [1.8, 6.5], [1.25, 7.5], [1.35, 7.7], [1, 8.3], [1.1, 8.5], [.78, 9.2], [.88, 9.4], [.55, 10.4], [.62, 10.6], [.3, 12.2], [.12, 14.6], [0, 15.4]]
    k.add(new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r * s, y * s)), seg), GOLD, {}, 'solid', .3)
  }
  for (const [r, h, y, c] of [[6.7, 1.1, 0, CREAM], [6.2, .9, 1.1, RED], [5.7, .8, 2, CREAM]] as const) { k.cyl(r, r + .12, h, c, [0, y + h / 2, 0], undefined, 32); k.cyl(r + .16, r + .16, .14, DEEP, [0, y + h, 0], undefined, 32) }
  k.at([0, 2.8, 0], 0, () => bell(1, 40)); for (const [y, r] of [[4.2, 4.72], [5.2, 4.5], [7.3, 3.5]]) k.add(new THREE.TorusGeometry(r, .1, 6, 40), RED, { p: [0, y, 0], r: [PI / 2, 0, 0] })
  k.ball(.34, '#ffe2ae', [0, 18.4, 0], undefined, 'glow'); for (let i = 0; i < 30; i++) { const a = i / 30 * PI * 2; k.ball(.09, '#ffdf9e', [Math.cos(a) * 6.75, 1.3, Math.sin(a) * 6.75], undefined, 'glow', 5); if (i % 2) k.ball(.08, '#ffdf9e', [Math.cos(a) * 5.75, 3, Math.sin(a) * 5.75], undefined, 'glow', 5) }
  // After dark chains of bulbs draw its shape.
  for (const [y, r, n] of [[4.36, 4.86, 26], [5.36, 4.62, 26], [7.46, 3.6, 22], [9.3, 1.95, 14], [11.2, 1.25, 10], [13.3, .72, 7]] as const) for (let i = 0; i < n; i++) k.ball(.085, '#ffdf9e', [Math.cos(i / n * PI * 2) * r, y, Math.sin(i / n * PI * 2) * r], undefined, 'glow', 5); for (let i = 0; i < 6; i++) k.pool([Math.cos(i * PI / 3) * 8, 2, Math.sin(i * PI / 3) * 8], 9)
  for (let i = 0; i < 8; i++) { const a = (i + .5) * PI / 4; k.at([Math.cos(a) * 5.6, 2, Math.sin(a) * 5.6], 0, () => bell(.19, 14)) }
  // The door, its steps, and lamps of brass.
  k.at([0, 0, 6.1], 0, () => {
    for (let i = 0; i < 4; i++) k.box(4.4 - i * .5, .28, 2.4 - i * .5, CREAM, [0, .14 + i * .27, .7 - i * .24], undefined, .04); k.box(3, 3.5, 1.2, RED, [0, 2.7, -.2], undefined, .08); k.slab(1.5, 2.3, .08, LIT, [0, 2.25, .44], undefined, 'glow'); k.slab(.07, 2.3, .06, DEEP, [0, 2.25, .5])
    for (const s of [-1, 1]) { k.cyl(.16, .2, 3.1, GOLD, [s * 1.2, 2.6, .55], undefined, 10); k.cyl(.05, .07, 1.5, DARK, [s * 2.7, .75, 1.6], undefined, 7); k.ball(.24, '#ffdf9e', [s * 2.7, 1.7, 1.6], undefined, 'glow'); k.lamp([s * 2.7, 1.7, 1.6], 6) }
    for (let i = 0; i < 3; i++) k.add(new THREE.ConeGeometry(2.3 - i * .62, .85, 4), i % 2 ? RED : GOLD, { p: [0, 4.8 + i * .62, -.1], r: [0, PI / 4, 0], s: [1, 1, .62] }); garland(k, [-1.3, 4.1, .75], [1.3, 4.1, .75], .45, ['#f0a02a', '#d9483a', '#f6ead2'], 20, .09)
  }); k.pool([0, 3, 7], 13)
}
/** A mangrove: a round crown on a cage of roots that stand in the mud. */
function mangrove(k: Parts, x: number, z: number, s: number) {
  k.at([x, -1.1, z], k.rand(0, 6), () => {
    for (let i = 0; i < 7; i++) { const a = i * .9; k.cyl(.045, .06, 1.7, '#6b5140', [Math.cos(a) * .42, .75, Math.sin(a) * .42], [Math.sin(a) * .55, 0, -Math.cos(a) * -.55], 5) }
    k.cyl(.13, .17, 1.4, '#6b5140', [0, 1.9, 0], undefined, 6); const g = k.pick(['#5f7f45', '#6b8a48', '#54744a']); if (z < 37.4 && k.rand() < .5) k.puff(1.15, g, [0, 2.9, 0], [1.15, .72, 1.1]); else { k.ball(1.1, g, [0, 2.85, 0], [1.2, .72, 1.1], 'solid', 9); k.ball(.72, k.pick(['#7a9a4c', '#6b8a48']), [-.4, 3.25, .2], [1.2, .7, 1.1], 'solid', 7) } k.ball(.8, g, [.75, 2.55, .3], [1.1, .7, 1], 'solid', 8)
  }, s)
}
/** A flamingo. One leg up, half of them with the head in the water. */
function flamingo(k: Parts, x: number, z: number, i: number) {
  const P = i % 3 ? '#f09aa6' : '#f6b8b8', low = i % 2 === 0
  k.at([x, -1.05, z], k.rand(-1.4, 1.4), () => {
    k.cyl(.022, .022, 1.15, '#d9698a', [0, .58, 0], undefined, 5); k.cyl(.02, .02, .6, '#d9698a', [.1, .95, .1], [.9, 0, 0], 5); k.ball(.3, P, [0, 1.28, 0], [.85, .72, 1.25], 'solid', 10); k.add(new THREE.ConeGeometry(.15, .4, 6), '#e0637a', { p: [0, 1.28, -.42], r: [-PI / 2 - .25, 0, 0] })
    const N: V3[] = low ? [[0, 1.4, .3], [0, 1.42, .55], [0, 1.15, .72], [0, .75, .7], [0, .38, .62]] : [[0, 1.4, .3], [0, 1.62, .46], [0, 1.9, .4], [0, 2.16, .36], [0, 2.34, .5]]
    k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(N.map(p => new THREE.Vector3(...p))), 12, .055, 6), P); const h = N[4]; k.ball(.095, P, h, [.8, .9, 1.15], 'solid', 8); k.add(new THREE.ConeGeometry(.045, .2, 6), '#2b2a30', { p: [0, h[1] - .08, h[2] + (low ? -.04 : .13)], r: [low ? PI : 2.3, 0, 0] })
  })
}
/** The Old Caves: a hill of dark rock with a pillared hall, a tall round window, and a leopard who sleeps above it. */
function caves(k: Parts) {
  for (const [x, y, z, w, h, d] of [[-7, 0, -6.4, 17, 10.5, 12], [7.4, 0, -7, 17, 12.4, 13], [0, 0, -8, 18, 15, 11], [-13, 0, -3.4, 8, 6.4, 9], [13.6, 0, -3.6, 8, 7.4, 9], [4.4, 12, -8.4, 9, 5.4, 7], [-10.6, 0, 1.4, 4.4, 3.2, 4], [11.6, 0, 1.2, 4.6, 4, 4.2]] as const) crag(k, x, y, z, w, h, d, k.pick([ROCK, '#7f705f', '#94836f', '#857462']))
  // Green on the ledges: the forest always comes back.
  for (const [x, y, z, r] of [[-7, 10.6, -6, 1.7], [-3.4, 15, -8, 1.8], [2.4, 14.8, -6, 1.3], [5, 17.4, -8.4, 1.9], [10.4, 12.4, -7, 1.9], [13.8, 7.6, -3.4, 1.3], [-13.4, 6.6, -3, 1.4], [-10.6, 3.3, 1.2, .7]] as const) { k.puff(r, k.pick(['#5f8246', '#6f8f45', '#567a44']), [x, y + r * .3, z], [1.2, .7, 1]); k.puff(r * .6, '#7a9a4c', [x + r, y - .2, z + r * .5], [1.1, .6, 1]) } for (let i = 0; i < 12; i++) k.slab(.05, 1.2 + (i % 4) * .5, .05, '#5f8246', [-7.6 + i * 1.4, 6.9 - (i % 4) * .22, 1.9])
  k.box(17, 7.4, 3, '#9a8972', [0, 3.7, .2], undefined, .25); k.box(18, .7, 3.8, '#7f705f', [0, 7.5, .3], undefined, .2); k.box(17.6, .5, 5, '#b3a48e', [0, .25, 1.6], undefined, .08)
  // The hall: darkness, a warm light deep inside, eight pillars, and a small round shrine.
  k.slab(14.6, 3.6, .1, '#2a211d', [0, 2.4, 1.72]); k.slab(3, 2.8, .06, LIT, [0, 2, 1.8], undefined, 'glow'); k.cyl(.9, 1, 1.1, '#8a7a68', [0, 1.1, 2], undefined, 16); k.ball(.88, '#9a8972', [0, 1.7, 2], [1, .85, .6], 'solid', 14); k.box(.4, .4, .4, '#8a7a68', [0, 2.6, 2], undefined, .04)
  for (let i = 0; i < 8; i++) { const x = -7 + i * 2; k.box(.85, .5, .85, '#b3a48e', [x, .75, 2.7], undefined, .06); k.cyl(.27, .34, 2.4, '#a89880', [x, 2.1, 2.7], undefined, 10); k.ball(.42, '#b3a48e', [x, 3.4, 2.7], [1, .55, 1], 'solid', 12); k.box(.9, .4, .9, '#b3a48e', [x, 3.82, 2.7], undefined, .05) }
  k.box(16, .6, 1.4, '#a89880', [0, 4.3, 2.4], undefined, .08); const arch = new THREE.Shape(); arch.moveTo(-1.5, 0); arch.absarc(0, .9, 1.6, PI * 1.15, -PI * .15, true); arch.lineTo(1.5, 0); arch.closePath(); k.add(new THREE.ExtrudeGeometry(arch, { depth: .14, bevelEnabled: false, curveSegments: 18 }), '#b3a48e', { p: [0, 4.7, 1.66] }); k.add(new THREE.ExtrudeGeometry(arch, { depth: .06, bevelEnabled: false, curveSegments: 18 }), LIT, { p: [0, 4.95, 1.8], s: .78 }, 'glow'); for (const x of [-.62, 0, .62]) k.slab(.08, 1.9, .06, '#7f705f', [x, 5.75, 1.9])
  for (const x of [-5.4, 5.4]) { k.box(1.7, 1.9, .3, '#8a7a68', [x, 5.8, 1.7], undefined, .1); for (let i = 0; i < 3; i++) k.ball(.26, '#b3a48e', [x - .5 + i * .5, 5.8, 1.9], [.8, 1.7, .5], 'solid', 8) } for (const s of [-1, 1]) { k.cyl(.05, .07, 1.3, DARK, [s * 8.2, 1.1, 3.4], undefined, 6); k.ball(.2, '#ffc46a', [s * 8.2, 1.9, 3.4], undefined, 'glow'); k.lamp([s * 8.2, 1.9, 3.4], 6) } k.pool([0, 3, 4], 13)
  // The leopard on the ledge. After dark its eyes shine.
  k.at([5.6, 7.86, 1], 1.2, () => { const C = '#d9a04e', S = '#4a3428'; k.ball(.42, C, [0, .38, 0], [.85, .8, 2.1], 'solid', 12); k.ball(.27, C, [0, .72, 1], [1, .92, 1], 'solid', 12); k.ball(.13, '#f0dcb4', [0, .64, 1.22], [1.1, .8, 1], 'solid', 8); k.ball(.04, S, [0, .7, 1.35], undefined, 'solid', 6); for (const s of [-1, 1]) { k.ball(.08, C, [s * .19, .95, .95], undefined, 'solid', 7); k.cyl(.1, .09, .8, C, [s * .22, .12, .95], [PI / 2, 0, 0], 7); k.slab(.06, .045, .03, '#ffe9a0', [s * .1, .77, 1.245], undefined, 'glow') }
    for (let i = 0; i < 26; i++) { const a = -1.3 + (i * 1.7) % 2.6, z = -.75 + (i * .37) % 1.5, q = Math.sqrt(1 - (z / .9) ** 2); k.ball(.055, S, [Math.sin(a) * .36 * q, .38 + Math.cos(a) * .335 * q, z], undefined, 'solid', 5) } k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, .35, -.8], [.1, .1, -1.15], [.35, -.35, -1.25], [.3, -.75, -1.1]].map(p => new THREE.Vector3(...p as V3))), 10, .06, 6), C); k.ball(.08, S, [.3, -.8, -1.08], undefined, 'solid', 6) })
}
function front(l: Layout, ox: number) {
  const k = new Parts(71, ox); k.at([20, 0, -5], 0, () => k.flood(() => pagoda(k)))
  for (const [x, w, n, wall, trim] of [[-66, 14, 8, '#b9d3b6', '#2f6f6b'], [-51, 14, 6, '#f2dfc4', '#a33a2e'], [51, 14, 7, '#e8b79a', '#33506b'], [66, 13, 9, '#cfd3e0', '#7a4f94']] as const) k.at([x, 0, -4.5], 0, () => deco(k, w, 10, { floors: n, wall, trim, ground: 'plain' })); k.at([-31, 0, -4.5], 0, () => deco(k, 10, 10, { floors: 5, wall: '#efcf7c', trim: '#2f7f7a' }))
  // Poha Corner: yellow rice in wide steel plates, green chilli, and jalebi in syrup.
  k.at([-17.6, 0, -4.5], 0, () => {
    deco(k, 15, 10, { floors: 2, wall: '#cfe0b4', trim: '#5f7f3a', ground: 'none', tower: 1.8 }); const f = 5; k.slab(14.2, 3.2, .1, '#5f7f3a', [0, 1.75, f]); for (const x of [-4.8, 0, 4.8]) { k.slab(4, 1.9, .06, LIT, [x, 2.2, f + .08], undefined, 'glow'); k.aside(73 + x * 7, () => goods(k, x, 0.72, f + .13, 3.6, 2)) } k.box(6, 1, 1.1, '#8a5f3c', [3.4, .5, f + .7], undefined, .05)
    for (const [x, c] of [[1.4, '#f0c23a'], [3.2, '#f0c23a'], [5.1, '#e8852c']] as const) { k.cyl(.75, .66, .12, '#c4c9c9', [x, 1.06, f + .7], undefined, 20); k.ball(.6, c, [x, 1.12, f + .7], [1, .36, 1], 'solid', 14); for (let i = 0; i < 7; i++) k.ball(.05, i % 2 ? '#5f8f3a' : '#c8432f', [x + Math.cos(i * 2.4) * .32, 1.31, f + .7 + Math.sin(i * 2.4) * .32], undefined, 'solid', 5) }
    for (let i = 0; i < 28; i++) k.box(.5, .07, 1.7, i % 2 ? CREAM : '#5f8f3a', [-6.75 + i * .5, 3.3, f + .85], [.24, 0, 0], .02)
  })
  l.tables.filter(t => Math.abs(t[0] - ox) < 80).forEach(([x, z], i) => table(k, x - ox, z, '#f0e0c2', i % 2 ? '#5f8f3a' : undefined)); seaRoad(k, { free: [-20], wall: [[-80, -2], [2, 80]], shore: 'none', bloom: ['#f5bd3a', '#d9487a', '#f6ead2'] })
  // The creek: mangroves, a wooden walk with rails and lamps, and pink birds in the shallows.
  for (let i = 0; i < 120; i++) { const x = -79 + (i * 61.8) % 158 + k.rand(-1, 1), z = 33.4 + ((i * 7) % 9) * 2.5 + k.rand(-.8, .8); if (Math.sin(x * .16 + 1) + .5 * Math.sin(x * .37) > -.55 && Math.abs(x) > (z > 39 ? 13 : 5) && !(x > 13 && x < 34 && z > 36)) mangrove(k, x, z, k.rand(.85, 1.45)) }
  for (let i = 0; i < 17; i++) flamingo(k, 24 + Math.cos(i * 2.4) * Math.sqrt(i + .4) * 2.5 + k.rand(-.6, .6), 43 + Math.sin(i * 2.4) * Math.sqrt(i + .4) * 1.7 + k.rand(-.5, .5), i); for (let i = 0; i < 6; i++) flamingo(k, -11 + Math.cos(i * 2.4) * Math.sqrt(i + .3) * 1.5, 52 + Math.sin(i * 2.4) * Math.sqrt(i + .3) * 1.2, i)
  for (let z = 29.4; z < 46.4; z += .42) k.slab(z > 42 ? 19 : 3, .09, .38, k.pick(['#a87a4e', '#9a6f48', '#b0835a']), [0, .06, z]); for (const [x, z] of [[-9.3, 42.4], [-9.3, 46.2], [-3, 46.2], [3, 46.2], [9.3, 46.2], [9.3, 42.4], [-1.4, 34], [1.4, 34], [-1.4, 38], [1.4, 38], [-1.4, 42], [1.4, 42]]) k.cyl(.1, .12, 3.2, '#6b4a32', [x, -.6, z], undefined, 7)
  for (const s of [-1, 1]) { k.slab(.07, .07, 12.4, WOOD, [s * 1.42, .96, 35.9]); k.slab(.07, .07, 12.4, WOOD, [s * 1.42, .5, 35.9]); k.slab(8, .07, .07, WOOD, [s * 5.4, .96, 42.3]); k.slab(.07, .07, 4, WOOD, [s * 9.35, .96, 44.3]); for (let i = 0; i < 4; i++) k.slab(.08, 1, .08, WOOD, [s * 1.42, .5, 30.4 + i * 3.8]); k.cyl(.05, .07, 2.3, DARK, [s * 9.2, 1.1, 46.2], undefined, 7); k.ball(.22, '#ffdf9e', [s * 9.2, 2.4, 46.2], undefined, 'glow'); k.lamp([s * 9.2, 2.4, 45.6], 7) } k.slab(18.7, .07, .07, WOOD, [0, .96, 46.3]); k.slab(18.7, .07, .07, WOOD, [0, .5, 46.3]); for (let i = 0; i < 9; i++) k.slab(.08, 1, .08, WOOD, [-8 + i * 2, .5, 46.3])
  return k
}
function inland(_l: Layout, ox: number) {
  const k = new Parts(72, ox)
  for (const [x, z, w, n, c, t, turn] of [[-59, -30.8, 24, 5, '#e8b79a', '#2f7f7a', 0], [-59, -15.6, 24, 6, '#cfd3e0', '#c8604a', PI], [20, -30.8, 32, 5, '#efd9a7', '#a33a2e', 0], [20, -16, 32, 2, '#b9d3b6', '#33506b', PI], [57, -30.8, 24, 6, '#f2dfc4', '#5f7f56', 0], [57, -15.6, 24, 5, '#a9cdd0', '#c8604a', PI]] as const) k.at([x, 0, z], turn, () => block(k, w, turn && x === 20 ? 4 : 6, n, c, t))
  const shop = (x: number, w: number, n: number, c: string, t: string) => k.at([x, 0, -38], PI, () => block(k, w, 7, n, c, t)); shop(-66, 13, 4, '#efcf7c', '#33506b'); shop(-51, 14, 5, '#a9cdd0', '#a33a2e'); shop(-28.6, 16, 3, '#dcb3bf', '#2f7f7a'); shop(-11.4, 15, 4, '#cfe0b4', '#8a4a3a'); shop(12, 16, 4, '#f0b98d', '#33506b'); shop(29, 15, 3, '#cfd3e0', '#5f7f56'); shop(51, 14, 5, '#efd9a7', '#7a4f94'); shop(66, 13, 4, '#e8b79a', '#2f7f7a')
  stationRoad(k, [-68, -48, -38, -2.6, 4, 21, 38, 58, 72], [-75, -52, -30, -8, 6, 36, 52, 66]); for (const x of [-37, -20, -3]) lampPost(k, x, -23 + (x % 2 ? 2.6 : -2.6)); for (const x of [8, 22, 34, -66, -52, 48, 64]) lampPost(k, x, -25.6)
  for (const [x, z] of [[-47, -23.4], [47.4, -23.2], [-68, -23], [20, -23], [68, -23], [-34, -20.4], [-14, -20.4]]) tree(k, x, z, 1.15, '#6f8f45')
  // Behind the railway the city is over: green hills with forest on them.
  for (const [x, z, r, h] of [[-66, -128, 30, 19], [-34, -134, 34, 27], [2, -130, 32, 20], [34, -136, 36, 30], [70, -129, 30, 21]] as const) { k.ball(r, k.pick(['#6d8a48', '#758f4c', '#64824a']), [x, -2, z], [1, h / r, .6], 'solid', 22); for (let i = 0; i < 44; i++) { const a = i * 2.4, q = Math.sqrt((i + .5) / 44) * .9, px = Math.cos(a) * q, pz = Math.abs(Math.sin(a) * q); k.ball(k.rand(1.7, 3), k.pick(['#4f7040', '#5a7a42', '#668648', '#547548']), [x + px * r, -2 + h * Math.sqrt(1 - q * q) + .5, z + pz * r * .6], [1.1, .85, 1], 'solid', 7) } }
  for (let x = -74; x < 78; x += 7.5) tree(k, x + k.rand(-1.5, 1.5), -108 + k.rand(-1.5, 1), k.rand(1, 1.5), k.pick(['#6f8f45', '#5f8246'])); hoarding(k, 65, 8.6, -64, 0, 11, 6, 1); k.at([65, 0, -76], 0, () => block(k, 20, 22, 6, '#b9d3b6', '#a33a2e')); return k
}
function park(l: Layout, ox: number) {
  const k = new Parts(73, ox); railway(k, '#a9b07a', '#97a06a'); stationHouse(k, '#cfe0b4', '#2f6f6b', '#a0583f'); k.at([-60, 0, -78], 0, () => k.flood(() => caves(k))); l.benches.filter(b => Math.abs(b[0] - ox) < 80).forEach(([x, z, f]) => bench(k, x - ox, z, f, '#5f7f56')); fence(k, -74, -13, -60.4, -44)
  // The lake with lotus flowers and two boats in the shape of swans.
  k.at([-28, 0, -78], 0, () => { k.add(new THREE.CylinderGeometry(9.1, 9.1, .16, 44), '#cbbfa8', { p: [0, .08, 0], s: [1, 1, .5] }); k.add(new THREE.CylinderGeometry(8.6, 8.6, .18, 44), '#3f8a8a', { p: [0, .09, 0], s: [1, 1, .48] })
    for (let i = 0; i < 18; i++) { const a = i * 2.4, q = .5 + .42 * ((i * .37) % 1), x = Math.cos(a) * 8.2 * q, z = Math.sin(a) * 3.8 * q; k.cyl(.36, .36, .03, '#5f8f4a', [x, .2, z], undefined, 9); if (i % 2) for (let j = 0; j < 6; j++) k.ball(.1, '#f0a0b8', [x + Math.cos(j * 1.05) * .1, .3, z + Math.sin(j * 1.05) * .1], [.6, 1.3, .6], 'solid', 5) }
    for (const [x, z, t] of [[-3, .6, .5], [3.4, -1, 2.4]]) k.at([x, .15, z], t, () => { k.ball(.75, '#f6f0e4', [0, .2, 0], [.85, .55, 1.4], 'solid', 14); k.box(.8, .3, .8, '#c8432f', [0, .55, -.1], undefined, .06); k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, .3, .8], [0, .9, 1.15], [0, 1.4, .95], [0, 1.75, 1.05]].map(p => new THREE.Vector3(...p as V3))), 12, .13, 7), '#f6f0e4'); k.ball(.19, '#f6f0e4', [0, 1.8, 1.12], [.9, .9, 1.2], 'solid', 9); k.add(new THREE.ConeGeometry(.08, .28, 7), '#e8852c', { p: [0, 1.76, 1.42], r: [PI / 2, 0, 0] }) }) })
  // Rails of the toy train, and its little halt.
  const N = 72; for (let i = 0; i < N; i++) { const a = i / N * PI * 2, x = -28 + Math.cos(a) * 12, z = -78 + Math.sin(a) * 6.6, t = Math.atan2(Math.cos(a) * 6.6, -Math.sin(a) * 12), L = Math.hypot(Math.sin(a) * 12, Math.cos(a) * 6.6) * PI * 2 / N; k.slab(.14, .06, 1.05, '#7a5a40', [x, .08, z], [0, -t, 0]); for (const o of [-.34, .34]) k.slab(L + .05, .07, .06, '#77706c', [x - Math.sin(t) * o, .14, z + Math.cos(t) * o], [0, -t, 0]) }
  k.at([-28, 0, -86.9], PI, () => { for (const x of [-1.8, 1.8]) k.cyl(.07, .09, 2.5, '#c8432f', [x, 1.25, 1], undefined, 7); for (const s of [-1, 1]) k.box(4.6, .1, 1.1, s > 0 ? '#e8ae3c' : '#c8432f', [0, 2.62, 1 + s * .5], [s * .32, 0, 0], .03) })
  for (const [x, z, s] of [[-72, -64, 1.2], [-70, -91, 1.4], [-49, -91, 1.3], [-41, -65, 1.1], [-16.4, -64, 1.2], [-17, -90, 1.2], [-46.6, -72, .9]]) tree(k, x, z, s, k.pick(['#5f8246', '#6f8f45'])); banyan(k, -72.4, -76, .8); bed(k, -31, -65, 1, ['#f5bd3a', '#d9483a']); bed(k, -25, -65, 1, ['#d9487a', '#f6ead2']); for (const [x, z] of [[-41, -73], [-41, -84], [-15.6, -70]]) lampPost(k, x, z); for (let i = 0; i < 14; i++) rock(k, -74 + k.rand(0, 4) + (i % 2) * 24, .1, -66 - k.rand(0, 5), k.rand(.3, .8)); palm(k, -38, -92, 1.1)
  return k
}
const sign = (text: string, bg: string, ink: string, w: number, h: number, x: number, y: number, z: number, face = 0): SignAt => ({ text, bg, ink, w, h, p: [x, y, z] as V3, face })
export const view: AreaView = {
  parts: [front, inland, park], open: [[-2.6, 2.6]], toy: [-28, 0, -78],
  ground: [...STREETS, [4, 38, -66, -57.2, .05, 'tile', 5], [-75, -13.5, -94, -60.4, .04, 'grass', 9], [-68, -52, -75, -57.2, .055, 'path', 4], [-45.6, -42.4, -87.6, -60, .06, 'path', 4], [-44, -13.5, -87.4, -84.8, .06, 'path', 4]],
  signs: [
    sign('Park Poha Corner', '#5f7f3a', '#fff1d2', 6, .7, -17.6, 4.05, 1.42), sign('Golden Pagoda', '#a83a2c', '#ffe6a8', 3, .5, 20, 4.25, 1.52), sign('Old Caves', '#7f705f', '#fff1d2', 3, .5, -66.6, 1.5, -66), sign('Leopards live here', '#e8ae3c', '#3a2a24', 2.2, .42, -52.6, 1.3, -65.6), sign('Lotus Lake', '#2f7f7a', '#fff1d2', 2.4, .42, -28, 2.3, -85.6),
    sign('National Park', '#f0b93a', '#2b2f45', 4.4, .8, 21, 5.4, -69.52), sign('National Park', '#f0b93a', '#2b2f45', 2.6, .7, 13, 4.2, -88.4), sign('National Park', '#f0b93a', '#2b2f45', 2.2, .55, 20, 2.9, -98.2), sign('Forest Park', '#5f7f56', '#fff1d2', 4.6, .6, -44, 2.5, -60.2)],
  boxes: [[-59, -4.5, 15.5, 5, 27], [-23, -4.5, 13.5, 5, 14], [20, -5, 6.8, 6.6, 12], [58, -4.5, 15.5, 5, 27], [21, -75, 17.5, 6.6, 8], [-59, -30.8, 12, 3, 17], [-59, -15.6, 12, 3, 20], [20, -30.8, 16, 3, 17], [20, -16, 16, 2, 8], [57, -30.8, 12, 3, 20], [57, -15.6, 12, 3, 17], [-59, -38, 15, 3.6, 16], [-20, -38, 16.5, 3.6, 13], [20, -38, 17, 3.6, 13], [59, -38, 15, 3.6, 16], [-60, -83, 15, 6.4, 12], [65, -76, 10, 11, 20]],
}
