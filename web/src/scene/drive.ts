import { get, type Layout } from '../net'
import { drinks, fine, limit, make, needs, roll, within, type Own, type Rule } from '../play/wheel'
import type { News, Ride, Seat } from './aboard'
import { foot, wheels } from './foot'
import { rolls } from './heard'
import { road, SEATS, WHEEL, type CarNow } from './road'
import { along, deckAt, laneAt, signal, tiles, WALK, type Post } from './real/tiles'
import { wet } from './weather'

// He drives himself: his own hired scooter, rickshaw or car on the roads of the city. All of it happens in his browser. The others hear only where it is, as they do of somebody who rides in a rickshaw (play/line.ts).
// It stops at walls, stalls and poles, other traffic stops for it and it cannot drive into anybody: before people it brakes by itself.
export const ME = 'me'
type Near = { x: number; z: number; turn: number; v: number; len: number }
export const wheel = {
  on: false, kind: 'scooter' as Own, tone: '#c23a2c', x: 0, y: 0, z: 0, turn: 0, v: 0, bend: 0, pitch: 0, went: 0, fuel: 0,
  /** What his hands and feet say: written by the camera, which reads the keys, and by the buttons of a phone. */ gas: 0, left: 0, stop: false, horn: 0,
  /** Kilometres an hour that are allowed here, or 0 where there is no road. */ limit: 50, /** Does a red light stand before him? */ red: false, /** Does a passenger sit behind him? */ guest: false,
  /** Rules that he has just broken, and how hard he has just hit something, in metres a second: taken away by who reads them (play/now.ts). */ broke: [] as Rule[], hit: 0,
  /** Somebody walks before it. */ people: false, /** What stands in the way, in words. */ why: '', whyAt: 0, t: -1,
}
/** What else is on the road near him, and who is on foot: written once a frame by whoever draws them (real/moving.ts, real/Real.tsx). */
export const around = { cars: [] as Near[], people: [] as { x: number; z: number }[] }
/** The brake under a thumb. */
export const brake = { on: false }
let wrong = 0, oneway = 0, fast = 0, lookAt = 0, lane: ReturnType<typeof laneAt> = null, posts: Post[] = [], kept: { p: Post; k: number }[] = []
/** He gets on. */
export function mount(q: { kind: Own; tone: string; x: number; z: number; turn: number; fuel: number }) {
  Object.assign(wheel, { on: true, kind: q.kind, tone: q.tone, x: q.x, z: q.z, y: deckAt(q.x, q.z, foot.y), turn: q.turn, v: 0, bend: 0, pitch: 0, went: 0, fuel: q.fuel, gas: 0, left: 0, stop: false, red: false, broke: [], hit: 0, t: -1, why: '' }); wrong = oneway = fast = 0; lookAt = 0; lane = null; kept = []
}
const here = (o: { x: number; z: number }): [number, number] => { const a = o.x - wheel.x, b = o.z - wheel.z, s = Math.sin(wheel.turn), c = Math.cos(wheel.turn); return [a * c - b * s, a * s + b * c] }
/** Metres of free road before people who stand or walk in its way. */
function folk(half: [number, number]): number {
  let free = 60; const beside = half[0] + (Math.abs(wheel.v) < 1.2 ? .28 : .55) /* at walking pace one gets by */, see = (p: { x: number; z: number }) => { const [l, f] = here(p); if (f > 0 && f < 34 && Math.abs(l - wheel.bend * f * f / 2) < beside) free = Math.min(free, f - half[1] - .75) }
  for (const p of around.people) see(p); return free
}
/** Other vehicles are as hard as walls. True if a step to x, z would go into one; whoever touches one already can always get away from it. */
function bumps(x: number, z: number, [w, long]: [number, number]): boolean {
  const s = Math.sin(wheel.turn), c = Math.cos(wheel.turn); return around.cars.some(o => {
    if (Math.abs(o.x - x) > 9 || Math.abs(o.z - z) > 9 || Math.hypot(x - o.x, z - o.z) > Math.hypot(wheel.x - o.x, wheel.z - o.z)) return false; const S = Math.sin(o.turn), C = Math.cos(o.turn), W = o.len > 6 ? 1.25 : o.len > 3 ? .8 : o.len > 2.2 ? .62 : .32
    return [1, 0, -1].some(k => { const a = x + s * k * (long - w) - o.x, b = z + c * k * (long - w) - o.z; return Math.abs(a * C - b * S) < W + w && Math.abs(a * S + b * C) < o.len / 2 + w })
  })
}
/** Where a vehicle can stand at the side of a road near a point: the nearest free place, along the road. */
export function curb(x: number, z: number, half: [number, number]): { x: number; z: number; turn: number } | null {
  const all: { x: number; z: number; turn: number; d: number }[] = [], p = { x: 0, z: 0, y: 0, dx: 0, dz: 0 }
  for (const t of tiles.values()) if (Math.abs(t.x - x) < 420 && Math.abs(t.z - z) < 420) for (const e of t.edges) { if (e.c < 1 || e.c > 5 || e.w < half[0] * 2 + 1.2 || e.L < 24 || e.lift) continue; for (let s = 11; s < e.L - 11; s += 5) { along(e, s, p); if (p.y > .3) continue; for (const k of e.one ? [1] : [1, -1]) { const o = Math.max(.2, (e.w >= 3.5 ? e.w - 1.9 : e.w) - half[0] - .25), X = p.x + p.dz * o * k, Z = p.z - p.dx * o * k, d = Math.hypot(X - x, Z - z); if (d < 130) all.push({ x: X, z: Z, turn: Math.atan2(p.dx * k, p.dz * k), d }) } } }
  all.sort((a, b) => a.d - b.d); let best: typeof all[number] | null = null; for (const q of all.slice(0, 60)) { const r = wheels(q.x, q.z, 0, q.x, q.z, q.turn, half); if (typeof r !== 'string' && r.push < .02 && r.y < .35) { best = q; break } } return best ?? all[0] ?? null
}
const say = (why: string) => { wheel.why = why; wheel.whyAt = performance.now() }
/** The rules of the road: looked at a few times a second, but the line before a red light in every step. */
function rules(t: number) {
  const W = wheel, s = Math.sin(W.turn), c = Math.cos(W.turn), now_ = performance.now()
  if (now_ > lookAt) {
    lookAt = now_ + 180; lane = laneAt(W.x, W.z, W.y); W.limit = lane ? limit(lane.e.c) : 0; posts = []; for (const q of tiles.values()) if (Math.abs(q.x - W.x) < 420 && Math.abs(q.z - W.z) < 420) for (const p of q.posts) if (Math.hypot(p.x - W.x, p.z - W.z) < 60) posts.push(p)
    const at = lane, n = at && Math.min(at.s, at.e.L - at.s), dot = at ? s * at.dx + c * at.dz : 0, side = at ? at.off * Math.sign(dot) : 0
    if (at && n! > 11 && at.e.w >= 2.4 && Math.abs(dot) > .8 && W.v > 2.5) { if (at.e.one) { wrong = 0; oneway = dot < 0 ? oneway + .2 : 0 } else { oneway = 0; wrong = side < -.9 ? wrong + .2 : Math.max(0, wrong - .4) } } else { wrong = Math.max(0, wrong - .1); oneway = Math.max(0, oneway - .1) }
    fast = W.limit && W.v * 3.6 > W.limit + 8 ? fast + .2 : 0
    if (wrong > 4.5) { wrong = -12; W.broke.push('w') } if (oneway > 3.5) { oneway = -12; W.broke.push('o') } if (fast > 3) { fast = -14; W.broke.push('s') }
  }
  W.red = false; for (const p of posts) { // the same line at which the buses wait (real/moving.ts)
    const a = p.cx - W.x, b = p.cz - W.z, k = a * s + b * c, mine = Math.abs(a * c - b * s) < p.w + 1.2 && -Math.sin(p.face) * s - Math.cos(p.face) * c > .7; const q = signal(p.nx, p.nz, t); if (mine && k > 0 && k < 45 && q < WALK) W.red = true
    const o = kept.find(e => e.p === p); if (o) { if (mine && o.k > 2.9 && k <= 2.9 && W.v > 1 && q > 1.2 && q < WALK - .5) W.broke.push('r'); o.k = mine ? k : 0 } else if (mine && k > 2.9 && k < 50) kept.push({ p, k })
  } if (kept.length > 12) kept = kept.filter(o => posts.includes(o.p))
}
/** Goes on to a time of the city's clock: once a frame, before anything else is drawn. */
export function goes(t: number) {
  const W = wheel; if (W.t < 0 || t < W.t) { W.t = t; return } const dt = get().paused ? 0 : Math.min(.1, t - W.t); W.t = t; if (dt <= 0) return
  const Q = make(W), half = Q.half, free = folk(half); W.people = W.v > .5 ? free < needs(W.v, wet.value) + 1.2 : free < 1.2 && W.gas > 0; const onRoad = !!lane && Math.abs(lane.off) < lane.e.w + .8 || W.y > 1
  const m = Math.max(1, Math.ceil(Math.abs(W.v) * dt / .4)); for (let i = 0; i < m; i++) {
    const x0 = W.x, z0 = W.z, turn0 = W.turn, went = roll(W, W.kind, { gas: W.gas, left: W.left, stop: W.stop, road: onRoad, wet: wet.value, fuel: W.fuel > 0, most: W.v < 0 ? 99 : Math.max(0, within(free, wet.value)) }, dt / m, Q); if (!went) break; const x1 = W.x, z1 = W.z; W.x = x0; W.z = z0
    const r = wheels(x0, z0, W.y, x1, z1, W.turn, half); if (typeof r === 'string') { if (r.length > 9) say(r); hit(W.v); W.turn = turn0; W.v *= -.15; break }
    if (bumps(r.x, r.z, half)) { hit(W.v); W.turn = turn0; W.v *= -.15; break }
    const go = went / (dt / m), lost = r.push > .004 ? Math.max(0, 1 - Math.hypot(r.x - x0, r.z - z0) / went) : 0; if (lost > .25) { hit(W.v * lost); W.v *= 1 - lost * .9 } if (lost > .8) W.turn = turn0; W.x = r.x; W.z = r.z; W.y += (r.y - W.y) * Math.min(1, dt / m * (2 + go * 1.2)); W.went += went; if (W.gas) W.fuel = Math.max(0, W.fuel - drinks(W, went))
  }
  const s = Math.sin(W.turn), c = Math.cos(W.turn), nose = W.y > .25 ? deckAt(W.x + s * 1.5, W.z + c * 1.5, W.y) - deckAt(W.x - s * 1.5, W.z - c * 1.5, W.y) : 0; W.pitch += (-Math.atan2(nose, 3) - W.pitch) * Math.min(1, dt * 6)
  rules(t); foot.x = W.x; foot.z = W.z; foot.y = W.y; foot.speed = 0; foot.turn = W.turn; rolls(ME, W.kind === 'car' ? 'car' : W.kind, W.x, W.y, W.z, W.turn, Math.abs(W.v), half[1] * 2, performance.now() - W.horn < 200, dt);
}
const hit = (v: number) => { const a = Math.abs(v); if (a > 1.6) wheel.hit = Math.max(wheel.hit, a) }
road.own = () => wheel.on ? { id: ME, kind: wheel.kind, x: wheel.x, y: wheel.y, z: wheel.z, turn: wheel.turn, pitch: wheel.pitch, v: Math.abs(wheel.v), tone: wheel.tone, went: wheel.went, driven: true, guest: wheel.guest } satisfies CarNow : null
/** Driving as a ride, so that the camera, the seats and the friends beside him are the same as in everything else one can sit in. */
export function driveRide(_: Layout, seat: Seat): Ride | null {
  if (!wheel.on) return null; const F = fine(wheel.kind, wheel.tone), S = SEATS[wheel.kind], at = WHEEL[wheel.kind]; let lean = 0, last = 0
  return {
    seat, driven: true, seated: true, floor: S.floor, half: F ? make(wheel).half : S.half, away: F ? [6.4, -4.6, 2.5] : [5.5, -4, 2.6], places: [{ id: 'wheel', name: 'Drive', ...at }, ...(wheel.kind === 'scooter' ? S.places.slice(0, 1) : S.places.filter(p => p.id !== 'back'))], partFor: () => 0, step: (x, z) => [x, z],
    pose: t => {
      if (!wheel.on) return null; goes(t); const W = wheel, s = Math.min(1, Math.abs(W.v) / 9), a = S.shake[0] * (1 - s) + S.shake[1] * s, dt = Math.min(.1, Math.max(0, t - last)); last = t
      const want = W.kind === 'scooter' ? -Math.atan(W.bend * W.v * W.v / 9.8) : W.bend * W.v * W.v * .011; lean += (Math.max(-.5, Math.min(.5, want)) - lean) * Math.min(1, dt * 7)
      return { x: W.x, z: W.z, y: W.y + .07 + a * (Math.sin(t * 9.7) * .6 + Math.sin(t * 17.3 + 1) * .4), turn: W.turn, pitch: W.pitch + a * .5 * Math.sin(t * 7.1), roll: lean + a * .7 * Math.sin(t * 5.7 + 2), moving: Math.abs(W.v) }
    },
    news: (): News => ({ title: make(wheel).name, text: '', left: 1e3, next: '', gone: null }),
  }
}
