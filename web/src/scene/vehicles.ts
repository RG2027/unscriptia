import * as THREE from 'three'
import { grownUp, Parts } from './geo'

const GLASS = '#3f5560', CREAM = '#f3e8d2', DARK = '#26282e'
function wheels(k: Parts, w: number, zs: number[], r = .32) { for (const z of zs) for (const s of [-1, 1]) { k.cyl(r, r, .22, '#25262a', [s * (w / 2 - .06), r, z], [0, 0, Math.PI / 2], 20); k.cyl(r * .5, r * .5, .24, '#b9b4a8', [s * (w / 2 - .05), r, z], [0, 0, Math.PI / 2], 14) } }
function lights(k: Parts, w: number, l: number, y: number) { for (const s of [-1, 1]) { k.ball(.12, '#fff0c8', [s * w * .34, y, l / 2], [1, 1, .4], 'glow', 7); k.slab(.24, .12, .05, '#ff5a3c', [s * w * .36, y, -l / 2 - .01], undefined, 'glow') } }

/** The black and yellow taxi. */
export function taxi() {
  const k = new Parts(1), B = '#23242a', Y = '#f2b632'; k.box(1.66, .52, 3.8, B, [0, .62, 0], undefined, .16); k.box(1.58, .3, 1.1, B, [0, .86, 1.25], [.05, 0, 0], .12); k.box(1.56, .28, .8, B, [0, .86, -1.45], undefined, .12)
  k.box(1.44, .56, 1.9, GLASS, [0, 1.13, -.15], undefined, .1); for (const s of [-1, 1]) for (const z of [-1.04, -.16, .74]) k.slab(.06, .56, .08, Y, [s * .72, 1.13, z]); k.box(1.52, .16, 2, Y, [0, 1.46, -.15], undefined, .07); k.box(.5, .16, .2, '#ffe9a8', [0, 1.62, .1], undefined, .04, 'glow')
  for (const z of [1.93, -1.93]) k.box(1.6, .13, .12, '#c9c6bd', [0, .45, z], undefined, .04); k.slab(.9, .22, .05, '#c9c6bd', [0, .68, 1.91]); k.slab(1.68, .06, 3.3, Y, [0, .72, 0]); for (let i = 0; i < 2; i++) k.box(1.1, .22, .7, ['#8a5f3c', '#2f7f94'][i], [0, 1.65, -.7 + i * -.05], undefined, .06)
  wheels(k, 1.66, [1.2, -1.2]); lights(k, 1.66, 3.86, .72); return k
}
export function car() {
  const k = new Parts(2), W = '#ffffff', N = '#1b1c20'; k.hull([[-1.86, .34], [1.84, .34], [1.92, .5], [1.86, .72], [1.02, .93], [-1.72, .98], [-1.92, .84], [-1.93, .5]], 1.68, W, .09); k.hull([[-1.66, .93], [1.0, .9], [.32, 1.42], [-1.2, 1.45]], 1.46, GLASS, .08); k.hull([[-1.28, 1.4], [.36, 1.38], [.22, 1.48], [-1.12, 1.51]], 1.34, W, .04)
  for (const s of [-1, 1]) { k.slab(.04, .52, .08, W, [s * .73, 1.17, -.42]); k.slab(.05, .5, .07, W, [s * .71, 1.17, -1.39], [.72, 0, 0]); k.slab(.04, .68, .06, W, [s * .71, 1.16, .66], [-.92, 0, 0]); for (const z of [.42, -.42, -1.2]) k.slab(.012, .44, .012, N, [s * .842, .7, z]); for (const z of [.02, -.8]) k.slab(.03, .03, .16, '#c9c6bd', [s * .85, .82, z]); k.box(.16, .11, .1, W, [s * .9, 1, .62], undefined, .04); k.slab(.02, .1, 2.1, N, [s * .835, .4, 0]) }
  k.slab(1, .15, .04, N, [0, .58, 1.915]); k.slab(1.5, .1, .05, N, [0, .4, 1.92]); k.slab(1.5, .12, .05, N, [0, .42, -1.93]); for (const z of [1.945, -1.95]) k.slab(.46, .11, .02, '#f0ede2', [0, .49, z]); k.slab(.5, .012, .02, N, [.2, .95, 1], [.2, 0, 0])
  wheels(k, 1.72, [1.18, -1.2], .3); lights(k, 1.72, 3.8, .7); return k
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
export function rickshaw() {
  const k = new Parts(4), Y = '#e9ac1c', N = '#2b2c31'; k.hull([[-1.24, .34], [.8, .34], [1.16, .52], [1.08, 1.02], [.95, 1.03], [.78, .5], [-.12, .47], [-.22, .78], [-1.32, .84]], 1.26, N, .05); k.hull([[-1.34, .8], [-1.37, 1.56], [-1.14, 1.8], [.62, 1.8], [.86, 1.66], [.82, 1.6], [.58, 1.71], [-1.08, 1.71], [-1.25, 1.52], [-1.22, .8]], 1.3, Y, .03)
  k.slab(.02, .13, 1.06, Y, [.635, .66, -.72]); k.slab(.02, .13, 1.06, Y, [-.635, .66, -.72]); k.slab(1.04, .56, .025, GLASS, [0, 1.34, .92], [-.2, 0, 0]); k.slab(1.2, .05, .04, N, [0, 1.06, .99]); for (const s of [-1, 1]) { k.slab(.04, .66, .04, N, [s * .57, 1.34, .92], [-.2, 0, 0]); k.slab(.035, .95, .035, N, [s * .6, 1.24, -.18]); k.slab(.05, .03, .95, N, [s * .6, .98, -.7]); k.box(.03, .1, .07, N, [s * .72, 1.24, .95], undefined, .012); k.slab(.6, .42, .02, '#8b8f92', [0, 1.36, -1.365]) }
  k.box(1.04, .14, .44, '#5a2f2c', [0, .86, -.62], undefined, .05); k.box(1.04, .5, .12, '#5a2f2c', [0, 1.12, -1.02], [-.12, 0, 0], .05); k.box(.5, .12, .3, '#2a2523', [0, .74, .1], undefined, .04); k.slab(.6, .05, .05, '#5a5c60', [0, 1, .72]); k.slab(.44, .12, .02, '#efc53a', [0, .5, -1.35]); k.slab(.3, .1, .02, '#efc53a', [0, .62, 1.17])
  // the driver
  k.box(.38, .5, .22, '#a88d5f', [0, 1.05, .1], [.06, 0, 0], .09); k.ball(.1, '#8d5834', [0, 1.44, .14], [.86, 1.2, .98], 'solid', 10); k.ball(.106, '#1d1716', [0, 1.475, .12], [.88, 1.05, 1], 'solid', 10); for (const s of [-1, 1]) { k.box(.09, .1, .5, '#a88d5f', [s * .22, 1.12, .38], [.25, 0, 0], .04); k.ball(.045, '#8d5834', [s * .22, 1.04, .66], undefined, 'solid', 6); k.box(.13, .13, .42, '#4a4640', [s * .13, .82, .3], undefined, .05); k.box(.1, .38, .1, '#4a4640', [s * .13, .62, .5], undefined, .04) }
  k.box(.2, .1, .5, N, [0, .5, 1.12], [-.2, 0, 0], .04); k.cyl(.22, .22, .11, '#1c1d20', [0, .22, 1.06], [0, 0, Math.PI / 2], 14); wheels(k, 1.26, [-.78], .22); k.ball(.1, '#fff0c8', [0, .84, 1.13], [1, 1, .5], 'glow', 9); for (const s of [-1, 1]) k.slab(.12, .1, .03, '#ff5a3c', [s * .5, .68, -1.34], undefined, 'glow'); return k
}
export function scooter() {
  const k = new Parts(5); k.box(.34, .3, 1, '#ffffff', [0, .55, -.2], undefined, .12); k.box(.42, .6, .1, '#ffffff', [0, .62, .45], [-.25, 0, 0], .05); k.box(.3, .1, .7, DARK, [0, .75, -.25], undefined, .04); k.slab(.55, .05, .05, DARK, [0, 1.02, .4]); for (const z of [.62, -.6]) k.cyl(.23, .23, .1, '#25262a', [0, .23, z], [0, 0, Math.PI / 2], 10)
  k.box(.36, .52, .24, '#2f7f94', [0, 1.12, -.2], [.1, 0, 0], .1); k.ball(.135, '#2b2c31', [0, 1.55, -.14], [1, 1.05, 1.1], 'solid', 12); k.slab(.19, .09, .04, GLASS, [0, 1.55, -.005]); for (const s of [-1, 1]) { k.box(.12, .42, .14, '#33343a', [s * .15, .75, .05], [-1.1, 0, 0], .05); k.box(.09, .4, .1, '#2f7f94', [s * .22, 1.2, .1], [-1, 0, 0], .04) } k.ball(.09, '#fff0c8', [0, .85, .52], undefined, 'glow', 6); k.slab(.12, .08, .04, '#ff5a3c', [0, .6, -.72], undefined, 'glow'); return k
}
// --- small helpers shared by trains, trucks and vans ---
const FONT: Record<string, string> = { A: '010 101 111 101 101', B: '110 101 110 101 110', C: '011 100 100 100 011', E: '111 100 110 100 111', H: '101 101 111 101 101', K: '101 101 110 101 101', L: '100 100 100 100 111', M: '10001 11011 10101 10001 10001', N: '1001 1101 1011 1001 1001', O: '111 101 101 101 111', P: '111 101 111 100 100', R: '110 101 110 101 101', S: '011 100 010 001 110', U: '101 101 101 101 111', V: '101 101 101 101 010', 0: '111 101 101 101 111', 1: '010 110 010 010 111', 2: '110 001 010 100 111', 4: '101 101 111 001 001', 7: '111 001 010 010 010', ' ': '00 00 00 00 00' }
/** Hand-painted letters, or the dots of a glowing board: flat strips that look along +z, centred on x, y. Turn them with k.at(). */
export function words(k: Parts, text: string, x: number, y: number, z: number, px: number, color: string, glow = false) {
  const rows = [...text].map(q => (FONT[q] ?? FONT[' ']).split(' ')), wide = rows.reduce((n, r) => n + r[0].length + 1, -1); let at = x - wide * px / 2
  for (const r of rows) { r.forEach((bits, j) => { for (const m of bits.matchAll(/1+/g)) { const w = m[0].length * px; k.add(new THREE.PlaneGeometry(w, px * (glow ? .8 : 1.02)), color, { p: [at + m.index! * px + w / 2, y + (2 - j) * px, z] }, glow ? 'glow' : 'solid', 0); if (glow) bulb(k) } }); at += (r[0].length + 1) * px }
}
/** The last glowing part is a lamp and not a pane: it keeps its colour by day. */
export function bulb(k: Parts) { const a = k.glow[k.glow.length - 1].attributes.color.array as Float32Array; for (let i = 0; i < a.length; i++) a[i] += 4 }
/** An Indian number plate. It looks along +z. */
export function plate(k: Parts, y: number, z: number, yellow = false) { k.slab(.52, .13, .016, yellow ? '#efc53a' : '#f0ede2', [0, y, z]); words(k, 'MH02 ' + (yellow ? 'B 4172' : 'C 2704'), 0, y, z + .012, .0115, '#17181c') }
type P3 = [number, number, number]
const UP = new THREE.Vector3(0, 1, 0)
/** A round bar from one point to another. */
export function rod(k: Parts, a: P3, b: P3, r0: number, r1: number, color: string, seg = 5) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), g = new THREE.CylinderGeometry(r1, r0, d.length(), seg, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); k.add(g, color, { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] }, 'solid', .1) }
const SHIRTS = ['#c8432f', '#e8ae3c', '#2f7f94', '#f3e8d2', '#5f8f56', '#d9698a', '#a9cbd2', '#e9e4d8', '#55688c'], SKIN = ['#8d5834', '#a2683f', '#b5794c', '#7a4a2c']
/** A passenger of about 330 triangles with grown-up measures. He looks along +z before the turn. */
export function rider(k: Parts, at: P3, turn: number, pose: 'stand' | 'hold' | 'sit' | 'lean') {
  const top = k.pick(SHIRTS), low = k.pick(['#2f3448', '#4a4648', '#8a6a4a', '#33506b', '#26282e']), skin = k.pick(SKIN), hair = '#1a1514', she = k.rand() < .28, sit = pose === 'sit', d = sit ? -.4 : 0, arm = k.rand() < .5 ? 1 : -1, long = k.rand() < .45
  k.at(at, turn, () => {
    k.add(new THREE.LatheGeometry([[.15, .8], [.142, .98], [.172, 1.2], [.17, 1.33], [.1, 1.42], [.05, 1.45]].map(q => new THREE.Vector2(...q as [number, number])), 7), top, { p: [0, d, 0], s: [1.08, 1, .7] }); rod(k, [0, 1.4 + d, 0], [0, 1.5 + d, .01], .052, .048, skin)
    k.ball(.1, skin, [0, 1.57 + d, .012], [.86, 1.2, .98], 'solid', 8); k.add(new THREE.SphereGeometry(.107, 8, 4, 0, Math.PI * 2, 0, 1.75), hair, { p: [0, 1.592 + d, -.014], r: [-.3, 0, 0], s: [.9, 1.12, .98] }); k.add(new THREE.ConeGeometry(.017, .042, 4), skin, { p: [0, 1.56 + d, .112] })
    for (const s of [-1, 1]) k.add(new THREE.PlaneGeometry(.022, .011), '#17110f', { p: [s * .034, 1.585 + d, .108], r: [0, s * .3, 0] }, 'solid', 0); k.add(new THREE.PlaneGeometry(.045, .012), she ? '#8f3a34' : hair, { p: [0, she ? 1.515 + d : 1.53 + d, .11] }, 'solid', 0)
    if (she) { rod(k, [0, 1.6 + d, -.1], [.02, 1.2 + d, -.14], .045, .022, hair, 5); k.slab(.13, .62, .02, low, [.1, 1.13 + d, -.135], [0, 0, .1]) }
    for (const s of [-1, 1]) {
      if (sit) { rod(k, [s * .085, .47, -.02], [s * .1, .47, .42], .085, .062, low); rod(k, [s * .1, .5, .41], [s * .1, .06, .4], .06, .045, low) } else { rod(k, [s * .078, .86, 0], [s * .085, .46, .02], .088, .062, low); rod(k, [s * .085, .47, .02], [s * .09, .06, -.01], .062, .045, low) } k.slab(.075, .06, .22, '#2a2523', [s * .095, .03, sit ? .45 : .04])
      const up = (pose === 'hold' || pose === 'lean') && s === arm, S: P3 = [s * .19, 1.35 + d, 0], E: P3 = up ? [s * .32, pose === 'hold' ? 1.52 : 1.28, .14] : [s * .25, 1.08 + d, sit ? .06 : -.02], H: P3 = up ? [s * (pose === 'hold' ? .2 : .36), pose === 'hold' ? 1.84 : 1.5, .2] : sit ? [s * .1, .95 + d, .28] : [s * .24, .84, .08]; rod(k, S, E, .056, .044, top); rod(k, E, H, .04, .028, long ? top : skin); k.add(new THREE.OctahedronGeometry(.05), skin, { p: H, s: [.8, 1.2, .8] })
    }
  })
}
type Body = { L: number; X: number; floor: number; foot: number; roof: number; doors: number[]; dw: number; dh: number; wins: number[]; ww: number; wy: [number, number]; skin: string; band: string; by: [number, number]; trim: string; ty: [number, number]; bay: number[]; full: number }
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
      k.slab(T + .02, roof - dh, dw, o.skin, [s * wx, (roof + dh) / 2, z]); k.slab(T + .04, .05, dw, STEEL, [s * wx, dh, z]); k.slab(.2, .05, dw, '#8b8d8a', [s * (X + .02), floor - .03, z]); k.slab(.06, floor - foot + .06, dw, o.skin, [s * wx, (floor + foot) / 2 - .06, z]); k.slab(.205, .012, dw, '#e0b23a', [s * (X + .02), floor - .002, z]); rod(k, [s * (X - .32), floor, z], [s * (X - .32), roof, z], .02, .02, '#e2e0d6', 6)
    }
    rod(k, [s * .46, roof - .32, -H + .4 + (end < 0 ? 1.7 : 0)], [s * .46, roof - .32, H - .4 - (end > 0 ? 1.7 : 0)], .016, .016, '#e2e0d6', 5)
  }
  const free = (z: number) => !end || z * end < (H - 2.1)
  for (let i = 0; i < 11; i++) { const z = -H + .9 + i * (L - 1.8) / 10; if (free(z)) for (const s of [-1, 1]) { rod(k, [s * .46, roof - .48, z], [s * .46, roof - .32, z], .011, .011, '#4a4c50', 3); k.add(new THREE.TorusGeometry(.055, .012, 3, 6), '#e9e6dc', { p: [s * .46, roof - .53, z], r: [0, Math.PI / 2, 0] }) } }
  for (let i = 0; i < 6; i++) { const z = -H + 1.7 + i * (L - 3.4) / 5; if (free(z)) { k.slab(.16, .035, 1.25, '#fff4d8', [0, roof - .055, z], undefined, 'glow'); bulb(k) } }
  let room = 13; const some = (chance: number, p: P3, turn: number, pose: 'stand' | 'hold' | 'sit' | 'lean') => { if (k.rand() < chance && room-- > 0) rider(k, p, turn, pose) }
  for (const z of o.doors) for (const s of [-1, 1]) if (free(z)) { some(o.full, [s * (X - .24), floor, z + k.rand(.36, .46) * k.pick([-1, 1])], s * Math.PI / 2 + k.rand(-.5, .5), k.rand() < .6 ? 'lean' : 'stand'); some(o.full * .5, [s * .42, floor, z + k.rand(-.6, .6)], k.rand(0, 6.3), 'hold') }
  // benches across the coach, back to back, with a passage down the middle
  const seat = X - .62; for (const m of o.bay) for (const s of [-1, 1]) for (const e of [-1, 1]) if (free(m + e * 1.6)) { const x = s * (X - .1 - seat / 2); k.slab(seat, .05, .84, '#3d6f86', [x, floor + .44, m + e * 1.2]); k.slab(seat, .62, .045, '#3d6f86', [x, floor + .78, m + e * 1.2]); k.slab(.04, .44, .7, '#8b8d8a', [x - s * seat * .45, floor + .22, m + e * 1.2]); for (const f of [-1, 1]) some(o.full * .5, [x + s * .08, floor, m + e * 1.2 + f * .16], f > 0 ? 0 : Math.PI, 'sit') }
  // the ends: a wall with a dark gangway, or the cab
  for (const e of [-1, 1]) if (e !== end) { k.slab(X * 2 - .1, roof - foot, .08, o.skin, [0, (roof + foot) / 2, e * (H - .05)]); k.slab(.9, 1.95, .03, '#55575a', [0, floor + 1, e * (H - .1)]); k.slab(1.1, 2.1, .03, D, [0, floor + 1.02, e * (H - .002)]); k.slab(.24, .2, .24, '#1c1d20', [0, floor - .3, e * (H + .03)]) }
  if (end) k.slab(X * 2 - .1, roof - floor, .06, IN, [0, (roof + floor) / 2, cab])
  // below the floor: frame, boxes, bogies
  for (const s of [-1, 1]) k.slab(.1, .22, L - .3, '#33343a', [s * (X - .3), floor - .2, 0]); const mid = o.bay.length ? L * .13 : 0; for (const [z, l, x] of [[-mid, 1.7, .55], [mid * .5, 1.2, -.6], [mid * 1.3, .8, .6]]) k.slab(.95, .42, l, '#3b3d42', [x, floor - .5, z])
  const bz = L * .353, r = floor * .47; for (const z of [-bz, bz]) { for (const s of [-1, 1]) { k.slab(.1, .16, 3 * L / 20.4, '#3a3b40', [s * (X - .52), r + .06, z]); k.box(.16, .3, .3, '#55575c', [s * (X - .5), r + .1, z], undefined, 0); for (const e of [-1, 1]) { k.cyl(r, r, .13, '#55514d', [s * .8, r + .02, z + e * L * .059], [0, 0, Math.PI / 2], 16); k.slab(.14, .2, .24, '#2a2b30', [s * (X - .5), r + .02, z + e * L * .059]) } } }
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
/** One coach of the older, shorter local train: cream and purple, doors always open, people in the doorways. */
export function coach(end: 0 | 1 | -1) {
  const k = new Parts(6 + end), o: Body = { L: 12.3, X: 1.36, floor: .83, foot: .72, roof: 3.42, doors: [-3.6, 0, 3.6], dw: 1.35, dh: 3.0, wins: [-5.4, -1.8, 1.8, 5.4], ww: .98, wy: [1.95, 2.75], skin: CREAM, band: '#7a4a78', by: [.94, 1.56], trim: '#e8ae3c', ty: [1.6, 1.68], bay: [], full: .8 }
  carriage(k, o, end); if (end) cabFront(k, o, end, 'LOCAL')
  if (end !== -1) { for (const s of [-1, 1]) k.slab(.05, .05, 1.4, '#5a5c60', [s * .5, 4.05, 0], [.7, 0, 0]); k.slab(1.6, .06, .2, '#5a5c60', [0, 4.5, .5]) } return k
}

