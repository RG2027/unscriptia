import * as THREE from 'three'
import type { Parts, V3 } from '../geo'
import { lathe, type Make } from './marks'
import { rod } from './rod'
import { GROUPS, type Round } from './round'

// How a water tower, a tank and a chimney look: our own design on the real spot (round.ts).
const PI = Math.PI, STEEL = '#8f979b', CONC = '#b9b2a2', DARK = '#33363b', RED = '#b23a2c', WHITE = '#e6e2d6'
/** Steps that wind round a drum, with a rail. from and to: the turn. */
function winding(k: Parts, r: number, y0: number, y1: number, from: number, way = 1) {
  const n = Math.max(6, Math.round((y1 - y0) / .3)), da = Math.min(.55 / r, PI * 1.7 / n); for (let i = 0; i < n; i++) { const a = from + way * i * da, y = y0 + (y1 - y0) * (i + 1) / n; k.at([Math.sin(a) * (r + .42), 0, Math.cos(a) * (r + .42)], a, () => { k.slab(r * da + .1, .05, .8, STEEL, [0, y, 0]); if (i % 3 === 0) k.slab(.04, 1, .04, STEEL, [0, y + .5, .38]); k.slab(r * da * 1.12 + .1, .04, .04, STEEL, [0, y + 1, .38], [0, 0, way * Math.atan2(.3, r * da)]) }) }
}
/** A ladder in its cage, on the side that looks to +z. */
function ladder(k: Parts, r: number, y0: number, y1: number) { for (const x of [-.22, .22]) k.slab(.05, y1 - y0, .05, STEEL, [x, (y0 + y1) / 2, r + .16]); for (let y = y0 + .3; y < y1; y += .45) k.slab(.42, .03, .03, STEEL, [0, y, r + .16]); for (let y = y0 + 2.4; y < y1; y += 1.8) for (const [x, z, t] of [[-.38, .5, 0], [.38, .5, 0], [0, .86, PI / 2]]) k.slab(.03, .05, .72, STEEL, [x, y, r + z], [0, t, 0]) }
/** Streaks under the rim, where water has run down for years. */
function streaks(k: Parts, r: number, top: number, long: number, n: number, c: string) { for (let i = 0; i < n; i++) { const a = k.rand(0, PI * 2), h = long * k.rand(.3, 1); k.at([0, 0, 0], a, () => k.slab(k.rand(.1, .3), h, .02, c, [0, top - h / 2, r + .005])) } }
function water(k: Parts, q: Round) {
  const { r, h } = q, c = k.pick(['#d9d2bd', '#c9d3d3', '#d8c7a4', '#cfcabb', '#b9c9cf']), band = k.pick(['#2f6f9a', '#3f7f6a', '#8a5a3a', '#4a6a8a'])
  if (r > 13) { // a wide one stands on the ground
    k.cyl(r, r, h, c, [0, h / 2, 0], undefined, 40); for (const y of [.5, h * .5, h - .3]) k.cyl(r + .12, r + .12, .35, band, [0, y, 0], undefined, 40); lathe(k, [[r + .25, 0], [r * .7, .9], [0, 1.5]], CONC, [0, h, 0], 40); streaks(k, r, h, h * .6, 18, '#a39b88'); winding(k, r, 0, h, .6); k.cyl(.5, .5, .5, CONC, [0, h + 1.6, 0], undefined, 10); return
  }
  const tank = Math.max(3.4, Math.min(6.5, r * .8)), base = h - tank, n = r < 3.6 ? 6 : r < 7 ? 8 : 12, R = r * .8
  for (let i = 0; i < n; i++) { const a = i / n * PI * 2; k.slab(.5, base, .5, CONC, [Math.sin(a) * R, base / 2, Math.cos(a) * R], [0, a, 0]) } if (r > 6) for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .4; k.slab(.5, base, .5, CONC, [Math.sin(a) * R * .42, base / 2, Math.cos(a) * R * .42], [0, a, 0]) }
  const rings = Math.max(2, Math.round(base / 4.2)); for (let j = 1; j < rings; j++) for (let i = 0; i < n; i++) { const a = (i + .5) / n * PI * 2; k.slab(2 * R * Math.tan(PI / n), .42, .32, CONC, [Math.sin(a) * R * Math.cos(PI / n), base * j / rings, Math.cos(a) * R * Math.cos(PI / n)], [0, a, 0]) }
  lathe(k, [[0, base - .1], [R * .55, base - .1], [R + .3, base + .1], [r, base + tank * .2], [r, h - .1], [r + .18, h], [r + .18, h + .16], [r * .75, h + .7], [r * .3, h + 1.15], [0, h + 1.25]], c, [0, 0, 0], 28); k.cyl(r + .06, r + .06, .5, band, [0, base + tank * .62, 0], undefined, 28); k.cyl(R + .55, R + .55, .16, CONC, [0, base + .06, 0], undefined, 28); streaks(k, r, h - .1, tank * .7, 14, '#a59c86')
  const rim = 20; for (let i = 0; i < rim; i++) { const a = i / rim * PI * 2; k.slab(.05, .9, .05, STEEL, [Math.sin(a) * (r + .1), h + .6, Math.cos(a) * (r + .1)]); k.slab(2 * (r + .1) * Math.tan(PI / rim), .04, .04, STEEL, [Math.sin(a + PI / rim) * (r + .1), h + 1.03, Math.cos(a + PI / rim) * (r + .1)], [0, a + PI / rim, 0]) }
  // the stairs wind round a post in the middle; pipes run beside them
  k.cyl(.22, .22, base, CONC, [0, base / 2, 0], undefined, 8); const st = Math.round(base / .24); for (let i = 0; i < st; i++) { const a = i * .42; k.slab(.34, .06, 1.05, CONC, [Math.sin(a) * .72, i * .24 + .15, Math.cos(a) * .72], [0, a, 0]) } for (const [x, w] of [[1.7, .2], [2.15, .14]]) if (x < R - .5) { k.cyl(w, w, base, '#3f6f8f', [x, base / 2, 0], undefined, 8); k.box(.7, .5, .7, '#2f5f7a', [x, .5, 0], undefined, .06) }
  k.at([0, h + 1.2, 0], 0, () => { k.slab(.9, .1, .9, CONC, [r * .4, -.35, 0]); k.cyl(.03, .04, 2.6, STEEL, [0, 1.2, 0], undefined, 5) }); k.at([R + 2.6, 0, R * .3], -.4, () => { k.slab(3.2, 2.7, 2.6, '#d3c7a6', [0, 1.35, 0]); k.slab(3.6, .16, 3, CONC, [0, 2.78, 0]); k.slab(.9, 2, .06, '#2f5f7a', [-.6, 1, 1.32]); k.slab(1, .8, .05, '#51626c', [.8, 1.6, 1.32]) })
}
function tank(k: Parts, q: Round) {
  const { r, h } = q, c = k.pick(['#dcdcd4', '#cfd3d2', '#dcdcd4', '#c4c8c4']), seg = r > 9 ? 40 : 22; const wall = new THREE.CylinderGeometry(r, r, h, seg, 1, true); k.add(wall, c, { p: [0, h / 2, 0] }, 'solid', .16); k.cyl(r + .5, r + .7, .35, CONC, [0, .17, 0], undefined, seg)
  for (let y = 2.4; y < h - .5; y += 2.4) k.cyl(r + .025, r + .025, .05, '#a8adab', [0, y, 0], undefined, seg); streaks(k, r, h, h * .5, Math.min(16, Math.round(r)), '#b39a84')
  if (r > 11) { // its roof floats on what is inside
    const y = h * k.rand(.62, .9); k.add(new THREE.CylinderGeometry(r - .02, r - .02, h - y, seg, 1, true).scale(-1, 1, 1), '#a9aeac', { p: [0, (h + y) / 2, 0] }); k.cyl(r - .1, r - .1, .1, '#c3c5bf', [0, y, 0], undefined, seg); lathe(k, [[r - .1, .06], [r - .8, .4], [r - 1.6, .4], [r - 1.9, .06]], '#b3b6b1', [0, y, 0], seg); lathe(k, [[r, -.1], [r + .75, -.1], [r + .75, .02], [r, .02]], STEEL, [0, h - .7, 0], seg)
    k.at([0, 0, 0], 2, () => k.slab(.7, .08, Math.hypot(r * .9, h - y), STEEL, [0, (h + y) / 2 + .1, r * .55], [-Math.atan2(h - y, r * .9), 0, 0]))
  } else { lathe(k, [[r + .06, 0], [r + .06, .1], [r * .5, r * .11], [0, r * .17]], c, [0, h, 0], seg); k.cyl(.18, .18, .6, STEEL, [0, h + r * .17 + .2, 0], undefined, 7); for (let i = 0; i < seg; i += 2) { const a = i / seg * PI * 2; k.slab(.04, .9, .04, STEEL, [Math.sin(a) * (r - .1), h + .5, Math.cos(a) * (r - .1)]) } const ring = new THREE.TorusGeometry(r - .1, .025, 4, seg); k.add(ring, STEEL, { p: [0, h + .95, 0], r: [PI / 2, 0, 0] }) }
  if (h > 5) winding(k, r, 0, h, k.rand(0, 6)); else k.at([0, 0, 0], k.rand(0, 6), () => ladder(k, r, 0, h)); k.at([0, 0, 0], k.rand(0, 6), () => { k.cyl(.3, .3, 2.6, '#8a8f8c', [0, .8, r + 1.2], [PI / 2, 0, 0], 9); k.cyl(.42, .42, .16, RED, [0, .8, r + 1.5], [PI / 2, 0, 0], 9); k.box(.5, .8, .5, '#3f7f6a', [0, 1.1, r + 2], undefined, .06) })
}
function chimney(k: Parts, q: Round) {
  const { h } = q, R = q.r || (h > 100 ? 3 + h * .026 : Math.max(1.3, h * .042)), t = R * .62, brick = h < 48 && k.rand() < .6, c = brick ? '#9a5a42' : '#b8b2a6', at = (y: number) => R + (t - R) * Math.pow(y / h, .8), S = 20, N = 12
  lathe(k, [...Array.from({ length: N + 1 }, (_, i): [number, number] => [at(h * i / N), h * i / N]), [t * .74, h], [t * .7, h - 1.6]], c, [0, 0, 0], S); k.cyl(R * 1.25, R * 1.35, h * .035, brick ? '#7f4a38' : CONC, [0, h * .0175, 0], undefined, S)
  for (let i = 0; i < 5; i++) { const y0 = h * (.66 + i * .064), y1 = y0 + h * .064; lathe(k, [[at(y0) + .03, y0], [at(y1) + .03, y1]], i % 2 ? WHITE : RED, [0, 0, 0], S, 0, .06) } for (const y of [h * .33, h * .62, h * .97]) { const r = at(y); lathe(k, [[r, 0], [r + .95, 0], [r + .95, .1], [r, .1]], STEEL, [0, y, 0], S); for (let i = 0; i < S; i++) { const a = i / S * PI * 2; k.slab(.04, 1, .04, STEEL, [Math.sin(a) * (r + .9), y + .55, Math.cos(a) * (r + .9)]) } k.add(new THREE.TorusGeometry(r + .9, .03, 4, S), STEEL, { p: [0, y + 1.05, 0], r: [PI / 2, 0, 0] }); for (const a of [0, PI / 2, PI, PI * 1.5]) k.ball(.16, '#ff4a3c', [Math.sin(a) * (r + .95), y + 1.2, Math.cos(a) * (r + .95)], undefined, 'glow', 6) }
  const n = Math.ceil(h / 6); for (let i = 0; i < n; i++) { const y0 = i * h / n, y1 = (i + 1) * h / n; ladder(k, at((y0 + y1) / 2) + .04, y0 + (i ? 0 : .3), y1) } streaks(k, t + .04, h - .2, h * .1, 8, DARK)
}
function silo(k: Parts, { r, h }: Round) { k.cyl(r, r, h * .72, '#c4c8c4', [0, h * .6, 0], undefined, 18); lathe(k, [[r, 0], [.4, h * .16], [0, h * .16]], '#b4b8b4', [0, h * .96, 0], 18); lathe(k, [[.4, 0], [r, h * .14]], '#b4b8b4', [0, h * .1, 0], 18); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; k.slab(.24, h * .4, .24, STEEL, [Math.sin(a) * r * .95, h * .2, Math.cos(a) * r * .95]) } for (let y = h * .3; y < h * .95; y += 1.2) k.cyl(r + .03, r + .03, .05, '#a3a8a5', [0, y, 0], undefined, 18); ladder(k, r, 0, h) }
/** A mast of steel in red and white, with dishes and drums near its top. */
function lattice(k: Parts, q: Round) {
  const { h } = q, big = h > 150, B = big ? Math.max(9, q.r * .8) : 1.2 + h * .035, top = big ? 1.1 : .45, at = (y: number) => top + (B - top) * Math.pow(1 - y / h, big ? 1.7 : 1.15), t = big ? .55 : .13, Y = [0]; while (Y[Y.length - 1] < h - 1) { const y = Y[Y.length - 1]; Y.push(Math.min(h, y + Math.max(at(y) * (big ? 1.5 : 1.8), big ? 4.5 : 1.7))) }
  const C = (y: number, i: number): V3 => { const w = at(y), a = [[1, 1], [-1, 1], [-1, -1], [1, -1]][i % 4]; return [a[0] * w, y, a[1] * w] }
  for (let j = 1; j < Y.length; j++) { const a = Y[j - 1], b = Y[j], c = Math.floor(a / h * 7) % 2 ? '#e6e2d6' : '#b8402e', s = t * (.5 + .5 * at(a) / B); for (let i = 0; i < 4; i++) { rod(k, C(a, i), C(b, i), s * 1.2, c); rod(k, C(b, i), C(b, i + 1), s * .7, c); rod(k, C(a, i), C(b, i + 1), s * .6, c); rod(k, C(a, i + 1), C(b, i), s * .6, c) } }
  for (let i = 0; i < 4; i++) { const c = C(0, i); k.slab(big ? 3 : 1, big ? 1.6 : .8, big ? 3 : 1, CONC, [c[0], .3, c[2]]) } for (const f of big ? [.45, .72, .9] : [.8]) { const y = h * f, w = at(y) + (big ? 1.6 : .8); k.slab(w * 2, .14, w * 2, STEEL, [0, y, 0]); for (const e of [-1, 1]) { k.slab(w * 2, .06, .06, STEEL, [0, y + 1.1, e * w]); k.slab(.06, .06, w * 2, STEEL, [e * w, y + 1.1, 0]) } }
  for (let i = 0; i < (big ? 14 : 8); i++) { const y = h * (big ? .42 + i * .035 : .62 + i * .04), a = i * 2.4, w = at(y) + .4; if (i % 3) k.slab(big ? .7 : .28, big ? 3 : 1.5, big ? .4 : .14, '#e6e2d6', [Math.sin(a) * w, y, Math.cos(a) * w], [0, a, 0]); else k.at([Math.sin(a) * w, y, Math.cos(a) * w], a, () => k.cyl(big ? 1.5 : .6, big ? 1.5 : .6, big ? .9 : .4, '#d8d4c8', [0, 0, .2], [PI / 2, 0, 0], 14)) }
  k.cyl(.05, big ? .35 : .09, big ? 16 : 4, '#e6e2d6', [0, h + (big ? 8 : 2), 0], undefined, 6); for (const f of [.5, 1]) k.ball(big ? .7 : .2, '#ff4a3c', [0, f === 1 ? h + (big ? 16 : 4) : h * f, 0], undefined, 'glow', 6); k.at([at(0) + (big ? 9 : 3), 0, 0], PI / 2, () => { const s = big ? 2.4 : 1; k.slab(4 * s, 3 * s, 3 * s, '#d3c7a6', [0, 1.5 * s, 0]); k.slab(4.3 * s, .2, 3.3 * s, CONC, [0, 3.1 * s, 0]); k.slab(1, 2.1, .08, '#2f5f7a', [-1, 1.05, 1.52 * s]); k.slab(1.1, .9, .06, '#51626c', [1, 1.7, 1.52 * s]) })
}
export const round: Make = (k, _, n = 0) => { const g = GROUPS[n]; if (g) for (const q of g.all) k.at([q.x - g.x, 0, q.z - g.z], q.kind === 0 ? k.rand(0, 6) : 0, () => [water, tank, chimney, silo, lattice][q.kind](k, q)) }
