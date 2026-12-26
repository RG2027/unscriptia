import { rolls } from '../heard'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { aim, lens } from '../../camera/Rig'
import { get, now, set, useStore, world, type Agent, type Layout } from '../../net'
import { thingParts } from '../buildings'
import { flatSeen } from '../People'
import { cone, glowMat, leafMat, Parts, signTexture, solidMat, spot } from '../geo'
import { below, lines, loadLines, trackZ, trainsAt } from '../rails'
import { night, wet } from '../weather'
import { ambulance, Crowd, Fleet, MetroTrains, Traffic, Trains } from './moving'
import { baseMat, uWet } from './materials'
import { Props } from './props'
import { Bed, metroLine, StationView, type Metro } from './station'
import { rickshaw } from '../vehicles'
import { signal, stands, state, stream, tileRoot, tiles, WALK, type Board } from './tiles'

/** How far the city is drawn around the viewer. */
export const REACH = { high: 900, medium: 700, low: 430 }
const M = new THREE.Matrix4(), V = new THREE.Vector3(), W = new THREE.Vector3()
/** While the camera follows somebody, nothing of the scenery passes right in front of the lens. */
function inWay(cam: THREE.Camera, x: number, z: number, wide: number) {
  if (!get().follow) return false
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
      this.at.set(x, 0, z); this.seen = state.version; const all: [number, Board][] = []; for (const t of tiles.values()) for (const b of t.boards) { const d = Math.hypot(b.x - x, b.z - z); if (d < 210) all.push([d, b]) }
      all.sort((a, b) => a[0] - b[0]); const keep = new Set(all.slice(0, this.most).map(q => q[1])); for (const [b, q] of this.up) if (!keep.has(b)) { this.group.remove(q.o); if (q.post) this.group.remove(q.post); q.o.geometry.dispose(); const m = q.o.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose(); this.up.delete(b) } this.wait = [...keep].filter(b => !this.up.has(b))
    }
    const b = this.wait.shift(); if (!b) return // one a frame
    const gate = b.kind >= 10, w = Math.max(1.6, Math.min(b.w, .42 * b.name.length + 1)), h = Math.min(1.5, w * .26), seed = [...b.name].reduce((s, c) => s * 31 + c.charCodeAt(0) >>> 0, 7), [bg, ink] = gate ? ['#245c46', '#fff3cf'] : b.kind === 6 ? ['#e08a2c', '#4a1c10'] : b.kind === 5 ? ['#f6ecd8', '#24456e'] : INK[seed % INK.length]
    const map = signTexture(b.name, bg, ink, 512, Math.round(512 * h / w)), o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: .85, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .12 + night() * .55, side: gate ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }))
    const y = gate ? 2.5 : b.y; o.position.set(b.x + Math.sin(b.face) * .06, y, b.z + Math.cos(b.face) * .06); o.rotation.y = b.face; this.group.add(o); const q: { o: THREE.Mesh; post?: THREE.Mesh } = { o }
    if (gate) { const p = q.post = new THREE.Mesh(this.leg, this.legMat); p.scale.set(1, 2.4, 1); p.position.set(b.x, 1.2, b.z); this.group.add(p) } this.up.set(b, q)
  }
  light(n: number) { for (const q of this.up.values()) (q.o.material as THREE.MeshStandardMaterial).emissiveIntensity = .12 + n * .55 }
  dispose() { for (const q of this.up.values()) { q.o.geometry.dispose(); const m = q.o.material as THREE.MeshStandardMaterial; m.map?.dispose(); m.dispose() } this.leg.dispose(); this.legMat.dispose() }
}
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, Math.PI)), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)

