import * as THREE from 'three'
import { Parts, type V3 } from './geo'
import { DARK, WOOD } from './buildings'

// The Mumbai kit: every piece is an original, made from simple painted parts.
const CREAM = '#f6ead2', DIM = '#5f7682', LIT = '#ffcf87'

/** A cheap window: frame, sill and a pane that is lit at night, or dark when nobody is home. */
export function pane(k: Parts, x: number, y: number, z: number, w = 1, h = 1.2, frame = CREAM, lit = k.rand() < .62) {
  k.slab(w + .18, h + .18, .08, frame, [x, y, z]); if (lit) k.slab(w, h, .06, k.pick([LIT, '#ffd9a0', '#ffc070']), [x, y, z + .03], undefined, 'glow'); else k.slab(w, h, .06, DIM, [x, y, z + .03])
  k.slab(.05, h, .05, frame, [x, y, z + .06]); if (h > 1) k.slab(w, .05, .05, frame, [x, y + h * .18, z + .06])
}
export function palm(k: Parts, x: number, z: number, s = 1) {
  k.at([x, 0, z], k.rand(0, 6), () => {
    const bend = k.rand(.3, .9) * s, h = k.rand(5.4, 7) * s, n = 6; let px = 0, py = 0
    for (let i = 0; i < n; i++) { const t = (i + 1) / n, nx = bend * t * t, ny = h * t; k.cyl(.13 * s * (1 - t * .35), .15 * s * (1 - t * .3) + (i ? 0 : .09), Math.hypot(nx - px, ny - py) + .06, i % 2 ? '#8f7355' : '#99805f', [(px + nx) / 2, (py + ny) / 2, 0], [0, 0, -Math.atan2(nx - px, ny - py)], 7); px = nx; py = ny }
    for (let i = 0; i < 3; i++) k.ball(.16 * s, '#8f7a3c', [px + Math.cos(i * 2.1) * .2, py - .12, Math.sin(i * 2.1) * .2], undefined, 'solid', 6)
    const green = k.pick(['#7c9a48', '#6f9146', '#8aa24e'])
    for (let i = 0; i < 11; i++) frond(k, [px, py, 0], i * .571 + k.rand(-.12, .12), k.rand(2.1, 2.7) * s, .55 - (i % 3) * .42, green)
  })
}
/** One palm leaf: a folded, drooping blade with a notched edge. */
function frond(k: Parts, at: V3, turn: number, len: number, lift: number, color: string) {
  const pos: number[] = [], nor: number[] = [], n = 9, P = (t: number): V3 => [len * t * (1 - .12 * t), lift * len * .55 * t - len * .62 * t * t, 0]
  for (let i = 0; i < n; i++) {
    const a = P(i / n), b = P((i + 1) / n), w = Math.sin(Math.min(1, (i + .6) / n) * Math.PI * .92) * .4 * len / 2.4 + .03
    for (const s of [-1, 1]) { const e: V3 = [b[0] + .2, (a[1] + b[1]) / 2 - w * .5, s * w]; const tri = s > 0 ? [a, e, b] : [a, b, e]; tri.forEach(q => { pos.push(...q); nor.push(-.25, .9, s * .4) }) }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); k.add(g, color, { p: at, r: [0, turn, 0] }, 'leaf', .3)
}
/** A wide rain tree or banyan with hanging roots. */
export function banyan(k: Parts, x: number, z: number, s = 1) {
  k.at([x, 0, z], 0, () => {
    k.cyl(.5 * s, .95 * s, 2.9 * s, '#7a5c45', [0, 1.45 * s, 0], undefined, 9); for (let i = 0; i < 6; i++) { const a = i * 1.05, r = 1.5 * s; k.cyl(.12 * s, .24 * s, 2.6 * s, '#7a5c45', [Math.cos(a) * r * .55, 3.2 * s, Math.sin(a) * r * .55], [Math.sin(a) * .75, 0, -Math.cos(a) * .75], 6); k.cyl(.03, .05, 2.7 * s, '#8a6c52', [Math.cos(a + .4) * r * 1.2, 1.9 * s, Math.sin(a + .4) * r * 1.2], undefined, 5) }
    const c = k.pick(['#7c9450', '#6f8b49']); k.puff(1.7 * s, c, [0, 5.3 * s, 0], [1.2, .75, 1.2]); for (let i = 0; i < 7; i++) { const a = i * .9; k.puff(k.rand(1.05, 1.35) * s, c, [Math.cos(a) * 2.3 * s, (4.4 + k.rand(0, .7)) * s, Math.sin(a) * 2.3 * s], [1.2, .72, 1.2]) }
  })
}
/** A hand cart with a striped shade: chai, bhel, fruit or flowers. */
export function cart(k: Parts, x: number, z: number, face: number, cloth: string, goods: 'chai' | 'bhel' | 'fruit' | 'flowers' | 'coconut' | 'corn' | 'ice') {
  k.at([x, 0, z], face, () => {
    k.box(2.1, .14, 1.05, '#a8744a', [0, .92, 0], undefined, .03); k.box(2, .5, .95, cloth, [0, .62, 0], undefined, .03); k.slab(2.02, .1, .97, CREAM, [0, .62, 0])
    for (const s of [-.75, .75]) { k.add(new THREE.TorusGeometry(.33, .045, 6, 16), DARK, { p: [s, .36, .55] }); for (let i = 0; i < 4; i++) k.slab(.62, .03, .03, DARK, [s, .36, .55], [0, 0, i * .785]) }
    for (const a of [-1, 1]) for (const b of [-.45, .45]) k.slab(.05, 1.55, .05, WOOD, [a, 1.7, b])
    for (let i = 0; i < 6; i++) k.box(.41, .06, 1.7, i % 2 ? CREAM : cloth, [-1.02 + i * .408, 2.5, 0], [.12, 0, 0], .02)
    k.ball(.07, '#ffdf9e', [0, 2.3, .2], undefined, 'glow', 6); k.lamp([0, 2.3, .2], 4.5)
    const y = 1.02
    if (goods === 'chai') { k.cyl(.24, .2, .3, '#8f9496', [-.55, y + .15, 0]); k.cyl(.2, .22, .24, '#b9bdbc', [0, y + .12, -.1]); k.cyl(.03, .05, .2, '#b9bdbc', [.2, y + .2, -.1], [0, 0, -1], 6); for (let i = 0; i < 10; i++) k.cyl(.045, .035, .1, i % 3 ? '#c98945' : '#e8dcc2', [.42 + (i % 5) * .11, y + .05, -.1 + Math.floor(i / 5) * .16], undefined, 7) }
    else if (goods === 'coconut') for (let i = 0; i < 14; i++) k.ball(.16, i % 3 ? '#8fa03f' : '#a8a84a', [-.75 + (i % 6) * .3, y + .13 + (i > 11 ? .2 : 0), -.25 + Math.floor(i / 6) * .3], [1, 1.15, 1], 'solid', 7)
    else if (goods === 'corn') { k.box(.9, .16, .6, '#4a4648', [-.4, y + .08, 0]); for (let i = 0; i < 5; i++) k.ball(.05, '#e0632f', [-.7 + i * .15, y + .18, 0], undefined, 'glow', 5); for (let i = 0; i < 9; i++) k.cyl(.035, .05, .3, i % 2 ? '#e8b93c' : '#8fa84a', [.3 + (i % 5) * .13, y + .08 + Math.floor(i / 5) * .09, 0], [Math.PI / 2, 0, 0], 6) }
    else if (goods === 'bhel' || goods === 'ice') { const cs = goods === 'bhel' ? ['#d9a04a', '#c8743a', '#8fa84a', '#c8432f', '#e8cf8a'] : ['#d9698a', '#8fc0a0', '#e8a33c', '#f3e8d2', '#7a4f94']; for (let i = 0; i < 10; i++) { k.cyl(.17, .14, .16, '#b9bdbc', [-.8 + (i % 5) * .4, y + .08, -.2 + Math.floor(i / 5) * .42], undefined, 10); k.ball(.15, cs[i % 5], [-.8 + (i % 5) * .4, y + .15, -.2 + Math.floor(i / 5) * .42], [1, .6, 1], 'solid', 7) } }
    else for (let i = 0; i < 26; i++) { const c = goods === 'flowers' ? ['#e8932a', '#f0b93a', '#d9483a', '#f6ead2'][i % 4] : ['#e8a32a', '#e8a32a', '#c8432f', '#8fa84a'][Math.floor(i / 7) % 4]; k.ball(goods === 'flowers' ? .11 : .1, c, [-.88 + (i % 9) * .22, y + .08, -.32 + Math.floor(i / 9) * .3], undefined, 'solid', 6) }
  })
}
export function boat(k: Parts, c: string) {
  k.add(new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), c, { s: [.85, .75, 2.7], p: [0, .75, 0] }); k.add(new THREE.TorusGeometry(1, .06, 5, 22), CREAM, { p: [0, .76, 0], r: [Math.PI / 2, 0, 0], s: [.85, 2.7, 1] }); k.add(new THREE.CircleGeometry(1, 20), '#8a6a4a', { p: [0, .6, 0], r: [-Math.PI / 2, 0, 0], s: [.78, 2.5, 1] })
  for (const z of [-1.1, 0, 1.1]) k.slab(1.5, .07, .3, '#c79f6d', [0, .72, z]); k.cyl(.04, .05, 2.2, WOOD, [0, 1.7, -.8], undefined, 6); k.slab(.7, .4, .03, '#e8a33c', [.36, 2.6, -.8]); for (let i = 0; i < 5; i++) k.ball(.16, i % 2 ? '#2f7f94' : '#d8c9a4', [k.rand(-.4, .4), .72, 1.6 + k.rand(-.3, .3)], undefined, 'solid', 6)
}
