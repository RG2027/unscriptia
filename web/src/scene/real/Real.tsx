import { foot } from '../foot'
import { Fronts } from './fronts'
import { aboard } from '../aboard'
import { Above } from './above'
import { hired } from '../lift'
import { MARK, road } from '../road'
import { around as mine } from '../drive'
import { others, placeOf } from '../../play/others'
import { lanes } from './lanes'
import { indoors, rooms } from '../rooms'
import { rolls } from '../heard'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { aim, lens } from '../../camera/Rig'
import { get, now, rank, rankOf, set, useStore, world, type Agent, type Layout, type Rank } from '../../net'
import { thingParts } from '../buildings'
import { flatSeen } from '../People'
import { cart } from '../city'
import { cone, glowMat, leafMat, Parts, signTexture, solidMat, spot } from '../geo'
import { below, corridors, lastLeft, lines, loadLines, metroHalts, stationsNear, type Frame, type Ref } from '../rails'
import { night, wet } from '../weather'
import { weekday } from './busy'
import { Ranks } from './ranks'
import { ambulance, Crowd, Fleet, MetroTrains, Traffic, Trains } from './moving'
import { Landmarks } from './landmarks'
import type { Power } from './power'
import { ARENAS } from './arenalist'
import type { Arenas } from './arena'
import type { Scenes } from './scenes'
import { baseMat, earthVeil, uPlain, uTown, uWet } from './materials'
import { CASTS, MIRRORED, stage } from '../light'
import { gate } from '../gate'
import { arrive, show, toss } from './arrive'
import { look } from './far'
import { Parked } from './parked'
import { Props } from './props'
import { Street } from './street'
import { Kids } from './kids'
import { festival, told } from './feast'
import type { Events } from './events'
import { Bed, metroLine, MetroStop, StationView, type Metro } from './station'
import { rickshaw, taxi } from '../vehicles'
import { hides, opened, tend } from './opened'
import { signal, stands, state, stream, tileRoot, tiles, WALK, type Board } from './tiles'

/** How far the city is drawn around the viewer. */
export const REACH: Record<Rank, number> = { max: 1050, high: 800, medium: 520, low: 320, ultra: 210 }
/** From here on a house is a plain box with painted windows: nobody sees more of it. */
const PLAIN: Record<Rank, number> = { max: 420, high: 260, medium: 130, low: 70, ultra: 34 }
const M = new THREE.Matrix4(), V = new THREE.Vector3(), W = new THREE.Vector3()
/** While the camera follows somebody, nothing of the scenery passes right in front of the lens. */
function inWay(cam: THREE.Camera, x: number, z: number, wide: number) {
  if (!get().follow || aboard.on) return false
  const dx = aim.x - cam.position.x, dz = aim.z - cam.position.z, n = Math.hypot(dx, dz); if (n > 14 || n < .5) return false
  const px = x - cam.position.x, pz = z - cam.position.z, along = (px * dx + pz * dz) / n, off = Math.abs(px * dz - pz * dx) / n; return along > -wide && along < n - .9 && off < wide + along * .12
}
const INK: [string, string][] = [['#8f2f24', '#ffe9b8'], ['#1f4e6b', '#ffffff'], ['#f0c02c', '#2a1f12'], ['#f6ecd8', '#7a2a1e'], ['#245c46', '#fff3cf'], ['#ffffff', '#24456e'], ['#5b2f63', '#ffe3a0'], ['#2b2f38', '#f2f2ee']]
/** The boards with the real names of shops, offices, schools, temples and parks. Only the nearest are painted. */
class Boards {
  group = new THREE.Group(); private up = new Map<Board, { o: THREE.Mesh; post?: THREE.Mesh }>(); private at = new THREE.Vector3(1e9, 0, 0); private seen = -1; private wait: Board[] = []; private leg = new THREE.BoxGeometry(.1, 1, .1); private legMat = new THREE.MeshStandardMaterial({ color: '#5b6468' })
  constructor(private most: number) {}
  update(x: number, z: number) {
    if (Math.hypot(x - this.at.x, z - this.at.z) > 14 || this.seen !== state.version) {
      this.at.set(x, 0, z); this.seen = state.version; const all: [number, Board][] = []; for (const t of tiles.values()) for (const b of t.boards) { const d = Math.hypot(b.x - x, b.z - z); if (d < 210 && !hides(b.x, b.y, b.z, .4)) all.push([d, b]) }
      all.sort((a, b) => a[0] - b[0]); const keep = new Set(all.slice(0, this.most).map(q => q[1])); for (const [b, q] of this.up) if (!keep.has(b)) { this.group.remove(q.o); if (q.post) this.group.remove(q.post); q.o.geometry.dispose(); const m = q.o.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose(); this.up.delete(b) } this.wait = [...keep].filter(b => !this.up.has(b))
    }
    const b = this.wait.shift(); if (!b) return // one a frame
    const gate = b.kind >= 10, w = Math.max(1.6, Math.min(b.w, .42 * b.name.length + 1)), h = Math.min(1.5, w * .26), seed = [...b.name].reduce((s, c) => s * 31 + c.charCodeAt(0) >>> 0, 7), [bg, ink] = gate ? ['#245c46', '#fff3cf'] : b.kind === 6 ? ['#e08a2c', '#4a1c10'] : b.kind === 5 ? ['#f6ecd8', '#24456e'] : INK[seed % INK.length]
    const map = signTexture(b.name, bg, ink, 512, Math.round(512 * h / w)), o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: .85, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .12 + night() * .55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }))
    const y = gate ? 2.5 : b.y; o.position.set(b.x + Math.sin(b.face) * .06, y, b.z + Math.cos(b.face) * .06); o.rotation.y = b.face; this.group.add(o); const q: { o: THREE.Mesh; post?: THREE.Mesh } = { o }
    if (gate) { const back = new THREE.Mesh(o.geometry, o.material); back.rotation.y = Math.PI; back.position.z = -.03; o.add(back); const p = q.post = new THREE.Mesh(this.leg, this.legMat); p.scale.set(1, 2.4, 1); p.position.set(b.x, 1.2, b.z); this.group.add(p) } this.up.set(b, q)
  }
  light(n: number) { for (const q of this.up.values()) (q.o.material as THREE.MeshStandardMaterial).emissiveIntensity = .12 + n * .55 }
  dispose() { for (const q of this.up.values()) { q.o.geometry.dispose(); const m = q.o.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose() } this.leg.dispose(); this.legMat.dispose() }
}
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, Math.PI)), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)

