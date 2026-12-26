import * as THREE from 'three'
import { Parts, type V3 } from './geo'
import { DARK, WOOD } from './buildings'

// The Mumbai kit: every piece is an original, made from simple painted parts.
export const PASTEL = ['#efd9a7', '#f0b98d', '#b9d3b6', '#f2dfc4', '#e8a08a', '#a9cdd0', '#efcf7c', '#dcb3bf']
export const TRIM = ['#c8604a', '#2f7f7a', '#8a4a3a', '#33506b', '#5f7f56', '#b5794c']
const CREAM = '#f6ead2', DIM = '#5f7682', LIT = '#ffcf87', CONC = '#c4b7a2'

/** A cheap window: frame, sill and a pane that is lit at night, or dark when nobody is home. */
export function pane(k: Parts, x: number, y: number, z: number, w = 1, h = 1.2, frame = CREAM, lit = k.rand() < .62) {
  k.slab(w + .18, h + .18, .08, frame, [x, y, z]); if (lit) k.slab(w, h, .06, k.pick([LIT, '#ffd9a0', '#ffc070']), [x, y, z + .03], undefined, 'glow'); else k.slab(w, h, .06, DIM, [x, y, z + .03])
  k.slab(.05, h, .05, frame, [x, y, z + .06]); if (h > 1) k.slab(w, .05, .05, frame, [x, y + h * .18, z + .06])
}
export function tank(k: Parts, x: number, y: number, z: number, s = 1) { k.cyl(.62 * s, .66 * s, .95 * s, '#33343a', [x, y + .75 * s, z], undefined, 12); k.cyl(.2 * s, .62 * s, .22 * s, '#33343a', [x, y + 1.33 * s, z], undefined, 12); for (const a of [-.4, .4]) k.slab(.12, .3, 1.1 * s, CONC, [x + a * s, y + .15, z]) }
function cooler(k: Parts, x: number, y: number, z: number) { k.slab(.62, .42, .34, '#ded8ca', [x, y, z + .16]); k.cyl(.15, .15, .03, '#8b8d8c', [x - .1, y, z + .34], [Math.PI / 2, 0, 0], 8) }

