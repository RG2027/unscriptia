import { seeded } from './luck'
import { cricket, innings, type Man, type Match } from './match'
import { ARENAS, type Arena } from './real/arenalist'
import { COURTS } from './real/courtdata'
import type { Court } from './real/courts'

// Cricket as Mumbai plays it when nobody has a ticket: children in the lane with a tennis ball and bricks for stumps, and match beside match on the maidans. All pure, from the clock alone; it is drawn in real/maidan.ts.
//
// The rules of the lane: one bat for everybody, a catch with one hand after one bounce is out ("one tip, one hand"), and whoever is out goes to field while the next one bats.

const luck = (n: number) => { const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return s - Math.floor(s) }
const curve = (P: number[], h: number) => { if (h <= P[0]) return P[1]; for (let i = 2; i < P.length; i += 2) if (h <= P[i]) return P[i - 1] + (P[i + 1] - P[i - 1]) * (h - P[i - 2]) / (P[i] - P[i - 2]); return P[P.length - 1] }
const smooth = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }, mix = (a: number, b: number, k: number) => a + (b - a) * k
const free = (day: number) => day === 0 || day === 6
/** The share of the lanes in which children play now, and of those where the older ones play under the street lamps. Before school hardly anybody, after it nearly everywhere, and on Sundays from the morning on. Day 0 is Sunday. */
export const kids = (h: number, day: number) => curve(day === 0 ? [7, 0, 8, .4, 10, .85, 12, .6, 14, .25, 15.5, .5, 17, 1, 19.3, .9, 20.6, .25, 21.2, 0] : day === 6 ? [6.4, 0, 6.9, .1, 7.5, 0, 13.5, 0, 15.5, .5, 17, .95, 19.3, .9, 20.6, .25, 21.2, 0] : [6.4, 0, 6.9, .1, 7.5, 0, 15.6, 0, 16.8, .75, 18, .95, 19.2, .8, 20.3, .2, 21, 0], h)
export const youths = (h: number, day: number) => curve(free(day) ? [6.6, 0, 7.5, .5, 9.5, .3, 11, 0, 20, 0, 21.2, .8, 22.6, .6, 23.4, 0] : [20.2, 0, 21.3, .55, 22.4, .4, 23.2, 0], h)
/** The share of the pitches of a maidan with a match on them: some every day, all of them on a Sunday, none after dark. */
export const maidan = (h: number, day: number) => curve(free(day) ? [6.3, 0, 7.2, .7, 9, 1, 12, .9, 13.5, .75, 15, .95, 17.8, 1, 18.5, .5, 18.9, 0] : [6.3, 0, 7, .4, 9.5, .45, 12, .3, 14.5, .3, 16, .7, 17.8, .9, 18.5, .45, 18.9, 0], h)

