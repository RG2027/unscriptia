import * as THREE from 'three'
import { get, now, type Agent } from '../../net'
import { mergeRoom, type Plan } from './shell'
import { DESK, People, PUPIL } from '../real/moving'
import { draws, weekday } from '../real/busy'
import { custom, trade } from '../units'
import { open_ } from '../civics'
import type { Room } from '../rooms'
import { boards, COLS, glassPaint, paint, uCut } from './paint'
import { departures, type Departures } from './departures'

export { uCut }
// One place seen from inside: its walls and furniture in a few meshes, its fans, the names of its shops, and the people who are there. Only one is there at a time.
type Walker = { way: number; s: number; dir: 1 | -1; side: number; v: number; id: number; x: number; z: number; turn: number; steps: number; rest: number; at: number }
/** How full the classes are: two shifts in a school, six days a week. */
const lessons = (what: string, h: number, day: number) => day === 0 ? 0 : what === 'school' ? h > 7.3 && h < 12.3 || h > 12.9 && h < 17.4 ? .95 : h > 6.9 && h < 18 ? .3 : 0 : h > 8 && h < 17 ? .75 : h > 7 && h < 19.5 ? .3 : 0
/** What people wear in a house of worship (see People.put): bare feet, and cloth on the head where that is the way. */
const WRAP: Record<string, number> = { temple: 100, jain: 100, vihar: 100, mosque: 300, gurudwara: 500, synagogue: 600 }
/** Teachers: shirts and trousers, sarees and salwar suits. */
const STAFF = DESK.filter(i => { const k = (i * .6180340) % 1; return i % 5 < 2 ? k < .7 : k > .37 && k < .55 })
const V = new THREE.Vector3()
let shared: { solid: THREE.Material; glass: THREE.Material } | null = null
export class Inside {
  group = new THREE.Group(); /** How many people are drawn, for the sound. */ heads = 0; private people: People | null = null; private walkers: Walker[] = []; private fans: THREE.Mesh[] = []; private tags: THREE.Sprite[] = []; private dead: (() => void)[] = []; private ways: { w: number; p: Float32Array; s: Float32Array; L: number }[] = []; private base: THREE.Vector3; private most: number
  private high: THREE.Mesh | null = null; private caps: THREE.Mesh | null = null; private rim: THREE.Mesh | null = null; private trains: Departures | null = null
  constructor(public room: Room, private plan: Plan, level: 'low' | 'medium' | 'high', merge: (p: Plan) => ReturnType<typeof mergeRoom> = mergeRoom) {
    this.base = new THREE.Vector3(plan.x, 0, plan.z); this.group.position.copy(this.base); this.group.name = 'inside'
    shared ??= { solid: paint(), glass: glassPaint() }; const m = merge(plan), add = (g: THREE.BufferGeometry | null, mat: THREE.Material, order = 0) => { if (!g) return null; const o = new THREE.Mesh(g, mat); o.renderOrder = order; o.receiveShadow = true; this.group.add(o); this.dead.push(() => g.dispose()); return o }
    this.rim = add(m.rim, shared.solid); for (const g of m.solid) add(g, shared.solid)!; for (const g of m.shade) { const o = add(g, shared.solid)!; o.castShadow = true } this.caps = add(m.caps, shared.solid); add(m.glass, shared.glass, 5)
    const blades = m.blade; if (blades) { this.dead.push(() => blades.dispose()); for (const f of plan.items.filter(q => q[0] === 'fan')) { const o = new THREE.Mesh(blades, shared.solid); o.position.set(f[1], 0, f[2]); this.fans.push(o); this.group.add(o) } }
    if (m.names.length) { // the boards over the shops, and the same names again over the roofs for whoever looks from above
      const big = level !== 'low', { map, rows } = boards(m.names, big ? 512 : 256, big ? 96 : 48), mat: THREE.Material = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .55, roughness: .6 }); this.dead.push(() => { map.dispose(); mat.dispose() })
      const g = m.boards(COLS, rows), o = add(g, mat); this.high = o
      m.names.forEach((q, i) => { if (!q.at) return; const t = map.clone(); t.needsUpdate = true; t.repeat.set(1 / COLS, 1 / rows); t.offset.set(i % COLS / COLS, 1 - (Math.floor(i / COLS) + 1) / rows); const sm = new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, fog: false, toneMapped: false }), s = new THREE.Sprite(sm); s.position.set(q.at[0], 2.6, q.at[1]); s.renderOrder = 40; s.center.set(.5, 0); this.tags.push(s); this.group.add(s); this.dead.push(() => { t.dispose(); sm.dispose() }) })
    }
    this.trains = departures(plan, room.station, room.name); if (this.trains) { this.group.add(this.trains.group); this.dead.push(() => this.trains!.dispose()) }
    this.most = room.kind === 'home' ? 0 : plan.hall ? Math.min(plan.hall.seats.length + 12, { high: 260, medium: 170, low: 70 }[level]) : { high: 230, medium: 150, low: 64 }[level]
    if (this.most) {
      this.people = new People(this.most, this.base, WRAP[plan.hall?.what ?? ''] > 199 || plan.hall?.what === 'hotel' || plan.hall?.what === 'civic'); this.group.add(this.people.group); this.people.group.position.set(0, 0, 0)
      for (const q of plan.ways) { const p = new Float32Array(q.slice(1)), s = new Float32Array(p.length / 2); for (let i = 1; i < s.length; i++) s[i] = s[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); this.ways.push({ w: q[0], p, s, L: s[s.length - 1] }) }
      const all = this.ways.reduce((a, q) => a + q.L, 0); if (plan.hall) { this.odd = Math.abs(Math.round(plan.x + plan.z * 5)) % 997; for (let i = 0; i < (this.ways.length ? 10 : 0); i++) { const way = i % this.ways.length; this.walkers.push({ way, s: (i * .61803 % 1) * this.ways[way].L, dir: i % 2 ? 1 : -1, side: (i * .37 % 1 - .5) * Math.max(0, this.ways[way].w - .7), v: .5 + (i * .73 % 1) * .3, id: (Math.abs(Math.round(plan.x * 3 + plan.z)) + i * 7) % 1900 + 5, x: 1e9, z: 0, turn: 0, steps: i, rest: 0, at: (i + .5) / 10 }) } return } for (let i = 0; i < Math.round(this.most * .6); i++) { let k = ((i * .61803) % 1) * all, way = 0; while (k > this.ways[way].L) k -= this.ways[way++].L; this.walkers.push({ way, s: k, dir: i % 2 ? 1 : -1, side: 1.6 + (i * .37 % 1) * (this.ways[way].w / 2 - 2.5), v: .75 + (i * .73 % 1) * .5, id: i * 7 + 11, x: 1e9, z: 0, turn: 0, steps: i, rest: 0, at: (i * .7548) % 1 }) }
    }
  }
  /** Whether the room stands alone, without the city around it. */
  apart(on: boolean) { if (this.rim) this.rim.visible = on }
  /** Where a walker is: on the left of his way, as on the street. */
  private step(w: Walker, dt: number) {
    const q = this.ways[w.way]; if (w.rest > 0) { w.rest -= dt; return 0 } w.s += w.v * w.dir * dt; if (Math.sin(w.steps * .03 + w.id) > .9995) w.rest = 3 + w.at * 8
    if (w.s < 0 || w.s > q.L) { // at the end: on along another way that begins here, or back
      const e = w.s < 0 ? 0 : q.s.length - 1, x = q.p[e * 2], z = q.p[e * 2 + 1], next: [number, number, 1 | -1][] = []; this.ways.forEach((o, k) => { if (k === w.way) return; for (let i = 0; i < o.s.length; i++) if (Math.hypot(o.p[i * 2] - x, o.p[i * 2 + 1] - z) < 1) { if (i < o.s.length - 1) next.push([k, o.s[i], 1]); if (i) next.push([k, o.s[i], -1]) } })
      const n = next[Math.floor(Math.abs(Math.sin(w.steps * 7.7 + w.id)) * next.length)]; if (n) { w.way = n[0]; w.s = n[1] + n[2] * .1; w.dir = n[2] } else { w.dir = -w.dir as 1; w.s = Math.max(0, Math.min(q.L, w.s)) } w.side = 1.6 + w.at * (this.ways[w.way].w / 2 - 2.5)
    } return 1
  }
  update(dt: number, cam: THREE.Camera, agents: Iterable<Agent>, seen: Map<string, { x: number; z: number }>) {
    const top = this.plan.h + .02, up = uCut.value < top; for (const s of this.tags) { s.visible = up; if (up) { const d = V.copy(s.position).add(this.base).distanceTo(cam.position), k = Math.max(3.2, d * .1); s.scale.set(k, k * 96 / 512, 1); (s.material as THREE.SpriteMaterial).opacity = Math.min(1, Math.max(0, (170 - d) / 40)) } } if (this.high) this.high.visible = !up; if (this.caps) { this.caps.visible = up; this.caps.position.y = uCut.value - .003 }
    for (const f of this.fans) { f.rotation.y += dt * 9; f.visible = !up } if (this.trains) { this.trains.group.visible = !up; this.trains.update() } if (!this.people) return
    if (this.plan.hall) return this.pray(dt, cam); const l = get().layout!, t = now(), hour = (l.startHour + t / l.minute / 60) % 24, open = hour >= 11 && hour < 22, much = open ? Math.min(1, .3 + .75 * draws('mall', hour, weekday(l, t))) * (this.plan.park ? .3 : 1) : hour > 10 && hour < 22.5 ? .06 : 0, P = this.people, beat = performance.now() / 1000; P.begin(cam); let left = this.most; const eye = cam.position.y < this.plan.h - .1 // whoever stands in the mall sees the people around, and not those behind ten walls
    const here: { x: number; z: number }[] = []; for (const a of agents) { if ((a.act.floor ?? 0) !== this.room.floor) continue; const q = seen.get(a.id); if (q && Math.abs(q.x - this.base.x) < 260 && Math.abs(q.z - this.base.z) < 260) here.push(q) }
    for (const w of this.walkers) {
      if (w.at > much || left < 1) continue; const walk = this.step(w, dt), q = this.ways[w.way]; let i = 1; while (i < q.s.length - 1 && q.s[i] < w.s) i++; const L = q.s[i] - q.s[i - 1] || 1, k = (w.s - q.s[i - 1]) / L, dx = (q.p[i * 2] - q.p[i * 2 - 2]) / L * w.dir, dz = (q.p[i * 2 + 1] - q.p[i * 2 - 1]) / L * w.dir
      const x = q.p[i * 2 - 2] + (q.p[i * 2] - q.p[i * 2 - 2]) * k + dz * w.side, z = q.p[i * 2 - 1] + (q.p[i * 2 + 1] - q.p[i * 2 - 1]) * k - dx * w.side, e = w.x > 1e8 ? 1 : 1 - Math.exp(-dt * 3); const mx = (x - w.x) * e, mz = (z - w.z) * e; w.x += mx; w.z += mz; w.steps += Math.hypot(mx, mz); const to = walk ? Math.atan2(dx, dz) : Math.atan2(dz, -dx), da = Math.atan2(Math.sin(to - w.turn), Math.cos(to - w.turn)); w.turn += da * Math.min(1, dt * 5)
      let X = w.x + this.base.x, Z = w.z + this.base.z; for (const a of here) { const ax = X - a.x, az = Z - a.z, d = Math.hypot(ax, az); if (d < .8) { X += ax * (.8 - d) / Math.max(d, .01); Z += az * (.8 - d) / Math.max(d, .01) } }
      P.put(X, .03, Z, w.turn, w.id, w.steps * 5.1, walk ? 1 : 0); left--
    }
    const F = this.plan.folk ?? []; for (let i = 0; i < F.length && left > 0; i++) { const f = F[(i * 37) % F.length], luck = (i * .61803 + Math.floor(t / 240 + i * .37) * .381) % 1; if (f[3] === 2 ? !open : luck > much * (eye ? .85 : .62)) continue; const X = f[0] + this.base.x, Z = f[1] + this.base.z; if (eye && Math.hypot(X - cam.position.x, Z - cam.position.z) > 58) continue; if (here.some(a => Math.hypot(a.x - X, a.z - Z) < .7)) continue; P.put(X, f[4] ?? (f[3] === 1 ? .02 : .03), Z, f[2] + Math.sin(beat * .3 + i) * .12, (i * 13 + 5) % 1997, beat * .6 + i, 0, f[3] === 1 ? 1 : 0); left-- }
    P.end(); this.heads = (this.most - left) * .5
  }
  /** A house of worship: people fill it from the front as its hour comes. */
  private pray(dt: number, cam: THREE.Camera) {
    const H = this.plan.hall!, l = get().layout!, t = now(), hour = (l.startHour + t / l.minute / 60) % 24, much = H.what === 'school' || H.what === 'college' ? lessons(H.what, hour, weekday(l, t)) : H.what === 'home' ? 1 : H.what === 'shop' ? custom({ trade: H.trade, name: this.room.name, x: this.room.x, z: this.room.z }, hour, weekday(l, t)) : H.what === 'hotel' ? .25 + trade('z', hour, 1) * .7 : H.what === 'civic' ? open_(H.civic!, hour, weekday(l, t)) : draws(H.what, hour, weekday(l, t), this.room.day), P = this.people!, beat = performance.now() / 1000, veil = WRAP[H.what] ?? 0, men = H.what === 'mosque', who = (n: number) => men ? n - n % 5 + 2 + n % 3 : n, B = this.base, eye = cam.position.y < this.plan.h, close = (x: number, z: number, d = 1.15) => eye && Math.hypot(x + B.x - cam.position.x, z + B.z - cam.position.z) < d /* nobody stands in the viewer's face */; P.begin(cam); let left = this.most
    for (const w of this.walkers) { if (w.at > (H.what === 'home' ? hour > 6.5 && hour < 22 ? .3 : 0 : much * (H.what === 'shop' ? .4 : 1.4)) || left < 1 || H.together && much > .2) continue; const q = this.ways[w.way]; if (!q || q.L < 1.5) continue; const n = q.p.length, ring = Math.hypot(q.p[0] - q.p[n - 2], q.p[1] - q.p[n - 1]) < .3; if (w.rest > 0) w.rest -= dt; else { w.s += w.v * (ring ? 1 : w.dir) * dt; if (ring) w.s %= q.L; else if (w.s < 0 || w.s > q.L) { w.s = Math.max(0, Math.min(q.L, w.s)); w.dir = -w.dir as 1; w.rest = 2 + w.at * 9 } }
      let i = 1; while (i < q.s.length - 1 && q.s[i] < w.s) i++; const L = q.s[i] - q.s[i - 1] || 1, k = (w.s - q.s[i - 1]) / L, e = ring ? 1 : w.dir, dx = (q.p[i * 2] - q.p[i * 2 - 2]) / L * e, dz = (q.p[i * 2 + 1] - q.p[i * 2 - 1]) / L * e, x = q.p[i * 2 - 2] + (q.p[i * 2] - q.p[i * 2 - 2]) * k + dz * w.side, z = q.p[i * 2 - 1] + (q.p[i * 2 + 1] - q.p[i * 2 - 1]) * k - dx * w.side, go = w.x > 1e8 ? 1 : 1 - Math.exp(-dt * 3), mx = (x - w.x) * go, mz = (z - w.z) * go; w.x += mx; w.z += mz; w.steps += Math.hypot(mx, mz); const to = Math.atan2(dx, dz); w.turn += Math.atan2(Math.sin(to - w.turn), Math.cos(to - w.turn)) * Math.min(1, dt * 5); if (!close(w.x, w.z, H.what === 'shop' ? 3.4 : 2.2)) P.put(w.x + B.x, .01, w.z + B.z, w.turn, H.what === 'school' ? PUPIL[w.id % PUPIL.length] : H.civic === 'works' ? 28000 + w.id % 900 : H.civic === 'club' ? 10003 + w.id % 9 * 1000 + w.id % 900 : who(w.id), w.steps * 5.1, w.rest > 0 ? 0 : 1, veil); left-- }
    const c = beat % 54, all = H.together && much > .2 ? c < 24 ? 12 : 9 : -1 // they stand, and then all go down on their knees
    let i = 0; if (H.what === 'home') { for (const [x, z, f, pose, y, , id = 7, from = 0, to = 24] of H.seats) { if (left < 1) break; if (from < to ? hour < from || hour >= to : hour < from && hour >= to) continue; if (close(x, z, .9)) continue; P.put(x + B.x, y, z + B.z, f, id, beat * .6 + id, 0, pose + 100); left-- } } else for (const [x, z, f, pose, y, at, sort = 0, from = 0, to = 24] of H.seats) { i++; if (left < 1) break; if (from < to ? hour < from || hour >= to : hour < from && hour >= to) continue; if (at > much * 1.05 || at > 0 && much < .06) continue; if (this.guests.some(q => q && Math.hypot(q[0] - x, q[1] - z) < .6)) continue; if (close(x, z)) continue; const p = all >= 0 ? all : pose % 100; P.put(x + B.x, y, z + B.z, f, sort === 1 ? PUPIL[(i * 7 + this.odd) % PUPIL.length] : sort === 2 ? STAFF[(i * 11 + this.odd) % STAFF.length] : sort === 16 ? 10003 + (i * 5 + this.odd) % 9 * 1000 + (i * 13 + this.odd) % 900 : sort === 17 ? 18003 + (i * 13 + this.odd) % 900 : sort > 13 ? 28000 + (i * 13 + this.odd) % 900 : sort > 11 ? 27001 + (sort === 12 ? 2 : 0) + this.odd % 180 * 5 : sort > 4 ? 15000 + sort * 1000 + (i * 13 + this.odd) % 900 : who((i * 13 + this.odd) % 1997), beat * .6 + i, 0, p + veil + (sort === 15 ? 200 : sort > 13 ? 0 : sort > 11 ? 400 : sort === 8 && p !== 1 && p !== 13 ? 200 : 0) + ((sort === 7 || pose === 13 || pose > 99) && !veil ? 100 : 0) /* nobody wears shoes in bed, or on a mat */); left-- }
    P.end(); this.heads = (this.most - left) * .18
  }
  private odd = 5; private guests: ([number, number, number] | null)[] = []; private named = new Map<string, number>()
  /** A place for somebody of the city who came to this house: among the first rows, and in a shop or a restaurant at a table, behind the counter or before it. Answers where, which way, and how one sits. */
  host(id: string, how = ''): [number, number, number, number, number?] | null {
    const S = this.plan.hall?.seats, what = this.plan.hall?.what; if (!S?.length) return null; if (this.plan.hall!.civic === 'court') return this.heard(id, how); const shop = what === 'shop', house = what === 'hospital' || what === 'office', key = shop || house ? id + how : id; let k = this.named.get(key)
    if (k === undefined) {
      for (const [q, n] of this.named) if (q.startsWith(id) && q !== key) { this.named.delete(q); this.guests[n] = null } // who has eaten gets up
      const ill = [...this.named].find(([q]) => q.endsWith('lie'))?.[1], bed = ill === undefined ? null : S[ill]
      const fits = (s: (typeof S)[number]) => house ? how === 'lie' ? s[3] === 13 : how === 'work' ? what === 'office' ? s[6] === 2 && s[3] === 1 : (s[6] === 5 || s[6] === 6) && s[3] === 0 : how === 'bedside' && bed ? s[6] === 3 && Math.hypot(s[0] - bed[0], s[1] - bed[1]) < 1.6 : s[6] === 3 && s[3] === 1 : !shop ? s[3] % 100 === 10 : how === 'work' ? s[5] < .13 : s[5] >= .13 && s[3] === (how === 'eat' ? 1 : 0), free = S.findIndex((s, i) => fits(s) && !this.guests[i]); k = free >= 0 ? free : S.findIndex((_, i) => !this.guests[i]); if (k < 0) return null; if (how === 'bedside' && bed && !fits(S[k])) { const f = bed[2], side = f + Math.PI / 2; return [bed[0] + Math.sin(side) * .95 + this.base.x, bed[1] + Math.cos(side) * .95 + this.base.z, side + Math.PI, 0] } /* no chair at the bed: standing beside it */ this.named.set(key, k); this.guests[k] = [S[k][0], S[k][1], S[k][2]]
    } const s = S[k]; return [s[0] + this.base.x, s[1] + this.base.z, s[2], shop || house ? s[3] : 0]
  }
  /** In a court: the judge on the platform, the lawyers at the long table before it, and those whose case it is on the first bench. */
  private heard(id: string, how: string): [number, number, number, number, number?] | null {
    const S = this.plan.hall!.seats, B = this.base, bench = S.find(s => s[6] === 9 && s[4] > .3); let k = this.named.get(id + how)
    if (k === undefined) {
      for (const [q, n] of this.named) if (q.startsWith(id)) { this.named.delete(q); this.guests[n] = null }
      const off = (s: (typeof S)[number]) => bench ? Math.hypot(s[0] - bench[0], s[1] - bench[1]) : 0, fits = (s: (typeof S)[number]) => how === 'judge' ? s === bench : s[3] === 1 && s[4] < .3 && s[6] === (how === 'party' ? 3 : 9)
      k = S.map((_, i) => i).filter(i => fits(S[i]) && !this.guests[i]).sort((a, b) => off(S[a]) - off(S[b]))[0]; if (k === undefined) return null; this.named.set(id + how, k); this.guests[k] = [S[k][0], S[k][1], S[k][2]]
    } const s = S[k]; return [s[0] + B.x, s[1] + B.z, s[2], s[3], s[4]]
  }
  dispose() { this.dead.forEach(f => f()); this.people?.dispose() }
}
