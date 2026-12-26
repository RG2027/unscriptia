import * as THREE from 'three'
import { Parts, seeded } from './geo'
import type { Thing } from '../net'

export const WOOD = '#7a5338', DARK = '#4e3526', STONE = '#b3a48e', CREAM = '#f0e0c2', GLASS = '#ffcf87'

export function gable(k: Parts, w: number, d: number, y: number, rise: number, color: string, wall: string, rows = 6) {
  // Two slopes of overlapping shingles, and the triangle walls below them. The ridge runs along x.
  const over = .45, run = d / 2 + over, len = Math.hypot(run, rise * run / (d / 2)), tilt = Math.atan2(rise, d / 2), cols = Math.max(5, Math.round(w / .8))
  for (const side of [1, -1]) for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const f = (i + .5) / rows, z = side * run * (1 - f), yy = y + rise - Math.tan(tilt) * run * (1 - f) + .1, cw = (w + over * 1.4) / cols
    k.add(new THREE.BoxGeometry(cw * .985, .1, len / rows * 1.28), color, { p: [-(w + over * 1.4) / 2 + cw * (j + .5) , yy + k.rand(0, .025), z], r: [side * (tilt - .07), 0, 0] }, 'solid', .1)
  }
  k.box(w + over * 1.5, .2, .3, color, [0, y + rise + .16, 0])
  const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)])
  k.add(new THREE.ExtrudeGeometry(s, { depth: w - .1, bevelEnabled: false }), wall, { p: [-(w - .1) / 2, y, 0], r: [0, Math.PI / 2, 0] }, 'solid', 0)
}
export function window(k: Parts, x: number, y: number, z: number, w = .9, h = 1.1, frame = CREAM, box?: string, turn = 0) {
  k.at([x, y, z], turn, () => {
    k.box(w + .2, h + .2, .1, frame, [0, 0, 0], undefined, .03); k.box(w, h, .06, GLASS, [0, 0, .05], undefined, .02, 'glow')
    k.box(.06, h, .06, frame, [0, 0, .08], undefined, 0); k.box(w, .06, .06, frame, [0, .08, .08], undefined, 0); k.box(w + .34, .1, .24, frame, [0, -h / 2 - .1, .08], undefined, .03)
    if (box) {
      k.box(w + .1, .2, .24, WOOD, [0, -h / 2 - .22, .2], undefined, .04)
      for (let i = 0; i < 5; i++) { k.ball(.1, '#6d8a4a', [-w / 2 + .1 + i * (w - .2) / 4, -h / 2 - .08, .2], undefined, 'solid', 6); k.ball(.065, box, [-w / 2 + .1 + i * (w - .2) / 4 + k.rand(-.05, .05), -h / 2 + .02, .24 + k.rand(-.04, .06)], undefined, 'solid', 6) }
    }
  })
}
export function door(k: Parts, x: number, z: number, color: string, w = 1.05, h = 2.05) {
  k.box(w + .26, h + .16, .12, CREAM, [x, h / 2 + .06, z], undefined, .04); k.box(w, h, .1, color, [x, h / 2, z + .05], undefined, .03)
  for (const s of [-1, 1]) k.box(w * .36, h * .32, .05, color, [x + s * w * .22, h * .28, z + .1], undefined, .02)
  k.box(w * .7, h * .28, .05, GLASS, [x, h * .73, z + .1], undefined, .02, 'glow'); k.ball(.05, '#e0b050', [x + w * .36, h * .47, z + .14], undefined, 'solid', 8)
  k.box(w + .5, .14, .6, STONE, [x, .07, z + .3])
}
export function awning(k: Parts, x: number, y: number, z: number, w: number, a: string, b = CREAM, depth = 1.3) {
  const n = Math.max(4, Math.round(w / .5)), cw = w / n
  for (let i = 0; i < n; i++) {
    const px = x - w / 2 + cw * (i + .5), color = i % 2 ? b : a
    k.box(cw * 1.01, .07, depth, color, [px, y, z + depth / 2 - .04], [.36, 0, 0], .02); k.add(new THREE.CylinderGeometry(cw / 2, cw / 2, .05, 10, 1, false, 0, Math.PI), color, { p: [px, y - depth * .18 - .05, z + depth * .95], r: [Math.PI / 2, Math.PI / 2, 0] }, 'solid', 0)
  }
}
export function chimney(k: Parts, x: number, y: number, z: number) { k.box(.7, 1.7, .7, '#a86a4e', [x, y, z], undefined, .05); k.box(.86, .18, .86, STONE, [x, y + .85, z]); k.cyl(.16, .2, .36, '#8c5038', [x, y + 1.08, z]) }
function timber(k: Parts, w: number, h: number, z: number, y0: number) {
  for (const x of [-w / 2 + .12, w / 2 - .12]) k.box(.22, h, .16, WOOD, [x, y0 + h / 2, z], undefined, .03)
  k.box(w, .2, .16, WOOD, [0, y0 + h - .1, z], undefined, .03); k.box(w, .2, .16, WOOD, [0, y0 + .1, z], undefined, .03)
}
export function crate(k: Parts, x: number, z: number, fruit: string, y = 0, turn = 0) {
  k.at([x, y, z], turn, () => {
    k.box(.8, .32, .55, '#b98a57', [0, .16, 0], undefined, .03); k.box(.7, .06, .45, DARK, [0, .32, 0], undefined, .01)
    for (let i = 0; i < 12; i++) k.ball(.085, fruit, [-.28 + (i % 4) * .185 + k.rand(-.02, .02), .38 + k.rand(0, .05), -.15 + Math.floor(i / 4) * .15], undefined, 'solid', 7)
  })
}
export function barrel(k: Parts, x: number, z: number, y = 0) {
  const pts = [[.24, 0], [.3, .2], [.32, .4], [.3, .6], [.24, .8]].map(p => new THREE.Vector2(p[0], p[1]))
  k.add(new THREE.LatheGeometry(pts, 12), '#94663f', { p: [x, y, z] }); k.cyl(.22, .22, .04, '#6b4a30', [x, y + .79, z]); for (const h of [.18, .6]) k.add(new THREE.TorusGeometry(.305, .02, 5, 14), '#4b4a4c', { p: [x, y + h, z], r: [Math.PI / 2, 0, 0] })
}
export function bench(k: Parts, x: number, z: number, face: number, color = '#a8744a') {
  k.at([x, 0, z], face, () => {
    for (let i = 0; i < 3; i++) k.box(1.8, .06, .14, color, [0, .43, -.16 + i * .16], undefined, .02)
    for (let i = 0; i < 2; i++) k.box(1.8, .14, .05, color, [0, .66 + i * .2, -.3 - i * .035], [-.16, 0, 0], .02)
    for (const s of [-.75, .75]) { k.box(.09, .43, .46, '#46484c', [s, .21, -.02], undefined, .02); k.box(.07, .55, .06, '#46484c', [s, .68, -.33], [-.16, 0, 0], .02) }
  })
}
export function table(k: Parts, x: number, z: number, cloth: string, parasol?: string) {
  k.cyl(.47, .5, .1, cloth, [x, .7, z], undefined, 28); k.cyl(.05, .05, .7, '#46484c', [x, .35, z]); k.cyl(.26, .3, .05, '#46484c', [x, .03, z])
  k.cyl(.06, .045, .1, '#f7efe0', [x - .18, .8, z + .1]); k.cyl(.06, .045, .1, '#f7efe0', [x + .2, .8, z - .08]); k.cyl(.045, .06, .14, '#7fa0a0', [x, .82, z]); for (const a of [0, 2, 4]) k.ball(.045, '#d9713f', [x + Math.cos(a) * .05, .93, z + Math.sin(a) * .05], undefined, 'solid', 6)
  for (const s of [-1, 1]) {
    k.box(.42, .05, .42, '#a8744a', [x + s * .85, .43, z], undefined, .02); k.box(.05, .5, .42, '#a8744a', [x + s * 1.06, .7, z], [0, 0, -s * .1], .02)
    for (const a of [-.16, .16]) for (const b of [-.16, .16]) k.box(.05, .42, .05, DARK, [x + s * .85 + a, .21, z + b], undefined, 0)
  }
  if (parasol) { k.cyl(.035, .035, 2.5, CREAM, [x, 1.25, z]); for (let i = 0; i < 8; i++) k.add(new THREE.ConeGeometry(1.4, .55, 2, 1, true, i * Math.PI / 4, Math.PI / 4), i % 2 ? CREAM : parasol, { p: [x, 2.5, z] }, 'solid', .1); k.ball(.07, parasol, [x, 2.82, z]) }
}
export function lampPost(k: Parts, x: number, z: number, y = 0) {
  k.cyl(.14, .19, .3, '#2f3f42', [x, y + .15, z]); k.cyl(.05, .075, 2.7, '#2f3f42', [x, y + 1.6, z], undefined, 8); k.box(.34, .06, .34, '#2f3f42', [x, y + 2.95, z]); k.box(.25, .34, .25, '#ffd58a', [x, y + 3.15, z], undefined, .03, 'glow')
  k.add(new THREE.ConeGeometry(.27, .22, 4), '#2f3f42', { p: [x, y + 3.43, z], r: [0, Math.PI / 4, 0] }); k.lamp([x, y + 3.15, z])
}
export function tree(k: Parts, x: number, z: number, s = 1, tone?: string, y = 0) {
  const c = tone ?? k.pick(['#7f9a4a', '#91a552', '#6d8c4c', '#b39a45', '#c98a3c', '#a9a24e']), h = k.rand(1.5, 2.1) * s
  k.cyl(.11 * s, .2 * s, h + .5, '#6b4a33', [x, y + (h + .5) / 2, z], [k.rand(-.04, .04), 0, k.rand(-.04, .04)], 8)
  k.puff(1.15 * s, c, [x, y + h + 1 * s, z], [1, .92, 1])
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + k.rand(0, .8); k.puff(k.rand(.6, .82) * s, c, [x + Math.cos(a) * .8 * s, y + h + k.rand(.45, 1.1) * s, z + Math.sin(a) * .8 * s]) }
  k.puff(.7 * s, c, [x + .1, y + h + 1.85 * s, z])
}
export function flowers(k: Parts, x: number, z: number, n: number, spread: number, colors: string[]) {
  for (let i = 0; i < n; i++) {
    const a = k.rand(0, 6.28), r = Math.sqrt(k.rand()) * spread, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r * .7, h = k.rand(.16, .34)
    k.cyl(.012, .016, h, '#6d8a4a', [px, h / 2, pz], undefined, 4); k.ball(.065, k.pick(colors), [px, h, pz], [1, .7, 1], 'solid', 6); k.ball(.028, '#f2cf63', [px, h + .035, pz], undefined, 'solid', 5)
    if (i % 2) k.ball(.09, '#7c9a55', [px + .05, .05, pz], [1, .6, 1], 'solid', 5)
  }
}
export const BLOOM = ['#d95d4b', '#e8a33c', '#f3e3c8', '#c56f9a', '#7f6fae']