export type Deco = { floors: number; wall: string; trim: string; ground?: 'shops' | 'plain' | 'none'; corners?: [boolean, boolean]; tower?: number; fh?: number }
/** An Art Deco sea-front house: rounded corner balconies, long shades over the windows, a stepped tower with fins. */
export function deco(k: Parts, w: number, d: number, o: Deco) {
  const f = d / 2, fh = o.fh ?? 3.1, g = 3.7, H = g + o.floors * fh, [cl, cr] = o.corners ?? [true, true], R = Math.min(1.7, w / 5), tw = o.tower ?? Math.min(3, w * .24), T = o.trim, W = o.wall
  k.box(w, H, d, W, [0, H / 2, 0], undefined, .22); k.slab(w + .16, .5, d + .16, '#b3a48e', [0, .25, 0]); k.box(w + .5, .22, d + .5, T, [0, g - .1, 0], undefined, .08)
  const x0 = -w / 2 + (cl ? R * 2 + .1 : .7), x1 = w / 2 - (cr ? R * 2 + .1 : .7)
  for (let i = 0; i < o.floors; i++) {
    const y = g + i * fh
    // Corner balconies: three quarter drums with a curved rail.
    for (const [on, s] of [[cl, -1], [cr, 1]] as const) if (on) {
      const x = s * (w / 2 - R * .72), z = f - R * .5
      k.cyl(R, R, .2, T, [x, y + .1, z], undefined, 22); k.add(new THREE.CylinderGeometry(R * .97, R * .97, .82, 22, 1, true), W, { p: [x, y + .55, z] }, 'solid', .05); k.cyl(R * 1.01, R * 1.01, .1, CREAM, [x, y + .98, z], undefined, 22); k.cyl(R * .78, R * .78, fh - .3, W, [x, y + fh / 2 + .1, z - .2], undefined, 16)
      for (const a of [-.55, .1, .75]) k.at([x, y + 1.7, z - .2], s * a + s * .15, () => pane(k, 0, 0, R * .78 - .02, .72, 1.25))
      if (i === o.floors - 1) k.cyl(R * 1.06, R * 1.06, .22, CREAM, [x, y + fh, z], undefined, 22)
    }
    const span = x1 - x0, n = Math.max(1, Math.round((span - tw) / 1.75)), side = (span - tw) / 2
    for (let j = 0; j < n; j++) { const t = (j + .5) / n * (span - tw), x = x0 + (t > side ? t + tw : t); if (Math.abs(t - side) < .35) continue; pane(k, x, y + 1.62, f + .04, 1.05, 1.3, CREAM); if (k.rand() < .16) cooler(k, x, y + .55, f) }
    // The long eyebrow that throws a line of shade.
    k.box(span + .2, .12, .75, CREAM, [(x0 + x1) / 2, y + 2.56, f + .32], undefined, .04); k.slab(span, .1, .1, T, [(x0 + x1) / 2, y + .32, f + .05])
    for (const s of [-1, 1]) for (const z of [-d * .25, d * .18]) k.at([s * w / 2, y + 1.6, z], s * Math.PI / 2, () => pane(k, 0, 0, .04, .95, 1.2, CREAM))
    for (let j = 0; j < Math.floor(w / 2.6); j++) k.at([-w / 2 + 1.3 + j * 2.6, y + 1.6, -f], Math.PI, () => pane(k, 0, 0, .04, .9, 1.1, CREAM))
  }
  if (tw > .5) {
    const mid = (x0 + x1) / 2, top = H + 2.3
    k.box(tw, top - g, .8, W, [mid, (top + g) / 2, f + .2], undefined, .16); k.box(tw * .62, top - g + .9, .5, CREAM, [mid, (top + g + .9) / 2, f + .42], undefined, .12)
    for (const s of [-1, 0, 1]) k.box(.16, top - g + (s ? .6 : 1.6), .28, T, [mid + s * tw * .24, (top + g + (s ? .6 : 1.6)) / 2, f + .72], undefined, .05)
    for (let i = 0; i < o.floors; i++) for (const s of [-1, 1]) k.slab(tw * .15, 1.5, .06, LIT, [mid + s * tw * .12, g + i * fh + 1.6, f + .69], undefined, 'glow')
    k.box(tw + 1.2, .9, d * .5, W, [mid, H + .45, f - d * .25], undefined, .12); k.cyl(.03, .05, 2.4, '#8d8478', [mid, top + 2.4, f + .5], undefined, 6)
  }
  k.box(w + .12, .5, .3, CREAM, [0, H + .15, f - .1], undefined, .1); k.box(w + .12, .5, .3, CREAM, [0, H + .15, -f + .1], undefined, .1); for (const s of [-1, 1]) k.box(.3, .5, d, CREAM, [s * (w / 2 - .1), H + .15, 0], undefined, .1)
  tank(k, -w * .28, H, -f * .4); if (w > 9) tank(k, w * .3, H, -f * .5, .9); k.box(2.2, 1.9, 2.4, W, [w * .05, H + .95, -f * .45], undefined, .1)
  if ((o.ground ?? 'shops') === 'shops') shopfronts(k, w, f)
  if (o.ground === 'plain') { k.box(2, 2.7, .14, WOOD, [0, 1.35, f + .02], undefined, .04); k.slab(1.6, 2.2, .06, LIT, [0, 1.3, f + .1], undefined, 'glow'); for (let j = 0; j < Math.floor((w - 4) / 2.2); j++) { const x = -w / 2 + 1.4 + j * 2.2; if (Math.abs(x) > 1.8) pane(k, x, 1.9, f + .05, 1.3, 1.5) } }
}
/** A row of small shops with shutters, goods and striped shades. */
/** What hangs and stands inside a lit shop: clothes on a rail, full shelves, or pots and lamps under the ceiling. */
export function goods(k: Parts, x: number, y: number, z: number, w: number, which?: 0 | 1 | 2) {
  const C = ['#b8402f', '#d9952f', '#4f7f4c', '#2a6f84', '#c95a7a', '#6a4488', '#8a5f3c', '#e8dcc0'], kind = which ?? Math.floor(k.rand(0, 3)), n = Math.floor(w / .3)
  if (kind === 0) { k.slab(w, .04, .04, DARK, [x, y + 2.36, z]); for (let j = 0; j < n; j++) { const h = k.rand(.55, .85); if (k.rand() < .85) { k.slab(.21, h, .05, k.pick(C), [x - w / 2 + (j + .5) * w / n, y + 2.3 - h / 2, z]) } } }
  else if (kind === 1) for (const s of [1.5, 1.98]) { k.slab(w, .045, .08, '#7a5a40', [x, y + s, z]); for (let j = 0; j < n; j++) if (k.rand() < .86) { const h = k.rand(.14, .34); k.slab(.19, h, .06, k.pick(C), [x - w / 2 + (j + .5) * w / n, y + s + h / 2 + .02, z]) } }
  else for (let j = 0; j < Math.ceil(n * .6); j++) { const px = x - w / 2 + (j + .5) * w / Math.ceil(n * .6), h = k.rand(.12, .5); k.slab(.02, h, .02, DARK, [px, y + 2.42 - h / 2, z]); k.cyl(.07, .13, .2, k.pick(['#c98a24', '#b5653a', '#8d9a98', '#b8402f']), [px, y + 2.36 - h, z], undefined, 7) }
}
export function shopfronts(k: Parts, w: number, f: number, y = 0) {
  const n = Math.max(1, Math.round(w / 3.4)), cw = (w - .5) / n
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + .25 + cw * (i + .5), c = k.pick(TRIM.concat(['#c8432f', '#e0a33a', '#7a4f94'])), open = k.rand() < .75
    k.slab(cw - .3, 2.5, .08, DARK, [x, y + 1.35, f + .01]); if (open) { k.slab(cw - .55, 1.35, .06, k.pick([LIT, '#ffe0ac']), [x, y + 1.8, f + .05], undefined, 'glow'); k.slab(cw - .5, .85, .5, k.pick(['#a8744a', '#8f6a48', '#c79f6d']), [x, y + .45, f + .28]); for (let j = 0; j < 5; j++) k.slab(.26, k.rand(.16, .4), .26, k.pick(['#c8432f', '#e8a33c', '#5f8f56', '#2f7f94', '#f3e8d2', '#d9698a']), [x - cw * .32 + j * cw * .16, y + 1, f + .3]) }
    if (open) k.aside(i * 37 + Math.round(w * 10), () => goods(k, x, y, f + .1, cw - .7))
    else for (let j = 0; j < 9; j++) k.slab(cw - .5, .24, .06, j % 2 ? '#8d9a98' : '#7f8c8b', [x, y + .3 + j * .26, f + .05])
    k.box(cw - .2, .55, .12, c, [x, y + 2.95, f + .1], undefined, .03); k.slab(cw * .5, .12, .04, CREAM, [x, y + 2.95, f + .18])
    k.box(cw - .15, .07, 1.25, k.pick([c, CREAM, '#e0a33a']), [x, y + 2.52, f + .62], [.26, 0, 0], .02)
  }
}
/** A plain city block for the background and the gaps. */
export function block(k: Parts, w: number, d: number, floors: number, wall: string, trim: string, shops = true) {
  const f = d / 2, fh = 3, g = shops ? 3.4 : .6, H = g + floors * fh; k.box(w, H, d, wall, [0, H / 2, 0], undefined, .1); k.slab(w + .3, .2, d + .3, trim, [0, g, 0]); k.box(w + .2, .45, d + .2, '#efe2c8', [0, H + .1, 0], undefined, .08); tank(k, w * .2, H + .3, -d * .15); if (w > 7) tank(k, -w * .25, H + .3, 0, .85)
  for (let i = 0; i < floors; i++) for (const back of [0, 1]) k.at([0, g + i * fh, 0], back * Math.PI, () => {
    const n = Math.floor(w / 2.1); for (let j = 0; j < n; j++) { const x = -w / 2 + (j + .5) * w / n; pane(k, x, 1.65, f + .04, 1, 1.25, '#efe2c8'); if (!back && (i + j) % 3 === 0) { k.slab(1.5, .1, .8, trim, [x, .55, f + .4]); for (const s of [-.7, -.35, 0, .35, .7]) k.slab(.05, .7, .05, trim, [x + s, .9, f + .78]); k.slab(1.5, .06, .06, trim, [x, 1.25, f + .78]) } else if (k.rand() < .2) cooler(k, x, .55, f) }
  })
  for (let i = 0; i < floors; i++) for (const s of [-1, 1]) k.at([0, g + i * fh, 0], s * Math.PI / 2, () => { const n = Math.floor(d / 2.6); for (let j = 0; j < n; j++) if ((i * 5 + j * 3) % 7) pane(k, -d / 2 + (j + .5) * d / n, 1.65, w / 2 + .04, 1, 1.25, '#efe2c8') })
  if (shops) shopfronts(k, w, f)
}
/** One slice of a chawl: a room below, a room above, and the shared wooden gallery that ties the lane together. */
export function chawl(k: Parts, seed: number, h?: Record<string, any>) {
  const wall = h?.wall ?? ['#e3cfa6', '#d8bfa0', '#c9cfb0', '#e0b796'][seed % 4], dr = h?.door ?? '#7f8c8b', d = 4.2, f = d / 2, W = '#6e4a34'
  k.box(3.98, 6, d, wall, [0, 3, 0], undefined, .05); k.slab(4.04, .35, d + .12, '#b3a48e', [0, .17, 0])
  k.slab(1.2, 2.2, .1, CREAM, [-.9, 1.1, f + .02]); k.box(.95, 2, .1, dr, [-.9, 1, f + .06], undefined, .03); if (h) { k.slab(.6, .5, .05, LIT, [-.9, 1.55, f + .12], undefined, 'glow'); k.ball(.045, '#e0b050', [-.55, .95, f + .14], undefined, 'solid', 6) }
  pane(k, .85, 1.5, f + .05, 1.15, 1.1, h ? CREAM : '#cdbd9d', !!h); if (h) { k.slab(1.3, .2, .26, W, [.85, .78, f + .2]); for (let i = 0; i < 5; i++) { k.ball(.1, '#6d8a4a', [.35 + i * .25, .93, f + .2], undefined, 'solid', 5); k.ball(.065, h.flowers, [.35 + i * .25, 1.03, f + .24], undefined, 'solid', 5) } }
  k.box(1.3, .12, .55, '#b3a48e', [-.9, .06, f + .3])
  // The gallery upstairs.
  k.slab(4, .14, 1.35, W, [0, 3, f + .62]); for (const x of [-1.96, 0]) k.slab(.13, 3.05, .13, W, [x, 4.5, f + 1.2]); k.slab(4, .1, .1, W, [0, 4, f + 1.2]); k.slab(4, .08, .08, W, [0, 3.35, f + 1.2]); for (let i = 0; i < 10; i++) k.slab(.06, .62, .05, '#8a5f44', [-1.8 + i * .4, 3.68, f + 1.2]); k.slab(4, .2, .08, '#8a5f44', [0, 5.9, f + 1.2])
  k.slab(.9, 1.95, .08, seed % 3 ? '#8a5f44' : '#4f7f74', [-1, 4.05, f + .02]); pane(k, .85, 4.5, f + .04, 1, 1, CREAM, k.rand() < .6)
  // Washing, pots and a tiled roof.
  if (seed % 2) for (let i = 0; i < 4; i++) k.slab(.55, k.rand(.5, .85), .03, k.pick(['#c8432f', '#e8ae3c', '#f3e8d2', '#2f7f94', '#d9698a', '#8fa86a']), [-1.3 + i * .75, 4.9, f + 1.1], [k.rand(-.1, .1), 0, 0]); else for (const x of [-1.5, -.4, .7]) { k.cyl(.13, .09, .22, '#b1623f', [x, 3.18, f + 1.02], undefined, 8); k.ball(.18, '#6f8f4f', [x, 3.42, f + 1.02], undefined, 'solid', 6) }
  const roof = h?.roof ?? '#9c4e38'; for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const t = (i + .5) / 4, run = s > 0 ? 3.75 : 2.5; k.slab(4.02, .1, run / 4 * 1.25, roof, [0, 7.35 - t * (s > 0 ? 1.38 : 1.15), s * run * t], [s * (s > 0 ? .34 : .42), 0, 0]) } k.slab(4.02, .16, .26, roof, [0, 7.42, 0])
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
/** Four-legged concrete blocks that break the waves. */
export function tetrapod(k: Parts, x: number, y: number, z: number, s: number) {
  k.at([x, y, z], 0, () => { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(k.rand(0, 6), k.rand(0, 6), k.rand(0, 6))), c = k.pick(['#9d9488', '#a89e90', '#8f877d']); for (const d of [[0, 1, 0], [.94, -.33, 0], [-.47, -.33, .82], [-.47, -.33, -.82]]) { const v = new THREE.Vector3(...(d as V3)).applyQuaternion(q), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v)); k.add(new THREE.CylinderGeometry(.24 * s, .38 * s, 1.05 * s, 7), c, { p: [v.x * .5 * s, v.y * .5 * s, v.z * .5 * s], r: [e.x, e.y, e.z] }, 'solid', .1) } })
}
/** The tall lamps of the Necklace. */
export function seaLamp(k: Parts, x: number, z: number, face = 0, twin = false) {
  k.at([x, 0, z], face, () => {
    k.cyl(.17, .24, .5, '#3a4a4d', [0, .25, 0], undefined, 8); k.cyl(.055, .1, 6, '#3a4a4d', [0, 3.2, 0], undefined, 7)
    for (const s of twin ? [1, -1] : [1]) { k.cyl(.04, .04, 1.3, '#3a4a4d', [0, 6.35, s * .55], [s * 1.2, 0, 0], 6); k.ball(.24, '#ffdf9e', [0, 6.42, s * 1.15], [1, .8, 1], 'glow', 8); k.cyl(.1, .27, .14, '#3a4a4d', [0, 6.6, s * 1.15], undefined, 10); k.lamp([0, 6.4, s * 1.15], 11) }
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
/** A string of marigolds or lamps between two points. */
export function wire(k: Parts, a: V3, b: V3, sag: number, r = .012, color = '#4a4648', n = 7) {
  const at = (t: number) => new THREE.Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t)
  k.at(a, 0, () => { for (let i = 0; i < n; i++) { const p = at(i / n), q = at((i + 1) / n), d = q.clone().sub(p), m = p.add(q).multiplyScalar(.5); k.at([m.x - a[0], m.y - a[1], m.z - a[2]], Math.atan2(d.x, d.z), () => k.slab(r * 2, r * 2, d.length() + .01, color, [0, 0, 0], [-Math.asin(d.y / d.length()), 0, 0])) } })
}
export function garland(k: Parts, a: V3, b: V3, sag: number, colors: string[], n = 18, r = .09, to: 'solid' | 'glow' = 'solid') {
  for (let i = 0; i <= n; i++) { const t = i / n; k.ball(r, colors[i % colors.length], [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t], undefined, to, 5) }
}
/** A big painted film board on legs. The picture is ours: a hero, a sun and a train. */
export function hoarding(k: Parts, x: number, y: number, z: number, face: number, w: number, h: number, v = 0) {
  k.at([x, y, z], face, () => {
    const bg = ['#e8a33c', '#2f7f94', '#c8604a', '#7a4f94'][v % 4], hi = ['#c8432f', '#efcf7c', '#f6ead2', '#e8776a'][v % 4]
    for (const s of [-w * .38, w * .38]) k.slab(.14, 1.4, .14, '#4a4648', [s, -h / 2 - .5, -.12]); k.box(w + .3, h + .3, .16, DARK, [0, 0, -.05], undefined, .04); k.slab(w, h, .06, bg, [0, 0, .06])
    k.cyl(h * .34, h * .34, .05, hi, [w * .2, h * .08, .1], [Math.PI / 2, 0, 0], 26); for (let i = 0; i < 9; i++) k.slab(.09, h * .28, .03, hi, [w * .2 + Math.cos(i * .698) * h * .46, h * .08 + Math.sin(i * .698) * h * .46, .1], [0, 0, i * .698 + Math.PI / 2])
    k.ball(h * .16, '#8d5834', [-w * .2, h * .12, .12], [1, 1.2, .2], 'solid', 12); k.ball(h * .175, '#1d1716', [-w * .2, h * .21, .11], [1.05, .85, .2], 'solid', 12); k.ball(h * .3, CREAM, [-w * .2, -h * .28, .1], [1.1, .8, .15], 'solid', 12); k.slab(w, .3, .05, hi, [0, -h / 2 + .3, .16])
  })
}
export function boat(k: Parts, c: string) {
  k.add(new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), c, { s: [.85, .75, 2.7], p: [0, .75, 0] }); k.add(new THREE.TorusGeometry(1, .06, 5, 22), CREAM, { p: [0, .76, 0], r: [Math.PI / 2, 0, 0], s: [.85, 2.7, 1] }); k.add(new THREE.CircleGeometry(1, 20), '#8a6a4a', { p: [0, .6, 0], r: [-Math.PI / 2, 0, 0], s: [.78, 2.5, 1] })
  for (const z of [-1.1, 0, 1.1]) k.slab(1.5, .07, .3, '#c79f6d', [0, .72, z]); k.cyl(.04, .05, 2.2, WOOD, [0, 1.7, -.8], undefined, 6); k.slab(.7, .4, .03, '#e8a33c', [.36, 2.6, -.8]); for (let i = 0; i < 5; i++) k.ball(.16, i % 2 ? '#2f7f94' : '#d8c9a4', [k.rand(-.4, .4), .72, 1.6 + k.rand(-.3, .3)], undefined, 'solid', 6)
}
/** Far city: cheap towers that fade into the haze. */
export function skyline(k: Parts, x0: number, x1: number, z0: number, z1: number, n: number, low: number, high: number) {
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + k.rand(.1, .9)) / n * (x1 - x0), z = k.rand(z0, z1), h = low + Math.pow(k.rand(), 2.2) * (high - low), w = k.rand(6, 11), d = k.rand(6, 10), c = k.pick(['#cdbfa8', '#bfb3a4', '#d8c3a0', '#b8b4ae', '#c9a990', '#aebbb8'])
    k.slab(w, h, d, c, [x, h / 2, z]); k.slab(w * .5, 1.6, d * .5, c, [x, h + .8, z]); const rows = Math.floor(h / 3.4), cols = Math.floor(w / 2)
    for (let r = 0; r < rows; r++) for (let j = 0; j < cols; j++) if (k.rand() < .42) k.slab(1, 1.3, .06, k.pick([LIT, '#ffe0ac']), [x - w / 2 + (j + .5) * w / cols, 2.4 + r * 3.4, z + d / 2 + .03], undefined, 'glow')
    for (let r = 1; r < rows; r += 1) k.slab(w + .1, .16, .1, '#e8dcc6', [x, r * 3.4, z + d / 2 + .02])
  }
}
/** The cheap version of an area that is far away: sea wall, road, a row of houses, towers in the haze. */
export function far(ox: number, seed: number) {
  const k = new Parts(seed + 90, ox)
  k.paint(-80, 80, -112, 6.4, '#b9a98c', 0); k.paint(-80, 80, 6.4, 19.6, '#6f6a68', 0); k.paint(-80, 80, 19.6, 30, '#cdb99a', 0); for (let x = -78; x < 80; x += 4) k.slab(4.05, 1.9, 1, '#b3a48e', [x, -.7, 29.8])
  for (let i = 0; i < 11; i++) { const w = k.rand(11, 13.5), h = k.rand(11, 22), x = -72 + i * 14.4, c = k.pick(PASTEL); for (const z of [-5, -34]) { k.slab(w, h, 10, c, [x, h / 2, z]); for (let y = 3; y < h; y += 3.1) { k.slab(w + .3, .14, 10.6, '#f0e2c6', [x, y, z]); for (let j = 0; j < 5; j++) if (k.rand() < .5) k.slab(1.1, 1.3, .06, LIT, [x - w / 2 + 1.4 + j * (w - 2.4) / 4.4, y + 1.5, z + 5.04], undefined, 'glow') } } k.ball(1.5, '#7c9450', [x + 7, 2.6, 2.5], [1, 1.1, 1], 'solid', 7) }
  for (let x = -76; x <= 78; x += 7.7) { k.slab(.12, 6.3, .12, '#3a4a4d', [x, 3.1, 20.8]); k.ball(.24, '#ffdf9e', [x, 6.4, 21.9], undefined, 'glow', 5); k.lamp([x, 6.4, 21.9], 11) }
  skyline(k, -80, 80, -150, -60, 10, 16, 62)
  return k
}
