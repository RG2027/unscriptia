import * as THREE from 'three'
import type { Parts, V3 } from '../geo'
import { rickshaw } from '../vehicles'
import { flat, type Make } from './marks'
import { bike, hatch, moped } from './parked'
import { isles, PUMPS } from './pumps'

// A petrol pump: the roof on its columns, islands with dispensers and hoses, the office behind glass with its counter and shelves, air for the tyres, buckets of sand, tank lids and vent pipes.
// Size, place and direction come from the map (tools/city/pumps.py). What stands under the roof is our own design, in plain colours without the sign of any company.
const PI = Math.PI, WHITE = '#eceae2', STEEL = '#b4babd', DARK = '#26282b', CONC = '#b5b2a8', HAZARD = '#e8b92c', RED = '#b8322a', GLASS = '#51626c', LAMP = '#fff4d8'
/** The band around the roof, and the line in it. */
const TONE: Record<string, [string, string]> = { H: ['#274a78', '#b8322a'], B: ['#dfb02a', '#274a78'], I: ['#d9702a', '#24345c'], M: ['#3f8f56', '#e9e6da'], S: ['#e0b82c', '#b8322a'], R: ['#2f7f6a', '#274a78'], N: ['#2f6fa0', '#d9702a'], '': ['#8d3b46', '#e9e6da'] }
/** Something that is drawn elsewhere, painted and put here. */
function lend(k: Parts, from: Parts, p: V3, turn: number, tint?: string) {
  const c = new THREE.Color(tint), white = (a: ArrayLike<number>, i: number) => a[i] > .6 && Math.abs(a[i] - a[i + 1]) < .06 && Math.abs(a[i] - a[i + 2]) < .06
  k.at(p, turn, () => { for (const g of from.solid) { const pos = g.attributes.position, col = (g.attributes.color.array as Float32Array).slice(), o = new THREE.BufferGeometry(); if (tint && white(col, 0)) for (let i = 0; i < col.length; i += 3) { col[i] *= c.r; col[i + 1] *= c.g; col[i + 2] *= c.b } o.setAttribute('position', pos); o.setAttribute('normal', g.attributes.normal); const n = k.solid.length; k.add(o, '#ffffff'); k.solid[n].setAttribute('color', new THREE.BufferAttribute(col, 3)) } })
}
/** One dispenser: a body with a display on both long sides, a head, and nozzles whose hoses hang in a bow. */
function dispenser(k: Parts, c: string, gas: boolean) {
  k.slab(1.02, .16, .56, DARK, [0, .26, 0]); k.box(.98, 1.18, .5, WHITE, [0, .92, 0], undefined, .05); k.slab(1, .34, .52, c, [0, .56, 0]); k.box(1.06, .42, .54, c, [0, 1.72, 0], undefined, .06)
  for (const e of [-1, 1]) {
    k.slab(.7, .34, .02, DARK, [0, 1.26, e * .255]); for (const y of [1.34, 1.22]) k.slab(.5, .075, .012, '#b9e0a8', [-.04, y, e * .268], undefined, 'glow'); k.slab(.72, .16, .012, WHITE, [0, 1.72, e * .272])
    for (const x of gas ? [.3] : [-.36, .36]) {
      const tone = gas ? '#3f8f56' : x < 0 ? '#2f7f56' : '#33363b'; k.slab(.12, .26, .1, DARK, [x, .96, e * .29]); k.box(.07, .2, .16, tone, [x, 1.02, e * .36], [.5 * e, 0, 0], .02); k.cyl(.014, .014, .2, STEEL, [x, .9, e * .42], [e * .9, 0, 0], 5)
      const way = new THREE.CatmullRomCurve3([[x, 1.05, .36], [x + .1, .7, .5], [x + .15, .42, .46], [x + .13, .6, .34], [x + .07, 1.5, .28]].map(q => new THREE.Vector3(q[0], q[1], q[2] * e))); k.add(new THREE.TubeGeometry(way, 14, .02, 5), DARK)
    }
  }
}
/** The office: glass in front, and inside a counter, shelves with cans of oil, a fan, a calendar and chairs. */
function office(k: Parts, w: number, d: number, c: string, line: string) {
  const H = 3.1, W = '#e6e1d2'; k.slab(w + .5, .16, d + .7, CONC, [0, .1, .1]); k.slab(w, .02, d, '#cfc7b4', [0, .19, 0]); k.slab(w, H, .16, W, [0, H / 2 + .15, -d / 2]); for (const e of [-1, 1]) k.slab(.16, H, d, W, [e * w / 2, H / 2 + .15, 0]); k.slab(w + .5, .2, d + .8, CONC, [0, H + .25, .1]); k.slab(w + .54, .5, .1, c, [0, H + .1, d / 2 + .46]); k.slab(w + .56, .09, .12, line, [0, H - .1, d / 2 + .46])
  const door = -w * .28; for (let x = -w / 2; x <= w / 2 + .01; x += w / 4) k.slab(.07, H - .3, .08, STEEL, [x, H / 2, d / 2]); k.slab(w, .07, .08, STEEL, [0, 1.02, d / 2]); k.slab(w, .07, .08, STEEL, [0, 2.45, d / 2]); k.slab(w, .82, .05, W, [0, .58, d / 2]); k.slab(1.1, .9, .09, '#cfc7b4', [door, .62, d / 2]); k.slab(1, 2.1, .05, '#7a5a3c', [door - .52, 1.22, d / 2 + .5], [0, PI / 2, 0]) // the door stands open
  k.at([w * .16, .2, -d * .08], 0, () => { k.slab(w * .42, 1, .5, '#8d6a48', [0, .5, 0]); k.slab(w * .46, .05, .6, '#5a3f2a', [0, 1.02, 0]); k.slab(.36, .26, .3, DARK, [-w * .1, 1.18, 0]); k.slab(.3, .22, .02, '#a8c8d8', [-w * .1, 1.42, -.02], [-.2, 0, 0], 'glow'); k.slab(.26, .03, .2, '#d8d4c8', [w * .1, 1.06, .06]); k.box(.5, .5, .06, DARK, [0, .95, -.62], undefined, .03); k.slab(.46, .07, .46, DARK, [0, .5, -.42]) })
  k.at([w * .1, .2, -d / 2 + .3], 0, () => { for (const y of [.5, 1.05, 1.6, 2.15]) { k.slab(w * .62, .035, .36, STEEL, [0, y, 0]); const n = Math.floor(w * .62 / .24); for (let i = 0; i < n; i++) { const t = k.pick([RED, '#dfb02a', '#274a78', '#3f8f56', '#d8d4c8', '#33363b']); if (k.rand() < .88) k.box(.17, k.pick([.24, .3, .34]), .12, t, [-w * .31 + .14 + i * .24, y + .17, 0], undefined, .02) } } })
  k.at([-w * .38, .2, -d * .18], PI / 2, () => { for (const x of [-.32, .32]) { k.slab(.46, .05, .44, '#2f5f9e', [x, .45, 0]); k.slab(.46, .44, .04, '#2f5f9e', [x, .72, -.22], [-.12, 0, 0]); for (const a of [-.19, .19]) for (const b of [-.18, .18]) k.slab(.03, .44, .03, STEEL, [x + a, .22, b]) } }); k.slab(.42, .56, .02, WHITE, [-w * .2, 1.9, -d / 2 + .1]); k.slab(.42, .24, .025, RED, [-w * .2, 2.06, -d / 2 + .1])
  k.cyl(.05, .05, .3, WHITE, [0, H - .1, 0], undefined, 8); for (let i = 0; i < 3; i++) k.slab(.13, .02, 1, '#8a5a3a', [Math.sin(i * PI * 2 / 3) * .55, H - .25, Math.cos(i * PI * 2 / 3) * .55], [0, i * PI * 2 / 3, .08]); k.slab(1.2, .04, .1, LAMP, [w * .1, H + .1, 0], undefined, 'glow'); k.pool([0, 0, d / 2 + 1.2], 5)
}
export const pump: Make = (k, s, n = 0) => {
  const q = PUMPS[n]; if (!q) return; const { w, d, own, name } = q, [c, line] = TONE[q.b] ?? TONE[''], gas = q.b === 'M', H = d > 16 ? 5.6 : 4.9, front = Math.min(q.front, 9), P = isles(q)
  // the ground: concrete in slabs, with the marks of oil
  k.paint(-w / 2 - q.side, w / 2 + q.side, -d / 2 - (own ? 0 : 1), d / 2 + Math.max(.4, front), '#96938a', .035); for (let x = -w / 2 + 4; x < w / 2; x += 4.2) k.paint(x - .03, x + .03, -d / 2, d / 2 + Math.max(.2, front - .6), '#7b7871', .04); for (let i = 0; i < 5; i++) { const x = k.rand(-w * .4, w * .4), z = k.rand(-d * .35, d * .35); k.cyl(.3, .3, .004, '#6f6c66', [x, .044, z], undefined, 9) }
  // the roof: a flat box with a coloured band, lamps under it, columns on the islands
  k.slab(w, .5, d, WHITE, [0, H + .62, 0]); k.slab(w - .1, .04, d - .1, '#b9b4a6', [0, H + .9, 0]); for (const e of [-1, 1]) { k.slab(w + .12, .82, .1, c, [0, H + .56, e * d / 2]); k.slab(.1, .82, d + .12, c, [e * w / 2, H + .56, 0]); k.slab(w + .16, .13, .13, line, [0, H + .3, e * d / 2]); k.slab(.13, .13, d + .16, line, [e * w / 2, H + .3, 0]) }
  const nx = Math.max(1, Math.round(w / 5)), nz = Math.max(1, Math.round(d / 5)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.slab(.95, .05, .95, LAMP, [(i + .5) * w / nx - w / 2, H + .35, (j + .5) * d / nz - d / 2], undefined, 'glow'); for (let x = 0; x < w; x += 12) k.pool([x + 6 - w / 2, 0, 0], 12)
  const posts: [number, number][] = P.length ? P.map(p => [p.x, p.z]) : [[-w * .4, 0], [w * .4, 0]]; for (const [x, z] of posts) { k.slab(.42, H + .4, .42, WHITE, [x, (H + .4) / 2, z]); k.slab(.46, .9, .46, c, [x, 1.9, z]) }
  // the islands
  P.forEach((p, i) => k.at([p.x, 0, p.z], 0, () => {
    k.box(p.long, .2, 1.15, CONC, [0, .1, 0], undefined, .08); for (const e of [-1, 1]) { k.slab(.12, .2, 1.17, HAZARD, [e * (p.long / 2 - .1), .105, 0]); k.cyl(.06, .06, .8, i % 2 ? HAZARD : RED, [e * (p.long / 2 - .25), .55, .35], undefined, 8); k.cyl(.06, .06, .8, i % 2 ? HAZARD : RED, [e * (p.long / 2 - .25), .55, -.35], undefined, 8) }
    for (const x of p.long > 3.2 ? [-p.long * .27, p.long * .27] : [p.long * .24]) k.at([x, 0, 0], 0, () => dispenser(k, c, gas)); k.slab(.3, .3, .03, WHITE, [0, 2.7, .24]); k.slab(.3, .3, .03, WHITE, [0, 2.7, -.24]); if (i % 2 === 0) { k.cyl(.17, .15, .5, '#2f6f45', [p.long / 2 - .62, .45, 0], undefined, 8) } else k.slab(.3, .42, .2, '#2f5f9e', [p.long / 2 - .6, .42, 0])
  }))
  // buckets of sand in a row, and what puts out a fire
  const X = -w / 2 - Math.min(1, q.side * .6), stand = (z: number) => k.at([X, 0, z], PI / 2, () => { for (const e of [-1, 1]) k.slab(.05, 1.35, .05, RED, [e * .8, .67, 0]); k.slab(1.7, .05, .05, RED, [0, 1.3, 0]); for (let i = 0; i < 4; i++) k.cyl(.15, .11, .28, RED, [-.57 + i * .38, 1.02, 0], undefined, 9); k.cyl(.1, .1, .5, RED, [1.15, .4, 0], undefined, 9); k.cyl(.03, .04, .12, DARK, [1.15, .7, 0], undefined, 6) }); if (q.side > .8) stand(-d * .2)
  // air for the tyres, tank lids, vent pipes
  if (q.side > .8) k.at([w / 2 + Math.min(1, q.side * .6), 0, d * .22], -PI / 2, () => { k.box(.6, 1.25, .4, '#d9d4c6', [0, .66, 0], undefined, .05); k.dial(.13, WHITE, [0, 1.05, .21]); k.slab(.5, .2, .02, RED, [0, .7, .21]); k.add(new THREE.TorusGeometry(.2, .025, 5, 16), DARK, { p: [.38, .8, 0], r: [0, PI / 2, 0] }); k.slab(.62, .3, .05, '#2f5f9e', [0, 1.5, 0]); s.push({ text: 'AIR', bg: '#2f5f9e', ink: '#ffffff', w: .56, h: .26, p: [w / 2 + Math.min(1, q.side * .6) - .04, 1.5, d * .22], face: -PI / 2 }) })
  for (let i = 0; i < 3; i++) { k.cyl(.42, .42, .03, i % 2 ? '#6f7274' : RED, [w * .28 - i * 1.3, .055, d / 2 + Math.min(front - .8, 1.2)], undefined, 14); k.cyl(.035, .035, 3.8, STEEL, [w / 2 - .5 - i * .3, 1.9, -d / 2 - .35], undefined, 6); k.cyl(.07, .07, .1, STEEL, [w / 2 - .5 - i * .3, 3.82, -d / 2 - .35], undefined, 6) }
  if (own) k.at([own[0], 0, own[1]], 0, () => office(k, own[2], own[3], c, line))
  if (gas) k.at([-w / 2 + 1.4, 0, -d / 2 - (own ? .6 : 1)], 0, () => { for (let i = 0; i < 6; i++) k.cyl(.13, .13, 1.5, '#3f8f56', [i * .32, .8, 0], undefined, 8); k.slab(2.1, .06, .4, STEEL, [.8, 1.35, 0]) })
  // the name on the roof, and a board at the road
  const text = name.toUpperCase(), size = Math.min(w * .82, .34 * text.length + .8), bg = c, ink = q.b === 'B' || q.b === 'S' ? '#24345c' : '#ffffff'; s.push({ text, bg, ink, w: size, h: .6, p: [0, H + .62, d / 2 + .06], face: 0 })
  if (front > 2.2) k.at([w / 2 - .4, 0, d / 2 + front - .9], 0, () => { for (const e of [-.62, .62]) k.slab(.12, 5.2, .12, STEEL, [e, 2.6, 0]); k.slab(1.5, 2.5, .2, WHITE, [0, 4, 0]); k.slab(1.56, .5, .24, c, [0, 5.1, 0]); const rows = gas ? ['CNG'] : ['PETROL', 'DIESEL', 'AIR']; rows.forEach((t, i) => { for (const e of [1, -1]) s.push({ text: t, bg: '#f1eee4', ink: '#24345c', w: 1.3, h: .44, p: [w / 2 - .4, 4.45 - i * .62, d / 2 + front - .9 + e * .115], face: e > 0 ? 0 : PI }) }) })
  // who fills up: they stand beside the islands
  P.forEach((p, i) => { for (const e of [-1, 1]) { const luck = k.rand(), z = p.z + e * 1.75, x = p.x + k.rand(-.6, .6), way = i % 2 ? PI / 2 : -PI / 2; if (luck < .3) lend(k, luck < .16 ? bike() : moped(), [x, .04, z], way, k.pick(['#8d1f26', '#24344f', '#6b7074', '#2f4b43'])); else if (luck < (gas ? .8 : .45)) lend(k, rickshaw(), [x, .04, z + e * .2], way); else if (luck < (gas ? .9 : .66)) lend(k, hatch(), [x, .04, z + e * .3], way, k.pick(['#e8e6e0', '#8b9094', '#7d2028', '#2c456b'])) } })
  flat(k, .01, .01, GLASS, [0, H, 0])
}
