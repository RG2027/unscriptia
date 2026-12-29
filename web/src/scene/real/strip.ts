import * as THREE from 'three'
import { get } from '../../net'
import { lacquerMat, Parts, uDark } from '../geo'
import { CAFES, door } from '../irani'
import { rides, wall, type One } from '../strip'
import { car, taxi } from '../vehicles'
import { wet } from '../weather'
import { weekday } from './busy'
import { DRIVE } from './landmarks'
import { Fleet, People } from './moving'
import { roofAt } from './tiles'

// People on the wall of Marine Drive, whoever stands with a glass of chai before an Irani cafe, and the cars on the Sea Link, which one sees from far across the bay. Hours are in ../strip.ts and ../irani.ts. Loaded with scenes.ts.
/** Lamps that one still sees where a car is only a dot: white when it comes, red when it goes. */
function lights(n: number) { const g = new THREE.BufferGeometry(); for (const k of ['position', 'color']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setDrawRange(0, 0); const o = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.6, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); o.frustumCulled = false; o.name = 'lamps'; return o }
const TONES = ['#e8e4da', '#8f9499', '#a33a3a', '#33465b', '#d6d8d9'], C = new THREE.Color(), SEAT = .62
/** The kettle of whoever sells tea, with a ring of small glasses. */
function kettle() { const k = new Parts(181); k.cyl(.11, .13, .2, '#c3c8ca', [0, .8, 0], undefined, 12); k.cyl(.05, .11, .06, '#b4babd', [0, .93, 0], undefined, 12); k.ball(.02, '#2a2b2e', [0, .97, 0], undefined, 'solid', 6); k.slab(.016, .16, .016, '#8b9094', [-.12, 1.0, 0]); k.slab(.016, .16, .016, '#8b9094', [.12, 1.0, 0]); k.slab(.25, .016, .02, '#2a2b2e', [0, 1.08, 0]); k.cyl(.015, .022, .16, '#c3c8ca', [.17, .86, 0], [0, 0, -.8], 7); for (let i = 0; i < 6; i++) k.cyl(.026, .02, .07, '#dfeaec', [Math.sin(i) * .17, .72, Math.cos(i) * .17], undefined, 7); k.cyl(.2, .2, .012, '#8b9094', [0, .68, 0], undefined, 12); return k }
export class Strip {
  group = new THREE.Group(); private men: People; private cars: Fleet; private cabs: Fleet; private tea: Fleet; private lamps: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>; count = { wall: 0, feet: 0, door: 0, cars: 0 }
  constructor(private base: THREE.Vector3, private some: number) {
    this.men = new People(Math.round(320 * some), base); const far: [number, number][] = [[60, .1], [170, .3], [520, .7]], n = Math.round(300 * some); this.cars = new Fleet(car(), n, base, undefined, 2.5, far); this.cabs = new Fleet(taxi(), Math.round(n / 3), base, undefined, 2.5, far); this.tea = new Fleet(kettle(), 6, base, lacquerMat, .6, [[24, .05]])
    this.lamps = lights(n * 2); this.group.add(this.lamps, this.men.group, ...this.cars.m, ...this.cabs.m, ...this.tea.m); this.group.visible = false; Object.assign((window as unknown as { town?: object }).town ?? {}, { strip: () => this.count })
  }
  update(t: number, x: number, z: number, hour: number, cam: THREE.Camera, hush: (x: number, z: number) => boolean) {
    const l = get().layout, N = this.count = { wall: 0, feet: 0, door: 0, cars: 0 }; if (!l) return; const day = weekday(l, t), near = DRIVE.filter(q => Math.hypot(q.x - x, q.z - z) < 400), old = CAFES.filter(c => Math.hypot(c.x - x, c.z - z) < 130), link = x < -13200 && x > -22300 && z > -3400 && z < 4200
    if (!near.length && !old.length && !link) { this.group.visible = false; return } this.group.visible = true; this.men.begin(cam); this.cars.begin(); this.cabs.begin(); this.tea.begin()
    const all: { p: One; x: number; z: number; T: number; d: number }[] = []; for (const q of near) { const c = Math.cos(q.turn), s = Math.sin(q.turn); for (const p of wall(DRIVE.indexOf(q), hour, day, t, 1 - .75 * wet.value)) { const px = q.x + p.a * c + p.b * s, pz = q.z - p.a * s + p.b * c, d = Math.hypot(px - x, pz - z); if (d < 185 && (d < 45 || p.id * .618034 % 1 < this.some + d / 900) && !hush(px, pz)) all.push({ p, x: px, z: pz, T: q.turn + p.turn, d }) } }
    for (const { p, x: px, z: pz, T } of all.sort((a, b) => a.d - b.d).slice(0, this.men.cap - 24)) if (p.sits) { N.wall++; this.men.put(px, SEAT, pz, T + Math.sin(t * .3 + p.id) * .08, p.id, t * .6 + p.id, 0, 1) } else { N.feet++; this.men.put(px, .05, pz, T, p.id, t * (p.pace > 2 ? 9.4 : 5.2 * p.pace) + p.id, 1, 0); if (p.tea) this.tea.put(px + Math.cos(T) * .3, .02, pz - Math.sin(T) * .3, T) }
    for (const c of old) for (const p of door(c, hour, day, t)) if (roofAt(p.x, p.z) <= 0 && !hush(p.x, p.z)) { N.door++; this.men.put(p.x, .07, p.z, p.turn + Math.sin(t * .4 + p.id) * .1, p.id, t * .8 + p.id, 0, p.id % 3 ? 12 : 0) }
    const lit = uDark.value > .15, G = this.lamps.geometry, A = G.attributes.position.array as Float32Array, B = G.attributes.color.array as Float32Array; let k = 0; if (link) for (const r of rides(t, hour, day, x, z, 2900)) { if (hush(r.x, r.z)) continue; N.cars++; if (r.taxi) this.cabs.put(r.x, .07 + r.y, r.z, r.turn, r.pitch); else this.cars.tint(this.cars.put(r.x, .07 + r.y, r.z, r.turn, r.pitch), C.set(TONES[r.tone]))
      if (!lit || (k + 2) * 3 > A.length) continue; const s = Math.sin(r.turn), c = Math.cos(r.turn), d = Math.hypot(r.x - x, r.z - z), back = (cam.position.x - (r.x - this.base.x)) * s + (cam.position.z - (r.z - this.base.z)) * c < 0, f = back ? -2 : 2.05, far = Math.max(0, 1 - (d / 2300) ** 2); for (const e of [-.62, .62]) { A[k * 3] = r.x - this.base.x + s * f + c * e; A[k * 3 + 1] = r.y + .75; A[k * 3 + 2] = r.z - this.base.z + c * f - s * e; B[k * 3] = (back ? .9 : 1) * far; B[k * 3 + 1] = (back ? .1 : .93) * far; B[k * 3 + 2] = (back ? .06 : .78) * far; k++ } }
    G.setDrawRange(0, k); this.lamps.visible = k > 0; this.lamps.material.opacity = Math.min(1, uDark.value * 1.3); if (k) G.attributes.position.needsUpdate = G.attributes.color.needsUpdate = true
    this.men.end(); this.cars.end(); this.cabs.end(); this.tea.end()
  }
  dispose() { this.men.dispose(); this.cars.dispose(); this.cabs.dispose(); this.tea.dispose(); this.lamps.geometry.dispose(); this.lamps.material.dispose() }
}
