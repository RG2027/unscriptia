import { grab } from '../files'
import { now, type Act, type Layout, type Line } from '../net'
import { aboard } from './aboard'
import { runFrom, startOf, unpack } from './timetable'
import { halts, served, tidy, type Halt } from './metros'
import { COACH, corridors, DECK, inside, LONG, PLAT, platform, setLines, STAIR, stationsNear, type Corridor, type Frame, type Lines, type Ref } from './tracks'
export * from './tracks'

// The railway: the same timetable as on the server (layout.trains).
let asked: Promise<Lines> | null = null
/** The stations of the metro. */
export let metroHalts: Halt[] = []
export function useLines(d: Lines) { const all = tidy(d.metro); [d.metro, metroHalts] = served(all, halts(d, all)); return setLines(d) }
export const loadLines = (l: Layout) => asked ??= grab(`/city/${l.city.v}/lines.json`).then(r => { if (!r.ok) throw new Error('no lines'); unpack(l); return r.json() }).then(useLines).catch(e => { asked = null; throw e })
/** Metres done after `at` of the t seconds that a run of d metres takes. */
function moved(d: number, t: number, pull: number, at: number) {
  const top = (pull * t - Math.sqrt(Math.max(0, (pull * t) ** 2 - 4 * pull * d))) / 2, up = top / pull
  return at <= up ? pull * at * at / 2 : at >= t - up ? d - pull * (t - at) ** 2 / 2 : pull * up * up / 2 + top * (at - up)
}
const RUN = 50, ROOM = .275 * RUN * RUN + LONG * COACH / 2
/** At the last station the rails end: a train leaves it the way it came. */
const turns = (c: Corridor | undefined, v: number, way: number) => !!c && (way > 0 ? v + ROOM > c.hi : v - ROOM < c.lo)
/** The middle of train k of a line at time t: v on its line and its speed, or null if it is not on its way. */
export function trainAt(l: Layout, line: Line, k: number, t: number) {
  const S = line.stops, first = S[0][2], s = t - startOf(l, line, k), end = S[S.length - 1], c = corridors.get(line.corr ?? 'W')
  // A train that goes on as one of another line, or came as one (railway.py, Branch), is there only while it is this one.
  const same = line.on?.includes(k % (line.runs?.length || 1)), before = same ? line.way > 0 : line.joined && line.way < 0, after = same ? line.way < 0 : line.joined && line.way > 0
  let v: number, moving = 0
  if (s < first) { const q = first - s; if (q > RUN || before) return null; v = S[0][1] - line.way * (turns(c, S[0][1], -line.way) ? -1 : 1) * .275 * q * q; moving = .55 * q }
  else if (s > end[3]) { const q = s - end[3]; if (q > RUN || after) return null; v = end[1] + line.way * (turns(c, end[1], line.way) ? -1 : 1) * .275 * q * q; moving = .55 * q }
  else { let i = 0; while (i < S.length - 1 && S[i + 1][2] <= s) i++; const p = S[i]; if (s <= p[3] || i === S.length - 1) v = p[1]; else { const d = Math.abs(S[i + 1][1] - p[1]), at = (q: number) => moved(d, p[4], p[5], Math.min(p[4], q)); v = p[1] + line.way * at(s - p[3]); moving = (at(s - p[3] + .1) - at(s - p[3])) * 10 } }
  return { v, moving }
}
/** x: the middle of the train on the map. v: the same on its line. */
export type Running = { line: Line; k: number; v: number; x: number; z: number; moving: number; on: Corridor }
function* running(l: Layout, t: number, line: Line) { const S = line.stops, from = t - S[S.length - 1][3] - RUN, to = t - S[0][2] + RUN; for (let k = runFrom(l, line, from); startOf(l, line, k) <= to; k++) { const q = trainAt(l, line, k, t); if (q) yield { line, k, ...q } } }
/** Every train of all lines with a coach less than r metres from a point of the map. */
export function trainsNear(l: Layout, t: number, x: number, z: number, r: number) {
  const out: Running[] = [], R = r + LONG * COACH / 2, close = new Map<string, Corridor>(); for (const c of corridors.values()) if (c.near(x, z).d < r + 30) close.set(c.id, c)
  for (const line of l.trains.lines) { const c = close.get(line.corr ?? 'W'); if (c) for (const q of running(l, t, line)) { const p = c.at(q.v, line.track); if (Math.hypot(p.x - x, p.z - z) < R) out.push({ ...q, x: p.x, z: p.z, on: c }) } }
  return out
}
/** The coach whose middle is d metres ahead of the middle of a train, on its two bogies: so a train bends with the track. */
export function coachAt(tr: Running, d: number) {
  const c = tr.on, w = tr.line.way, a = c.at(c.go(tr.v, (d + 7.2) * w), tr.line.track), b = c.at(c.go(tr.v, (d - 7.2) * w), tr.line.track), L = Math.hypot(a.x - b.x, a.z - b.z)
  return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: (a.y + b.y) / 2, turn: Math.atan2(a.x - b.x, a.z - b.z), pitch: -(a.y - b.y) / 14.4, long: L / 14.4 }
}
/** The next trains that stop at a station on one track. */
export function nextTrains(l: Layout, area: string, { c, t: track }: Ref, n: number, t = now()) {
  const out: { line: Line; at: number }[] = []
  for (const line of l.trains.lines) if (line.track === track && (line.corr ?? 'W') === c.id) { const s = line.stops.find(q => q[0] === area); if (s) { const k = runFrom(l, line, t - s[3]); for (let i = 0; i < n; i++) out.push({ line, at: startOf(l, line, k + i) + s[2] }) } }
  return out.sort((a, b) => a.at - b.at).slice(0, n)
}
/** Seconds since the last train left each track of a station. */
export function lastLeft(l: Layout, f: Frame, t = now()) {
  const out = new Map<string, number>(); for (const line of l.trains.lines) { const s = line.stops.find(q => q[0] === f.area), key = platform(f.area, line.corr ?? 'W', line.track); if (s) { const q = t - s[3] - startOf(l, line, runFrom(l, line, t - s[3] + 1e-6) - 1); out.set(key, Math.min(out.get(key) ?? 1e9, q)) } } return out
}
const DOOR = 6.9, soft = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
/** The coach, 0 at the front, that is d metres ahead of the middle of a train. */
const coachIn = (d: number) => Math.round((LONG - 1) / 2 - d / COACH), own = (id: string, part: number) => { const s = aboard.on?.seat; return s?.kind === 'train' && s.id === id && s.part === part }
/** The door that somebody uses, in metres ahead of the middle of his train. */
const doorOf = (a: number) => Math.max(-18, Math.min(17, Math.round(a / DOOR - .5))) * DOOR + DOOR / 2
/** The coach in which somebody rides, or null. */
export function coachOf(l: Layout, act: Act, t: number) { const r = act.ride, line = r && l.trains.lines.find(q => q.id === r.line), c = line && corridors.get(line.corr ?? 'W'); if (!r || !line || !c || !trainAt(l, line, r.k, t)) return null; const from = (trainAt(l, line, r.k, act.t0) ?? trainAt(l, line, r.k, t))?.v; return from === undefined ? null : coachIn(doorOf(c.between(from, from + r.off)) * line.way) }
/** Somebody in the doorway of a coach, looking out. dx, dz: the way the train goes. */
export function onTrain(l: Layout, act: Act, t: number) {
  const r = act.ride!, line = l.trains.lines.find(q => q.id === r.line), T = Math.min(t, act.until), q = line && trainAt(l, line, r.k, T); if (!line || !q) return null
  const c = corridors.get(line.corr ?? 'W'), f = act.face
  if (!c) return null
  // The door closest to the mark on the platform: one steps over to it, and at the end back to the mark there.
  const from = trainAt(l, line, r.k, act.t0)?.v ?? q.v, a = c.between(from, from + r.off), d = doorOf(a), left = act.until - T, b = left < 1.3 ? c.between(q.v, c.near(act.x, act.z).v) : d
  const inn = own(r.line + ' ' + r.k, coachIn(d * line.way)) ? soft((T - act.t0 - 1) / 1.2) * soft((left - .6) / 1.2) : 0 // for whoever rides along he stands inside, a step behind the edge
  const m = d + inn * .3 + (a - d) * (1 - soft((T - act.t0) / 1.4)) + (Math.abs(b - d) < 9 ? (b - d) * (1 - soft(left / 1.3)) : 0), at = c.at(c.go(q.v, m), line.track), st = c.at(from, line.track), side = Math.sin(f) * st.dz - Math.cos(f) * st.dx > 0 ? -1 : 1, ox = at.dz * side, oz = -at.dx * side
  const w = 1.72 - .62 * inn; return { x: at.x + ox * w, z: at.z + oz * w, y: at.y, face: Math.atan2(ox, oz) + inn * 1.1, dx: at.dx * line.way, dz: at.dz * line.way, moving: q.moving }
}
/** The floor under somebody at a real station: the platform, the footbridge or one of its stairs. */
export function stationFloor(x: number, z: number) {
  let top = 0; for (const f of stationsNear(x, z, 2)) top = Math.max(top, floorIn(f, ...f.in(x, z))); return top
}
function floorIn({ s, y }: Frame, x: number, z: number) {
  const top = DECK + y, b = s.bridge, lo = Math.min(...b.z), hi = Math.max(...b.z), plat = s.plats.some(p => inside(p, x, z)) ? PLAT + y : 0
  if (x < b.x + 1.7 && x > b.x - 1.4 && z > lo - 1.7 && z < hi + 1.7) return top
  if (x < b.x && x > b.x - STAIR - .6) for (const f of [...b.z, ...b.feet]) if (Math.abs(z - f) < 1.3) { const low = b.z.includes(f) ? 0 : PLAT + y, k = Math.max(0, Math.min(1, (x - b.x + STAIR - .8) / (STAIR - 2.2))); return low + (top - low) * k }
  return plat
}
/** Every floor of a station at a point, for somebody who walks there himself: platform, stairs and footbridge lie one above the other. */
export function stationFloors(x: number, z: number) {
  const out: number[] = []; for (const f of stationsNear(x, z, 2)) {
    const [a, c] = f.in(x, z), { s, y } = f, top = DECK + y, b = s.bridge, lo = Math.min(...b.z), hi = Math.max(...b.z); if (s.plats.some(p => inside(p, a, c))) out.push(PLAT + y)
    if (a < b.x + 1.62 && a > b.x - 1.42 && c > lo - 1.6 && c < hi + 1.6) out.push(top)
    if (a < b.x - .5 && a > b.x - STAIR + .7) for (const g of [...b.z, ...b.feet]) if (Math.abs(c - g) < 1.25) { const low = b.z.includes(g) ? 0 : PLAT + y; out.push(low + (top - low) * Math.max(0, Math.min(1, (a - b.x + STAIR - .8) / (STAIR - 2.2)))) }
  } return out
}
/** Does a train run over this point? The height of its rails, or -1. */
export function onRails(x: number, z: number, wide = 1.5) { for (const c of corridors.values()) { const q = c.near(x, z); if (q.d < 60) for (let t = 0; t < c.n; t++) { const p = c.at(q.v, t); if (Math.abs((x - p.x) * p.dz - (z - p.z) * p.dx) < wide && q.v > c.lo - 200) return p.y } } return -1 }
/** Some lanes of the map pass below a station. Who is under a platform is not seen, instead of sticking out of its floor. */
export const below = (x: number, z: number) => stationsNear(x, z, 0).some(f => { const [a, b] = f.in(x, z); return !f.y && f.s.plats.some(p => inside(p, a, b)) })
