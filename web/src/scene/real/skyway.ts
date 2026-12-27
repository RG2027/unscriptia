import type { Planes } from '../../net'

// Real aircraft between two answers of the server: each one goes on as it was last seen, and who comes in low towards a runway lands on it. What lies between two answers is an estimate. No page here: the tests read this file too.
export type Jet = { id: string; name: string; kind: string; x: number; y: number; z: number; vx: number; vz: number; v: number; climb: number; at: number }
export type Pose = { x: number; y: number; z: number; turn: number; pitch: number; /** It comes in to land, or it has taken off. */ go?: 'in' | 'out'; /** Seconds until the wheels touch the runway. */ left?: number }
type Way = { x: number; z: number; dx: number; dz: number; L: number }
/** For so many seconds after an answer its aircraft fly on. */
export const GOOD = 540
const rad = Math.PI / 180
/** From an answer to places and speeds in metres of the world: north is -x, east is -z. */
export const jets = (air: Planes, place: (lat: number, lon: number) => [number, number]): Jet[] => air.ac.map(([id, name, kind, lat, lon, y, v, track, climb, seen]) => { const [x, z] = place(lat, lon); return { id, name, kind, x, y, z, vx: -Math.cos(track * rad) * v, vz: -Math.sin(track * rad) * v, v, climb, at: air.t - seen } })
/** Every runway in both directions: where it begins, which way it goes, how long it is. */
export const ways = (runways: number[][]): Way[] => runways.flatMap(([a, b, c, d]) => { const L = Math.hypot(c - a, d - b), dx = (c - a) / L, dz = (d - b) / L; return [{ x: a, z: b, dx, dz, L }, { x: c, z: d, dx: -dx, dz: -dz, L }] })
const TOUCH = 320, STOP = 32, SLOW = 14
/** The last 240 metres before the wheels touch: the way down gets flat, and the nose comes up. left: metres still to go. */
const flare = (left: number, slope: number) => left >= 240 ? slope * (left - 120) : slope * left * left / 480
const nose = (left: number, since: number) => since < 0 ? -.05 - .03 * Math.max(0, 1 - left / 240) : Math.min(0, -.08 + since * .02)
/** Where an aircraft is at second t, or null when it has left or stands. */
export function fly(p: Jet, t: number, all: Way[]): Pose | null {
  const s = Math.max(0, t - p.at); if (s > GOOD) return null; const turn = Math.atan2(p.vx, p.vz), ux = p.v ? p.vx / p.v : 0, uz = p.v ? p.vz / p.v : 1
  let best: Way | null = null, near = 1e9, ahead = 0, off = 0
  for (const w of all) { if (ux * w.dx + uz * w.dz < .94) continue; const a = (w.x - p.x) * w.dx + (w.z - p.z) * w.dz, o = (p.x - w.x) * w.dz - (p.z - w.z) * w.dx; if (Math.abs(o) < near) { near = Math.abs(o); best = w; ahead = a; off = o } }
  // It comes in: low, going down, and the runway lies ahead.
  if (best && p.y > 0 && p.climb < -.5 && ahead > -200 && ahead < 22000 && near < 250 + ahead * .09 && p.y < 260 + ahead * .085) {
    const w = best, all_ = ahead + TOUCH, down = all_ / p.v, d = s < down ? p.v * s : (q => all_ + (q < STOP ? p.v * q - (p.v - SLOW) / STOP / 2 * q * q : p.v * STOP - (p.v - SLOW) / 2 * STOP + SLOW * (q - STOP)))(s - down), on = d - ahead
    if (on > w.L - 60 || s > down + STOP + 14) return null; const k = Math.max(0, 1 - d / Math.max(1, Math.max(all_ - 900, all_ * .5))), o = off * k * k * (3 - 2 * k)
    return { x: w.x + w.dx * on + w.dz * o, z: w.z + w.dz * on - w.dx * o, y: d >= all_ ? 0 : all_ < 1200 ? p.y * (1 - d / all_) : flare(all_ - d, p.y / all_) + Math.max(0, 1 - d * 2 / all_) * p.y / all_ * 120, turn: Math.atan2(w.dx, w.dz), pitch: nose(all_ - d, s - down), go: 'in', left: Math.max(0, down - s) }
  }
  // It is on the runway and fast: it takes off.
  if (best && p.y === 0 && near < 80 && ahead < 60 && -ahead < best.L) {
    const w = best, a = 2, up = Math.max(0, (78 - p.v) / a), q = Math.max(0, s - up), d = -ahead + (s < up ? p.v * s + a * s * s / 2 : (p.v * up + a * up * up / 2) + 84 * q), y = q < 25 ? q * q * .22 : 137.5 + (q - 25) * 11
    return { x: w.x + w.dx * d, z: w.z + w.dz * d, y, turn: Math.atan2(w.dx, w.dz), pitch: -Math.min(.2, q * .05), go: 'out' }
  }
  if (p.y === 0) return null
  // Everybody else keeps his way, and nobody comes down on the houses.
  const y = p.y + p.climb * Math.min(s, 150); return { x: p.x + p.vx * s, z: p.z + p.vz * s, y: Math.min(12500, Math.max(Math.min(p.y, 420), y)), turn, pitch: -Math.max(-.08, Math.min(.2, p.v ? p.climb / p.v : 0)) }
}
/** Seconds between two of our own aircraft that land. */
export const EVERY = 150
/** Our own aircraft on the long runway, for the time without news of real ones: every 150 seconds one lands and one leaves, both to the west. r: the runway from its eastern end. The number tells them apart. */
export function modelled(r: number[], t: number): (Pose & { id: string; n: number; v: number })[] {
  const [ax, az, bx, bz] = r, L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, turn = Math.atan2(dx, dz), out: (Pose & { id: string; n: number; v: number })[] = [], now = Math.floor(t / EVERY)
  for (const n of [now + 1, now]) { // it lands
    const s = t - n * EVERY, down = 34, v = 72, stop = 30; if (s < -125 || s >= 110) continue; const run = (q: number) => q < stop ? v * q - (v - 14) / stop / 2 * q * q : v * stop - (v - 14) / 2 * stop + 14 * (q - stop), d = s < down ? 480 - (down - s) * v : 480 + run(Math.min(s, 88) - down) + 20 * Math.max(0, Math.min(1, (s - 88) / 3)); if (d >= L - 60) continue
    const off = Math.max(0, s - 88); out.push({ id: 'in' + n, n, x: ax + dx * d - off * 12, z: az + dz * d - off * 10, y: d >= 480 ? 0 : flare(480 - d, .0524), turn: turn - Math.min(1.45, Math.max(0, s - 86) * .4), pitch: nose(480 - d, s - down), go: 'in', left: Math.max(0, down - s), v: s < down ? v : Math.max(14, v - (v - 14) / stop * (s - down)) })
  }
  for (const n of [now, now - 1]) { // it leaves
    const u = t - n * EVERY - 88, a = 2.1, lift = 76 / a; if (u < -EVERY || u >= 135) continue; if (u < 0) { if (n === now && u > -14) out.push({ id: 'out' + n, n: n + 3, x: ax + dx * 150, z: az + dz * 150, y: 0, turn, pitch: 0, go: 'out', v: 0 }); continue }
    const q = u - lift, d = 150 + (q < 0 ? a * u * u / 2 : 76 * lift / 2 + 84 * q); out.push({ id: 'out' + n, n: n + 3, x: ax + dx * d, z: az + dz * d, y: q < 0 ? 0 : q < 25 ? q * q * .22 : 137.5 + (q - 25) * 11, turn, pitch: -Math.min(.2, Math.max(0, (q + 3) * .05)), go: 'out', v: q < 0 ? a * u : 84 })
  } return out
}
/** Keeps the aircraft of the last answer, and leads each one softly from where it was drawn to where it really is. */
export class Skyway {
  private last = -1; private list: Jet[] = []; private drawn = new Map<string, Pose & { ox: number; oy: number; oz: number; from: number }>(); private all: Way[]; private place: (lat: number, lon: number) => [number, number]
  constructor(runways: number[][], place: (lat: number, lon: number) => [number, number]) { this.all = ways(runways); this.place = place }
  /** Is there a fresh answer? Otherwise the older, drawn traffic of the airport goes on. */
  live(air: Planes | null, t: number) { return !!air && t >= air.t - 60 && t - air.t < GOOD }
  /** All that are drawn now, at any second near this one, without moving them. */
  at(t: number) { return this.list.flatMap(p => { const m = this.drawn.get(p.id), q = m && fly(p, t, this.all); if (!m || !q) return []; const k = Math.exp(-(t - m.from) / 18); return [{ ...q, id: p.id, name: p.name, kind: p.kind, x: q.x + m.ox * k, y: Math.max(0, q.y + m.oy * k), z: q.z + m.oz * k }] }) }
  /** hidden: is this place out of the picture, or too far off to notice that something begins or ends there? */
  update(air: Planes, t: number, hidden: (x: number, y: number, z: number) => boolean) {
    const fresh = air.t !== this.last, first = this.last < 0; const out: (Pose & { id: string; name: string; kind: string })[] = []
    if (fresh) { this.last = air.t; const now = jets(air, this.place), ids = new Set(now.map(p => p.id)); this.list = [...now, ...this.list.filter(p => !ids.has(p.id) && this.drawn.has(p.id))] }
    for (const p of [...this.list]) {
      const q = fly(p, t, this.all), was = this.drawn.get(p.id); if (!q) { this.drawn.delete(p.id); this.list.splice(this.list.indexOf(p), 1); continue }
      if (!was) { if (!first && !hidden(q.x, q.y, q.z)) continue; this.drawn.set(p.id, { ...q, ox: 0, oy: 0, oz: 0, from: t }) }
      else if (fresh) { const d = Math.hypot(was.x - q.x, was.z - q.z); if (d < 6000 || !hidden(was.x, was.y, was.z)) { was.ox = was.x - q.x; was.oy = was.y - q.y; was.oz = was.z - q.z; was.from = t } else was.ox = was.oy = was.oz = 0 }
      const m = this.drawn.get(p.id)!, k = Math.exp(-(t - m.from) / 18); m.x = q.x + m.ox * k; m.y = Math.max(0, q.y + m.oy * k); m.z = q.z + m.oz * k; m.turn = q.turn; m.pitch = q.pitch; out.push({ id: p.id, name: p.name, kind: p.kind, x: m.x, y: m.y, z: m.z, turn: m.turn, pitch: m.pitch })
      if (p.at < air.t - 200 && hidden(m.x, m.y, m.z)) { this.drawn.delete(p.id); this.list.splice(this.list.indexOf(p), 1) } // no longer heard of
    } return out
  }
}
