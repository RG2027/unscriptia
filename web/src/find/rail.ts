import type { Layout, Line } from '../net'
import { metroStarts, type Halt } from '../scene/metros.ts'
import type { Corridor, Frame, Station } from '../scene/tracks'

// The railway as a network for finding the way: lines, stations, minutes and changes, made from the timetable of all lines and the stations of the metro.
/** corr: the line, or M and a number for the metro. v: the place on it, as in scene/tracks.ts. The same station is there once for every line that stops. */
export type Stop = { id: string; area: string; name: string; x: number; z: number; corr: string; v: number; gates: [number, number][]; plats: Record<number, number>; halt?: Halt }
/** What the drawn world knows about the shape of the lines. */
export type Shapes = { stations: Station[]; frame: (s: Station) => Frame; corridors: Map<string, Corridor>; lines: Record<string, { name: string; color: string }>; halts: Halt[]; metro: (id: string) => { name: string; color: string }; ride: (metres: number) => number; rest: number; every: number }
/** One service: every `every` seconds from its first stop, the first at `off`. stops: station, seconds to arrive and to leave. row: the line it belongs to. */
export type Train = { id: string; row: string; fast: boolean; /** Slow, Fast, or nothing on lines where all trains stop everywhere. */ kind?: string; to: string; track: number; every: number; off: number; stops: [id: string, arr: number, dep: number][]
  /** All trains of one track that do not run at even times: start, first and last stop, and the name on the front, in a day of `day` seconds. `every` is then the usual time between them. */
  runs?: [start: number, a: number, b: number, name: string][]; day?: number }
export type Net = { stations: Map<string, Stop>; rows: Record<string, { name: string; color: string; ids: string[] }>; trains: Train[]; changes: [string, string, number][] }
/** One ride: from which stop to which, and where one walks before it. */
export type Ride = { train: Train; a: number; b: number; wait: number; walk: number }
export type Trip = { rides: Ride[]; from: string; to: string; time: number; cost: number }

