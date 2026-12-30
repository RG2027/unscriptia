import * as THREE from 'three'
import { players } from './players'
import { glowMat, lacquerMat, Parts, seeded } from '../geo'
import { STANDS } from './airfield'
import { RUNWAYS, spotOf } from './landmarks'
import { isles, PUMPS } from './pumps'
import { Fleet, People } from './moving'
import { air, type PlaneNow } from '../air'
import { aboard } from '../aboard'
import { plane } from './jet'
import { modelled, Skyway } from './skyway'
import { sees, view } from './far'
import { get, world } from '../../net'
import { boats, float, floorOf, inFerry, loop, monsoon, ROUTES, spots } from '../ferry'
import { catamaran, ferryBoat, foam, landing, launchBoat } from './boats'
import { weekday } from './busy'
import { Dabbawalas } from './dabbawalas'
import { Evening } from './evening'
import { Maidan } from './maidan'
import { Strip } from './strip'
import { Harbour } from './harbour'
import { Bloom } from './bloom'
import { SITES } from '../catch'
import { Morning } from './morning'
import { FAR, LONG, stroll, visit } from './isle'

// Life at the well-known places: aircraft that stand, land and take off, ferries and fishing boats, and people who queue, sit on the sea wall, wash, film, play or carry lunch boxes. Browser only; loaded when the city stands.
const PI = Math.PI, rnd = seeded
/** A trawler as they lie at Sassoon Dock and Versova: high bow, small cabin, poles with nets and flags. */
function trawler() { const k = new Parts(33); for (let i = 0; i < 7; i++) { const t = i / 6, w = 1.9 * Math.sin(Math.PI * (.24 + t * .66)); k.slab(w * 2, 1.5 + t * t * 1.4, 2.1, i % 2 ? '#c8542f' : '#d0602f', [0, .5 + t * t * .7, -6 + i * 2]) } for (const e of [-1, 1]) k.slab(.1, .3, 12, '#2f7fae', [e * 1.9, 1.5, -.8]); k.slab(2.4, 2, 2.6, '#e8e4da', [0, 2.2, -4]); k.slab(2.8, .14, 3.1, '#2f7fae', [0, 3.25, -4]); k.slab(1.8, .6, .06, '#33424c', [0, 2.6, -2.68]); k.cyl(.06, .09, 6, '#8a6242', [0, 4, 0], undefined, 6); k.slab(.06, .06, 6, '#8a6242', [0, 5.4, 1.4], [.5, 0, 0]); k.ball(1, '#3f8f7a', [0, 1.5, 1.4], [1.2, .5, 1.5], 'solid', 8); for (let i = 0; i < 5; i++) k.ball(.2, '#e8872c', [k.rand(-1, 1), 1.9, 3 + k.rand(-.5, .8)], undefined, 'solid', 6); k.slab(.9, .5, .03, '#e8742c', [.45, 6.8, 0]); k.ball(.13, '#fff0c8', [0, 7.1, 0], undefined, 'glow', 5); return k }
type Folk = { x: number; z: number; far: number; from: number; to: number; who: { x: number; z: number; turn: number; look: number; stroll: number; /** For those who play: height of the roof or of the water, how tall they are, and their number (vehicles.ts). */ y?: number; size?: number; id?: number }[] }
const FOLK: Folk[] = [...players()]
/** f: for each person dx, dz, direction, pose (0 stands, 1 sits on the ground, 4 on a wall, 5 and more on the steps of the Town Hall), metres of a slow walk to and fro. */
function folk(lat: number, lon: number, turn: number, n: number, f: (i: number, r: () => number) => [number, number, number, number, number], from = 5, to = 24) { const [x, z] = spotOf(lat, lon), r = rnd(Math.round(-x)), c = Math.cos(turn), s = Math.sin(turn); FOLK.push({ x, z, far: 190, from, to, who: Array.from({ length: n }, (_, i) => { const [a, b, t, look, stroll] = f(i, r); return { x: x + a * c + b * s, z: z - a * s + b * c, turn: t + turn, look, stroll } }) }) }
const scatter = (w: number, d: number, sit = .2, walk = 6): Parameters<typeof folk>[4] => (_, r) => { const q = r() < sit ? 1 : 0; return [(r() - .5) * w, (r() - .5) * d, r() * 6.28, q, q ? 0 : r() < .7 ? walk : 0] }
folk(18.9222, 72.8343, 2.234, 54, scatter(46, 40, .05, 8)); folk(18.98287, 72.82525, -.5, 34, (i, r) => [2 + (i % 12 - 5.5) * 4.8, (Math.floor(i / 12) - 1) * 10.8 + 1.7, PI + (r() - .5) * .4, 0, 0], 5, 17); folk(18.9112, 72.82673, 0, 34, (i, r) => [(i % 8 - 3.5) * 7.6 + (r() - .5) * 4, i < 16 ? 2.9 + r() : 12 + r(), PI + (r() - .5), r() < .5 ? 1 : 0, 0], 4, 13)
folk(19.04425, 72.8540, 0, 12, (i, r) => i < 3 ? [-2 + i * 2, 1.9, PI, 1, 0] : [(r() - .5) * 16, -7.4 + r() * 1.2, r() * 6, r() < .5 ? 1 : 0, 0], 7, 20); folk(19.15779, 72.89187, .3, 26, (i, r) => i < 9 ? [-34 + r() * 7, -4 + r() * 8, PI / 2, i < 3 ? 1 : 0, 0] : [-20 + r() * 62, -4 + r() * 8, r() * 6, 0, 7], 8, 20); folk(19.15459, 72.89361, 1.2, 20, (i, r) => i < 8 ? [4 + r() * 9, 24 + r() * 5, PI, 0, 0] : [-12 + i % 6 * 4.4, 10 + Math.floor(i / 6) * 2.4 + r(), 0, 0, 0], 8, 20)
folk(19.0250, 72.8339, 0, 22, scatter(26, 26, .1, 4), 6, 21); folk(18.95502, 72.80488, 0, 20, scatter(16, 18, .1, 5), 7, 20); folk(18.93249, 72.8315, 0, 12, (i, r) => [Math.sin(i * .52) * 11, Math.cos(i * .52) * 11, i * .52 + PI + r(), r() < .3 ? 4 : 0, 0], 8, 22); folk(18.93183, 72.83614, 0, 16, (i, r) => [(r() - .5) * 30, 16 + i % 4 * 2.76, 0, 5 + i % 4, 0], 8, 20)
for (const [a, b] of [[19.02728, 72.83819], [18.92958, 72.82896], [18.94065, 72.83125]]) folk(a, b, 0, 44, (i, r) => i < 26 ? [(i % 2 ? 40 : -40) + Math.cos(i) * (6 + r() * 26), Math.sin(i * 2.4) * (4 + r() * 26), r() * 6, 0, i % 3 ? 0 : 9] : [(r() - .5) * 150, (r() - .5) * 90, r() * 6, r() < .4 ? 1 : 0, 6], 6, 19)
// At a petrol pump somebody in uniform stands at every island, day and night, and one or two wait beside their vehicle or go to the office.
for (const q of PUMPS) { const r = rnd(Math.round(-q.x)), c = Math.cos(q.turn), s = Math.sin(q.turn), at = (a: number, b: number, t: number, stroll = 0) => ({ x: q.x + a * c + b * s, z: q.z - a * s + b * c, turn: q.turn + t, look: 0, stroll }), P = isles(q); FOLK.push({ x: q.x, z: q.z, far: 150, from: 0, to: 24, who: [...P.map((p, i) => at(p.x + (i % 2 ? .7 : -.7), p.z + .95, i % 2 ? PI : PI + .5)), ...(q.own ? [at(q.own[0] + 1.05, q.own[1] - 1.25, 0)] : [])] }, { x: q.x, z: q.z, far: 130, from: 6, to: 23, who: [...P.slice(0, 4).map(p => at(p.x + (r() - .5) * 3, p.z + (r() < .5 ? 2.7 : -2.6), r() * 6)), at(-q.w * .3, q.d / 2 + Math.min(q.front, 5) * .6, PI, 5)] }) }
/** Boats at their moorings: lat, lon, how many, along x, along z, kind. */
const MOOR: [number, number, number, number, number, 'ferry' | 'trawler'][] = [[18.92125, 72.83500, 5, 16, -5, 'ferry'], [18.9205, 72.8362, 6, 24, -14, 'ferry'], [18.9113, 72.82745, 9, 13, -7, 'trawler'], [18.9122, 72.82795, 8, 14, -8, 'trawler'], [19.0235, 72.8150, 7, 15, 9, 'trawler'], [19.1420, 72.8055, 8, 13, 6, 'trawler'], [19.0510, 72.8205, 5, 16, 11, 'trawler'], [18.9860, 72.8118, 6, 14, 8, 'trawler']]
const DOTS = MOOR.flatMap(([la, lo, n, dx, dz, kind], j) => { const [x, z] = spotOf(la, lo), r = rnd(j + 5); return Array.from({ length: n }, (_, i) => ({ x: x + (i - n / 2) * dx + r() * 4, z: z + (i - n / 2) * dz + r() * 6, t: kind === 'ferry' ? 2.2 + r() * .3 : r() * .5 + (dz > 0 ? 0 : -1.8), kind, p: r() * 6 })) }).filter(q => SITES.every(s => { const u = q.x - s.x, w = q.z - s.z, a = u * Math.cos(s.turn) - w * Math.sin(s.turn), b = u * Math.sin(s.turn) + w * Math.cos(s.turn); return Math.abs(a) > s.half + 22 || b < -26 || b > 30 })).filter(q => ROUTES.every(r => { const o = loop(r), far = r.big ? 13 : 9; return !o.pts.some(p => Math.hypot(p[0] - q.x, p[1] - q.z) < far) && !o.stages.some(p => Math.hypot(p.x - q.x, p.z - q.z) < 20) }))
const TAIL = ['#c8432f', '#2f5f9e', '#e8872c', '#ffffff', '#5b2f83', '#2f7f94'].map(c => new THREE.Color(c)), C = new THREE.Color()
/** An aircraft shines through the haze: one sees it from much further off than a house. */
const jetMat = lacquerMat.clone(); jetMat.onBeforeCompile = (s, r) => { lacquerMat.onBeforeCompile(s, r); s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'vec3 bare = gl_FragColor.rgb;\n#include <fog_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, bare, .55);') }
/** So far one sees an aircraft before the haze has it. The colour of the tail for the first letters of the call sign; everybody else is white. */
const SEEN = 3200, TAILS: Record<string, number> = { AIC: 0, IGO: 1, AXB: 2, SEJ: 0, AKJ: 2 }
export class Scenes {
  group = new THREE.Group(); private people: People; private jets: Fleet; private boats: Fleet; private ships: Fleet; private dabba: Dabbawalas; private morning: Morning; private evening: Evening; private maidan: Maidan; private harbour: Harbour; private bloom: Bloom; private catch_: Fleet; private strip: Strip; private launches: Fleet; private cats: Fleet; private wakes: Wakes; private crew: People; private piers = new Map<string, THREE.Group>(); private some: number; private sky = new Skyway(RUNWAYS.slice(2), spotOf)
  constructor(private base: THREE.Vector3, level: string) { this.open(); const n = { high: 1, medium: .8, low: .45 }[level] ?? 1; this.some = n; this.people = new People(Math.round(150 * n), base); this.jets = new Fleet(plane(), 46, base, jetMat, 36, [[110, .3], [420, .8]]); this.boats = new Fleet(trawler(), 60, base, undefined, 9); this.ships = new Fleet(ferryBoat(), 24, base, undefined, 16); this.launches = new Fleet(launchBoat(), 12, base, undefined, 10); this.cats = new Fleet(catamaran(), 12, base, undefined, 16); this.wakes = new Wakes(base); this.crew = new People(Math.round(260 * n), base); this.dabba = new Dabbawalas(base, n); this.morning = new Morning(base, n); this.evening = new Evening(base, n); this.maidan = new Maidan(base, n); this.strip = new Strip(base, n); this.catch_ = new Fleet(trawler(), 6, base, undefined, 9); this.harbour = new Harbour(base, n, this.catch_); this.bloom = new Bloom(base, n); this.group.add(this.people.group, ...this.jets.m, ...this.boats.m, ...this.ships.m, ...this.launches.m, ...this.cats.m, this.dabba.group, this.morning.group, this.evening.group, this.maidan.group, this.harbour.group, this.bloom.group, this.strip.group, ...this.catch_.m, this.wakes.m, this.crew.group) }
  /** The aircraft that one can ride in: those that land or have just taken off. */
  private open() {
    const real = (t: number): PlaneNow[] => this.sky.at(t).flatMap(p => { if (!p.go || p.y > 900) return []; const q = this.sky.at(t + .25).find(o => o.id === p.id) ?? p; return [{ id: p.id, name: p.name || 'Plane', go: p.go, x: p.x, y: p.y, z: p.z, turn: p.turn, pitch: p.pitch, v: Math.hypot(q.x - p.x, q.z - p.z) * 4, left: p.left ?? 0 }] })
    const ours = (t: number): PlaneNow[] => modelled(MAIN, t).map(p => ({ id: p.id, name: p.go === 'in' ? 'A plane that lands' : 'A plane that leaves', go: p.go!, x: p.x, y: p.y, z: p.z, turn: p.turn, pitch: p.pitch, v: p.v, left: p.left ?? 0 }))
    air.list = t => this.sky.live(world.planes, t) ? real(t) : ours(t); air.plane = (id, t) => (/^(in|out)-?\d+$/.test(id) ? ours(t) : real(t)).find(p => p.id === id) ?? null
  }
  /** Light on the ground under the bulbs of the flower market. */
  get pools() { return this.bloom.pools }
  update(t: number, x: number, z: number, hour: number, cam: THREE.Camera) {
    this.people.begin(cam); let left = Math.round(150 * this.some); for (const f of FOLK) if (hour >= f.from && hour < f.to && Math.hypot(f.x - x, f.z - z) < f.far + 40) f.who.forEach((p, i) => { if (left < 1 || i / f.who.length > this.some + .1 || Math.hypot(p.x - x, p.z - z) > f.far) return; left--; if (p.stroll) { const T = (t * .9 / p.stroll + i * .37) % 2, k = T < 1 ? T : 2 - T, a = p.turn + (T < 1 ? 0 : PI), s = Math.sin(p.turn), c = Math.cos(p.turn), d = (k - .5) * p.stroll; this.people.put(p.x + s * d, .05 + (p.y ?? 0), p.z + c * d, a, p.id ?? i * 7 + 3, t * 4.8 + i, 1, 0, p.size) } else this.people.put(p.x, (p.y ?? 0) + (p.look > 4 ? 4.4 - (p.look - 5) * 1.32 : p.look > 3 ? .62 : p.look ? -.36 : .06), p.z, p.turn + Math.sin(t * .3 + i) * .12, p.id ?? i * 7 + 3, 0, 0, p.look ? 1 : 0, p.size) }); this.people.end()
    this.boats.begin(); this.ships.begin(); for (const b of DOTS) if (Math.hypot(b.x - x, b.z - z) < 950) (b.kind === 'ferry' ? this.ships : this.boats).put(b.x, Math.sin(t * .8 + b.p) * .12 - .1, b.z, b.t + Math.sin(t * .2 + b.p) * .05, Math.sin(t * .7 + b.p) * .02)
    this.sail(t, x, z, hour, cam); this.boats.end(); this.ships.end()
    this.dabba.update(t, x, z, hour, cam, (a, b) => Math.hypot(a - view.x, b - view.z) < .8)
    this.morning.update(t, x, z, hour, cam, (a, b) => Math.hypot(a - view.x, b - view.z) < .8)
    this.evening.update(t, x, z, hour, cam, (a, b) => Math.hypot(a - view.x, b - view.z) < .8)
    this.maidan.update(t, x, z, hour, cam, (a, b) => Math.hypot(a - view.x, b - view.z) < .8)
    this.strip.update(t, x, z, hour, cam, (a, b) => Math.hypot(a - view.x, b - view.z) < .8)
    this.catch_.begin(); this.harbour.update(t, x, z, hour, cam, (a, b) => Math.hypot(a - view.x, b - view.z) < .8); this.catch_.end()
    this.bloom.update(t, x, z, hour, cam, (a, b) => Math.hypot(a - view.x, b - view.z) < .8)
    this.fly(t, x, z)
  }
  /** The ferries on their way, with foam behind them and people on board, and the stages where they land. The one that the viewer sits in is drawn from inside (inside/ferry.ts). */
  private sail(t: number, x: number, z: number, hour: number, cam: THREE.Camera) {
    const l = get().layout, own = aboard.on?.seat.kind === 'ferry' ? aboard.on.seat.id : ''; this.launches.begin(); this.cats.begin(); this.wakes.begin(); this.crew.begin(cam); if (l) for (const r of ROUTES) {
      const o = loop(r); o.stages.forEach((q, i) => { const key = r.id + i, near = Math.hypot(q.x - x, q.z - z) < 900; let g = this.piers.get(key); if (g) g.visible = near; else if (near) { this.piers.set(key, g = pier(r.big, q, r.shore[i])); this.group.add(g) } if (g) g.position.set(q.x - this.base.x, 0, q.z - this.base.z) })
      if (!o.pts.some((p, i) => i % 6 === 0 && Math.hypot(p[0] - x, p[1] - z) < 1300)) continue; const much = inFerry(r, hour, weekday(l, t)); for (const b of boats(l, t, r)) { const d = Math.hypot(b.x - x, b.z - z); if (d > 1250 || b.id === own) continue; const f = float(b, t); (r.cat ? this.cats : r.big ? this.ships : this.launches).put(b.x, f.y, b.z, b.turn, f.pitch)
        const k = Math.min(1, b.v / r.v); if (k > .12 && d < 700) this.wakes.put(b, (r.big ? 13 : 7) * (.5 + .5 * k), (r.big ? 34 : 16) * (.25 + .75 * k), r.big ? 8.2 : 5.3)
        if (d < 190) for (const part of r.big ? [0, 1] : [0]) { const F = floorOf(r, part), c = Math.cos(b.turn), s = Math.sin(b.turn); spots(r, part).forEach((q, i) => { if (q.much > much || i % 5 / 5 > this.some + .15) return; this.crew.put(b.x + q.x * c + q.z * s, f.y + F - q.z * Math.sin(f.pitch), b.z - q.x * s + q.z * c, b.turn + q.face, 1000 + (i * 7919 + part * 331 + b.id.length * 57 + b.leg * 613 + (+b.id.split(' ')[1]) * 97) % 1990, i + t * .4, 0, q.look) }) } }
    }
    // Visitors on the pier of the island and on the steps to the caves, up on the left and down on the right.
    if (l && hour > 9.4 && hour < 17.6 && weekday(l, t) !== 1 && Math.hypot(x + 10760, z + 11000) < 900) for (let i = 0; i < 110 * this.some; i++) { const v = .7 + i % 7 * .07, s = (t * v + i * 137.5) % (2 * LONG), back = s > LONG, q = visit(back ? 2 * LONG - s : s, back ? -.9 - i % 3 * .45 : .6 + i % 4 * .45); if (Math.hypot(q.x - x, q.z - z) < 170) this.crew.put(q.x, q.y, q.z, q.turn + (back ? PI : 0), 1000 + i * 31 % 1990, t * v * 5.3 + i, 1) }
    // At Mandwa from the boats to the beach and back, more on a free day.
    if (l && hour > 7.2 && hour < 21 && !monsoon(ROUTES[1]) && Math.hypot(x - 7060, z + 5940) < 700) { const free = weekday(l, t) === 0 || weekday(l, t) === 6; for (let i = 0; i < (free ? 80 : 44) * this.some; i++) { const v = .8 + i % 7 * .07, s = (t * v + i * 71.3) % (2 * FAR), back = s > FAR, q = stroll(back ? 2 * FAR - s : s, back ? -.8 - i % 3 * .6 : .7 + i % 4 * .6); if (Math.hypot(q.x - x, q.z - z) < 170) this.crew.put(q.x, q.y, q.z, q.turn + (back ? PI : 0), 1000 + i * 37 % 1990, t * v * 5.3 + i, 1) } }
    this.launches.end(); this.cats.end(); this.wakes.end(); this.crew.end()
  }
  private fly(t: number, x: number, z: number) {
    const J = this.jets; J.begin(); const [ax, az, bx, bz] = MAIN, L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, near = Math.hypot(ax + dx * L / 2 - x, az + dz * L / 2 - z) < 4600
    const paint = (i: number, c: number) => J.tint(i, C.copy(TAIL[c % TAIL.length]).lerp(new THREE.Color('#ffffff'), .72)); STANDS.forEach((s, i) => { if (Math.hypot(s[0] - x, s[1] - z) < 1100 && (i * 7 + Math.floor(t / 900)) % 5) paint(J.put(s[0], 0, s[1], s[2]), i) })
    // Real aircraft, as long as the server has news of them. Else one of our own lands and one leaves. The one that the viewer sits in is drawn from inside (inside/jet.ts).
    const own = aboard.on?.seat.id ?? ''; if (this.sky.live(world.planes, t)) { for (const p of this.sky.update(world.planes!, t, (a, b, c) => { const d = Math.hypot(a - view.x, b - view.y, c - view.z); return d > SEEN || !sees(a, b, c, 60) })) if (p.id !== own && Math.hypot(p.x - view.x, p.y - view.y, p.z - view.z) < SEEN) paint(J.put(p.x, p.y, p.z, p.turn, p.pitch), TAILS[p.name.slice(0, 3)] ?? 3) }
    else if (near || own) for (const p of modelled(MAIN, t)) if (p.id !== own && Math.hypot(p.x - view.x, p.y - view.y, p.z - view.z) < SEEN) paint(J.put(p.x, p.y, p.z, p.turn, p.pitch), p.n)
    J.end()
  }
  dispose() { air.list = () => []; air.plane = () => null; this.people.dispose(); this.crew.dispose(); this.wakes.dispose(); for (const g of this.piers.values()) g.children.forEach(o => (o as THREE.Mesh).geometry.dispose()); for (const f of [this.jets, this.boats, this.ships, this.launches, this.cats]) f.dispose(); this.dabba.dispose(); this.morning.dispose(); this.evening.dispose(); this.maidan.dispose(); this.harbour.dispose(); this.bloom.dispose(); this.strip.dispose(); this.catch_.dispose() }
}
/** The long runway, from its eastern end: aircraft come in over the houses of Kurla and leave over Juhu. */
const MAIN = (() => { const r = RUNWAYS.reduce((a, b) => Math.hypot(b[0] - b[2], b[1] - b[3]) > Math.hypot(a[0] - a[2], a[1] - a[3]) ? b : a); return r[1] < r[3] ? r : [r[2], r[3], r[0], r[1]] })()
/** A landing stage with the bridge to the shore. */
function pier(big: boolean, q: { x: number; z: number; turn: number }, shore: [number, number]) {
  const d = big ? 2 : 1.6, c = Math.cos(q.turn), s = Math.sin(q.turn), dx = shore[0] - (q.x - s * d), dz = shore[1] - (q.z - c * d), k = landing(big, Math.hypot(dx, dz) + 1, Math.atan2(-(dx * c - dz * s), -(dx * s + dz * c))), g = new THREE.Group(); g.name = 'landing'; g.rotation.y = q.turn
  for (const [part, mat] of [['solid', lacquerMat], ['glow', glowMat]] as const) { const geo = k.merged(part); if (!geo) continue; const o = new THREE.Mesh(geo, mat); o.castShadow = part === 'solid'; o.receiveShadow = true; g.add(o) } return g
}
/** The foam behind the boats that sail near by. */
class Wakes {
  m: THREE.InstancedMesh; private f = foam(); private n = 0
  constructor(private base: THREE.Vector3) { this.m = new THREE.InstancedMesh(this.f.geo, this.f.mat, 24); this.m.frustumCulled = false; this.m.renderOrder = 1; this.m.count = 0 }
  begin() { this.n = 0 }
  put(b: { x: number; z: number; turn: number }, w: number, d: number, back: number) { if (this.n < 24) this.m.setMatrixAt(this.n++, W.compose(V.set(b.x - Math.sin(b.turn) * back - this.base.x, .045, b.z - Math.cos(b.turn) * back - this.base.z), QN.setFromAxisAngle(UP, b.turn), VS.set(w, 1, d))) }
  end() { this.m.count = this.n; this.m.visible = this.n > 0; if (this.n) this.m.instanceMatrix.needsUpdate = true }
  dispose() { this.m.dispose(); this.f.geo.dispose(); this.f.mat.dispose(); this.f.map.dispose() }
}
const W = new THREE.Matrix4(), V = new THREE.Vector3(), VS = new THREE.Vector3(), QN = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0)
