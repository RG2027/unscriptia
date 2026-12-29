import { LINK } from './linkdata'
import { who } from './evening'

// Marine Drive and the Sea Link by the clock. On the wall of Marine Drive people sit in twos and threes and look at the sea: a few in the early morning beside walkers and runners, nearly nobody in the heat, and hundreds when the sun goes down, until late. Over the Sea Link goes a stream of cars and taxis, about 32,000 a day as counted; whatever has two or three wheels may not use it. Everything follows from the time, so nobody is stored and all see the same. Small, and without three.js: the tests read this file too.
const luck = (n: number) => { const s = Math.sin(n * 12.9898 + 7.7) * 43758.5453; return s - Math.floor(s) }, up = (h: number, a: number, w: number) => Math.exp(-(((h - a) / w) ** 2)), LONG = 376
/** How full the wall is, 0 to 1. Weekends are fuller. */
export function seated(h: number, day: number) { const k = h < 4 ? h + 24 : h; return Math.min(1, (.035 + .2 * up(k, 7, 1.1) + .93 * up(k, 18.7, 1.5) + .7 * up(k, 21.2, 1.9) + .16 * up(k, 24.6, 1.6)) * (day === 0 || day === 6 ? 1.1 : .76)) }
/** How many are on their feet: early in the morning before the heat, and again towards the evening. */
export function strolling(h: number, day: number) { return Math.min(1, .05 + .95 * up(h, 6.9, 1.15) + .8 * up(h, 18.4, 1.9) + .35 * up(h, 21.6, 1.6)) * (day === 0 ? 1.05 : 1) }
/** Somebody at Marine Drive: metres along the piece of wall, metres to the sea side of its edge, which way (0 looks at the sea), who, and how fast he goes. */
export type One = { a: number; b: number; turn: number; id: number; sits: boolean; pace: number; /** With the kettle of tea. */ tea?: true }
export function wall(piece: number, h: number, day: number, t: number, dry = 1): One[] {
  const out: One[] = [], much = seated(h, day) * dry
  for (let i = 0; i < 156; i++) { // a seat every 2.4 m; whoever sits there changes after a while, not all at once
    const j = piece * 211 + i, w = j * 17 + Math.floor(t / 420 + luck(j)) * 5; if (luck(w) > much * .92) continue; const q = luck(w + 1), n = q < .2 ? 1 : q < .7 ? 2 : q < .88 ? 3 : 4, a = -LONG / 2 + 1.2 + i * 2.4, back = luck(w + 2) < .1 ? Math.PI : 0, close = n === 2 ? .46 : .54
    for (let k = 0; k < n; k++) out.push({ a: a + (k - (n - 1) / 2) * close + (luck(w + 3) - .5) * .2, b: .1, turn: back + (n > 1 ? (k < n / 2 ? 1 : -1) * .22 : 0) + (luck(w + 4 + k) - .5) * .3, id: who(w * 3 + k * (n === 2 ? 1 : 7) + (n === 2 && k ? 40 : 0), n === 2 && luck(w + 5) < .7 ? k ? 'woman' : 'man' : 'any'), sits: true, pace: 0 }) }
  const feet = Math.round(20 * strolling(h, day) * dry), early = h > 4.5 && h < 10
  for (let i = 0; i < feet; i++) { const j = piece * 97 + i * 13, runs = luck(j) < (early ? .45 : .1), v = runs ? 2.5 + luck(j + 1) * .7 : .95 + luck(j + 1) * .4, d = i % 2 ? 1 : -1, a = (((luck(j + 2) * LONG + d * v * t) % LONG) + LONG) % LONG - LONG / 2; out.push({ a, b: -2.2 - (d > 0 ? 0 : 2.1) - luck(j + 3) * 1.5, turn: d * Math.PI / 2, id: who(j + 500), sits: false, pace: v }) }
  if (dry > .6 && (h > 16.5 || h < 1 || h > 5.5 && h < 9)) { const v = .7, a = ((piece * 131 + v * t) % (LONG * 2) + LONG * 2) % (LONG * 2), on = a < LONG; out.push({ a: (on ? a : LONG * 2 - a) - LONG / 2, b: -1.35, turn: on ? Math.PI / 2 : -Math.PI / 2, id: who(piece * 7 + 61, 'man'), sits: false, pace: v, tea: true }) }
  return out
}
// --- the Sea Link ---
type Way = { x: number[]; z: number[]; y: number[]; w: number[]; s: number[]; L: number }
export const WAYS: Way[] = LINK.map(q => { const o: Way = { x: [], z: [], y: [], w: [], s: [], L: 0 }; for (let i = 0; i < q.length; i += 4) { if (i) o.L += Math.hypot(q[i] - q[i - 4], q[i + 1] - q[i - 3]); o.x.push(q[i]); o.z.push(q[i + 1]); o.y.push(q[i + 2]); o.w.push(q[i + 3]); o.s.push(o.L) } return o })
/** Where one is after s metres, `off` metres to the right of the middle. */
export function on(W: Way, s: number, off = 0) {
  let i = 1, j = W.s.length - 1; while (i < j) { const m = (i + j) >> 1; if (W.s[m] < s) i = m + 1; else j = m } const k = Math.max(0, Math.min(1, (s - W.s[i - 1]) / (W.s[i] - W.s[i - 1] || 1))), mix = (l: number[]) => l[i - 1] + (l[i] - l[i - 1]) * k, dx = W.x[i] - W.x[i - 1], dz = W.z[i] - W.z[i - 1], L = Math.hypot(dx, dz) || 1
  // near a corner the direction goes over into the next one, so that no car jerks
  let ux = dx / L, uz = dz / L; const e = Math.min(9, L / 2), rest = W.s[i] - s, gone = s - W.s[i - 1], n = rest < e && i < W.s.length - 1 ? i + 1 : gone < e && i > 1 ? i - 1 : 0; if (n) { const nx = W.x[n] - W.x[n - 1], nz = W.z[n] - W.z[n - 1], l = Math.hypot(nx, nz) || 1, q = .5 * (1 - Math.min(rest, gone) / e); ux += (nx / l - ux) * q; uz += (nz / l - uz) * q; const m = Math.hypot(ux, uz) || 1; ux /= m; uz /= m }
  return { x: mix(W.x) - uz * off, z: mix(W.z) + ux * off, y: mix(W.y), w: mix(W.w), turn: Math.atan2(ux, uz), pitch: -Math.atan2(W.y[i] - W.y[i - 1], L) }
}
/** The share of its places on the road that are taken: rush hours, and late drives at the weekend. */
export function flow(h: number, day: number) { const free = day === 0 || day === 6; return .03 + (free ? .1 : .28) * up(h, 9.8, 1.7) + .15 * up(h, 14, 3.2) + (free ? .33 : .31) * up(h, 19.2, 2) + (free ? .17 : .08) * up(h, 22.8, 1.6) }
export const GAP = 62, LANES = [17.2, 18.9, 20.6, 22]
export type Ride = { x: number; z: number; y: number; turn: number; pitch: number; tone: number; taxi: boolean; s: number; lane: number; way: number }
/** Every car on the bridge that is nearer than `reach` to x, z. The slow lane is on the left. */
export function rides(t: number, h: number, day: number, x: number, z: number, reach: number): Ride[] {
  const out: Ride[] = [], much = flow(h, day); WAYS.forEach((W, way) => LANES.forEach((v, lane) => { const at = v * t, first = Math.ceil(-at / GAP), last = Math.floor((W.L - at) / GAP); for (let n = first; n <= last; n++) { const j = (((n % 90001) + 90001) % 90001) * 8 + way * 4 + lane, l = luck(j); if (l > much) continue; const s = n * GAP + at + (luck(j + .5) - .5) * 30; if (s < 0 || s > W.L) continue; const p = on(W, s); if (Math.hypot(p.x - x, p.z - z) > reach) continue; const wide = Math.min(3.4, (p.w - 1.6) / 4), q = on(W, s, (lane - 1.5) * wide), k = luck(j + .25); out.push({ ...q, tone: Math.floor(k * 5), taxi: k > .8, s, lane, way }) } })); return out
}
/** Does this place lie on the bridge or on what leads to it? The common traffic of the streets, with its rickshaws, keeps off. */
export function linkAt(x: number, z: number) { if (x > -15200 || x < -20100 || z < -1100 || z > 1700) return false; return WAYS.some(W => { for (let i = 1; i < W.x.length; i++) { const dx = W.x[i] - W.x[i - 1], dz = W.z[i] - W.z[i - 1], k = Math.max(0, Math.min(1, ((x - W.x[i - 1]) * dx + (z - W.z[i - 1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - W.x[i - 1] - dx * k, z - W.z[i - 1] - dz * k) < 1.6) return true } return false }) }