const UP = 60, CHANGE = 75, BOTHER = 170 // from the street to the platform; to another platform; and how little one likes to change
const at = (p: [number, number][], x: number) => { const z: number[] = []; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][0] > x !== p[j][0] > x) z.push(p[i][1] + (p[j][1] - p[i][1]) * (x - p[i][0]) / (p[j][0] - p[i][0])); return z.length > 1 ? [Math.min(...z), Math.max(...z)] : [0, 0] }
/** The numbers of the platforms beside each track, counted from the west: the same as on the boards of the station (scene/real/station.ts). */
function plates(s: Station, f: Frame, corr: string) {
  const out: Record<number, number> = {}; let n = 0
  for (const p of s.plats.map(p => ({ p, mid: p.reduce((a, q) => a + q[1], 0) / p.length })).sort((a, b) => b.mid - a.mid)) { const xs = p.p.map(q => q[0]), x = (Math.min(...xs) + Math.max(...xs)) / 2; at(p.p, x).forEach((z, i) => { for (const t of f.tracks) { const q = f.trackZ(x, t); if (Math.abs(q - z) < 3.6 && (i ? q > z - 1 : q < z + 1)) { n++; if (t.c.id === corr) out[t.t] = n } } }) }
  return out
}
export const stopId = (area: string, corr = 'W') => corr === 'W' ? area : corr + ':' + area
export function network(l: Layout, g: Shapes): Net {
  const stations = new Map<string, Stop>(), rows: Net['rows'] = {}, changes: Net['changes'] = [], trains: Train[] = [], areas = new Map(l.areas.map(a => [a.id, a])), short = (n: string) => n.replace(/ Station$/, '')
  for (const t of l.trains.lines) {
    const corr = t.corr ?? 'W', row = rows[corr] ??= { name: g.lines[corr]?.name ?? corr, color: g.lines[corr]?.color ?? '#555', ids: [] }
    for (const [id, v] of t.stops) { const key = stopId(id, corr), a = areas.get(id); if (stations.has(key) || !a) continue; const s = g.stations.find(q => (q.area ?? q.id) === id), f = s && g.frame(s), c = g.corridors.get(corr), p = c?.at(v, 1); row.ids.push(key); stations.set(key, { id: key, area: id, name: short(a.platform.name), x: p?.x ?? a.x, z: p?.z ?? a.platform.z, corr, v, gates: s && f ? s.bridge.z.map(z => f.out(s.bridge.x - 14, z)) : [[a.x, a.platform.z]], plats: s && f ? plates(s, f, corr) : {} }) }
    if (l.trains.rows) continue
    trains.push({ id: t.id, row: corr, fast: /fast/i.test(t.name), kind: / (Slow|Fast)$/.exec(t.name)?.[1] ?? '', to: t.name.replace(/ (Slow|Fast|Local)$/, ''), track: t.track, every: l.trains.period, off: t.off, stops: t.stops.map(s => [stopId(s[0], corr), s[2], s[3]]) })
  }
  l.trains.rows?.forEach((r, n) => { const own = l.trains.lines.filter(q => q.row === n) as Required<Line>[]; if (own.length) trains.push({ id: 'R' + n, row: r.corr, fast: /Fast$/.test(own[0].name), to: '', track: r.track, every: r.gap, off: 0, day: l.trains.period, runs: own.flatMap(q => q.runs.map(s => [s, q.a, q.b, q.name] as [number, number, number, string])).sort((p, q) => p[0] - q[0]), stops: r.stops.map(s => [stopId(s[0], r.corr), s[2], s[3]]) }) })
  for (const r of Object.values(rows)) r.ids.sort((a, b) => stations.get(b)!.v - stations.get(a)!.v)
  // The metro: its stations are in the order of the line.
  const by = new Map<string, Halt[]>(); for (const h of g.halts) by.set(h.line, [...(by.get(h.line) ?? []), h]); for (const [id, all] of by) {
    if (all.length < 2) continue; const key = 'M' + id, ids = all.map(h => h.id), look = g.metro(id); rows[key] = { ...look, ids }
    all.forEach((h, i) => { const c = Math.cos(h.turn), s = Math.sin(h.turn); stations.set(h.id, { id: h.id, area: h.id, name: h.name, x: h.x, z: h.z, corr: key, v: i, gates: h.way < 0 ? [[h.x, h.z]] : [-1, 1].flatMap(p => [-1, 1].map(q => [h.x + 9.3 * p * c + 25 * q * s, h.z - 9.3 * p * s + 25 * q * c] as [number, number])), plats: {}, halt: h }) })
    for (const way of [1, -1]) { const list = way > 0 ? all : [...all].reverse(), D = l.minute * 1440, starts = D ? metroStarts(id, list[0].name, l.startHour, D) : null; let t = 0; trains.push({ ...(starts ? { day: D, runs: starts.map(s => [s, 0, list.length - 1, list[list.length - 1].name] as [number, number, number, string]) } : {}), id: key + (way > 0 ? 'a' : 'b'), row: key, fast: true, to: list[list.length - 1].name, track: way > 0 ? 0 : 1, every: g.every, off: way > 0 ? 0 : 60, stops: list.map((h, i) => { if (i) t += g.rest + g.ride(Math.hypot(h.x - list[i - 1].x, h.z - list[i - 1].z) * 1.04); return [h.id, t, t + g.rest] }) }) }
  }
  // Where one can change: as the railway says, between the lines of one station, and to the metro next to it.
  const all = [...stations.values()], join = (a: string, b: string, s: number) => { if (a !== b && !changes.some(q => (q[0] === a && q[1] === b) || (q[0] === b && q[1] === a))) changes.push([a, b, s]) }, of = new Map<string, string[]>(); for (const s of all) of.set(s.area, [...(of.get(s.area) ?? []), s.id])
  for (const [a, b, s] of l.trains.changes ?? []) for (const p of of.get(a) ?? []) for (const q of of.get(b) ?? []) if (stations.get(p)!.corr !== stations.get(q)!.corr) join(p, q, s)
  for (const ids of of.values()) for (const p of ids) for (const q of ids) join(p, q, 120)
  for (const a of all) if (a.halt) for (const b of all) if (b.corr !== a.corr) { const d = Math.min(...a.gates.flatMap(p => b.gates.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))); if (d < 480) join(a.id, b.id, Math.round(d * 1.3 / 1.3 + 90)) }
  return { stations, rows, changes, trains }
}
/** Only the trains that go from stop a to stop b, or null if there are none. By night none run for three hours. */
const some = new WeakMap<Train, Map<number, Train | null>>()
export function part(t: Train, a: number, b: number): Train | null {
  if (!t.runs) return t; let m = some.get(t); if (!m) some.set(t, m = new Map()); const key = a * 100 + b, had = m.get(key); if (had !== undefined) return had
  const runs = t.runs.filter(r => a < b && r[1] <= a && r[2] >= b), n = new Map<string, number>(); for (const r of runs) { const to = r[3].replace(/ (Slow|Fast|Local)$/, ''); n.set(to, (n.get(to) ?? 0) + 1) }
  const [p, q] = [...n].sort((x, y) => y[1] - x[1]), out = p ? { ...t, runs, every: t.day! * .86 / runs.length, to: q && q[1] > runs.length / 4 ? `${p[0]} or ${q[0]}` : p[0], kind: / (Slow|Fast)$/.exec(runs[0][3])?.[1] ?? '' } : null; m.set(key, out); return out
}
/** The best way by train, with every change. starts and goals: how many seconds it takes to get to each station and away from it. */
export function plan(net: Net, starts: Map<string, number>, goals: Map<string, number>, most = 5): Trip | null {
  type Mark = { cost: number; time: number; up?: { id: string; ride: Ride } }; const rounds: Map<string, Mark>[] = [new Map([...starts].map(([id, s]) => [id, { cost: s + UP, time: s + UP }]))]
  for (let r = 1; r <= most; r++) {
    const old = rounds[r - 1], now = new Map<string, Mark>()
    for (const t of net.trains) {
      let on: { i: number; m: Mark; from: string; walk: number } | null = null
      t.stops.forEach(([id, arr, dep], i) => {
        const p = on && part(t, on.i, i)
        if (on && p) { const wait = p.every / 2, sec = arr - t.stops[on.i][2], extra = on.walk + wait + sec, cost = on.m.cost + extra + (r > 1 ? BOTHER : 0); if (cost < (now.get(id)?.cost ?? 1e12) && rounds.every(q => cost < (q.get(id)?.cost ?? 1e12))) now.set(id, { cost, time: on.m.time + extra, up: { id: on.from, ride: { train: p, a: on.i, b: i, wait, walk: on.walk } } }) }
        // Come from this station itself, or from another one next to it.
        for (const [from, walk] of [[id, r > 1 ? CHANGE : 0] as const, ...net.changes.flatMap(([a, b, s]) => a === id ? [[b, s] as const] : b === id ? [[a, s] as const] : [])]) { const m = old.get(from); if (m && (!on || m.cost + walk - dep < on.m.cost + on.walk - t.stops[on.i][2])) on = { i, m, from, walk } }
      })
    }
    if (!now.size) break; rounds.push(now)
  }
  let best: { id: string; r: number; cost: number } | null = null; rounds.forEach((q, r) => { if (r) q.forEach((m, id) => { const g = goals.get(id); if (g !== undefined && m.cost + g < (best?.cost ?? 1e12)) best = { id, r, cost: m.cost + g } }) }); if (!best) return null
  const end = best as { id: string; r: number; cost: number }, rides: Ride[] = []; let id = end.id; const m = rounds[end.r].get(id)!; for (let r = end.r; r > 0; r--) { const u = rounds[r].get(id)!.up!; rides.unshift(u.ride); id = u.id }
  return { rides, from: id, to: end.id, time: m.time + UP + goals.get(end.id)!, cost: end.cost }
}
/** Up to so many kilometres, rupees: the second class of the railway, as in server/unscriptia/world/prices.py; metro line 1; and the other lines of the metro. */
const RAIL = [[10, 5], [35, 10], [65, 15], [90, 20], [115, 25], [1e9, 30]], FIRST = [[2, 10], [5, 20], [8, 30], [1e9, 40]], METRO = [[3, 10], [12, 20], [18, 30], [24, 40], [30, 50], [36, 60], [1e9, 70]]
const slab = (table: number[][], km: number) => table.find(q => km <= q[0])![1]
/** The tickets for a way: one for the railway, whatever one changes, and one for each line of the metro. */
export function trainFare(net: Net, trip: Trip) {
  let km = 0, more = 0; for (const r of trip.rides) {
    const row = r.train.row, S = (i: number) => net.stations.get(r.train.stops[i][0])!; let far = 0
    for (let i = r.a; i < r.b; i++) far += row[0] === 'M' ? Math.hypot(S(i).x - S(i + 1).x, S(i).z - S(i + 1).z) * 1.06 / 1000 : Math.abs(S(i).v - S(i + 1).v) * (row === 'W' ? 1.06 : 1) / 1000
    if (row[0] === 'M') more += slab(row === 'M1' ? FIRST : METRO, far); else km += far
  }
  return (km ? slab(RAIL, km) : 0) + more
}
/** Seconds until this train opens its doors at a stop, seen from now. */
export const due = (t: Train, stop: number, now: number) => {
  if (t.runs) { const D = t.day!, from = now - t.stops[stop][2] + 3, d = Math.floor(from / D), s = from - d * D, r = t.runs.find(q => q[0] >= s); return Math.max(0, (r ? d * D + r[0] : (d + 1) * D + t.runs[0][0]) - from) }
   const s = t.off + t.stops[stop][2] - 3, k = Math.ceil((now - s) / t.every); return Math.max(0, s + k * t.every - now) }
