import * as THREE from 'three'
import { get, now, type Agent } from '../../net'
import { mergeRoom, type Plan } from './shell'
import { People } from '../real/moving'
import { draws, weekday } from '../real/busy'
import type { Room } from '../rooms'
import { boards, COLS, glassPaint, paint, uCut } from './paint'

export { uCut }
// One place seen from inside: its walls and furniture in a few meshes, its fans, the names of its shops, and the people who are there. Only one is there at a time.
type Walker = { way: number; s: number; dir: 1 | -1; side: number; v: number; id: number; x: number; z: number; turn: number; steps: number; rest: number; at: number }
const V = new THREE.Vector3()
let shared: { solid: THREE.Material; glass: THREE.Material } | null = null
export class Inside {
  group = new THREE.Group(); /** How many people are drawn, for the sound. */ heads = 0; private people: People | null = null; private walkers: Walker[] = []; private fans: THREE.Mesh[] = []; private tags: THREE.Sprite[] = []; private dead: (() => void)[] = []; private ways: { w: number; p: Float32Array; s: Float32Array; L: number }[] = []; private base: THREE.Vector3; private most: number
  private high: THREE.Mesh | null = null; private caps: THREE.Mesh | null = null
  constructor(public room: Room, private plan: Plan, level: 'low' | 'medium' | 'high') {
    this.base = new THREE.Vector3(plan.x, 0, plan.z); this.group.position.copy(this.base); this.group.name = 'inside'
    shared ??= { solid: paint(), glass: glassPaint() }; const m = mergeRoom(plan), add = (g: THREE.BufferGeometry | null, mat: THREE.Material, order = 0) => { if (!g) return null; const o = new THREE.Mesh(g, mat); o.renderOrder = order; o.receiveShadow = true; this.group.add(o); this.dead.push(() => g.dispose()); return o }
    for (const g of m.solid) add(g, shared.solid)!; for (const g of m.shade) { const o = add(g, shared.solid)!; o.castShadow = true } this.caps = add(m.caps, shared.solid); add(m.glass, shared.glass, 5)
    const blades = m.blade; if (blades) { this.dead.push(() => blades.dispose()); for (const f of plan.items.filter(q => q[0] === 'fan')) { const o = new THREE.Mesh(blades, shared.solid); o.position.set(f[1], 0, f[2]); this.fans.push(o); this.group.add(o) } }
    if (m.names.length) { // the boards over the shops, and the same names again over the roofs for whoever looks from above
      const big = level !== 'low', { map, rows } = boards(m.names, big ? 512 : 256, big ? 96 : 48), mat = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: .55, roughness: .6 }); this.dead.push(() => { map.dispose(); mat.dispose() })
      const g = m.boards(COLS, rows), o = add(g, mat); this.high = o
      m.names.forEach((q, i) => { if (!q.at) return; const t = map.clone(); t.needsUpdate = true; t.repeat.set(1 / COLS, 1 / rows); t.offset.set(i % COLS / COLS, 1 - (Math.floor(i / COLS) + 1) / rows); const sm = new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, fog: false, toneMapped: false }), s = new THREE.Sprite(sm); s.position.set(q.at[0], 2.6, q.at[1]); s.renderOrder = 40; s.center.set(.5, 0); this.tags.push(s); this.group.add(s); this.dead.push(() => { t.dispose(); sm.dispose() }) })
    }
    this.most = room.kind === 'home' ? 0 : { high: 230, medium: 150, low: 64 }[level]
    if (this.most) {
      this.people = new People(this.most, this.base); this.group.add(this.people.group); this.people.group.position.set(0, 0, 0)
      for (const q of plan.ways) { const p = new Float32Array(q.slice(1)), s = new Float32Array(p.length / 2); for (let i = 1; i < s.length; i++) s[i] = s[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]); this.ways.push({ w: q[0], p, s, L: s[s.length - 1] }) }
      const all = this.ways.reduce((a, q) => a + q.L, 0); for (let i = 0; i < Math.round(this.most * .6); i++) { let k = ((i * .61803) % 1) * all, way = 0; while (k > this.ways[way].L) k -= this.ways[way++].L; this.walkers.push({ way, s: k, dir: i % 2 ? 1 : -1, side: 1.6 + (i * .37 % 1) * (this.ways[way].w / 2 - 2.5), v: .75 + (i * .73 % 1) * .5, id: i * 7 + 11, x: 1e9, z: 0, turn: 0, steps: i, rest: 0, at: (i * .7548) % 1 }) }
    }
  }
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
    for (const f of this.fans) { f.rotation.y += dt * 9; f.visible = !up } if (!this.people) return
    const l = get().layout!, t = now(), hour = (l.startHour + t / l.minute / 60) % 24, open = hour >= 11 && hour < 22, much = open ? Math.min(1, .3 + .75 * draws('mall', hour, weekday(l, t))) * (this.plan.park ? .3 : 1) : hour > 10 && hour < 22.5 ? .06 : 0, P = this.people, beat = performance.now() / 1000; P.begin(cam); let left = this.most; const eye = cam.position.y < this.plan.h - .1 // whoever stands in the mall sees the people around, and not those behind ten walls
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
  dispose() { this.dead.forEach(f => f()); this.people?.dispose() }
}
