import type { Layout } from '../net'
import { along, halted, wayOut, type Halted, type Way } from './platform'
import type { Frame } from './rails'

// The day of the dabbawalas, by the clock of the town: lunch boxes are fetched at the doors, sorted at the station, taken to the city by train, brought to the desks before one, and the empty ones go home again. The hours and the way from Borivali over Andheri to Churchgate are those of one real box (docs/PROGRESS.md, Level 88). No three.js here: the tests read this file too.

/** They work on six days of the week, and not on festivals. */
export const works = (day: number, off: boolean) => day !== 0 && !off
/** What they do by bicycle around a station: fetch the full boxes, bring them, take back the empty ones, bring those home. */
export type Round = 'fetch' | 'bring' | 'empty' | 'home'
export type Yard = { area: string; corr: string; reach: number; rounds: [number, number, Round][]; sorts: [number, number][] }
const HOMES = (a: number, b: number): Yard['rounds'] => [[8.5, a, 'fetch'], [b, 18, 'home']]
/** Borivali, Andheri and Churchgate as in the way of that box; Ghatkopar and Dadar are two of the groups that the sources name. */
export const YARDS: Yard[] = [
  { area: 'borivali2', corr: 'W', reach: 2100, rounds: HOMES(10.2, 16.6), sorts: [[9.7, 10.7], [16.1, 16.9]] },
  { area: 'andheri', corr: 'W', reach: 2100, rounds: HOMES(10.4, 16.3), sorts: [[10, 11.6], [15.7, 16.6]] },
  { area: 'ghatkopar', corr: 'C', reach: 1900, rounds: HOMES(10.3, 16.2), sorts: [[9.8, 10.9], [15.6, 16.4]] },
  { area: 'dadarc', corr: 'C', reach: 1500, rounds: [[11.6, 13, 'bring'], [13.6, 14.7, 'empty']], sorts: [[11, 11.9], [14.3, 15.1]] },
  { area: 'churchgate', corr: 'W', reach: 1700, rounds: [[12.35, 13, 'bring'], [13.6, 14.6, 'empty']], sorts: [[12, 12.75], [14.2, 15.2]] },
]
/** Crates on the platforms: at which station, into or out of the trains of which way, and when. */
export type Job = { area: string; corr: string; way: 1 | -1; from: number; to: number; load: boolean }
const job = (area: string, corr: string, way: 1 | -1, load: boolean, from: number, to: number): Job => ({ area, corr, way, load, from, to })
export const JOBS: Job[] = [
  job('borivali2', 'W', 1, true, 10.25, 10.95), job('andheri', 'W', 1, false, 10.5, 11.15), job('andheri', 'W', 1, true, 11.1, 11.8), job('churchgate', 'W', 1, false, 11.9, 12.5), job('ghatkopar', 'C', 1, true, 10.5, 11.2), job('dadarc', 'C', 1, false, 10.8, 11.5),
  job('churchgate', 'W', -1, true, 14.7, 15.4), job('andheri', 'W', -1, false, 15.3, 15.9), job('andheri', 'W', -1, true, 15.7, 16.2), job('borivali2', 'W', -1, false, 15.8, 16.5), job('dadarc', 'C', -1, true, 14.6, 15.3), job('ghatkopar', 'C', -1, false, 15, 15.8),
]
export const during = (hour: number, [a, b]: readonly [number, number, ...unknown[]]) => hour >= a && hour < b
/** The ground where they sort now: the stalls of the street leave it free (street.ts). */
export const ground: { now: [number, number][] } = { now: [] }
/** What the men around a yard do now, or null. */
export const roundOf = (y: Yard, hour: number): Round | null => y.rounds.find(q => during(hour, q))?.[2] ?? null

