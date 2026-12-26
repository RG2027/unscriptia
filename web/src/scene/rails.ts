import { now, type Act, type Layout, type Line } from '../net'
import { EDGE } from './bend'

// The railway: the same timetable as on the server (layout.trains), and the shape of the footbridge at every older station.
export const COACHES = 5, DECK = 6.5, LONG = 12, COACH = 20.7
/** The four tracks and the stations of the real map. Loaded when somebody first goes there. */
export type Lines = {
  stations: { id: string; name: string; x: number; half: number; plats: [number, number][][]; bridge: { x: number; z: [number, number]; feet: number[] }; booths: [number, number, number, string][]; name_side: [number, number] }[]
  buses: { at: number; side: number; ref: string; to: string; real: boolean; path: [number, number][]; half: number; halts: number[] }[]
  metro: [number, number][][]; tracks: { x0: number; step: number; z: number[][] }; sidings: [number, number][][]
}
export let lines: Lines | null = null
let asked: Promise<Lines> | null = null
export const loadLines = (l: Layout) => asked ??= fetch(`/city/${l.city.v}/lines.json`).then(r => { if (!r.ok) throw new Error('no lines'); return r.json() }).then(d => (lines = d)).catch(e => { asked = null; throw e })
/** Where a track lies at this x of the real map. Tracks: 0 slow north, 1 slow south, 2 fast north, 3 fast south, from west to east. */
export function trackZ(x: number, track: number) {
  if (!lines) return 0
  const { x0, step, z } = lines.tracks, row = z[track], k = Math.max(0, Math.min(row.length - 1.001, (x0 - x) / step)), i = Math.floor(k); return (row[i] + (row[i + 1] - row[i]) * (k - i)) / 10
}
/** Metres done after `at` of the t seconds that a run of d metres takes. */
function moved(d: number, t: number, pull: number, at: number) {
  const top = (pull * t - Math.sqrt(Math.max(0, (pull * t) ** 2 - 4 * pull * d))) / 2, up = top / pull
  return at <= up ? pull * at * at / 2 : at >= t - up ? d - pull * (t - at) ** 2 / 2 : pull * up * up / 2 + top * (at - up)
}
const RUN = 50
/** The middle of train k of a line at time t: its x on the map and its speed, or null if it is not on its way. */
export function trainAt(l: Layout, line: Line, k: number, t: number) {
  const s = t - line.off - k * l.trains.period, S = line.stops, end = S[S.length - 1], skip = l.trains.gap[0] - l.trains.gap[1]
  let v: number, moving = 0
  if (s < 0) { if (s < -RUN) return null; v = S[0][1] - line.way * .275 * s * s; moving = -.55 * s }
  else if (s > end[3]) { const q = s - end[3]; if (q > RUN) return null; v = end[1] + line.way * .275 * q * q; moving = .55 * q }
  else { let i = 0; while (i < S.length - 1 && S[i + 1][2] <= s) i++; const p = S[i]; if (s <= p[3] || i === S.length - 1) v = p[1]; else { const d = Math.abs(S[i + 1][1] - p[1]), at = (q: number) => moved(d, p[4], p[5], Math.min(p[4], q)); v = p[1] + line.way * at(s - p[3]); moving = (at(s - p[3] + .1) - at(s - p[3])) * 10 } }
  return { x: v > EDGE ? v : v - skip, moving }
}
export type Running = { line: Line; k: number; x: number; moving: number }
/** Every train between two points of the map. */
export function trainsAt(l: Layout, t: number, from: number, to: number) {
  const out: Running[] = []
  for (const line of l.trains.lines) { const T = line.stops[line.stops.length - 1][3] + RUN, P = l.trains.period; for (let k = Math.ceil((t - line.off - T) / P); k <= Math.floor((t - line.off + RUN) / P); k++) { const q = trainAt(l, line, k, t); if (q && q.x > from && q.x < to) out.push({ line, k, ...q }) } }
  return out
}
/** The next trains that stop at a station on one track. */
export function nextTrains(l: Layout, id: string, track: number, n: number, t = now()) {
  const out: { line: Line; at: number }[] = [], P = l.trains.period
  for (const line of l.trains.lines) if (line.track === track) { const s = line.stops.find(q => q[0] === id); if (s) { let k = Math.ceil((t - line.off - s[3]) / P); for (let i = 0; i < n; i++, k++) out.push({ line, at: line.off + k * P + s[2] }) } }
  return out.sort((a, b) => a.at - b.at).slice(0, n)
}
/** Somebody in the doorway of a coach, looking out. */
export function onTrain(l: Layout, act: Act, t: number) {
  const r = act.ride!, line = l.trains.lines.find(q => q.id === r.line), q = line && trainAt(l, line, r.k, Math.min(t, act.until)); if (!q) return null
  const x = q.x + r.off, c = Math.cos(act.face), z = x < EDGE ? trackZ(x, line!.track) : l.trains.tracks[line!.way > 0 ? 0 : 1]
  if (x < EDGE) { // the real line runs across the map at an angle: step out of the door at right angles to the track
    const m = (trackZ(x + 8, line!.track) - trackZ(x - 8, line!.track)) / 16, s = c < 0 ? 1 : -1, n = Math.hypot(m, 1), ox = -m / n * s, oz = s / n
    return { x: x + ox * 1.72, z: z + oz * 1.72, face: Math.atan2(ox, oz), way: line!.way, moving: q.moving }
  }
  return { x, z: z - (c < 0 ? -1 : 1) * 1.42, face: act.face + Math.PI, way: line!.way, moving: q.moving }
}
/** Height of an older station footbridge and its two stairs. x is in area coordinates. */
export function bridgeHeight(x: number, z: number) {
  if (z > -90.8 || z < -100 || x > -1.5 || x < -11.8) return 0
  if (x < -9.4) return DECK
  return Math.abs(z + 92) < 1.1 || Math.abs(z + 98.8) < 1.1 ? DECK * (-1.5 - x) / 7.9 : 0
}
/** True inside the stairs, the footbridge or a platform roof: no place to look through. x is in area coordinates. */
export function stationBlocks(x: number, y: number, z: number) {
  const up = bridgeHeight(x, z); if (up && Math.abs(y - up) < 1) return true
  if (x < -1 || x > 53) return false
  return (Math.abs(z + 98.8) < 1.9 && y > 3.2 && y < 4.2) || (y > 5 && Math.abs(Math.hypot((z + 88.4) / 4.6, (y - 5.3) / 2.45) - 1) < .16)
}
export const inside = (p: [number, number][], x: number, z: number) => { let on = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) on = !on; return on }
export const PLAT = .9, STAIR = 14
/** The floor under somebody at a real station: the platform, the footbridge or one of its stairs. */
export function stationFloor(x: number, z: number) {
  if (!lines) return 0
  const s = lines.stations.find(q => Math.abs(q.x - x) < 420); if (!s) return 0
  const b = s.bridge, lo = Math.min(...b.z), hi = Math.max(...b.z), plat = s.plats.some(p => inside(p, x, z)) ? PLAT : 0
  if (x < b.x + 1.7 && x > b.x - 1.4 && z > lo - 1.7 && z < hi + 1.7) return DECK
  if (x < b.x && x > b.x - STAIR - .6) for (const f of [...b.z, ...b.feet]) if (Math.abs(z - f) < 1.3) { const low = b.z.includes(f) ? 0 : PLAT, k = Math.max(0, Math.min(1, (x - b.x + STAIR - .8) / (STAIR - 2.2))); return low + (DECK - low) * k }
  return plat
}
/** Some lanes of the map pass below a station. Who is under a platform is not seen, instead of sticking out of its floor. */
export const below = (x: number, z: number) => { const s = lines?.stations.find(q => Math.abs(q.x - x) < 240); return !!s && s.plats.some(p => inside(p, x, z)) }