/** The whole real map: what is near the viewer, and everything that moves there. */
class City {
  root = new THREE.Group(); private base = new THREE.Vector3(1e9, 0, 0); private moving = new THREE.Group(); private ground: THREE.Mesh; private props: Props; private boards: Boards; private stations = new Map<string, StationView>(); private beds = new Map<number, Bed>(); private metros: Metro[] = []
  private trains: Trains; private metro: MetroTrains; private traffic: Traffic; private crowd: Crowd; private autos: Fleet; private vans: Fleet; private pools: THREE.InstancedMesh; private beams: THREE.InstancedMesh; private lights: THREE.InstancedMesh; private halo: THREE.Points; private poolAt = 0; private local = new Map<string, { g: THREE.Group; key: string; dead: (() => void)[] }>(); private slow = 0
  constructor(private l: Layout, private level: 'low' | 'medium' | 'high') {
    const b = this.base, many = { high: 1, medium: .75, low: .5 }[level]
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200, 8, 8).rotateX(-Math.PI / 2), baseMat); this.ground.renderOrder = -10; this.ground.receiveShadow = true; this.ground.position.y = -.02
    this.trains = new Trains(b); this.metro = new MetroTrains(b); this.traffic = new Traffic(b, Math.round(78 * many)); this.crowd = new Crowd(b, Math.round(230 * many)); this.autos = new Fleet(rickshaw(), 40, b); this.vans = new Fleet(ambulance(), 8, b); this.props = new Props(level); this.boards = new Boards({ high: 46, medium: 34, low: 20 }[level])
    const add = (map: THREE.Texture | null, n: number, g: THREE.BufferGeometry) => { const o = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map, transparent: !!map, depthWrite: !map, blending: map ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false, fog: false }), n); o.frustumCulled = false; o.renderOrder = map ? 2 : 0; o.count = 0; return o }
    this.pools = add(spot(), 900, new THREE.PlaneGeometry(1, 1)); this.beams = add(cone(), 130, new THREE.PlaneGeometry(1, 1)); this.lights = add(null, 460, new THREE.SphereGeometry(.12, 8, 6)); this.lights.setColorAt(0, new THREE.Color())
    this.halo = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: spot(), size: 2.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, color: '#ffd9a0' })); this.halo.frustumCulled = false; this.halo.renderOrder = 3
    this.moving.add(this.trains.group, this.metro.group, this.traffic.group, this.crowd.group, ...this.autos.m, ...this.vans.m, this.beams, this.lights); this.root.add(this.ground, tileRoot, this.moving, this.props.group, this.boards.group, this.pools, this.halo)
  }
  private anchor(x: number, z: number) { if (Math.hypot(x - this.base.x, z - this.base.z) < 600) return; this.base.set(Math.round(x / 100) * 100, 0, Math.round(z / 100) * 100); this.moving.position.copy(this.base) }
  private things(x: number) {
    const L = lines!; const near = L.stations.filter(s => Math.abs(s.x - x) < 1100); for (const [id, v] of this.stations) if (!near.some(s => s.id === id)) { this.root.remove(v.group); v.dispose(); this.stations.delete(id) }
    const s = near.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x)).find(q => !this.stations.has(q.id)); if (s) { const v = new StationView(this.l, s); this.stations.set(s.id, v); this.root.add(v.group); this.poolAt = 0; return }
    const R = REACH[this.level] + 100, a = Math.floor((x - R) / 250), b = Math.floor((x + R) / 250); for (const [n, v] of this.beds) if (n < a - 1 || n > b + 1) { this.root.remove(v.group); v.dispose(); this.beds.delete(n) }
    const mid = Math.floor(x / 250); let want: number | null = null; for (let n = a; n <= b; n++) if (!this.beds.has(n) && (want === null || Math.abs(n - mid) < Math.abs(want - mid))) want = n; if (want !== null) { const v = new Bed(want); this.beds.set(want, v); this.root.add(v.group); return }
    if (!this.metros.length) for (const p of L.metro) { const m = metroLine(p); this.metros.push(m); this.root.add(m.group) } for (const m of this.metros) m.group.visible = m.box[0] < x + 1500 && m.box[1] > x - 1500
    this.homes(x)
  }
  /** Doors with the names of those who live there, and the stalls of the neighbourhood. */
  private homes(x: number) {
    const near = this.l.areas.filter(a => a.real && Math.abs(a.x - x) < 1500), lived = new Map([...world.agents.values()].map(a => [a.home, a])); for (const [id, q] of this.local) if (!near.some(a => a.id === id)) { this.root.remove(q.g); q.dead.forEach(f => f()); this.local.delete(id) }
    for (const a of near) {
      const mine = this.l.homes.map((h, i) => ({ h, a: lived.get(i) })).filter(q => q.h.area === a.id && q.a) as { h: Layout['homes'][number]; a: Agent }[], key = mine.map(q => q.a.id).join(), old = this.local.get(a.id); if (old?.key === key) continue; if (old) { this.root.remove(old.g); old.dead.forEach(f => f()) }
      const g = new THREE.Group(), dead: (() => void)[] = [], k = new Parts(5); g.position.set(a.x, 0, a.platform.z); const sign = (text: string, bg: string, ink: string, w: number, h: number, px: number, y: number, pz: number, f: number) => { const map = signTexture(text, bg, ink, 512, Math.round(512 * h / w)), m = new THREE.MeshStandardMaterial({ map, roughness: .9, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .3 }), geo = new THREE.PlaneGeometry(w, h), o = new THREE.Mesh(geo, m); o.position.set(px - a.x, y, pz - a.platform.z); o.rotation.y = f; g.add(o); dead.push(() => { map.dispose(); m.dispose(); geo.dispose() }) }
      for (const { h, a: p } of mine) { k.at([h.x - a.x, 0, h.z - a.platform.z], h.face, () => { const c = p.house?.door ?? p.look.topColor ?? '#2f7f7a'; k.box(1.3, 2.3, .16, '#f0e0c2', [0, 1.15, .06], undefined, .03); k.box(1, 2.05, .14, c, [0, 1.03, .11], undefined, .03); k.slab(.66, .5, .04, '#ffcf87', [0, 1.6, .19], undefined, 'glow'); k.ball(.05, '#e0b050', [.36, 1, .22], undefined, 'solid', 7); k.slab(1.9, .1, .8, '#b3a48e', [0, 2.75, .4], [.12, 0, 0]); k.slab(1.4, .12, .5, '#b3a48e', [0, .06, .35]); k.cyl(.16, .12, .3, '#a5503a', [.85, .15, .35], undefined, 8); k.ball(.24, '#6d8a4a', [.85, .5, .35], undefined, 'solid', 8) }); sign(p.name, '#f0e0c2', '#4e3526', 1.3, .3, h.x + Math.sin(h.face) * .16, 2.52, h.z + Math.cos(h.face) * .16, h.face) }
      for (const [id, p] of Object.entries(this.l.places)) if (p.area === a.id && p.style === 'stall' && !id.endsWith('_police')) { const seed = [...id].reduce((s, c) => s + c.charCodeAt(0), 0), t = thingParts({ id, kind: 'stall', color: ['#c8432f', '#2f7f94', '#e0862c', '#5f8f56'][seed % 4], item: 'chai' }), o = new THREE.Group(); for (const [q, m] of [['solid', solidMat], ['glow', glowMat], ['leaf', leafMat]] as const) { const geo = t.merged(q); if (geo) { const e = new THREE.Mesh(geo, m); e.castShadow = e.receiveShadow = true; o.add(e); dead.push(() => geo.dispose()) } } o.position.set(p.x - a.x, 0, p.z - a.platform.z); o.rotation.y = p.face; g.add(o); sign(p.name, '#8f2f24', '#ffe9b8', 3, .5, p.x + Math.sin(p.face) * 1.5, 2.95, p.z + Math.cos(p.face) * 1.5, p.face) }
      for (const [q, m] of [['solid', solidMat], ['glow', glowMat]] as const) { const geo = k.merged(q); if (geo) { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); dead.push(() => geo.dispose()) } }
      this.root.add(g); this.local.set(a.id, { g, key, dead }); return
    }
  }
  private lamplight(x: number, z: number) {
    const all: [number, number, number, number][] = this.props.lamps.map(p => [p[0], .09, p[2], 11]); for (const s of this.stations.values()) all.push(...s.pools); const near = all.filter(p => Math.hypot(p[0] - x, p[2] - z) < 300).slice(0, 900), b = this.base
    this.pools.position.copy(b); this.halo.position.copy(b); near.forEach((p, i) => this.pools.setMatrixAt(i, M.makeRotationX(-Math.PI / 2).scale(V.set(p[3], p[3], 1)).setPosition(p[0] - b.x, p[1] + .03 + (i % 40) * .0006, p[2] - b.z))); this.pools.count = near.length; this.pools.instanceMatrix.needsUpdate = true
    this.halo.geometry.dispose(); this.halo.geometry = new THREE.BufferGeometry(); this.halo.geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.props.lamps.flatMap(p => [p[0] - b.x, p[1], p[2] - b.z]), 3))
  }
  update(dt: number, cam: THREE.Camera) {
    const x = aim.x, z = aim.z, t = now(), n = night(), l = this.l, R = REACH[this.level]; uWet.value = wet.value; this.anchor(x, z); this.ground.position.x = x; this.ground.position.z = z; stream(l, x, z, R * (.55 + .45 * Math.min(1, lens.far / 90))); if (!lines) return
    this.things(x); this.boards.update(x, z); this.props.update(x, z, state.version, (a, b) => { const s = lines!.stations.find(q => Math.abs(q.x - a) < 200); return !s || ![...s.booths].some(q => Math.hypot(q[0] - a, q[1] - b) < 3.4) && ![...s.bridge.z].some(f => Math.abs(b - f) < 2.6 && a < s.bridge.x + 2.5 && a > s.bridge.x - 17) }); for (const s of this.stations.values()) if (Math.abs(s.s.x - x) < 320) s.update()
    if (get().paused) dt = 0
    this.trains.update(l, t, x, R); this.metro.update(this.metros, t, x, z, R); const people: { x: number; z: number }[] = []; for (const p of flatSeen.values()) if (Math.abs(p.x - x) < 260 && Math.abs(p.z - z) < 260) people.push(p)
    const hush = (a: number, b: number, w: number) => inWay(cam, a, b, w); this.traffic.update(l, t, dt, x, z, people, cam, n, hush)
    // Seconds since the last train left each platform here: after that, people gather again.
    const away = new Map<number, number>(), st = lines.stations.find(s => Math.abs(s.x - x) < 300); if (st) for (const tr of trainsAt(l, t, st.x - 1500, st.x + 1500)) if ((tr.x - st.x) * tr.line.way > 20) away.set(tr.line.track, Math.min(away.get(tr.line.track) ?? 99, Math.sqrt(Math.abs(tr.x - st.x) / .275)))
    const hour = (l.startHour + t / l.minute / 60) % 24, rush = hour > 7.5 && hour < 11.5 || hour > 17 && hour < 21.5 ? 1 : hour < 5 || hour > 23.5 ? .12 : .68; this.crowd.update(t, dt, x, z, rush * (1 - wet.value * .3), people, away, hush)
    // Agents in a rickshaw or an ambulance.
    this.autos.begin(); this.vans.begin(); for (const a of world.agents.values()) { const act = a.act; if (act.kind !== 'walk' || !act.by) continue; const p = flatSeen.get(a.id); if (!p || Math.abs(p.x - x) > 500 || Math.abs(p.z - z) > 500 || below(p.x, p.z)) continue; rolls('a' + a.id, act.by === 'ambulance' ? 'van' : 'auto', p.x, 0, p.z, p.turn ?? 0, -1, act.by === 'ambulance' ? 4.6 : 2.6, false, dt); (act.by === 'ambulance' ? this.vans : this.autos).put(p.x, .07, p.z, p.turn ?? 0) } this.autos.end(); this.vans.end()
    const beams = this.traffic.beams; (this.beams.material as THREE.MeshBasicMaterial).opacity = n * (.42 + wet.value * .2); this.beams.visible = n > .05; beams.slice(0, 130).forEach((b, i) => this.beams.setMatrixAt(i, M.compose(V.set(b[0] - this.base.x, b[1], b[2] - this.base.z), Q.setFromAxisAngle(UP, b[3]).multiply(FLAT), W.set(2.6, 5, 1)))); this.beams.count = Math.min(130, beams.length); this.beams.instanceMatrix.needsUpdate = true
    let k = 0; const col = new THREE.Color(); for (const tile of tiles.values()) { if (Math.abs(tile.x - x) > 470 || Math.abs(tile.z - z) > 470) continue; for (const p of tile.posts) { if (k > 456 || Math.hypot(p.x - x, p.z - z) > 190) continue; const s = signal(p.nx, p.nz, t), sn = Math.sin(p.face), cs = Math.cos(p.face), stop = s < WALK, soon = s > 56; for (const [y, c, back] of [[stop ? 3.7 : soon ? 3.4 : 3.1, stop ? '#ff3b2a' : soon ? '#ffb52a' : '#3dff7a', .13], [stop && s < WALK - 5 ? 2.22 : 2.47, stop && s < WALK - 5 ? '#3dff7a' : '#ff3b2a', .13]] as const) { this.lights.setMatrixAt(k, M.makeTranslation(p.x + sn * back - this.base.x, y, p.z + cs * back - this.base.z)); this.lights.setColorAt(k++, col.set(c)) } } } this.lights.count = k; this.lights.instanceMatrix.needsUpdate = true; if (this.lights.instanceColor) this.lights.instanceColor.needsUpdate = true
    if (performance.now() - this.poolAt > 1500) { this.poolAt = performance.now(); this.lamplight(x, z); this.boards.light(n) } (this.pools.material as THREE.MeshBasicMaterial).opacity = n * (.6 + wet.value * .25); this.pools.visible = this.halo.visible = n > .02; (this.halo.material as THREE.PointsMaterial).opacity = n * .8
    if ((this.slow += dt) > .3 || !get().ready) { this.slow = 0; if (!get().ready && stands(l, x, z) && this.stations.size) set({ ready: true }) }
  }
  dispose() { for (const v of this.stations.values()) v.dispose(); for (const v of this.beds.values()) v.dispose(); for (const v of this.metros) v.dispose(); for (const v of this.local.values()) v.dead.forEach(f => f()); this.props.dispose(); this.boards.dispose(); this.trains.dispose(); this.metro.dispose(); this.traffic.dispose(); this.crowd.dispose(); this.autos.dispose(); this.vans.dispose(); for (const o of [this.pools, this.beams, this.lights]) { o.geometry.dispose(); o.dispose() } this.halo.geometry.dispose(); for (const o of [this.pools, this.beams, this.lights, this.halo]) (o.material as THREE.Material).dispose() }
}
export function Real({ l }: { l: Layout }) {
  const level = useStore(s => s.level), camera = useThree(s => s.camera), city = useMemo(() => new City(l, level), [l, level])
  useEffect(() => { loadLines(l).catch(() => setTimeout(() => loadLines(l).catch(() => {}), 4000)) }, [l]); useEffect(() => () => city.dispose(), [city]); useFrame((_, dt) => city.update(dt, camera))
  return <primitive object={city.root} />
}
void trackZ
