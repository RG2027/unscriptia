import * as THREE from 'three'
import { BLOOM, crate, DARK, lampPost, WOOD } from './buildings'
import { cart, garland, palm, seaLamp, tetrapod } from './city'
import type { Strip } from './areas/types'
import type { Parts } from './geo'
import { DECK } from './rails'

// What every area shares: the sea road, Station Road and the railway. The areas put their own houses between them.
const CREAM = '#f3e2be', STONE = '#b3a48e', PI = Math.PI, CROSS = [-76, -40, 0, 40, 76]

/** Kerbs, the green median, crossings, lamps, and the edge of the sea. `free` are the places of the skywalks. */
export function seaRoad(k: Parts, o: { free: number[]; wall: [number, number][]; shore: 'blocks' | 'rocks' | 'none'; bloom?: string[] }) {
  const bloom = o.bloom ?? ['#d9698a', '#c8432f', '#e8a33c', '#6f8f4f']
  for (let x = -79; x < 80; x += 2) { for (const z of [6.3, 19.7]) k.slab(1.96, .16, .3, (x + 79) / 2 % 2 ? '#e9dcc0' : '#54504e', [x, .1, z]); if (!CROSS.some(c => Math.abs(x - c) < 2.6)) for (const z of [12.2, 13.8]) k.slab(1.96, .3, .22, '#c4b59b', [x, .13, z]) }
  for (const [a, b] of [[-73, -43], [-37, -3], [3, 37], [43, 73]]) {
    k.paint(a, b, 12.3, 13.7, '#7d8f4e', .2)
    for (let x = a + 3; x < b; x += 6.2) {
      if (o.free.every(q => Math.abs(x - q) > 2.4)) palm(k, x, 13, k.rand(.85, 1.05))
      // A low bush with real blossoms on it.
      if (o.free.every(q => Math.abs(x + 2.6 - q) > 2.4)) { k.ball(.42, '#6d8646', [x + 2.6, .4, 13], [1.6, .75, .95], 'solid', 7); const c = k.pick(bloom); for (let i = 0; i < 9; i++) { const q = i * 2.4; k.ball(.11, c, [x + 2.6 + Math.cos(q) * .16 * Math.sqrt(i) * 1.5, .7 - i * .018, 13 + Math.sin(q) * .13 * Math.sqrt(i)], [1, .7, 1], 'solid', 5) } }
    }
  }
  for (const c of CROSS) for (let i = 0; i < 9; i++) k.paint(c - 1.7, c + 1.7, 6.9 + i * 1.45, 7.6 + i * 1.45, '#efe6d2', .065)
  for (let x = -78; x < 80; x += 5) for (const z of [9.3, 16.7]) k.paint(x, x + 2.2, z - .07, z + .07, '#efe6d2', .06)
  for (const [a, b] of o.wall) {
    for (let x = a + 1; x < b; x += 2) { k.box(1.98, .5, 1.05, '#cbbfa8', [x, .25, 29.6], undefined, .09); k.slab(1.98, 1.6, .5, '#a89a84', [x, -.6, 30.1]) }
    if (o.shore === 'blocks') for (let x = a + 2; x < b; x += 1.55) for (let r = 0; r < 3; r++) tetrapod(k, x + k.rand(-.4, .4) + r * .5, -.35 - r * .38, 31.4 + r * 1.35 + k.rand(-.3, .3), k.rand(.95, 1.35))
    if (o.shore === 'rocks') for (let x = a + 1; x < b; x += 1.5) for (let r = 0; r < 4; r++) rock(k, x + k.rand(-.7, .7), -.75 - r * .1, 31.4 + r * 2.1 + k.rand(-.7, .7), k.rand(.6, 1.7) * (r === 3 ? .8 : 1))
  }
  for (let x = -76; x <= 78; x += 7.7) seaLamp(k, x, 20.8, 0)
  for (let x = -72; x < 78; x += 15.4) seaLamp(k, x, 5.6, PI)
}
/** A dark, flat-topped basalt rock with a wet foot. */
export function rock(k: Parts, x: number, y: number, z: number, s: number) {
  const g = new THREE.DodecahedronGeometry(s, 0); g.rotateY(k.rand(0, 6)); k.add(g, k.pick(['#5d5650', '#6a625a', '#4f4a47', '#746a5e']), { p: [x, y, z], s: [1.25, k.rand(.5, .75), 1] }, 'solid', .45)
}
/** Station Road: kerbs, crossings, the dashed middle line and its lamps. */
export function stationRoad(k: Parts, near: number[], far: number[]) {
  for (let x = -79; x < 80; x += 2) for (const z of [-46.3, -57.1]) k.slab(1.96, .16, .3, (x + 79) / 2 % 2 ? '#e9dcc0' : '#54504e', [x, .1, z])
  for (const c of CROSS) for (let i = 0; i < 7; i++) k.paint(c - 1.7, c + 1.7, -56.4 + i * 1.45, -55.7 + i * 1.45, '#efe6d2', .065)
  for (let x = -78; x < 80; x += 5) k.paint(x, x + 2.2, -51.8, -51.6, '#efe6d2', .06)
  for (const x of near) lampPost(k, x, -45.7); for (const x of far) lampPost(k, x, -58.2)
}
/** Tracks, masts, the shed roof, the island platform and the footbridge that leads to it. */
export function railway(k: Parts, tone = '#c79a78', tone2 = '#b98a6a') {
  for (const z of [-95.6, -102]) { for (const o of [-.62, .62]) k.slab(160, .14, .09, '#77706c', [0, .16, z + o]); for (let x = -79.5; x < 80; x += 1.1) k.slab(.3, .1, 1.9, '#8a7c6c', [x, .07, z]); k.slab(160, .03, .03, '#4a4648', [0, 5.6, z]) }
  for (let x = -72; x < 80; x += 18) { k.slab(.18, 6.2, .18, '#6f7a78', [x, 3.1, -104]); k.slab(.1, .1, 9, '#6f7a78', [x, 5.9, -99.6]) }
  // The shed over platform one: thin ribs and a curved roof with a strip of glass.
  for (let x = 1; x <= 52; x += 6.3) { k.cyl(.12, .16, 5.2, '#5f6f62', [x, 2.6, -92.8], undefined, 8); k.at([x, 5.2, -88.4], 0, () => { for (let i = 0; i < 7; i++) { const a = PI * (i + .5) / 7; k.slab(.16, .2, 2.16, '#5f6f62', [0, Math.sin(a) * 2.4, Math.cos(a) * 4.5], [Math.atan2(Math.cos(a) * 2.4, Math.sin(a) * 4.5), 0, 0]) } }) }
  k.at([26.2, 5.3, -88.4], 0, () => { for (let i = 0; i < 7; i++) { const a = PI * (i + .5) / 7; k.slab(52.6, .08, 2.12, i === 3 ? '#a9c4c2' : i % 2 ? tone2 : tone, [0, Math.sin(a) * 2.45, Math.cos(a) * 4.6], [Math.atan2(Math.cos(a) * 2.4, Math.sin(a) * 4.5), 0, 0]) } for (let i = 0; i < 8; i++) k.box(1.6, .12, .3, '#ffe2ae', [-24 + i * 7, .1, 0], undefined, .03, 'glow') })
  for (let i = 0; i < 5; i++) k.pool([5 + i * 10.4, 4.6, -89.5], 11)
  // The island: yellow edges, benches back to back, and a butterfly roof.
  for (const z of [-93.7, -97.3, -100.3]) k.slab(z > -95 ? 66 : 64, .05, .3, '#e8b93c', [z > -95 ? 21 : 20, .1, z]); k.slab(64, .3, 3.2, '#a89a84', [20, -.06, -98.8])
  for (let x = 8; x <= 48; x += 8) { k.cyl(.1, .13, 3.4, '#5f6f62', [x, 1.7, -98.8], undefined, 7); for (const s of [-1, 1]) k.slab(8.1, .08, 1.75, s > 0 ? tone : tone2, [x, 3.62, -98.8 + s * .82], [-s * .16, 0, 0]); k.box(.9, .1, .26, '#ffe2ae', [x + 4, 3.3, -98.8], undefined, .03, 'glow'); k.lamp([x + 4, 3.2, -98.8], 6); k.slab(1.8, .08, .9, WOOD, [x + 3.2, .46, -98.8]); for (const q of [-.7, .7]) k.slab(.08, .4, .8, DARK, [x + 3.2 + q, .24, -98.8]) }
  // The footbridge.
  const G = '#5f7f8a', run = 7.9, len = Math.hypot(run, DECK), tilt = -Math.atan2(DECK, run)
  k.box(2.4, .22, 8.8, '#c9bda6', [-10.6, DECK - .12, -95.4], undefined, .04); for (const s of [-1, 1]) { for (const y of [.55, 1.05]) k.slab(.06, .06, y > 1 ? 8.8 : 8.8, G, [-10.6 + s * 1.15, DECK + y, s > 0 ? -95.4 : -95.4]); }
  for (let i = 0; i < 9; i++) k.slab(.05, 1.05, .05, '#e8dcc6', [-11.75, DECK + .52, -91.3 - i * 1.03]); for (let i = 0; i < 5; i++) k.slab(.05, 1.05, .05, '#e8dcc6', [-9.45, DECK + .52, -93.4 - i * 1])
  for (const z of [-91.3, -99.5]) for (const x of [-11.6, -9.7]) { k.cyl(.11, .14, DECK + 2.5, G, [x, (DECK + 2.5) / 2, z], undefined, 7) } k.box(3, .12, 9.6, tone, [-10.6, DECK + 2.6, -95.4], undefined, .04); k.box(.3, .08, 6, '#ffe2ae', [-10.6, DECK + 2.48, -95.4], undefined, .02, 'glow')
  for (const z of [-92, -98.8]) { for (let i = 0; i < 20; i++) k.slab(.44, .14, 1.9, '#c9bda6', [-1.5 - (i + .5) * run / 20, DECK * (i + .6) / 20, z]); for (const s of [-1, 1]) { k.slab(len, .3, .1, G, [-1.5 - run / 2, DECK / 2 - .05, z + s], [0, 0, tilt]); k.slab(len, .07, .07, G, [-1.5 - run / 2, DECK / 2 + 1, z + s], [0, 0, tilt]); for (let i = 1; i < 7; i++) k.slab(.05, 1, .05, '#e8dcc6', [-1.5 - run * i / 7, DECK * i / 7 + .5, z + s]) } }
}
/** A small station house of the suburbs, 34 by 13, that looks to the road. */
export function stationHouse(k: Parts, wall: string, trim: string, roof: string) {
  k.at([21, 0, -75], 0, () => {
    k.box(34.6, .5, 13.4, STONE, [0, .25, 0], undefined, .08); k.box(33, 5.2, 11, wall, [0, 2.8, -.6], undefined, .1); for (const x of [-16.2, 16.2]) k.box(1, 6.2, 11.8, trim, [x, 3.1, -.6], undefined, .1)
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.slab(34.6, .12, 1.9, i % 2 ? roof : '#a05c45', [0, 7.9 - i * .72, -.6 + s * (.85 + i * 1.72)], [s * .4, 0, 0]); k.slab(34.6, .24, .4, CREAM, [0, 8.25, -.6])
    // The porch: posts, arches of lamplight and the ticket windows.
    for (let i = 0; i < 9; i++) { const x = -15 + i * 3.75; k.cyl(.13, .17, 3.4, CREAM, [x, 1.9, 6.1], undefined, 8); if (i < 8 && i !== 3 && i !== 4) { k.slab(2.3, 2, .08, trim, [x + 1.9, 2.4, 4.94]); k.slab(2, 1.7, .06, '#ffd9a0', [x + 1.9, 2.4, 5], undefined, 'glow'); for (const o of [-.5, 0, .5]) k.slab(.05, 1.7, .05, CREAM, [x + 1.9 + o, 2.4, 5.04]) } }
    k.box(33.4, .16, 2.6, roof, [0, 3.85, 5.7], [.12, 0, 0], .04); k.slab(5.6, 3, .08, '#4a3a36', [1.9, 2, 4.94]); k.slab(5, 2.6, .05, '#ffdf9e', [1.9, 1.9, 4.99], undefined, 'glow')
    // The middle gable with a clock.
    k.box(8, 9.2, 1.2, wall, [0, 4.7, 4.8], undefined, .1); k.slab(5.6, 3, .08, '#4a3a36', [0, 2, 5.42]); k.slab(5, 2.6, .05, '#ffdf9e', [0, 1.9, 5.47], undefined, 'glow'); for (const o of [-.85, .85]) k.slab(.1, 2.6, .06, CREAM, [o, 1.9, 5.5]); for (const s of [-1, 1]) k.box(5, .34, 1.7, trim, [s * 2.1, 10, 4.8], [0, 0, -s * .42], .06)
    k.add(new THREE.CylinderGeometry(4.05, 4.05, 1.1, 3), wall, { p: [0, 9.6, 4.8], r: [PI / 2, 0, 0], s: [1.12, 1, .5] }); k.cyl(1.05, 1.05, .16, trim, [0, 7.4, 5.42], [PI / 2, 0, 0], 22); k.dial(.9, '#ffe9bd', [0, 7.4, 5.52]); for (let i = 0; i < 12; i++) k.slab(.06, .16, .03, DARK, [Math.sin(i * PI / 6) * .74, 7.4 + Math.cos(i * PI / 6) * .74, 5.54], [0, 0, -i * PI / 6])
    for (const x of [-10, 10]) k.pool([x, 3.4, 6], 10); k.pool([0, 3.4, 6.6], 12)
    k.at([0, 0, -6.12], PI, () => { for (let i = 0; i < 8; i++) { const x = -13 + i * 3.75; k.slab(1.6, 2.2, .08, i % 3 ? '#ffd9a0' : '#4f5a60', [x, 2.2, .02], undefined, i % 3 ? 'glow' : 'solid') } })
  })
}
/** Two rows of stalls under one patchwork roof. The middle of it stands at 0, 0 and it looks to +z. */
export function bazaar(k: Parts, n: number, goods: 'flowers' | 'mixed' | 'bangles' | 'snacks') {
  const C = ['#c8432f', '#e0a33a', '#2f7f7a', '#7a4f94', '#d9698a', '#5f8f56'], w = 4.6
  for (const z of [2.6, -1.4]) for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w - .1, c = C[(i + (z > 0 ? 0 : 2)) % 6]; k.box(3.7, .85, 1.2, '#a8744a', [x, .43, z - .9]); for (const a of [-1.9, 1.9]) k.slab(.09, 2.9, .09, WOOD, [x + a, 1.45, z - .1]); for (let j = 0; j < 8; j++) k.box(.54, .06, 2.9, j % 2 ? CREAM : c, [x - 1.9 + j * .543, 2.95 + (z < 0 ? .25 : 0), z - .8], [.13, 0, 0], .02)
    if (goods === 'mixed' && i % 2) for (let j = 0; j < 4; j++) crate(k, x - 1.35 + j * .9, z - .85, ['#e8a32a', '#c8432f', '#8fa83f', '#e39a2e'][j], .85)
    else if (goods === 'bangles') {
      if (i % 2) { for (let j = 0; j < 7; j++) k.cyl(.13, .13, .75, k.pick(BLOOM.concat(C)), [x - 1.5 + j * .5, 1.12, z - .9], [0, 0, PI / 2], 10); for (let j = 0; j < 6; j++) k.slab(.42, 1, .05, k.pick(C), [x - 1.5 + j * .6, 2.15, z + .2], [0, 0, k.rand(-.06, .06)]) }
      else { for (let j = 0; j < 12; j++) k.box(.36, .12, .26, k.pick(C.concat(['#8a5f3c', '#d9b86a'])), [x - 1.5 + (j % 6) * .6, .94, z - 1.2 + Math.floor(j / 6) * .5], [0, k.rand(-.3, .3), 0], .04); for (let j = 0; j < 5; j++) { k.slab(.5, .42, .2, k.pick(['#8a5f3c', '#4a3a36', '#c98945', '#a33a4e']), [x - 1.4 + j * .7, 2, z + .2]); k.add(new THREE.TorusGeometry(.16, .02, 4, 10, PI), DARK, { p: [x - 1.4 + j * .7, 2.2, z + .2] }) } }
    } else if (goods === 'snacks') {
      k.cyl(.45, .34, .22, '#4a4648', [x - .9, 1, z - .8], undefined, 14); for (let j = 0; j < 12; j++) k.add(new THREE.ConeGeometry(.13, .18, 4), '#c98945', { p: [x + .1 + (j % 6) * .27, .95, z - 1.1 + Math.floor(j / 6) * .3] }); for (let j = 0; j < 3; j++) k.cyl(.1, .1, .3, C[j], [x + .3 + j * .3, 1, z - .45], undefined, 8)
      if (i % 2) for (let j = 0; j < 4; j++) k.slab(.55, .75, .04, k.pick(C), [x - 1.3 + j * .85, 2.2, z + .2])
    } else { for (let j = 0; j < 30; j++) k.ball(.13, k.pick(['#f0a02a', '#f5bd3a', '#d9483a', '#f6ead2', '#d9698a']), [x - 1.6 + (j % 10) * .355, .95 + k.rand(0, .1), z - 1.2 + Math.floor(j / 10) * .32], undefined, 'solid', 5); for (let j = 0; j < 5; j++) garland(k, [x - 1.5 + j * .75, 2.7, z + .2], [x - 1.5 + j * .75, 1.6, z + .22], 0, j % 2 ? ['#f0a02a', '#f5bd3a'] : ['#f6ead2', '#d9483a'], 8, .065) }
    k.ball(.09, '#ffdf9e', [x, 2.6, z], undefined, 'glow', 6)
  }
  for (let i = 0; i < Math.ceil(n / 2); i++) k.pool([(i - (Math.ceil(n / 2) - 1) / 2) * w * 2, 2.8, 2.4], 9)
}
/** The ground that every area has. Its own lawns, sand and quays come on top. */
export const STREETS: Strip[] = [
  [-80, 80, -112, 29.8, 0, 'path', 5], [-80, 80, 6.4, 19.6, .03, 'road', 9], [-80, 80, 19.8, 29.4, .05, 'tile', 5], [-80, 80, .4, 6.2, .045, 'path', 4], [-80, 80, -27, -19, .03, 'cobble', 5], ...CROSS.map(x => [x - 2, x + 2, -46.4, 1, .04, 'cobble', 5] as Strip),
  [-80, 80, -57, -46.4, .03, 'road', 9], [-12, 54.5, -93.8, -83, .06, 'tile', 5], [-80, 80, -104, -94, .02, 'gravel', 4], [-12, 52, -100.4, -97.2, .11, 'tile', 5]]
