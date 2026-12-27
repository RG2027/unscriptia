import type { Planes } from '../../net'

// Real aircraft between two answers of the server: each one goes on as it was last seen, and who comes in low towards a runway lands on it. What lies between two answers is an estimate. No page here: the tests read this file too.
export type Jet = { id: string; name: string; kind: string; x: number; y: number; z: number; vx: number; vz: number; v: number; climb: number; at: number }
export type Pose = { x: number; y: number; z: number; turn: number; pitch: number }
type Way = { x: number; z: number; dx: number; dz: number; L: number }
/** For so many seconds after an answer its aircraft fly on. */
export const GOOD = 540
const rad = Math.PI / 180
/** From an answer to places and speeds in metres of the world: north is -x, east is -z. */
export const jets = (air: Planes, place: (lat: number, lon: number) => [number, number]): Jet[] => air.ac.map(([id, name, kind, lat, lon, y, v, track, climb, seen]) => { const [x, z] = place(lat, lon); return { id, name, kind, x, y, z, vx: -Math.cos(track * rad) * v, vz: -Math.sin(track * rad) * v, v, climb, at: air.t - seen } })
/** Every runway in both directions: where it begins, which way it goes, how long it is. */
export const ways = (runways: number[][]): Way[] => runways.flatMap(([a, b, c, d]) => { const L = Math.hypot(c - a, d - b), dx = (c - a) / L, dz = (d - b) / L; return [{ x: a, z: b, dx, dz, L }, { x: c, z: d, dx: -dx, dz: -dz, L }] })
const TOUCH = 320, STOP = 32, SLOW = 14
/** Where an aircraft is at second t, or null when it has left or stands. */
export function fly(p: Jet, t: number, all: Way[]): Pose | null {
  const s = Math.max(0, t - p.at); if (s > GOOD) return null; const turn = Math.atan2(p.vx, p.vz), ux = p.v ? p.vx / p.v : 0, uz = p.v ? p.vz / p.v : 1
  let best: Way | null = null, near = 1e9, ahead = 0, off = 0
  for (const w of all) { if (ux * w.dx + uz * w.dz < .94) continue; const a = (w.x - p.x) * w.dx + (w.z - p.z) * w.dz, o = (p.x - w.x) * w.dz - (p.z - w.z) * w.dx; if (Math.abs(o) < near) { near = Math.abs(o); best = w; ahead = a; off = o } }
  // It comes in: low, going down, and the runway lies ahead.
  if (best && p.y > 0 && p.climb < -.5 && ahead > -200 && ahead < 22000 && near < 250 + ahead * .09 && p.y < 260 + ahead * .085) {
    const w = best, all_ = ahead + TOUCH, down = all_ / p.v, d = s < down ? p.v * s : (q => all_ + (q < STOP ? p.v * q - (p.v - SLOW) / STOP / 2 * q * q : p.v * STOP - (p.v - SLOW) / 2 * STOP + SLOW * (q - STOP)))(s - down), on = d - ahead
    if (on > w.L - 60 || s > down + STOP + 14) return null; const k = Math.max(0, 1 - d / Math.max(1, Math.max(all_ - 900, all_ * .5))), o = off * k * k * (3 - 2 * k)
    return { x: w.x + w.dx * on + w.dz * o, z: w.z + w.dz * on - w.dx * o, y: Math.max(0, p.y * (1 - d / all_)), turn: Math.atan2(w.dx, w.dz), pitch: s < down ? -.05 : Math.max(-.05, Math.min(0, -.05 + (s - down) * .02)) }
  }
  // It is on the runway and fast: it takes off.
  if (best && p.y === 0 && near < 80 && ahead < 60 && -ahead < best.L) {
    const w = best, a = 2, up = Math.max(0, (78 - p.v) / a), q = Math.max(0, s - up), d = -ahead + (s < up ? p.v * s + a * s * s / 2 : (p.v * up + a * up * up / 2) + 84 * q), y = q < 25 ? q * q * .22 : 137 + (q - 25) * 11
    return { x: w.x + w.dx * d, z: w.z + w.dz * d, y, turn: Math.atan2(w.dx, w.dz), pitch: -Math.min(.2, q * .05) }
  }
  if (p.y === 0) return null
  // Everybody else keeps his way, and nobody comes down on the houses.
  const y = p.y + p.climb * Math.min(s, 150); return { x: p.x + p.vx * s, z: p.z + p.vz * s, y: Math.min(12500, Math.max(Math.min(p.y, 420), y)), turn, pitch: -Math.max(-.08, Math.min(.2, p.v ? p.climb / p.v : 0)) }
}
/** Keeps the aircraft of the last answer, and leads each one softly from where it was drawn to where it really is. */
export class Skyway {
  private last = -1; private list: Jet[] = []; private drawn = new Map<string, Pose & { ox: number; oy: number; oz: number; from: number }>(); private all: Way[]; private place: (lat: number, lon: number) => [number, number]
  constructor(runways: number[][], place: (lat: number, lon: number) => [number, number]) { this.all = ways(runways); this.place = place }
  /** Is there a fresh answer? Otherwise the older, drawn traffic of the airport goes on. */
  live(air: Planes | null, t: number) { return !!air && t >= air.t - 60 && t - air.t < GOOD }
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