/** The whole real map: what is near the viewer, and everything that moves there. */
class City {
  root = new THREE.Group(); private base = new THREE.Vector3(1e9, 0, 0); private moving = new THREE.Group(); private ground: THREE.Mesh; private above: Above; private props: Props; private parked: Parked; private street: Street; private boards: Boards; private fronts: Fronts; private marks: Landmarks; /** Masts and high wires: they come after the houses. */ private power: Power | null = null; private stations = new Map<string, StationView>(); private making: StationView | null = null; /** Milliseconds a frame for building: a slow device draws few frames, so each may take a little more. */ private room = 3; private beds = new Map<string, Bed>(); private metros: Metro[] = []; private halts = new Map<number, MetroStop>(); private pieces: { key: string; c: string; n: number; x: number; z: number }[] = []
  private eye = new THREE.PerspectiveCamera(); private beat = [0, 0]; private trains: Trains; private metro: MetroTrains; private traffic: Traffic; private crowd: Crowd; private autos: Fleet; private ranks: Ranks; private vans: Fleet; private cabs: Fleet; private pools: THREE.InstancedMesh; private beams: THREE.InstancedMesh; private lights: THREE.InstancedMesh; private halo: THREE.Points; private poolAt = 0; private local = new Map<string, { g: THREE.Group; key: string; dead: (() => void)[] }>(); private slow = 0; private asked = 0; private scenes: Scenes | null = null; private events: Events | null = null; private kids = new Kids(); private arenas: Arenas | null = null; private calling = 0; private asking = 0; private gone = false; private settling: Generator<void> | null = null; /** When the first streets stood. */ private stood = 0
  private rank = rank()
  constructor(private l: Layout, private level: 'low' | 'medium' | 'high') {
    for (const g of [this.root, this.moving]) { g.matrixAutoUpdate = false; g.matrixWorldNeedsUpdate = true } const b = this.base, rank_ = this.rank, many = { max: 1.4, high: 1, medium: .75, low: .5, ultra: .28 }[rank_]
    const earth = new THREE.PlaneGeometry(5200, 5200, 8, 8).rotateX(-Math.PI / 2), veil = new THREE.Mesh(earth, earthVeil); this.ground = new THREE.Mesh(earth, baseMat); this.ground.renderOrder = -9; this.ground.receiveShadow = true; this.ground.position.y = -.02; this.ground.add(veil); veil.renderOrder = -19
    veil.onBeforeRender = gl => { gl.state.buffers.stencil.setMask(255); const g = gl.getContext(); g.clear(g.STENCIL_BUFFER_BIT) } // no dot of the ground is painted yet
    this.trains = new Trains(b); this.metro = new MetroTrains(b); this.traffic = new Traffic(b, Math.round(78 * many)); this.crowd = new Crowd(b, Math.round(230 * many), { max: 150, high: 110, medium: 80, low: 18, ultra: 10 }[rank_], { max: 120, high: 90, medium: 56, low: 24, ultra: 0 }[rank_]); this.ranks = new Ranks(b, { max: 1, high: 1, medium: .72, low: .34, ultra: .2 }[rank_]); this.moving.add(this.ranks.group); this.autos = new Fleet(rickshaw(), 60, b, undefined, 2); this.cabs = new Fleet(taxi(), 40, b, undefined, 2.5); this.vans = new Fleet(ambulance(), 8, b, undefined, 3); this.props = new Props(level, this.rank); this.street = new Street(this.rank); this.parked = new Parked(this.rank); this.marks = new Landmarks(l); void import('./power').then(o => { if (!this.gone) { this.power = new o.Power(level); this.power.group.name = 'power'; this.root.add(this.power.group) } }, () => {}); this.boards = new Boards({ max: 64, high: 46, medium: 34, low: 20, ultra: 12 }[rank_]); this.fronts = new Fronts(level)
    const add = (map: THREE.Texture | null, n: number, g: THREE.BufferGeometry) => { const o = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map, transparent: !!map, depthWrite: !map, blending: map ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false, fog: false }), n); o.frustumCulled = false; o.renderOrder = map ? 2 : 0; o.count = 0; return o }
    this.pools = add(spot(), 900, new THREE.PlaneGeometry(1, 1)); this.beams = add(cone(), 130, new THREE.PlaneGeometry(1, 1)); this.lights = add(null, 460, new THREE.SphereGeometry(.12, 8, 6)); this.lights.setColorAt(0, new THREE.Color())
    this.halo = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: spot(), size: 2.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, color: '#ffd9a0' })); this.halo.frustumCulled = false; for (const o of [this.halo, this.lights]) o.layers.enable(MIRRORED); this.halo.renderOrder = 3
    this.moving.add(this.trains.group, this.metro.group, this.traffic.group, this.crowd.group, ...this.autos.m, ...this.cabs.m, ...this.vans.m, this.beams, this.lights); this.above = new Above(); this.root.add(this.ground, this.above.group, tileRoot, this.moving, this.props.group, this.parked.group, this.street.group, this.boards.group, this.fronts.mesh, this.marks.group, this.pools, this.halo)
    for (const [n, g] of Object.entries({ trains: this.trains.group, metro: this.metro.group, traffic: this.traffic.group, crowd: this.crowd.group, props: this.props.group, street: this.street.group, boards: this.boards.group, tiles: tileRoot, marks: this.marks.group })) g.name = n
    this.moving.name = 'moving'; this.above.group.name = 'above'; this.fronts.mesh.name = 'fronts'; stage.city = this.root; stage.trees = () => this.props.crowns(); stage.airs = () => this.events?.airs ?? []
    const later = (n = 0) => { if (!this.gone) import('./scenes').then(o => { if (this.gone) return; this.scenes = new o.Scenes(b, level); this.scenes.group.name = 'scenes'; this.moving.add(this.scenes.group) }, () => { if (n < 3) setTimeout(() => later(n + 1), 5000) }) }; setTimeout(later, 1500) // life at the well-known places comes last
  }
  private anchor(x: number, z: number) { if (Math.hypot(x - this.base.x, z - this.base.z) < 600) return; this.base.set(Math.round(x / 100) * 100, 0, Math.round(z / 100) * 100); this.moving.position.copy(this.base); this.moving.updateMatrix(); this.moving.updateMatrixWorld(true) }
  /** Adds what never moves of itself: its place is worked out once. */
  private place(g: THREE.Object3D) { g.traverse(o => { o.updateMatrix(); o.matrixAutoUpdate = false; if (o.castShadow) o.layers.enable(CASTS); const q = (o as THREE.Mesh).geometry; if ((o as THREE.Mesh).isMesh && !(q.index?.count === 6 && (q.boundingSphere ?? (q.computeBoundingSphere(), q.boundingSphere))!.radius < 3)) o.layers.enable(MIRRORED) /* but no small name boards: many draws, and no ripple shows them */ }); this.root.add(g); g.updateMatrixWorld(true); arrive(g) }
  /** One new thing a frame: the nearest station, piece of track or metro line that is not there yet. */
  private things(x: number, z: number) {
    const L = lines!, R = REACH[this.rank] + 100, near = stationsNear(x, z, R + 100), keys = new Set(near.map(f => f.key)); for (const [id, v] of this.stations) if (!keys.has(id)) { this.root.remove(v.group); v.dispose(); this.stations.delete(id) }
    if (this.making && !keys.has(this.making.f.key)) { this.making.dispose(); this.making = null }
    const off = (f: typeof near[number]) => { const b = f.s.bridge, [a, c] = f.out(b.x, (b.z[0] + b.z[1]) / 2); return Math.hypot(a - x, c - z) }
    const next = (reach: number) => { // the next station within reach, some milliseconds a frame
      if (!this.making) { const s = near.find(f => !this.stations.has(f.key) && off(f) < reach); if (!s) return false; this.making = new StationView(this.l, s.s) }
      const v = this.making; if (!v.step(this.room)) return true; this.making = null; v.group.name = 'station'; this.stations.set(v.f.key, v); this.place(v.group); this.poolAt = 0; return true
    }
    if (next(this.stations.size ? 450 : 1e9)) return
    if (!this.pieces.length) for (const c of corridors.values()) for (let n = Math.floor((c.lo - 149) / 250); n * 250 < c.hi + 25; n++) { const p = c.at(n * 250 + 125, 1); this.pieces.push({ key: c.id + n, c: c.id, n, x: p.x, z: p.z }) }
    for (const [k, v] of this.beds) if (Math.hypot(v.x - x, v.z - z) > R + 430) { this.root.remove(v.group); v.dispose(); this.beds.delete(k) }
    let want = null, d = R + 125; for (const p of this.pieces) { const q = Math.hypot(p.x - x, p.z - z); if (q >= d) continue; const old = this.beds.get(p.key); if (!old || (!old.sure && stands(this.l, p.x, p.z))) { d = old ? Math.max(q, R) : q; want = p } }
    if (want) { const old = this.beds.get(want.key), v = new Bed(corridors.get(want.c)!, want.n, stands(this.l, want.x, want.z)); if (old) { this.root.remove(old.group); old.dispose() } v.group.name = 'bed'; this.beds.set(want.key, v); this.place(v.group); return }
    if (next(1e9)) return
    if (!this.metros.length) for (const p of L.metro) { const m = metroLine(p); m.group.name = 'viaduct'; this.metros.push(m); this.place(m.group); this.root.remove(m.group) } for (const m of this.metros) { const on = m.box[0] < x + 1500 && m.box[1] > x - 1500 && m.box[2] < z + 1500 && m.box[3] > z - 1500; if (on !== !!m.group.parent) { if (on) { this.root.add(m.group); m.group.updateMatrixWorld(true) } else this.root.remove(m.group) } if (on) m.show(x, z, R) }
    for (const [i, v] of this.halts) if (Math.hypot(v.h.x - x, v.h.z - z) > R + 250) { this.root.remove(v.group); v.dispose(); this.halts.delete(i) }
    const h = metroHalts.findIndex((q, i) => q.way >= 0 && !q.twin && !this.halts.has(i) && Math.hypot(q.x - x, q.z - z) < R + 60); if (h >= 0) { const v = new MetroStop(metroHalts[h]); v.group.name = 'halt'; this.halts.set(h, v); this.place(v.group); this.poolAt = 0; return }
    if (this.settling) { const t0 = performance.now(); while (this.settling && performance.now() - t0 < this.room) if (this.settling.next().done) this.settling = null; return }
    if (performance.now() > this.asked) { this.asked = performance.now() + 250; this.homes(x, z) }
  }
  /** Doors with the names of those who live there, and the stalls, carts and boards of the neighbourhood. */
  private homes(x: number, z: number) {
    const L = this.l, away = (id: string, a: number, b: number) => Math.hypot(a - x, b - z) > (this.local.has(id) ? 1150 : 1000), lived = new Map([...world.agents.values()].map(a => [a.home, a]))
    // Around each station, and each place that lies apart from its station.
    const near = [...L.areas.filter(a => !away(a.id, a.x, a.platform.z)).map(a => ({ id: a.id, x: a.x, z: a.platform.z, area: true })), ...Object.entries(L.places).filter(([id, p]) => !id.startsWith(p.area + '_') && (p.style === 'stall' || p.style === 'mall' || p.board || p.cart) && !away(id, p.x, p.z)).map(([id, p]) => ({ id, x: p.x, z: p.z, area: false })), ...rooms().filter(q => q.town !== undefined && !q.floor && !away(q.id, q.x, q.z)).map(q => ({ id: q.id, x: q.x, z: q.z, area: false }))].sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))
    for (const [id, q] of this.local) if (!near.some(a => a.id === id)) { this.root.remove(q.g); toss(...q.dead); this.local.delete(id) }
    for (const a of near) {
      const mine = (a.area ? L.homes : []).map((h, i) => ({ h, a: lived.get(i) })).filter(q => q.h.area === a.id && q.a) as { h: Layout['homes'][number]; a: Agent }[], key = mine.map(q => q.a.id).join(); if (this.local.get(a.id)?.key === key) continue; this.settling = this.settle(a, mine, key); return
    }
  }
  /** One neighbourhood, a few milliseconds a frame: a stall takes some of them. */
  private *settle(a: { id: string; x: number; z: number; area: boolean }, mine: { h: Layout['homes'][number]; a: Agent }[], key: string): Generator<void> {
    const L = this.l
      const g = new THREE.Group(), dead: (() => void)[] = [], k = new Parts(5); g.position.set(a.x, 0, a.z); const sign = (text: string, bg: string, ink: string, w: number, h: number, px: number, y: number, pz: number, f: number) => { const map = signTexture(text, bg, ink, 512, Math.round(512 * h / w)), m = new THREE.MeshStandardMaterial({ map, roughness: .9, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .3 }), geo = new THREE.PlaneGeometry(w, h), o = new THREE.Mesh(geo, m); o.position.set(px - a.x, y, pz - a.z); o.rotation.y = f; g.add(o); dead.push(() => { map.dispose(); m.dispose(); geo.dispose() }) }
      for (const { h, a: p } of mine) { yield; k.at([h.x - a.x, 0, h.z - a.z], h.face, () => { const c = p.house?.door ?? p.look.topColor ?? '#2f7f7a'; k.box(1.3, 2.3, .16, '#f0e0c2', [0, 1.15, .06], undefined, .03); k.box(1, 2.05, .14, c, [0, 1.03, .11], undefined, .03); k.slab(.66, .5, .04, '#ffcf87', [0, 1.6, .19], undefined, 'glow'); k.ball(.05, '#e0b050', [.36, 1, .22], undefined, 'solid', 7); k.slab(1.9, .1, .8, '#b3a48e', [0, 2.75, .4], [.12, 0, 0]); k.slab(1.4, .12, .5, '#b3a48e', [0, .06, .35]); k.cyl(.16, .12, .3, '#a5503a', [.85, .15, .35], undefined, 8); k.ball(.24, '#6d8a4a', [.85, .5, .35], undefined, 'solid', 8) }); sign(p.name, '#f0e0c2', '#4e3526', 1.3, .3, h.x + Math.sin(h.face) * .16, 2.52, h.z + Math.cos(h.face) * .16, h.face) }
      // The doors of a mall: a front of glass in a frame, with the name above it.
      const mall = L.places[a.id]?.style === 'mall' ? L.places[a.id] : a.area ? null : rooms().find(q => q.id === a.id)
      if (mall?.doors && !a.area) for (const [X, Z, ox, oz] of mall.doors) { yield; const f = Math.atan2(ox - X, oz - Z); k.at([X - a.x, 0, Z - a.z], f, () => { for (const s of [-1, 1]) { k.box(1, 4.2, 2.6, '#d9d0c0', [s * 4.6, 2.1, 1.3], undefined, .05); for (const q of [1, 2.9]) k.slab(1.8, 3.5, .06, '#ffd9a0', [s * q, 1.8, 1.7], undefined, 'glow') } k.box(10.6, 1.5, 3, '#4a3f3a', [0, 4.85, 1.5], undefined, .06); k.slab(8.2, .08, 2.4, '#ffe9c4', [0, 4.08, 1.5], undefined, 'glow'); for (const q of [-3.8, -1.95, 0, 1.95, 3.8]) k.slab(.12, 3.6, .14, '#3a3d40', [q, 1.8, 1.76]); k.slab(8.4, .06, 3.2, '#7a3a30', [0, .05, 3.4]) }); sign(mall.name, '#4a3f3a', '#ffe9b8', 7.8, .98, X + Math.sin(f) * 3.04, 4.86, Z + Math.cos(f) * 3.04, f) }
      for (const [id, p] of Object.entries(L.places)) if ((a.area ? id.startsWith(a.id + '_') : id === a.id) && !id.endsWith('_police')) {
        if (p.cart) cart(k, p.cart[0] - a.x, p.cart[1] - a.z, p.cart[2], '#c8432f', id === 'juhu' ? 'ice' : 'bhel')
        if (p.board) { const [X, Z, f] = p.board; k.at([X - a.x, 0, Z - a.z], f, () => { for (const s of [-1.3, 1.3]) k.cyl(.05, .06, 2.7, '#4a4648', [s, 1.35, 0], undefined, 7); k.slab(3, .72, .08, '#7a2a1e', [0, 2.4, 0]) }); for (const s of [0, Math.PI]) sign(p.name, '#8f2f24', '#ffe9b8', 2.8, .56, X + Math.sin(f + s) * .05, 2.4, Z + Math.cos(f + s) * .05, f + s) }
        if (p.style !== 'stall') continue; yield
        const seed = [...id].reduce((s, c) => s + c.charCodeAt(0), 0), t = thingParts({ id, kind: 'stall', color: ['#c8432f', '#2f7f94', '#e0862c', '#5f8f56'][seed % 4], item: 'chai' }), o = new THREE.Group(); for (const [q, m] of [['solid', solidMat], ['glow', glowMat], ['leaf', leafMat]] as const) { const geo = t.merged(q); if (geo) { const e = new THREE.Mesh(geo, m); e.castShadow = e.receiveShadow = true; o.add(e); dead.push(() => geo.dispose()) } } o.position.set(p.x - a.x, 0, p.z - a.z); o.rotation.y = p.face; g.add(o); sign(p.name, '#8f2f24', '#ffe9b8', 3, .5, p.x + Math.sin(p.face) * 1.5, 2.95, p.z + Math.cos(p.face) * 1.5, p.face) }
      for (const [q, m] of [['solid', solidMat], ['glow', glowMat]] as const) { const geo = k.merged(q); if (geo) { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); dead.push(() => geo.dispose()) } }
      yield; const old = this.local.get(a.id); if (old) { this.root.remove(old.g); toss(...old.dead) } g.name = 'local'; this.place(g); this.local.set(a.id, { g, key, dead })
  }
  private lamplight(x: number, z: number) {
    const all: [number, number, number, number][] = this.props.lamps.map(p => [p[0], .09, p[2], 11]); for (const s of [...this.stations.values(), ...this.halts.values()]) all.push(...s.pools); if (this.events) all.push(...this.events.pools); if (this.scenes) all.push(...this.scenes.pools); const near = all.filter(p => Math.hypot(p[0] - x, p[2] - z) < 300).slice(0, 900), b = this.base
    this.pools.position.copy(b); this.halo.position.copy(b); near.forEach((p, i) => this.pools.setMatrixAt(i, M.makeRotationX(-Math.PI / 2).scale(V.set(p[3], p[3], 1)).setPosition(p[0] - b.x, p[1] + .03 + (i % 40) * .0006, p[2] - b.z))); this.pools.count = near.length; this.pools.instanceMatrix.needsUpdate = true
    stage.lamps = this.props.lamps; this.halo.geometry.dispose(); this.halo.geometry = new THREE.BufferGeometry(); this.halo.geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.props.lamps.flatMap(p => [p[0] - b.x, p[1], p[2] - b.z]), 3))
  }
  /** Events and festivals: their code comes when the first one is there. */
  private feasts(t: number, x: number, z: number, hour: number, cam: THREE.Camera) {
    if (this.events) return this.events.update(t, x, z, hour, cam, this.room / 2); const now = performance.now(); if (now < this.asking) return; this.asking = now + 1000; if (!festival(t) && !told().meetings?.size) return
    this.asking = now + 1e9; import('./events').then(o => { if (this.gone) return; this.events = new o.Events(this.base, this.level); this.events.group.name = 'events'; this.moving.add(this.events.group); this.street.hang = o.hang }, () => { this.asking = performance.now() + 5000 })
  }
  /** The crowd and the match of the stadium near by: their code comes when one looks at the first. */
  private stadiums(t: number, dt: number, x: number, z: number, cam: THREE.Camera) {
    if (this.arenas) return this.arenas.update(t, dt, x, z, this.l, cam); const n = performance.now(); if (n < this.calling || !ARENAS.some(a => Math.hypot(a.x - x, a.z - z) < 420)) return
    this.calling = n + 1e9; import('./arena').then(o => { if (this.gone) return; this.arenas = new o.Arenas(this.base, this.level); this.arenas.group.name = 'arena'; this.moving.add(this.arenas.group) }, () => { this.calling = performance.now() + 5000 })
  }
  /** Streets or fields: by the houses that stand around the viewer. */
  private town(x: number, z: number, dt: number) { let n = 0; for (const t of tiles.values()) if (Math.abs(t.x - x) < 500 && Math.abs(t.z - z) < 500) n = Math.max(n, t.houses.length); const to = Math.min(1, Math.max(0, (n - 25) / 70)); uTown.value += (to - uTown.value) * (get().ready ? Math.min(1, dt * .6) : 1) }
  update(dt: number, cam: THREE.Camera) {
    const above = !!indoors.on && opened.on; this.root.visible = !indoors.on || above; if (indoors.on && !above) { if (gate.shut) gate.built = true; return }
    // Around an open house the city goes down by the height of its floor, and is looked at as if the viewer stood that much higher.
    const down = above ? -opened.y : 0; if (this.root.position.y !== down) { this.root.position.y = down; this.root.updateMatrix(); this.root.updateMatrixWorld(true) } if (above) { this.eye.copy(cam as THREE.PerspectiveCamera, false); this.eye.position.y -= down; cam = this.eye }
    const still = above && this.level === 'low'; if (still && state.full > 60 && !state.busy && !state.waiting && opened.n === this.beat[1] && ++this.beat[0] % 5) return; this.beat[1] = opened.n // on a weak computer nothing drives or walks around an open house, so it is looked after now and then
    const x = aim.x, z = aim.z, t = aboard.on ? aboard.t : now(), n = night(), l = this.l, R = REACH[this.rank]; uWet.value = wet.value; uPlain.value = still ? 0 : PLAIN[this.rank]; look(cam, aim, this.rank); this.anchor(x, z); this.ground.position.x = x; this.ground.position.z = z; stream(l, x, z, R * (.55 + .45 * Math.min(1, lens.far / 90))); this.above.update(x, z, state.full); if (!lines) return
    this.room = get().ready && !gate.shut ? Math.max(3, Math.min(14, dt * 120)) : 14; const free = show(gate.shut ? 1e3 : this.room / 3) && !state.busy, t0 = performance.now(); if (free) this.things(x, z); if (free && performance.now() - t0 < 4) this.marks.update(x, z, R); this.power?.update(x, z, R); if (free && performance.now() - t0 < 4) this.boards.update(x, z); if (free && performance.now() - t0 < 4) this.fronts.update(x, z); const clean = (a: number, b: number) => !lanes.routed(a, b, .35) && stationsNear(a, b, 12).every(f => { const [p, q] = f.in(a, b), s = f.s; return !s.booths.some(o => Math.hypot(o[0] - p, o[1] - q) < 3.4) && !s.bridge.z.some(o => Math.abs(q - o) < 2.6 && p < s.bridge.x + 2.5 && p > s.bridge.x - 17) }); this.props.update(x, z, state.version + lanes.version * 1e6, clean); if (free) this.street.update(x, z, this.room / 3); this.parked.update(this.street, x, z); this.town(x, z, dt); for (const s of this.stations.values()) if (s.f.far(x, z) < 200) s.update()
    if (above) tend(this.root, [this.marks.group, this.boards.group, ...[...this.stations.values()].map(s => s.group), ...[...this.halts.values()].map(s => s.group), ...[...this.local.values()].map(s => s.g)])
    this.moving.visible = !still; if (still) { this.pools.visible = this.halo.visible = n > .02; if (gate.shut) gate.built = true; return }
    if (get().paused) dt = 0
    this.trains.update(l, t, x, z, R, cam); this.metro.update(l, this.metros, t, x, z, R, cam); const people: { x: number; z: number }[] = []; for (const p of flatSeen.values()) if (Math.abs(p.x - x) < 260 && Math.abs(p.z - z) < 260) people.push(p); mine.people = people.slice(); for (const o of others.values()) { const q = o.place && placeOf(o.place), c = q && q.id === '@' + o.id ? road.car(q.id) : null; if (c) people.push(c) } if (foot.on) people.push(foot) // cars stop for the viewer on foot or at the wheel, and for the other players
    const hush = (a: number, b: number, w: number) => inWay(cam, a, b, w); this.traffic.update(l, t, dt, x, z, people, cam, n, hush)
    // Seconds since the last train left each platform here: after that, people gather again.
    const left = new Map<Frame, Map<string, number>>(), away = (f: Frame, track: Ref) => { let q = left.get(f); if (!q) left.set(f, q = lastLeft(l, f, t)); return q.get(track.key) ?? 99 }
    const hour = (l.startHour + t / l.minute / 60) % 24; this.kids.update(world.agents, flatSeen, x, z, dt, t, hour); this.crowd.update(t, dt, x, z, l, people, away, hush, cam, [...this.kids.list, ...this.ranks.folk, ...this.street.folk], hour); this.feasts(t, x, z, hour, cam); this.stadiums(t, dt, x, z, cam); this.scenes?.update(t, x, z, hour, cam)
    // Agents in a rickshaw, a taxi or an ambulance.
    this.autos.begin(); this.cabs.begin(); this.vans.begin(); for (const a of world.agents.values()) { const act = a.act; if (act.kind !== 'walk' || act.by !== 'auto' && act.by !== 'cab' && act.by !== 'ambulance' || aboard.on?.seat.id === MARK + a.id) continue; const p = act.by !== 'ambulance' ? road.car(MARK + a.id) : flatSeen.get(a.id); if (!p || Math.abs(p.x - x) > 500 || Math.abs(p.z - z) > 500 || below(p.x, p.z)) continue; const cab = act.by !== 'ambulance' && hired(a) === 'taxi'; rolls('a' + a.id, act.by === 'ambulance' ? 'van' : cab ? 'taxi' : 'auto', p.x, 0, p.z, p.turn ?? 0, -1, act.by === 'ambulance' ? 4.6 : cab ? 4 : 2.6, false, dt); (act.by === 'ambulance' ? this.vans : cab ? this.cabs : this.autos).put(p.x, .07, p.z, p.turn ?? 0) } for (let i = 0, q = this.street.parked; i < q.length; i += 5) if (q[i] === 2 && !hush(q[i + 1], q[i + 2], 1.6)) this.autos.put(q[i + 1], .05, q[i + 2], q[i + 3]); this.ranks.update(t, hour, weekday(l, t) === 0, x, z, (cab, a, b, turn) => { if (!hush(a, b, 1.6)) (cab ? this.cabs : this.autos).put(a, .07, b, turn) }); this.autos.end(); this.cabs.end(); this.vans.end()
    const beams = this.traffic.beams; (this.beams.material as THREE.MeshBasicMaterial).opacity = n * (.42 + wet.value * .2); this.beams.visible = n > .05; beams.slice(0, 130).forEach((b, i) => this.beams.setMatrixAt(i, M.compose(V.set(b[0] - this.base.x, b[1], b[2] - this.base.z), Q.setFromAxisAngle(UP, b[3]).multiply(FLAT), W.set(2.6, 5, 1)))); this.beams.count = Math.min(130, beams.length); this.beams.instanceMatrix.needsUpdate = true
    let k = 0; const col = new THREE.Color(); for (const tile of tiles.values()) { if (Math.abs(tile.x - x) > 470 || Math.abs(tile.z - z) > 470) continue; for (const p of tile.posts) { if (k > 456 || Math.hypot(p.x - x, p.z - z) > 190) continue; const s = signal(p.nx, p.nz, t), sn = Math.sin(p.face), cs = Math.cos(p.face), stop = s < WALK, soon = s > 56; for (const [y, c, back] of [[stop ? 3.7 : soon ? 3.4 : 3.1, stop ? '#ff3b2a' : soon ? '#ffb52a' : '#3dff7a', .13], [stop && s < WALK - 5 ? 2.22 : 2.47, stop && s < WALK - 5 ? '#3dff7a' : '#ff3b2a', .13]] as const) { this.lights.setMatrixAt(k, M.makeTranslation(p.x + sn * back - this.base.x, y, p.z + cs * back - this.base.z)); this.lights.setColorAt(k++, col.set(c)) } } } this.lights.count = k; this.lights.instanceMatrix.needsUpdate = true; if (this.lights.instanceColor) this.lights.instanceColor.needsUpdate = true
    if (performance.now() - this.poolAt > 1500) { this.poolAt = performance.now(); this.lamplight(x, z); this.boards.light(n) } (this.pools.material as THREE.MeshBasicMaterial).opacity = n * (.6 + wet.value * .25); this.pools.visible = this.halo.visible = n > .02; (this.halo.material as THREE.PointsMaterial).opacity = n * .8
    if ((this.slow += dt) > .3 || !get().ready || gate.shut) { this.slow = 0; if (!get().ready || gate.shut) { if (stands(l, x, z) && (this.stations.size || get().ready && !stationsNear(x, z, R).length) && (!state.waiting || (this.stood ||= performance.now()) < performance.now() - 250)) gate.built = true; if (gate.seen > 0 && !get().ready) set({ ready: true }) } }
  }
  dispose() { this.gone = true; this.above.dispose(); if (stage.city === this.root) stage.city = stage.trees = stage.airs = null; this.scenes?.dispose(); this.making?.dispose(); for (const v of this.stations.values()) v.dispose(); for (const v of this.beds.values()) v.dispose(); for (const v of this.metros) v.dispose(); for (const v of this.halts.values()) v.dispose(); for (const v of this.local.values()) v.dead.forEach(f => f()); this.props.dispose(); this.fronts.dispose(); this.parked.dispose(); this.street.dispose(); this.events?.dispose(); this.arenas?.dispose(); this.boards.dispose(); this.marks.dispose(); this.power?.dispose(); this.trains.dispose(); this.metro.dispose(); this.traffic.dispose(); this.crowd.dispose(); this.ranks.dispose(); this.autos.dispose(); this.cabs.dispose(); this.vans.dispose(); for (const o of [this.pools, this.beams, this.lights]) { o.geometry.dispose(); o.dispose() } this.halo.geometry.dispose(); for (const o of [this.pools, this.beams, this.lights, this.halo]) (o.material as THREE.Material).dispose() }
}
export function Real({ l }: { l: Layout }) {
  const level = useStore(s => s.level), look = useStore(rankOf), camera = useThree(s => s.camera), city = useMemo(() => new City(l, level), [l, level, look])
  useEffect(() => { loadLines(l).catch(() => setTimeout(() => loadLines(l).catch(() => {}), 4000)) }, [l]); useEffect(() => () => city.dispose(), [city]); useFrame((_, dt) => city.update(dt, camera))
  return <primitive object={city.root} />
}
