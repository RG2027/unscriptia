import { foot } from '../foot'
import { grab } from '../../files'
import { heard, rolls, sparkAt } from '../heard'
import { roads } from '../../play/sky'
import { murk, wet } from '../weather'
import { aboard, aside, into, out } from '../aboard'
import { adult, crush, EDGES, hanging, leans, outside, PACKED, room } from '../hang'
import { IN } from '../ride'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { get, now, onlyTaxis, world, type Agent, type Layout, type Line } from '../../net'
import { glowMat, lacquerMat, Parts, seeded } from '../geo'
import { below, COACH, coachAt, inside, lines, LONG, metroHalts, PLAT, stationsNear, trainsNear, type Frame, type Ref, type Running } from '../rails'
import { cabFront, car, carriage, crowdGeometry, crowdMaterial, crowdShadow, plate, rickshaw, rod, scooter, taxi, words } from '../vehicles'

import { metroLineOf, shuttles } from '../metros'
import { car as metroCar, CAR, carsOf, hourOf, inTube, lately, plan, progress, tube, TUBE, waiter } from '../tube'
import type { Metro } from './station'
import { BUS } from './busmap'
import { around, busy, inTrain, leg, platform, read, weekday, type Spot } from './busy'
import { flow, long, ready, step, waysOf, type Way as Entry } from './enter'
import { dayOff, festival, told } from './feast'
import { Fronts, HerSigns, Plates, StopBoards } from './busboards'
import { olden, PACE, REST, Way, Ways } from './busways'
import { MARK, road, type BusNow, type CarNow } from '../road'
import { around as mine, ME, wheel as his } from '../drive'
import { busSide, lanes } from './lanes'
import { hired, lift } from '../lift'
import { ashore, MARKS, spotOf } from './landmarks'
import { sees, Swarm, thin, view, weld } from './far'
import { grown, schoolRun, type Stander } from './street'
import { closed, shut } from '../shut'
import { linkAt } from '../strip'
import { rate } from '../../play/goods'
import { PLAIN, TONES as PAINT } from '../../play/wheel'
import { mahal, vayu } from '../luxury'
import { boarding, coming, forWhom, halted, herPlaces, leaving, partEnd, woman, type Halted } from '../platform'
import { along, deckAt, nodes, signal, state, tiles, WALK, type Edge, type Node, type Post, treads } from './tiles'

// Everything that moves on the real map and is not an agent: it runs in the browser only, and it keeps the rules of the road.
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3()
/** Copies of one vehicle. `size`: half its length, for what is in view. `steps`: from how far off a coarser shape will do, and how coarse it is. */
export class Fleet {
  m: THREE.InstancedMesh[]; private s: Swarm; private tones: THREE.InstancedMesh[]
  constructor(k: Parts, public cap: number, public base: THREE.Vector3, paint: THREE.Material = lacquerMat, private size = 6, steps: [number, number][] = [[38, .09], [105, .24]]) {
    const solid = k.merged('solid')!, glow = k.merged('glow'), all = glow ? mergeGeometries([solid, lamp(glow)])! : solid, far = steps.map(([from, cell]) => ({ from, parts: [[thin(all, cell), paint]] as [THREE.BufferGeometry, THREE.Material][] }))
    this.s = new Swarm([{ from: 0, parts: [[weld(solid), paint], ...(glow ? [[weld(glow), glowMat] as [THREE.BufferGeometry, THREE.Material]] : [])] }, ...far], cap, [far[0].parts[0][0], paint]); this.m = this.s.m; this.tones = [this.m[0], ...far.map((_, i) => this.m[i + (glow ? 2 : 1)])]
  }
  begin() { this.s.begin() }
  put(x: number, y: number, z: number, turn: number, pitch = 0, long = 1) { return this.s.put(M.compose(P.set(x - this.base.x, y, z - this.base.z), Q.setFromEuler(E.set(pitch, turn, 0, 'YXZ')), S.set(1, 1, long)), x, y + 1.2, z, this.size) }
  end() { this.s.end() }
  tint(i: number, c: THREE.Color) { if (i >= 0) { const o = this.tones[i >> 16]; o.setColorAt(i & 65535, c); if (o.instanceColor) o.instanceColor.needsUpdate = true } }
  dispose() { this.s.dispose() }
}
/** Lit panes in the coarse shapes are part of the paint: the mark travels in the colour and is read back in lacquerMat. Lamps are plain paint there. */
const lamp = (g: THREE.BufferGeometry) => { const o = g.clone(), a = o.attributes.color.array as Float32Array; for (let i = 0; i < a.length; i++) a[i] = a[i] > 3 ? a[i] - 4 : a[i] + 10; return o }
/** One coach of a twelve-coach local: white and purple, three wide doors on each side that never close. The sizes fit the platforms and the people who ride. */
export function emu(end: 0 | 1 | -1, pan = false, name = '', bare = false) {
  const k = new Parts(pan ? 64 : 60 + end), o = { L: 20.4, X: 1.61, floor: .92, foot: .84, roof: 3.56, doors: [-6.9, 0, 6.9], dw: 1.5, dh: 3.08, wins: [-9.1, -4.6, -3.4, -2.2, 2.2, 3.4, 4.6, 9.1], ww: .98, wy: [1.84, 2.84] as [number, number], skin: '#ece9e1', band: '#5f3f86', by: [1.04, 1.6] as [number, number], trim: '#e08a2c', ty: [1.63, 1.73] as [number, number], bay: [-3.45, 3.45], full: 0, bare }
  carriage(k, o, end); if (end) cabFront(k, o, end, name); for (const z of [-7.4, -2.4, 2.4, 7.4]) k.box(1.5, .2, 1.4, '#8f908c', [0, 4.02, z], undefined, .05)
  if (pan) { for (const s of [-1, 1]) { k.slab(.05, .05, 1.3, '#5a5c60', [s * .45, 4.45, .2], [.62, 0, 0]); k.slab(.05, .05, 1.2, '#5a5c60', [s * .45, 5.08, .2], [-.6, 0, 0]); for (const z of [-.6, 1]) k.cyl(.05, .07, .2, '#8a4a34', [s * .45, 4.18, z], undefined, 7) } k.slab(1.8, .05, .3, '#5a5c60', [0, 5.42, -.2]) } return k
}
/** Places in a coach: x, z, the way one faces, the pose, how often somebody is there. */
const SEATS: [number, number, number, number, number][] = [-6.9, 0, 6.9].flatMap(z => [-1, 1].flatMap(s => [[s * 1.36, z + s * .46, s * 1.45, 3, .85], [s * 1.28, z - s * .42, s * 1.9, 0, .6], [s * .5, z + .95, s * 1.2, 2, .75], [s * .46, z - 1.1, -s * 1.9, 2, .7], [s * .72, z + s * .1, s * 2.4, 0, .5], [s * .2, z + s * 1.7, s * .5, 2, .5]] as [number, number, number, number, number][]))
for (const m of [-3.45, 3.45]) for (const s of [-1, 1]) for (const e of [-1, 1]) for (const f of [-1, 1]) for (const w of [.76, 1.26]) SEATS.push([s * w, m + e * 1.2 + f * .18, f > 0 ? 0 : Math.PI, 1, .6])
/** Lacquer outside; inside a coach the light comes back from pale walls by day, and from the tubes at the ceiling after dark. */
export const emuMat = lacquerMat.clone(); emuMat.onBeforeCompile = (s, r) => {
  lacquerMat.onBeforeCompile(s, r); s.vertexShader = 'varying vec3 vIn;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vIn = position;')
  s.fragmentShader = 'varying vec3 vIn;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `if (abs(vIn.x) < 1.565 && vIn.y > .915 && vIn.y < 3.55 && abs(vIn.z) < 10.14) { float tube = .6 + .4 * cos(vIn.z * 1.85 + .1); totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(.13, .135, .14), vec3(.7, .67, .59) * (.5 + .3 * tube + .12 * vIn.y), uNight); }`)
}
/** On a festival the town keeps the hours of a Sunday. */
const holiday = dayOff
const COARSE: [number, number][] = [[34, .12], [110, .22]]
/** A coach that is near enough to see who is in it. d: metres from the camera. end: 1 with the cab in front, -1 behind. hers, calm: see herPlaces, and the coach of the elderly. */
type Close = { q: ReturnType<typeof coachAt>; d: number; tr: Running; much: number; seed: number; end: number; hers: [number, number] | null; calm: boolean }
/** The coaches of all trains around the camera, as they were drawn last. */
export const passing: { cars: { x: number; z: number; tr: Running }[] } = { cars: [] }
export class Trains {
  fleets: Fleet[]; private head: Fleet; private names = new Plates(); private signs = new HerSigns(); group = new THREE.Group(); private people: People; private eye = new THREE.Vector3(); private loads = new Map<string, { i: number; now: number; much: number }>()
  constructor(private base: THREE.Vector3) { this.fleets = [new Fleet(emu(-1, false, 'LOCAL 12'), 16, base, emuMat, 10.4, COARSE), new Fleet(emu(0), 100, base, emuMat, 10.4, COARSE), new Fleet(emu(0, true), 60, base, emuMat, 10.4, COARSE)]; this.head = new Fleet(emu(1), 24, base, emuMat, 10.4, COARSE); this.fleets.push(this.head); this.people = new People(520, base); this.group.add(...this.fleets.flatMap(f => f.m), this.people.group, this.names.mesh, this.signs.mesh) }
  update(l: Layout, t: number, x: number, z: number, reach: number, cam: THREE.Camera) {
    this.people.begin(cam); this.signs.begin(); this.eye.copy(cam.position); this.fleets.forEach(f => f.begin()); this.names.begin()
    const own = aboard.on?.seat.kind === 'train' ? aboard.on.seat : null // the coach that the viewer rides in is drawn from inside (inside/coach.ts)
    const all = trainsNear(l, t, x, z, reach), close: Close[] = [], cars: { x: number; z: number; tr: Running }[] = [], far = 125 * view.fine
    for (const tr of all) for (let c = 0; c < LONG; c++) {
      if (own && c === own.part && own.id === tr.line.id + ' ' + tr.k) { if (!c) { const q = coachAt(tr, (LONG - 1) / 2 * COACH); this.names.put(tr.line.name, q.x, q.y, q.z, q.turn, this.base) } continue }
      const q = coachAt(tr, ((LONG - 1) / 2 - c) * COACH); if (Math.hypot(q.x - x, q.z - z) > reach + 30) continue; const d = Math.hypot(q.x - this.eye.x, q.z - this.eye.z); if (d < far + 60) cars.push({ x: q.x, z: q.z, tr })
      const f = c === 0 ? this.head : this.fleets[c === LONG - 1 ? 0 : c % 3 === 1 ? 2 : 1]; if (f === this.fleets[2] && tr.moving > 3 && Math.hypot(q.x - x, q.z - z) < 130 && Math.random() < .0011 * (1 + wet.value * 2)) sparkAt(q.x, 5.5 + q.y, q.z)
      f.put(q.x, .1 + q.y + (tr.moving > .5 ? Math.sin(t * 6 + c) * .01 : 0), q.z, q.turn, q.pitch, q.long); if (!c && Math.hypot(q.x - this.eye.x, q.z - this.eye.z) < 130) this.names.put(tr.line.name, q.x, q.y, q.z, q.turn, this.base); const whom = forWhom(tr.line, c); if (whom && Math.hypot(q.x - this.eye.x, q.z - this.eye.z) < 120) this.signs.put(whom, partEnd(tr.line), q.x, q.y, q.z, q.turn, this.base); if (d < far && sees(q.x, 2 + q.y, q.z, 11)) close.push({ q, d, tr, much: this.load(l, tr.line, tr.k, t), seed: (tr.on!.id.charCodeAt(0) % 7) * 31 + tr.line.track * 7919 + (tr.k + 40) * 613 + c * 71, end: c === 0 ? 1 : c === LONG - 1 ? -1 : 0, hers: herPlaces(tr.line, c), calm: whom === 'senior' })
    }
    passing.cars = cars
    // The closest first, so that a full set leaves out only those who are far away. At the worst hours people hang out of the doors: one sees them from further off than those inside.
    close.sort((a, b) => a.d - b.d); for (const o of close) this.outer(o, cars); for (const o of close) if (o.d < 64 * view.fine) this.ride(o)
    this.fleets.forEach(f => f.end()); this.names.end(); this.signs.end(); this.people.end()
  }
  /** How full a train is, worked out once between two stops. */
  load(l: Layout, line: Line, k: number, t: number) { const now = Math.floor(t * 2); let q = this.loads.get(line.id + k); if (!q || q.now !== now) { const g = leg(l, line, k, t); if (!q || q.i !== g.i) { if (this.loads.size > 60) this.loads.clear(); this.loads.set(line.id + k, q = { i: g.i, now, much: .12 + .88 * inTrain(l, line, g.i, g.h, holiday(t) ? 0 : g.day) }) } q.now = now } return q.much }
  /** Those who hang out of the doors. Of a coach further away only the side that one sees. */
  private outer({ q, d, tr, much, seed, hers, calm }: Close, cars: { x: number; z: number; tr: Running }[]) {
    const k = calm ? 0 : crush(much, wet.value); if (!k) return; const eye = into(q, this.eye.x, this.eye.z)[0] > 0 ? 1 : -1, stops = tr.moving > 2 ? stationsNear(q.x, q.z, 60) : [], others = cars.filter(o => o.tr !== tr)
    for (const s of [-1, 1]) { if (d > 45 && s !== eye) continue; const free = tr.moving > 2 ? room(q, s, others, stops) : 0
      for (const z of IN.doors) for (const e of EDGES) { const her = !!hers && z > hers[0] && z < hers[1]; if (!outside(seed, z, s, e, k, her)) continue; const a = leans(tr.moving, free, seed, z, e), p = hanging(z, s, e, a), [X, Z] = out(q, p.x, p.z), id = 1000 + Math.abs(seed * 13 + z * 170 + s * 57 + e * 23 | 0) % 1985; this.people.put(X, 1.02 + q.y - p.z * Math.sin(q.pitch), Z, q.turn + p.face, adult(her ? woman(id) : id % 5 < 2 && id % 7 ? id - id % 5 + 2 : id), id % 9, p.look ? a : 0, p.look) } }
  }
  /** Who rides in this coach: people in the open doors, under the straps and on the benches. `much` 1: as many as there is room for. */
  private ride({ q: { x, y, z, turn }, d, much, seed, end, hers, calm }: Close) {
    const c = Math.cos(turn), s = Math.sin(turn), k = calm ? 0 : crush(much, wet.value); SEATS.forEach(([a, b, face, look, chance], i) => { const h = Math.abs(Math.sin(seed * 1.37 + i * 7.77) * 4375.85) % 1, g = (h * 977) % 1; if (h > chance * much * (calm ? .5 : 1) || (end && b * end > 7.9)) return; const door = IN.doors[Math.round(b / 6.9) + 1], behind = k > 0 && Math.abs(a) > 1.2 && look !== 1 && EDGES.some(e => outside(seed, door, Math.sign(a), e, k, !!hers && door > hers[0] && door < hers[1])) ? Math.sign(a) * .46 : 0, p = a - behind + (look === 1 ? 0 : (g - .5) * .16), q = b + (look === 1 ? 0 : ((g * 13) % 1 - .5) * .3); this.people.put(x + p * c + q * s, 1.02 + y, z - p * s + q * c, turn + face + (look === 1 ? 0 : (g - .5) * .9), hers && b > hers[0] && b < hers[1] ? woman(1000 + (seed + i * 37) % 1985) : 1000 + (seed + i * 37) % 1994, g * 6, 0, look === 3 && (g < .4 || behind) ? 0 : look) })
    if (k && d < 34 * view.fine) for (const d of IN.doors) PACKED.forEach(([a, b, face], i) => { const h = Math.abs(Math.sin(seed * 2.11 + i * 5.13 + d * 3.7) * 7351.3) % 1, g = (h * 911) % 1; if (h > k * .85 || end && (d + b) * end > 7.9) return; const id = 1000 + Math.abs(seed + i * 53 + d * 90 | 0) % 1985; this.people.put(x + a * c + (d + b) * s, 1.02 + y, z - a * s + (d + b) * c, turn + face + (g - .5) * .8, hers && d + b > hers[0] && d + b < hers[1] ? woman(id) : id, g * 6, 0, i % 3 ? 0 : 2) })
  }
  dispose() { for (const f of this.fleets) f.dispose(); this.names.dispose(); this.signs.dispose(); this.people.dispose() }
}
function metroCoach(color: string) {
  const k = new Parts(71), L = 21.1, W = '#e6eaec', G = '#22303a', D = [-7.8, -2.6, 2.6, 7.8]; k.box(2.88, 2.7, L, W, [0, 2.1, 0], undefined, .22); k.slab(2.92, .26, L - .1, color, [0, 1.2, 0]); k.slab(2.92, .1, L - .1, color, [0, 3.06, 0]); k.slab(2.5, .5, L - .6, '#33363b', [0, .5, 0]); k.slab(1.8, .2, 14, '#b9bfc2', [0, 3.5, 0]); for (const z of [-7.4, 7.4]) k.slab(2.1, .5, 2.6, '#26282c', [0, .3, z])
  for (const s of [-1, 1]) { for (const z of D) { k.slab(.04, 2.02, 1.4, '#cdd4d8', [s * 1.445, 2.0, z]); for (const e of [-1, 1]) k.slab(.05, .95, .46, '#dff0ff', [s * 1.45, 2.35, z + e * .34], undefined, 'glow'); k.slab(.06, 2.02, .03, '#5a6166', [s * 1.45, 2, z]) } for (const z of [-5.2, 0, 5.2]) k.slab(.05, .95, 3.3, '#dff0ff', [s * 1.445, 2.35, z], undefined, 'glow'); for (const e of [-1, 1]) k.slab(.05, .95, 1, '#dff0ff', [s * 1.445, 2.35, e * 9.5], undefined, 'glow') }
  for (const z of [-1, 1]) { k.slab(2.2, 1.2, .05, G, [0, 2.5, z * (L / 2 + .01)]); for (const s of [-1, 1]) k.slab(.3, .1, .06, '#fff2d8', [s * .95, 1.5, z * (L / 2 + .01)], undefined, 'glow') } return k
}
export class MetroTrains {
  private fleets: Map<string, Fleet>; group = new THREE.Group(); private made: Metro[] | null = null; private folk: People
  constructor(base: THREE.Vector3) { this.folk = new People(150, base); this.fleets = new Map(['1', '2A', '7', 'N1'].map(q => [metroLineOf(q).color, new Fleet(metroCoach(metroLineOf(q).color), q === 'N1' ? 12 : 30, base, undefined, 11, [[60, .2]])])); this.group.add(...[...this.fleets.values()].flatMap(f => f.m), this.folk.group) }
  /** The trains of every line that is open, on their real stations, as often as the real ones and only while those run. The car that the viewer rides in, and those beside it, are drawn from inside (inside/tube.ts). */
  update(l: Layout, list: Metro[], t: number, x: number, z: number, reach: number, cam: THREE.Camera) {
    for (const f of this.fleets.values()) f.begin(); if (list.length && this.made !== list) { this.made = list; tube.plans = shuttles(metroHalts).map(s => plan(l, s, list[s.way].total, list[s.way].at)) }
    const own = aboard.on?.seat.kind === 'metro' ? aboard.on.seat : null
    tube.plans.forEach((p, i) => { const m = list[p.s.way]; if (!m || m.box[0] > x + reach || m.box[1] < x - reach || m.box[2] > z + reach || m.box[3] < z - reach) return; const f = this.fleets.get(metroLineOf(p.s.line).color) ?? [...this.fleets.values()][0], cars = carsOf(p.s.line)
      for (const way of [1, -1] as const) p.starts[way].forEach((from, n) => { const q = progress(p, way, from, t); if (!q) return; const mine = own && own.id === `${i} ${way} ${n}`; for (let c = 0; c < cars; c++) { if (mine && Math.abs(c - own.part) < 2) continue; const e = metroCar(p, way, q.d, c, cars); if (Math.abs(e.x - x) + Math.abs(e.z - z) > reach * 1.4) continue; f.put(e.x, e.y, e.z, e.turn, e.pitch) } }) })
    for (const f of this.fleets.values()) f.end()
    // People on the platforms near by. They come one after another, and walk to the doors when their train is in.
    this.folk.begin(cam); let left = 150; const h = hourOf(l, t), day = dayOff(t) ? 0 : weekday(l, t); for (const p of tube.plans) { const m = list[p.s.way], near = p.s.at.findIndex(d => { const q = m.at(d); return Math.hypot(q.x - x, q.z - z) < 150 }); if (near < 0) continue; const cars = carsOf(p.s.line), doors = Array.from({ length: cars }, (_, c) => TUBE.doors.map(d => d - (c - (cars - 1) / 2) * CAR)).flat(), much = inTube(p.s.line, h, day)
      for (const way of [1, -1] as const) { const stop = way > 0 ? near : p.s.at.length - 1 - near; if (stop === p.s.at.length - 1) continue; const q = lately(p, way, stop, t), o = m.at(p.s.at[near]), c = Math.cos(o.turn), s = Math.sin(o.turn); for (let n = 0; n < 60 && left > 0; n++) { const w = waiter(n + (way > 0 ? 0 : 97) + near * 13, q, much, doors); if (!w) continue; left--; const X = w.out * way, Z = w.along * way; this.folk.put(o.x + X * c + Z * s, o.y + 1.14, o.z - X * s + Z * c, o.turn - Math.PI / 2 * way + w.look, w.id, w.walk ? t * 6 + n : n % 6 + t * .4, w.walk ? 1 : 0) } } } this.folk.end()
  }
  dispose() { tube.plans = []; this.folk.dispose(); for (const f of this.fleets.values()) f.dispose() }
}

