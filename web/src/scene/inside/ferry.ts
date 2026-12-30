import * as THREE from 'three'
import type { Layout } from '../../net'
import type { Pose, Ride } from '../aboard'
import { boatOf, DECK, floorOf, inFerry, ROUTES, spots, way, type Route } from '../ferry'
import { lacquerMat, uNight } from '../geo'
import { rolls } from '../heard'
import { catamaran, ferryBoat, foam, launchBoat } from '../real/boats'
import { festival } from '../real/feast'
import { weekday } from '../real/busy'
import { hourOf } from '../tube'
import { Riders, type Rules } from './riders'
import { FONT, Shell } from './shape'

// A ride over the water: the boat as one sees it from its own benches, the passengers of both decks, the boards that every such boat has, and the foam that it leaves behind.
const PI = Math.PI
export class FerryInside extends Shell {
  heads = 0; crowd = new THREE.Group(); private r: Route; private decks: { riders: Riders; rules: Rules; seed: number }[] = []; private leg = -1; private wake: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; private lit: THREE.MeshStandardMaterial; private trail = 0
  constructor(private l: Layout, private ride: Ride, level: 'low' | 'medium' | 'high') {
    super(); const r = this.r = ROUTES.find(q => q.id === ride.seat.id.split(' ')[0])!; this.group.name = 'ferry'; this.build(r.cat ? catamaran() : r.big ? ferryBoat() : launchBoat(), this.group, lacquerMat); this.lit = this.boards(level === 'low' ? .5 : 1)
    const most = { high: 1, medium: .7, low: .45 }[level]; for (const part of r.big ? [0, 1] : [0]) { const list = spots(r, part), seed = part * 97 + r.id.length * 31, rules: Rules = { spots: list, most: Math.round(list.length * most), seed, floor: floorOf(r, part), size: [2.6, 8], down: false, pace: [1, 16, 18, 34], way: (q, side) => part ? [[q.x, q.z], [0, q.z], [0, -6.5], [0, -7.4]] : way(r, q, side) }, riders = new Riders(rules); riders.side = -1; this.decks.push({ riders, rules, seed }); this.crowd.add(riders.group); this.dead.push(() => riders.dispose()) }
    const f = foam(); this.wake = new THREE.Mesh(f.geo, f.mat); this.wake.frustumCulled = false; this.wake.renderOrder = 1; this.wake.visible = false; this.crowd.add(this.wake); this.dead.push(() => { f.geo.dispose(); f.mat.dispose(); f.map.dispose() })
  }
  /** Rules that every passenger knows, and where the boat goes. */
  private boards(fine: number) {
    const c = document.createElement('canvas'); c.width = 1024 * fine; c.height = 256 * fine; const g = c.getContext('2d')!; g.scale(fine, fine); g.textAlign = 'center'; g.textBaseline = 'middle'; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8
    const L: [string, string, string, string][] = [['#1f4f8a', '#ffffff', this.r.ends.join('  -  ').toUpperCase(), 'Pay on board'], ['#c8432f', '#ffffff', 'LIFE JACKETS ABOVE YOUR HEAD', 'Children first'], ['#f3f0e4', '#1f4f8a', 'PLEASE STAY SEATED', 'until the boat is tied up'], ['#1f7a4d', '#ffffff', 'KEEP THE SEA CLEAN', 'Take your bottle home']], fit = (t: string, w: number, s: number, x: number, y: number) => { do g.font = `${w} ${s--}px ${FONT}`; while (s > 10 && g.measureText(t).width > 470); g.fillText(t, x, y) }
    L.forEach(([bg, ink, a, b], i) => { const x = i % 2 * 512, y = (i >> 1) * 128; g.fillStyle = bg; g.fillRect(x, y, 512, 128); g.strokeStyle = ink; g.lineWidth = 4; g.strokeRect(x + 9, y + 9, 494, 110); g.fillStyle = ink; fit(a, 800, 44, x + 256, y + 50); fit(b, 600, 27, x + 256, y + 94) }); const cell = (i: number): [number, number, number, number] => [i % 2 / 2, 1 - ((i >> 1) + 1) / 2, .5, .5], q: THREE.BufferGeometry[] = []
    if (this.r.big) { const { low, high, top } = DECK; this.quad(1.7, .42, cell(0), 0, top - .3, 2.9, PI, q); this.quad(1.5, .37, cell(2), 0, top - .3, -5.4, PI, q); this.quad(1.5, .37, cell(1), 0, high - .42, 3.3, PI, q); this.quad(1.5, .37, cell(3), 0, high - .42, -3.6, PI, q); this.quad(1.5, .37, cell(1), 0, low + 1.95, 3.42, 0, q) } else { this.quad(1.5, .37, cell(0), 0, DECK.roof - .24, 3.3, PI, q); this.quad(1.2, .3, cell(3), 0, DECK.roof - .24, -3.9, 0, q) } return this.show(this.join(q), map, .1)
  }
  update(t: number, dt: number, at: Pose, cam: THREE.Camera, agents: { x: number; z: number }[]) {
    this.group.position.set(at.x, at.y, at.z); this.group.rotation.set(at.pitch, at.turn, at.roll, 'YXZ'); this.group.updateMatrix(); this.lit.emissiveIntensity = .06 + uNight.value * .5; const { r, l } = this, b = boatOf(l, this.ride.seat.id, t); if (!b) return
    if (this.leg !== b.leg) { const fresh = this.leg < 0; this.leg = b.leg; const much = inFerry(r, hourOf(l, t), festival(t) ? 0 : weekday(l, t)); this.decks.forEach(d => { d.rules.seed = d.seed + b.leg * 977 + (+b.id.split(' ')[1]) * 13; d.riders.change(b.leg, much, t, fresh) }) }
    this.heads = 0; for (const d of this.decks) { d.riders.draw(t, at, cam, agents, 0); this.heads += d.riders.heads }
    const k = Math.min(1, at.moving / r.v), w = this.wake, back = r.big ? 8.2 : 5.3; w.visible = k > .12; w.position.set(at.x - Math.sin(at.turn) * back, .045, at.z - Math.cos(at.turn) * back); w.rotation.y = at.turn; w.scale.set((r.big ? 13 : 7) * (.5 + .5 * k), 1, (r.big ? 34 : 16) * (.25 + .75 * k)); w.material.opacity = k * .95; this.trail += dt * at.moving; void this.trail
    rolls('ferry', 'truck', at.x - Math.sin(at.turn) * 3, at.y + .4, at.z - Math.cos(at.turn) * 3, at.turn, at.moving, 9, false, dt)
  }
}
