import * as THREE from 'three'
import type { Layout } from '../../net'
import type { Pose, Ride } from '../aboard'
import { Parts, uNight } from '../geo'
import { bulb, driver, rod } from '../vehicles'
import { weekday } from '../real/busy'
import { BUS_IN as B, BUS_SPOTS, inBus, LAST, leaves, PAIRS, road } from '../road'
import { Riders } from './riders'
import { cabinMat, FONT, Shell } from './shape'

// A red city bus from inside: two doors on the left, seats two by two, straps, the driver at his wheel, a lamp board with the next stop, and people who get in and out. Our own design after the buses of Mumbai.
const F = B.floor, R = B.roof, X = B.x, RED = '#c5281f', WALL = '#dcd9cc', STEEL = '#c3c4c0', BAR = '#e0b23a', N = '#1b1c20', SEAT = '#2f5f9a', SEAT2 = '#3a6fae'
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1)
/** Windows: the middle of each pane, and the sides that have them. The left side is open at the doors. */
const PANES = [-4.32, -3.16, -2.0, -.84, .32, 1.48, 2.64, 4.32], WIN: [number, number] = [1.62, 2.58], PANE = 1.06, LEFT = [-4.32, -3.16, -1.98, .58, 1.74, 2.88]
/** Where the straps hang: x, z. */
const STRAPS: [number, number][] = [-1, 1].flatMap(s => Array.from({ length: 17 }, (_, i) => [s * .3, 3.0 - i * .43] as [number, number]))
function body(k: Parts) {
  const L = 10.4, T = .06, wx = X + T / 2, wall = (s: number, y0: number, y1: number, z0: number, z1: number) => { if (z1 - z0 < .02) return; k.slab(T, y1 - y0, z1 - z0, RED, [s * wx, (y0 + y1) / 2, (z0 + z1) / 2]); k.slab(.012, y1 - y0, z1 - z0, WALL, [s * (X - .004), (y0 + y1) / 2, (z0 + z1) / 2]) }
  k.slab(X * 2, .08, L, '#5d5f62', [0, F - .04, 0]); k.slab(X * 2, .05, L, '#f4f2e8', [0, R + .025, 0]); k.box(2.44, .16, L + .7, '#e9e2d2', [0, R + .13, .2], undefined, .06)
  // side walls with sliding windows: two panes in a frame, one pushed open, and three bars below
  for (const s of [-1, 1]) {
    const list = s > 0 ? LEFT : PANES, doors = s > 0 ? B.doors : [], ends = [-5.2, ...doors.slice().reverse().flatMap(d => [d - B.dw / 2, d + B.dw / 2]), 5.2]
    for (let i = 0; i < ends.length; i += 2) { const a = ends[i], b = ends[i + 1], mine = list.filter(z => z > a && z < b); wall(s, .5, WIN[0], a, b); wall(s, WIN[1], R + .1, a, b); let from = a; for (const z of mine) { wall(s, WIN[0], WIN[1], from, z - PANE / 2); from = z + PANE / 2 } wall(s, WIN[0], WIN[1], from, b) }
    for (const d of doors) wall(s, 2.86, R + .1, d - B.dw / 2, d + B.dw / 2)
    for (const z of list) { const y = (WIN[0] + WIN[1]) / 2, h = WIN[1] - WIN[0]; for (const e of [-1, 1]) { k.slab(.07, h, .035, '#8a8f92', [s * wx, y, z + e * (PANE / 2 - .015)]); k.slab(.07, .035, PANE, '#8a8f92', [s * wx, y + e * (h / 2 - .015), z]) } k.slab(.03, h - .05, .03, '#8a8f92', [s * wx, y, z + .06]); for (const j of [.09, .19]) rod(k, [s * (wx + .01), WIN[0] + j, z - PANE / 2], [s * (wx + .01), WIN[0] + j, z + PANE / 2], .009, .009, STEEL, 4); k.slab(.014, .06, PANE, '#c9c6bd', [s * (X - .012), WIN[0] - .03, z]) }
    k.slab(.01, .035, 8.2, '#8b8d8a', [s * (X - .012), F + .5, -.9]); k.slab(.05, .05, 8.6, '#b9bbb6', [s * (X - .02), F + .03, -.8])
  }
  // the back: a wide window over the last bench, closed
  k.slab(X * 2, 1.15, .06, RED, [0, 1.08, -5.2]); k.slab(X * 2, .5, .06, RED, [0, 2.85, -5.2]); k.slab(X * 2, 1.13, .012, WALL, [0, 1.08, -5.165]); k.slab(X * 2, .48, .012, WALL, [0, 2.85, -5.165]); for (const x of [-1.1, 0, 1.1]) k.slab(x ? .16 : .04, 1, .06, RED, [x, 2.12, -5.2]); k.slab(2.1, .04, .05, '#8a8f92', [0, 1.66, -5.17])
  // the front: the frame of the windscreen, dashboard, wipers, mirrors outside
  k.slab(X * 2, .92, .06, RED, [0, .98, 5.2]); k.slab(X * 2, .42, .08, WALL, [0, 2.88, 5.17]); for (const x of [-1.13, 1.13]) k.slab(.09, 1.3, .08, '#2b2d33', [x, 2.05, 5.19]); k.slab(.035, 1.26, .05, '#2b2d33', [0, 2.05, 5.2]); for (const x of [-.55, .55]) k.slab(.014, .62, .014, N, [x, 1.72, 5.235], [0, 0, x > 0 ? .5 : -.5])
  k.box(2.24, .34, .42, '#33363c', [0, F + .72, 4.98], [-.12, 0, 0], .06); k.box(.95, .24, .3, '#26282e', [-.62, F + .96, 4.9], [-.35, 0, 0], .06); for (const [x, r] of [[-.82, .075], [-.62, .075], [-.45, .045]]) { k.cyl(r, r, .012, '#e8e6da', [x, F + 1.0, 4.765], [Math.PI / 2 - .35, 0, 0], 16); k.slab(.007, r * .85, .008, '#c8322a', [x + r * .2, F + 1.01, 4.755], [-.35, 0, -.7]) } for (let i = 0; i < 6; i++) k.slab(.035, .02, .02, i % 3 ? '#d8d6ca' : '#e0552f', [-.36 + i * .055, F + .95, 4.77]); k.ball(.02, '#3dff7a', [-.72, F + 1.06, 4.76], undefined, 'glow', 6)
  for (const s of [-1, 1]) { k.box(.1, .4, .22, N, [s * 1.42, 2.25, 5.3], undefined, .04); k.slab(.19, .36, .01, '#b9c8ce', [s * 1.42, 2.25, 5.185]); rod(k, [s * 1.2, 2.5, 5.2], [s * 1.4, 2.42, 5.3], .014, .014, N, 5) } k.box(.46, .15, .05, N, [-.1, 2.6, 5.06], [.2, 0, 0], .03); k.slab(.42, .12, .008, '#b9c8ce', [-.1, 2.6, 5.03], [.2, 0, 0])
  // the driver: his seat, the half wall behind him with a grille, the box of his fan
  const D = B.cab; k.box(.52, .1, .5, '#2f3a46', [-.62, F + .5, 4.06], undefined, .04); k.box(.52, .62, .1, '#2f3a46', [-.62, F + .84, 3.8], [-.1, 0, 0], .04); k.slab(.4, .44, .36, '#3a3d43', [-.62, F + .24, 4.06]); k.slab(1.16, .92, .04, '#b9bbb6', [-.58, F + .46, D]); k.slab(1.16, .05, .06, STEEL, [-.58, F + .94, D]); for (let i = 0; i < 9; i++) rod(k, [-1.12 + i * .135, F + .94, D], [-1.12 + i * .135, R - .04, D], .008, .008, STEEL, 4); rod(k, [.02, F, D], [.02, R, D], .019, .019, BAR, 7); k.cyl(.012, .012, .5, N, [-.18, F + .4, 4.5], [.3, 0, 0], 6); k.ball(.035, N, [-.18, F + .66, 4.42], undefined, 'solid', 7)
  // a garland and two small lamps before the windscreen
  for (let i = 0; i < 37; i++) { const u = i / 36 * 2 - 1; k.ball(.021, i % 3 ? '#f0a020' : '#e8662c', [u * .62, 2.6 - .13 * (1 - u * u), 5.1], undefined, 'solid', 5) }
  // seats: a shell of hard plastic with a soft seat, a yellow bar on top, two legs
  const seat = (x: number, z: number, w: number, kind: number) => { const c = kind ? '#8a3a62' : SEAT, d = kind ? '#9b4672' : SEAT2; k.box(w, .07, .42, c, [x, F + .43, z + .02], [-.04, 0, 0], .03); k.box(w, .62, .055, c, [x, F + .78, z - .22], [-.13, 0, 0], .03); k.box(w - .07, .46, .03, d, [x, F + .76, z - .185], [-.13, 0, 0], .015); k.box(w - .07, .025, .34, d, [x, F + .475, z + .03], [-.04, 0, 0], .01) }
  PAIRS.forEach(([x, z], i) => { const s = Math.sign(x), kind = s > 0 && i > 13 && i < 17 ? 0 : s > 0 && i > 9 && i < 13 ? 1 : 0; for (const e of [-1, 1]) seat(x + e * .21, z, .4, kind); rod(k, [x - .4, F + 1.1, z - .27], [x + .4, F + 1.1, z - .27], .015, .015, BAR, 6); for (const e of [-1, 1]) rod(k, [x + e * .4, F + 1.1, z - .27], [x + e * .4, F + .8, z - .25], .013, .013, BAR, 5); k.slab(.04, .42, .04, '#5a5c60', [x - s * .28, F + .21, z - .1]); k.slab(.04, .03, .4, '#5a5c60', [x - s * .28, F + .02, z]); k.slab(.7, .03, .03, '#5a5c60', [x, F + .38, z]); if (i % 3 === 1) rod(k, [x - s * .41, F + 1.1, z - .27], [x - s * .41, R, z - .27], .016, .016, BAR, 7) })
  for (const x of [-.94, -.47, 0, .47, .94]) seat(x, LAST, .43, 0); k.slab(2.2, .4, .4, '#4a4c50', [0, F + .2, LAST - .02])
  // bars under the ceiling, held at five places; poles and panels at the doors; the step
  for (const s of [-1, 1]) { rod(k, [s * .3, R - .24, 3.4], [s * .3, R - .24, -4.4], .016, .016, BAR, 6); for (const z of [3.2, 1.3, -.6, -2.5, -4.3]) rod(k, [s * .3, R - .24, z], [s * .3, R, z], .012, .012, STEEL, 5) }
  for (const d of B.doors) { for (const e of [-1, 1]) { const z = d + e * (B.dw / 2 + .02); rod(k, [X - .06, F, z], [X - .06, R, z], .019, .019, BAR, 7); if (z < 4.7) rod(k, [.4, F, z + e * .02], [.4, R, z + e * .02], .018, .018, BAR, 7); k.slab(.05, 2.05, .27, '#3a3c42', [X - .02, 1.85, d + e * (B.dw / 2 - .02)], [0, e * .25, 0]); k.slab(.02, 1.1, .17, '#5f7480', [X - .05, 2.1, d + e * (B.dw / 2 - .03)], [0, e * .25, 0]) } k.slab(.34, .03, B.dw, '#e0b23a', [X - .16, F + .008, d]); for (let i = 0; i < 7; i++) k.slab(.34, .012, .025, '#3a3c42', [X - .16, F + .026, d - .48 + i * .16]); k.slab(.36, .04, B.dw, '#8b8f92', [X + .12, .5, d]); k.slab(.04, .32, B.dw, '#a33', [X - .02, .67, d])
    if (d < 1) { k.slab(.44, .8, .035, '#b9bbb6', [.76, F + .52, d - B.dw / 2 - .08]); k.slab(.44, .8, .035, '#b9bbb6', [.76, F + .52, d + B.dw / 2 + .06]) }
    k.box(.12, .2, .1, '#2f7a86', [.4, F + 1.12, d - B.dw / 2 - .06], undefined, .02); k.slab(.09, .11, .012, '#bfe6ff', [.4, F + 1.15, d - B.dw / 2 - .002], undefined, 'glow'); k.ball(.018, '#e0552f', [.4, F + 1.42, d - B.dw / 2 + .01], undefined, 'solid', 6) }
  // floor: a path with grooves; ceiling: joints, vents, lamps, the cord of the bell
  k.slab(.52, .008, 7.9, '#7a7d80', [0, F + .003, -.6]); for (let i = 0; i < 40; i++) k.slab(.5, .006, .02, '#92969a', [0, F + .008, 3.2 - i * .195]); for (let z = -4.6; z < 4.9; z += 1.16) k.slab(X * 2, .008, .02, '#b9b7ab', [0, R - .003, z])
  for (const z of [3.2, .9, -1.4, -3.7]) for (const s of [-1, 1]) { k.box(.16, .035, 1.1, '#d8d6ca', [s * .62, R - .02, z], undefined, .012); k.slab(.1, .03, 1.0, '#fff8e6', [s * .62, R - .035, z], undefined, 'glow'); bulb(k) } for (const z of [2.0, -2.6]) { k.box(.6, .05, .6, '#c9c6bd', [0, R - .02, z], undefined, .02); for (let i = 0; i < 5; i++) k.slab(.5, .012, .02, '#5a5c60', [0, R - .05, z - .2 + i * .1]) }
  rod(k, [-.98, R - .32, 3.3], [-.98, R - .32, -4.8], .006, .006, '#c8322a', 4); k.cyl(.07, .07, .2, '#c8322a', [.98, F + .5, 3.4], undefined, 10); k.cyl(.025, .03, .07, N, [.98, F + .64, 3.4], undefined, 8); k.box(.3, .2, .12, '#f4f2ec', [-1.08, F + 1.95, 3.3], undefined, .02); k.slab(.012, .1, .03, RED, [-.925, F + 1.95, 3.3]); k.slab(.012, .03, .1, RED, [-.925, F + 1.95, 3.3])
}
/** What stands on the walls. The advertisements are for shops that do not exist. */
const NOTICES: [string, string, string, string][] = [['#8a3a62', '#ffffff', 'FOR LADIES', 'Please leave these seats to them'], ['#f4f0e4', '#17407a', 'SENIOR CITIZENS', 'Please offer your seat'], ['#f4f0e4', '#b01f24', 'EMERGENCY EXIT', 'Break the glass only in danger'], ['#1f5f46', '#ffffff', 'TICKET PLEASE', 'Travel only with a valid ticket'], ['#f3c62f', '#7a1616', 'Chaha Junction', 'Cutting chai at every corner'], ['#0e7282', '#ffffff', 'Nayansukh Opticians', 'Eye test free on Sundays'], ['#c2185b', '#ffffff', 'Rangmala Tuitions', '5th to 10th . All subjects'], ['#14407c', '#ffffff', 'NO SMOKING', 'No spitting']]
export class BusInside extends Shell {
  heads = 0; private riders: Riders; private straps: THREE.InstancedMesh; private wheel = new THREE.Group(); private led: { g: CanvasRenderingContext2D; map: THREE.CanvasTexture; text: string }; private lit: THREE.MeshStandardMaterial; private stop = -1; private pull = 0; private was = 0; private spin = 0; private turn = 1e9
  constructor(private l: Layout, private ride: Ride, level: 'low' | 'medium' | 'high') {
    super(); this.group.name = 'bus'; const k = new Parts(91); body(k); driver(k, [-.62, F + .55, 4.02]); this.build(k, this.group, cabinMat)
    const w = new Parts(92); w.add(new THREE.TorusGeometry(.23, .016, 6, 22), N, {}); for (let i = 0; i < 3; i++) w.slab(.03, .22, .014, '#3a3d43', [Math.sin(i * 2.094) * .11, Math.cos(i * 2.094) * .11, 0], [0, 0, -i * 2.094]); w.cyl(.05, .05, .03, '#3a3d43', [0, 0, 0], [Math.PI / 2, 0, 0], 10); this.build(w, this.wheel, cabinMat); this.wheel.position.set(-.62, F + .92, 4.6); this.wheel.rotation.order = 'YXZ'; this.group.add(this.wheel)
    const s = new Parts(93); s.slab(.03, .2, .006, '#3a3c42', [0, -.1, 0]); const tri: [number, number][] = [[0, -.19], [-.075, -.32], [.075, -.32]]; tri.forEach((p, i) => { const q = tri[(i + 1) % 3]; rod(s, [0, p[1], p[0]], [0, q[1], q[0]], .0105, .0105, '#e0b23a', 5) }); const g = s.merged('solid')!; this.straps = new THREE.InstancedMesh(g, cabinMat, STRAPS.length); this.straps.frustumCulled = false; this.group.add(this.straps); this.dead.push(() => { g.dispose(); this.straps.dispose() })
    const fine = level === 'low' ? .5 : 1; this.lit = this.signs(fine); this.led = this.board(fine); let seed = 7; for (const c of ride.seat.id) seed = (seed * 31 + c.charCodeAt(0)) | 0
    this.riders = new Riders({ spots: BUS_SPOTS, most: { high: 70, medium: 46, low: 24 }[level], seed, floor: F, size: [1.2, 5.2], down: true, pace: [.3, 3, 4, 4.5], way: leaves }); this.riders.side = 1; this.dead.push(() => this.riders.dispose())
  }
  get crowd() { return this.riders.group }
  private signs(fine: number) {
    const W = 512, H = 128, cv = document.createElement('canvas'); cv.width = W * 2 * fine; cv.height = H * 4 * fine; const g = cv.getContext('2d')!; g.scale(fine, fine); g.textAlign = 'center'; g.textBaseline = 'middle'; const fit = (t: string, weight: number, s: number) => { do g.font = `${weight} ${s--}px ${FONT}`; while (s > 8 && g.measureText(t).width > W - 56) }
    NOTICES.forEach(([bg, ink, a, b], i) => { const x = i % 2 * W, y = (i >> 1) * H; g.fillStyle = bg; g.fillRect(x, y, W, H); g.strokeStyle = ink; g.lineWidth = 5; g.strokeRect(x + 7, y + 7, W - 14, H - 14); g.fillStyle = ink; fit(a, 800, 50); g.fillText(a, x + W / 2, y + 50); fit(b, 600, 27); g.fillText(b, x + W / 2, y + 95) })
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const quads: THREE.BufferGeometry[] = [], cell = (i: number): [number, number, number, number] => [i % 2 / 2, 1 - ((i >> 1) + 1) / 4, .5, .25]; let n = 3
    for (const s of [-1, 1]) (s > 0 ? LEFT : PANES).forEach((z, i) => this.quad(.92, .23, cell(s > 0 && i > 2 ? 0 : s < 0 && i > 4 ? 1 : n++ % 5 + 3), s * (X - .016), 2.79, z, -s * Math.PI / 2, quads)); this.quad(.9, .225, cell(2), -.55, 2.85, -5.15, 0, quads); this.quad(.9, .225, cell(4), .55, 2.85, -5.15, 0, quads); this.quad(.7, .175, cell(3), -.58, F + .6, B.cab - .025, Math.PI, quads)
    return this.show(this.join(quads), map, .1)
  }
  /** The lamp board over the driver: the next stop, seen by everybody. */
  private board(fine: number) {
    const cv = document.createElement('canvas'); cv.width = 640 * fine; cv.height = 80 * fine; const g = cv.getContext('2d')!; g.scale(fine, fine); const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; const quads: THREE.BufferGeometry[] = [], k = new Parts(94); k.box(1.5, .24, .08, '#26282e', [0, R - .16, 3.66], undefined, .015); this.build(k, this.group, cabinMat); this.quad(1.42, .178, [0, 0, 1, 1], 0, R - .16, 3.618, Math.PI, quads); this.show(this.join(quads), map, 1.1); return { g, map, text: '' }
  }
  private write(text: string) { const q = this.led; if (q.text === text) return; q.text = text; const g = q.g; g.fillStyle = '#0d0c0b'; g.fillRect(0, 0, 640, 80); g.fillStyle = '#ffa52e'; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 54; do g.font = `800 ${s--}px ${FONT}`; while (s > 16 && g.measureText(text).width > 612); g.fillText(text, 320, 43); g.fillStyle = 'rgba(13,12,11,.5)'; for (let x = 0; x < 640; x += 5) g.fillRect(x, 0, 1.4, 80); for (let y = 0; y < 80; y += 5) g.fillRect(0, y, 640, 1.4); q.map.needsUpdate = true }
  update(t: number, dt: number, at: Pose, cam: THREE.Camera, agents: { x: number; z: number }[]) {
    const o = road.bus(this.ride.seat.id), { l } = this; this.group.position.set(at.x, at.y, at.z); this.group.rotation.set(at.pitch, at.turn, at.roll, 'YXZ')
    const acc = dt > 0 ? (at.moving - this.was) / dt : 0; this.was = at.moving; if (Math.abs(acc) < 9) this.pull += (acc - this.pull) * Math.min(1, dt * 3); const s = Math.min(1, at.moving / 9)
    if (dt > 0) { const d = this.turn > 1e8 ? 0 : at.turn - this.turn, w = Math.atan2(Math.sin(d), Math.cos(d)) / dt; this.spin += (Math.max(-1, Math.min(1, w)) - this.spin) * Math.min(1, dt * 3) } this.turn = at.turn; this.wheel.rotation.set(-.95, Math.PI, this.spin * 3.4)
    STRAPS.forEach(([x, z], i) => { const a = i * 1.7, w = -this.spin * .35 + s * (.05 * Math.sin(t * 3.7 + a) + .03 * Math.sin(t * 6.1 + a * 2)), f = this.pull * .1 + s * .05 * Math.sin(t * 2.9 + a * 1.3); this.straps.setMatrixAt(i, M.compose(P.set(x, R - .24, z), Q.setFromEuler(E.set(f, 0, w)), ONE)) }); this.straps.instanceMatrix.needsUpdate = true; this.lit.emissiveIntensity = .08 + uNight.value * .5
    const beat = Math.floor(t / 3.5) % 3; if (o) this.write(beat === 2 ? `BUS ${o.ref}${o.to ? ' TO ' + o.to.toUpperCase() : ''}` : !o.next ? `BUS ${o.ref}` : o.rest > 0 || beat ? o.next.toUpperCase() : 'NEXT STOP')
    const h = (l.startHour + t / l.minute / 60) % 24, much = inBus(h, weekday(l, t)), n = o?.stops ?? 0; if (this.stop < 0 || o && n !== this.stop) { this.riders.change(n, much, t, this.stop < 0); this.stop = n }
    this.riders.draw(t, at, cam, agents, s); this.heads = this.riders.heads
  }
}
