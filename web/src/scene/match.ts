import { seeded } from './luck'
import { ARENAS, type Arena } from './real/arenalist'

// Matches in the stadiums, worked out from the clock alone: every visitor sees the same ball, and the server has no work with them. The teams are invented. No three.js here: the tests and the panels read this file too.
export type Side = { name: string; short: string; /** The number of its kit (vehicles.ts) and its colour on the board. */ kit: number; tone: string }
export const SIDES: Side[] = [
  { name: 'Mumbai Monsoon', short: 'MON', kit: 0, tone: '#1f5fae' }, { name: 'Konkan Kites', short: 'KON', kit: 1, tone: '#e07a1f' }, { name: 'Harbour Herons', short: 'HAR', kit: 2, tone: '#1f8a6b' }, { name: 'Sahyadri Leopards', short: 'SAH', kit: 3, tone: '#c9a227' },
  { name: 'Salsette Stars', short: 'SAL', kit: 4, tone: '#a8324a' }, { name: 'Deccan Drums', short: 'DEC', kit: 5, tone: '#6a3f9c' }, { name: 'Creek Flamingos', short: 'CRE', kit: 6, tone: '#e0628a' }, { name: 'Thane Lotus', short: 'THA', kit: 7, tone: '#2f9ab0' },
]
export const BALL = 8, GAP = 5, LEFT = 12, BREAK = 300
/** Hours of the town day at which matches begin in each stadium, and on which days: every day, or every second or third. */
export const PLAN: Record<string, { hours: number[]; every: number; off: number }> = {
  wankhede: { hours: [14, 19], every: 1, off: 0 }, dypatil: { hours: [19], every: 2, off: 1 }, brabourne: { hours: [9.5], every: 1, off: 0 }, thane: { hours: [9, 15], every: 1, off: 0 },
  andheri: { hours: [16.5, 19.5], every: 1, off: 0 }, cooperage: { hours: [16], every: 1, off: 0 }, university: { hours: [17], every: 1, off: 0 }, mumbra: { hours: [16.5], every: 1, off: 0 }, hockey: { hours: [8, 17.5], every: 1, off: 0 },
}
export type Clock = { minute: number; startHour: number }
export type Match = { a: Arena; id: number; at: number; /** When the last ball has been played. */ until: number; home: Side; away: Side; cricket?: Innings[]; steps?: Step[] }
/** One ball of an innings. at: seconds after the start of the match. s: the end at which the striker stands. A and B: at which end each batsman is. way: where it goes, seen from the striker, 0 back over the bowler. */
export type Ball = { at: number; s: 1 | -1; ends: [number, number]; run: number; out: '' | 'bowled' | 'caught'; way: number; far: number; high: number; who: number; total: number; wickets: number; n: number }
export type Innings = { balls: Ball[]; total: number; wickets: number; end: number }
const TAU = Math.PI * 2, smooth = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }, mix = (a: number, b: number, k: number) => a + (b - a) * k
/** From rest to rest as somebody runs: quickly up to speed, and quickly down again. */
const glide = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))), c = .16, v = 1 / (1 - c); return k < c ? v * k * k / 2 / c : k > 1 - c ? 1 - v * (1 - k) ** 2 / 2 / c : v * (k - c / 2) }
/** Where the fielders stand, along the pitch and across it: whatever end is bowled from, somebody is at both places. The bowlers and the keeper come on top. */
export const FIELD: [number, number][] = [[14, 25], [-14, -25], [31, -22], [-31, 22], [9, 55], [-9, -55], [51, 22], [-51, -22]]
/** The edge of the field as a circle that fits into it. */
export const round = (a: Arena) => Math.min(a.long, a.wide) / 2 * .955
export function innings(a: Arena, r: () => number, from: number, target: number, overs: number): Innings {
  const balls: Ball[] = [], R = round(a), scale = Math.min(1, R / 66); let t = from, total = 0, wickets = 0; const ends: [number, number] = [1, -1]
  for (let n = 0; n < overs * 6 && wickets < 10 && total < target; n++) {
    const over = Math.floor(n / 6), s = over % 2 ? -1 : 1, late = n > overs * 6 * .78 ? 1 : 0, q = r(), odds = [.31 - late * .08, .37, .08, .115 + late * .02, .05 + late * .05, .055 + late * .02]; let k = 0, sum = 0; while (k < 5 && (sum += odds[k]) < q) k++
    const run = [0, 1, 2, 4, 6, 0][k], out: Ball['out'] = k === 5 ? (r() < .42 ? 'bowled' : 'caught') : '', spot = Math.floor(r() * 8); let way = r() * TAU, far = 0, high = 0
    if (out === 'caught' || run === 1 || !run && !out && r() < .7) { // to one of them: straight into his hands, or a few steps beside him
      const near = [0, 1, 2, 3], deep = [4, 5, 6, 7], f = FIELD[(run === 1 || out && r() < .6 ? deep : near)[spot % 4]], x = f[0] * scale - s * 8.8 + (out ? 0 : (r() - .5) * 7), z = f[1] * scale + (out ? 0 : (r() - .5) * 7); way = Math.atan2(z, -x * s); far = Math.hypot(x, z) * (out ? 1 : .96); high = out ? 9 + r() * 9 : .4 + r() * 1.4
    } else if (run === 2) { const f = FIELD[4 + spot % 4], w = Math.atan2(f[1], f[0]) + (r() < .5 ? -1 : 1) * (.15 + r() * .05), d = Math.hypot(...f) * scale * .95, x = Math.cos(w) * d - s * 8.8, z = Math.sin(w) * d; way = Math.atan2(z, -x * s); far = Math.hypot(x, z); high = 1 } else if (run === 4) { far = 0; high = r() < .3 ? 5 : .5 } else if (run === 6) { far = 0; high = 17 + r() * 9; way = (r() - .5) * 3.6 } else if (out) { way = 0; far = 0 } else { far = 4 + r() * 6; high = .3 }
    if (run >= 4) { const S = s * 8.8, dx = -Math.cos(way) * s, b = S * dx, c = S * S - R * R; far = -b + Math.sqrt(b * b - c) + (run === 6 ? 9 + r() * 12 : 1.5) } // as far as the rope, or over it
    const land: [number, number] = [s * 8.8 - Math.cos(way) * s * far, Math.sin(way) * far], who = run === 6 ? -1 : FIELD.reduce((p, f, i) => Math.hypot(f[0] * scale - land[0], f[1] * scale - land[1]) < Math.hypot(FIELD[p][0] * scale - land[0], FIELD[p][1] * scale - land[1]) ? i : p, 0)
    total += run; if (out) wickets++; balls.push({ at: t, s, ends: [ends[0], ends[1]], run, out, way, far, high, who: out === 'bowled' || !run && !out && far < 11 ? -2 : who, total, wickets, n: n + 1 }); if (run % 2) { ends[0] = -ends[0]; ends[1] = -ends[1] } t += BALL + (n % 6 === 5 ? GAP : 0) + (out ? LEFT : 0)
  }
  return { balls, total, wickets, end: t }
}