/** The red city bus. */
function cityBus() {
  const k = new Parts(81), R = '#c5281f', G = '#2f3f48'; k.box(2.4, 2.55, 10.4, R, [0, 1.75, 0], undefined, .2); k.slab(2.44, .3, 10.3, '#f1e6cf', [0, 1.35, 0]); k.box(2.3, .16, 10, '#e9e2d2', [0, 3.05, 0], undefined, .06); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) if (!(s > 0 && i === 7)) k.slab(.05, .85, 1.02, i % 3 ? '#ffe0ac' : G, [s * 1.21, 2.2, -4.3 + i * 1.18], undefined, i % 3 ? 'glow' : 'solid')
  k.slab(2.1, 1.25, .05, G, [0, 2, 5.21]); k.slab(1.8, .8, .05, G, [0, 2.2, -5.21]); k.slab(1.7, .3, .06, '#ffb648', [0, 2.82, 5.22], undefined, 'glow'); for (const z of [4.1, -.4]) { // folding doors: two leaves of glass in a frame, and the step below
    k.slab(.03, 2.08, 1.12, '#3a3c42', [1.205, 1.52, z]); k.slab(.3, .06, 1.1, '#8b8f92', [1.12, .5, z]); for (const o of [-.27, .27]) { k.slab(.03, 1.96, .5, '#b9241c', [1.222, 1.54, z + o]); k.slab(.02, 1.02, .38, G, [1.24, 1.92, z + o]); k.slab(.02, .5, .38, G, [1.24, .98, z + o]); k.slab(.03, .5, .025, '#c9c6bd', [1.25, 1.5, z + o * .3]) } }
  for (const s of [-1, 1]) { k.slab(.02, .035, 9, '#c9c6bd', [s * 1.235, 2.12, -.1]); k.slab(.02, .05, 10.2, '#8f1f18', [s * 1.215, .82, 0]); k.box(.1, .36, .2, '#26282e', [s * 1.36, 2.3, 5.15], undefined, .04); k.slab(.3, .03, .03, '#26282e', [s * 1.25, 2.5, 5.14]); k.slab(.02, .75, .02, '#1b1c20', [s * .45, 1.78, 5.25], [0, 0, s * .5]) } k.slab(.03, 1.2, .03, '#1b1c20', [0, 2, 5.24]); for (const z of [5.29, -5.23]) k.slab(.6, .14, .02, '#efc53a', [0, .56, z]); k.box(2.42, .22, .2, '#d8d3c6', [0, .55, 5.18], undefined, .05); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) if ((i + (s > 0 ? 0 : 1)) % 2) { k.ball(.1, i % 3 ? '#8d5834' : '#b5794c', [s * .85, 2.2, -4 + i * 1.18], [.9, 1.2, 1], 'solid', 8); k.ball(.106, '#1d1716', [s * .85, 2.235, -4.02 + i * 1.18], [.92, 1.05, 1], 'solid', 7) }
  for (const z of [3.1, -3.2]) for (const s of [-1, 1]) { k.cyl(.58, .58, .03, '#1b1c20', [s * 1.2, .56, z], [0, 0, Math.PI / 2], 20); k.cyl(.48, .48, .26, '#1c1d20', [s * 1.1, .48, z], [0, 0, Math.PI / 2], 20); k.cyl(.27, .27, .27, '#9a968c', [s * 1.11, .48, z], [0, 0, Math.PI / 2], 14); k.cyl(.1, .12, .3, '#5a5c60', [s * 1.12, .48, z], [0, 0, Math.PI / 2], 8) } for (const s of [-1, 1]) { k.ball(.13, '#fff0c8', [s * .9, .85, 5.2], [1, 1, .4], 'glow', 7); k.slab(.24, .14, .05, '#ff5a3c', [s * .95, .9, -5.22], undefined, 'glow') } return k
}
/** A wheel with its tyre, rim and hub. */
function wheel(k: Parts, x: number, z: number, r: number, w: number) { const R: [number, number, number] = [0, 0, Math.PI / 2], s = Math.sign(x); k.cyl(r, r, w, '#1c1d20', [x, r, z], R, 18); k.cyl(r * .58, r * .58, w + .02, '#a8a59b', [x, r, z], R, 14); k.cyl(r * .3, r * .36, w + .05, '#5a5c60', [x + s * .01, r, z], R, 8) }
/** A goods truck as they are painted in India: a wooden crown over the windscreen, bright panels on the sides, flowers, peacock feathers and a polite request on the tail. */
function truck() {
  const k = new Parts(82), O = '#e08a2c', G = '#3f5560', N = '#1b1c20', Y = '#f0bd35', R = '#b8322a', B = '#23608c', D = '#2b2d33', disc = (r: number, c: string, x: number, y: number, z: number, s: [number, number, number] = [1, 1, 1], turn = 0) => k.add(new THREE.CircleGeometry(r, 12), c, { p: [x, y, z], s, r: [0, 0, turn] }, 'solid', 0)
  const flower = (x: number, y: number, z: number, r: number, a: string, b: string) => { for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; disc(r * .42, i % 2 ? a : b, x + Math.cos(t) * r * .62, y + Math.sin(t) * r * .62, z, [1.25, .72, 1], t) } disc(r * .3, Y, x, y, z + .003) }
  // frame and cab
  for (const s of [-1, 1]) k.slab(.14, .2, 5.9, D, [s * .42, .72, .1]); k.box(2.1, .86, 1.7, O, [0, 1.08, 2.5], undefined, .1); k.box(2.1, .14, 1.72, O, [0, 2.46, 2.49], undefined, .06); k.slab(2, .92, .06, O, [0, 1.95, 1.69])
  for (const s of [-1, 1]) {
    k.slab(.09, .95, .1, O, [s * 1, 1.95, 3.29]); k.slab(.08, .95, .1, O, [s * 1, 1.95, 1.72]); k.slab(.03, .9, 1.42, G, [s * 1.0, 1.98, 2.5]); k.slab(.05, .9, .04, N, [s * 1.01, 1.98, 2.86]); k.slab(.05, .05, 1.5, Y, [s * 1.045, 1.53, 2.5]); k.slab(.012, .74, .02, N, [s * 1.052, 1.12, 1.98]); k.slab(.012, .74, .02, N, [s * 1.052, 1.12, 3.02]); k.slab(.03, .035, .16, '#c9c6bd', [s * 1.06, 1.36, 2.14])
    rod(k, [s * 1.02, 2.3, 3.3], [s * 1.26, 2.2, 3.4], .014, .014, N, 5); rod(k, [s * 1.02, 1.62, 3.3], [s * 1.26, 1.72, 3.4], .014, .014, N, 5); k.box(.2, .42, .06, N, [s * 1.27, 1.96, 3.4], undefined, .025); k.slab(.16, .36, .01, '#b9c8ce', [s * 1.27, 1.96, 3.366])
    k.cyl(.54, .54, .4, D, [s * .86, .47, 2.3], [0, 0, Math.PI / 2], 18); k.slab(.36, .05, 1.2, D, [s * .98, 1.0, -2]); for (const e of [-1, 1]) k.slab(.36, .05, .34, D, [s * .98, .9, -2 + e * .7], [e * .7, 0, 0]); k.slab(.36, .42, .02, N, [s * .95, .46, -2.72]); k.slab(.06, .05, 1.9, '#8b8f92', [s * 1.08, .62, .3]); k.slab(.06, .05, 1.9, '#8b8f92', [s * 1.08, .4, .3]); k.box(.5, .42, .9, s > 0 ? '#3b4a5a' : D, [s * .78, .55, .5], undefined, .06)
  }
  k.slab(1.9, .9, .04, G, [0, 1.98, 3.31]); k.slab(.05, .9, .05, O, [0, 1.98, 3.325]); for (const s of [-1, 1]) k.slab(.016, .52, .016, N, [s * .4, 1.84, 3.345], [0, 0, s * .6])
  k.slab(1.5, .34, .03, N, [0, 1.17, 3.355]); for (let i = 0; i < 4; i++) k.slab(1.44, .03, .04, '#c9c6bd', [0, 1.05 + i * .08, 3.36]); k.box(2.2, .24, .16, Y, [0, .66, 3.36], undefined, .04); for (let i = 0; i < 6; i++) k.slab(.14, .235, .01, N, [-.92 + i * .368, .66, 3.443], [0, 0, .5]); plate(k, .66, 3.452, true)
  k.slab(2.1, .4, .07, R, [0, 2.7, 3.2]); k.slab(1.98, .3, .02, Y, [0, 2.7, 3.24]); k.slab(1.9, .23, .02, B, [0, 2.7, 3.25]); for (let i = 0; i < 5; i++) flower(-.72 + i * .36, 2.7, 3.265, .1, '#f3e8d2', '#e0567f'); for (let i = 0; i < 17; i++) k.ball(.045, i % 2 ? '#f0a020' : '#e8662c', [-.9 + i * .1125, 1.545 - .1 * (1 - ((i - 8) / 8) ** 2), 3.38], undefined, 'solid', 5)
  // the body: planks and posts, an open top with sacks under a sheet
  k.slab(2.2, .12, 4.4, '#6b4a30', [0, .96, -.7]); for (const s of [-1, 1]) { for (let j = 0; j < 4; j++) k.slab(.06, .37, 4.4, [O, B, O, R][j], [s * 1.08, 1.2 + j * .385, -.7]); for (let i = 0; i < 5; i++) k.slab(.05, 1.6, .1, Y, [s * 1.125, 1.77, -2.84 + i * 1.07]); k.at([s * 1.114, 0, 0], s * Math.PI / 2, () => { for (let i = 0; i < 4; i++) flower(-s * (-2.3 + i * 1.07), 1.97, .004, .15, '#f3e8d2', '#e0567f') }) }
  k.slab(2.2, 1.6, .07, O, [0, 1.77, 1.46]); k.box(2.06, .5, 4.2, '#7c7a58', [0, 2.52, -.7], undefined, .2); for (const z of [-2, -.7, .6]) k.slab(2.1, .03, .03, '#d8c9a0', [0, 2.775, z])
  // the tail
  k.at([0, 0, -2.88], Math.PI, () => {
    k.slab(2.2, 1.66, .05, O, [0, 1.77, 0]); k.slab(2.1, .3, .012, R, [0, 2.4, .028]); words(k, 'HORN OK PLEASE', 0, 2.4, .037, .034, '#fbe9b8'); k.slab(2.04, .98, .012, Y, [0, 1.7, .026]); k.slab(1.96, .9, .012, '#1f7a78', [0, 1.7, .03]); k.slab(.04, 1.0, .02, Y, [0, 1.7, .032])
    for (const s of [-1, 1]) { flower(s * .5, 1.68, .042, .24, '#f3e8d2', '#e0567f'); for (const e of [-1, 1]) for (const f of [-1, 1]) { const x = s * .5 + e * .34, y = 1.68 + f * .27, t = e * f > 0 ? -.8 : .8; disc(.12, '#2f9a4e', x, y, .038, [.62, 1.2, 1], t); disc(.07, Y, x, y, .041, [.8, 1.1, 1], t); disc(.042, B, x, y, .044) } }
    for (let i = 0; i < 10; i++) k.slab(.2, .09, .01, i % 2 ? '#fbe9b8' : R, [-.95 + i * .211, 1.06, .03]); for (const s of [-1, 1]) { k.slab(.2, .12, .03, '#ff5a3c', [s * .9, .9, .045], undefined, 'glow'); k.slab(.3, .2, .03, D, [s * .9, .9, .02]); rod(k, [s * .7, 2.56, .04], [s * .7, 2.0, .07], .012, .012, '#8b8f92', 4) } plate(k, .78, .05, true); k.box(2, .14, .1, D, [0, .6, 0], undefined, .02)
  })
  for (const s of [-1, 1]) { wheel(k, s * .95, 2.3, .45, .28); wheel(k, s * .93, -2, .45, .36); k.cyl(.17, .17, .03, '#c9c6bd', [s * .8, .95, 3.35], [Math.PI / 2, 0, 0], 14); k.ball(.13, '#fff0c8', [s * .8, .95, 3.36], [1, 1, .4], 'glow', 8); k.slab(.1, .1, .03, '#f0912c', [s * .99, .95, 3.36]) } return k
}
/** The white van of the hospital. */
export function ambulance() {
  const k = new Parts(83), W = '#f4f2ec', G = '#3f5560', N = '#1b1c20', R = '#c8322a'
  k.hull([[-2.26, .42], [2.2, .42], [2.3, .6], [2.27, 1.12], [2.02, 1.36], [1.42, 2.2], [1.2, 2.33], [-2.12, 2.35], [-2.28, 2.2], [-2.3, .6]], 1.9, W, .09); k.slab(1.62, .98, .03, G, [0, 1.76, 1.745], [-.62, 0, 0]); for (const s of [-1, 1]) k.slab(.016, .6, .016, N, [s * .36, 1.6, 1.88], [-.62, 0, s * .5])
  for (const s of [-1, 1]) {
    k.slab(.02, .2, 4.3, R, [s * .952, 1.2, -.05]); k.slab(.02, .05, 4.3, '#2d5fa8', [s * .952, 1.04, -.05]); k.slab(.016, .52, .82, G, [s * .952, 1.8, .92]); k.slab(.018, .52, .05, W, [s * .954, 1.8, 1.1]); k.slab(.016, .5, 1.0, '#dfe6e6', [s * .952, 1.8, -1.45]); for (const z of [1.42, .42, -.7]) k.slab(.01, 1.6, .015, N, [s * .953, 1.35, z]); for (const z of [.55, -.55]) k.slab(.03, .035, .16, N, [s * .96, 1.4, z]); k.slab(.03, .03, 1.9, '#8b8f92', [s * .955, 1.5, -1.4])
    k.at([s * .964, 0, -.14], s * Math.PI / 2, () => words(k, 'AMBULANCE', 0, 1.8, 0, .024, R)); rod(k, [s * .93, 1.5, 1.5], [s * 1.08, 1.56, 1.56], .014, .014, N, 5); k.box(.14, .24, .08, N, [s * 1.1, 1.62, 1.56], undefined, .03); k.slab(.11, .2, .01, '#b9c8ce', [s * 1.1, 1.62, 1.516])
    for (const z of [1.45, -1.45]) { k.cyl(.43, .43, .04, N, [s * .94, .38, z], [0, 0, Math.PI / 2], 20); k.slab(.12, .26, .02, N, [s * .87, .3, z - .47]); wheel(k, s * .87, z, .36, .22) }
    k.ball(.13, s > 0 ? '#ff4a3c' : '#6fa0ff', [s * .45, 2.46, .9], [1.7, .8, 1], 'glow', 8); k.ball(.13, '#fff0c8', [s * .7, .88, 2.27], [1.2, .9, .4], 'glow', 8); k.slab(.14, .3, .05, '#ff5a3c', [s * .75, .92, -2.31], undefined, 'glow'); k.slab(.66, .5, .02, G, [s * .38, 1.82, -2.305])
  }
  k.box(1.5, .06, .3, D2, [0, 2.38, .9], undefined, .02); k.slab(1.1, .16, .03, N, [0, .92, 2.3]); k.box(1.86, .24, .16, '#3a3c42', [0, .56, 2.28], undefined, .05); k.box(1.86, .2, .12, '#3a3c42', [0, .5, -2.3], undefined, .04); k.slab(.015, 1.7, .01, N, [0, 1.4, -2.303]); k.slab(.04, .2, .04, N, [.1, 1.3, -2.32]); plate(k, .56, 2.37); k.at([0, 0, 0], Math.PI, () => { plate(k, .72, 2.32); words(k, 'AMBULANCE', 0, 2.17, 2.318, .02, R) })
  k.at([0, 1.2, 2.25], 0, () => words(k, 'AMBULANCE', 0, 0, .03, .024, R)); return k
}
const D2 = '#2b2d33'

