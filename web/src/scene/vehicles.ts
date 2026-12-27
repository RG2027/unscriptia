import * as THREE from 'three'
import { Parts, uNight } from './geo'
import { share } from './light'

const GLASS = '#3f5560', CREAM = '#f3e8d2', DARK = '#26282e'
function wheels(k: Parts, w: number, zs: number[], r = .32) { for (const z of zs) for (const s of [-1, 1]) { k.cyl(r, r, .22, '#25262a', [s * (w / 2 - .06), r, z], [0, 0, Math.PI / 2], 20); k.cyl(r * .5, r * .5, .24, '#b9b4a8', [s * (w / 2 - .05), r, z], [0, 0, Math.PI / 2], 14) } }
function lights(k: Parts, w: number, l: number, y: number) { for (const s of [-1, 1]) { k.ball(.12, '#fff0c8', [s * w * .34, y, l / 2], [1, 1, .4], 'glow', 7); k.slab(.24, .12, .05, '#ff5a3c', [s * w * .36, y, -l / 2 - .01], undefined, 'glow') } }

type P3 = [number, number, number]
/** One smooth skin over rings of points. */
function skin(k: Parts, rings: THREE.Vector3[][], color: string, shade = .12, to: 'solid' | 'glow' = 'solid') {
  const n = rings[0].length, g = new THREE.BufferGeometry(), t: number[] = []; g.setAttribute('position', new THREE.Float32BufferAttribute(rings.flat().flatMap(p => [p.x, p.y, p.z]), 3))
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n; t.push(a, b, c, b, d, c) } g.setIndex(t); g.computeVertexNormals(); k.add(g, color, {}, to, shade)
}
/** A soft limb along a path of (x, y, z, radius): sleeves, legs, bars. `flat` presses it along z. */
export function limb(k: Parts, path: [number, number, number, number][], color: string, seg = 7, flat = 1) {
  const ps = path.map(q => new THREE.Vector3(q[0], q[1], q[2])), rings: THREE.Vector3[][] = [], up = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3()
  ps.forEach((p, i) => { up.copy(ps[Math.min(i + 1, ps.length - 1)]).sub(ps[Math.max(i - 1, 0)]).normalize(); a.set(1, 0, 0).addScaledVector(up, -up.x).normalize(); b.crossVectors(a, up); const r = path[i][3], ring = (q: number, o: number) => rings.push(Array.from({ length: seg }, (_, j) => { const w = j / seg * Math.PI * 2; return p.clone().addScaledVector(up, o).addScaledVector(a, Math.sin(w) * q).addScaledVector(b, Math.cos(w) * q * flat) })); if (!i) ring(.001, -r * .35); ring(r, 0); if (i === ps.length - 1) ring(.001, r * .35) }); skin(k, rings, color, .1)
}
/** A driver or rider of about 700 triangles, at `at` (the point he sits on), looking along +z. `hand` and `foot` are where his right side reaches; the left is its mirror. */
function sitter(k: Parts, at: P3, o: { top: string; low: string; skin: string; hand: P3; foot: P3; lean?: number; helmet?: string; long?: boolean; /** Only his arms and legs: what he sees of himself. */ limbs?: boolean }) {
  k.at(at, 0, () => {
    const L = o.lean ?? 0, z = (y: number) => y * L, oval = (y: number, w: number, d: number, dz = 0) => Array.from({ length: 12 }, (_, j) => { const a = j / 12 * Math.PI * 2; return new THREE.Vector3(Math.sin(a) * w, y, z(y) + dz + Math.cos(a) * d) })
    if (!o.limbs) { skin(k, [oval(-.06, .1, .08), oval(-.04, .165, .125), oval(.06, .17, .13), oval(.2, .165, .12), oval(.34, .182, .122), oval(.44, .185, .105), oval(.485, .165, .085), oval(.515, .11, .066), oval(.54, .062, .056)], o.top)
    const hy = .69, hz = z(.6) + .015; limb(k, [[0, .5, z(.5), .054], [0, .6, hz - .01, .05]], o.skin); k.ball(1, o.skin, [0, hy, hz], [.074, .115, .092], 'solid', 12); k.add(new THREE.ConeGeometry(.014, .036, 4), o.skin, { p: [0, hy - .012, hz + .098], r: [-.25, 0, 0] })
    for (const s of [-1, 1]) { k.add(new THREE.PlaneGeometry(.02, .009), '#17110f', { p: [s * .031, hy + .012, hz + .0895], r: [-.05, s * .32, 0] }, 'solid', 0); k.add(new THREE.PlaneGeometry(.03, .006), '#17110f', { p: [s * .032, hy + .03, hz + .09], r: [-.2, s * .32, 0] }, 'solid', 0) } k.add(new THREE.PlaneGeometry(.046, .011), '#1a1514', { p: [0, hy - .042, hz + .0905], r: [.2, 0, 0] }, 'solid', 0)
    if (o.helmet) { k.add(new THREE.SphereGeometry(1, 14, 9, 0, Math.PI * 2, 0, 1.95), o.helmet, { p: [0, hy + .035, hz - .012], s: [.115, .125, .132], r: [-.32, 0, 0] }); k.add(new THREE.SphereGeometry(1, 10, 4, Math.PI * 1.18, Math.PI * .64, 1.25, .5).rotateY(-Math.PI), GLASS, { p: [0, hy + .03, hz - .004], s: [.118, .128, .137] }) } else k.add(new THREE.SphereGeometry(1, 12, 7, 0, Math.PI * 2, 0, 1.72), '#1a1514', { p: [0, hy + .018, hz - .008], s: [.081, .115, .1], r: [-.42, 0, 0] }) }
    for (const s of [-1, 1]) {
      const S: P3 = [s * .19, .455, z(.45)], H: P3 = [s * o.hand[0], o.hand[1], o.hand[2]], E: P3 = [(S[0] + H[0]) / 2 + s * .055, (S[1] + H[1]) / 2 - .085, (S[2] + H[2]) / 2 - .03], m = (a: P3, b: P3, t: number, r: number): [number, number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, r]
      if (o.long) limb(k, [m(S, E, -.05, .05), m(S, E, .3, .056), m(S, E, 1, .047), m(E, H, .5, .04), m(E, H, .86, .035)], o.top); else { limb(k, [m(S, E, -.05, .05), m(S, E, .3, .056), m(S, E, .85, .054)], o.top); limb(k, [m(S, E, .75, .042), m(S, E, 1, .041), m(E, H, .45, .038), m(E, H, .9, .027)], o.skin) } limb(k, [m(E, H, .86, .026), m(E, H, 1, .036), m(E, H, 1.16, .028)], o.skin, 6, .7)
      const F: P3 = [s * o.foot[0], o.foot[1], o.foot[2]], hip: P3 = [s * .085, .0, .0], dy = F[1] + .07, dz = F[2] - .05, d = Math.min(.83, Math.hypot(dy, dz)), up = Math.sqrt(Math.max(0, .43 * .43 - d * d / 4)), K: P3 = [s * (.09 + o.foot[0]) / 2, dy / 2 + dz / d * up, dz / 2 - dy / d * up]; limb(k, [m(hip, K, 0, .09), m(hip, K, .5, .08), m(hip, K, 1, .062), m(K, [F[0], dy, dz], .5, .058), m(K, [F[0], dy, dz], 1, .05)], o.low, 8); limb(k, [[F[0], F[1] + .035, F[2] - .06, .034], [F[0], F[1] + .04, F[2] + .02, .042], [F[0], F[1] + .025, F[2] + .13, .034]], '#1f1a18', 7)
    }
  })
}
/** A driver in khaki with his hands at the wheel. */
export const driver = (k: Parts, at: P3) => sitter(k, at, { top: '#a88d5f', low: '#5a5144', skin: '#8d5834', hand: [.2, .3, .5], foot: [.13, -.5, .5], lean: .02 })
/** A pilot in a white shirt, one hand on the side stick. */
export const pilot = (k: Parts, at: P3) => sitter(k, at, { top: '#eef0f2', low: '#1f2530', skin: '#8d5834', hand: [.3, .2, .42], foot: [.13, -.4, .6], lean: .02 })
/** The body of a car from slices across it: (z, half width, lower edge, upper edge). It grows narrower above the belt line. */
const slices = (list: [number, number, number, number][], belt = 9, seg = 18, soft = .42) => list.map(([z, w, y0, y1]) => Array.from({ length: seg }, (_, j) => { const a = (j + .5) / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), y = (y0 + y1) / 2 + Math.sign(c) * Math.abs(c) ** soft * (y1 - y0) / 2; return new THREE.Vector3(-Math.sign(s) * Math.abs(s) ** soft * w * (1 - Math.max(0, y - belt) * .3), y, z) }))
function saloon(k: Parts, o: { body: string; roof: string; low: [number, number, number, number][]; glass: [number, number, number, number][]; top: [number, number, number, number][]; belt: number; a: [P3, P3]; b: [P3, P3]; c: [P3, P3]; axles: [number, number]; r: number; doors: number[] }) {
  const N = '#1b1c20', C = '#c9c6bd', cap = (q: [number, number, number, number][]) => { const a = q[0], b = q[q.length - 1], m = (r: typeof a, z: number): typeof a => [r[0] + z, r[1] * .5, r[2] + (r[3] - r[2]) * .3, r[3] - (r[3] - r[2]) * .3]; return [m(a, -.025), ...q, m(b, .025)] }
  skin(k, slices(cap(o.low)), o.body); skin(k, slices(cap(o.glass.map(q => [q[0], q[1], q[2], q[3] > 1.2 ? q[3] - .025 : q[3]])), o.belt, 14, .35), GLASS, 0); skin(k, slices(cap(o.top), o.belt, 14, .4), o.roof, .04)
  for (const s of [-1, 1]) { for (const [q, w, c] of [[o.a, .03, o.roof], [o.b, .032, N], [o.c, .055, o.roof]] as const) rod(k, [s * q[0][0], q[0][1], q[0][2]], [s * q[1][0], q[1][1], q[1][2]], w, w * .85, c, 6)
    const W = Math.max(...o.low.map(q => q[1])); for (const z of o.axles) { k.cyl(o.r + .055, o.r + .055, .05, N, [s * (W - .02), o.r + .015, z], [0, 0, Math.PI / 2], 14); const R: P3 = [0, 0, Math.PI / 2], x = s * (W - .1); k.cyl(o.r, o.r, .2, '#1c1d20', [x, o.r, z], R, 16); k.cyl(o.r * .66, o.r * .66, .204, '#4a4c50', [x, o.r, z], R, 10); for (let i = 0; i < 5; i++) k.slab(.02, o.r * 1.18, .045, '#b9b8b0', [x + s * .1, o.r, z], [i * Math.PI / 5, 0, 0]); k.cyl(.05, .05, .21, '#b9b8b0', [x + s * .004, o.r, z], R, 6) }
    for (const z of o.doors) k.slab(.012, o.belt - .42, .01, N, [s * (W + .001), (o.belt + .4) / 2, z]); for (const z of o.doors.slice(0, -1)) k.slab(.025, .028, .15, C, [s * (W + .006), o.belt - .13, z - .13]); k.slab(.016, .022, o.a[0][2] - o.c[0][2], N, [s * W * .955, o.belt + .015, (o.a[0][2] + o.c[0][2]) / 2]); k.box(.17, .11, .09, o.body, [s * (W + .07), o.belt + .08, o.a[0][2] - .22], undefined, .04); k.slab(.13, .085, .01, '#b9c8ce', [s * (W + .07), o.belt + .08, o.a[0][2] - .27]) }
}
/** The black and yellow taxi: the round old saloon with its rack. */
export function taxi() {
  const k = new Parts(1), B = '#23242a', Y = '#f2b632', C = '#c9c6bd', N = '#1b1c20'
  saloon(k, { body: B, roof: Y, belt: .9, r: .3, axles: [1.2, -1.15], doors: [.72, -.12, -.98], low: [[-1.92, .66, .42, .8], [-1.82, .74, .34, .88], [-1.2, .78, .3, .92], [0, .79, .28, .91], [.9, .78, .29, .9], [1.7, .75, .33, .86], [1.88, .68, .42, .78]], glass: [[-1.2, .68, .86, .95], [-.92, .68, .86, 1.36], [-.3, .69, .86, 1.41], [.35, .68, .86, 1.37], [.78, .66, .86, .95]], top: [[-1.0, .66, 1.33, 1.41], [-.7, .69, 1.35, 1.46], [.1, .69, 1.35, 1.465], [.42, .66, 1.32, 1.4]], a: [[.69, .9, .8], [.6, 1.36, .42]], b: [[.7, .9, -.14], [.62, 1.37, -.14]], c: [[.69, .9, -1.16], [.6, 1.36, -.92]] })
  for (const s of [-1, 1]) { k.slab(.012, .07, 3.3, Y, [s * .793, .74, -.05]); k.slab(.03, .05, 1.5, C, [s * .5, 1.53, -.25]); for (const z of [-.9, .4]) k.slab(.03, .07, .03, C, [s * .5, 1.5, z]); k.cyl(.125, .125, .05, C, [s * .54, .68, 1.88], [Math.PI / 2, 0, 0], 16); k.ball(.11, '#fff0c8', [s * .54, .68, 1.9], [1, 1, .4], 'glow', 10); k.slab(.13, .15, .03, '#ff5a3c', [s * .58, .68, -1.95], undefined, 'glow') } for (const z of [-.8, -.25, .3]) k.slab(1.0, .025, .03, C, [0, 1.56, z])
  k.slab(.78, .2, .03, C, [0, .67, 1.91]); for (let i = 0; i < 5; i++) k.slab(.74, .012, .012, N, [0, .59 + i * .04, 1.93]); for (const z of [1.95, -1.97]) k.box(1.5, .1, .09, C, [0, .47, z], undefined, .035); plate(k, .58, 1.96, true); k.at([0, 0, 0], Math.PI, () => plate(k, .58, 2.0, true)); k.box(.42, .13, .16, '#ffe9a8', [0, 1.53, .3], undefined, .04, 'glow'); return k
}
/** A small saloon of today. It is painted white: every car of the road gets its own colour. */
export function car() {
  const k = new Parts(2), W = '#ffffff', N = '#1b1c20'
  saloon(k, { body: W, roof: W, belt: .94, r: .3, axles: [1.22, -1.2], doors: [.74, -.18, -1.02], low: [[-1.95, .68, .46, .84], [-1.86, .79, .34, .97], [-1.3, .84, .27, 1.0], [-.2, .85, .24, .97], [.8, .85, .25, .95], [1.4, .83, .28, .88], [1.78, .76, .32, .77], [1.93, .62, .4, .66]], glass: [[-1.72, .7, .9, 1.0], [-1.25, .71, .9, 1.35], [-.7, .72, .9, 1.46], [-.05, .72, .9, 1.47], [.4, .71, .9, 1.35], [1.08, .68, .86, .96]], top: [[-1.3, .68, 1.31, 1.4], [-.95, .71, 1.38, 1.475], [-.3, .72, 1.42, 1.51], [.16, .7, 1.39, 1.475], [.38, .67, 1.33, 1.4]], a: [[.7, .94, 1.0], [.6, 1.38, .36]], b: [[.735, .94, -.2], [.615, 1.42, -.24]], c: [[.71, .96, -1.6], [.6, 1.38, -1.12]] })
  k.slab(.9, .09, .03, N, [0, .62, 1.93]); k.slab(.82, .012, .04, '#c9c6bd', [0, .625, 1.935]); k.box(1.16, .16, .05, N, [0, .42, 1.915], undefined, .02); k.box(1.3, .14, .05, N, [0, .42, -1.955], undefined, .02); plate(k, .5, 1.955); k.at([0, 0, 0], Math.PI, () => plate(k, .66, 1.985))
  for (const s of [-1, 1]) { k.box(.32, .13, .26, '#fff0c8', [s * .585, .685, 1.78], [.28, s * .42, 0], .045, 'glow'); bulb(k); k.box(.17, .2, .16, '#ff5a3c', [s * .68, .8, -1.88], [0, s * .4, 0], .04, 'glow'); k.slab(.012, .36, .012, '#0f1013', [s * .3, 1.04, .93], [-.95, 0, s * 1.1]); k.slab(.02, .06, 1.9, N, [s * .845, .33, 0]) } return k
}
/** The red double-decker bus. */
export function bus() {
  const k = new Parts(3), R = '#c23a2c'; k.box(2.35, 3.7, 8.6, R, [0, 2.2, 0], undefined, .22); k.slab(2.4, .22, 8.5, CREAM, [0, 2.3, 0]); k.box(2.38, .16, 8.4, CREAM, [0, 4.05, 0], undefined, .06)
  for (const y of [1.62, 3.2]) for (const s of [-1, 1]) for (let i = 0; i < 7; i++) if (!(y < 2 && s < 0 && i === 6)) k.slab(.05, .78, .98, i % 3 ? '#ffe0ac' : GLASS, [s * 1.18, y, -3.6 + i * 1.16], undefined, i % 3 ? 'glow' : 'solid')
  for (const y of [1.6, 3.2]) { k.slab(2.05, .95, .05, GLASS, [0, y, 4.31]); k.slab(1.7, .7, .05, GLASS, [0, y, -4.31]) } k.slab(1.6, .3, .06, '#ffd98a', [0, 2.42, 4.33], undefined, 'glow'); k.slab(.05, 1.8, .95, DARK, [-1.18, 1.2, 3.36]); k.box(2.4, .2, .2, '#c9c6bd', [0, .5, 4.3], undefined, .05)
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) if (i % 2) { k.ball(.13, ['#8d5834', '#a2683f'][i % 2], [s * .9, 1.62, -3.4 + i * 1.16], undefined, 'solid', 7) }
  wheels(k, 2.4, [2.7, -2.5], .46); lights(k, 2.3, 8.62, .78); return k
}
/** The black and yellow three-wheeler of Mumbai: open sides, a cloth roof, the driver in khaki. */
export function rickshaw(inside = false) {
  const k = new Parts(4), Y = '#e9ac1c', N = '#2b2c31'; k.hull([[-1.24, .34], [.8, .34], [1.16, .52], [1.08, 1.02], [.95, 1.03], [.78, .5], [-.12, .47], [-.22, .78], [-1.32, .84]], 1.26, N, .05); k.hull([[-1.34, .8], [-1.37, 1.56], [-1.14, 1.8], [.62, 1.8], [.86, 1.66], [.82, 1.6], [.58, 1.71], [-1.08, 1.71], [-1.25, 1.52], [-1.22, .8]], 1.3, Y, .03)
  k.slab(.02, .13, 1.06, Y, [.635, .66, -.72]); k.slab(.02, .13, 1.06, Y, [-.635, .66, -.72]); if (!inside) k.slab(1.04, .56, .025, GLASS, [0, 1.34, .92], [-.2, 0, 0]); k.slab(1.2, .05, .04, N, [0, 1.06, .99]); for (const s of [-1, 1]) { k.slab(.04, .66, .04, N, [s * .57, 1.34, .92], [-.2, 0, 0]); k.slab(.035, .95, .035, N, [s * .6, 1.24, -.18]); k.slab(.05, .03, .95, N, [s * .6, .98, -.7]); k.box(.03, .1, .07, N, [s * .72, 1.24, .95], undefined, .012); k.slab(.6, .42, .02, '#8b8f92', [0, 1.36, -1.365]) }
  k.box(1.04, .14, .44, '#5a2f2c', [0, .86, -.62], undefined, .05); k.box(1.04, .5, .12, '#5a2f2c', [0, 1.12, -1.02], [-.12, 0, 0], .05); k.box(.5, .12, .3, '#2a2523', [0, .74, .1], undefined, .04); k.slab(.6, .05, .05, '#5a5c60', [0, 1, .72]); k.slab(.44, .12, .02, '#efc53a', [0, .5, -1.35]); k.slab(.3, .1, .02, '#efc53a', [0, .62, 1.17])
  sitter(k, [0, .86, .06], { top: '#a88d5f', low: '#5a5144', skin: '#7d4c2e', hand: [.2, .2, .55], foot: [.15, -.37, .46], lean: .04 })
  k.box(.2, .1, .5, N, [0, .5, 1.12], [-.2, 0, 0], .04); k.cyl(.22, .22, .1, '#1c1d20', [0, .22, 1.06], [0, 0, Math.PI / 2], 16); k.cyl(.12, .12, .105, '#a8a59b', [0, .22, 1.06], [0, 0, Math.PI / 2], 10); k.box(.15, .05, .4, N, [0, .455, 1.08], [.1, 0, 0], .02); wheels(k, 1.26, [-.78], .22); k.ball(.1, '#fff0c8', [0, .84, 1.13], [1, 1, .5], 'glow', 9); for (const s of [-1, 1]) k.slab(.12, .1, .03, '#ff5a3c', [s * .5, .68, -1.34], undefined, 'glow'); return k
}
/** A scooter for the family with somebody on it. The paint is white: every scooter gets its own colour. */
export function scooter(who: 'whole' | 'limbs' = 'whole') {
  const k = new Parts(5), W = '#ffffff', N = '#1b1c20', R: P3 = [0, 0, Math.PI / 2]; for (const z of [.62, -.6]) { k.cyl(.235, .235, .085, '#1c1d20', [0, .235, z], R, 18); k.cyl(.14, .14, .09, '#a8a59b', [0, .235, z], R, 12); k.cyl(.05, .05, .13, '#5a5c60', [0, .235, z], R, 8) }
  skin(k, slices([[-.86, .05, .56, .66], [-.8, .12, .5, .72], [-.55, .165, .4, .76], [-.25, .16, .36, .74], [-.08, .12, .34, .7], [-.03, .06, .4, .6]], 9, 12, .6), W); skin(k, slices([[-.8, .06, .74, .78], [-.72, .12, .71, .81], [-.4, .145, .71, .82], [-.1, .12, .69, .79], [-.02, .05, .7, .75]], 9, 10, .6), '#26282e'); k.box(.32, .06, .5, N, [0, .32, .13], undefined, .02)
  const shield = (y: number, z: number, w: number): THREE.Vector3[] => Array.from({ length: 10 }, (_, j) => { const a = j / 10 * Math.PI * 2; return new THREE.Vector3(Math.sin(a) * w, y, z + (Math.cos(a) > 0 ? .075 : .02) * Math.cos(a) - Math.abs(Math.sin(a)) * .05) }); skin(k, [shield(.3, .4, .05), shield(.32, .4, .17), shield(.5, .43, .205), shield(.72, .38, .19), shield(.86, .33, .12), shield(.9, .32, .04)], W)
  k.add(new THREE.CylinderGeometry(.265, .265, .12, 12, 1, true, -.5, 2.2).rotateZ(Math.PI / 2).rotateX(-1.3), W, { p: [0, .235, .62] }); for (const s of [-1, 1]) { rod(k, [s * .065, .25, .62], [s * .05, .62, .46], .018, .018, '#8b8f92', 5); limb(k, [[s * .06, .93, .33, .02], [s * .2, .97, .31, .017], [s * .33, .97, .25, .019]], N, 6); rod(k, [s * .2, .97, .31], [s * .26, 1.14, .3], .007, .007, N, 4); k.box(.1, .07, .02, N, [s * .27, 1.17, .3], undefined, .015); k.ball(.026, '#f0912c', [s * .15, .74, .43], undefined, 'solid', 6) }
  skin(k, slices([[.24, .06, .9, .98], [.3, .11, .86, 1.0], [.38, .09, .87, .98], [.42, .05, .89, .96]], 9, 10, .7), W); k.ball(.066, '#fff0c8', [0, .93, .4], [1.1, .8, .5], 'glow', 9); k.box(.14, .07, .04, '#ff5a3c', [0, .64, -.86], undefined, .015, 'glow'); k.slab(.2, .1, .01, '#f0ede2', [0, .47, -.85], [.2, 0, 0]); limb(k, [[-.15, .24, -.25, .03], [-.16, .25, -.6, .045], [-.16, .28, -.84, .04]], '#5a5c60', 7); k.slab(.07, .02, .2, N, [0, .47, -.75], [.5, 0, 0])
  sitter(k, [0, .87, -.3], { top: '#dfe4ea', low: '#3a4456', skin: '#8d5834', hand: [.29, .11, .53], foot: [.1, -.52, .46], lean: .08, helmet: '#2b2c31', long: true, limbs: who === 'limbs' }); return k
}
// --- small helpers shared by trains, trucks and vans ---
const FONT: Record<string, string> = { A: '010 101 111 101 101', B: '110 101 110 101 110', C: '011 100 100 100 011', D: '110 101 101 101 110', E: '111 100 110 100 111', F: '111 100 110 100 100', G: '011 100 101 101 011', H: '101 101 111 101 101', I: '111 010 010 010 111', J: '001 001 001 101 010', K: '101 101 110 101 101', L: '100 100 100 100 111', M: '10001 11011 10101 10001 10001', N: '1001 1101 1011 1001 1001', O: '111 101 101 101 111', P: '111 101 111 100 100', R: '110 101 110 101 101', S: '011 100 010 001 110', T: '111 010 010 010 010', U: '101 101 101 101 111', V: '101 101 101 101 010', W: '10001 10101 10101 10101 01010', Y: '101 101 010 010 010', 0: '111 101 101 101 111', 1: '010 110 010 010 111', 2: '110 001 010 100 111', 4: '101 101 111 001 001', 7: '111 001 010 010 010', ' ': '00 00 00 00 00' }
/** Hand-painted letters, or the dots of a glowing board: flat strips that look along +z, centred on x, y. Turn them with k.at(). */
export function words(k: Parts, text: string, x: number, y: number, z: number, px: number, color: string, glow = false) {
  const rows = [...text].map(q => (FONT[q] ?? FONT[' ']).split(' ')), wide = rows.reduce((n, r) => n + r[0].length + 1, -1); let at = x - wide * px / 2
  for (const r of rows) { r.forEach((bits, j) => { for (const m of bits.matchAll(/1+/g)) { const w = m[0].length * px; k.add(new THREE.PlaneGeometry(w, px * (glow ? .8 : 1.02)), color, { p: [at + m.index! * px + w / 2, y + (2 - j) * px, z] }, glow ? 'glow' : 'solid', 0); if (glow) bulb(k) } }); at += (r[0].length + 1) * px }
}
/** The last glowing part is a lamp and not a pane: it keeps its colour by day. */
export function bulb(k: Parts) { const a = k.glow[k.glow.length - 1].attributes.color.array as Float32Array; for (let i = 0; i < a.length; i++) a[i] += 4 }
/** An Indian number plate. It looks along +z. */
export function plate(k: Parts, y: number, z: number, yellow = false) { k.slab(.52, .13, .016, yellow ? '#efc53a' : '#f0ede2', [0, y, z]); words(k, 'MH02 ' + (yellow ? 'B 4172' : 'C 2704'), 0, y, z + .012, .0115, '#17181c') }
const UP = new THREE.Vector3(0, 1, 0)
/** A round bar from one point to another. */
export function rod(k: Parts, a: P3, b: P3, r0: number, r1: number, color: string, seg = 5) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), g = new THREE.CylinderGeometry(r1, r0, d.length(), seg, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); k.add(g, color, { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] }, 'solid', .1) }
const SHIRTS = ['#c8432f', '#e8ae3c', '#2f7f94', '#f3e8d2', '#5f8f56', '#d9698a', '#a9cbd2', '#e9e4d8', '#55688c'], SKIN = ['#8d5834', '#a2683f', '#b5794c', '#7a4a2c']
/** A passenger of about 400 triangles for the older coach. He looks along +z before the turn. */
export function rider(k: Parts, at: P3, turn: number, pose: 'stand' | 'hold' | 'sit' | 'lean') {
  const top = k.pick(SHIRTS), low = k.pick(['#2f3448', '#4a4648', '#8a6a4a', '#33506b', '#26282e']), tone = k.pick(SKIN), hair = '#1a1514', arm = k.rand() < .5 ? 1 : -1, d = pose === 'sit' ? -.4 : 0
  k.at(at, turn, () => {
    const oval = (y: number, w: number, z: number) => Array.from({ length: 9 }, (_, j) => { const a = j / 9 * Math.PI * 2; return new THREE.Vector3(Math.sin(a) * w, y + d, Math.cos(a) * z) }); skin(k, [oval(.8, .13, .09), oval(.79, .175, .13), oval(1, .165, .118), oval(1.28, .182, .12), oval(1.39, .175, .09), oval(1.45, .06, .055)], top); limb(k, [[0, 1.42 + d, 0, .052], [0, 1.5 + d, 0, .05]], tone, 6)
    k.ball(1, tone, [0, 1.58 + d, .005], [.073, .118, .092], 'solid', 8); k.add(new THREE.SphereGeometry(1, 8, 5, 0, Math.PI * 2, 0, 1.72), hair, { p: [0, 1.6 + d, -.008], r: [-.4, 0, 0], s: [.082, .115, .102] }); k.add(new THREE.ConeGeometry(.015, .038, 4), tone, { p: [0, 1.57 + d, .1] })
    for (const s of [-1, 1]) { if (pose === 'sit') limb(k, [[s * .085, .47, 0, .085], [s * .1, .47, .4, .062], [s * .1, .3, .43, .058], [s * .1, .08, .4, .05]], low, 6); else limb(k, [[s * .085, .84, 0, .088], [s * .088, .47, .01, .062], [s * .09, .08, 0, .054]], low, 6); limb(k, [[s * .095, .04, pose === 'sit' ? .37 : -.05, .035], [s * .1, .03, pose === 'sit' ? .54 : .13, .034]], '#2a2523', 6)
      const up = (pose === 'hold' || pose === 'lean') && s === arm, E: P3 = up ? [s * .27, pose === 'hold' ? 1.6 : 1.2, .12] : [s * .225, 1.12 + d, -.01], H: P3 = up ? [s * .22, pose === 'hold' ? 1.88 : 1.24, pose === 'hold' ? .16 : .36] : pose === 'sit' ? [s * .1, .58, .26] : [s * .24, .83, .06]; limb(k, [[s * .185, 1.385 + d, 0, .055], [...E, .046]], top, 6); limb(k, [[...E, .04], [...H, .03]], tone, 5) }
  })
}
type Body = { L: number; X: number; floor: number; foot: number; roof: number; doors: number[]; dw: number; dh: number; wins: number[]; ww: number; wy: [number, number]; skin: string; band: string; by: [number, number]; trim: string; ty: [number, number]; bay: number[]; full: number; /** Only the shell: the inside is built elsewhere (inside/coach.ts). */ bare?: boolean }
/** A coach made of wall pieces round open doorways: one looks right through it. The doors of a Mumbai local stay open all day. */
export function carriage(k: Parts, o: Body, end: 0 | 1 | -1) {
  const { L, X, floor, foot, roof, dw, dh } = o, T = .07, wx = X - T / 2, IN = '#d9d8ca', STEEL = '#c3c4c0', D = '#25262c', H = L / 2, cab = end ? end * (H - 1.95) : 0
  // floor, ceiling, roof
  k.slab(X * 2 - .04, .1, L - .04, '#6d6f6c', [0, floor - .05, 0]); k.slab(X * 2 - .1, .04, L - .06, '#e6e4d8', [0, roof - .02, 0]); k.box(X * 2, .34, L, o.skin, [0, roof + .13, 0], undefined, .15); k.box(X * 1.72, .2, L - .2, '#a9aaa6', [0, roof + .28, 0], undefined, .09)
  // side walls, cut at the doorways and at the windows
  const cuts = [-H, ...o.doors.flatMap(z => [z - dw / 2, z + dw / 2]), H]
  for (const s of [-1, 1]) {
    for (let i = 0; i < cuts.length; i += 2) {
      const a = cuts[i], b = cuts[i + 1], m = (a + b) / 2, l = b - a, wall = (y0: number, y1: number, z0: number, z1: number) => k.slab(T, y1 - y0, z1 - z0, o.skin, [s * wx, (y0 + y1) / 2, (z0 + z1) / 2]), list = o.wins.filter(z => z > a && z < b)
      wall(foot, o.wy[0], a, b); wall(o.wy[1], roof + .02, a, b); let from = a; for (const z of [...list, b + o.ww / 2]) { wall(o.wy[0], o.wy[1], from, z - o.ww / 2); from = z + o.ww / 2 }
      k.slab(.02, o.by[1] - o.by[0], l, o.band, [s * X, (o.by[0] + o.by[1]) / 2, m]); k.slab(.024, o.ty[1] - o.ty[0], l, o.trim, [s * X, (o.ty[0] + o.ty[1]) / 2, m]); k.slab(.02, .07, l, o.band, [s * X, roof - .1, m])
      k.slab(.02, .9, l - .1, IN, [s * (wx - T / 2 - .01), floor + .47, m])
      for (const z of list) { // a barred window with its frame, open to the wind
        const [y0, y1] = o.wy, y = (y0 + y1) / 2; for (const e of [-1, 1]) { k.slab(.1, y1 - y0, .035, STEEL, [s * wx, y, z + e * (o.ww / 2 - .015)]); k.slab(.1, .035, o.ww, STEEL, [s * wx, e < 0 ? y0 + .015 : y1 - .015, z]) }
        if (end && z * end > cab * end) k.slab(.02, y1 - y0, o.ww, '#3f5560', [s * wx, y, z]); else for (let j = 1; j < 6; j++) rod(k, [s * (wx + .02), y0 + (y1 - y0) * j / 6, z - o.ww / 2], [s * (wx + .02), y0 + (y1 - y0) * j / 6, z + o.ww / 2], .011, .011, '#8f918e', 3)
      }
    }
    for (const z of o.doors) { // the doorway: frame, foot plate, the leaves pushed back into the coach, a pole to hold on to
      const h = dh - floor; for (const e of [-1, 1]) { k.slab(T + .03, h, .05, STEEL, [s * wx, floor + h / 2, z + e * (dw / 2 - .015)]); k.slab(.035, h - .04, dw * .42, '#b9bbb6', [s * (wx - .085), floor + h / 2, z + e * (dw * .5 + dw * .16)]); rod(k, [s * (X + .03), floor + .55, z + e * (dw / 2 + .07)], [s * (X + .03), floor + 1.5, z + e * (dw / 2 + .07)], .016, .016, '#e2e0d6', 5) }
      k.slab(T, roof - dh, dw, o.skin, [s * wx, (roof + dh) / 2, z]); k.slab(.02, .07, dw, o.band, [s * X, roof - .1, z]); k.slab(T + .04, .05, dw, STEEL, [s * wx, dh, z]); k.slab(.2, .05, dw, '#8b8d8a', [s * (X + .02), floor - .03, z]); k.slab(.06, floor - foot + .06, dw, o.skin, [s * wx, (floor + foot) / 2 - .06, z]); k.slab(.205, .012, dw, '#e0b23a', [s * (X + .02), floor - .002, z]); rod(k, [s * (X - .32), floor, z], [s * (X - .32), roof, z], .02, .02, '#e2e0d6', 6)
    }
    if (!o.bare) rod(k, [s * .46, roof - .32, -H + .4 + (end < 0 ? 1.7 : 0)], [s * .46, roof - .32, H - .4 - (end > 0 ? 1.7 : 0)], .016, .016, '#e2e0d6', 5)
  }
  const free = (z: number) => !end || z * end < (H - 2.1)
  if (!o.bare) for (let i = 0; i < 13; i++) { const z = -H + .9 + i * (L - 1.8) / 12; if (free(z)) for (const s of [-1, 1]) { rod(k, [s * .46, roof - .62, z], [s * .46, roof - .32, z], .009, .009, '#4a4c50', 3); k.add(new THREE.TorusGeometry(.07, .011, 3, 3), '#e9e6dc', { p: [s * .46, roof - .67, z], r: [Math.PI / 2, 0, 0].map((v, j) => [0, Math.PI / 2, Math.PI / 2][j]) as P3 }) } }
  if (o.bay.length && !o.bare) for (const z of [-H * .62, -H * .17, H * .17, H * .62]) if (free(z)) { // fans in a round cage under the ceiling
    k.add(new THREE.TorusGeometry(.2, .009, 3, 12), '#c9c6bd', { p: [0, roof - .2, z], r: [Math.PI / 2, 0, 0] }); k.cyl(.05, .06, .14, '#4a4c50', [0, roof - .1, z], undefined, 6); for (let i = 0; i < 3; i++) { k.slab(.17, .008, .07, '#8b8f92', [Math.cos(i * 2.09) * .1, roof - .17, z + Math.sin(i * 2.09) * .1], [.2, -i * 2.09, 0]); k.slab(.4, .008, .008, '#c9c6bd', [0, roof - .215, z], [0, i * 1.05, 0]) } }
  if (!o.bare) for (let i = 0; i < 6; i++) { const z = -H + 1.7 + i * (L - 3.4) / 5; if (free(z)) { k.slab(.16, .035, 1.25, '#fff4d8', [0, roof - .055, z], undefined, 'glow'); bulb(k) } }
  let room = 13; const some = (chance: number, p: P3, turn: number, pose: 'stand' | 'hold' | 'sit' | 'lean') => { if (k.rand() < chance && room-- > 0) rider(k, p, turn, pose) }
  for (const z of o.doors) for (const s of [-1, 1]) if (free(z)) { some(o.full, [s * (X - .24), floor, z + k.rand(.36, .46) * k.pick([-1, 1])], s * Math.PI / 2 + k.rand(-.5, .5), k.rand() < .6 ? 'lean' : 'stand'); some(o.full * .5, [s * .42, floor, z + k.rand(-.6, .6)], k.rand(0, 6.3), 'hold') }
  // benches across the coach, back to back, with a passage down the middle
  const seat = X - .62; if (!o.bare) for (const m of o.bay) for (const s of [-1, 1]) for (const e of [-1, 1]) if (free(m + e * 1.6)) { const x = s * (X - .1 - seat / 2); k.slab(seat, .05, .84, '#3d6f86', [x, floor + .44, m + e * 1.2]); k.slab(seat, .62, .045, '#3d6f86', [x, floor + .78, m + e * 1.2]); k.slab(.04, .44, .7, '#8b8d8a', [x - s * seat * .45, floor + .22, m + e * 1.2]); for (const f of [-1, 1]) some(o.full * .5, [x + s * .08, floor, m + e * 1.2 + f * .16], f > 0 ? 0 : Math.PI, 'sit') }
  // the ends: a wall with a dark gangway, or the cab
  for (const e of [-1, 1]) if (e !== end) { k.slab(X * 2 - .1, roof - foot, .08, o.skin, [0, (roof + foot) / 2, e * (H - .05)]); k.slab(.9, 1.95, .03, '#55575a', [0, floor + 1, e * (H - .1)]); k.slab(1.1, 2.1, .03, D, [0, floor + 1.02, e * (H - .002)]); k.slab(.24, .2, .24, '#1c1d20', [0, floor - .3, e * (H + .03)]) }
  if (end) k.slab(X * 2 - .1, roof - floor, .06, IN, [0, (roof + floor) / 2, cab])
  // below the floor: frame, boxes, bogies
  for (const s of [-1, 1]) k.slab(.1, .22, L - .3, '#33343a', [s * (X - .3), floor - .2, 0]); const mid = o.bay.length ? L * .13 : 0; for (const [z, l, x] of [[-mid, 1.7, .55], [mid * .5, 1.2, -.6], [mid * 1.3, .8, .6]]) k.slab(.95, .42, l, '#3b3d42', [x, floor - .5, z])
  const bz = L * .353, r = floor * .47; for (const z of [-bz, bz]) { for (const s of [-1, 1]) { k.slab(.1, .16, 3 * L / 20.4, '#3a3b40', [s * (X - .52), r + .06, z]); k.box(.16, .3, .3, '#55575c', [s * (X - .5), r + .1, z], undefined, 0); for (const e of [-1, 1]) { k.cyl(r, r, .13, '#55514d', [s * .8, r + .02, z + e * L * .059], [0, 0, Math.PI / 2], 14); k.slab(.14, .2, .24, '#2a2b30', [s * (X - .5), r + .02, z + e * L * .059]) } } }
}
/** The face of a motor coach. `u` scales it to the width of the coach. */
export function cabFront(k: Parts, o: Body, end: 1 | -1, name: string) {
  const { L, X, floor, foot, roof } = o, u = X / 1.62, D = '#25262c', G = '#2c3a44'
  k.at([0, 0, end * L / 2], end > 0 ? 0 : Math.PI, () => {
    k.slab(X * 2 - .02, roof - foot + .1, .1, o.skin, [0, (roof + foot) / 2 + .05, -.05]); k.slab(X * 2 - .02, .78, .02, o.band, [0, floor + .56, .008]); k.slab(X * 2 - .02, .13, .024, o.trim, [0, floor + 1.02, .01]); for (let i = 0; i < 9; i++) k.slab(.13, .22, .014, i % 2 ? '#e8b92c' : D, [(-1.32 + i * .33) * u, floor + .08, .012], [0, 0, .5])
    for (const s of [-1, 1]) { // two panes in rubber, a wiper on each, lamps in a steel ring
      k.box(1.34 * u, .98, .05, '#1a1b1f', [s * .74 * u, roof - .82, .012], undefined, .02); k.slab(1.22 * u, .86, .02, G, [s * .74 * u, roof - .82, .035]); rod(k, [s * .95 * u, roof - 1.3, .06], [s * .55 * u, roof - .66, .06], .011, .008, '#0f1013', 4); k.slab(.018, .5, .016, '#0f1013', [s * .52 * u, roof - .72, .06], [0, 0, s * .2])
      k.cyl(.2, .2, .05, '#c3c4c0', [s * 1.1 * u, floor + .73, .02], [Math.PI / 2, 0, 0], 16); k.ball(.16, end > 0 ? '#fff0c8' : '#ff5a3c', [s * 1.1 * u, floor + .73, .045], [1, 1, .35], 'glow', 10); k.ball(.07, end > 0 ? '#ff5a3c' : '#d8d3c6', [s * .78 * u, floor + .73, .03], [1, 1, .4], end > 0 ? 'solid' : 'glow', 7)
      k.slab(.035, .8, .035, '#c3c4c0', [s * (X - .06), floor + 1.45, .04]); k.cyl(.17, .17, .06, '#2a2b30', [s * .85 * u, floor - .18, .22], [Math.PI / 2, 0, 0], 12); k.cyl(.07, .09, .2, '#45474c', [s * .85 * u, floor - .18, .1], [Math.PI / 2, 0, 0], 8)
    }
    k.box(1.9 * u, .32, .07, '#101114', [0, roof - .13, .03], undefined, .02); words(k, name, 0, roof - .13, .07, .042, '#ffa52e', true); k.box(X * 2 - .3, .3, .2, D, [0, foot - .06, -.03], undefined, .04); k.slab(X * 1.5, .34, .05, '#e8b92c', [0, foot - .4, -.12]); k.slab(.26, .26, .34, '#1c1d20', [0, floor - .28, .1]); k.slab(.12, .34, .1, '#55575c', [0, floor - .28, .26]); k.box(.42, .16, .16, '#fff0c8', [0, roof + .2, -.02], undefined, .03, 'glow')
  })
}
/** People of the crowd. Every body is turned from rings of real measures (metres, 1.70 tall, looking along +z); a small shader program makes it walk, stand, sit or hold on. One mesh holds every garment and bag; each person shows only his own (see crowdMaterial). `far`: a light copy for people who are more than a few steps away. */
type Ring = [y: number, half: number, front: number, back: number, x?: number, z?: number]
const MAN: Ring[] = [[.985, .148, .1, .094], [1.03, .16, .114, .102], [1.12, .162, .117, .104], [1.21, .172, .122, .112], [1.3, .182, .12, .116], [1.365, .188, .104, .11], [1.408, .18, .08, .095], [1.434, .148, .064, .08], [1.458, .098, .056, .068], [1.48, .067, .054, .062], [1.474, .05, .044, .05]]
const WOMAN: Ring[] = [[.985, .138, .1, .094], [1.05, .13, .096, .086], [1.13, .133, .101, .087], [1.21, .148, .124, .097], [1.275, .157, .141, .104], [1.335, .165, .122, .104], [1.385, .164, .09, .096], [1.42, .146, .068, .08], [1.446, .1, .057, .067], [1.464, .067, .053, .06], [1.458, .048, .042, .046]]
/** Where the body ends at a height and an angle from the front. */
function skinAt(T: Ring[], y: number, a: number, out: number) { let i = 1; const n = T.length - 2; while (i < n && T[i][0] < y) i++; const p = T[i - 1], q = T[i], k = Math.max(0, Math.min(1, (y - p[0]) / (q[0] - p[0]))), m = (j: 1 | 2 | 3) => p[j] + (q[j] - p[j]) * k, s = Math.sin(a), c = Math.cos(a); return new THREE.Vector3(Math.sign(s) * Math.abs(s) ** .88 * (m(1) + out), y + (y > 1.4 ? out * .8 : 0), Math.sign(c) * Math.abs(c) ** .88 * (m(c > 0 ? 2 : 3) + out)) }
export function crowdGeometry(saree: boolean, far = false) {
  const pos: number[] = [], rest: number[] = [], nor: number[] = [], body: number[] = [], T = saree ? WOMAN : MAN, she = saree ? 2 : 0
  // part: 0 skin, 1 top, 2 trousers, skirt or shawl, 3 hair, 4 shoe, 5 lower sleeve, 6 bag, 7 phone. leg: 1 or -1 for legs, 2 or -2 for arms, 0 for the body.
  // kit: 0 everybody, 1 collar, 2 shirt tail or kurta, 3 backpack, 4 shoulder bag, 7 saree, 8 shawl of a salwar suit, 9 bun, 10 plait, 11 open hair, 12 phone, 13 legs that no saree hides. trim: 1 at the border of a cloth, and 2 more for a woman.
  const put = (v: THREE.Vector3[], tri: number[], part: number, leg: number, kit = 0, trim?: number[]) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v.flatMap(p => [p.x, p.y, p.z]), 3)); g.setIndex(tri); g.computeVertexNormals(); const n = g.attributes.normal
    // Garments that only some wear are folded into one point for shadow passes that know nothing of the shader below.
    for (const i of tri) { const p = v[i]; rest.push(p.x, p.y, p.z); if (kit && kit !== 7) pos.push(0, 1, 0); else pos.push(p.x, p.y, p.z); nor.push(n.getX(i), n.getY(i), n.getZ(i)); body.push(part, leg, kit, (trim?.[i] ?? 0) + she) }
  }
  /** Rings with one skin over them. `lay` turns the finished shape, `soft` below 1 makes the rings a little square. */
  const loft = (rings: Ring[], seg: number, part: number, leg: number, kit = 0, soft = 1, lay?: (p: THREE.Vector3, a: number) => void) => {
    if (far) { seg = Math.max(5, Math.round(seg * .55)); if (rings.length > 4) rings = rings.filter((_, i) => i === 0 || i === rings.length - 1 || i % 2 === 1) }
    const v: THREE.Vector3[] = [], t: number[] = []; for (const [y, w, f, b, x = 0, z = 0] of rings) for (let j = 0; j < seg; j++) { const a = j / seg * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), p = new THREE.Vector3(x + Math.sign(s) * Math.abs(s) ** soft * w, y, z + Math.sign(c) * Math.abs(c) ** soft * (c > 0 ? f : b)); lay?.(p, a); v.push(p) }
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg, c = a + seg, d = b + seg; t.push(a, b, c, b, d, c) } put(v, t, part, leg, kit)
  }
  /** Cloth laid over the body: each row is (angle from the front, lower edge, upper edge) or two free points. */
  const drape = (rows: ([number, number, number] | [P3, P3])[], part: number, kit: number, out: number, N: number) => {
    if (far) { N = Math.max(1, N >> 1); if (rows.length > 7) rows = rows.filter((_, i) => i === rows.length - 1 || i % 2 === 0) }
    const v: THREE.Vector3[] = [], e: number[] = [], t: number[] = [], W = N + 1; for (const r of rows) for (let j = 0; j < W; j++) { const k = j / N; v.push(r.length === 2 ? new THREE.Vector3(...r[0]).lerp(new THREE.Vector3(...r[1]), k) : skinAt(T, r[1] + (r[2] - r[1]) * k, r[0], out)); e.push(j === 0 || j === N ? 1 : 0) }
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; t.push(a, c, b, b, c, d) } put(v, t, part, 0, kit, e)
  }
  const mirror = (r: Ring[], s: number): Ring[] => r.map(q => [q[0], q[1], q[2], q[3], (q[4] ?? 0) * s, q[5] ?? 0]), slim = saree ? .88 : 1, sx = saree ? -.024 : 0
  // body and hips
  loft(T, 14, 1, 0, 0, .88); loft([[.775, .05, .04, .05], [.79, .125, .08, .095], [.835, .163, .104, .12], [.9, .17, .106, .125], [.97, .164, .11, .112], [1.022, .164, .119, .107], [1.02, .14, .1, .09]], 14, 2, 0, 0, .92)
  for (const s of [1, -1]) {
    loft(mirror([[.062, .034, .04, .034, .088, .004], [.056, .054, .068, .05, .088, .004], [.1, .054, .06, .053, .088], [.24, .057, .058, .064, .088, -.004], [.36, .06, .06, .068, .088, -.002], [.47, .062, .068, .058, .087, .004], [.58, .069, .076, .066, .086, .004], [.72, .08, .089, .086, .084, .002], [.84, .085, .097, .104, .084], [.92, .05, .05, .06, .084]], s), 10, 2, s, 13)
    // a shoe along +z: rings from heel to toe, flat below
    loft([[.2, .008, .008, .008], [.19, .03, .012, .016], [.15, .044, .022, .02], [.09, .046, .038, .024], [.04, .039, .062, .024], [-.02, .036, .07, .024], [-.066, .032, .056, .022], [-.082, .012, .03, .012]].map(q => [q[0], q[1], q[2], q[3], s * .09, .026]), 8, 4, s, 0, .75, p => { const z = p.y; p.y = p.z; p.z = z })
    // upper sleeve with a round shoulder, lower arm, hand with a thumb
    loft(mirror([[1.188, .036, .036, .036, .218 + sx], [1.183, .053 * slim, .053 * slim, .053 * slim, .218 + sx], [1.24, .053 * slim, .054 * slim, .052 * slim, .211 + sx], [1.31, .053 * slim, .055 * slim, .056 * slim, .201 + sx], [1.37, .049 * slim, .055 * slim, .06 * slim, .193 + sx], [1.4, .042 * slim, .046 * slim, .052 * slim, .183 + sx, -.004], [1.421, .03, .032, .036, .168 + sx, -.006], [1.43, .006, .01, .01, .15 + sx, -.006]], s), 10, 1, s * 2)
    loft(mirror([[.868, .024, .027, .025, .25 + sx], [.9, .027 * slim, .03 * slim, .028 * slim, .247 + sx], [.98, .035 * slim, .038 * slim, .036 * slim, .24 + sx], [1.06, .042 * slim, .043 * slim, .042 * slim, .232 + sx], [1.12, .042 * slim, .041 * slim, .045 * slim, .226 + sx], [1.22, .045 * slim, .046 * slim, .046 * slim, .214 + sx]], s), 9, 5, s * 2)
    loft(mirror([[.688, .004, .008, .008, .232 + sx, .012], [.698, .009, .02, .018, .235 + sx, .01], [.735, .011, .031, .028, .242 + sx, .006], [.78, .013, .037, .033, .249 + sx, .004], [.82, .016, .037, .031, .252 + sx, .002], [.858, .019, .026, .025, .251 + sx], [.885, .02, .024, .023, .249 + sx]], s), 7, 0, s * 2)
    loft(mirror([[.768, .004, .005, .005, .236 + sx, .05], [.785, .009, .01, .01, .239 + sx, .049], [.82, .011, .012, .012, .245 + sx, .038], [.85, .01, .012, .012, .249 + sx, .02]], s), 5, 0, s * 2)
  }
  // the tail of a shirt, or a kurta: the shader pulls it to its length
  loft([[.808, .166, .122, .13], [.8, .183, .138, .147], [.84, .183, .135, .147], [.88, .182, .131, .144], [.92, .18, .127, .137], [.96, .174, .124, .127], [1.05, .168, .1225, .1115], [1.15, .16, .112, .1]].map(q => saree && q[0] > 1 ? [q[0], q[1] - .026, q[2] - .016, q[3] - .012] : q as Ring), 14, 1, 0, 2, .88)
  if (saree) {
    loft([[.056, .17, .15, .15], [.045, .2, .182, .182], [.16, .19, .165, .168], [.34, .18, .146, .155], [.54, .177, .138, .15], [.74, .18, .134, .15], [.88, .181, .128, .143], [.97, .172, .121, .124], [1.035, .148, .11, .102], [1.032, .128, .09, .085]], 18, 2, 0, 7, .95)
    drape([[-2.0, .98, 1.05], [-1.3, .99, 1.09], [-.8, 1.0, 1.17], [-.4, 1.04, 1.255], [0, 1.1, 1.335], [.35, 1.17, 1.39], [.65, 1.255, 1.425], [.95, 1.33, 1.445], [1.3, 1.392, 1.452], [1.75, 1.395, 1.453], [2.15, 1.36, 1.44], [2.45, 1.29, 1.4], [[.185, 1.14, -.135], [.03, 1.2, -.14]], [[.19, .95, -.16], [.03, .97, -.168]], [[.195, .74, -.172], [.03, .73, -.182]], [[.2, .56, -.19], [.03, .55, -.198]]], 2, 7, .013, 4)
    const V = (s: number): [number, number, number][] => [[s * .3, 1.17, 1.235], [s * .6, 1.24, 1.335], [s * .85, 1.32, 1.41], [s * 1.15, 1.39, 1.447], [s * 1.7, 1.4, 1.452], [s * 2.2, 1.35, 1.435]], back = (s: number): [P3, P3][] => [[[s * .17, 1.2, -.128], [s * .05, 1.24, -.13]], [[s * .175, 1.0, -.152], [s * .05, 1.0, -.15]], [[s * .18, .78, -.182], [s * .06, .77, -.182]]]
    drape([...back(-1).reverse(), ...V(-1).reverse(), [0, 1.14, 1.205], ...V(1), ...back(1)], 2, 8, .015, 3)
    loft([[1.505, .01, .01, .01, 0, -.118], [1.522, .036, .03, .03, 0, -.12], [1.555, .046, .04, .04, 0, -.122], [1.59, .036, .03, .03, 0, -.12], [1.605, .01, .01, .01, 0, -.115]], 9, 3, 0, 9)
    loft([[.98, .005, .005, .005, .02, -.142], [1.02, .017, .014, .014, .018, -.142], [1.1, .02, .016, .016, .014, -.14], [1.24, .024, .019, .019, .008, -.142], [1.38, .027, .021, .021, .002, -.128], [1.47, .031, .024, .024, 0, -.1], [1.55, .034, .024, .024, 0, -.095]], 6, 3, 0, 10)
    loft([[1.2, .06, .01, .012, 0, -.13], [1.21, .09, .016, .02, 0, -.13], [1.3, .1, .024, .024, 0, -.125], [1.4, .096, .036, .032, 0, -.1], [1.48, .088, .05, .05, 0, -.055], [1.56, .084, .05, .062, 0, -.045], [1.62, .076, .04, .06, 0, -.04]], 12, 3, 0, 11)
  } else { // a collar: it stands at the neck and folds over
    const v: THREE.Vector3[] = [], t: number[] = [], n = far ? 7 : 13; for (let i = 0; i < n; i++) { const a = .3 + (Math.PI * 2 - .6) * i / (n - 1), s = Math.sin(a), c = Math.cos(a), f = Math.max(0, c); for (const [r, y] of [[.06, 1.462 - f * .012], [.061, 1.494 - f * .012], [.067, 1.497 - f * .012], [.084 + f * .008, 1.466 - f * .034]]) v.push(new THREE.Vector3(s * r * 1.06, y, c * r - .004)) }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < 3; j++) { const a = i * 4 + j, b = a + 1, c = a + 4, d = c + 1; t.push(a, b, c, b, d, c) } put(v, t, 1, 0, 1)
  }
  // neck, head, nose, ears
  loft([[1.43, .064, .05, .058, 0, -.006], [1.468, .053, .047, .054, 0, -.008], [1.5, .05, .046, .052, 0, -.01], [1.53, .05, .046, .052, 0, -.012]], 10, 0, 0)
  const HEAD: Ring[] = [[1.462, .012, .06, .01], [1.468, .03, .084, .04], [1.488, .044, .092, .062], [1.512, .054, .093, .078], [1.538, .0625, .0905, .09], [1.562, .068, .088, .096], [1.581, .0695, .085, .099], [1.602, .071, .0935, .101], [1.632, .0725, .0925, .1], [1.662, .066, .08, .091], [1.686, .047, .055, .066], [1.698, .02, .022, .03], [1.7, .003, .003, .003]], g = saree ? .95 : 1
  loft(HEAD.map(q => [q[0], q[1] * (q[0] < 1.55 ? g : 1), q[2], q[3]]), 14, 0, 0, 0, .94)
  loft([[1.524, .003, .004, .01, 0, .09], [1.529, .012, .014, .01, 0, .09], [1.54, .0155, .022, .01, 0, .09], [1.556, .0105, .018, .01, 0, .088], [1.58, .0075, .011, .01, 0, .084], [1.603, .008, .002, .01, 0, .088]], 8, 0, 0)
  if (!far) for (const s of [-1, 1]) loft([[1.538, .005, .006, .006, s * .066, -.012], [1.55, .01, .011, .01, s * .07, -.012], [1.578, .012, .018, .018, s * .073, -.016], [1.592, .008, .012, .014, s * .073, -.02], [1.6, .003, .004, .004, s * .07, -.02]], 5, 0, 0)
  // hair: a shell round the head that dives under the skin at the hairline
  const line = (a: number) => { const pts: [number, number][] = saree ? [[0, 1.662], [.5, 1.645], [1, 1.612], [1.45, 1.556], [1.9, 1.53], [2.5, 1.488], [3.15, 1.482]] : [[0, 1.65], [.45, 1.652], [.85, 1.638], [1.2, 1.608], [1.42, 1.566], [1.62, 1.592], [1.95, 1.604], [2.2, 1.55], [2.6, 1.508], [3.15, 1.5]]; let i = 1; while (i < pts.length - 1 && pts[i][0] < a) i++; const p = pts[i - 1], q = pts[i]; return p[1] + (q[1] - p[1]) * Math.min(1, (a - p[0]) / (q[0] - p[0])) }
  loft([...HEAD.slice(far ? 3 : 2, 5), [1.56, .068, .088, .096], [1.58, .0695, .087, .099], [1.6, .071, .0925, .101], [1.62, .072, .093, .101], [1.638, .0722, .0915, .099], [1.656, .068, .083, .093], [1.676, .057, .066, .077], [1.692, .034, .038, .048], [1.7, .003, .003, .003]] as Ring[], 16, 3, 0, 0, .94, (p, a) => {
    const b = a > Math.PI ? Math.PI * 2 - a : a, k = Math.max(0, Math.min(1, (p.y - line(b) + .012) / .024)), th = (saree ? .009 : .007) + Math.max(0, p.y - 1.62) * (saree ? .1 : .17), out = k * th - (1 - k) * .006, l = Math.hypot(p.x, p.z) || 1; p.x *= 1 + out / l; p.z *= 1 + out / l; if (p.y > 1.62) p.y += k * th * (p.y - 1.62) / .08; if (saree && p.y > 1.64 && Math.abs(p.x) < .008) p.y -= .003 })
  // a backpack with its straps, and an office bag on a long strap
  if (!saree || !far) { const w = saree ? .016 : 0; loft([[.93, .09, .03, .05, 0, -.17], [.945, .135, .06, .075, 0, -.175], [1.1, .14, .065, .085, 0, -.175], [1.26, .13, .06, .07, 0, -.17], [1.36, .1, .045, .04, 0, -.155], [1.375, .04, .02, .015, 0, -.15]], 10, 6, 0, 3, .7)
    const edge = (x: number): P3[] => { let i = 6; while (i < T.length - 3 && T[i + 1][1] > x) i++; const p = T[i], q = T[i + 1], top = p[0] + (q[0] - p[0]) * (p[1] - x) / (p[1] - q[1]) + .012, at = (y: number, way: 1 | -1): P3 => { let n = 1; y = Math.min(y, top - .02); while (n < T.length - 2 && T[n][0] < y) n++; const a = T[n - 1], b = T[n], k = (y - a[0]) / (b[0] - a[0]), w = a[1] + (b[1] - a[1]) * k, j = way > 0 ? 2 : 3; return [x, y, way * ((a[j] + (b[j] - a[j]) * k) * Math.max(.05, 1 - (x / w) ** 2.27) ** .44 + .013)] }; return [...[1.1, 1.18, 1.26, 1.34, 1.39].map(y => at(y, 1)), [x, top, .012], [x, top, -.03], ...[1.39, 1.32].map(y => at(y, -1))] }
    for (const s of [-1, 1]) { const a = edge(.084 - w), b = edge(.12 - w), f = (p: P3): P3 => [p[0] * s, p[1], p[2]]; drape(a.map((p, i): [P3, P3] => s > 0 ? [f(b[i]), f(p)] : [f(p), f(b[i])]), 6, 3, 0, 1) } }
  loft([[.7, .05, .11, .1, .235, -.05], [.71, .06, .165, .145, .235, -.05], [.9, .055, .16, .14, .232, -.05], [.965, .03, .15, .13, .226, -.05], [.968, .01, .08, .08, .226, -.05]].map(q => saree ? [q[0] + .06, q[1] * .9, q[2] * .8, q[3] * .8, q[4] - .02, q[5]] : q) as Ring[], 8, 6, 0, 4, .55)
  drape([[[.2, .95, .06], [.2, .95, .03]], [1.1, 1.05, 1.08], [.7, 1.13, 1.165], [.3, 1.21, 1.248], [-.1, 1.29, 1.33], [-.5, 1.365, 1.395], [-1.0, 1.418, 1.436], [-1.8, 1.42, 1.438], [-2.4, 1.37, 1.4], [-2.8, 1.28, 1.315], [-3.15, 1.2, 1.235], [-3.5, 1.12, 1.15], [-4, 1.03, 1.06], [[.2, .95, -.13], [.2, .95, -.1]]], 6, 4, .013, 1)
  if (!far) loft([[.66, .034, .003, .003, -.25 - sx, .05], [.662, .037, .005, .005, -.25 - sx, .05], [.808, .037, .005, .005, -.25 - sx, .05], [.81, .034, .003, .003, -.25 - sx, .05]], 8, 7, -2, 12, .3)
  const G = new THREE.InstancedBufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('rest', new THREE.Float32BufferAttribute(rest, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setAttribute('body', new THREE.Float32BufferAttribute(body, 4)); return G
}
/** Colours as they hang on the washing lines of Mumbai. */
const list = (name: string, tones: string[]) => `const vec3 ${name}[${tones.length}] = vec3[${tones.length}](${tones.map(t => 'vec3(' + new THREE.Color(t).toArray().map(v => v.toFixed(4)).join(',') + ')').join(',')});\n`
const CLOSET = list('SHIRT', ['#e9e8e2', '#8fb0cf', '#6f2f35', '#3e5a76', '#c9b99a', '#55665a', '#a9b7be', '#d9a7a0', '#2f3a4e', '#b8683a', '#7d8f6a', '#5d4a6e', '#dcd3b8', '#3f7f86']) + list('OFFICE', ['#f0f0ec', '#b9cfe4', '#e4d3d6', '#d3d8dc', '#a8c0d8', '#ece4cf', '#cfd0e2']) + list('TEE', ['#24262c', '#2b3a5c', '#7a2a30', '#5d6a45', '#8b8f94', '#c9962f', '#e6e4de', '#1f6a70', '#b5452e', '#3c3f46', '#4f7fae']) + list('KURTA', ['#efece2', '#e6d9b8', '#b9cdd8', '#d8d5cc', '#7c2f38', '#d98a3a', '#4c5f7a', '#a9b38d'])
  + list('SLACK', ['#2b2f38', '#4b4a4c', '#6e5a45', '#34414f', '#8b7f6a', '#1f2126', '#5a5f52']) + list('JEAN', ['#33465f', '#1f2c40', '#4f6a86', '#2a2b30', '#3b4452']) + list('SAREE', ['#9c2f42', '#c9793f', '#2f6f6b', '#5f3f74', '#c99f42', '#a84a75', '#3d5f92', '#4d7a4c', '#dcc8ab', '#7a2c36', '#4c8a9c', '#b8604c', '#86925a', '#cf93a3']) + list('KAMEEZ', ['#c04a6a', '#2f7a78', '#e0b04a', '#4a4f8c', '#d8684a', '#7a9a5a', '#e9d9c9', '#8a3a5c', '#3a6a9c', '#b98a5a', '#2c2f3a', '#a7c4c0']) + list('SKIN', ['#d9a57c', '#c68e62', '#b37a4e', '#9c653f', '#825033', '#6a3f29']) + list('BAG', ['#17181d', '#23304a', '#5a2f1c', '#3b3e40', '#6b1f26', '#2d4a42']) + list('SHOE', ['#1a1716', '#2d1f18', '#4a3324', '#d8d6cf', '#23262e'])
/** Who somebody is follows from his number alone; aPose is (phase of the step, 0 standing to 1 walking, 0 standing, 1 sitting, 2 holding a strap, 3 leaning in a door, his number or nothing). */
const WHO = `attribute vec4 body, aPose; attribute vec3 rest; varying vec3 vTone, vAlt, vRest; varying vec4 vBody, vLuck; varying vec2 vWho;
  void rx(inout vec3 p, inout vec3 n, float a, float y0, float z0) { float c = cos(a), q = sin(a); p.yz -= vec2(y0, z0); p.yz = vec2(c * p.y - q * p.z, q * p.y + c * p.z) + vec2(y0, z0); n.yz = vec2(c * n.y - q * n.z, q * n.y + c * n.z); }
  void ry(inout vec3 p, inout vec3 n, float a) { float c = cos(a), q = sin(a); p.xz = vec2(c * p.x + q * p.z, c * p.z - q * p.x); n.xz = vec2(c * n.x + q * n.z, c * n.z - q * n.x); }
  void person(out vec3 P, out vec3 N) {
    P = rest; N = normal; float part = body.x, leg = body.y, kit = body.z, she = step(1.5, body.w), al = abs(leg), id = aPose.w > 1.5 ? aPose.w : float(gl_InstanceID) + 2.;
    vec4 luck = fract(sin(mod(id, 997.) * vec4(12.9898, 78.233, 37.719, 93.989) + 4.1) * vec4(4758.5, 3758.3, 2917.1, 5113.7)); float k = fract(id * .6180340), hue = fract(id * .7548777 + luck.x * .13), old = step(.8, luck.y), look = mod(aPose.z, 100.), veil = step(99.5, aPose.z), sit = step(.5, look) * step(look, 1.5), hold = step(1.5, look) * step(look, 2.5), lean = step(2.5, look) * step(look, 3.5), dance = step(3.5, look) * step(look, 4.5), batting = step(4.5, look) * step(look, 5.5), clap = step(5.5, look) * step(look, 6.5), cheer = step(6.5, look) * step(look, 7.5), kneel = step(7.5, look) * step(look, 9.5) + step(10.5, look) * step(look, 11.5), cross_ = kneel * (1. - step(8.5, look) * step(look, 9.5)), pray = step(9.5, look) * step(look, 11.5), calm = step(11.5, look), idle = 1. - step(.01, aPose.y), team = id > 4999.5 ? floor((id - 3999.5) / 1000.) : 0.;
    // men: 1 shirt over the trousers, 2 office, 3 t-shirt and jeans, 4 kurta, 5 schoolboy. women: 6 saree, 7 salwar suit and shawl, 8 kurti and jeans, 9 schoolgirl
    float who = she < .5 ? (k < .36 ? 1. : k < .56 ? 2. : k < .78 ? 3. : k < .91 ? 4. : 5.) : (k < .4 ? 6. : k < .7 ? 7. : k < .92 ? 8. : 9.); if (team > .5) { who = team > 4.5 ? (she < .5 ? 3. : 8.) : she < .5 ? 3. : 7.; old *= step(team, 2.5); } bool kid = who == 5. || who == 9. || team > 4.5, wrap = who == 6.; if (kid) old = 0.; // 1 and 2: two teams, 3: painted at Holi, 4: the climbers of a dahi handi, 5: children in their own clothes if (who == 3. || who == 8.) old *= step(.92, luck.y);
    vec3 top, low, alt = vec3(.62, .4, .1), skin = SKIN[int(fract(id * .5698403 + luck.w * .2) * 5.99)], hair = old > .5 ? mix(vec3(.16, .155, .15), vec3(.5, .49, .47), luck.z) : mix(vec3(.007, .006, .006), vec3(.022, .013, .009), luck.z), shoe = SHOE[int(luck.w * 4.99)]; int h = int(hue * 13.99);
    if (who == 1.) { top = SHIRT[h]; low = SLACK[int(luck.z * 6.99)]; } else if (who == 2.) { top = OFFICE[h / 2]; low = SLACK[int(luck.z * 3.99)]; shoe = SHOE[int(luck.w * 1.99)]; } else if (who == 3.) { top = TEE[int(hue * 10.99)]; low = JEAN[int(luck.z * 4.99)]; } else if (who == 4.) { top = KURTA[int(hue * 7.99)]; low = luck.z < .7 ? KURTA[int(luck.z * 2.8)] : SLACK[int(luck.w * 6.99)]; shoe = vec3(.09, .04, .02); }
    else if (who == 5.) { top = luck.x < .6 ? vec3(.8) : vec3(.42, .56, .72); low = luck.y < .5 ? vec3(.03, .045, .11) : vec3(.13, .135, .14); alt = vec3(.25, .02, .03); shoe = SHOE[0]; } else if (who == 6.) { low = SAREE[h]; alt = luck.z < .5 ? vec3(.62, .4, .1) : SAREE[(h + 5) % 14]; top = luck.x < .5 ? alt * .8 : SAREE[(h + 9) % 14] * .7; } else if (who == 7.) { top = KAMEEZ[int(hue * 11.99)]; low = luck.z < .4 ? vec3(.78, .74, .66) : KAMEEZ[(int(hue * 11.99) + 4) % 12]; alt = luck.y < .5 ? vec3(.62, .4, .1) : top * .55; }
    else if (who == 8.) { top = KAMEEZ[int(hue * 11.99)]; low = JEAN[int(luck.z * 4.99)]; } else { top = luck.x < .5 ? vec3(.035, .06, .16) : vec3(.3, .46, .62); low = vec3(.8, .79, .76); alt = top; shoe = SHOE[0]; }
    if (team > .5 && team < 2.5) { top = team < 1.5 ? vec3(.02, .1, .42) : vec3(.72, .36, .02); low = top * .55; } else if (team == 3.) { vec3 h1 = .5 + .5 * cos(6.2832 * (hue + vec3(0., .33, .67))), h2 = .5 + .5 * cos(6.2832 * (luck.w + vec3(0., .33, .67))); top = mix(vec3(.75), h1 * h1, .7); low = mix(vec3(.6), h2 * h2, .5); skin = mix(skin, h2 * h2, .5); hair = mix(hair, h1 * h1, .45); } else if (team == 4.) top = vec3(.82, .2, .015);
    if (she > .5 && !kid && who < 8.) shoe = mix(shoe, vec3(.12, .06, .03), .5);
    float full = who == 1. ? step(.5, luck.w) : who == 2. ? step(.3, luck.w) : who == 4. ? 1. : who == 7. || who == 8. ? step(.55, luck.w) : 0., sleeve = part > 4.5 && part < 5.5 ? full : 0., phone = idle * (1. - step(.5, look)) * step(.62, luck.z) * (kid ? 0. : 1.);
    vTone = part < .5 ? skin : part < 1.5 ? top : part < 2.5 ? low : part < 3.5 ? hair : part < 4.5 ? shoe : part < 5.5 ? (full > .5 ? top : skin) : part < 6.5 ? BAG[int(fract(luck.x * 7.7) * 5.99)] : vec3(.012); if (veil > .5 && part > 2.5 && part < 3.5) vTone = she > .5 ? (luck.z < .6 ? low * .9 : KAMEEZ[int(luck.w * 11.99)]) : luck.w < .5 ? vec3(.82, .8, .74) : KAMEEZ[int(luck.z * 11.99)]; vAlt = part < 1.5 ? hair : alt; if (part > .5 && part < 1.5) vAlt = kid ? alt : who == 6. ? skin : top * .5; vRest = rest; vBody = vec4(part > 4.5 && part < 5.5 ? full : part, leg, kit, body.w - 2. * she); vLuck = luck; vWho = vec2(who, old + 2. * step(999.5, id) * step(id, 4999.5)); // who rides a train stands in its light
    bool on = kit < .5 || (kit < 1.5 ? who < 2.5 || who == 5. : kit < 2.5 ? who == 1. || who == 3. || who == 4. || who > 6.5 : kit < 3.5 ? team < .5 && (kid || (who == 3. && luck.x < .4) || (who == 2. && luck.x < .3)) : kit < 4.5 ? (who == 2. && luck.x > .55) || (who == 8. && luck.x > .35 && team < .5) || (who == 6. && luck.x > .7) || (who == 7. && luck.x > .75) : kit < 7.5 ? wrap : kit < 8.5 ? who == 7. || who == 9. : kit < 9.5 ? (luck.y < .45 || old > .5) && !kid && who != 8. : kit < 10.5 ? kid || luck.y >= .45 && old < .5 && who != 8. : kit < 11.5 ? who == 8. : kit < 12.5 ? phone > .5 : !wrap);
    float y = rest.y; bool head = al < .5 && (part < .5 || part > 2.5 && part < 3.5), cloth = al < .5 && part > .5 && part < 2.5 && y < .97;
    // builds, bellies, the length of a shirt
    if (part < 2.5 && part > .5 && kit > 1.5 && kit < 2.5) { float to = who == 1. ? .8 : who == 3. ? .85 : who == 4. ? .5 : who == 9. ? .56 : mix(.45, .62, luck.z); if (P.y < .97) { float q = (.97 - P.y) / .17; P.y = .97 - (.97 - to) * q; P.xz *= 1. + max(0., .8 - to) * q * (she > .5 ? .5 : .3); } }
    if (!head) { float fat = kid ? 0. : fract(luck.y * 7.3); P.xz *= .94 + .11 * fat; if (al < 1.5 && P.z > 0.) P.z *= 1. + (she > .5 ? .12 : .3) * smoothstep(.45, 1., fat) * exp(-pow((min(P.y, 1.1) - 1.1) * 6., 2.)) * smoothstep(1.4, 1.15, P.y); if (part > 4.5 && part < 5.5) P += N * .0065 * sleeve; if (who == 7. && al > .5 && al < 1.5 && part < 3.) P.xz += N.xz * .012 * smoothstep(.1, .3, y); if (who == 3. || who == 8.) if (al > .5 && al < 1.5 && part < 3.) P.xz -= N.xz * .006; }
    if (part > 2.5 && part < 3.5 && kit < .5) { P.xz *= 1. + .05 * luck.x; if (y > 1.63) P.y += (y - 1.63) * (she > .5 ? .05 : .3) * (1. - old) * luck.x * (P.z > 0. ? 1. : .4); if (she < .5 && old > .5 && luck.x > .4) P = mix(P, vec3(0., 1.6, 0.), .11 * smoothstep(1.632, 1.65, y)); }
    if (part > 1.5 && part < 2.5 && al < .5 && kit < .5 && (she > .5 || who != 2. && who != 5.)) P.xz *= mix(1., .82, smoothstep(.8, .95, y));
    // the walk: hips, soft knees and flat soles; cloth is pushed by the legs under it
    float w = aPose.y, sw = sin(aPose.x) * w, side = sign(leg), TH = wrap ? .25 : .34, bend = 1.5 * sit + 1.47 * kneel;
    if (al > .5 && al < 1.5) { float a = -side * sw * TH - bend, kn = max(0., side * cos(aPose.x)) * w * (wrap ? .4 : .62) + 1.48 * sit + 2.92 * kneel + (idle * (1. - sit) * (1. - kneel) * step(0., side * (luck.x - .5)) * .12); if (part > 3.5) rx(P, N, -(a + kn) * .8, .07, 0.); rx(P, N, kn * smoothstep(.54, .42, y), .48, 0.); rx(P, N, a, .92, 0.); if (cross_ > .5) { P.x -= side * .085; ry(P, N, side * .8); P.x += side * .085; } }
    if (cloth) { if (kneel > .5) { rx(P, N, 2.9 * smoothstep(.56, .4, P.y), .48, 0.); rx(P, N, -bend * smoothstep(1., .88, y), .92, 0.); P.x *= 1. + cross_ * .9 * smoothstep(.05, .35, P.z); } else if (sit > .5) { rx(P, N, 1.48 * smoothstep(.54, .42, P.y), .48, 0.); rx(P, N, -bend * smoothstep(1., .88, y), .92, 0.); }
      else if (P.y < .92) { float d = .92 - P.y, f = d * sin(sw * TH), t = smoothstep(-.09, .09, P.x), s = mix(-f, f, t), sh = max(0., .48 - P.y) * w * .45, b = min(s, 0.) - sh * mix(max(0., -cos(aPose.x)), max(0., cos(aPose.x)), t); P.z += mix(b, max(s, 0.), smoothstep(-.05, .05, P.z)); P.x += sin(aPose.x * 2.) * w * d * .015; } }
    if (al > 1.5) { float r = step(leg, 0.), up = hold * (luck.x < .5 ? r : 1. - r), out_ = lean * r, ph = phone * r, el = .16 + .22 * w + .9 * sit, sh = side * sw * .42 - .02 - .1 * sit; el = mix(mix(mix(el, .5, up), 1.38, out_), 1.75, ph); sh = mix(mix(mix(sh, -2.65, up), .12, out_), -.42, ph);
      if (look > 3.5 && look < 7.5) { sh = dance * (-1.75 + .75 * sin(aPose.x + side * 1.1)) + batting * (-.62) + clap * (-1.05) + cheer * (-2.7 + .16 * sin(aPose.x * 2. + side)); el = dance * (.6 + .35 * sin(aPose.x * 2. + side)) + batting * .4 + clap * .95 + cheer * .25; }
      if (look > 7.5) { sh = mix(mix(-.3 - .1 * luck.x, -.62, pray), -.12, calm); el = mix(mix(.85, 1.72, pray), 1.42, calm); } float e = smoothstep(1.17, 1.05, y); if (kit > 11.5) rx(P, N, .5, .74, .04); rx(P, N, -el * e, 1.11, 0.); P.x -= side * e * (ph * .09 + sit * .06 + up * .05 + batting * .2 + clap * (.18 + .06 * sin(aPose.x * 4.)) + pray * .23 + calm * .24) * min(1., (1.17 - y) * 3.); rx(P, N, sh, 1.395, 0.); }
    if (head) { float q = smoothstep(1.455, 1.51, y); if (kit > 9.5 && kit < 11.5) q *= smoothstep(1.45, 1.55, y); ry(P, N, q * (luck.w - .5) * (.3 + .6 * idle) * (1. - phone)); rx(P, N, q * (phone * .42 + (luck.x - .4) * .14), 1.49, -.01); }
    if (kid && head) { P.xz *= 1.1; P.y += max(0., P.y - 1.47) * .1; }
    if (dance > .5) { P.x += sin(aPose.x) * .07 * clamp(P.y, 0., 1.4); P.y += .05 * abs(sin(aPose.x)); }
    P.y -= (1. - cos(sw * TH)) * .92 + sit * .37 + kneel * .8; float tall = (kid ? .74 + .14 * luck.w : she > .5 ? .9 + .06 * luck.w : .96 + .07 * luck.w); P *= tall; if (sit > .5) P.y += (1. - tall) * -.05; if (!on) P = vec3(0., 1., 0.);
  }\n`
const LISTS = CLOSET
/** For the shadows: the same walk, without the paint. */
export function crowdShadow() { const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = s => { s.vertexShader = LISTS + WHO + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed, N_; person(transformed, N_);') }; return m }
export function crowdMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide })
  m.onBeforeCompile = s => {
    share(s); s.uniforms.uNight = uNight; s.vertexShader = LISTS + WHO + s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal, P_; person(P_, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = P_;')
    s.fragmentShader = 'uniform float uNight;\n' + FACE + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= dress();').replace('#include <normal_fragment_maps>', FOLD).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vBody.x < .5 ? .58 : vBody.x > 2.5 && vBody.x < 4.5 ? .5 : vBody.x > 6.5 ? .2 : .92;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(1., .85, .7) * uNight * .1, mix(vec3(.12), vec3(.62, .58, .5), uNight), vWho.y > 1.5 ? 1. : 0.) * (.35 + .65 * max(0., dot(normal, normalize(vViewPosition)))); if (vBody.x > 6.5) totalEmissiveRadiance += vec3(.25, .32, .4) * step(vRest.z, .0465);')
  }
  return m
}
/** Creases that bend the light and not the shape: at the waist, the elbows, the knees and down a skirt. Gone from fourteen metres on. */
const FOLD = `{ float far = vViewPosition.z, tall = 0., p_ = vBody.x, l_ = abs(vBody.y), y_ = vRest.y; if (far < 14. && p_ > .5 && p_ < 2.5) { float a = atan(vRest.x, vRest.z), s_ = vLuck.x * 6.;
    if (l_ > .5 && l_ < 1.5) tall = .0035 * sin(y_ * 70. + sin(a * 2. + s_) * 2.) * (exp(-pow((y_ - .48) * 9., 2.)) + .8 * exp(-pow((y_ - .1) * 14., 2.)) + .5 * exp(-pow((y_ - .82) * 9., 2.)));
    else if (l_ > 1.5) tall = .003 * sin(y_ * 80. + vRest.z * 60. + s_) * exp(-pow((y_ - 1.13) * 8., 2.));
    else if (vBody.z > 6.5 && vBody.z < 7.5 && vBody.w < .01 && y_ < 1.) tall = .006 * sin(a * 26.) * (1. - smoothstep(.3, .9, abs(a))) + .003 * sin(a * 9. + y_ * 5. + s_);
    else if (vBody.z > 6.5) tall = .0035 * sin((vRest.x * .8 + y_) * 60. + s_);
    else tall = .0032 * sin(a * 7. + sin(y_ * 9. + s_) * 1.6) * smoothstep(1.32, 1.1, y_) + .0028 * sin(y_ * 55. + a * 3. + s_) * exp(-pow((y_ - 1.) * 8., 2.));
    tall *= 1. - smoothstep(6., 14., far); vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), R1 = cross(py, normal), R2 = cross(normal, px); float det = dot(px, R1); vec3 g = sign(det) * (dFdx(tall) * R1 + dFdy(tall) * R2); normal = normalize(abs(det) * normal - g + 1e-9 * normal); } }`
/** Paint on the figures: weave, buttons, belt and borders on the clothes; eyes, brows, lips and beards on the faces. It melts away with distance, before it could flicker. */
const FACE = `varying vec3 vTone, vAlt, vRest; varying vec4 vBody, vLuck; varying vec2 vWho;
  float dot_(vec2 p, vec2 r) { float d = length(p / r), w = max(fwidth(d), .08); return 1. - smoothstep(1. - w, 1. + w, d); }
  float band(float x, float a, float b) { float w = fwidth(x) + 1e-5; return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }
  float edge(float x, float a) { float w = fwidth(x) + 1e-5; return smoothstep(a - w, a + w, x); }
  float fine(float x) { return 1. - smoothstep(.25, .6, fwidth(x)); }
  vec3 dress() {
    vec3 c = vTone, r = vRest; float part = vBody.x, leg = abs(vBody.y), kit = floor(vBody.z + .5), who = floor(vWho.x + .5); bool she = who > 5.5, kid = who == 5. || who == 9.;
    if (part < .5 && leg < .5 && r.y > 1.46 && r.z > .02) {
      float x = abs(r.x), y = r.y; vec3 skin = c; c *= 1. + vec3(.1, -.02, -.04) * dot_(vec2(x - .04, y - 1.545), vec2(.022, .018)) * .6;
      if (!she && !kid && vLuck.y > .45) c = mix(c, vAlt * 1.2 + skin * .1, (vLuck.y > .7 ? .82 : .3) * (1. - smoothstep(1.516, 1.535, y - max(0., x - .03) * 1.6)) * (1. - dot_(vec2(x, y - 1.508), vec2(.021, .008))));
      c = mix(c, skin * .62, .55 * dot_(vec2(x - .031, y - 1.583), vec2(.02, .0125)));
      c = mix(c, vec3(.6, .57, .53), dot_(vec2(x - .031, y - 1.579), vec2(.0128, .0052))); c = mix(c, vec3(.014, .008, .006), dot_(vec2(x - .031, y - 1.5795), vec2(.0058, .0062)));
      c = mix(c, vec3(.015, .01, .009), (she ? .95 : .75) * dot_(vec2(x - .0315, y - 1.5846 + abs(x - .031) * .22), vec2(.0155, .0024))); c = mix(c, fract(vWho.y * .5) > .25 ? vAlt : vAlt * .8, .85 * dot_(vec2(x - .033, y - 1.5985 + abs(x - .033) * .28), vec2(.0175, she ? .0022 : .0038)));
      c = mix(c, she ? mix(skin * vec3(.8, .45, .42), vec3(.3, .04, .05), step(.5, vLuck.w)) : skin * vec3(.68, .48, .45), .8 * dot_(vec2(x, y - 1.508), vec2(.021, .0066))); c = mix(c, skin * .3, .75 * dot_(vec2(x, y - 1.5085), vec2(.0205, .0012)));
      c = mix(c, skin * .3, .7 * dot_(vec2(x - .006, y - 1.5275), vec2(.0035, .002))); c *= 1. - .18 * dot_(vec2(x, y - 1.496), vec2(.014, .004));
      if (!she && !kid && fract(vLuck.x * 5.7) > .5) c = mix(c, vAlt * .9, .9 * dot_(vec2(x, y - 1.5185 + x * .28), vec2(.025, .0052)));
      if (she && !kid && vLuck.z > .4) c = mix(c, vec3(.42, .02, .03), dot_(vec2(x, y - 1.606), vec2(.0036, .0036)));
      if (fract(vLuck.w * 9.1) > .8) { float d = length(vec2(x - .032, (y - 1.578) * 1.15)); c = mix(c, vec3(.02), max(band(d, .0185, .0215), band(y, 1.58, 1.583) * step(x, .0135))); }
    }
    if (part > .5 && part < 1.5) {
      bool arm = leg > 1.; float a = atan(r.x, r.z), u = arm ? r.z * 60. : a * 9., v = r.y * 60., kind = fract(vLuck.x * 13.7); vec3 base = c;
      if (who == 1. || who == 2.) { if (kind > .7) c *= 1. - (who == 2. ? .14 : .32) * fine(u) * step(.7, fract(u)); else if (kind > .35 && who == 1.) { c = mix(c, base * .55, .6 * fine(u * .5) * step(.62, fract(u * .5))); c = mix(c, base * .55, .5 * fine(v * .5) * step(.62, fract(v * .5))); } }
      else if (who == 3. && !arm) { if (kind > .62) c = mix(c, vec3(.75), .8 * band(r.y, 1.215, 1.27) * step(0., r.z)); else if (kind < .2) c = mix(c, base * .4 + .3, step(.5, fract(r.y * 14.)) * fine(r.y * 14.) * .7); }
      else if (who == 7. || who == 8.) { if (kind > .3) { vec2 q = vec2(u, v) * .55; q.x += step(1., mod(q.y, 2.)) * .5; c = mix(c, base * .35 + vec3(.45, .4, .3), .75 * fine(q.x) * fine(q.y) * dot_(fract(q) - .5, vec2(.2, .26))); } if (!arm) c = mix(c, vAlt, .8 * dot_(vec2(r.x, max(0., 1.3 - r.y)), vec2(.032, .14)) * step(0., r.z)); }
      if (!arm) {
        float front = step(0., r.z), neck = who == 3. ? length(vec2(r.x * .8, r.y - 1.5)) - .062 : she ? length(vec2(r.x * .85, r.y - 1.49)) - .085 : max((abs(r.x) - (r.y - 1.4) * .36), 1.405 - r.y); if (kit < .5) c = mix(c, vAlt * 0. + mix(vTone, c, 1.) , 0.);
        if (who == 6.) { c = mix(c, vAlt, (1. - edge(r.y, 1.115))); }
        if (!she && who != 3. && front > .5) { float gap = abs(r.x - .004); c *= 1. - .35 * band(r.x, .011, .0135) * step(r.y, 1.44); vec2 b = vec2(r.x, (fract(r.y * 10.5) - .5) / 10.5); if (who != 4. || r.y > 1.15) c = mix(c, c * .4 + .35, .85 * dot_(b, vec2(.0052))); if (kit < .5) c *= 1. - .3 * band(max(abs(r.x - .082) / .034, abs(r.y - 1.27) / .042), .92, 1.02); }
        if (who == 5. && front > .5 && kit < 1.5) c = mix(c, vAlt, edge(r.y, 1.1) * (1. - edge(abs(r.x), .012 + max(0., 1.44 - r.y) * .045)));
        if (who == 2. && front > .5 && vLuck.w > .5) { c = mix(c, vec3(.03, .07, .2), .9 * band(abs(r.x), .003 + max(0., r.y - 1.15) * .2, .010 + max(0., r.y - 1.15) * .2) * edge(r.y, 1.15)); c = mix(c, vec3(.75), band(r.y, 1.075, 1.15) * (1. - edge(abs(r.x), .026))); }
        if (who == 9.) c *= 1.; if (kit > 1.5 && r.y < .812 && who != 1. && who != 3.) c = mix(c, vAlt, who > 6. && who < 8. ? .8 : 0.);
      }
    }
    if (part > 1.5 && part < 2.5) {
      if (leg < .5 && kit < .5 && !she) { c = mix(c, vec3(.03, .018, .012), band(r.y, .982, 1.03)); if (r.z > 0.) c = mix(c, vec3(.5, .45, .33), band(r.y, .99, 1.014) * band(r.x, -.018, .018)); }
      if (kit > 6.5 && kit < 8.5) { bool sar = who == 6.; vec2 q = vec2((sar && vBody.w < .01 && r.y < 1. ? atan(r.x, r.z) * .17 : r.x) * 22., r.y * 22.); q.x += step(1., mod(q.y, 2.)) * .5; if (vLuck.z > .35 && who != 9.) c = mix(c, vAlt, .75 * fine(q.x) * fine(q.y) * dot_(fract(q) - .5, vec2(.14)));
        float hem = max(smoothstep(.62, .7, vBody.w), sar ? 1. - edge(r.y, .125) : 0.); if (who != 9.) { c = mix(c, vAlt, .92 * hem); if (sar) c = mix(c, vTone * .6, .7 * band(r.y, .098, .106) * step(vBody.w, .1)); } }
      if (leg > .5) { c *= 1. - .16 * band(abs(r.x), .137, .141); if (who == 3. || who == 8.) c *= 1. + .35 * dot_(vec2(r.x * 0. + abs(r.x) - .088, r.y - .66), vec2(.05, .17)) * step(0., r.z); }
    }
    if (part > 2.5 && part < 3.5) { c *= .75 + .5 * fine(r.x * 60.) * (.5 + .5 * sin(r.x * 420. + r.z * 60. + sin(r.y * 40.))); if (kit > 9.5 && kit < 10.5) c *= .55 + .45 * abs(sin(r.y * 75. + abs(r.x) * 40.)); if (she && r.y > 1.655 && abs(r.x) < .0022 && r.z > 0.) c = mix(c, vec3(.35, .12, .08), .6 * (1. - smoothstep(.002, .006, fwidth(r.x)))); }
    if (part > 3.5 && part < 4.5) { if (r.y < .017) c = vTone.r > .3 ? vec3(.5) : vec3(.012); }
    if (part > 5.5 && part < 6.5) { c *= 1. - .45 * band(abs(r.y - (kit < 3.5 ? 1.12 : .86)), .0, .004); }
    return c;
  }
`