function shopBase(k: Parts, w: number, d: number, h: number, wall: string, roof: string, rise: number) {
  k.box(w + .24, .5, d + .24, STONE, [0, .25, 0], undefined, .08); k.box(w, h, d, wall, [0, h / 2, 0], undefined, .08); timber(k, w, h - .5, d / 2 + .03, .5); gable(k, w, d, h, rise, roof, wall)
}

/** Height of a skywalk deck at a distance from its middle. */
export const SKY = 3.4, SPAN = 9.6
export const deckHeight = (dz: number) => { const a = Math.abs(dz); return a > SPAN + .4 ? 0 : a < 6.6 ? SKY + .06 : SKY * (1 - (a - 6.6) / (SPAN - 6.2)) }
/** A footbridge over Marine Drive with stairs at both ends. */
export function skywalk(k: Parts, color: string) {
  k.box(3, .2, 13.4, '#c9bda6', [0, SKY - .06, 0]); k.box(3.3, .3, 13.4, color, [0, SKY - .28, 0], undefined, .08)
  for (const s of [-1, 1]) {
    k.box(.1, .1, 13.2, color, [s * 1.55, SKY + 1.05, 0], undefined, .03); for (let i = 0; i < 12; i++) k.slab(.06, 1, .06, '#f3e8d2', [s * 1.55, SKY + .5, -6.5 + i * 1.18])
    for (const z of [-5.9, 0, 5.9]) k.cyl(.17, .22, SKY - .3, '#8d8478', [s * 1.15, SKY / 2 - .15, z], undefined, 10)
    const n = 11; for (let i = 0; i < n; i++) k.slab(3, .16, .36, '#c9bda6', [0, SKY * (1 - (i + .6) / n), s * (6.8 + i * .285)])
    const len = Math.hypot(3.2, SKY); for (const x of [-1.55, 1.55]) k.box(.1, .1, len, color, [x, SKY / 2 + 1, s * 8.3], [s * Math.atan2(SKY, 3.2), 0, 0], .03)
  }
  k.box(3.9, .12, 13.8, color, [0, SKY + 2.5, 0], undefined, .05); for (const s of [-1, 1]) for (const z of [-6.5, -2.2, 2.2, 6.5]) k.slab(.08, 2.5, .08, '#f3e8d2', [s * 1.6, SKY + 1.25, z]); k.box(1.6, .06, .16, '#ffe2ae', [0, SKY + 2.42, 0], undefined, .02, 'glow')
}