const at_ = { x: 0, z: 0, dx: 0, dz: 0, half: 4 }, A2 = { ...at_ }, B2 = { ...at_ }, BUS_CELLS = new Set(BUS.has.split(' ')), at = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }, ahead = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }
type Car = { kind: number; own: number; e: Edge | null; way: 1 | -1; s: number; v: number; max: number; len: number; x: number; z: number; y: number; turn: number; tone: number; stuck: number; lane: number; /** 1 or 2 for one of the fine cars. */ fine: number; /** Ridden by the viewer: its own clock, and the metres since he got in. */ t?: number; went?: number; /** Where he will turn at the next corner. */ next?: { e: Edge; way: 1 | -1 } | null }
type Bus = { id: string; line: Way; s: number; v: number; rest: number; halt: number; x: number; z: number; y?: number; turn: number; gone: boolean; /** Ridden by the viewer: its own clock, and how many stops lie behind it. */ t?: number; stops?: number }
export type Body = { x: number; z: number }
/** Has the viewer just come to a new place? Then streets and platforms fill at once, before his eyes; otherwise people and cars come in from out of sight. */
class Arrival {
  private x = 1e9; private z = 0; private until = 0; private calm = 0
  now(x: number, z: number) { const t = performance.now(), d = Math.hypot(x - this.x, z - this.z); this.x = x; this.z = z; if (d > 25) { this.until = t + 9000; this.calm = 0 } if (t > this.until) return false; if (state.waiting > 0 || d > 1) this.calm = 0; else if (++this.calm > 40) this.until = 0; return true }
}
/** Width of the footpath inside a main road, as in the worker. */
const FOOT = 1.4
const TONES = ['#e8e4da', '#8fa39a', '#a33a4e', '#33506b', '#c9c4b8', '#4f5458', '#b5b9bb']
const KINDS = ['auto', 'car', 'scooter', 'truck'] as const, LEN = [2.6, 4, 1.9, 6.6], RANGE = 240
/** The Sea Link has cars of its own (strip.ts). */
const links = new WeakMap<Edge, boolean>(), bridge = (e: Edge) => { let b = links.get(e); if (b === undefined) { if (e.c > 2) b = false; else { along(e, e.L / 2, ahead); b = linkAt(ahead.x, ahead.z) } links.set(e, b) } return b }
export class Traffic {
  group = new THREE.Group(); private fleets: Fleet[]; private cars: Car[] = []; private busy: Fleet; private cab: Fleet; /** The two fine cars (luxury.ts). Few of them drive about, and most of those where homes cost most. */ private grand: Fleet[]; private buses = new Map<string, Bus>(); private roads: Edge[] = []; private sum: number[] = []; private seen = -1; private shut = ''; private at = { x: 1e9, z: 0 }; private r = seeded(5); private ways = new Ways(BUS.cell); private old: Way[] | null = null; private asked = new Set<string>(); private askAt = 0; private passes: { way: Way; on: [number, number][] }[] | null = null; private passed = { x: 0, z: 0, v: -1 }; private done = new Set<string>(); private fronts = new Fronts(); private boards = new StopBoards(); private gone = false; private here = new Arrival(); beams: [number, number, number, number][] = []; private stops: Post[] = []
  constructor(public base: THREE.Vector3, n: number) {
    this.fleets = [new Fleet(rickshaw(), n, base, undefined, 2), new Fleet(car(), n, base, undefined, 2.5), new Fleet(scooter(), n, base, undefined, 1.6), new Fleet(truck(), 12, base, undefined, 4)]; this.open(); this.busy = new Fleet(cityBus(), Math.max(8, Math.round(n / 3)), base); this.cab = new Fleet(taxi(), n, base, undefined, 2.5); this.grand = [new Fleet(vayu(), 5, base, undefined, 2.6), new Fleet(mahal(), 5, base, undefined, 2.8)]; this.group.add(...[...this.fleets, this.busy, this.cab, ...this.grand].flatMap(f => f.m), this.fronts.mesh, this.boards.group)
    for (let i = 0; i < n; i++) { const q = this.r(), kind = q < .5 ? 0 : q < .74 ? 1 : q < .95 ? 2 : 3; this.cars.push({ kind, own: kind, e: null, way: 1, s: 0, v: 0, max: (kind === 3 ? 6.5 : kind === 2 ? 9 : 7.6) + this.r() * 2, len: LEN[kind], x: 0, z: 0, y: 0, turn: 0, tone: Math.floor(this.r() * 7), stuck: 0, lane: this.r(), fine: 0 }) }
  }
  /** Which roads may a car use? */
  private static fit = (e: Edge, kind: number) => !bridge(e) && e.c <= (kind === 3 ? 3 : kind === 1 ? 4 : 5) && e.w >= (kind === 3 ? 3.4 : e.one ? 1.6 : kind === 1 ? 2.5 : 1.9)
  private gather(x: number, z: number) {
    if (this.shut !== shut.key) { this.shut = shut.key; this.seen = -1 } if (this.seen === state.version && Math.hypot(this.at.x - x, this.at.z - z) < 40) return; this.seen = state.version; this.at = { x, z }; this.roads = []; this.sum = []; this.stops = []; let s = 0
    for (const t of tiles.values()) { if (Math.abs(t.x - x) > RANGE + 260 || Math.abs(t.z - z) > RANGE + 260) continue; for (const e of t.edges) { if (e.c > 5 || e.L < 14 || e.w < 1.9) continue; along(e, e.L / 2, at); if (Math.hypot(at.x - x, at.z - z) > RANGE || bridge(e) || closed(e, t.x, t.z)) continue; this.roads.push(e); s += e.L * [3, 3, 3, 2, 1, .5][e.c]; this.sum.push(s) } for (const p of t.posts) if (Math.hypot(p.x - x, p.z - z) < RANGE + 60) this.stops.push(p) }
  }
  private place(c: Car, first: boolean, cam: THREE.Camera) {
    if (!this.roads.length) return
    if (c.own === 0) { const cab = onlyTaxis(this.at.x, this.at.z); c.kind = cab ? 1 : 0; c.len = LEN[c.kind]; if (cab) c.tone = 5 }
    if (c.own === 1) { const q = this.r() * 30; c.fine = q < rate(this.at.x, this.at.z) ? this.r() < .5 ? 1 : 2 : 0; c.len = [LEN[1], 4.5, 5.2][c.fine]; if (c.fine) c.tone = Math.floor(this.r() * 4) }
    for (let i = 0; i < 6; i++) { const v = this.r() * this.sum[this.sum.length - 1]; let lo = 0, hi = this.sum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (this.sum[m] < v) lo = m + 1; else hi = m } const e = this.roads[lo]; if (!Traffic.fit(e, c.kind)) continue; const s = 4 + this.r() * (e.L - 8), d = Math.hypot(along(e, s, at).x - this.at.x, at.z - this.at.z); if (!first && d < 120) continue
      P.set(at.x - this.base.x, 1, at.z - this.base.z); if (!first && d < 200) { cam.getWorldDirection(S); const dx = at.x - (cam.position.x), dz = at.z - cam.position.z; if (dx * S.x + dz * S.z > 0) continue }
      if (this.cars.some(o => o !== c && o.e && Math.hypot(o.x - at.x, o.z - at.z) < 7) || [...this.buses.values()].some(o => Math.hypot(o.x - at.x, o.z - at.z) < 11)) continue; c.e = e; c.way = e.one || this.r() < .5 ? 1 : -1; c.s = s; c.v = 3; c.stuck = 0; this.spot(c, 1); return }
  }
  /** How far to the left of the middle of the road it drives. */
  private offset(c: Car, e: Edge) { const hw = e.w >= 3.5 ? e.w - FOOT : e.w, wide = hw > 5 && !e.one; return e.one ? hw > 3 ? (c.lane < .5 ? -1 : 1) * hw * .42 : 0 : wide ? hw * (c.lane < .5 ? .3 : .7) : Math.max(.95, Math.min(hw * .5, hw - .9)) }
  private spot(c: Car, k: number) {
    const e = c.e!; along(e, c.s, at); const dx = at.dx * c.way, dz = at.dz * c.way, off = this.offset(c, e)
    const x = at.x + dz * off, z = at.z - dx * off, t = Math.atan2(dx, dz); let d = t - c.turn; d = Math.atan2(Math.sin(d), Math.cos(d)); if (k === 1) { c.x = x; c.z = z; c.turn = t } else { c.x += (x - c.x) * k; c.z += (z - c.z) * k; c.turn += d * Math.min(1, k * .8) } c.y += (at.y - c.y) * (k === 1 ? 1 : .3)
  }
  private onward(c: Car) {
    const e = c.e!, n: Node = c.way > 0 ? e.b : e.a, list = n.e.filter(q => q !== e && Traffic.fit(q, c.kind) && !(q.one && q.b === n && q.a !== n) && !(c.t === undefined && shut.list.length + shut.more.length > 0 && tiles.has(q.tile) && closed(q, tiles.get(q.tile)!.x, tiles.get(q.tile)!.z))); along(e, c.way > 0 ? e.L : 0, at); const hx = at.dx * c.way, hz = at.dz * c.way
    let best: Edge | null = null, w = 0; for (const q of list) { const out = q.a === n ? 1 : -1; along(q, out > 0 ? 0 : q.L, ahead); const dot = (ahead.dx * hx + ahead.dz * hz) * out; if (dot < -.85) continue; const m = (dot > .8 ? 3 : 1) * [4, 4, 4, 3, 1.2, .5][q.c]; w += m; if (this.r() * w < m) best = q }
    const over = c.way > 0 ? c.s - e.L : -c.s; if (!best) { if (c.t === undefined && (list.length || e.one)) { c.e = null; return } c.way = -c.way as 1; c.s = c.way > 0 ? over : e.L - over; return }
    c.e = best; c.way = best.a === n ? 1 : -1; c.s = c.way > 0 ? over : best.L - over
  }
  /** Room in front of something at x, z that looks along dx, dz. */
  private room(x: number, z: number, dx: number, dz: number, len: number, me: unknown, people: Body[]) {
    let free = 60; for (const o of this.cars) { if (o === me || !o.e) continue; const a = o.x - x, b = o.z - z, k = a * dx + b * dz; if (k < 0 || k > 32 || Math.abs(a * dz - b * dx) > 1.25 + k * .02) continue; if (Math.sin(o.turn) * dx + Math.cos(o.turn) * dz < -.5) continue; free = Math.min(free, k - (len + o.len) / 2 - .9) }
    for (const o of [...this.buses.values(), ...this.lifts.values(), ...this.left]) { if (o === me) continue; const a = o.x - x, b = o.z - z, k = a * dx + b * dz; if (k < 0 || k > 32 || Math.abs(a * dz - b * dx) > 1.8 || Math.sin(o.turn) * dx + Math.cos(o.turn) * dz < -.3) continue; free = Math.min(free, k - (len + 10.6) / 2 - 1) }
    for (const o of people) { const a = o.x - x, b = o.z - z, k = a * dx + b * dz; if (k > 0 && k < 16 && Math.abs(a * dz - b * dx) < 1.5) free = Math.min(free, k - len / 2 - 1.6) } return free
  }
  /** The one that is ridden is steered like a real one: its front wheels look at a point of the lane a few metres ahead, round the corner too, and it turns no tighter than it can. */
  private steer(c: Car, dt: number) {
    const e = c.e!, left = c.way > 0 ? e.L - c.s : c.s, near = left < 14; if (near && c.next === undefined) { const k = { ...c }; this.onward(k); c.next = k.e && { e: k.e, way: k.way } } // decided before the corner
    const look = 2.4 + c.v * .45 + c.len * .3, over = look - left, n = over > 0 && c.next ? c.next : null; if (n) this.lane(c, n.e, n.way > 0 ? Math.min(over, n.e.L) : Math.max(0, n.e.L - over), n.way); else this.lane(c, e, c.s + look * c.way, c.way)
    const dx = this.aim.x - c.x, dz = this.aim.z - c.z; let d = Math.atan2(dx, dz) - c.turn; d = Math.atan2(Math.sin(d), Math.cos(d)); const tight = 1 / (c.len > 9 ? 7 : [2.4, 3.6, 1.9, 6][c.kind]), far = Math.max(1, Math.hypot(dx, dz)), bend = Math.abs(d) > 1.6 ? Math.sign(d) * tight * 1.5 : THREE.MathUtils.clamp(2 * Math.sin(d) / far, -tight, tight)
    if (Math.abs(bend) > .12) c.v = Math.min(c.v, Math.max(1.8, c.v - 6 * dt, Math.sqrt(2.2 / Math.abs(bend)))); const go = c.v * dt; c.turn += bend * go; c.x += Math.sin(c.turn) * go; c.z += Math.cos(c.turn) * go; c.went = (c.went ?? 0) + go
    this.lane(c, e, c.s, c.way); const on = (c.x - this.aim.x) * this.aim.dx + (c.z - this.aim.z) * this.aim.dz; c.s += c.way * Math.max(near ? go * .7 : -go, Math.min(on, go * 2)); c.s = c.way > 0 ? Math.max(0, c.s) : Math.min(e.L, c.s); c.y += (at.y - c.y) * Math.min(1, dt * 8)
    if (c.way > 0 ? c.s >= e.L : c.s <= 0) { if (c.next) { c.e = c.next.e; c.way = c.next.way; c.s = c.way > 0 ? 0 : c.e.L } else this.onward(c); c.next = undefined }
  }
  private aim = { x: 0, z: 0, dx: 0, dz: 0 }
  /** The middle of its lane at s, and which way it goes there. Past an end it goes straight on. */
  private lane(c: Car, e: Edge, s: number, way: number) { const q = Math.max(0, Math.min(e.L, s)); along(e, q, at); const dx = at.dx * way, dz = at.dz * way, off = this.offset(c, e), more = (s - q) * way; this.aim = { x: at.x + dz * off + dx * more, z: at.z - dx * off + dz * more, dx, dz } }
  /** One vehicle of the road drives on. False when it is out of sight or has nowhere to go. */
  private move(c: Car, id: string, t: number, dt: number, people: Body[]) {
    const e = c.e!, own = c.t !== undefined, dx = Math.sin(c.turn), dz = Math.cos(c.turn); let free = this.room(c.x, c.z, dx, dz, c.len, c, people); const end = c.way > 0 ? e.zb : e.za, left = c.way > 0 ? e.L - c.s : c.s, n = c.way > 0 ? e.b : e.a
    if (end > .1) { const d = left - end - 2.9 - c.len / 2; if (d > -1.2 && signal(n.x, n.z, t) < WALK) free = Math.min(free, Math.max(0, d)) } else if (n.e.length > 2 && left < 9) free = Math.min(free, 3.4 + left) // slower into a corner
    const behind = own ? undefined : this.rides.find(o => { if (o.v < 2) return false; const a = c.x - o.x, b = c.z - o.z, s = Math.sin(o.turn), q = Math.cos(o.turn), k = a * s + b * q; return k > 0 && k < 17 && Math.abs(a * q - b * s) < 1.7 && s * dx + q * dz > .5 }); if (behind) free = Math.max(free, 14) // an agent's ride is on its way by its own clock: who drives before it makes haste
    if (own && c.stuck > 9) free = Math.max(free, 2.5) // whoever is ridden finds a gap in the end
    const want = behind ? behind.v + 1.5 : Math.min(c.max * roads({ wet: wet.value, fog: murk.value }) * [1.25, 1.2, 1.1, 1, .72, .55][e.c], Math.sqrt(Math.max(0, 7.6 * Math.max(0, free - .3)))); c.v += THREE.MathUtils.clamp(want - c.v, -9 * dt, 2.6 * dt); if (free < .3) c.v = 0; c.stuck = c.v < .2 && !(end > .1 && signal(n.x, n.z, t) < WALK + 4) ? c.stuck + dt : 0; if (own) this.steer(c, dt); else { c.s += c.v * c.way * dt; if (c.s > e.L || c.s < 0) this.onward(c); if (c.e) this.spot(c, 1 - Math.exp(-dt * (2 + c.v))) } if (!c.e) return false
    if (below(c.x, c.z)) return false; rolls(id, c.len > 9 ? 'bus' : c.kind === 1 && c.tone === 5 ? 'taxi' : KINDS[c.kind], c.x, c.y, c.z, c.turn, c.v, c.len, free < 3.2, dt); return true
  }
  update(l: Layout, t: number, raw: number, x: number, z: number, people: Body[], cam: THREE.Camera, dark: number, hush: (x: number, z: number, w: number) => boolean) {
    const own = aboard.on?.seat.id ?? '', dt = Math.min(raw, .08), fresh = this.here.now(x, z); this.folk = people; this.gather(x, z); this.beams = []; [...this.fleets, this.busy, this.cab, ...this.grand].forEach(f => f.begin()); const tones = TONES, col = new THREE.Color()
    // Where the vehicles of agents are now. Other traffic makes room.
    lanes.rides(world.agents.values(), x, z); this.rides = []; for (const a of world.agents.values()) { const by = a.act.by, o = by === 'auto' || by === 'cab' || by === 'bike' || by === 'car' ? road.car(MARK + a.id) : by === 'bus' ? road.bus(MARK + a.id) : null; if (!o || Math.hypot(o.x - x, o.z - z) > 260 || below(o.x, o.z)) continue; const w = { x: o.x, z: o.z, turn: o.turn, v: o.v, len: by === 'bus' ? 10.6 : by === 'bike' ? 1.9 : 3.8 }; this.rides.push(w); for (const c of this.cars) if (c.e && c.t === undefined && by !== 'bus') { const [p, q] = into(o, c.x, c.z); if (Math.abs(p) < 1.5 && Math.abs(q) < (w.len + c.len) / 2) c.e = null } }
    let nr = 0; for (const c of this.cars) {
      const id = 'c' + nr++; if (!c.e || !tiles.has(c.e.tile) || Math.hypot(c.x - x, c.z - z) > RANGE + 25 || c.stuck > 14 && c.t === undefined) { const first = fresh || !c.e && c.v === 0; c.e = null; this.place(c, first, cam); if (!c.e) continue }
      if (id === own) { if (dark > .3) this.beams.push([c.x + Math.sin(c.turn) * (c.len / 2 + 5), c.y + .13, c.z + Math.cos(c.turn) * (c.len / 2 + 5), c.turn]); continue } c.t = c.next = undefined; if (!this.move(c, id, t, dt, people)) continue // the one that is ridden has moved already (road.ts)
      if (hush(c.x, c.z, c.len / 2 + .7)) continue; const black = c.kind === 1 && c.tone === 5, f = c.fine ? this.grand[c.fine - 1] : black ? this.cab : this.fleets[c.kind], i = f.put(c.x, .07 + c.y, c.z, c.turn); if (!black && (c.kind === 1 || c.kind === 2)) f.tint(i, col.set(c.fine ? PAINT.car[c.fine * PLAIN + c.tone] : tones[c.tone])); if (dark > .05) this.beams.push([c.x + Math.sin(c.turn) * (c.len / 2 + 2.3), c.y + .13, c.z + Math.cos(c.turn) * (c.len / 2 + 2.3), c.turn])
    }
    for (const a of world.agents.values()) { if (a.act.by !== 'bike') continue; const o = road.car(MARK + a.id); if (!o || Math.hypot(o.x - x, o.z - z) > 420 || below(o.x, o.z)) continue; rolls('a' + a.id, 'scooter', o.x, o.y, o.z, o.turn, o.v, 1.9, false, dt); if (own !== MARK + a.id && (get().sel === a.id || !hush(o.x, o.z, 1.6))) this.fleets[2].tint(this.fleets[2].put(o.x, .07 + o.y, o.z, o.turn), col.set(o.tone)) } // the back seat of a scooter: he himself is drawn in People.tsx
    for (const a of world.agents.values()) { if (a.act.by !== 'car') continue; const o = road.car(MARK + a.id); if (!o || Math.hypot(o.x - x, o.z - z) > 420 || below(o.x, o.z)) continue; rolls('a' + a.id, 'car', o.x, o.y, o.z, o.turn, o.v, 4, false, dt); if (get().sel === a.id || !hush(o.x, o.z, 2.2)) { this.fleets[1].tint(this.fleets[1].put(o.x, .07 + o.y, o.z, o.turn), col.set(tones[a.home % 5])); if (dark > .05) this.beams.push([o.x + Math.sin(o.turn) * 4.3, o.y + .13, o.z + Math.cos(o.turn) * 4.3, o.turn]) } } // somebody of the city in their own car
    this.runBuses(l, t, dt, x, z, people, dark, hush, fresh); if (his.on) { mine.cars = [...this.cars.filter(c => c.e), ...this.rides, ...[...this.buses.values(), ...this.lifts.values()].map(o => ({ x: o.x, z: o.z, turn: o.turn, v: 0, len: 10.6 }))]; if (dark > .3) { const k = his.kind === 'car' ? 6.4 : 5.6; this.beams.unshift([his.x + Math.sin(his.turn) * k, his.y + .13, his.z + Math.cos(his.turn) * k, his.turn]) } } [...this.fleets, this.busy, this.cab, ...this.grand].forEach(f => f.end())
  }
  /** Loads the bus routes around the viewer, and finds out which of them pass close by, and where. */
  private routes(x: number, z: number) {
    const W = this.ways, C = BUS.cell, t = performance.now(), here = BUS_CELLS.size > 0
    if (here && t > this.askAt) {
      this.askAt = t + 700; for (const k of W.keys()) { const [a, b] = k.split('_').map(Number); if (Math.max(Math.abs((a + .5) * C - x), Math.abs((b + .5) * C - z)) > C / 2 + 1100) W.drop(k) }
      for (let a = Math.floor((x - 650) / C); a <= Math.floor((x + 650) / C); a++) for (let b = Math.floor((z - 650) / C); b <= Math.floor((z + 650) / C); b++) { const k = a + '_' + b; if (!BUS_CELLS.has(k) || W.has(k) || this.asked.has(k)) continue; this.asked.add(k); grab(`/bus/${BUS.v}/${k}.json`).then(r => { if (!r.ok) throw 0; return r.json() }).then(c => { this.asked.delete(k); if (!this.gone) W.put(k, c) }).catch(() => setTimeout(() => this.asked.delete(k), 8000)) }
    }
    lanes.buses(W.all.values(), W.version); if (this.passes && W.version === this.passed.v && Math.hypot(this.passed.x - x, this.passed.z - z) < 40) return this.passes; this.passed = { x, z, v: W.version }
    // Our own older lines drive only where the timetables know no bus.
    let list = [...W.all.values()]; if (!list.length && !this.asked.size) list = (this.old ??= olden(lines!.buses)).filter(w => { const p = w.parts[0]; return Math.hypot(p.x[0] - x, p.z[0] - z) < 3000 || Math.hypot(p.x[p.x.length - 1] - x, p.z[p.z.length - 1] - z) < 3000 })
    return this.passes = list.map(way => ({ way, on: way.near(x, z, 330) })).filter(q => q.on.length)
  }
  /** One bus drives on: behind what stands in its way, to its stops, and not over a red light. False when its line is over. */
  private drive(o: Bus, dt: number, t: number, people: Body[]) {
    const b = o.line, own = o.t !== undefined, dx = Math.sin(o.turn), dz = Math.cos(o.turn); let free = this.room(o.x, o.z, dx, dz, 10.6, o, people)
    for (const p of this.stops) { const a = p.cx - o.x, c = p.cz - o.z, k = a * dx + c * dz; if (k > 7.2 /* nearer, its nose is over the line: it clears the crossing */ && k < 34 && Math.abs(a * dz - c * dx) < p.w + 1.5 && -Math.sin(p.face) * dx - Math.cos(p.face) * dz > .6 && signal(p.nx, p.nz, t) < WALK) free = Math.min(free, k - 8.3) }
    const next = b.halts.find(h => h > o.s - .5 && h !== o.halt && h > 1); if (next !== undefined) { const d = next - o.s; free = Math.min(free, d + .4); if (d < 1 && o.v < .6) { o.halt = next; o.rest = own ? 14 : 9; o.stops = (o.stops ?? 0) + 1 } }
    // It looks along the line between its two axles, and takes a corner slowly.
    const way = (s: number) => { const a = b.point(s + 3.2, A2), c = b.point(s - 3.2, B2), p = a && c ? [A2.x - B2.x, A2.z - B2.z] : a ? [A2.dx, A2.dz] : c ? [B2.dx, B2.dz] : null; return p ? Math.atan2(p[0], p[1]) : o.turn }, bend = (a: number, c: number) => Math.atan2(Math.sin(a - c), Math.cos(a - c)), now_ = way(o.s), soon = Math.max(Math.abs(bend(way(o.s + 9), now_)), Math.abs(bend(way(o.s + 4), now_)), Math.abs(bend(now_, o.turn))), most = soon > .9 ? 3 : soon > .35 ? 4.6 : 9
    if (o.rest > 0) { o.rest -= dt; o.v = 0 } else { const want = Math.min(most * roads({ wet: wet.value, fog: murk.value }), Math.sqrt(Math.max(0, 6 * Math.max(0, free - .2)))); o.v += THREE.MathUtils.clamp(want - o.v, (free < 14 ? -8 : -2.4) * dt, 1.7 * dt); if (free < .2) o.v = 0 }
    if (!b.point(o.s + o.v * dt, at_)) { if (own && this.asked.size) { o.v = 0; return true } return false } o.s += o.v * dt // the next piece of its way is still being fetched
    const to = way(o.s), ux = Math.sin(to), uz = Math.cos(to), side = busSide(at_.half), k = 1 - Math.exp(-dt * (.8 + o.v * .55)), d = THREE.MathUtils.clamp(bend(to, o.turn), -dt * 1.1 / Math.max(.001, k * .8), dt * 1.1 / Math.max(.001, k * .8)); o.x += (at_.x + uz * side - o.x) * k; o.z += (at_.z - ux * side - o.z) * k; o.turn += d * k * .8; o.y = deckAt(o.x, o.z, o.y ?? 0); rolls('b' + o.id, 'bus', o.x, 0, o.z, o.turn, o.v, 10.6, free < 3 && o.rest <= 0, dt); return true
  }
  private beam(o: { x: number; y?: number; z: number; turn: number }) { this.beams.push([o.x + Math.sin(o.turn) * 7.6, .13 + (o.y ?? 0), o.z + Math.cos(o.turn) * 7.6, o.turn]) }
  private lean(o: Bus) { const y = o.y ?? 0; return y > .1 ? -Math.atan2(deckAt(o.x + Math.sin(o.turn) * 3, o.z + Math.cos(o.turn) * 3, y) - y, 3) : 0 }
  private names = new Map<string, string>()
  /** The name on the board at a stop of a route. */
  private stopName(b: Way, h: number) { const key = b.id + ' ' + h; let n = this.names.get(key); if (n === undefined && b.point(h, at_)) { let best = 55; n = ''; for (const [name, x, z, , refs] of this.ways.stops()) { const d = Math.hypot(x - at_.x, z - at_.z) + (refs.includes(b.ref) ? 0 : 25); if (d < best) { best = d; n = name } } if (n || !this.asked.size) this.names.set(key, n) } return n ?? '' }
  private tell(o: Bus): BusNow { const b = o.line, at = o.rest > 0 ? o.halt : b.halts.find(h => h > o.s - .5 && h !== o.halt && h > 1); return { id: o.id, x: o.x, y: o.y ?? 0, z: o.z, turn: o.turn, pitch: this.lean(o), v: o.v, ref: b.ref, to: b.to, next: at === undefined || at < 0 ? '' : this.stopName(b, at), far: at === undefined ? 0 : Math.max(0, at - o.s), rest: o.rest, stops: o.stops ?? 0 } }
  /** The buses that people of the city ride in, and the route on whose road each one drives. */
  private lifts = new Map<string, { t0: number; ref: string; to: string; x: number; z: number; y: number; turn: number }>()
  private left: (Car & { ref: string; to: string; until: number })[] = []
  /** Somebody has got off: his bus stands for a moment, then drives on along its road until it is out of sight. */
  private goes(o: { ref: string; to: string; x: number; z: number; y: number; turn: number }, t: number) {
    let e: Edge | null = null, best = 7, s = 0, way: 1 | -1 = 1; const ux = Math.sin(o.turn), uz = Math.cos(o.turn)
    for (const q of this.roads) { if (q.w < 1.8 || q.c > 5 || Math.hypot(q.a.x - o.x, q.a.z - o.z) > q.L + 9) continue; for (let d = 1; d < q.L; d += 3) { along(q, d, at); const far = Math.hypot(at.x - o.x, at.z - o.z), dot = at.dx * ux + at.dz * uz; if (far < best && Math.abs(dot) > .8 && (dot > 0 || !q.one)) { best = far; e = q; s = d; way = dot > 0 ? 1 : -1 } } }
    if (e) this.left.push({ kind: 1, own: 1, e, way, s, v: 0, max: 8, len: 10.6, x: o.x, z: o.z, y: o.y, turn: o.turn, tone: 0, stuck: 0, fine: 0, lane: .2, t, ref: o.ref, to: o.to, until: t })
  }
  private carries(a: Agent, t: number): BusNow | null {
    const q = lift(a, t, 3.2, true); if (!q) return null; let o = this.lifts.get(a.id); if (!o || o.t0 !== a.act.t0) { this.lifts.set(a.id, o = { t0: a.act.t0, ref: '', to: '', x: q.x, z: q.z, y: deckAt(q.x, q.z), turn: q.turn }) }
    if (!o.ref && this.passes) { let best = 22; for (const { way, on } of this.passes) for (const [s0, s1] of on) for (let s = s0; s <= s1; s += 12) if (way.point(s, at_) && at_.dx * Math.sin(q.turn) + at_.dz * Math.cos(q.turn) > .75) { const d = Math.hypot(at_.x - q.x, at_.z - q.z); if (d < best) { best = d; o.ref = way.ref; o.to = way.to } } }
    o.x = q.x; o.z = q.z; o.turn = q.turn; o.y = deckAt(q.x, q.z, o.y); return { id: MARK + a.id, x: q.x, y: o.y, z: q.z, turn: q.turn, pitch: 0, v: q.v, ref: o.ref, to: o.to, next: a.act.label.match(/^in a bus to (.+?)(?:, |$)/)?.[1] ?? '', far: 0, rest: q.rest, stops: 0, note: a.act.label.replace(/^in a bus(?: to .+?)?(?:, |$)/, ''), until: q.left }
  }
  /** What the inside of a bus asks (road.ts). */
  private open() {
    road.buses = () => [...this.buses.values()].map(o => this.tell(o)); road.bus = id => { if (id[0] === '@') return road.mate(id) as BusNow | null; if (id.startsWith(MARK)) { const a = world.agents.get(id.slice(MARK.length)); return a ? this.carries(a, aboard.on ? aboard.t : now()) : null } const o = this.buses.get(id); return o ? this.tell(o) : null }
    road.near = (x, z, r) => this.cars.filter(c => c.e && Math.abs(c.x - x) < r && Math.abs(c.z - z) < r)
    road.cars = kind => this.cars.flatMap((c, i) => c.e && this.sort(c) === kind ? [this.see(c, i)] : [])
    road.car = id => { if (id === ME) return road.own(); if (id[0] === '@') return road.mate(id) as CarNow | null; if (id.startsWith(MARK)) { const a = world.agents.get(id.slice(MARK.length)), t = aboard.on ? aboard.t : now(), q = a && lift(a, t, 1.7); return a && q ? { id, kind: hired(a), x: q.x, y: deckAt(q.x, q.z), z: q.z, turn: q.turn, pitch: 0, v: q.v, tone: TONES[a.home % 7], went: q.went, note: a.act.label.replace(/^(in a (rickshaw|taxi)|on a scooter),? ?/, ''), until: q.left } : null } const i = Number(id.slice(1)), c = id[0] === 'c' ? this.cars[i] : null; return c?.e ? this.see(c, i) : null }
    road.drive = (id, t) => { if (id === ME) return; if (id[0] === 'c') { const c = this.cars[Number(id.slice(1))]; if (!c?.e) return; if (c.t === undefined) { c.t = t; c.went = 0; return } const dt = get().paused ? 0 : Math.min(.1, t - c.t); if (t > c.t) c.t = t; if (dt > 0 && !this.move(c, id, t, dt, this.folk)) c.e = null; return } const o = this.buses.get(id); if (!o) return; if (o.t === undefined) { o.t = t; return } const dt = get().paused ? 0 : Math.min(.1, t - o.t); if (t > o.t) o.t = t; if (dt > 0 && !this.drive(o, dt, t, this.folk)) this.buses.delete(id) }
  }
  private sort = (c: Car) => c.kind === 0 ? 'auto' : c.kind === 1 ? c.tone === 5 ? 'taxi' : 'car' : c.kind === 2 ? 'scooter' : 'truck'
  private see(c: Car, i: number): CarNow { const nose = c.y > .1 ? deckAt(c.x + Math.sin(c.turn) * 2, c.z + Math.cos(c.turn) * 2, c.y) - c.y : 0; return { id: 'c' + i, kind: this.sort(c) as CarNow['kind'], x: c.x, y: c.y, z: c.z, turn: c.turn, pitch: -Math.atan2(nose, 2), v: c.v, tone: TONES[c.tone], went: c.went ?? 0 } }
  private folk: Body[] = []; private rides: { x: number; z: number; turn: number; v: number; len: number }[] = []
  /** The buses: real numbers on the roads that they really take, as often as they really come. They stop at their stops and at red lights. */
  private runBuses(l: Layout, t: number, dt: number, x: number, z: number, people: Body[], dark: number, hush: (x: number, z: number, w: number) => boolean, fresh: boolean) {
    const own = aboard.on?.seat.kind === 'bus' ? aboard.on.seat.id : ''; const minute = (l.startHour * 60 + t / l.minute) % 1440; if (fresh) this.done.clear(); this.fronts.begin()
    for (const { way, on } of this.routes(x, z)) { if (!way.open(minute)) continue
      for (const [a, b] of on) for (let k = Math.ceil((t - way.shift - REST - b / PACE) / way.every); k * way.every + way.shift + REST + a / PACE <= t; k++) {
        const id = way.id + ':' + k; if (this.done.has(id) || this.buses.has(id) || this.buses.size >= this.busy.cap) continue; const d = (t - way.shift - REST - k * way.every) * PACE; if (!way.point(d, at_)) continue; const far = Math.hypot(at_.x - x, at_.z - z); if (far > 330 || (!fresh && far < 230)) continue // into a street that is in view it comes by driving
        if ([...this.buses.values()].some(o => Math.hypot(o.x - at_.x, o.z - at_.z) < 14)) continue; for (const c of this.cars) if (c.e && Math.hypot(c.x - at_.x, c.z - at_.z) < 8) c.e = null; this.done.add(id); const side = busSide(at_.half); this.buses.set(id, { id, line: way, s: d, v: d < 1 ? 0 : 5, rest: d < 1 ? 9 : 0, halt: -1, x: at_.x + at_.dz * side, z: at_.z - at_.dx * side, y: deckAt(at_.x, at_.z), turn: Math.atan2(at_.dx, at_.dz), gone: false })
      }
    } if (this.done.size > 400) this.done = new Set([...this.done].slice(200))
    for (const [id, o] of this.lifts) if (world.agents.get(id)?.act.by !== 'bus') { this.lifts.delete(id); this.goes(o, t) }
    for (const c of this.left) { const age = t - c.until; if (age > 3) { if (!this.move(c, 'l' + c.until, t, dt, people) || c.next?.e === c.e || age > 26 || age < 0 || Math.hypot(c.x - x, c.z - z) > 260) c.e = null } if (!c.e) continue; if (Math.hypot(c.x - view.x, c.z - view.z) > 6) { this.busy.put(c.x, .07 + c.y, c.z, c.turn); if (c.ref && Math.hypot(c.x - view.x, c.z - view.z) < 110 * view.fine) this.fronts.put(c.ref, c.to, c.x, .07 + c.y, c.z, c.turn, this.base) } if (dark > .05) this.beam(c) }
    if (this.left.some(c => !c.e)) this.left = this.left.filter(c => c.e)
    for (const a of world.agents.values()) { if (a.act.by !== 'bus') continue; const o = this.carries(a, t); if (!o) continue; if (Math.hypot(o.x - x, o.z - z) > 480 || below(o.x, o.z)) { this.lifts.delete(a.id); continue } rolls('b' + o.id, 'bus', o.x, 0, o.z, o.turn, o.v, 10.6, false, dt); if (dark > .05) this.beam(o); for (const c of this.cars) if (c.e) { const [p, q] = into(o, c.x, c.z); if (Math.abs(p) < 1.9 && Math.abs(q) < 5.6 + c.len / 2) c.e = null } if (o.id === own || get().sel !== a.id && hush(o.x, o.z, 5.4)) continue; this.busy.put(o.x, .07 + o.y, o.z, o.turn); if (o.ref && Math.hypot(o.x - view.x, o.z - view.z) < 110 * view.fine) this.fronts.put(o.ref, o.to, o.x, .07 + o.y, o.z, o.turn, this.base) }
    for (const o of [...this.buses.values()]) {
      if (Math.hypot(o.x - x, o.z - z) > 420) { this.buses.delete(o.id); continue }
      if (o.id === own) { if (dark > .05) this.beam(o); continue } o.t = undefined; const b = o.line; if (!this.drive(o, dt, t, people)) { this.buses.delete(o.id); continue } // the one that is ridden has moved already, and is drawn from inside (inside/bus.ts)
      if (hush(o.x, o.z, 5.4)) continue; this.busy.put(o.x, .07 + o.y!, o.z, o.turn, this.lean(o)); if (Math.hypot(o.x - view.x, o.z - view.z) < 110 * view.fine) this.fronts.put(b.ref, b.to, o.x, .07 + o.y!, o.z, o.turn, this.base); if (dark > .05) this.beam(o)
    }
    this.fronts.end(); this.boards.update(() => this.ways.stops(), this.ways.version + state.version * 1e4, x, z, deckAt, this.base)
  }
  /** How far left of the middle of its road a bus drives. */
  /** For the crowd: is something driving close by? */
  near(x: number, z: number) { return this.cars.some(c => c.e && Math.hypot(c.x - x, c.z - z) < 4) }
  dispose() { this.gone = true; this.fronts.dispose(); this.boards.dispose(); this.fleets.forEach(f => f.dispose()); this.busy.dispose(); this.cab.dispose(); this.grand.forEach(f => f.dispose()) }
}

