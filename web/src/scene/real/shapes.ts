import * as THREE from 'three'
import { DARK, WOOD } from '../buildings'
import { pane } from '../city'
import type { Parts, V3 } from '../geo'

// Shapes of famous buildings, made by hand. marks.ts puts them at their true places and gives them their true size.
/** One painted sign: x, y, z, facing, size. */
export type SignAt = { text: string; bg: string; ink: string; w: number; h: number; p: V3; face: number }
const PI = Math.PI, CREAM = '#f3e2be', LIT = '#ffcf87', STONE = '#b3a48e', LIME = '#efe6d6', GOLD = '#e3aa34', HONEY = '#d8ae74', PALE = '#ecd2a0', BUFF = '#dcb47e', RED = '#a85a42'

/** The outline of a pointed arch, for holes and for frames. */
function curve(w: number, h: number, x = 0, y = 0, s: THREE.Path = new THREE.Path()) { s.moveTo(x - w / 2, y); s.lineTo(x - w / 2, y + h * .62); s.quadraticCurveTo(x - w / 2, y + h * .86, x, y + h); s.quadraticCurveTo(x + w / 2, y + h * .86, x + w / 2, y + h * .62); s.lineTo(x + w / 2, y); s.closePath(); return s }
/** The Gateway: a wall of honey stone with three pointed arches and four towers, open to the sea on both sides. */
export function gateway(k: Parts) {
  const W = 15.4, D = 7, H = 12.6, wall = new THREE.Shape([[-W / 2, 0], [W / 2, 0], [W / 2, H], [-W / 2, H]].map(p => new THREE.Vector2(p[0], p[1])))
  for (const [x, w, h] of [[0, 4.8, 9.6], [-5.2, 2.5, 6], [5.2, 2.5, 6]]) wall.holes.push(curve(w, h, x) as THREE.Path)
  k.add(new THREE.ExtrudeGeometry(wall, { depth: D, bevelEnabled: false, curveSegments: 7 }), HONEY, { p: [0, 0, -D / 2] }, 'solid', .12)
  for (const f of [0, 1]) k.at([0, 0, 0], f * PI, () => {
    const z = D / 2
    // Raised frames around the arches, bands of carved stone, and screens of small windows.
    for (const [x, w, h, t] of [[0, 4.8, 9.6, .34], [-5.2, 2.5, 6, .24], [5.2, 2.5, 6, .24]]) for (let i = 0; i < 2; i++) { const s = new THREE.Shape(); curve(w + t * 2 * (i + 1), h + t * (i + 1), x, 0, s); s.holes.push(curve(w + t * 2 * i + .02, h + t * i, x) as THREE.Path); k.add(new THREE.ExtrudeGeometry(s, { depth: .3 - i * .14, bevelEnabled: false, curveSegments: 7 }), i ? PALE : '#c79a62', { p: [0, 0, z] }, 'solid', .08) }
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
export function samrat(k: Parts) {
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
  for (let j = 0; j < 9; j++) { const x = -13 + j * 3.25, w = j === 4 ? 3 : 2.2, s = new THREE.Shape(); curve(w, j === 4 ? 3.6 : 3.1, 0, 0, s); k.add(new THREE.ShapeGeometry(s, 5), j === 4 ? '#ffe0ac' : LIT, { p: [x, .5, f + .08] }, 'glow'); const o = new THREE.Shape(); curve(w + .4, j === 4 ? 3.85 : 3.35, 0, 0, o); o.holes.push(curve(w, j === 4 ? 3.6 : 3.1) as THREE.Path); k.add(new THREE.ExtrudeGeometry(o, { depth: .22, bevelEnabled: false, curveSegments: 5 }), CREAM, { p: [x, .5, f + .02] }); k.slab(.06, 2.8, .06, CREAM, [x, 1.9, f + .14]); if (j % 2) { k.cyl(.34, .26, .5, '#b1623f', [x - 1.6, .7, f + .7], undefined, 9); k.puff(.42, '#6f8f4f', [x - 1.6, 1.3, f + .7]) } }
  k.box(6.4, .24, 3.2, R, [0, 4.3, f + 1.6], undefined, .08); for (const s of [-1, 1]) k.cyl(.12, .15, 4.1, CREAM, [s * 2.8, 2.1, f + 2.9], undefined, 9); for (let i = 0; i < 4; i++) k.slab(5.4 - i * .5, .13, 2 - i * .4, STONE, [0, .06 + i * .13, f + 1.4 - i * .2]); for (let i = 0; i < 9; i++) k.ball(.08, '#ffe2ae', [-2.8 + i * .7, 4.12, f + 3.05], undefined, 'glow', 5)
  const dome = (x: number, z: number, r: number, y: number, drum: number) => { k.cyl(r * .98, r * 1.04, drum, G, [x, y + drum / 2, z], undefined, 12); for (let i = 0; i < 8; i++) k.at([x, y + drum * .55, z], i * PI / 4, () => { k.slab(r * .42, drum * .62, .08, CREAM, [0, 0, r * .98]); k.slab(r * .28, drum * .5, .06, LIT, [0, 0, r * 1.02], undefined, 'glow') }); k.cyl(r * 1.16, r * 1.16, .24, CREAM, [x, y + drum, z], undefined, 14)
    const p: [number, number][] = [[1.08, 0], [1.12, .25], [1.02, .62], [.78, 1.02], [.42, 1.36], [.14, 1.54], [0, 1.6]]; k.add(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0] * r, q[1] * r)), 18), R, { p: [x, y + drum + .1, z] }, 'solid', .3); for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) { const [r0, y0] = p[j], [r1, y1] = p[j + 1], l = Math.hypot(r1 - r0, y1 - y0) * r; k.at([x, y + drum + .1, z], i * PI / 5, () => k.slab(.1, l + .05, .1, '#d98b6a', [0, (y0 + y1) / 2 * r, (r0 + r1) / 2 * r + .02], [Math.atan2(r1 - r0, y1 - y0), 0, 0])) }
    k.cyl(r * .13, r * .17, r * .5, CREAM, [x, y + drum + r * 1.75, z], undefined, 8); k.ball(r * .16, '#e0b050', [x, y + drum + r * 2.08, z], undefined, 'solid', 8); k.cyl(.02, .05, r * .5, '#e0b050', [x, y + drum + r * 2.35, z], undefined, 5) }
  k.box(9, 3, 8, G, [0, H + 1.5, -.4], undefined, .12); k.box(9.5, .3, 8.4, CREAM, [0, H + 3, -.4], undefined, .06); dome(0, -.4, 3.7, H + 3, 3.4); for (const s of [-1, 1]) for (const z of [3.6, -3.6]) dome(s * (W / 2 - 1.4), z, 1.45, H, 2.6)
  for (const s of [-1, 1]) for (let q = 0; q < 4; q++) { k.box(6.4 - q * .1, 1.1, .3, R, [s * 9, H + .4 + q * .75, f - .3 - q * .75], [-.75, 0, 0], .04); k.box(6.4, 1.1, .3, R, [s * 9, H + .4 + q * .75, -f + .3 + q * .75], [.75, 0, 0], .04) } for (const s of [-1, 1]) k.box(6.4, 2.6, 4.6, G, [s * 9, H + 1.3, 0], undefined, .1)
}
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
export function station(k: Parts, w: number, d: number) {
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
/** The church on its hill: two pointed towers, a round window, and steps up to the door. */
export function church(k: Parts) {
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
/** The Gandhi memorial on Gandhi Tekdi, the small hill in the National Park: a round open hall with a dome and a ring wall to sit on. */
export const smarak = (k: Parts) => k.flood(() => { for (let i = 0; i < 3; i++) k.cyl(9.4 - i * .7, 9.5 - i * .7, .34, i % 2 ? '#d9cbb0' : CREAM, [0, .17 + i * .34, 0], undefined, 32); for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; k.cyl(.28, .34, 4, '#f1ece0', [Math.cos(a) * 6.8, 3, Math.sin(a) * 6.8], undefined, 9); k.slab(1, .3, 1, CREAM, [Math.cos(a) * 6.8, 5, Math.sin(a) * 6.8], [0, -a, 0]); if (i % 3) k.slab(2.8, .5, .6, '#d9cbb0', [Math.cos(a + .26) * 6.7, 1.3, Math.sin(a + .26) * 6.7], [0, -a - .26 + PI / 2, 0]) } k.cyl(7.9, 7.6, .55, CREAM, [0, 5.4, 0], undefined, 32); k.cyl(8.5, 8.5, .18, '#c9a36c', [0, 5.74, 0], undefined, 32); k.add(new THREE.LatheGeometry([[7.2, 0], [7, 1], [6.3, 2.5], [5, 3.9], [3.2, 4.9], [1.4, 5.4], [0, 5.5]].map(q => new THREE.Vector2(q[0], q[1])), 32), '#f1ece0', { p: [0, 5.8, 0] }); k.cyl(.1, .5, 1.5, GOLD, [0, 11.9, 0], undefined, 9); k.cyl(1.3, 1.5, 1, '#6f675d', [0, 1.5, 0], undefined, 14); k.slab(1, 2, .7, '#8f8a80', [0, 3, 0]); k.ball(.32, '#ffdf9e', [0, 4.9, 0], undefined, 'glow', 9); for (let i = 0; i < 6; i++) k.ball(.13, '#ffdf9e', [Math.cos(i * 1.047 + .26) * 6.2, 4.9, Math.sin(i * 1.047 + .26) * 6.2], undefined, 'glow', 6) })