// --- the lane ---
export const LAPSE = 9, MEN = 7
/** In the lane: u metres along it, v across it. The one who bats stands at u = 4 and looks along -u. face: 0 looks along u, a quarter turn along v. */
export type Kid = { u: number; v: number; face: number; walk: number; look: number }
export type Lane = { ball: [number, number, number]; kids: Kid[]; /** Which of them bats. */ bat: number; /** How far the bat has come round, 0 to 1. */ swing: number; /** Somebody is out just now. */ out: boolean; hit: boolean; n: number }
type Shot = { kind: 'drive' | 'block' | 'wall' | 'edge' | 'caught' | 'bowled'; u: number; v: number; by: number }
const CYCLE = 60, tables = new Map<number, { shots: Shot[]; outs: number[] }>()
/** What happens ball by ball in the game with this number, over and over: sixty balls. In units of half the width of the lane across it. */
function table(seed: number) {
  const had = tables.get(seed); if (had) return had; if (tables.size > 200) tables.clear(); const r = seeded(seed * 977 + 11), shots: Shot[] = [], outs = [0]; r(); r()
  for (let n = 0; n < CYCLE; n++) { const q = r(), s = r() < .5 ? -1 : 1; let shot: Shot; if (q < .32) shot = { kind: 'drive', u: -9 - r() * 6, v: (r() - .5) * 1.3, by: 3 }; else if (q < .5) shot = { kind: 'block', u: 1.6 - r() * 2.4, v: (r() - .5) * .9, by: r() < .5 ? 5 : 4 }; else if (q < .7) shot = { kind: 'wall', u: -4 + r() * 4, v: s, by: s > 0 ? 4 : 5 }; else if (q < .83) shot = { kind: 'edge', u: 8 + r() * 3, v: (r() - .5) * 1.2, by: 2 }; else if (q < .92) shot = { kind: 'caught', u: r() < .5 ? -1.8 : -11, v: 0, by: 0 }; else shot = { kind: 'bowled', u: 5.4, v: .1, by: 2 }
    if (shot.kind === 'caught') { shot.by = shot.u > -5 ? 4 : 3; shot.v = shot.by === 4 ? .6 : -.1 } shots.push(shot); outs.push(outs[n] + (shot.kind === 'caught' || shot.kind === 'bowled' ? 1 : 0)) } const made = { shots, outs }; tables.set(seed, made); return made
}
/** The places: 0 bats, 1 bowls, 2 keeps, 3 far behind the bowler, 4 and 5 at the sides, 6 waits for his turn. Whoever is out goes one on in this order. */
const TURN = [6, 0, 2, 5, 4, 3, 1], AT = (i: number, R: number): [number, number] => ([[4, -.35], [-7.6, .25], [6.7, .15], [-12.4, -.35 * R], [-1.4, .86 * R], [1.6, -.9 * R], [6.2, -.96 * R]] as [number, number][])[i]
const go = (a: [number, number], b: [number, number], k: number): Kid => { const far = Math.hypot(b[0] - a[0], b[1] - a[1]), on = k > 0 && k < 1 && far > .25; return { u: mix(a[0], b[0], k), v: mix(a[1], b[1], k), face: Math.atan2(b[1] - a[1], b[0] - a[0]), walk: on ? 1 : 0, look: 0 } }
/** The game with this number at a time t. R: half the width that they have. */
export function lane(seed: number, t: number, R: number): Lane {
  const n = Math.floor(t / LAPSE), w = t - n * LAPSE, { shots, outs } = table(seed), m = ((n % CYCLE) + CYCLE) % CYCLE, turns = Math.floor(n / CYCLE) * outs[CYCLE] + outs[m], s = shots[m], out = s.kind === 'caught' || s.kind === 'bowled', V = s.v * (s.kind === 'wall' ? R : Math.max(.6, R - .3)), LET = 1.35, HIT = 1.95, END = HIT + (s.kind === 'drive' ? 1.7 : s.kind === 'caught' ? s.u < -5 ? 1.5 : 1.05 : s.kind === 'bowled' ? .35 : 1)
  const spot: [number, number] = s.kind === 'wall' ? [s.u - 1.2, V * .45] : [s.u, V], role = (k: number, more = 0) => TURN[(((k + turns + more) % MEN) + MEN) % MEN]
  // the ball
  let ball: Lane['ball']; const hand: Lane['ball'] = [-3.9, 1.5, .1], bowler = AT(1, R)
  if (w < LET) { const k = smooth(.2, LET, w); ball = [mix(bowler[0], -4, k) + .1, mix(.85, 1.5, smooth(1, LET, w)), .1 + .15 * (1 - k)] } else if (w < HIT) { const k = (w - LET) / (HIT - LET); ball = [mix(hand[0], s.kind === 'bowled' ? 4.05 : 3.7, k), k < .7 ? mix(1.5, .06, (k / .7) ** 1.6) : .06 + Math.sin((k - .7) / .3 * 1.4) * .5, mix(.1, 0, k)] }
  else if (s.kind === 'wall' && w < END) { const k = (w - HIT) / (END - HIT); ball = k < .5 ? [mix(3.7, s.u, k * 2), mix(.5, .9, k * 2), V * k * 2] : [mix(s.u, spot[0], k * 2 - 1), .06 + .84 * (1 - (k * 2 - 1)) ** 2, mix(V, spot[1], k * 2 - 1)] }
  else if (w < END) { const k = (w - HIT) / (END - HIT), e = s.kind === 'caught' ? k : 1 - (1 - k) ** 1.7, y = s.kind === 'caught' ? k < .62 ? Math.abs(Math.sin(k / .62 * Math.PI)) * 1.5 * (1 - k * .4) + .06 : .06 + Math.sin((k - .62) / .38 * Math.PI * .62) * 1.25 : s.kind === 'bowled' ? .5 * (1 - k) + .05 : Math.abs(Math.cos(k * 8)) * .55 * (1 - k) + .06; ball = [mix(3.7, spot[0], e), y, mix(0, spot[1], e)] }
  else ball = [spot[0], s.kind === 'caught' ? 1.25 : mix(.06, .9, smooth(END + .3, END + .9, w)), spot[1]]
  const back = smooth(out ? 5.6 : END + 1.1, out ? 6.8 : END + 2.3, w); if (back > 0) ball = [mix(ball[0], bowler[0] + .1, back), mix(ball[1], .85, back) + Math.sin(back * Math.PI) * 1.7, mix(ball[2], .25, back)]
  // the children
  const run = smooth(.2, LET, w), kids: Kid[] = []; let bat = 0; for (let k = 0; k < MEN; k++) {
    const r = role(k), a = AT(r, R), b = out ? AT(role(k, 1), R) : a; let q: Kid; const look = (x: number, z: number): number => Math.atan2(z - q.v, x - q.u); if (r === 0) bat = k
    const reach: [number, number] = r === 1 ? [-3.9, -.1] : r === s.by && s.kind !== 'bowled' ? spot : a, from = r === 1 ? .2 : HIT + .05, to = r === 1 ? LET : Math.max(END, HIT + Math.hypot(reach[0] - a[0], reach[1] - a[1]) / 3.4), off = out ? 5.2 : Math.max(to + .5, END + 1.2), gone = LAPSE - .1
    if (w < to) q = go(a, reach, r === 1 ? run : smooth(from, to, w)); else q = go(reach, b, smooth(off, gone, w)); if (!q.walk) { q.face = r === 0 || r === 2 ? Math.PI : w < HIT ? look(4, 0) : look(ball[0], ball[2]); if (r === 0 && w < off) q.look = 5 }
    if (out && w > END + .1 && w < 5.2 && r !== 0 && r !== 6) q.look = 7; if (r === 6 && !q.walk && w > HIT && w < 4.4 && s.kind === 'drive') q.look = 6; kids.push(q) }
  return { ball, kids, bat, swing: s.kind === 'bowled' ? smooth(HIT - .1, HIT + .2, w) * (1 - smooth(HIT + .3, HIT + .9, w)) : smooth(LET + .25, HIT + .12, w) * (1 - smooth(HIT + .35, HIT + .9, w)), out: out && w > END, hit: s.kind !== 'bowled' && w >= HIT, n }
}

