import type { Layout, Line } from '../net'

// The timetable as the server sends it: the stops of each track once, and for every line its part of them and its starts in a town day. No page here: the tests read this file too.
/** One track: all its stops with the seconds from the first one, and the seconds between two trains when it is busiest. */
export type Row = { corr: string; way: 1 | -1; track: number; gap: number; stops: Line['stops']; /** A branch: whose delays its trains have, and the seconds by which they started there earlier. */ whose?: string; ahead?: number }
/** Gives every line its stops. Doing it twice changes nothing. */
export function unpack(l: Layout): Layout {
  for (const q of l.trains.lines) if (!q.stops && q.row !== undefined) { const r = l.trains.rows![q.row]; q.corr = r.corr; q.way = r.way; q.track = r.track; q.whose = r.whose; q.ahead = r.ahead; q.off = 0; q.stops = r.stops.slice(q.a, q.b! + 1) } return l
}
/** Trains that run late in the rain, as the server tells it (railway.py, lateness): the line, since when, how many seconds at most, and until when. `n` counts the changes. */
export type Late = { id: string; corr: string; at: number; most: number; until: number; over?: boolean; gone?: boolean }
export const late = { list: [] as Late[], n: 0, set(list: Late[]) { this.list = list; this.n++ } }
/** How many seconds late the train of a line runs that should have started at second s. */
export function lateBy(q: Line, s: number) { let d = 0; const c = q.whose ?? q.corr ?? 'W', b = s - (q.ahead ?? 0); for (const x of late.list) if (x.corr === c) d += Math.max(0, Math.min(x.most, (b - x.at) * .4, x.most - (b - x.until) * .25)); return d }
/** The second at which run k passes the first station of its track: by the timetable, and as late as the trains run then. Lines without a list of starts run once in every period. */
export function startOf(l: Layout, q: Line, k: number) { const R = q.runs, P = l.trains.period; if (!R) return q.off + k * P; const d = Math.floor(k / R.length); const s = d * P + R[k - d * R.length]; return late.list.length ? s + lateBy(q, s) : s }
/** The first run that starts at `t` or later. */
export function runFrom(l: Layout, q: Line, t: number) {
  if (late.list.length) { const T = t; for (let i = 0; i < 30; i++) { const s = T - lateBy(q, t); if (Math.abs(s - t) < 1e-7) break; t = s } t -= 1e-6 }
  const R = q.runs, P = l.trains.period; if (!R) return Math.ceil((t - q.off) / P)
  const d = Math.floor(t / P), s = t - d * P; let lo = 0, hi = R.length; while (lo < hi) { const m = (lo + hi) >> 1; if (R[m] < s) lo = m + 1; else hi = m } return d * R.length + lo
}
