import * as THREE from 'three'
import { bench, DARK, lampPost, table, tree, WOOD } from '../buildings'
import { banyan, block, cart, deco, garland, goods, palm, pane, wire } from '../city'
import { bazaar, bed, railway, rock, seaRoad, stationHouse, stationRoad, STREETS } from '../frame'
import { Parts, type V3 } from '../geo'
import type { Layout } from '../../net'
import type { AreaView, SignAt } from './types'

const PI = Math.PI, CREAM = '#f3e2be', LIT = '#ffcf87', STONE = '#b3a48e', LIME = '#efe6d6'

/** A Bandra bungalow: a deep porch with thin posts, wooden shutters and a steep tiled roof. */
function bungalow(k: Parts, w: number, wall: string, trim: string, roof = '#a5503a') {
  const d = 8.4, f = d / 2 - .8; k.box(w, 6.4, d - 1.6, wall, [0, 3.4, -.8], undefined, .08); k.slab(w + .5, .5, d + .4, STONE, [0, .25, 0])
  for (let i = 0; i < 2; i++) k.slab(w + .3, .14, 2, trim, [0, 3.5 + i * 0, f + .9]); for (let i = 0; i <= 4; i++) { const x = -w / 2 + .3 + i * (w - .6) / 4; k.cyl(.07, .09, 3, CREAM, [x, 2, f + 1.7], undefined, 7); k.cyl(.06, .07, 2.5, CREAM, [x, 4.8, f + 1.7], undefined, 7) }
  k.slab(w, .08, .08, trim, [0, 4.4, f + 1.7]); for (let i = 0; i < w / .34; i++) k.slab(.05, .8, .05, i % 2 ? CREAM : trim, [-w / 2 + .2 + i * .34, 4, f + 1.7])
  for (let i = 0; i < 3; i++) for (const y of [1.9, 5.1]) { const x = (i - 1) * w / 3.2; if (i === 1 && y < 3) { k.slab(1.3, 2.4, .1, trim, [x, 1.7, f + .04]); k.slab(.9, .7, .05, LIT, [x, 2.3, f + .11], undefined, 'glow'); continue } k.slab(1.2, 1.5, .08, CREAM, [x, y, f + .03]); k.slab(.9, 1.3, .06, (i + y) % 3 > 1 ? '#5f7682' : LIT, [x, y, f + .08], undefined, (i + y) % 3 > 1 ? 'solid' : 'glow'); for (const s of [-1, 1]) k.at([x + s * .84, y, f + .12], s * .35, () => { k.slab(.55, 1.45, .06, trim, [0, 0, 0]); for (let q = 0; q < 6; q++) k.slab(.42, .05, .04, CREAM, [0, -.55 + q * .22, .04]) }) }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.slab(w + .9, .13, 1.45, i % 2 ? roof : '#964733', [0, 8.9 - i * .56, -.1 + s * (.6 + i * 1.12)], [s * .465, 0, 0]); k.slab(w + 1, .2, .34, CREAM, [0, 9.2, -.1]); for (const s of [-1, 1]) { const g = new THREE.Shape([[-4.4, 0], [4.4, 0], [0, 2.6]].map(p => new THREE.Vector2(p[0], p[1]))); k.add(new THREE.ExtrudeGeometry(g, { depth: .14, bevelEnabled: false }), wall, { p: [s * (w / 2 - .1), 6.5, -.1], r: [0, PI / 2, 0] }, 'solid', .1); k.at([s * (w / 2 + .06), 7.4, -.1], s * PI / 2, () => k.cyl(.45, .45, .08, LIT, [0, 0, 0], [PI / 2, 0, 0], 14)) }
  for (const s of [-1, 1]) { k.puff(.6, '#6f8f4f', [s * (w / 2 - .7), .9, f + 2.6]); for (let i = 0; i < 12; i++) k.ball(.1, '#d9698a', [s * (w / 2 - .7) + Math.cos(i * 2.4) * .5, 1 + (i % 5) * .13, f + 2.6 + Math.sin(i * 2.4) * .5], undefined, 'solid', 5) } k.ball(.12, '#ffdf9e', [0, 3.2, f + 1], undefined, 'glow', 7); k.lamp([0, 3, f + 1.4], 5.5)
}
/** Wall paintings of the Painted Lane. All of them are ours. */
function mural(k: Parts, v: number, w: number, h: number) {
  const bg = ['#2f7f94', '#e8a33c', '#7a4f94', '#d9698a', '#2f8f84', '#c8432f'][v % 6]; k.slab(w, h, .06, bg, [0, h / 2, 0]); const disc = (x: number, y: number, r: number, c: string, z = .05, s: V3 = [1, 1, .08]) => k.ball(r, c, [x, y, z], s, 'solid', 16)
  if (v % 6 === 0) { for (let i = 0; i < 4; i++) for (let j = 0; j < w / 1.1; j++) k.add(new THREE.TorusGeometry(.42, .07, 4, 10, PI), ['#a9cbd2', '#f6ead2'][i % 2], { p: [-w / 2 + .6 + j * 1.1 + (i % 2) * .5, .3 + i * .42, .05], s: [1, .7, .4] }); disc(-.4, h * .68, .95, '#e8a33c', .05, [1.5, .75, .08]); k.add(new THREE.ConeGeometry(.6, .9, 3), '#e8a33c', { p: [-2.1, h * .68, .05], r: [0, 0, -PI / 2], s: [1, 1, .1] }); disc(.45, h * .73, .15, '#fffaf0', .12); disc(.48, h * .73, .08, DARK, .15); for (let i = 0; i < 3; i++) k.slab(.09, .9, .04, '#c8432f', [-.9 + i * .4, h * .68, .12]) }
  else if (v % 6 === 1) { disc(0, h * .45, 1.15, '#c8432f'); for (let i = 0; i < 16; i++) { const a = i * PI / 8; k.slab(.16, .7, .04, i % 2 ? '#fffaf0' : '#c8432f', [Math.sin(a) * 1.65, h * .45 + Math.cos(a) * 1.4, .05], [0, 0, -a]) } for (const s of [-1, 1]) { disc(s * .4, h * .52, .24, '#fffaf0', .12, [1.2, .7, .08]); disc(s * .4, h * .52, .11, DARK, .15) } k.add(new THREE.TorusGeometry(.42, .06, 4, 12, PI), '#fffaf0', { p: [0, h * .4, .13], r: [0, 0, PI], s: [1, .7, .4] }) }
  else if (v % 6 === 2) { disc(0, h * .5, 1, '#8d5834', .05, [.9, 1.15, .08]); disc(0, h * .72, 1.1, '#1d1716', .04, [1, .8, .08]); for (const s of [-1, 1]) { disc(s * .36, h * .54, .2, '#fffaf0', .12, [1.2, .6, .08]); disc(s * .36, h * .54, .1, DARK, .15); for (let i = 0; i < 4; i++) disc(s * (1.5 + (i % 2) * .5), h * (.25 + i * .17), .3, ['#d9698a', '#f5bd3a', '#c8432f', '#8fc0a0'][i], .06) } disc(0, h * .6, .09, '#c8432f', .14); disc(0, h * .36, .24, '#c8432f', .13, [1, .45, .08]) }
  else if (v % 6 === 3) { for (let i = 0; i < 7; i++) { const x = -w / 2 + .5 + i * (w - 1) / 6, H = .9 + (i * 37 % 10) * .17; k.slab((w - 1) / 6.6, H, .04, ['#33506b', '#f3e2be', '#7a4f94'][i % 3], [x, H / 2, .05]); for (let j = 0; j < H / .4 - 1; j++) k.slab(.16, .18, .03, '#f5bd3a', [x + (j % 2 - .5) * .3, .3 + j * .4, .08]) } disc(w * .22, h * .76, .55, '#f5bd3a'); k.slab(w * .6, .34, .04, '#7a4a78', [-w * .1, h * .56, .06]); for (let i = 0; i < 5; i++) k.slab(.4, .16, .03, '#ffe0ac', [-w * .32 + i * w * .11, h * .57, .09]) }
  else if (v % 6 === 4) { for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) { const a = j * .9, x = -w / 2 + .8 + i * (w - 1.6) / 4, y = h * (.35 + (i % 2) * .3); disc(x + Math.cos(a) * .34, y + Math.sin(a) * .34, .2, ['#d9698a', '#f5bd3a', '#fffaf0'][i % 3], .06); if (!j) disc(x, y, .17, '#c8432f', .12) } }
  else { k.add(new THREE.ConeGeometry(.7, 1.5, 4), '#fffaf0', { p: [-.2, h * .55, .05], r: [0, 0, 1.1], s: [1, 1, .1] }); for (const s of [-1, 1]) k.slab(1.9, .5, .04, '#fffaf0', [s * 1, h * .62, .06], [0, 0, s * .5]); disc(-1, h * .45, .3, '#fffaf0', .08); for (let i = 0; i < 9; i++) disc(-w / 2 + .5 + i * (w - 1) / 8, .4 + (i % 2) * .3, .22, '#f5bd3a', .05) }
}
/** The church on its hill: two pointed towers, a round window, and steps up to the door. */
function church(k: Parts) {
  k.add(new THREE.CylinderGeometry(11.4, 13.4, 3.2, 28), '#86995a', { p: [0, 1.6, 0] }, 'solid', .2); k.cyl(11.2, 11.2, .12, '#b9a98c', [0, 3.22, 0], undefined, 28); const y = 3.2
  for (let i = 0; i < 10; i++) k.slab(5 + i * .16, .32, .62, i % 2 ? '#cbbfa8' : '#bdb09a', [0, y - .16 - i * .32, 10.9 + i * .42]); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.ball(.13, '#ffdf9e', [s * 2.9, y + .5 - i * .9, 11.2 + i * 1.18], undefined, 'glow', 6)
  k.box(9, 8, 13, LIME, [0, y + 4, -1.4], undefined, .1); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.slab(1.6, .14, 13.6, i % 2 ? '#8f6a5a' : '#9c7564', [s * (.7 + i * 1.3), y + 11.2 - i * 1.02, -1.4], [0, 0, -s * .665]); const g = new THREE.Shape([[-4.5, 0], [4.5, 0], [0, 3.6]].map(p => new THREE.Vector2(p[0], p[1]))); k.add(new THREE.ExtrudeGeometry(g, { depth: 12.8, bevelEnabled: false }), LIME, { p: [0, y + 7.9, -7.8] }, 'solid', .1)
  for (const s of [-1, 1]) {
    const x = s * 4.6, z = 4.6; k.box(3.1, 13, 3.1, LIME, [x, y + 6.5, z], undefined, .08); for (const q of [4.2, 8.6, 13]) k.box(3.5, .3, 3.5, '#b0705a', [x, y + q, z], undefined, .05); for (let i = 0; i < 4; i++) k.at([x, 0, z], i * PI / 2, () => { for (const o of [-.6, .6]) { k.slab(.62, 2.3, .08, '#b0705a', [o, y + 10.7, 1.54]); k.slab(.42, 2, .06, LIT, [o, y + 10.6, 1.58], undefined, 'glow') } k.slab(.7, 2.2, .06, '#5f7682', [0, y + 6.4, 1.56]); k.add(new THREE.ConeGeometry(.42, 1.3, 4), CREAM, { p: [1.35, y + 13.8, 1.35], r: [0, PI / 4, 0] }) })
    k.add(new THREE.ConeGeometry(2.15, 7.4, 4), '#8f6a5a', { p: [x, y + 16.8, z], r: [0, PI / 4, 0] }); k.slab(.12, 1.1, .12, '#e0b050', [x, y + 21, z]); k.slab(.6, .12, .12, '#e0b050', [x, y + 21.15, z])
    for (let i = 0; i < 4; i++) k.at([s * 4.5, 0, -6.4 + i * 2.7], s * PI / 2, () => { k.slab(.9, 3.6, .08, '#b0705a', [0, y + 4, .02]); k.slab(.66, 3.3, .06, ['#e8a33c', '#8fc0d9', '#d9698a', '#8fc08a'][i], [0, y + 3.95, .06], undefined, 'glow') })
  }
  k.box(6.2, 9.6, .8, LIME, [0, y + 4.8, 5], undefined, .06); k.slab(2.6, 4, .1, '#b0705a', [0, y + 2, 5.42]); k.slab(2, 3.5, .08, WOOD, [0, y + 1.75, 5.48]); k.slab(.08, 3.5, .1, DARK, [0, y + 1.75, 5.52]); k.cyl(1.35, 1.35, .12, '#b0705a', [0, y + 7, 5.42], [PI / 2, 0, 0], 24); for (let i = 0; i < 8; i++) { const a = i * PI / 4; k.ball(.32, ['#e8a33c', '#8fc0d9', '#d9698a', '#8fc08a'][i % 4], [Math.cos(a) * .82, y + 7 + Math.sin(a) * .82, 5.5], [1, 1, .15], 'glow', 8) } k.ball(.42, '#ffdf9e', [0, y + 7, 5.5], [1, 1, .15], 'glow', 10)
  k.pool([0, y + 3.4, 7], 9); for (const [x, z, s] of [[-8.6, 1, .8], [8.8, -1, .85], [-8.4, -6, .9]] as const) k.at([x, y, z], 0, () => { k.cyl(.1 * s, .16 * s, 2, '#7a5c45', [0, 1, 0], undefined, 7); k.puff(1.15 * s, '#7c9a48', [0, 2.7 * s, 0]) })
}
function front(l: Layout, ox: number) {
  const k = new Parts(51, ox)
  for (const [x, w, wall, trim, roof] of [[-66.6, 11, '#8fc0b0', '#c8604a', '#a5503a'], [-53, 11.6, '#f0b98d', '#2f7f7a', '#94543f'], [-29, 12, '#d9698a', '#33506b', '#a5503a'], [-13, 12.4, '#efcf7c', '#5f7f56', '#94543f'], [51, 12.4, '#a9cdd0', '#8a4a3a', '#a5503a'], [66, 11.4, '#e8a08a', '#33506b', '#94543f']] as const) k.at([x, 0, -4.4], 0, () => bungalow(k, w, wall, trim, roof))
  k.at([31.6, 0, -4.5], 0, () => deco(k, 11, 10, { floors: 5, wall: '#f2dfc4', trim: '#7a4f94' }))
  // The Blue Kettle: a corner café with a kettle as big as a taxi on its roof.
  k.at([16, 0, -4.5], 0, () => {
    const f = 5, B = '#3f6f9a'; k.box(14, 7.2, 10, '#f3ead8', [0, 3.6, 0], undefined, .2); k.box(14.4, .4, 10.4, B, [0, 7.2, 0], undefined, .08); k.slab(13.2, 3.2, .1, B, [0, 1.75, f]); for (const x of [-4.9, -2.3, 2.3, 4.9]) { { k.slab(2.2, 2.4, .06, LIT, [x, 1.9, f + .08], undefined, 'glow'); k.aside(49 + x * 7, () => goods(k, x, 0.66, f + .13, 1.9, 2)) } for (const o of [-.55, 0, .55]) k.slab(.05, 2.4, .05, CREAM, [x + o, 1.9, f + .12]) } k.box(1.6, 2.7, .12, '#e8ae3c', [0, 1.4, f + .06], undefined, .04); k.slab(1.1, 1.7, .06, LIT, [0, 1.7, f + .15], undefined, 'glow')
    for (let i = 0; i < 26; i++) k.box(.5, .07, 1.7, i % 2 ? CREAM : B, [-6.25 + i * .5, 3.3, f + .85], [.24, 0, 0], .02); for (let i = 0; i < 5; i++) pane(k, -5 + i * 2.5, 5.4, f + .04, 1.2, 1.5); for (const s of [-1, 1]) for (const z of [-2.4, 1.4]) for (const y of [2, 5.4]) k.at([s * 7, y, z], s * PI / 2, () => pane(k, 0, 0, .04, 1.1, 1.5))
    k.at([2.6, 7.4, 1.6], .35, () => { k.ball(1.7, B, [0, 1.35, 0], [1.1, .82, 1.1], 'solid', 18); k.cyl(1.2, 1.2, .16, '#5f8fb8', [0, 2.62, 0], undefined, 18); k.ball(.24, '#e8ae3c', [0, 2.86, 0], undefined, 'solid', 8); k.add(new THREE.TorusGeometry(1.15, .12, 7, 18, PI), DARK, { p: [0, 2.2, 0], r: [0, PI / 2, 0], s: [1, 1.1, 1] }); k.cyl(.17, .34, 1.7, B, [2.1, 1.75, 0], [0, 0, -.85], 9); for (let i = 0; i < 8; i++) k.ball(.13, '#fffaf0', [Math.cos(i * .785) * 1.86, 1.3, Math.sin(i * .785) * 1.86], undefined, 'solid', 6) })
    for (const x of [-6.2, 6.2]) { k.cyl(.34, .26, .5, '#b1623f', [x, .25, f + 1.2], undefined, 10); k.puff(.46, '#6f8f4f', [x, .95, f + 1.2]) }
  })
  l.tables.filter(t => Math.abs(t[0] - ox) < 80).forEach(([x, z], i) => table(k, x - ox, z, i % 2 ? '#f0e0c2' : '#a9cbd2', i % 2 ? undefined : '#3f6f9a'))
  seaRoad(k, { free: [30], wall: [[-80, 80]], shore: 'rocks', bloom: ['#d9698a', '#c56f9a', '#f6ead2'] })
  for (const [x, c, g] of [[-7, '#2f7f7a', 'coconut'], [31, '#2f7f7a', 'coconut'], [-38, '#e0a33a', 'chai'], [56, '#c8432f', 'corn']] as const) cart(k, x, 22.6, 0, c, g)
  for (const x of [-68, -18, 40, 70]) { k.box(2.2, .1, .6, WOOD, [x, .46, 20.9], undefined, .03); for (const s of [-.8, .8]) k.slab(.1, .42, .5, DARK, [x + s, .24, 20.9]) }
  // Big rocks far out in the surf.
  for (const [x, z, s] of [[-50, 43, 2.6], [-12, 45, 3], [22, 42.6, 2.2], [47, 46, 3.2], [68, 43, 2.4], [-70, 46, 2.8]] as const) for (let i = 0; i < 6; i++) rock(k, x + k.rand(-3, 3), -1.2, z + k.rand(-2.2, 2.2), s * k.rand(.45, 1)); return k
}
function inland(l: Layout, ox: number) {
  const k = new Parts(52, ox)
  // The Painted Lane: low houses whose back walls are one long gallery.
  for (let i = 0; i < 6; i++) k.at([-34 + i * 5.6, 0, -15], PI, () => { const wall = ['#efe0c4', '#e3cfa6', '#d8bfa0', '#c9cfb0', '#e0b796', '#efd9a7'][i]; k.box(5.5, 4.6, 5.2, wall, [0, 2.3, 0], undefined, .06); k.box(5.7, .3, 5.4, CREAM, [0, 4.7, 0], undefined, .05); k.at([0, .25, 2.64], 0, () => mural(k, i, 5.2, 4)); if (i % 2) for (let j = 0; j < 4; j++) { k.cyl(.16, .12, .26, '#b1623f', [-1.8 + j * 1.2, 4.98, 2.3], undefined, 8); k.ball(.24, '#6f8f4f', [-1.8 + j * 1.2, 5.25, 2.3], undefined, 'solid', 7) } for (let j = 0; j < 3; j++) k.cyl(.1, .1, .24, ['#c8432f', '#e8ae3c', '#2f7f94'][j], [1.9 + j * .25, .12, 3.1], undefined, 8) })
  for (let i = 0; i < 6; i++) { const x = -34 + i * 5.6; wire(k, [x, 4.8, -17.6], [x + 1, 5.4, -28], .7); for (let j = 1; j < 9; j++) { const t = j / 9; k.ball(.11, ['#ffdf9e', '#ff9c6a', '#9ed8c8'][j % 3], [x + t, 4.72 + .6 * t - Math.sin(t * PI) * .7, -17.6 - 10.4 * t], undefined, 'glow', 5) } if (i % 2) k.pool([x + .5, 4, -22.6], 8) }
  for (const [x, z, w, n, c, t, turn] of [[-59, -30.8, 24, 3, '#dcb3bf', '#7a4f94', 0], [-59, -15.6, 24, 3, '#b9d3b6', '#8a4a3a', PI], [57, -30.8, 24, 3, '#efd9a7', '#2f7f7a', 0], [57, -15.6, 24, 4, '#f0b98d', '#33506b', PI]] as const) k.at([x, 0, z], turn, () => block(k, w, 6, n, c, t))
  k.at([20, 0, -38.5], PI, () => bazaar(k, 6, 'snacks'))
  const shop = (x: number, w: number, n: number, c: string, t: string) => k.at([x, 0, -38], PI, () => block(k, w, 7, n, c, t)); shop(-66, 13, 3, '#efcf7c', '#c8604a'); shop(-51, 14, 2, '#a9cdd0', '#33506b'); shop(-29, 14, 3, '#e8a08a', '#8a4a3a'); shop(-11.6, 15, 2, '#cfc7a0', '#7a4f94'); shop(50, 13, 3, '#b9d3b6', '#5f7f56'); shop(65, 14, 3, '#f2dfc4', '#c8604a')
  stationRoad(k, [-68, -48, -38, -2.6, 4, 37, 46, 58, 72], [-68, -44.6, -30, -8, 6, 36, 52, 66]); for (const x of [8, 22, 34]) lampPost(k, x, -20.2); for (const x of [-66, -52, 48, 64]) lampPost(k, x, -25.6); for (const [x, z] of [[-47, -23.4], [47.4, -23.2], [68, -23]]) tree(k, x, z, 1.15, '#7f9a4a')
  for (const [x, w, n, c, t] of [[-14, 26, 1, '#cdb48c', '#5f7f56'], [18, 24, 3, '#dcb3bf', '#8a4a3a'], [52, 26, 2, '#d8c3a0', '#33506b'], [-52, 26, 2, '#c9a990', '#c8604a']] as const) k.at([x, 0, -108], 0, () => block(k, w, 5, n, c, t, false)); k.at([66, 0, -76], 0, () => block(k, 18, 22, 4, '#efd9a7', '#2f7f7a')); return k
}
function hill(l: Layout, ox: number) {
  const k = new Parts(53, ox); railway(k, '#b8926f', '#a5805f'); stationHouse(k, '#a9cdd0', '#33506b', '#94543f'); k.at([-60, 0, -79], 0, () => k.flood(() => church(k)))
  l.benches.filter(b => Math.abs(b[0] - ox) < 80).forEach(([x, z, f]) => bench(k, x - ox, z, f, '#33506b'))
  for (const [x, z, s] of [[-17, -62.6, .95], [-41, -90, 1], [-17, -89.6, 1]]) banyan(k, x, z, s); for (const x of [-37, -29, -22]) { bed(k, x, -78.4, 1.2, [['#d9698a', '#f6ead2'], ['#e8a33c', '#d9483a'], ['#c56f9a', '#fffaf0']][Math.abs(x) % 3]) } for (const x of [-34, -25]) palm(k, x, -89, k.rand(.95, 1.15)); tree(k, -41, -72, 1, '#7f9a4a'); tree(k, -18, -74, 1, '#7f9a4a')
  for (let i = 0; i < 3; i++) garland(k, [-66 + i * 4, 3.4, -61.6], [-62 + i * 4, 3.4, -61.6], .4, ['#d9698a', '#f6ead2', '#8fc0d9'], 14, .07); for (const x of [-66, -62, -58, -54]) k.cyl(.05, .07, 3.5, WOOD, [x, 1.75, -61.6], undefined, 6); return k
}
const sign = (text: string, bg: string, ink: string, w: number, h: number, x: number, y: number, z: number, face = 0): SignAt => ({ text, bg, ink, w, h, p: [x, y, z] as V3, face })
export const view: AreaView = {
  parts: [front, inland, hill],
  ground: [...STREETS, [4, 38, -66, -57.2, .05, 'tile', 5], [-46, -13.5, -94, -60.4, .04, 'grass', 9], [-76, -46, -94, -60.4, .035, 'path', 5]],
  signs: [
    sign('The Blue Kettle', '#3f6f9a', '#fff1d2', 6, .7, 16, 4.05, 1.1), sign('The Painted Lane', '#c8432f', '#fff1d2', 3.6, .5, -5.4, 5.2, -17.8, PI), sign('Hill Road Bazaar', '#2f7f7a', '#ffe9c4', 7, .8, 20, 3.75, -43, PI),
    sign('Bandra', '#f0b93a', '#2b2f45', 4.4, .8, 21, 5.4, -69.52), sign('Bandra', '#f0b93a', '#2b2f45', 2.6, .7, 13, 4.2, -88.4), sign('Bandra', '#f0b93a', '#2b2f45', 2.2, .55, 20, 2.9, -98.2)],
  boxes: [[-60, -4.4, 13, 4.6, 9], [-21, -4.4, 14.6, 4.6, 9], [22, -4.5, 15.4, 5, 10], [58, -4.4, 14, 4.6, 9], [21, -75, 17.5, 6.6, 8], [-20, -15, 17, 2.8, 5], [-59, -30.8, 12, 3, 11], [-59, -15.6, 12, 3, 11], [57, -30.8, 12, 3, 11], [57, -15.6, 12, 3, 13], [-59, -38, 15, 3.6, 10], [-20, -38, 16.5, 3.6, 10], [57, -38, 15, 3.6, 10], [20, -38.5, 14, 2.4, 3.2], [-60, -80, 6.5, 8, 18], [66, -76, 9, 11, 14]],
}