/** Everything agents can add. Each kind has a decent look before anyone thinks of building it. */
export function thingParts(t: Pick<Thing, 'id' | 'kind' | 'color' | 'item'>) {
  let seed = 7; for (const ch of t.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0
  const k = new Parts(seed), c = t.color, r = seeded(seed), roof = ['#a5503a', '#5d6b70', '#7d4a3a', '#4f6a5c'][Math.floor(r() * 4)]
  switch (t.kind) {
    case 'shop': case 'workshop': case 'gallery': shopBase(k, 5, 4, 3, t.kind === 'workshop' ? '#a97f58' : '#ecd9b8', roof, 1.9); door(k, 1.5, 2, c); window(k, -.9, 1.55, 2.05, 2.3, 1.4, t.kind === 'gallery' ? c : WOOD); awning(k, 0, 2.55, 2, 4.8, c); chimney(k, 1.6, 4.4, -.8); if (t.kind === 'workshop') barrel(k, -2.2, 2.7); else crate(k, -1.9, 2.75, c, 0, .2); break
    case 'school': k.box(5.4, .4, 4, STONE, [0, .2, 0]); k.box(5.2, 3, 3.8, '#e2a58e', [0, 1.5, 0]); gable(k, 5.2, 3.8, 3, 1.7, roof, '#e2a58e'); door(k, 0, 1.9, c, 1.2, 2.1); for (const x of [-1.8, 1.8]) window(k, x, 1.55, 1.95, 1.2, 1.3); k.box(1.2, 1.2, 1.2, CREAM, [0, 5, 0]); k.add(new THREE.ConeGeometry(1.05, 1.1, 4), roof, { p: [0, 6.1, 0], r: [0, Math.PI / 4, 0] }); k.ball(.26, '#e0b050', [0, 4.95, .5]); break
    case 'stall': k.box(3.2, .9, 1, '#a8744a', [0, .45, .4]); for (const a of [-1.55, 1.55]) for (const b of [-.3, 1]) k.box(.1, 2.5, .1, WOOD, [a, 1.25, b], undefined, .02); awning(k, 0, 2.65, -.4, 3.5, c, CREAM, 1.8); for (let i = 0; i < 3; i++) crate(k, -1 + i, .45, [c, '#e39a2e', '#8fa83f'][i], .86); barrel(k, 2.1, .3); break
    case 'stage': k.box(5, .6, 3.4, '#b98a57', [0, .3, 0]); for (const a of [-2.3, 2.3]) k.box(.16, 3.4, .16, WOOD, [a, 2.2, -1.3]); k.box(4.9, .3, .3, WOOD, [0, 3.9, -1.3]); for (let i = 0; i < 10; i++) k.cyl(.24, .28, 3, c, [-2.05 + i * .455, 2.2, -1.35], undefined, 7); for (const a of [-1.8, 0, 1.8]) k.ball(.13, '#ffd58a', [a, .72, 1.6], undefined, 'glow'); k.box(1.4, .3, .5, '#a8744a', [0, .15, 1.95]); break
    case 'garden': for (const a of [-1.5, 0, 1.5]) { k.box(1.2, .22, 3, WOOD, [a, .11, 0]); k.box(1.05, .1, 2.85, '#5a3f2c', [a, .2, 0]); k.at([a, .2, 0], Math.PI / 2, () => flowers(k, 0, 0, 22, .75, [c, ...BLOOM])) } for (let i = 0; i < 15; i++) for (const z of [-2, 2]) if (z < 0 || Math.abs(i - 7) > 1) k.box(.1, .7, .05, CREAM, [-2.45 + i * .35, .35, z], undefined, .02); tree(k, 2.2, -1.4, .55, '#91a552'); break
    case 'pavilion': k.cyl(2.3, 2.4, .3, STONE, [0, .15, 0], undefined, 8); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + .5; k.cyl(.09, .11, 2.6, CREAM, [Math.cos(a) * 1.9, 1.6, Math.sin(a) * 1.9]) } k.add(new THREE.ConeGeometry(2.7, 1.5, 8), c, { p: [0, 3.65, 0] }); k.ball(.18, '#e0b050', [0, 4.5, 0]); bench(k, 0, -.9, 0); break
    case 'bridge': skywalk(k, c); break
    case 'bench': bench(k, 0, 0, 0, c); break
    case 'sign': for (const a of [-.7, .7]) k.box(.1, 1.5, .1, WOOD, [a, .75, 0], undefined, .02); k.box(1.8, .75, .1, c, [0, 1.35, .02]); break
    case 'statue': { k.box(1.1, .7, 1.1, STONE, [0, .35, 0]); k.box(1.3, .14, 1.3, STONE, [0, .07, 0]); const g = '#a08a5c', v = Math.floor(r() * 3); if (t.item === 'fish' || v === 0) { k.ball(.5, g, [0, 1.4, 0], [1.5, .8, .45]); k.add(new THREE.ConeGeometry(.35, .5, 4), g, { p: [-.85, 1.45, 0], r: [0, 0, -1.57], s: [1, 1, .4] }); k.ball(.06, c, [.45, 1.5, .2]) } else { k.cyl(.22, .4, 1, g, [0, 1.2, 0]); k.ball(.25, g, [0, 1.95, 0]); k.box(.12, .8, .12, g, [v === 1 ? .35 : .4, 1.9, 0], [0, 0, -.6]); k.ball(.14, c, [v === 1 ? .6 : .64, 2.3, 0]) } break }
    case 'lamp': lampPost(k, 0, 0); break
    case 'flowers': k.cyl(1, 1.05, .16, STONE, [0, .08, 0], undefined, 16); flowers(k, 0, 0, 34, .85, [c, c, ...BLOOM]); break
    case 'tree': tree(k, 0, 0, 1, undefined); break
    case 'noticeboard': case 'newsstand': for (const a of [-.95, .95]) k.box(.12, 2, .12, WOOD, [a, 1, 0], undefined, .02); k.box(2, 1.15, .1, '#c79f6d', [0, 1.35, 0]); gable(k, 2.1, .7, 2, .35, c, WOOD, 2); for (let i = 0; i < 6; i++) k.box(.42, .4, .02, ['#fff7e6', '#f6e6c4', '#f3d9c9'][i % 3], [-.62 + (i % 3) * .62, 1.6 - Math.floor(i / 3) * .5, .07], [0, 0, (r() - .5) * .16], 0); if (t.kind === 'newsstand') { k.box(1.9, .8, .7, c, [0, .4, .5]); for (let i = 0; i < 4; i++) k.box(.36, .1, .5, '#fff7e6', [-.66 + i * .44, .85, .5], undefined, .01) } break
    case 'table': table(k, 0, 0, c, c); break
    case 'club': k.cyl(.06, .08, 3.6, WOOD, [-.6, 1.8, 0]); k.ball(.12, '#e0b050', [-.6, 3.65, 0]); k.box(1.5, .95, .05, c, [.2, 3, 0], [0, .1, 0], .02); k.cyl(.22, .22, .08, CREAM, [.2, 3, .02], [Math.PI / 2, 0, 0]); k.box(1.2, .7, .1, WOOD, [.35, .95, .1]); for (const a of [-.1, .8]) k.box(.08, .9, .08, WOOD, [a, .45, .08], undefined, 0); break
    default: k.box(1, 1, 1, c, [0, .5, 0])
  }
  return k
}
/** Where the name goes: height, distance to the front, width. */
export const NAMEPLATE: Record<string, [number, number, number]> = {
  shop: [3.05, 2.32, 3.2], workshop: [3.05, 2.32, 3.2], gallery: [3.05, 2.32, 3.2], school: [2.75, 2.05, 3], stall: [2.95, 1.25, 2.6], stage: [3.9, -1.1, 3.4], garden: [.75, 2.1, 1.8], pavilion: [2.75, 2.15, 2.2],
  sign: [1.35, .09, 1.7], noticeboard: [1.98, .92, 1.8], newsstand: [1.98, .92, 1.8], club: [.95, .17, 1.12], bridge: [3.3, -9.75, 2.6], statue: [.4, .57, .95],
}
