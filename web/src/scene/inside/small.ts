import * as THREE from 'three'
import type { Layout } from '../../net'
import { aboard, type Pose, type Ride } from '../aboard'
import { fine as grand } from '../../play/wheel'
import { lacquerMat, Parts, uNight } from '../geo'
import { mahal, vayu } from '../luxury'
import { townHour, fare, road, type Small } from '../road'
import { bulb, car, driver, passenger, plate, rickshaw, rod, scooter } from '../vehicles'
import { cabinMat, FONT, Shell } from './shape'

// What one hires in Mumbai, seen from the seat: the rickshaw with its open sides, the round old taxi with a painted ceiling, and the scooter. The meter runs. Our own design, and all words and pictures in it are ours.
type P3 = [number, number, number]
const N = '#1b1c20', BAR = '#c3c4c0'
/** Marigolds on a string from one point to another. */
function garland(k: Parts, a: P3, b: P3, sag: number, n: number, r = .02) { for (let i = 0; i < n; i++) { const u = i / (n - 1), c = 1 - (u * 2 - 1) ** 2; k.ball(r, i % 3 ? '#f0a020' : '#e8662c', [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * c, a[2] + (b[2] - a[2]) * u], undefined, 'solid', 5) } }
/** A lemon and seven chillies against bad luck. */
function charm(k: Parts, x: number, y: number, z: number) { rod(k, [x, y, z], [x, y - .16, z], .0025, .0025, N, 3); k.ball(.016, '#e8d23c', [x, y - .15, z], [1, 1.2, 1], 'solid', 7); for (let i = 0; i < 6; i++) k.slab(.034, .007, .007, '#3f8a3a', [x + (i % 2 ? .014 : -.014), y - .05 - i * .014, z], [0, 0, i % 2 ? -.5 : .5]) }
function auto(empty = false) {
  const k = rickshaw(true, empty), Y = '#e9ac1c'
  // the hood from below: a dark red cloth over ribs; the flaps rolled up at both sides
  k.slab(1.18, .012, 1.72, '#5b1f24', [0, 1.7, -.25]); for (let i = 0; i < 5; i++) { k.slab(1.2, .022, .022, BAR, [0, 1.688, -1.0 + i * .4]); for (const s of [-1, 1]) rod(k, [s * .6, 1.688, -1.0 + i * .4], [s * .625, 1.6, -1.0 + i * .4], .009, .009, BAR, 4) } for (const s of [-1, 1]) { k.cyl(.032, .032, .84, '#2b2c31', [s * .6, 1.66, -.62], [Math.PI / 2, 0, 0], 8); for (const z of [-.9, -.35]) k.slab(.07, .07, .02, '#8a6a3a', [s * .6, 1.66, z]) }
  k.slab(1.1, .62, .012, '#5b1f24', [0, 1.35, -1.2], [-.06, 0, 0]); k.slab(.5, .24, .014, '#9fb0b4', [0, 1.42, -1.19], [-.06, 0, 0])
  // the back seat with its seams, a mat, the wall of the engine below
  k.box(1.1, .15, .46, '#7a2a2c', [0, .865, -.62], undefined, .055); k.box(1.1, .5, .12, '#7a2a2c', [0, 1.12, -1.01], [-.12, 0, 0], .05); for (let i = -4; i < 5; i++) { k.slab(.008, .012, .42, '#4f1719', [i * .125, .938, -.62]); k.slab(.008, .44, .012, '#4f1719', [i * .125, 1.13, -.944], [-.12, 0, 0]) } k.slab(1.1, .03, .46, '#6b1d20', [0, .8, -.61]); k.slab(1.16, .012, .5, '#3a3c42', [0, .49, -.12]); for (let i = 0; i < 7; i++) k.slab(1.12, .008, .018, '#55585e', [0, .499, -.32 + i * .066])
  // a bar behind the driver to hold on to, and bars that close the side of the traffic
  rod(k, [-.58, 1.08, -.2], [.58, 1.08, -.2], .016, .016, BAR, 7); rod(k, [-.58, .8, -.2], [.58, .8, -.2], .014, .014, BAR, 6); for (const x of [-.58, .58]) rod(k, [x, .5, -.2], [x, 1.69, -.2], .017, .017, BAR, 7); for (const y of [.98, 1.12]) rod(k, [-.61, y, -.22], [-.61, y, -1.02], .012, .012, BAR, 6)
  // before the driver: handlebar with grips, dashboard with its dial, meter, mirrors, a picture frame of flowers
  rod(k, [-.33, 1.07, .52], [.33, 1.07, .52], .016, .016, '#5a5c60', 7); for (const s of [-1, 1]) { k.cyl(.023, .023, .13, N, [s * .3, 1.07, .52], [0, 0, Math.PI / 2], 9); rod(k, [s * .24, 1.07, .53], [s * .34, 1.05, .6], .006, .006, BAR, 4) } rod(k, [0, .55, .74], [0, 1.07, .54], .028, .022, '#3a3d43', 8); k.box(1.02, .13, .2, '#26282e', [0, 1.03, .83], undefined, .035); k.cyl(.06, .06, .02, '#e8e6da', [0, 1.1, .75], [Math.PI / 2 - .7, 0, 0], 16); k.slab(.005, .045, .006, '#c8322a', [.012, 1.108, .738], [-.7, 0, -.6]); k.ball(.012, '#3dff7a', [-.12, 1.09, .75], undefined, 'glow', 6); k.ball(.012, '#ff6a3c', [-.16, 1.09, .75], undefined, 'glow', 6)
  k.box(.21, .15, .09, '#2b2d33', [.36, 1.2, .74], [0, -.25, 0], .02); rod(k, [.36, 1.05, .78], [.36, 1.14, .76], .014, .014, N, 6); k.slab(1.08, .04, .05, N, [0, 1.63, .83]); k.box(.2, .07, .03, N, [0, 1.56, .76], undefined, .015); k.slab(.18, .055, .006, '#b9c8ce', [0, 1.56, .742]); garland(k, [-.5, 1.6, .84], [.5, 1.6, .84], .06, 34, .017); charm(k, -.3, 1.02, 1.17); for (const x of [-.34, 0, .34]) k.ball(.014, x ? '#e0567f' : '#f3e8d2', [x, 1.115, .88], undefined, 'solid', 6)
  for (const s of [-1, 1]) { k.slab(.018, .018, 1.6, '#4aa8ff', [s * .56, 1.675, -.25], undefined, 'glow'); k.slab(.05, .1, .02, Y, [s * .6, 1.45, -.2]) } return k
}
/** own: the paint of a car that somebody drives himself. It has no meter and no driver. */
function taxi(own = '') {
  const k = new Parts(97), B = own || '#23242a', Y = own || '#f2b632', C = '#c9c6bd', IN_ = '#8a5a3a', S = '#6b2230', R: P3 = [0, 0, Math.PI / 2]
  k.slab(1.44, .05, 2.2, '#2d2f33', [0, .28, -.15]); for (const x of [-.36, .36]) for (const z of [-.36, .5]) { k.slab(.52, .012, .36, '#3f2a22', [x, .312, z]); for (let i = 0; i < 5; i++) k.slab(.5, .006, .015, '#5b4032', [x, .32, z - .14 + i * .07]) }
  for (const s of [-1, 1]) { // doors: black outside with the yellow line, brown inside with an arm rest, a crank and a handle
    k.slab(.05, .6, 1.95, B, [s * .765, .6, -.2]); k.slab(.012, .07, 1.95, Y, [s * .793, .74, -.2]); k.slab(.014, .56, 1.9, IN_, [s * .735, .6, -.2]); k.slab(.07, .03, 1.95, B, [s * .755, .905, -.2]); k.slab(.016, .56, .02, '#3a2418', [s * .728, .6, -.13]); for (const z of [-.62, .32]) { k.box(.05, .05, .36, '#5b3626', [s * .705, .7, z], undefined, .02); k.cyl(.026, .026, .02, C, [s * .72, .58, z + .1], R, 10); k.slab(.014, .02, .1, C, [s * .708, .565, z + .06], [.3, 0, 0]); k.slab(.016, .022, .1, C, [s * .72, .8, z + .18]) }
    const post = (a: P3, b: P3, w: number, c: string) => rod(k, [s * a[0], a[1], a[2]], [s * b[0], b[1], b[2]], w, w * .85, c, 7); post([.72, .9, .82], [.62, 1.39, .44], .03, Y); post([.73, .9, -.14], [.64, 1.4, -.14], .026, N); post([.72, .9, -1.12], [.61, 1.38, -.95], .06, Y); post([.735, .9, .52], [.68, 1.2, .52], .011, C); k.slab(.05, .05, 1.42, Y, [s * .63, 1.41, -.26])
    k.box(.16, .11, .06, B, [s * .86, .98, .72], undefined, .03); k.slab(.13, .085, .008, '#b9c8ce', [s * .86, .98, .688])
  }
  // the roof, its rack above, the bonnet and the boot outside
  k.box(1.34, .05, 1.52, Y, [0, 1.455, -.26], undefined, .02); if (!own) for (const s of [-1, 1]) k.slab(.03, .05, 1.5, C, [s * .5, 1.53, -.25]); k.box(1.44, .1, 1.1, B, [0, .84, 1.34], [.05, 0, 0], .045); for (const s of [-1, 1]) { k.box(.2, .2, 1.05, B, [s * .69, .76, 1.36], [.04, 0, 0], .08); k.ball(.1, '#fff0c8', [s * .54, .7, 1.9], [1, 1, .4], 'glow', 9) } k.slab(.025, .02, 1.05, C, [0, .9, 1.33], [.05, 0, 0]); k.box(1.4, .1, .8, B, [0, .84, -1.52], [-.06, 0, 0], .045)
  k.slab(1.3, .045, .05, Y, [0, 1.395, .43]); k.slab(1.42, .04, .06, N, [0, .915, .82]); for (const x of [-.3, .3]) k.slab(.012, .4, .012, N, [x, 1.08, .83], [-.6, 0, x > 0 ? .7 : -.7])
  // the dashboard with two dials, the wheel is turned by its driver; meter in the middle, glove box on the left
  k.box(1.42, .2, .26, '#5b3626', [0, .84, .68], undefined, .05); k.box(.44, .13, .16, N, [-.36, .95, .63], [-.3, 0, 0], .04); for (const x of [-.44, -.28]) { k.cyl(.05, .05, .012, '#e8e6da', [x, .965, .548], [Math.PI / 2 - .3, 0, 0], 16); k.slab(.005, .04, .006, '#c8322a', [x + .01, .97, .54], [-.3, 0, -.7]) } k.slab(.36, .1, .01, '#4a2c1f', [.44, .84, .547]); k.ball(.012, C, [.44, .87, .54], undefined, 'solid', 6); k.box(.22, .14, .1, '#2b2d33', [.03, 1.01, .6], undefined, .02); k.cyl(.01, .01, .22, N, [-.12, .78, .52], [.6, 0, 0], 6); k.ball(.022, N, [-.12, .86, .46], undefined, 'solid', 7)
  k.box(.24, .07, .03, N, [0, 1.32, .44], undefined, .015); k.slab(.21, .055, .006, '#b9c8ce', [0, 1.32, .422]); garland(k, [-.52, 1.36, .44], [.52, 1.36, .44], .05, 38, .015); for (const x of [.2, .28, .36]) k.ball(.018, x === .28 ? '#f3e8d2' : '#e0567f', [x, .95, .66], undefined, 'solid', 6)
  // two benches with buttons, and the shelf below the rear window
  const bench = (z: number, y: number) => { k.box(1.32, .14, .5, S, [0, y, z], undefined, .055); k.box(1.32, .52, .13, S, [0, y + .3, z - .29], [-.16, 0, 0], .055); for (let i = -4; i < 5; i++) { k.slab(.008, .012, .44, '#47141e', [i * .15, y + .069, z]); k.slab(.008, .46, .012, '#47141e', [i * .15, y + .31, z - .222], [-.16, 0, 0]); k.ball(.012, '#d9a441', [i * .15 + .075, y + .36, z - .232], undefined, 'solid', 5) } }; bench(.12, .5); bench(-.66, .52); k.slab(1.36, .03, .3, IN_, [0, .9, -1.12]); k.slab(1.32, .03, .04, Y, [0, 1.38, -.96])
  if (!own) driver(k, [-.36, .56, .06]); k.box(.16, .035, .1, '#d8d6ca', [0, 1.41, -.3], undefined, .012); k.slab(.1, .02, .06, '#fff0c8', [0, 1.392, -.3], undefined, 'glow'); bulb(k); plate(k, .56, 1.96, !own); return k
}
/** The painted ceiling of the taxi: vines, flowers and birds in a border. */
function ceiling(g: CanvasRenderingContext2D, W: number, H: number) {
  g.fillStyle = '#7a1f3a'; g.fillRect(0, 0, W, H); g.strokeStyle = '#f2b632'; g.lineWidth = 9; g.strokeRect(14, 14, W - 28, H - 28); g.lineWidth = 3; g.strokeRect(30, 30, W - 60, H - 60)
  const flower = (x: number, y: number, r: number, a: string, b: string, n = 8) => { for (let i = 0; i < n; i++) { const t = i * Math.PI * 2 / n; g.fillStyle = i % 2 ? a : b; g.beginPath(); g.ellipse(x + Math.cos(t) * r * .6, y + Math.sin(t) * r * .6, r * .46, r * .24, t, 0, 7); g.fill() } g.fillStyle = '#f2b632'; g.beginPath(); g.arc(x, y, r * .26, 0, 7); g.fill() }
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { const x = 62 + i * (W - 124) / 8, y = 62 + j * (H - 124) / 8; if ((i + j) % 2) flower(x, y, 24, '#f4c0cf', '#fbe9d2'); else { g.strokeStyle = '#2f9a7e'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 24, y + 12); g.quadraticCurveTo(x, y - 24, x + 24, y + 12); g.stroke(); g.fillStyle = '#3fb08a'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * 15, y - 2, 10, 5, s * .8, 0, 7); g.fill() } } }
  flower(W / 2, H / 2, 74, '#e8662c', '#f7d774', 14); flower(W / 2, H / 2, 40, '#fbe9d2', '#c2185b', 10)
}
export class SmallInside extends Shell {
  heads = 0; private kind: Small; private screen: { g: CanvasRenderingContext2D; map: THREE.CanvasTexture; text: string } | null = null; private lit: THREE.MeshStandardMaterial | null = null; private front: THREE.Group | null = null; private back: THREE.Group | null = null; private wheel: THREE.Group | null = null; private turn = 1e9; private spin = 0; /** A car that one drives: its body from outside, and its cabin. */ private body: THREE.Group | null = null; private cabin: THREE.Group | null = null; private guest: THREE.Group | null = null
  constructor(private l: Layout, private ride: Pick<Ride, 'seat'>, level: 'low' | 'medium' | 'high', /** One that stands and waits for its driver: its paint. */ waits?: string) {
    super(); const kind = this.kind = ride.seat.kind as Small, fine = level === 'low' ? .5 : 1; this.group.name = kind
    const first = waits ? { tone: waits, driven: true } : road.car(ride.seat.id), paint = cabinMat.clone(); paint.onBeforeCompile = cabinMat.onBeforeCompile; paint.color.set(first?.tone ?? '#e8e4da'); this.dead.push(() => paint.dispose())
    if (first?.driven && kind !== 'taxi') {
      if (kind === 'scooter') { this.build(scooter('none'), this.group, paint); this.display(.1, .035, [0, 1.002, .33], [-.9, Math.PI, 0], fine) }
      else if (kind === 'auto') { this.build(auto(true), this.group, cabinMat); this.display(.17, .1, [.348, 1.205, .69], [0, Math.PI - .25, 0], fine); const k = new Parts(99); passenger(k, [0, .94, -.66]); this.guest = new THREE.Group(); this.build(k, this.guest, cabinMat); this.group.add(this.guest) }
      else { this.body = new THREE.Group(); this.cabin = new THREE.Group(); this.group.add(this.body, this.cabin); const coat = lacquerMat.clone(); coat.onBeforeCompile = lacquerMat.onBeforeCompile; coat.color.copy(paint.color); this.dead.push(() => coat.dispose()); const F = grand(kind, first.tone); this.build(F === 'vayu' ? vayu() : F === 'mahal' ? mahal() : car(), this.body, coat); this.build(taxi(first.tone), this.cabin, cabinMat); this.display(.18, .095, [.03, 1.015, .546], [0, Math.PI, 0], fine); this.hand(this.cabin) }
    } else if (kind === 'scooter') {
      this.back = new THREE.Group(); this.front = new THREE.Group(); this.group.add(this.back, this.front); this.build(scooter(), this.back, paint); this.build(scooter('limbs'), this.front, paint); this.display(.1, .035, [0, 1.002, .33], [-.9, Math.PI, 0], fine)
    } else {
      const k = kind === 'auto' ? auto() : taxi(); this.build(k, this.group, cabinMat); if (kind === 'auto') this.display(.17, .1, [.348, 1.205, .69], [0, Math.PI - .25, 0], fine); else {
        this.display(.18, .095, [.03, 1.015, .546], [0, Math.PI, 0], fine); this.hand(this.group)
        const cv = document.createElement('canvas'); cv.width = cv.height = 512 * fine; const g = cv.getContext('2d')!; g.scale(fine, fine); ceiling(g, 512, 512); const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const roof = new THREE.PlaneGeometry(1.24, 1.42).rotateX(Math.PI / 2).translate(0, 1.424, -.26); this.lit = this.show(roof, map, .25)
      }
    }
  }
  /** The steering wheel. */
  private hand(to: THREE.Group) { const w = new Parts(98); w.add(new THREE.TorusGeometry(.18, .011, 6, 22), N, {}); for (let i = 0; i < 3; i++) w.slab(.022, .17, .01, '#c9c6bd', [Math.sin(i * 2.094) * .085, Math.cos(i * 2.094) * .085, 0], [0, 0, -i * 2.094]); w.cyl(.035, .035, .025, N, [0, 0, 0], [Math.PI / 2, 0, 0], 10); this.wheel = new THREE.Group(); this.build(w, this.wheel, cabinMat); this.wheel.position.set(-.36, .98, .46); this.wheel.rotation.order = 'YXZ'; to.add(this.wheel) }
  /** A small lit screen: the meter, or the speed of the scooter. */
  private display(w: number, h: number, at: P3, turn: P3, fine: number) { const cv = document.createElement('canvas'); cv.width = 256 * fine; cv.height = 144 * fine; const g = cv.getContext('2d')!; g.scale(fine, fine); const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; const q = new THREE.PlaneGeometry(w, h).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ'))).translate(...at); this.show(q, map, .9); this.screen = { g, map, text: '' } }
  private write(big: string, small: string) { const q = this.screen!, key = big + small; if (q.text === key) return; q.text = key; const g = q.g; g.fillStyle = '#0d0c0b'; g.fillRect(0, 0, 256, 144); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff4a32'; g.font = `800 74px ${FONT}`; g.fillText(big, 128, 58); g.fillStyle = '#ffa52e'; g.font = `700 26px ${FONT}`; g.fillText(small, 128, 118); q.map.needsUpdate = true }
  /** cam: where somebody looks from, if he may sit in it. Without it, it is seen from the street. */
  update(t: number, dt: number, at: Pose, cam?: THREE.Camera) {
    const o = road.car(this.ride.seat.id); this.group.position.set(at.x, at.y, at.z); this.group.rotation.set(at.pitch, at.turn, at.roll, 'YXZ'); if (this.lit) this.lit.emissiveIntensity = .3 + uNight.value * .3
    if (this.body && this.cabin) { const inside = !!cam && Math.hypot(cam.position.x - at.x, cam.position.z - at.z) < 1.5; this.cabin.visible = inside; this.body.visible = !inside; for (const o of this.group.children) if (o !== this.cabin && o !== this.body) o.visible = inside }
    if (this.guest) this.guest.visible = !!o?.guest
    if (this.front && this.back) { const f = aboard.me.z > -.5; this.front.visible = f; this.back.visible = !f }
    if (this.wheel) { if (dt > 0) { const d = this.turn > 1e8 ? 0 : at.turn - this.turn; this.spin += (Math.max(-1.2, Math.min(1.2, Math.atan2(Math.sin(d), Math.cos(d)) / dt)) - this.spin) * Math.min(1, dt * 4) } this.turn = at.turn; this.wheel.rotation.set(-.55, Math.PI, this.spin * 2.6) }
    if (o) { if (o.driven || this.kind === 'scooter' || this.kind === 'car') this.write(String(Math.round(at.moving * 3.6)), 'km/h'); else this.write('₹' + fare(this.kind, o.went, townHour(this.l, t)), `${(o.went / 1000).toFixed(1)} km`) }
  }
}
