import * as THREE from 'three'
import { get } from '../../net'
import { who } from '../evening'
import { lacquerMat, Parts, solidMat } from '../geo'
import { heard } from '../heard'
import { FIELDS, kids, lane, kits, LAPSE, luck, maidan, on, pitch, youths, type Field } from '../gully'
import { road } from '../road'
import { night, wet } from '../weather'
import { weekday } from './busy'
import { told } from './feast'
import { Fleet, People } from './moving'
import { barred } from './street'
import { along, roofAt, tiles, wetAt } from './tiles'

// The cricket one sees in passing: matches side by side on the maidans, at the pitches of the map, and children in the lanes. Who does what is in ../gully.ts. Loaded with scenes.ts.
const PI = Math.PI, at = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), KID = 9003
const bat = () => { const k = new Parts(140); k.box(.1, .5, .04, '#d8b67c', [0, -.5, 0], undefined, .015); k.cyl(.016, .018, .3, '#2b2d33', [0, -.11, 0], undefined, 7); return k }
/** What stands for a wicket in the lane: bricks on end, a crate, or three sticks in a tin. */
function wicket(v: number) { const k = new Parts(141 + v); if (v === 0) for (const [x, y, c] of [[-.12, .11, '#a5503a'], [.12, .11, '#b05a42'], [0, .33, '#9a4a36'], [0, .55, '#a8553e']] as const) k.box(.21, .21, .1, c, [x, y, 0], undefined, .008); else if (v === 1) { for (const [w, d, x, z] of [[.44, .03, 0, .15], [.44, .03, 0, -.15], [.03, .3, .21, 0], [.03, .3, -.21, 0]]) { k.slab(w, .1, d, '#2f6fb0', [x, .06, z]); k.slab(w, .07, d, '#2f6fb0', [x, .2, z]); k.slab(w, .07, d, '#2f6fb0', [x, .32, z]) } k.slab(.42, .02, .3, '#25598f', [0, .02, 0]) } else { k.box(.36, .12, .16, '#c9b07a', [0, .06, 0], undefined, .01); for (const x of [-.11, 0, .11]) k.cyl(.015, .015, .62, '#caa468', [x, .43, 0], undefined, 6) } return k }
const bag = (v: number) => { const k = new Parts(145 + v), c = ['#23324f', '#8f2f2a', '#2c2d31'][v]; k.box(.34, .3, .92, c, [0, .16, 0], undefined, .1); k.slab(.36, .03, .05, '#c9ccd0', [0, .25, .2]); k.slab(.36, .03, .05, '#c9ccd0', [0, .25, -.2]); k.box(.09, .035, .55, '#d8b67c', [.3, .03, .1], [0, .5, 0], .01); k.cyl(.04, .04, .24, '#cfe6ee', [-.32, .13, .2], undefined, 8); return k }
type Turf = Field & { /** The side on which one sits. */ q: number }
type Gully = { x: number; z: number; T: number; R: number; seed: number; old: boolean; aside: number; lost: number; in: number }
export class Maidan {
  group = new THREE.Group(); private men: People; private worn: People; private bats: Fleet; private wickets: Fleet[]; private bags: Fleet[]; private balls: THREE.InstancedMesh; private turf = new Map<number, Turf | null>(); private lanes = new Map<string, Gully>(); private seenAt = { x: 1e9, z: 0, n: -1 }; private last = 0
  count = { matches: 0, players: 0, lanes: 0, kids: 0 }; seen: { kind: string; x: number; z: number; T: number }[] = []
  constructor(private base: THREE.Vector3, private some: number) {
    const f = (k: Parts, n: number, size: number, paint: THREE.Material = lacquerMat) => new Fleet(k, n, base, paint, size, [[22, .04], [60, .1]]); this.men = new People(Math.round(170 * some), base); this.worn = new People(Math.round(80 * some), base, false, true); this.bats = f(bat(), 24, .9); this.wickets = [0, 1, 2].map(v => f(wicket(v), 8, .6, solidMat)); this.bags = [0, 1, 2].map(v => f(bag(v), 12, .9))
    this.balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ roughness: .7 }), 12); this.balls.frustumCulled = false; this.balls.count = 0; this.balls.setColorAt(0, C.set('#ffffff')); this.group.add(this.men.group, this.worn.group, this.balls, ...this.bats.m, ...this.wickets.flatMap(q => q.m), ...this.bags.flatMap(q => q.m)); this.group.visible = false
    Object.assign((window as unknown as { town?: object }).town ?? {}, { cricket: () => ({ ...this.count, seen: this.seen }) })
  }
  /** How large a field fits round this pitch without a house, a road or water in it, and on which side one can sit. Null: none does. */
  private fit(i: number): Turf | null | undefined {
    const had = this.turf.get(i); if (had !== undefined) return had; const f = FIELDS[i], s = Math.sin(f.turn), c = Math.cos(f.turn); if (![-1, 1].every(a => [-1, 1].every(b => tiles.has(Math.floor((f.x + a * 45) / 500) + '_' + Math.floor((f.z + b * 45) / 500))))) return undefined
    const bad = (p: number, v: number) => { const X = f.x + p * s + v * c, Z = f.z + p * c - v * s; return roofAt(X, Z) > 0 || wetAt(X, Z) || barred(X, Z, .8) }; const near = FIELDS.filter(o => o !== f && Math.hypot(o.x - f.x, o.z - f.z) < 100), onStrip = (p: number, v: number) => { const X = f.x + p * s + v * c, Z = f.z + p * c - v * s; return near.some(o => [-10, -5, 0, 5, 10].some(e => Math.hypot(o.x + Math.sin(o.turn) * e - X, o.z + Math.cos(o.turn) * e - Z) < 4.5)) } /* nobody sits on the pitch of the match next to his */
    let got: Turf | null = null; if (!bad(0, 0) && !bad(20, 0) && !bad(-20, 0)) for (let r = f.most; r > 19 && !got; r *= .88) { let no = 0; for (let k = 0; k < 24 && no < 2; k++) if (bad(Math.sin(k * PI / 12) * r, Math.cos(k * PI / 12) * r)) no++; if (no > 1) continue; for (const q of [1, -1]) if (!got && [-6, 0, 6, 12].every(p => !bad(p, (r + 3) * q) && !onStrip(p, (r + 3.4) * q))) got = { x: f.x, z: f.z, turn: f.turn, r, seed: f.seed, white: f.most > 38 && luck(f.seed) < .6 || luck(f.seed) < .3, q } } this.turf.set(i, got); return got
  }
  /** Lanes that are straight, quiet and free enough to play in, always the same ones. */
  private find(x: number, z: number) {
    if (Math.hypot(x - this.seenAt.x, z - this.seenAt.z) < 30 && this.seenAt.n === tiles.size) return; this.seenAt = { x, z, n: tiles.size }; const now = new Map<string, Gully>(), list: { d: number; g: Gully; key: string }[] = []
    for (const q of tiles.values()) { if (Math.abs(q.x - x) > 400 || Math.abs(q.z - z) > 400) continue; for (const e of q.edges) { if (e.lift || e.c < 4 || e.c > 5 || e.w < 1.95 || e.w > 3.6 || e.L < 27) continue; const mid = e.L / 2 + 2.5; along(e, mid, at); const X = at.x, Z = at.z, T = Math.atan2(at.dx, at.dz), d = Math.hypot(X - x, Z - z), l = luck(Math.round(X) * .37 + Math.round(Z) * .73); if (d > 160 || l > .5) continue; const key = Math.round(X) + '_' + Math.round(Z), had = this.lanes.get(key); if (had) { list.push({ d, g: had, key }); continue }
      const s = Math.sin(T), c = Math.cos(T), R = Math.min(2.7, e.w - .35); let ok = true; for (let u = -14; u <= 10 && ok; u += 4) { along(e, mid + u, at); const a = (at.x - X) * c - (at.z - Z) * s; if (Math.abs(a) > .45 || at.y > .3) ok = false; for (const v of [-R, 0, R]) if (roofAt(X + u * s + v * c, Z + u * c - v * s) > 0 || barred(X + u * s + v * c, Z + u * c - v * s, .5)) ok = false } if (ok) list.push({ d, key, g: { x: X, z: Z, T, R, seed: Math.round(l * 99991), old: luck(l * 7919 + 3) < .3, aside: 0, lost: 0, in: -1 } }) } }
    for (const q of list.sort((a, b) => a.d - b.d)) if (now.size < 8 && ![...now.values()].some(g => Math.hypot(g.x - q.g.x, g.z - q.g.z) < 55)) now.set(q.key, q.g); this.lanes = now
  }
  private ball(x: number, y: number, z: number, r: number, tone: string, cam: THREE.Camera) { const n = this.balls.count; if (n >= 12) return; const far = cam.position.distanceTo(P.set(x, y, z)), wide = Math.tan((cam as THREE.PerspectiveCamera).fov * PI / 360); r = Math.max(r, far * wide * .0024); this.balls.setMatrixAt(n, M.compose(P.set(x - this.base.x, y + r * .4, z - this.base.z), Q.identity(), S.setScalar(r))); this.balls.setColorAt(n, C.set(tone)); this.balls.count = n + 1 }
  update(t: number, x: number, z: number, hour: number, cam: THREE.Camera, hush: (x: number, z: number) => boolean) {
    const l = get().layout, N = this.count = { matches: 0, players: 0, lanes: 0, kids: 0 }; this.seen = []; const dt = Math.min(.2, Math.max(0, t - this.last)); this.last = t; if (!l) return; const day = weekday(l, t), dry = wet.value < .3, much = dry && night() < .6 ? maidan(hour, day) : 0, young = dry ? kids(hour, day) : 0, late = dry ? youths(hour, day) : 0
    const fields = much > 0 ? FIELDS.map((f, i) => ({ i, d: Math.hypot(f.x - x, f.z - z) })).filter(q => q.d < 240 && luck(FIELDS[q.i].seed + 11) < much).sort((a, b) => a.d - b.d) : []; if (young + late > 0) this.find(x, z); else if (this.lanes.size) { this.lanes.clear(); this.seenAt.x = 1e9 } pitch.now = []
    if (!fields.length && !this.lanes.size) { this.group.visible = false; return } this.group.visible = true; this.men.begin(cam); this.worn.begin(cam); this.balls.count = 0; for (const f of [this.bats, ...this.wickets, ...this.bags]) f.begin(); let crack: { x: number; z: number; n: number; d: number } | null = null; const meet = [...told().meetings?.values() ?? []]
    // --- the maidans ---
    let most = Math.round(6 * this.some); for (const { i, d } of fields) {
      if (most < 1) break; const f = this.fit(i); if (!f || meet.some(m => Math.hypot(m.x - f.x, m.z - f.z) < 48 && t > m.at - 300 && t < m.until)) continue; most--; N.matches++; const s = Math.sin(f.turn), c = Math.cos(f.turn), out = (p: number, v: number): [number, number] => [f.x + p * s + v * f.q * c, f.z + p * c - v * f.q * s], y = on(f, t), m = kits(f, t); this.seen.push({ kind: f.white ? 'match' : 'tennis ball', x: f.x, z: f.z, T: f.turn })
      for (const q of y.men) { const [X, Z] = out(q.x, q.z); if (hush(X, Z)) continue; N.players++; const w = Math.atan2(Math.sin(q.face) * s + Math.cos(q.face) * f.q * c, Math.sin(q.face) * c - Math.cos(q.face) * f.q * s), kit = q.kit === 'umpire' ? 8 : m[q.kit], own = f.white && !q.sits && y.ball ? q.kit === 'umpire' ? 7 : q.j < 2 ? 4 : q.j === 4 ? 5 : q.j < 13 ? 6 : 0 : 0, id = 10002 + kit * 1000 + (q.j * 35 + f.seed % 28 * 35 + 5) % 990
        for (const set of own ? [this.men, this.worn] : [this.men]) set.put(X, .05, Z, w, id, t * (q.walk ? 10 : 1.7) + q.j, q.walk, q.look + own * 200)
        if (q.bat !== undefined && !q.sits) this.bats.put(X + Math.sin(w) * .46, (q.walk ? 1 : 1.12 + q.bat * .1), Z + Math.cos(w) * .46, w, q.walk ? 1 : .25 - q.bat * 2.1) }
      for (let k = 0; k < 3; k++) { const [X, Z] = out(-9 + k * 7.4, f.r + 4.3); this.bags[(f.seed + k) % 3].put(X, .05, Z, f.turn + k) }
      if (y.ball) { const [X, Z] = out(y.ball[0], y.ball[2]); this.ball(X, y.ball[1] + .05, Z, .037, f.white ? '#a3262a' : '#d8e04a', cam); if (y.hit > 0 && y.hit < 1 && d < 110 && (!crack || d < crack.d)) crack = { ...((q: [number, number]) => ({ x: q[0], z: q[1] }))(out(0, 0)), n: f.seed * 1000 + y.n, d } }
    }
    // --- the lanes ---
    const cars = road.near(x, z, 190); let room = Math.max(2, Math.round(4 * this.some)); for (const g of [...this.lanes.values()].sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))) {
      const want = luck(g.seed + 5) < (g.old ? late : young); if (g.in < 0) g.in = want ? 1 : 0; g.in = Math.max(0, Math.min(1, g.in + (want ? dt : -dt) / 9)); if (g.in <= 0 || room < 1) continue; if (meet.some(m => Math.hypot(m.x - g.x, m.z - g.z) < 40)) continue; room--; N.lanes++; const s = Math.sin(g.T), c = Math.cos(g.T), out = (u: number, v: number): [number, number] => [g.x + u * s + v * c, g.z + u * c - v * s]; this.seen.push({ kind: g.old ? 'youths' : 'children', x: g.x, z: g.z, T: g.T }); for (let u = -13; u <= 9; u += 3.4) pitch.now.push(out(u, 0))
      const car = cars.some(q => { const a = q.x - g.x, b = q.z - g.z, u = a * s + b * c, v = a * c - b * s; return Math.abs(v) < 4 && u > -30 && u < 26 }); if (car) g.lost += dt * Math.min(1, g.aside * 3); else if (g.aside > 0) g.lost += dt; g.aside = Math.max(0, Math.min(1, g.aside + (car ? dt : -dt) / 1.1)) // a car: everybody to the wall, and the ball waits
      const y = lane(g.seed, t - g.lost + g.seed % LAPSE, g.R - .25), size = g.old ? 1 : .86, k = g.in * g.in * (3 - 2 * g.in), side = g.aside * g.aside * (3 - 2 * g.aside)
      y.kids.forEach((q, i) => { const e = i % 2 ? 1 : -1, from = e * (30 + i * 2), u = from + (q.u - from) * k, v = q.v + ((q.v >= 0 ? 1 : -1) * (g.R + .1) - q.v) * side, [X, Z] = out(u, v); if (hush(X, Z)) return; N.kids++; const moves = g.in > 0 && g.in < 1, w = g.T + (moves ? (want ? e > 0 ? PI : 0 : e > 0 ? 0 : PI) : side > .05 && side < .95 ? (q.v >= 0 === car ? PI / 2 : -PI / 2) : side >= .95 ? (q.v >= 0 ? -PI / 2 : PI / 2) : q.face), walk = moves || side > .05 && side < .95 ? 1 : side >= .95 ? 0 : q.walk, id = g.old ? who(g.seed + i * 7, 'man') : KID + ((g.seed * 5 + i * 13) % 180) * 5 + (i === 4 ? 2 : i % 3), bats = i === y.bat
        this.men.put(X, .05, Z, w, id, t * (walk ? 11 : 2.2) + i, walk, moves || side > .05 ? 0 : q.look, size); if (bats) this.bats.put(X + Math.sin(w) * .43 * size, (walk ? .95 : 1.08 + y.swing * .1) * size, Z + Math.cos(w) * .43 * size, w, walk ? 1 : .22 - y.swing * 2, 1) })
      if (g.in >= 1) { const [X, Z] = out(...((b): [number, number] => [b[0], b[2]])(y.ball)); this.ball(X, y.ball[1] + .05, Z, .034, g.old ? '#c8362c' : '#d8e04a', cam); const d = Math.hypot(g.x - x, g.z - z); if (y.hit && side < .1 && d < 70 && (!crack || d < crack.d)) crack = { x: X, z: Z, n: g.seed * 1000 + y.n, d } }
      const [wx, wz] = out(4.75, 0), [bx, bz] = out(-4.2, .3); this.wickets[g.seed % 3].put(wx, .05, wz, g.T); this.wickets[0].put(bx, side > 0 || g.seed % 2 ? -.5 : .05, bz, g.T)
    }
    if (crack && heard.arena.much === 0 && heard.arena.crack?.n !== crack.n) heard.arena.crack = { x: crack.x, z: crack.z, n: crack.n }
    this.balls.instanceMatrix.needsUpdate = true; if (this.balls.instanceColor) this.balls.instanceColor.needsUpdate = true; this.men.end(); this.worn.end(); for (const f of [this.bats, ...this.wickets, ...this.bags]) f.end()
  }
  dispose() { pitch.now = []; this.men.dispose(); this.worn.dispose(); this.balls.geometry.dispose(); (this.balls.material as THREE.Material).dispose(); this.balls.dispose(); for (const f of [this.bats, ...this.wickets, ...this.bags]) f.dispose() }
}