export { cart }
/** A round stone bed full of flowers. */
export function bed(k: Parts, x: number, z: number, r: number, colors: string[], h = .4) {
  k.cyl(r, r * .92, h, STONE, [x, h / 2, z], undefined, 14); k.cyl(r * .88, r * .88, .06, '#6a5540', [x, h, z], undefined, 14); const n = Math.round(r * r * 26)
  for (let i = 0; i < n; i++) { const a = i * 2.39996, q = r * .84 * Math.sqrt((i + .5) / n), y = h + .1 + (1 - q / r) * .22; k.ball(.1, '#6d8a4a', [x + Math.cos(a) * q, y - .03, z + Math.sin(a) * q], undefined, 'solid', 4); k.ball(.085, colors[i % colors.length], [x + Math.cos(a) * q, y + .08, z + Math.sin(a) * q], [1, .75, 1], 'solid', 5) }
}
/** A striped cloth roof in the shape of a cone. */
export function tent(k: Parts, y: number, r: number, h: number, a: string, b = CREAM, n = 16) {
  for (let i = 0; i < n; i++) k.add(new THREE.ConeGeometry(r, h, 1, 1, false, i / n * PI * 2, PI * 2 / n), i % 2 ? a : b, { p: [0, y + h / 2, 0] }, 'solid', .12)
  for (let i = 0; i < n; i++) { const q = (i + .5) / n * PI * 2; k.at([0, y, 0], q, () => k.ball(r * PI / n * .97, i % 2 ? a : b, [0, 0, r * .97], [1, Math.min(.8, .16 / (r * PI / n) + .2), .12], 'solid', 7)) }
}
/** Three stumps, a pitch and a rope of flags: where the whole neighbourhood plays cricket. */
export function pitch(k: Parts, x: number, z: number, rx: number, rz: number) {
  k.at([x, 0, z], 0, () => { for (const s of [-1, 1]) { for (const o of [-.14, 0, .14]) k.cyl(.022, .022, .72, '#e8d2a0', [s * 5, .36, o], undefined, 5); k.slab(.04, .03, .36, '#e8d2a0', [s * 5, .73, 0]) } }); k.paint(x - 6.4, x + 6.4, z - 1.3, z + 1.3, '#cfae7a', .075); for (const o of [-5, 5]) k.paint(x + o - .04, x + o + .04, z - 1.2, z + 1.2, '#fff3dc', .085)
  // The boundary: a white rope with a small flag here and there.
  const at = (a: number) => [x + Math.cos(a) * rx, z + Math.sin(a) * rz], N = 64
  for (let i = 0; i < N; i++) { const [ax, az] = at(i / N * PI * 2), [bx, bz] = at((i + 1) / N * PI * 2); k.slab(Math.hypot(bx - ax, bz - az) + .05, .08, .09, '#f6ead2', [(ax + bx) / 2, .08, (az + bz) / 2], [0, -Math.atan2(bz - az, bx - ax), 0]); if (i % 8 === 0) { k.slab(.04, .7, .04, WOOD, [ax, .35, az]); k.slab(.32, .2, .03, i % 16 ? '#c8432f' : '#e0a33a', [ax + .17, .6, az]) } }
}
/** A low fence with a gate of two lit posts. */
export function fence(k: Parts, x0: number, x1: number, z: number, gate: number, color = '#5f6f62') {
  for (let x = x0; x < x1; x += 1.5) if (Math.abs(x + .75 - gate) > 2.9) { k.slab(.07, .9, .07, color, [x, .45, z]); k.slab(1.5, .05, .05, color, [x + .75, .82, z]); k.slab(1.5, .05, .05, color, [x + .75, .45, z]) }
  for (const s of [-1, 1]) { k.box(.7, 2.4, .7, CREAM, [gate + s * 2.8, 1.2, z], undefined, .06); k.box(.84, .16, .84, STONE, [gate + s * 2.8, 2.44, z], undefined, .04); k.ball(.3, '#ffdf9e', [gate + s * 2.8, 2.78, z], undefined, 'glow', 8); k.lamp([gate + s * 2.8, 2.7, z], 6) }
}