/** The bodies of all strangers here, on foot and on trains: full figures near the camera, light ones further away. A number decides who somebody is, so he stays the same wherever he is drawn. */
export class People {
  group = new THREE.Group(); private s: Swarm[]
  /** `wraps`: with cloth for the head, for a house of worship. */
  constructor(public cap: number, public base: THREE.Vector3, wraps = false, sport = false) {
    const mat = crowdMaterial(), dark = crowdShadow(), { near, far, tiny, dim } = sport ? gear() : bodies(wraps), pose = (g: THREE.BufferGeometry) => { const o = g.clone(); o.setAttribute('aPose', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage)); return o }
    this.s = [0, 1].map(i => { const s = new Swarm([[0, near], [14, far], [36, tiny]].map(([from, g]) => ({ from: from as number, parts: [[pose((g as THREE.BufferGeometry[])[i]), mat]] })), cap, [pose(dim[i]), mat]); s.shade!.customDepthMaterial = dark; this.group.add(...s.m); return s })
  }
  private cam: THREE.Vector3 | null = null
  begin(c: THREE.Camera) { this.cam = foot.on && foot.back ? c.position : null; for (const s of this.s) s.begin() }
  /** `look`: 0 on his feet, 1 sitting, 2 holding a strap, 3 leaning in a doorway, 4 dancing, 5 with a bat, 6 clapping, 7 both arms up, 8 on the floor with crossed legs, 9 on his knees, 10 with folded hands, 11 the same on the floor, 12 standing with the hands on the belt, 13 lying on his back with the feet to the front, 30 and 31 hanging out of the door of a train, as far as `walk` says; 100 more: with bare feet; 200, 400 and 600 more: with covered head as in a mosque, a gurudwara and a synagogue; 800 to 1600 more: a batter, a wicketkeeper, a fielder, an umpire and a goalkeeper, for the set with `sport`. */
  put(x: number, y: number, z: number, turn: number, id: number, phase = 0, walk = 0, look = 0, size = 1) {
    if (this.cam && Math.abs(x - this.cam.x) < .8 && Math.abs(z - this.cam.z) < .8 && Math.abs(y + 1 - this.cam.y) < 1.3) return // nobody fills the picture of whoever sees his own character from behind
    y = treads(y); const s = this.s[id % 5 < 2 ? 1 : 0], i = s.put(M.compose(P.set(x - this.base.x, y, z - this.base.z), Q.setFromEuler(E.set(0, turn, 0)), S.setScalar(size)), x, y + .9, z, 1.1), pose = (o: THREE.InstancedMesh, n: number) => (o.geometry.attributes.aPose as THREE.InstancedBufferAttribute).setXYZW(n, phase, walk, look, id)
    if (i >= 0) pose(s.level(i)[0], i & 65535); if (s.dark >= 0) pose(s.shade!, s.dark)
  }
  end() { for (const s of this.s) { const n = s.shaded(); s.end(); s.m.forEach(o => { const c = o === s.shade ? n : o.count, a = o.geometry.attributes.aPose as THREE.InstancedBufferAttribute; if (c) { a.clearUpdateRanges(); a.addUpdateRange(0, c * 4); a.needsUpdate = true } }) } }
  dispose() { this.s.forEach(s => s.dispose()) }
}
/** What players wear, for a second set of people with the same numbers and poses as the first. */
let worn: Record<'near' | 'far' | 'tiny' | 'dim', THREE.BufferGeometry[]> | undefined
const gear = () => worn ??= (() => { const g = [false, true].map(she => weld(crowdGeometry(she, false, false, true))); return { near: g, far: g, tiny: g, dim: g } })()
const made: (Record<'near' | 'far' | 'tiny' | 'dim', THREE.BufferGeometry[]> | undefined)[] = []
/** The shapes of a man and a woman, fine to coarse. Made once: the crowd, the trains and the scenes all use them. */
const bodies = (wraps = false) => made[+wraps] ??= (() => { const two = (f: (she: boolean) => THREE.BufferGeometry) => [f(false), f(true)], far = two(she => crowdGeometry(she, true, wraps)); return { near: two(she => weld(crowdGeometry(she, false, wraps))), far: far.map(weld), tiny: far.map(g => thin(g, .085)), dim: far.map(g => thin(g, .1)) } })()
/** Numbers that wear a school uniform (vehicles.ts): boys and girls. */
export const PUPIL = Array.from({ length: 990 }, (_, i) => i + 3).filter(i => { const k = (i * .6180340) % 1; return i % 5 < 2 ? k > .925 : k > .915 }).slice(0, 60)
/** on: he is about at this hour. rest: seconds until he looks for a place again. who: his number (see People). */
type Walker = { e: Edge | null; way: 1 | -1; s: number; side: 1 | -1; v: number; x: number; z: number; y: number; turn: number; steps: number; at: number; cross: number; wish: number; on: boolean; rest: number; who: number; stand: { x: number; z: number; face: number; track: Ref; at: Frame } | null; /** Turns aside to a door, or has just come out of one: how far along the way from the kerb, and which way he goes. */ door: { w: Entry; u: number; in: boolean } | null; /** Has just gone in: the next one comes out somewhere. */ gone: boolean }
/** Numbers of people in office clothes, men and women (vehicles.ts), and of those in sarees, salwar suits and kurtas. Each list keeps two women to three men or more. */
const luck = (i: number) => (i * .6180340) % 1
export const DESK = Array.from({ length: 990 }, (_, i) => i + 3).filter(i => i % 5 < 2 ? luck(i) > .55 && luck(i) < .9 : luck(i) > .3 && luck(i) < .6), FAMILY = Array.from({ length: 990 }, (_, i) => i + 3).filter(i => i % 5 < 2 ? luck(i) < .72 : luck(i) > .56 && luck(i) < .9 && i % 5 === 2)
/** Metres of footpath, weighed by the kind of road, that carry as many people as we draw. Where there is less of it, fewer walk. */
const PATHS = 2600
/** What the tiles know of the places around, read once for each tile. */
const known = new WeakMap<object, Spot[]>(), FAMOUS = MARKS.flatMap(m => { const kind = /beach/i.test(m.id) || /^marinedrive[1356]$/.test(m.id) ? 14 : /siddhivinayak|mahalaxmi$|hajiali|mountmary|iskcon|jivdani|pagoda|chaitya/.test(m.id) ? 6 : 0; if (!kind) return []; const s = read(...spotOf(m.lat, m.lon), kind, m.name)!; if (kind === 6) { s.much *= 1.7; s.reach = 110 } return [s] })
/** Strangers. They keep to the footpath, go round the corner on their own side, and cross only on the stripes when the light lets them. How many there are follows the place, the hour and the day (busy.ts); who comes or goes does it out of sight. */
/** Does this footpath run over the rails of a station, or between them? The map knows many that people have trodden there. Nobody of ours takes them: the bridge is for that. */
const railway = new WeakMap<Edge, boolean>()
function onRails(e: Edge) {
  if (e.c < 5) return false; const known = railway.get(e); if (known !== undefined) return known; along(e, e.L / 2, at); const near = stationsNear(at.x, at.z, e.L / 2 + 40); let bad = false
  for (let s = 0; s <= e.L && !bad; s += 3) { along(e, s, at); bad = near.some(f => { const [a, b] = f.in(at.x, at.z); if (Math.abs(a) > 175) return false; const z = f.tracks.map(q => f.trackZ(a, q)); return b > Math.min(...z) - 1.9 && b < Math.max(...z) + 1.9 && !f.s.plats.some(p => inside(p, a, b)) }) } railway.set(e, bad); return bad
}
/** Of those who pass a door that is much used now, so many go in. */
const TURN = .13, pass = { x: 0, z: 0, dx: 0, dz: 0 }
export class Crowd {
  group = new THREE.Group(); private people: People; private list: Walker[] = []; private roads: Edge[] = []; private sum: number[] = []; private seen = -1; private at = { x: 1e9, z: 0 }; private r = seeded(8); private here = new Arrival(); /** Shares of the walkers and of those who wait that are about, and what they are. wait: how many of ten wait at the station rather than walk. */ private much = { street: 0, platform: 0, office: 0, home: 0, wait: 0 }; private when = -1e9; /** The doors around, those of each road, and how gladly people use them now. */ private ways: { w: Entry; out: number }[] = []; private by = new Map<Edge, { w: Entry; in: number }[]>()
  constructor(public base: THREE.Vector3, some: number, /** How many who stay at one spot. */ private guests = 0, /** How many who have just stepped out of a train. */ private off = 0) {
    const n = Math.round(some * 1.2); this.people = new People(n + this.guests + this.off, base); this.group.add(this.people.group); this.group.userData.crowd = this /* for tests */; for (let i = 0; i < n; i++) this.list.push({ e: null, way: 1, s: 0, side: 1, v: .95 + this.r() * .55, x: 0, z: 0, y: 0, turn: 0, steps: this.r() * 9, at: (i * .7548777 + .3) % 1, cross: 0, wish: this.r(), on: false, rest: 0, who: i + 2, stand: null, door: null, gone: false })
  }
  /** The roads around, and how busy each of them is now. */
  private gather(x: number, z: number, l: Layout, t: number, hour: number) {
    if (this.seen === state.version && Math.abs(t - this.when) < 8 && Math.hypot(this.at.x - x, this.at.z - z) < 30) return; this.seen = state.version; this.at = { x, z }; this.when = t; this.roads = []; this.sum = []; let s = 0, all = 0, office = 0, home = 0; const day = holiday(t) ? 0 : weekday(l, t), spots = FAMOUS.filter(q => Math.hypot(q.x - x, q.z - z) < 700)
    for (const q of tiles.values()) if (Math.abs(q.x - x) < 600 && Math.abs(q.z - z) < 600) { let own = known.get(q); if (!own) known.set(q, own = q.boards.map(b => read(b.x, b.z, b.kind, b.name)).filter(b => b !== null)); for (const b of own) if (Math.hypot(b.x - x, b.z - z) < 200 + b.reach * 1.6) spots.push(b) }
    const pull = around(l, x, z, hour, day, spots, 200)
    for (const t of tiles.values()) { if (Math.abs(t.x - x) > 400 || Math.abs(t.z - z) > 400) continue; for (const e of t.edges) { if (e.L < 6 || e.lift || onRails(e)) continue; along(e, e.L / 2, at); if (Math.hypot(at.x - x, at.z - z) > 100 + e.L / 2) continue; const w = Math.min(e.L, 200) * [1.6, 1.6, 1.6, 1.8, 1.4, 1.1, 1.1, .5][e.c], b = busy(at.x, at.z, pull, wet.value, e.c); this.roads.push(e); all += w; office += w * b.street * b.office; home += w * b.street * b.home; s += w * b.street + 1e-4; this.sum.push(s) } }
    this.ways = []; this.by.clear(); let one = true; const mine = new Set(this.roads); for (const q of tiles.values()) { if (Math.abs(q.x - x) > 350 || Math.abs(q.z - z) > 350) continue; if (!ready(q)) { if (!one) { this.when = t - 7.4; continue } one = false } for (const w of waysOf(q, e => e.L > 6 && !e.lift && !onRails(e))) if (mine.has(w.e) && Math.hypot(w.x - x, w.z - z) < 100) { const [i, o] = flow(w, hour, day); if (o > .03) this.ways.push({ w, out: o }); if (i > .03) { const have = this.by.get(w.e); if (have) have.push({ w, in: i }); else this.by.set(w.e, [{ w, in: i }]) } } }
    const near = stationsNear(x, z, 130)[0]; this.much = { street: all ? s / all * Math.sqrt(Math.min(1, all / PATHS)) : 0, platform: near ? platform(near.area, hour, day, near.key[0]) : 0, office: s ? office / s : 0, home: s ? home / s : 0, wait: near ? [-10, 0, 10].some(d => { const [a, b] = near.in(x, z); return near.s.plats.some(p => inside(p, a, b + d)) }) ? 8 : 4 : 0 }
  }
  /** How far from the middle of the road somebody walks. */
  private kerb = (e: Edge) => e.w >= 3.5 && e.c <= 5 ? e.w - FOOT / 2 : e.c >= 6 ? Math.max(.1, e.w * .45) : Math.max(.3, e.w - .55)
  private place(w: Walker, i: number, first: boolean) {
    w.stand = null; w.door = null; const all = stationsNear(this.at.x, this.at.z, 130), k = this.r(), m = this.much; w.who = k < m.office * .8 ? DESK[Math.floor(this.r() * DESK.length)] : k < m.office * .8 + m.home * .45 ? FAMILY[Math.floor(this.r() * FAMILY.length)] : i + 2
    if (all.length && i % 10 < m.wait && w.at < m.platform) {
      for (const f of new Set([all[i % 20 < 10 ? 0 : i % all.length], all[0]])) { const st = f.s, [cx, cz] = f.in(this.at.x, this.at.z), off = (q: typeof st.plats[number]) => Math.abs(q.reduce((s, o) => s + o[1], 0) / q.length - cz), pick = () => st.plats[Math.floor(this.r() * st.plats.length)], p = [pick(), pick(), pick()].sort((a, b) => off(a) - off(b))[0], xs = p.map(q => q[0]), zs = p.map(q => q[1]), lo = Math.max(Math.min(...xs), cx - 95), hi = Math.min(Math.max(...xs), cx + 95)
      for (let k = 0; k < 14 && hi > lo && Math.abs(cz - zs[0]) < 215; k++) { const q = first ? (this.r() + this.r()) / 2 : this.r(), x = lo + q * (hi - lo), z = Math.min(...zs) + this.r() * (Math.max(...zs) - Math.min(...zs)); if (!inside(p, x, z - .6) || !inside(p, x, z + .6) || (x > st.bridge.x - 16 && x < st.bridge.x + 2) || (!first && Math.abs(x - cx) < 60)) continue; let track = f.tracks[0], d = 99; for (const q of f.tracks) { const a = Math.abs(f.trackZ(x, q) - z); if (a < d) { d = a; track = q } } if (d < 2.9) continue; const [X, Z] = f.out(x, z); w.stand = { x: X, z: Z, face: f.ang + (f.trackZ(x, track) > z ? 0 : Math.PI) + (this.r() - .5) * 1.4, track, at: f }; w.e = null; w.x = X; w.z = Z; w.on = true; return } }
    }
    w.rest = .3 + this.r(); if (w.at >= m.street || m.wait > 4 && i % 10 < m.wait) return // nobody comes who would not walk here
    // For everybody who went in somebody comes out, and some of those who are new here come out of a door too: so nobody has to appear in the street.
    if (!first && this.ways.length && (w.gone || this.r() < .5)) for (let k = 0; k < 12; k++) { const { w: d, out } = this.ways[Math.floor(this.r() * this.ways.length)], far = Math.hypot(d.x - this.at.x, d.z - this.at.z); if (this.r() > out || far < 3) continue; const q = d.what === 'office' ? DESK : d.what === 'home' && this.r() < .5 ? FAMILY : null; if (q) w.who = q[Math.floor(this.r() * q.length)]; w.gone = false; w.e = d.e; w.s = d.s; w.way = this.r() < .5 ? 1 : -1; w.side = d.side * w.way as 1; w.cross = 0; w.door = { w: d, u: long(d, this.kerb(d.e)) - .05, in: false }; step(d, w.door.u, this.kerb(d.e), pass); w.x = pass.x; w.z = pass.z; w.y = 0; w.turn = Math.atan2(-pass.dx, -pass.dz); w.on = true; return }
    if (!this.roads.length) return; for (let k = 0; k < 5; k++) { const v = this.r() * this.sum[this.sum.length - 1], e = this.roads[this.sum.findIndex(q => q >= v)]; if (!e) continue; const s = this.r() * e.L; along(e, s, at); const d = Math.hypot(at.x - this.at.x, at.z - this.at.z); if (d > (k < 3 && first ? 60 : 96) || (!first && d < 58)) continue; w.e = e; w.s = s; w.way = this.r() < .5 ? 1 : -1; w.side = this.r() < .5 ? 1 : -1; w.cross = 0; along(e, s, at); const o = this.kerb(e) * w.side * w.way; w.x = at.x + at.dz * o; w.z = at.z - at.dx * o; w.y = at.y; w.on = true; return }
  }
  update(t: number, raw: number, x: number, z: number, l: Layout, named: Body[], away: (f: Frame, track: Ref) => number, hush: (x: number, z: number, w: number) => boolean, cam: THREE.Camera, folk: Stander[] = [], hour = 12) {
    const dt = Math.min(raw, .1), school = schoolRun(), dyed = hour > 9.2 && hour < 17 && festival(t) === 'holi' && told().festival?.stage !== 'dahan'; let close = 0; const leap = Math.abs(t - this.when) > 60 /* another hour, not another minute */; this.people.begin(cam); this.gather(x, z, l, t, hour); const fresh = this.here.now(x, z) || leap, much = this.much, came = new Map<Frame, Halted[]>(), trains = (f: Frame) => { let q = came.get(f); if (!q) came.set(f, q = halted(l, f, t).sort((a, b) => b.at - a.at)); return q }
    this.list.forEach((w, i) => {
      const want = w.at < (w.stand || !w.e && i % 10 < much.wait ? Math.max(much.platform, w.stand ? 0 : much.street) : much.street); if (!want && (!w.on || fresh || Math.hypot(w.x - view.x, w.z - view.z) > 75 || !sees(w.x, w.y + 1, w.z, 1.5))) { w.on = false; w.e = w.stand = w.door = null; return }
      const first = fresh || !w.e && !w.stand && w.x === 0; if (!w.e && !w.stand && !fresh && (w.rest -= dt) > 0) return; if (w.stand ? Math.abs(w.stand.x - x) > 130 || Math.abs(w.stand.z - z) > 220 : !w.e || !tiles.has(w.e.tile) || Math.hypot(w.x - x, w.z - z) > 104) { w.e = null; w.on = false; this.place(w, i, first) }
      let walk = 0, y = .05, X = w.x, Z = w.z; if (w.stand) { y = PLAT + .01 + w.stand.at.y; X = w.stand.x; Z = w.stand.z; w.turn = w.stand.face; const s = away(w.stand.at, w.stand.track); if (!want && s < 3) { w.on = false; w.stand = null; return /* gone with the train, and nobody follows */ } // Whoever is for the next train comes down the stairs after the last one has left, waits, and gets in when it stands there.
        const me = { x: X, z: Z, face: w.turn, track: w.stand.track, id: w.who, wish: w.wish }, stays = Math.min(40 + w.wish * 90, (1.2 - w.at / Math.max(.05, much.platform) * 1.7) * 130), h = trains(w.stand.at).find(q => q.key === me.track.key), c = h && t > h.until && boarding(h, me, h.until - .1) === null ? 1e9 : coming(w.stand.at, me, stays, s); if (c === null) return
        if (typeof c === 'object') { X = c.x; Z = c.z; y = c.y + .01; w.turn = c.turn; w.steps = c.gone; walk = 1 } else if (stays > 0 && h) { const b = boarding(h, me, t, t - c); if (b?.in) return; if (b) { X = b.x; Z = b.z; w.turn = b.turn; w.steps = b.gone; walk = 1 } } }
      else if (w.e) {
        if (w.door) { // straight from the kerb to the door, or back
          const d = w.door, o = this.kerb(d.w.e); d.u += (d.in ? 1 : -1) * w.v * .85 * dt; if (d.u <= 0) { w.door = null; w.wish = this.r() } else { const more = step(d.w, d.u, o, pass); if (d.in && !more) { w.on = false; w.e = w.door = null; w.gone = true; w.rest = .3 + this.r() * 2.2; return }
            const to = Math.atan2(d.in ? pass.dx : -pass.dx, d.in ? pass.dz : -pass.dz); w.turn += Math.atan2(Math.sin(to - w.turn), Math.cos(to - w.turn)) * Math.min(1, dt * 7); along(d.w.e, d.w.s, at); w.y += ((d.u < 1 ? at.y : 0) - w.y) * Math.min(1, dt * 3); const k = 1 - Math.exp(-dt * 7); w.steps += Math.hypot((pass.x - w.x) * k, (pass.z - w.z) * k); w.x += (pass.x - w.x) * k; w.z += (pass.z - w.z) * k
            for (const p of named) if (Math.hypot(w.x - p.x, w.z - p.z) < .7) { d.u -= (d.in ? 1 : -1) * w.v * .85 * dt; break } if (Math.hypot(w.x - x, w.z - z) < 40) close++; if (!hush(w.x, w.z, .75)) { const [a, b] = aside(w.x, w.z); this.people.put(a, .05 + w.y, b, w.turn, hour > 7 && hour < 18.5 ? w.who : grown(w.who), w.steps * 5.1 + i, 1) } return } }
        const e = w.e, end = w.way > 0 ? e.zb : e.za, left = w.way > 0 ? e.L - w.s : w.s, node = w.way > 0 ? e.b : e.a, o = this.kerb(e); walk = 1
        if (!w.cross && end > .1 && w.wish < .4 && Math.abs(left - end) < .35) { const s = signal(node.x, node.z, t); if (s > .8 && s < WALK - o * 2 / 1.2 - .5) { w.cross = .001; w.wish = this.r() } else walk = 0 }
        along(e, w.s, at); const nx = at.dz * w.way * w.side, nz = -at.dx * w.way * w.side; let g: number
        if (w.cross) { w.cross += 1.35 * dt; if (w.cross >= o * 2) { w.cross = 0; w.side = -w.side as 1; g = o; X = at.x - nx * o; Z = at.z - nz * o } else { g = o - w.cross; X = at.x + nx * g; Z = at.z + nz * g } w.turn = Math.atan2(-nx, -nz) }
        else {
          if (walk) { const s = w.s; w.s += w.v * w.way * dt; const doors = this.by.get(e); if (doors) for (const d of doors) if (d.w.side === w.side * w.way && (d.w.s - s) * (d.w.s - w.s) <= 0 && this.r() < d.in * TURN) { w.door = { w: d.w, u: 0, in: true }; break } } X = at.x + nx * o; Z = at.z + nz * o; if (walk) w.turn += Math.atan2(Math.sin(Math.atan2(at.dx * w.way, at.dz * w.way) - w.turn), Math.cos(Math.atan2(at.dx * w.way, at.dz * w.way) - w.turn)) * Math.min(1, dt * 7); else w.turn = Math.atan2(-nx, -nz)
          if (w.s > e.L || w.s < 0) { // round the corner, always along the same row of houses
            const back = Math.atan2(-at.dx * w.way, -at.dz * w.way); let best: Edge = e, bd = 9, out: 1 | -1 = w.way > 0 ? -1 : 1; for (const q of node.e) { if (q === e || q.lift || onRails(q)) continue; const d: 1 | -1 = q.a === node ? 1 : -1; along(q, d > 0 ? 0 : q.L, ahead); let a = (Math.atan2(ahead.dx * d, ahead.dz * d) - back) * -w.side; a = ((a % 6.2832) + 6.2832) % 6.2832; if (a < bd) { bd = a; best = q; out = d } }
            w.e = best; w.way = out; w.s = out > 0 ? .01 : best.L - .01; if (best === e) w.side = -w.side as 1; w.wish = this.r()
          }
        }
        const k = 1 - Math.exp(-dt * 5), mx = (X - w.x) * k, mz = (Z - w.z) * k; w.x += mx; w.z += mz; w.steps += Math.hypot(mx, mz); w.y += (at.y - w.y) * k; X = w.x; Z = w.z; y = .05 + w.y; if (Math.hypot(mx, mz) < .15 * dt) walk = 0
        for (const p of named) { const dx = X - p.x, dz = Z - p.z, d = Math.hypot(dx, dz); if (d < 1) { const q = (1 - d) * .8 / Math.max(d, .01); X += dx * q; Z += dz * q } }
        if (below(X, Z)) return; [X, Z] = ashore(X, Z)
      } else return
      if (Math.hypot(X - x, Z - z) < 40) close++; if (hush(X, Z, .75)) return; [X, Z] = aside(X, Z); this.people.put(X, y, Z, w.turn, dyed && i % 10 < 7 ? 7000 + w.who % 1000 : school && i % 3 === 0 && !w.stand ? PUPIL[i % PUPIL.length] : hour > 7 && hour < 18.5 ? w.who : grown(w.who), w.steps * 5.1 + i, walk)
    })
    // Who has just stepped out of a train goes along the platform, up the stairs and over the bridge to the street.
    if (this.off) { const own = aboard.on?.seat.kind === 'train' ? aboard.on.seat : null; let room = this.off; for (const f of stationsNear(x, z, 60)) for (const h of trains(f)) { if (room < 1) break; for (const p of leaving(f, h, t, x, z, 74, room, own?.id === h.id ? own.part : -1)) { room--; if (hush(p.x, p.z, .6)) continue; const [a, b] = aside(p.x, p.z); if (Math.hypot(a - x, b - z) < 40) close++; this.people.put(a, p.y + .01, b, p.turn, grown(p.id), p.gone * 5.1 + p.id, 1) } } }
    // Who sells, buys, sits and talks along the kerb (street.ts). In the rain they are fewer.
    let left = this.guests; for (const p of folk) { if (left < 1) break; if (hour < p.from || hour > p.to || (p.id * .37) % 1 < wet.value * .4 || p.idle && (p.id * .7548777 + p.beat) % 1 > .2 + much.street * 1.3) continue; const d = Math.hypot(p.x - x, p.z - z); if (d > 100 || hush(p.x, p.z, .6)) continue; left--; if (d < 40) close++; if (p.walk !== undefined) this.people.put(p.x, p.y ?? .05, p.z, p.turn, p.id, p.beat, p.walk, 0, p.size); else this.people.put(p.x, p.look === 1 ? .02 : .05, p.z, p.turn + Math.sin(t * .35 + p.beat) * .16, p.id, p.beat, 0, p.look, p.size) }
    heard.crowd = close; this.people.end()
  }
  dispose() { this.people.dispose() }
}
export const knots = nodes
