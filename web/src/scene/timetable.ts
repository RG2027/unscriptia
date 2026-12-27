import type { Layout, Line } from '../net'

// The timetable as the server sends it: the stops of each track once, and for every line its part of them and its starts in a town day. No page here: the tests read this file too.
/** One track: all its stops with the seconds from the first one, and the seconds between two trains when it is busiest. */
export type Row = { corr: string; way: 1 | -1; track: number; gap: number; stops: Line['stops'] }
/** Gives every line its stops. Doing it twice changes nothing. */
export function unpack(l: Layout): Layout {
  for (const q of l.trains.lines) if (!q.stops && q.row !== undefined) { const r = l.trains.rows![q.row]; q.corr = r.corr; q.way = r.way; q.track = r.track; q.off = 0; q.stops = r.stops.slice(q.a, q.b! + 1) } return l
}
/** The second at which run k passes the first station of its track. Lines without a list of starts run once in every period. */
export function startOf(l: Layout, q: Line, k: number) { const R = q.runs, P = l.trains.period; if (!R) return q.off + k * P; const d = Math.floor(k / R.length); return d * P + R[k - d * R.length] }
/** The first run that starts at `t` or later. */
export function runFrom(l: Layout, q: Line, t: number) {
  const R = q.runs, P = l.trains.period; if (!R) return Math.ceil((t - q.off) / P)
  const d = Math.floor(t / P), s = t - d * P; let lo = 0, hi = R.length; while (lo < hi) { const m = (lo + hi) >> 1; if (R[m] < s) lo = m + 1; else hi = m } return d * R.length + lo
}
