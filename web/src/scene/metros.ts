import type { Lines } from './rails'

// The metro as data: whole lines out of the many pieces of the map, and the stations along them.
type P = [number, number]
export type Halt = { id: string; name: string; x: number; z: number; turn: number; line: string; /** Metres along the viaduct next to it, or -1 where it runs below the ground. */ at: number; way: number }
export const METRO_LINE: Record<string, { name: string; color: string }> = { 1: { name: 'Metro line 1', color: '#2d7fb8' }, '2A': { name: 'Metro line 2A', color: '#d99a14' }, 27: { name: 'Metro lines 2A and 7', color: '#c8322a' }, 3: { name: 'Metro line 3', color: '#1f9a94' }, 7: { name: 'Metro line 7', color: '#c8322a' }, '2B': { name: 'Metro line 2B', color: '#d99a14' }, N1: { name: 'Navi Mumbai metro', color: '#d9772b' } }
export const metroLineOf = (id: string) => METRO_LINE[id] ?? { name: 'Metro', color: '#5a6b7a' }
/** The map has no numbers of the lines. A station that everybody knows tells which one it is. Lines 2A and 7 run as one, round by Dahisar. */
const KNOWN: [RegExp, string][] = [[/^(versova|ghatkopar|saki ?naka|chakala|marol naka|azad nagar|asalfa)/i, '1'], [/oshiwara|magathane|aarey|gundavali|pahadi|dahanukarwadi/i, '27'], [/pendhar|kharghar|taloja|belpada/i, 'N1'], [/mandale|deonar|diamond garden/i, '2B']]
export const METRO_V = 13, METRO_REST = 18, METRO_EVERY = 130
/** Seconds between two stops. */
export const metroRide = (d: number) => d / METRO_V + 9
/** The map draws both tracks, some of them twice and in pieces. Here each viaduct is one line, once. */
export function tidy(raw: P[][]): P[][] {
  const S = 10, seen = new Map<string, [number, number, number, number][]>(), runs: P[][] = [], size = (p: P[]) => p.reduce((s, q, i) => i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0)
  raw.map(p => [size(p), p] as const).sort((a, b) => b[0] - a[0]).forEach(([L, p], n) => {
    let run: P[] = [], i = 1, s = 0; const end = () => { if (size(run) > 60) runs.push(run); run = [] }
    for (let d = 0; d <= L; d += S) {
      let q = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); while (d > s + q && i < p.length - 1) { s += q; i++; q = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) } const k = q ? Math.min(1, (d - s) / q) : 0, x = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k, z = p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k, a = Math.floor(x / 20), b = Math.floor(z / 20); let old = false
      for (let u = a - 1; u <= a + 1 && !old; u++) for (let w = b - 1; w <= b + 1 && !old; w++) for (const o of seen.get(u + '_' + w) ?? []) if ((o[2] !== n || d - o[3] > 80) && Math.hypot(o[0] - x, o[1] - z) < 13) { old = true; break }
      if (old) end(); else { run.push([x, z]); const key = a + '_' + b, l = seen.get(key); if (l) l.push([x, z, n, d]); else seen.set(key, [[x, z, n, d]]) }
    } end()
  })
  // Pieces that meet become one.
  for (let again = true; again;) { again = false; out: for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) for (const [a, b] of [[runs[i], runs[j]], [runs[i], [...runs[j]].reverse()], [[...runs[i]].reverse(), runs[j]], [[...runs[i]].reverse(), [...runs[j]].reverse()]]) {
    const e = a[a.length - 1], f = b[0], u = a[a.length - 2], w = b[1]; if (Math.hypot(e[0] - f[0], e[1] - f[1]) > 32) continue; const q = [e[0] - u[0], e[1] - u[1]], r = [w[0] - f[0], w[1] - f[1]]; if ((q[0] * r[0] + q[1] * r[1]) / (Math.hypot(...q) * Math.hypot(...r) || 1) < .8) continue
    runs[i] = [...a, ...b]; runs.splice(j, 1); again = true; break out
  } }
  return runs.filter(r => size(r) > 250).map(thin)
}
/** Leaves out the points of a straight piece. */
function thin(p: P[]): P[] { const out = [p[0]]; let a = 0; for (let i = 2; i < p.length; i++) { const [x, z] = p[a], dx = p[i][0] - x, dz = p[i][1] - z, L = Math.hypot(dx, dz) || 1; let bad = L > 150; for (let j = a + 1; j < i && !bad; j++) bad = Math.abs((p[j][0] - x) * dz - (p[j][1] - z) * dx) / L > .25; if (bad) { out.push(p[i - 1]); a = i - 1 } } out.push(p[p.length - 1]); return out }
/** The points of a line every 25 metres between two places on it. */
export function piece(p: P[], a: number, b: number): P[] { const n = Math.max(1, Math.round(Math.abs(b - a) / 25)), s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return Array.from({ length: n + 1 }, (_, k) => { const d = a + (b - a) * k / n; let i = 1; while (i < s.length - 1 && s[i] < d) i++; const q = Math.max(0, Math.min(1, (d - s[i - 1]) / (s[i] - s[i - 1] || 1))); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * q, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * q] }) }
/** Metres along a line where it comes closest to a point, and how far that is. */
export function onto(p: P[], x: number, z: number) { let s = 0, best = { at: 0, d: 1e9, x: 0, z: 0, turn: 0 }; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], bx = p[i][0] - ax, bz = p[i][1] - az, L = Math.hypot(bx, bz) || 1e-6, k = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / L / L)), d = Math.hypot(x - ax - bx * k, z - az - bz * k); if (d < best.d) best = { at: s + L * k, d, x: ax + bx * k, z: az + bz * k, turn: Math.atan2(bx, bz) }; s += L } return best }
/** The stations in the order of their line, and on which viaduct they stand. */
export function halts(d: Lines, ways: P[][]): Halt[] {
  type Q = NonNullable<Lines['metrostops']>[number]; const out: Halt[] = [], on = new Map<number, Halt[]>(), below = new Map<string, Q[]>()
  for (const q of d.metrostops ?? []) {
    const [raw, x, z, ang, line] = q, name = raw.replace(/ *(\[.*\]|\bL\d+)$/, ''); let way = -1, best = { at: -1, d: 45, x, z, turn: ang }; ways.forEach((w, i) => { const o = onto(w, x, z); if (o.d < best.d) { best = o; way = i } })
    if (way < 0) { if (METRO_LINE[line]) below.set(line, [...(below.get(line) ?? []), q]); continue }
    const l = on.get(way) ?? []; on.set(way, l); if (!l.some(h => Math.abs(h.at - best.at) < 250)) l.push({ id: '', name, x: best.x, z: best.z, turn: best.turn, line, at: best.at, way })
  }
  for (const [way, l] of on) { l.sort((a, b) => a.at - b.at); const line = METRO_LINE[l[0].line] ? l[0].line : KNOWN.find(([r]) => l.some(h => r.test(h.name)))?.[1] ?? 'way' + way; for (const h of l) out.push({ ...h, line, id: `m${line}_${out.length}` }) }
  // Below the ground there is no viaduct to follow: from one end of the line always on to the nearest station.
  for (const [line, all] of below) { let a = all[0]; for (let i = 0; i < 2; i++) a = all.reduce((p, q) => Math.hypot(q[1] - a[1], q[2] - a[2]) > Math.hypot(p[1] - a[1], p[2] - a[2]) ? q : p); const rest = new Set(all); for (let q: Q | undefined = a; q;) { rest.delete(q); const [name, x, z, turn] = q; out.push({ id: `m${line}_${out.length}`, name, x, z, turn, line, at: -1, way: -1 }); let next: Q | undefined; for (const o of rest) if (!next || Math.hypot(o[1] - x, o[2] - z) < Math.hypot(next[1] - x, next[2] - z)) next = o; q = next } }
  return out
}