/** Crates have a coach with room for luggage: the fourth from Churchgate or CSMT, which side ever is the front. */
export const LUGGAGE = 4, luggage = (way: number) => way > 0 ? LUGGAGE - 1 : 12 - LUGGAGE
/** A man with a crate of about forty boxes: on his head, or beside him on the ground. */
export type Bearer = { x: number; y: number; z: number; turn: number; gone: number; walks: boolean; n: number; crate: { x: number; y: number; z: number; turn: number } }
const MEN = 3, ways = new Map<string, Way | null>()
const wayAt = (key: string, make: () => Way | null) => { let q = ways.get(key); if (q === undefined) { if (ways.size > 200) ways.clear(); ways.set(key, q = make()) } return q }
/** Everybody with a crate on the platforms of this station now. */
export function bearers(l: Layout, f: Frame, t: number, hour: (t: number) => number): Bearer[] {
  const out: Bearer[] = []; for (const j of JOBS) { if (j.area !== f.area || f.key[0] !== j.corr || !during(hour(t), [j.from - .2, j.to + .2])) continue
    for (const h of halted(l, f, t, 75)) if (h.line.way === j.way && (h.line.corr ?? 'W') === j.corr && during(hour(h.at), [j.from, j.to]) && (j.load ? !h.last : h.line.stops[0][0] !== f.area)) out.push(...(j.load ? loading : unloading)(f, h, t)) }
  return out
}
const doorsOf = (h: Halted) => h.doors.filter(d => d.coach === luggage(h.line.way)).sort((a, b) => a.at - b.at)
/** They come down with the crate, set it down where the coach will stand, and lift it in: under forty seconds a train, says one source. */
function loading(f: Frame, h: Halted, t: number): Bearer[] {
  if (t > h.until) return []; const D = doorsOf(h), out: Bearer[] = []; for (let i = 0; i < Math.min(MEN, D.length); i++) {
    const d = D[i], [a, b] = f.in(d.x, d.z), way = wayAt(`${f.key} ${h.key} ${h.line.way} ${i}`, () => wayOut(f, a, b, .3 + i * .2, .5, false)); if (!way) continue
    // His spot is two steps from the edge, on the way that he came.
    const spot = along(f, way, 2.6), here = h.at - 26 + i * 4, lift = h.at + 2.5 + i * 1.1, n = i + Math.round(h.at) % 7; if (t < here) { const left = 2.6 + (here - t) * 1.15; if (left > way.L) continue; const p = along(f, way, left); out.push({ ...p, turn: p.turn + Math.PI, gone: way.L - left, walks: true, n, crate: { x: p.x, y: p.y + HEAD, z: p.z, turn: p.turn } }); continue }
    if (t < lift) { const s = Math.sin(spot.turn), c = Math.cos(spot.turn); out.push({ ...spot, turn: spot.turn + Math.PI, gone: 0, walks: false, n, crate: { x: spot.x - c * .95, y: spot.y, z: spot.z + s * .95, turn: spot.turn } }); continue }
    const gone = (t - lift) * 1.1, u = gone / 2.9; if (u > 1) continue; const x = spot.x + (d.x - spot.x) * u, z = spot.z + (d.z - spot.z) * u; out.push({ x, y: spot.y, z, turn: Math.atan2(d.x - spot.x, d.z - spot.z), gone, walks: true, n, crate: { x, y: spot.y + HEAD, z, turn: spot.turn } })
  } return out
}
function unloading(f: Frame, h: Halted, t: number): Bearer[] {
  if (t < h.at) return []; const D = doorsOf(h), out: Bearer[] = []; for (let i = 0; i < Math.min(MEN, D.length); i++) {
    const d = D[i], [a, b] = f.in(d.x, d.z), way = wayAt(`${f.key} ${h.key} ${h.line.way} out ${i}`, () => wayOut(f, a, b, .35 + i * .15, .3)), gone = (t - h.at - 1.5 - i * 1.3) * 1.25; if (!way || gone < 0 || gone > way.L) continue; const p = along(f, way, gone); out.push({ ...p, gone, walks: true, n: i + Math.round(h.at) % 7, crate: { x: p.x, y: p.y + HEAD, z: p.z, turn: p.turn } })
  } return out
}
/** The crate lies so high over his feet. */
export const HEAD = 1.7

// --- by bicycle ---
/** Along his stretch of L metres he rides, and stops at a house every so often. Metres done, whether he stands, and how far he is from his bicycle to the door (0 to 1). */
export const HOUSE = 42, RIDE = 3.1, STOP = 17
export function pedal(u: number, L: number): { d: number; stands: boolean; door: number; walks: boolean } {
  const n = Math.max(1, Math.floor(L / HOUSE)), leg = L / n / RIDE, all = n * (leg + STOP), s = (u - Math.floor(u)) * all, i = Math.floor(s / (leg + STOP)), q = s - i * (leg + STOP), half = L / n / 2
  if (q < leg / 2) return { d: i * L / n + q / leg * 2 * half, stands: false, door: 0, walks: false }; if (q > leg / 2 + STOP) return { d: i * L / n + half + (q - leg / 2 - STOP) / leg * 2 * half, stands: false, door: 0, walks: false }
  const k = (q - leg / 2) / STOP; return { d: i * L / n + half, stands: true, door: k < .3 ? k / .3 : k > .7 ? (1 - k) / .3 : 1, walks: k < .3 || k > .7 }
}
/** Seconds for the whole stretch. */
export const lap = (L: number) => L / RIDE + Math.max(1, Math.floor(L / HOUSE)) * STOP