// --- football and hockey ---
/** From one pass to the next: where the ball is, who has it, and how it stands. */
export type Step = { at: number; x: number; z: number; side: 0 | 1; who: number; goal: boolean; kick: boolean; score: [number, number]; /** The ball as the players see it who are far from it: slower. After a goal: how near everybody is to his place for the next kick. */ fx: number; fz: number; back: number }
export const PASS = 2.3
/** Eleven players: along the field, from -1 at one's own goal to 1, and across it. */
const FORM: [number, number][] = [[-.96, 0], [-.62, -.62], [-.68, -.2], [-.68, .2], [-.62, .62], [-.2, -.45], [-.28, .05], [-.2, .5], [.3, -.6], [.42, 0], [.3, .6]]
function game(a: Arena, r: () => number, length: number): Step[] {
  const L = half(a)[0], W = half(a)[1], out: Step[] = [], score: [number, number] = [0, 0]; let x = 0, z = 0, side: 0 | 1 = 0, who = 9, kick = true, run = 0, fx = 0, fz = 0, late = 0; const put = (s: Omit<Step, 'fx' | 'fz' | 'back'>, back = 0) => { if (s.kick) { fx = fz = 0; late = 3 } else if (s.goal) { fx *= .6; fz *= .6 } else { fx += (s.x - fx) * .3; fz += (s.z - fz) * .3 } if (!s.goal && late) back = late-- / 3; out.push({ ...s, fx, fz, back }) }
  for (let t = 0; t < length; t += PASS) {
    put({ at: t, x, z, side, who, goal: false, kick, score: [score[0], score[1]] }); kick = false; const dir = side ? -1 : 1, near = L - x * dir; run++
    if (near < L * .42 && run > 3 && r() < .3) { // a shot: into the net, or into the arms of the keeper
      t += PASS; if (r() < .13) { score[side]++; put({ at: t, x: dir * (L + .9), z: (r() - .5) * 2.6, side, who: -1, goal: true, kick: false, score: [score[0], score[1]] }); for (let i = 0; i < 4; i++) { t += PASS; put({ at: t, x: dir * (L + .7), z: 0, side, who: -1, goal: true, kick: false, score: [score[0], score[1]] }, (i + 1) / 4) } side = side ? 0 : 1; x = z = 0; who = 9; kick = true } else { side = side ? 0 : 1; put({ at: t, x: dir * (L - 1.5), z: (r() - .5) * 4, side, who: 0, goal: false, kick: false, score: [score[0], score[1]] }); who = 2 + Math.floor(r() * 2); [x, z] = stand(who, side, fx, fz, L, W) } run = 0; continue }
    if (r() < .13 && late < 1) { side = side ? 0 : 1; run = 0 } const go = side ? -1 : 1, s = out[out.length - 1]; let best = -1e9; for (let i = 1; i < 11; i++) { if (i === s.who && side === s.side) continue; const [px, pz] = stand(i, side, fx, fz, L, W), d = Math.hypot(px - x, pz - z), w = (px - x) * go * .5 - Math.abs(d - 15) * .9 + r() * 16; if (w > best) { best = w; who = i } } const [px, pz] = stand(who, side, fx, fz, L, W); x = Math.max(-L + 2, Math.min(L - 2, px + (r() - .3) * 5 * go)); z = Math.max(-W + 1, Math.min(W - 1, pz + (r() - .5) * 6))
  }
  return out.filter(s => s.at < length) // what comes after the whistle does not count
}
export const half = (a: Arena): [number, number] => a.sport === 'hockey' ? [45.7, 27.5] : [Math.min(100, a.long * .93) / 2, Math.min(64, a.wide * .9) / 2]
/** Where a player of a side stands when the ball is at x, z. */
export function stand(i: number, side: 0 | 1, x: number, z: number, L: number, W: number): [number, number] { const d = side ? -1 : 1, [u, v] = FORM[i]; if (!i) return [-d * (L - 2.2), Math.max(-3, Math.min(3, z * .15))]; const along = Math.max(-L + 4, Math.min(L - 3, d * u * L * .72 + x * .68)), across = v * d * W * .78 + z * .24; return [along, Math.max(-W + 1.5, Math.min(W - 1.5, across))] }