// --- the maidan ---
/** Every cricket pitch of the map but those in a stadium, which has its own matches (arena.ts). */
export const FIELDS: { x: number; z: number; turn: number; most: number; seed: number }[] = Object.entries(COURTS).flatMap(([key, list]) => { const [i, j] = key.split('_').map(Number); return (list as Court[]).flatMap(q => { const x = i * 500 + 250 + q[1], z = j * 500 + 250 + q[2]; return q[0] !== 'c' || q[6] > 1 || Math.min(q[4], q[5]) < 11 || ARENAS.some(a => a.sport === 'cricket' && Math.hypot(a.x - x, a.z - z) < 60) ? [] : [{ x, z, turn: q[3], most: Math.min(62, Math.max(30, Math.min(q[4], q[5]) / 2 - 1.5)), seed: Math.abs(Math.round(x * 3 + z * 7)) % 9973 }] }) })
/** A field: its middle, which way the pitch lies, and the metres to its edge. white: a match of a club, in whites and with pads; everybody else comes in coloured shirts and plays with a taped tennis ball. */
export type Field = { x: number; z: number; turn: number; r: number; seed: number; white: boolean }
/** A match and the rest after it, the walk to the shade, and the pause between the two innings, in seconds. */
export const SLOT = 1300, WALK = 24, REST = 45, OVERS = 8
export const SEATED = 7
const made = new Map<string, Match>()
/** The match on this field at a time t. Always the same for everybody. */
export function matchOn(f: Field, t: number): Match {
  const off = (f.seed * 173) % SLOT, k = Math.floor((t + off) / SLOT), key = f.seed + ' ' + k, had = made.get(key); if (had) return had; if (made.size > 60) made.clear(); const r = seeded(f.seed * 131 + k * 977 + 3); r(); r()
  const a: Arena = { id: 'maidan', name: '', sport: 'cricket', x: f.x, z: f.z, turn: f.turn, long: f.r * 2 / .955, wide: f.r * 2 / .955, field: [], stands: [] } as unknown as Arena, one = innings(a, r, WALK + 4, 1e9, OVERS), two = innings(a, r, one.end + REST, one.total + 1, OVERS), p = Math.floor(luck(f.seed + 3) * 8), side = (kit: number) => ({ name: '', short: '', kit, tone: '' })
  const m: Match = { a, id: 900000 + (f.seed % 9000) * 100 + ((k % 50) + 50) % 50, at: k * SLOT - off, until: 0, home: side(f.white ? 9 : p), away: side(f.white ? 9 : (p + 1 + Math.floor(luck(f.seed + 7) * 7)) % 8), cricket: [one, two] }; m.until = m.at + two.end; made.set(key, m); return m
}
/** The numbers of the shirts of both sides (vehicles.ts). */
export const kits = (f: Field, t: number) => { const m = matchOn(f, t); return { home: m.home.kit, away: m.away.kit } }
/** Where the ones who do not play sit: at the edge, in a row. Along the pitch and across it. */
export const seat = (j: number, r: number): [number, number] => [(j - 7) * 1.05 + (luck(j) - .5) * .4, r + 2.6 + luck(j + 9) * .9 + (j % 3 === 2 ? 1 : 0)]
export type Player = Man & { kit: 'home' | 'away' | 'umpire'; bat?: number; sits: boolean; j: number }
/** Everybody on the field and beside it: 0 and 1 bat, 2 and 3 bowl, 4 keeps, 5 to 12 field, 13 and 14 are the umpires, and from 15 on the rest of the side that bats. */
export function on(f: Field, t: number): { ball: [number, number, number] | null; men: Player[]; hit: number; n: number } {
  const m = matchOn(f, t), [one, two] = m.cricket!, s = t - m.at, starts = [one.balls[0].at, two.balls[0].at], ends = [one.end, two.end], men: Player[] = [], sits = (j: number, kit: Player['kit']) => { const [x, z] = seat(j, f.r); men.push({ x, z, face: -Math.PI + (luck(j + 4) - .5) * .8, walk: 0, look: j % 4 === 3 ? 0 : 8, kit, sits: true, j }) }
  const i = s < ends[0] + REST / 2 ? 0 : 1, playing = s >= starts[i] && s < ends[i], bats = i ? 'away' : 'home'
  if (playing) { const p = cricket(m, t)!; p.men.forEach((q, j) => men.push({ ...q, sits: false, j })); for (let j = 0; j < SEATED; j++) sits(15 + j - 8, bats); return { ball: p.ball, men: men.map((q, k) => ({ ...q, j: k })), hit: p.hit, n: p.n } }
  // on the way out into the field, or back to the shade
  const into = s < starts[i], k = into ? smooth(starts[i] - WALK, starts[i] - .2, s) : 1 - smooth(ends[i], ends[i] + WALK, s), there = cricket(m, m.at + (into ? starts[i] + .001 : ends[i] - .001))!
  there.men.forEach((q, j) => { const [x, z] = seat(j < 7 ? j : j + 7, f.r), on = k > 0 && k < 1, w = Math.atan2((q.x - x) * (into ? 1 : -1), (q.z - z) * (into ? 1 : -1)); men.push(k === 0 ? { x, z, face: -Math.PI + (luck(j + 4) - .5) * .8, walk: 0, look: j % 4 === 3 ? 0 : 8, kit: q.kit, sits: true, j } : { x: mix(x, q.x, k), z: mix(z, q.z, k), face: on ? w : q.face, walk: on ? 1 : 0, look: 0, kit: q.kit, bat: q.bat, sits: false, j }) }); for (let j = 0; j < SEATED; j++) sits(15 + j - 8, bats)
  return { ball: null, men: men.map((q, k) => ({ ...q, j: k })), hit: -1, n: -1 }
}
/** Where they play in a lane now, for what stands at the kerb (street.ts). */
export const pitch: { now: [number, number][] } = { now: [] }
export { luck }