/** People of the crowd: simple figures that a small shader program makes walk, stand or sit. One mesh holds every garment and bag; each person shows only his own (see crowdMaterial). */
export function crowdGeometry(saree: boolean) {
  const pos: number[] = [], rest: number[] = [], nor: number[] = [], body: number[] = []
  const turn = (r: [number, number][], n: number, a = 0, l = Math.PI * 2) => new THREE.LatheGeometry(r.map(q => new THREE.Vector2(...q)), n, a, l)
  // part: 0 skin, 1 top, 2 trousers or skirt, 3 hair, 4 dark, 5 lower sleeve, 6 bag. leg: 1 or -1 for legs, 2 or -2 for arms, 0 for the body.
  // kit: 0 everybody, 1 collar, 2 shirt tail or kurta, 3 backpack, 4 shoulder bag, 7 saree, 8 long kurta and shawl, 9 bun, 10 plait. trim: 1 at the border of a cloth, and 2 more for a woman.
  const add = (g: THREE.BufferGeometry, p: number, l: number, x: number, y: number, z: number, s: [number, number, number] = [1, 1, 1], rz = 0, kit = 0, trunk = false, rx = 0) => {
    const q = (g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(...s)))
    const head = l === 0 && y > 1.3; grownUp(q, head, trunk || l === 0 && y < .1 && !head); const a = q.attributes.position, n = q.attributes.normal, t = q.attributes.trim
    // Garments that only some wear are folded into one point for the shadow pass, which knows nothing of the shader below.
    for (let i = 0; i < a.count; i++) { const v = [a.getX(i), a.getY(i), a.getZ(i)]; rest.push(...v); if (kit && kit !== 7) pos.push(0, 1, 0); else pos.push(...v); nor.push(n.getX(i), n.getY(i), n.getZ(i)); body.push(p, l, kit, (t ? t.getX(i) : 0) + (saree ? 2 : 0)) }
  }
  const TORSO: [number, number][] = [[.19, .66], [.2, .72], [.185, .86], [.2, 1.03], [.195, 1.13], [.14, 1.2], [.06, 1.235]]
  const round = (y: number) => { if (y < .66) return .19 + (.66 - y) * .09; for (let i = 1; i < TORSO.length; i++) if (y <= TORSO[i][0 + 1]) { const a = TORSO[i - 1], b = TORSO[i], k = (y - a[1]) / (b[1] - a[1]); return a[0] + (b[0] - a[0]) * k } return .06 }
  /** Cloth laid over the body: rows of (angle from the front, lower edge, upper edge), and rows of two free points. */
  const drape = (rows: ([number, number, number] | [P3, P3])[], part: number, kit: number, out = .014, N = 4) => {
    const grid = rows.map(r => Array.from({ length: N + 1 }, (_, j) => { const k = j / N; if (r.length === 2) return new THREE.Vector3(...r[0]).lerp(new THREE.Vector3(...r[1]), k); const y = r[1] + (r[2] - r[1]) * k, q = round(y) + out; return new THREE.Vector3(Math.sin(r[0]) * q, y, Math.cos(r[0]) * q * .76) })), v: number[] = [], t: number[] = [], ix: number[] = []
    grid.forEach(r => r.forEach((p, j) => { v.push(p.x, p.y, p.z); t.push(j === 0 || j === N ? 1 : 0) })); for (let i = 0; i < grid.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j, b = a + 1, c = a + N + 1, d = c + 1; ix.push(a, c, b, b, c, d) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('trim', new THREE.Float32BufferAttribute(t, 1)); g.setIndex(ix); g.computeVertexNormals(); const back = g.clone(); back.setIndex(ix.map((_, i) => ix[i - i % 3 + 2 - i % 3])); const n = back.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); add(g, part, 0, 0, 0, 0, undefined, 0, kit); add(back, part, 0, 0, 0, 0, undefined, 0, kit)
  }
  const step = saree ? 3 : 1
  for (const s of [1, -1]) {
    add(turn([[.05, .07], [.06, .1], [.06, .22], [.064, .3], [.062, .38], [.068, .44], [.077, .54], [.084, .62], [.08, .7]], 10), 2, s * step, s * .1, 0, 0); add(new THREE.SphereGeometry(.09, 9, 6), 4, s * step, s * .104, .045, .045, [.64, .5, 1.45])
    add(turn([[.061, -.1], [.067, 0], [.071, .05], [.062, .1], [.036, .128], [0, .138]], 10), 1, s * 2, s * .229, 1.07, 0, undefined, s * .12); add(new THREE.CylinderGeometry(.053, .04, .28, 9, 2), 5, s * 2, s * .262, .845, 0, undefined, s * .1); add(new THREE.SphereGeometry(.044, 8, 6), 0, s * 2, s * .278, .675, .005, [.7, 1.5, .85]); add(new THREE.SphereGeometry(.018, 5, 4), 0, s * 2, s * .262, .685, .038, [.8, 1.9, .9])
  }
  add(turn(TORSO, 16), 1, 0, 0, 0, 0, [1, 1, .74]); add(new THREE.CylinderGeometry(.186, .165, .09, 14), 2, 0, 0, .625, 0, [1, 1, .74])
  // the tail of a shirt, or a kurta: the shader pulls it to its length
  add(turn([[.262, .3], [.25, .42], [.232, .55], [.216, .66], [.205, .74], [.19, .84]], 14), 1, 0, 0, 0, 0, [1, 1, .8], 0, saree ? 8 : 2)
  if (saree) {
    add(turn([[.235, .04], [.222, .2], [.224, .42], [.225, .6], [.207, .74], [.19, .84]], 16), 2, 0, 0, 0, 0, [1, 1, .85], 0, 7)
    drape([[-2.3, .7, .84], [-1.5, .7, .9], [-.9, .76, .99], [-.35, .84, 1.09], [.15, .93, 1.16], [.5, 1.02, 1.195], [[.2, 1.13, .1], [.085, 1.235, .06]], [[.205, 1.175, 0], [.08, 1.262, -.01]], [[.2, 1.13, -.11], [.05, 1.21, -.09]], [[.19, 1.0, -.172], [.02, 1.05, -.178]], [[.18, .8, -.18], [.0, .82, -.2]], [[.18, .62, -.2], [-.01, .62, -.222]], [[.19, .4, -.215], [-.02, .4, -.236]]], 2, 7)
    drape([[[-.2, .72, -.2], [-.08, .72, -.215]], [[-.2, 1.0, -.172], [-.07, 1.02, -.175]], [[-.19, 1.15, -.09], [-.07, 1.215, -.085]], [[-.18, 1.185, .02], [-.065, 1.262, .02]], [[-.13, 1.08, .165], [-.04, 1.16, .15]], [[-.06, .99, .185], [-.02, 1.09, .176]], [[.06, .99, .185], [.02, 1.09, .176]], [[.13, 1.08, .165], [.04, 1.16, .15]], [[.18, 1.185, .02], [.065, 1.262, .02]], [[.19, 1.15, -.09], [.07, 1.215, -.085]], [[.2, 1.0, -.172], [.07, 1.02, -.175]], [[.2, .72, -.2], [.08, .72, -.215]]], 2, 8)
    add(new THREE.SphereGeometry(.12, 9, 6), 3, 0, 0, 1.5, -.25, [1, 1, .8], 0, 9); add(turn([[.012, .72], [.03, .78], [.036, .95], [.044, 1.12], [.05, 1.3], [.03, 1.42]], 7), 3, 0, 0, 0, -.225, undefined, 0, 10, false, .06)
  } else add(turn([[.107, 1.218], [.098, 1.245], [.082, 1.272]], 12, .42, Math.PI * 2 - .84), 1, 0, 0, 0, .004, [1, 1, .92], 0, 1)
  add(new THREE.CylinderGeometry(.06, .07, .14, 8), 0, 0, 0, 1.26, 0)
  const face = new THREE.SphereGeometry(.232, 16, 12), fp = face.attributes.position; for (let i = 0; i < fp.count; i++) { const y = fp.getY(i) / .232, z = fp.getZ(i) / .232, k = y < 0 ? 1 - .34 * y * y : 1, chin = y < -.45 && z > 0 ? (-.45 - y) * z * .1 : 0; fp.setX(i, fp.getX(i) * k); fp.setZ(i, fp.getZ(i) * (1 - (1 - k) * .5) + chin) } face.computeVertexNormals(); add(face, 0, 0, 0, 1.475, 0, [1, 1.06, .98])
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(.045, 6, 5), 0, 0, s * .228, 1.465, 0, [.5, 1.1, .8]); add(new THREE.ConeGeometry(.034, .13, 5), 0, 0, 0, 1.455, .226, [1, 1, 1.1], 0, 0, false, -.22); add(new THREE.SphereGeometry(.236, 16, 8, 0, Math.PI * 2, 0, 1.78), 3, 0, 0, 1.505, -.045, [1.02, 1.06, 1.02], 0, 0, false, -.4)
  // a backpack with its straps for men, and a bag on a long strap
  if (!saree) { add(new THREE.SphereGeometry(.17, 10, 8), 6, 0, 0, .97, -.23, [.95, 1.25, .62], 0, 3, true); add(new THREE.SphereGeometry(.1, 8, 6), 6, 0, 0, .88, -.33, [1.05, .9, .5], 0, 3, true); for (const s of [-1, 1]) add(new THREE.TorusGeometry(.195, .02, 4, 16).rotateY(Math.PI / 2), 6, 0, s * .125, 1.035, 0, [1.3, 1, .88], 0, 3, true) }
  add(new THREE.BoxGeometry(.27, .22, .085), 6, 0, .15, .66, -.225, undefined, .06, 4, true); add(new THREE.BoxGeometry(.26, .12, .012), 6, 0, .147, .71, -.273, undefined, .06, 4, true)
  drape([[1.9, .7, .73], [1.3, .76, .795], [.8, .85, .885], [.4, .94, .975], [0, 1.03, 1.065], [-.35, 1.1, 1.135], [[-.14, 1.15, .135], [-.11, 1.165, .13]], [[-.15, 1.215, .03], [-.115, 1.232, .03]], [[-.15, 1.17, -.09], [-.115, 1.19, -.09]], [-2.75, 1.08, 1.12], [-3.14, .98, 1.02], [-3.5, .86, .9], [-3.8, .74, .78]], 6, 4, .024, 1)
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('rest', new THREE.Float32BufferAttribute(rest, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('body', new THREE.Float32BufferAttribute(body, 4)); return g
}
/** The walk: aPose is (phase of the step, 0 standing to 1 walking, 1 sitting). What somebody wears and carries follows from his number and his colours. */
export function crowdMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: .88 })
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute vec4 body; attribute vec3 rest, aTop, aLow, aSkin, aHair, aPose; varying vec3 vTone, vAlt, vRest; varying vec4 vBody, vLuck; varying float vShe;\nvoid rx(inout vec3 p, inout vec3 n, float a, float y0, float z0){ float c = cos(a), q = sin(a); p.yz -= vec2(y0, z0); p.yz = vec2(c * p.y - q * p.z, q * p.y + c * p.z); p.yz += vec2(y0, z0); n.yz = vec2(c * n.y - q * n.z, q * n.y + c * n.z); }\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal; vec3 P = rest; float part = body.x, leg = body.y, kit = body.z;
        vec4 luck = fract(sin(vec4(1.3, 2.7, 4.1, 5.9) * (float(gl_InstanceID) + 1.) + aTop.xyzx * 7.) * vec4(437.58, 527.13, 319.77, 611.93));
        float she = step(1.5, body.w), kameez = she * step(.62, luck.x), full = step(.58, luck.w), kurta = (1. - she) * step(.8, luck.y), tail = kurta + step(.42, luck.y) * (1. - kurta);
        vec3 bag = luck.w < .3 ? vec3(.02, .022, .03) : luck.w < .55 ? vec3(.05, .07, .14) : luck.w < .8 ? vec3(.16, .07, .035) : aLow * .5 + .03;
        vTone = part < .5 ? aSkin : part < 1.5 ? aTop : part < 2.5 ? aLow : part < 3.5 ? aHair : part < 4.5 ? vec3(.03, .025, .025) : part < 5.5 ? (she > .5 ? (kameez * full > .5 ? aTop : aSkin) : max(full, kurta) > .5 ? aTop : aSkin) : bag;
        if (abs(leg) > 2.5 && kameez < .5 && part < 3.) vTone = aSkin;
        vAlt = part > 1.5 && part < 2.5 ? mix(aTop, vec3(.75, .48, .12), step(.45, luck.z)) : aHair; vRest = rest; vBody = vec4(part, leg, kit, body.w - 2. * she); if (part > 4.5 && part < 5.5) vBody.x = distance(vTone, aTop) < .0001 ? 1. : 0.; if (abs(leg) > 2.5 && kameez < .5 && part < 3.) vBody.x = 0.; vLuck = luck; vShe = she + kameez;
        bool on = kit < .5 || (kit < 1.5 ? luck.x < .78 : kit < 2.5 ? tail > .5 : kit < 3.5 ? luck.z < .2 : kit < 4.5 ? luck.z > .72 : kit < 7.5 ? kameez < .5 : kit < 8.5 ? kameez > .5 : kit < 9.5 ? luck.w < .55 : luck.w >= .55);
        bool cloth = abs(leg) < .5 && (kit > 6.5 && kit < 8.5 || kit > 1.5 && kit < 2.5 || part > 1.5 && part < 2.5);
        if (part > .5 && part < 1.5 && cloth) { float len = she > .5 ? .92 : kurta > .5 ? .78 : .46, y0 = .974; if (P.y < y0) { float k = (y0 - P.y) / .626; P.y = y0 - (y0 - P.y) * len; P.xz *= 1. - (1. - len) * k * .2; } }
        if (P.y < 1.4) P.xz *= .95 + .15 * fract(luck.y * 7.3) + .07 * exp(-pow((P.y - 1.) * 5., 2.)) * step(.7, luck.z);
        float sw = sin(aPose.x) * aPose.y, side = sign(leg), stride = she > .5 && kameez < .5 ? .3 : kurta + kameez > .5 ? .4 : .5;
        if (cloth && P.y < .9) { float k = (.9 - P.y); P.z *= 1. + abs(sw) * k * (kit > 1.5 && kit < 7. ? 1.3 : .9); }
        if (abs(leg) > .5 && abs(leg) < 1.5 || abs(leg) > 2.5) { float knee = aPose.z * 1.42 + max(0., side * cos(aPose.x)) * 1.6 * stride * aPose.y; if (P.y < .464) rx(P, objectNormal, knee, .464, 0.); rx(P, objectNormal, -side * sw * stride - aPose.z * 1.45, .835, 0.); }
        if (abs(leg) > 1.5 && abs(leg) < 2.5) { if (P.y < 1.13) rx(P, objectNormal, -(.12 + .22 * aPose.y + .5 * aPose.z), 1.13, 0.); rx(P, objectNormal, side * sw * .5 - aPose.z * .55 - .06 + .08 * aPose.y, 1.33, 0.); }
        if (cloth) { P.z += sw * .05 * (1. - P.y); if (aPose.z > .5 && P.y < .835) { P.z += (.835 - P.y) * .75; P.y = mix(P.y, .835, .45); } }
        P.y += abs(cos(aPose.x)) * .025 * aPose.y - aPose.z * .285; if (!on) P = vec3(0., 1., 0.);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = P;')
    s.fragmentShader = FACE + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= dress();')
  }
  return m
}
/** Paint on the figures: weave, buttons, belt and borders on the clothes; eyes, brows, lips and beards on the faces. It melts away with distance, before it could flicker. */
const FACE = `varying vec3 vTone, vAlt, vRest; varying vec4 vBody, vLuck; varying float vShe;
  float dot_(vec2 p, vec2 r) { float d = length(p / r), w = max(fwidth(d), .08); return 1. - smoothstep(1. - w, 1. + w, d); }
  float band(float x, float a, float b) { float w = fwidth(x) + 1e-5; return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }
  float fine(float x) { return 1. - smoothstep(.25, .6, fwidth(x)); }
  vec3 dress() {
    vec3 c = vTone, r = vRest; float part = vBody.x, leg = abs(vBody.y), kit = vBody.z; bool she = vShe > .5, kameez = vShe > 1.5;
    if (part < .5 && leg < .5 && r.y > 1.47 && r.z > .02) {
      float x = abs(r.x), y = r.y; vec3 skin = c;
      if (!she && vLuck.y > .62) c = mix(c, vAlt * 1.2 + skin * .12, (vLuck.y > .82 ? .85 : .35) * (1. - smoothstep(1.53, 1.548, y - x * .35)) * (1. - dot_(vec2(x, y - 1.521), vec2(.021, .008))));
      c = mix(c, skin * .72, .5 * dot_(vec2(x - .033, y - 1.582), vec2(.021, .014)));
      c = mix(c, vec3(.78, .74, .69), dot_(vec2(x - .033, y - 1.579), vec2(.0145, .0068))); c = mix(c, vec3(.018, .011, .008), dot_(vec2(x - .033, y - 1.579), vec2(.0066, .0068)));
      c = mix(c, vec3(.02, .014, .012), .85 * dot_(vec2(x - .034, y - 1.5865 + abs(x - .034) * .25), vec2(.017, .0028))); c = mix(c, vAlt * .8, .85 * dot_(vec2(x - .035, y - 1.6 + abs(x - .035) * .3), vec2(.02, she ? .0028 : .0045)));
      c = mix(c, she ? vec3(.36, .07, .06) : skin * vec3(.72, .5, .46), .85 * dot_(vec2(x, y - 1.521), vec2(.021, .0065))); c = mix(c, skin * .35, .7 * dot_(vec2(x, y - 1.5215), vec2(.02, .0013)));
      if (!she && fract(vLuck.x * 5.7) > .5) c = mix(c, vAlt * .9, .92 * dot_(vec2(x, y - 1.5355 + x * .3), vec2(.027, .0062)));
      if (she && vLuck.z > .4) c = mix(c, vec3(.42, .02, .03), dot_(vec2(x, y - 1.612), vec2(.0045, .0045)));
      if (fract(vLuck.w * 9.1) > .78) { float d = length(vec2(x - .034, (y - 1.578) * 1.15)); c = mix(c, vec3(.02), max(band(d, .0205, .0245), band(y, 1.58, 1.584) * step(x, .014))); }
    }
    if (part > .5 && part < 1.5) {
      float u = leg > 1. ? r.x * 34. : atan(r.x, r.z) * 6.5, v = r.y * 34., kind = fract(vLuck.x * 13.7);
      if (kind > .8) c *= 1. - .3 * fine(u) * step(.72, fract(u)); else if (kind > .64) c *= (1. - .2 * fine(u) * step(.6, fract(u))) * (1. - .2 * fine(v) * step(.6, fract(v)));
      else if (she && kind > .2) c = mix(c, vec3(.8, .62, .3), .7 * fine(u * 1.5) * dot_(fract(vec2(u, v) * 1.5) - .5, vec2(.16)));
    }
    if (part > .5 && part < 1.5 && leg < .5 && !she) {
      if (vLuck.x < .78 && r.z > 0.) { c *= 1. - .4 * band(r.x, .012, .0145); vec2 b = vec2(r.x, (fract(r.y * 10.5) - .5) / 10.5); c = mix(c, c * .4 + .35, .8 * dot_(b, vec2(.0055)) * step(.74, r.y)); if (kit < .5) c *= 1. - .3 * max(band(max(abs(r.x - .085) / .034, abs(r.y - 1.2) / .04), .9, 1.02), 0.); }
      if (kit < .5 && vLuck.y < .42) { c = mix(c, vec3(.035, .02, .014), band(r.y, .7, .802)); if (r.z > 0.) c = mix(c, vec3(.55, .47, .3), band(r.y, .77, .798) * band(r.x, -.02, .02)); }
    }
    if (part > 1.5 && part < 2.5 && she) {
      if (kit > 6.5 && kit < 7.5 && !(kameez)) { float a = atan(r.x, r.z); if (r.y < .95 && vBody.w < .01) c *= 1. - .16 * fine(a * 4.) * (.5 + .5 * sin(a * 25.)) * (1. - smoothstep(.2, 1.3, abs(a))); }
      vec2 q = vec2(r.x * 16. + step(1., mod(r.y * 16., 2.)) * .5, r.y * 16.); if (leg < .5 && vLuck.z > .5) c = mix(c, vAlt, .75 * fine(q.x) * fine(q.y) * dot_(fract(q) - .5, vec2(.13)));
      if (leg < .5) { float hem = max(smoothstep(.6, .68, vBody.w), kit < 7.5 ? 1. - smoothstep(.115, .125, r.y) : 0.); c = mix(c, vAlt, .9 * hem); }
    }
    if (part > 1.5 && part < 2.5 && !she && leg > .5) c *= 1. - .22 * band(abs(r.z), .0, .004);
    if (part > 2.5 && part < 3.5) c *= .82 + .3 * fine(r.x * 90.) * (.5 + .5 * sin(r.x * 560. + r.y * 60.));
    return c;
  }
`