// --- when, and who ---
const made = new Map<string, Match>()
const HALF = 540, REST = 90
/** The match that begins in a stadium in the hour `h` of the town day `day`. */
function match(l: Clock, a: Arena, i: number, day: number, h: number, k: number): Match {
  const H = l.minute * 60, at = (day * 24 + h - l.startHour) * H, key = i + ' ' + at, had = made.get(key); if (had) return had; if (made.size > 60) made.clear(); const r = seeded(i * 7919 + day * 31 + k * 977 + 5); for (let j = 0; j < 3; j++) r()
  const p = Math.floor(r() * 8), q = (p + 1 + Math.floor(r() * 7)) % 8, m: Match = { a, id: i * 10000 + day * 4 + k, at, until: 0, home: SIDES[p], away: SIDES[q] }
  if (a.sport === 'cricket') { const overs = ['wankhede', 'dypatil'].includes(a.id) ? 20 : 15, one = innings(a, r, 60, 1e9, overs), two = innings(a, r, one.end + BREAK, one.total + 1, overs); m.cricket = [one, two]; m.until = at + two.end } else { m.steps = [...game(a, r, HALF), ...game(a, r, HALF).map(s => ({ ...s, at: s.at + HALF + REST, x: -s.x, z: -s.z, fx: -s.fx, fz: -s.fz }))]; const first = m.steps.filter(s => s.at < HALF).at(-1)!.score; for (const s of m.steps) if (s.at >= HALF + REST) s.score = [s.score[0] + first[0], s.score[1] + first[1]]; m.until = at + 2 * HALF + REST }
  made.set(key, m); return m
}
/** The match in a stadium that is on, or the next one. */
export function fixture(l: Clock, i: number, t: number): Match | null {
  const a = ARENAS[i], p = PLAN[a?.id]; if (!p) return null; const day = Math.floor((t / (l.minute * 60) + l.startHour) / 24); for (let d = day - 1; d <= day + 3; d++) { if (((d + p.off) % p.every + p.every) % p.every) continue; for (const [k, h] of p.hours.entries()) { const m = match(l, a, i, d, h, k); if (t < m.until + 60) return m } } return null
}
/** How full the stands are, 0 to 1: they fill up in the hour before. */
export function full(m: Match | null, t: number, l: Clock) { if (!m) return 0; const H = l.minute * 60, most = m.a.id === 'wankhede' ? .95 : m.a.id === 'dypatil' ? .85 : m.a.id === 'brabourne' ? .6 : m.a.id === 'andheri' ? .7 : .45; return most * Math.min(smooth(m.at - H * 1.1, m.at + 60, t), 1 - smooth(m.until + 10, m.until + 60, t) * .85) }
export type Man = { x: number; z: number; face: number; walk: number; /** Of the pose of a body (moving.ts). */ look: number }
export type Play = { /** The ball: along the pitch, up, across. */ ball: [number, number, number]; men: (Man & { kit: 'home' | 'away' | 'umpire'; bat?: number })[]; /** Seconds since something to cheer about, and how much. */ joy: [number, number]; /** Seconds since the bat or the foot met the ball, and which one it was. */ hit: number; n: number }
const face = (x: number, z: number) => Math.atan2(x, z)
/** From one place to another, at a time between: with steps while he moves. The frame is the pitch: x along, z across. */
function go(a: [number, number], b: [number, number], k: number, x: number, z: number, look = 0): Man { const px = mix(a[0], b[0], k), pz = mix(a[1], b[1], k), far = Math.hypot(b[0] - a[0], b[1] - a[1]), on = k > 0 && k < 1 && far > .3; return { x: px, z: pz, face: on ? face(b[0] - a[0], b[1] - a[1]) : face(x - px, z - pz), walk: on ? Math.min(1, far * .3) : 0, look: on ? 0 : look } }
/** The innings and the ball that is played now. */
export function ballAt(m: Match, t: number): { inn: number; b: Ball; u: number; next: Ball | null } | null { const s = t - m.at; for (let i = 0; i < 2; i++) { const I = m.cricket![i]; if (s < I.balls[0].at || s >= I.end) continue; let lo = 0, hi = I.balls.length - 1; while (lo < hi) { const k = (lo + hi + 1) >> 1; if (I.balls[k].at <= s) lo = k; else hi = k - 1 } return { inn: i, b: I.balls[lo], u: s - I.balls[lo].at, next: I.balls[lo + 1] ?? null } } return null }
/** Everybody on the field and the ball, in the frame of the pitch. */
export function cricket(m: Match, t: number): Play | null {
  const on = ballAt(m, t); if (!on) return null; const { b, u, inn, next } = on, scale = Math.min(1, round(m.a) / 66), s = b.s, S = s * 8.8, land: [number, number] = [S - Math.cos(b.way) * s * b.far, Math.sin(b.way) * b.far], bats = inn ? 'away' : 'home', bowls = inn ? 'home' : 'away', men: Play['men'] = [], F = (i: number): [number, number] => [FIELD[i][0] * scale, FIELD[i][1] * scale], turn = next && next.s !== s, T0 = 1.9, HIT = 2.45, there = HIT + (b.run === 6 ? 3.4 : b.run === 4 ? 2.9 : b.out === 'caught' ? 2.6 : .4 + Math.min(2.4, b.far / 19)), last = (next ? next.at : m.cricket![inn].end) - b.at
  // the ball
  const home: [number, number] = [-s * 20.5, -s], rest: [number, number] = [s * 20.5, s * 12], stop: [number, number] = [-s * 6.4, -s * .9], ran = (v: number) => mix(home[0], stop[0], glide(0, T0 + .7, v)) + s * .3
  let ball: [number, number, number]; const hand: [number, number, number] = [ran(T0), 2.15, -s * .7]
  if (u < T0) ball = [ran(u), 1.1 + 1.05 * smooth(1.5, T0, u), -s * .7]; else if (u < HIT) { const k = (u - T0) / (HIT - T0), at = .74; ball = [mix(hand[0], S + (b.out === 'bowled' ? s * 1.2 * k : 0), k), k < at ? mix(hand[1], .06, (k / at) ** 1.5) : .06 + Math.sin((k - at) / (1 - at) * 1.5) * .6, mix(hand[2], 0, k)] }
  else if (b.out === 'bowled') { const k = Math.min(1, (u - HIT) / .8); ball = [s * mix(10.1, 13, k), .6 * (1 - k) + .05, .3 * k] } else if (b.who === -2) { const k = 1 - (1 - Math.min(1, (u - HIT) / 1.2)) ** 2; ball = u < 4.6 ? [mix(S, land[0], k), .08, mix(0, land[1], k)] : [mix(land[0], -s * 14, smooth(4.6, 5.6, u)), .1 + Math.sin(smooth(4.6, 5.6, u) * Math.PI) * 1.8, land[1] * (1 - smooth(4.6, 5.6, u))] }
  else if (u < there) { const k = (u - HIT) / (there - HIT), e = b.run === 6 || b.out ? k : 1 - (1 - k) ** 1.7, hop = b.high > 3 ? Math.sin(Math.min(1, k * (b.run === 6 ? .93 : 1)) * Math.PI) * b.high : Math.abs(Math.cos(k * 9)) * b.high * (1 - k); ball = [mix(S, land[0], e), .5 * (1 - k) + .08 + hop, mix(0, land[1], e)] }
  else if (b.run >= 4) { const y = b.run === 6 ? Math.max(1.2, Math.sin(.93 * Math.PI) * b.high - (u - there) * 3) : .1; ball = [land[0], y, land[1]] }
  else if (u < there + .7) ball = [land[0], .1 + smooth(there, there + .6, u) * 1.5, land[1]]; else { const k = Math.min(1, (u - there - .7) / 1.3); ball = [mix(land[0], s * 11.4, k), 1.6 + Math.sin(k * Math.PI) * Math.min(7, b.far * .1) - .5 * k, land[1] * (1 - k)] }
  const last_ = b.run >= 4 ? 1.7 : 1.2, home_ = smooth(last - last_, last - .05, u); if (home_ > 0) { const f = turn ? -1 : 1, d = Math.hypot(ball[0] - f * home[0], ball[2] - f * home[1]); ball = [mix(ball[0], f * home[0] + (turn ? -s : s) * .3, home_), mix(ball[1], 1.1, home_) + Math.sin(home_ * Math.PI) * Math.min(9, d * .13), mix(ball[2], turn ? s * .7 : -s * .7, home_)] } // back to the one who bowls next
  // the two with the bats; whoever is out walks off, and the next one comes in
  const dash = b.run === 1 ? glide(HIT + .2, HIT + 3.1, u) : b.run === 2 ? glide(HIT + .1, HIT + 2.6, u) - glide(HIT + 2.7, HIT + 5.2, u) : 0; for (let i = 0; i < 2; i++) { const e = b.ends[i], striker = e === s, x0 = e * 8.7, z0 = striker ? -.55 : 1.35, z1 = next ? (next.ends[i] === next.s ? -.55 : 1.35) : z0, x = x0 - 2 * x0 * dash, moving = dash > .001 && dash < .999, back = b.run === 2 && u > HIT + 2.65; let q: Man = { x, z: mix(z0, z1, b.run === 1 ? dash : glide(last - 2, last - .1, u)), face: moving ? (back ? e : -e) * Math.PI / 2 : striker && u < HIT + 1 ? (s > 0 ? Math.PI : 0) : -e * Math.PI / 2, walk: moving ? 1 : 0, look: moving ? 0 : 5 }
    if (b.out && striker && u > HIT + 1.4) { const k = glide(HIT + 1.4, last - .1, u); q = k < .5 ? go([x0, z0], [x0 + e * 4, Math.min(34, round(m.a) - 6)], k * 2, 0, 0) : go([x0 + e * 4, Math.min(34, round(m.a) - 6)], [x0, z1], (k - .5) * 2, 0, 0, 5); q.walk = Math.min(1, q.walk) } men.push({ ...q, kit: bats, bat: striker && !b.out ? smooth(T0 + .1, HIT + .15, u) - smooth(HIT + .7, HIT + 1.6, u) : 0 }) }
  const cheer = b.out && u > there - .1 && u < last - 2 ? 7 : 0, me: Man = u < T0 + .7 ? go(home, stop, glide(0, T0 + .7, u) * .9999 + .00005, S, 0) : go(stop, turn ? [-rest[0], -rest[1]] : home, glide(b.out ? last - 3.4 : 4.2, last - .1, u), 0, 0, cheer)
  const other = go(rest, turn ? [-home[0], -home[1]] : rest, glide(5.5, last - .1, u), S, 0, cheer); for (const q of s > 0 ? [me, other] : [other, me]) men.push({ ...q, kit: bowls }) // two bowl in turn, each from his own end
  const keep: [number, number] = [s * 19, s * .6]; men.push({ ...(u < HIT || b.out === 'bowled' && u < 5.8 ? go(keep, keep, 0, 0, 0, cheer) : b.out === 'bowled' ? go(keep, turn ? [-s * 19, -s * .6] : keep, glide(5.8, last - .1, u), 0, 0) : u < 5.8 ? go(keep, [s * 11.6, 0], glide(HIT, HIT + 1.8, u), ball[0], ball[2], cheer) : go([s * 11.6, 0], turn ? [-s * 19, -s * .6] : keep, glide(5.8, last - .1, u), 0, 0)), kit: bowls })
  const R = round(m.a) - 1.2; for (let i = 0; i < 8; i++) { const f = F(i); let q: Man; if (i === b.who && u > HIT) { const d = Math.hypot(...land), to: [number, number] = b.run >= 4 && d > R ? [land[0] / d * R, land[1] / d * R] : land; const run_ = Math.hypot(to[0] - f[0], to[1] - f[1]), goal: [number, number] = b.run >= 4 && run_ > 8 ? [f[0] + (to[0] - f[0]) * 8 / run_, f[1] + (to[1] - f[1]) * 8 / run_] : to; q = u < there + 1 ? go(f, goal, glide(HIT + .1, there, u), S, 0, cheer) : go(goal, f, glide(there + 1, last - .1, u), S, 0, cheer) } else q = go(f, f, 0, S, 0, cheer); men.push({ ...q, kit: bowls }) }
  // two umpires: each keeps his end, behind the wicket or out at square leg
  for (const e of [-1, 1]) { const a_: [number, number] = [e * 12.6, -e * .4], b_: [number, number] = [e * 8.8, e * 19], now = e === -s ? a_ : b_, then = turn ? (now === a_ ? b_ : a_) : now, y = go(now, then, glide(4.6, last - .1, u), S, 0); men.push({ ...y, look: y.walk ? 0 : b.run === 6 && e === -s && u > there && u < there + 2 ? 7 : 0, kit: 'umpire' }) }
  const much = b.run === 6 ? 1 : b.out ? .9 : b.run === 4 ? .75 : b.run ? .22 : 0; return { ball, men, joy: [u - (b.out === 'bowled' ? HIT : there - (b.run === 6 ? 1.1 : .3)), much], hit: b.out === 'bowled' ? -1 : u - HIT, n: inn * 200 + b.n }
}
/** The same for a game with two goals. */
export function goals(m: Match, t: number): (Play & { step: Step }) | null {
  const s = t - m.at, S = m.steps!; if (s < 0 || t > m.until || s > HALF && s < HALF + REST) return null; let lo = 0, hi = S.length - 1; while (lo < hi) { const k = (lo + hi + 1) >> 1; if (S[k].at <= s) lo = k; else hi = k - 1 } const a = S[lo], b = S[lo + 1] && S[lo + 1].at - a.at < 9 ? S[lo + 1] : a, u = Math.min(1, (s - a.at) / PASS), [L, W] = half(m.a), flip = s > HALF ? -1 : 1, hold = a.kick ? .55 : .34, k = u < hold ? 0 : 1 - (1 - (u - hold) / (1 - hold)) ** 1.6, long = Math.hypot(b.x - a.x, b.z - a.z), shot = b.goal && !a.goal
  const ball: [number, number, number] = [mix(a.x, b.x, k), .14 + (m.a.sport === 'hockey' ? shot ? Math.sin(k * 1.8) * .7 : 0 : long > 16 || shot ? Math.sin(k * (shot ? 2.3 : Math.PI)) * Math.min(4, long * .12) : 0), mix(a.z, b.z, k)], men: Play['men'] = []
  for (const side of [0, 1] as const) for (let i = 0; i < 11; i++) { const at = (q: Step): [number, number] => { const w = stand(i, side, q.fx * flip, q.fz * flip, L, W), p: [number, number] = [w[0] * flip, w[1] * flip]; if (q.back) { const [h, v] = stand(i, side, 0, 0, L, W), d = (side ? -1 : 1) * flip, mine = i === 9 && (q.kick ? q.side === side : q.side !== side), to: [number, number] = mine ? [-d * .5, 0] : [i && h * (side ? -1 : 1) > -2 ? -d * (2 + Math.abs(h) * .3) : h * flip, v * flip], k = q.back; if (q.side !== side || q.who !== i || q.goal) return [mix(p[0], to[0], k), mix(p[1], to[1], k)]; if (q.kick) return to } if (q.side === side && q.who === i) return [q.x - (side ? -1 : 1) * flip * .45, q.z]; if (q.side !== side && i) { const dx = q.x - p[0], dz = q.z - p[1], d = Math.hypot(dx, dz); if (d < 14) { const c = Math.min(4, Math.max(0, d - 1.6) * .5) * Math.min(1, (14 - d) / 5) / (d || 1); return [p[0] + dx * c, p[1] + dz * c] } } return p }, p = at(a), q = at(b), e = u * u * (3 - 2 * u), v = Math.hypot(q[0] - p[0], q[1] - p[1]) / PASS, x = mix(p[0], q[0], e), z = mix(p[1], q[1], e); const joy = a.goal && a.side === side; men.push({ x, z, face: v > .5 ? face(q[0] - p[0], q[1] - p[1]) : face(ball[0] - x, ball[2] - z), walk: Math.min(1, v * .55), look: joy && i ? 7 : 0, kit: side ? 'away' : 'home' }) }
  men.push({ ...go([a.fx * .8 - 6, a.fz * .7 + 7], [b.fx * .8 - 6, b.fz * .7 + 7], u, ball[0], ball[2]), kit: 'umpire' })
  let g = lo; while (g > 0 && S[g].goal && S[g - 1].goal) g--; return { ball, men, joy: a.goal ? [s - S[g].at, 1] : shot ? [-1, .4] : [99, 0], hit: shot || long > 14 ? s - a.at - hold * PASS : -1, n: lo, step: a }
}
export const play = (m: Match, t: number) => m.cricket ? cricket(m, t) : goals(m, t)
/** What the board says. */
export function score(m: Match, t: number): { title: string; big: string; small: string; now: string } {
  const title = `${m.home.name} v ${m.away.name}`; if (t < m.at) return { title, big: 'v', small: 'Not started yet', now: '' }
  if (m.steps) { const s = t - m.at, S = m.steps, a = S.filter(q => q.at <= s).at(-1) ?? S[0], end = S[S.length - 1].score, q = t > m.until ? end : a.score, minute = s < HALF ? Math.floor(s / HALF * 45) + 1 : Math.min(90, 45 + Math.floor((s - HALF - REST) / HALF * 45) + 1); return { title, big: `${q[0]} - ${q[1]}`, small: t > m.until ? 'Full time' : s > HALF && s < HALF + REST ? 'Half time' : m.a.sport === 'hockey' ? `${s < HALF ? 'First' : 'Second'} half` : `${minute} min`, now: a.goal && t < m.until ? 'GOAL!' : '' } }
  const [one, two] = m.cricket!, on = ballAt(m, t), o = (n: number) => `${Math.floor(n / 6)}.${n % 6}`; if (!on) { const s = t - m.at; if (s < one.balls[0].at) return { title, big: '0/0', small: `${m.home.name} bat first`, now: '' }; if (s < two.balls[0].at) return { title, big: `${one.total}/${one.wickets}`, small: `${m.away.name} need ${one.total + 1} to win`, now: 'Innings break' }; const won = two.total > one.total ? `${m.away.name} won by ${10 - two.wickets} wicket${two.wickets === 9 ? '' : 's'}` : two.total === one.total ? 'A tie' : `${m.home.name} won by ${one.total - two.total} run${one.total - two.total === 1 ? '' : 's'}`; return { title, big: `${two.total}/${two.wickets}`, small: won, now: '' } }
  const { b, u, inn } = on, done = u > 4.6, before = m.cricket![inn].balls[b.n - 2], total = done ? b.total : before?.total ?? 0, w = done ? b.wickets : before?.wickets ?? 0, n = done ? b.n : b.n - 1, side = inn ? m.away : m.home, need = one.total + 1 - total; return { title, big: `${total}/${w}`, small: `${side.name}, ${o(n)} overs${inn && need > 0 ? `, ${need} to win` : ''}`, now: u > 3.4 && u < 7.4 ? b.out ? 'OUT!' : b.run === 6 ? 'SIX!' : b.run === 4 ? 'FOUR!' : '' : '' }
}
