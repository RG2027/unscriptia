import type { Way } from './graph'

// The way in words: turns, streets and what stands at the corner. Plain functions for the page and the tests.
export type Step = { icon: 'start' | 'left' | 'right' | 'on' | 'back' | 'stairs' | 'train' | 'wait' | 'end'; text: string; sub: string; at: number; length: number }
export const far = (m: number) => m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`
export const long = (s: number) => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min` }
/** -x is north and +z is west on this map. */
export const compass = (dx: number, dz: number) => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][((Math.round(Math.atan2(-dz, -dx) / (Math.PI / 4)) % 8) + 8) % 8]
const WHAT = ['the highway', 'the main road', 'the main road', 'the road', 'the street', 'the lane', 'the footpath', 'the path']
/** Metres from the start at every point of a way. */
export const metres = (p: number[]) => { const s = [0]; for (let i = 3; i < p.length; i += 3) s.push(s[s.length - 1] + Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2])); return s }
/** The point at a distance along a way: x, z, height. */
export function pointAt(p: number[], s: number[], d: number) { let a = 0, b = s.length - 1; if (b < 1) return [p[0], p[1], p[2]]; d = Math.max(0, Math.min(s[b], d)); while (b - a > 1) { const m = (a + b) >> 1; if (s[m] <= d) a = m; else b = m } const k = (d - s[a]) / (s[b] - s[a] || 1); return [0, 1, 2].map(i => p[a * 3 + i] + (p[b * 3 + i] - p[a * 3 + i]) * k) }
/** road: the name of the street at a point that runs in a direction, or ''. near: something with a name at a corner, or ''. */
export function steps(w: Way, ride: boolean, road: (x: number, z: number, dir: [number, number]) => string, near: (x: number, z: number) => string): Step[] {
  const s = metres(w.pts), end = s[s.length - 1], out: Step[] = [], dir = (d: number, k: number) => { const a = pointAt(w.pts, s, k > 0 ? d : d - 14), b = pointAt(w.pts, s, k > 0 ? d + 14 : d); return [b[0] - a[0], b[1] - a[1]] }
  const street = (d: number, c: number) => { const p = pointAt(w.pts, s, d + 12), v = dir(Math.min(d + 5, end - 1), 1), n = Math.hypot(v[0], v[1]) || 1; return road(p[0], p[1], [v[0] / n, v[1] / n]) || WHAT[c] || 'the street' }
  const v0 = dir(0, 1); let up = false, on = street(0, w.joints[0]?.[2] ?? 4); out.push({ icon: 'start', text: `Head ${compass(v0[0], v0[1])} on ${on}`, sub: '', at: 0, length: 0 })
  for (const [i, streets, c, stairs, lift] of w.joints) {
    const d = s[i]; if (!i || d > end - 12) continue; const a = dir(d, -1), b = dir(d, 1), turn = Math.atan2(a[1] * b[0] - a[0] * b[1], a[0] * b[0] + a[1] * b[1]) * 57.3, last = out[out.length - 1]
    if (!ride && !!(stairs || (lift && c >= 6)) !== up) { up = !up; if (up) { out.push({ icon: 'stairs', text: lift ? 'Take the footbridge' : 'Take the stairs', sub: '', at: d, length: 0 }); continue } on = street(d, c); out.push({ icon: 'on', text: `Go down and follow ${on}`, sub: '', at: d, length: 0 }); continue }
    if (up || streets < 3 || Math.abs(turn) < 40) continue
    const name = street(d, c), p = pointAt(w.pts, s, d), corner = near(p[0], p[1]), t = { icon: turn > 0 ? 'left' as const : 'right' as const, text: `Turn ${turn > 0 ? 'left' : 'right'}${name === on ? '' : ` onto ${name}`}${corner ? ` near ${corner}` : ''}`, sub: '', at: d, length: 0 }; on = name
    if (d - last.at < 14 && /left|right/.test(last.icon)) out[out.length - 1] = { ...t, at: last.at }; else out.push(t)
  }
  out.forEach((q, i) => { q.length = (out[i + 1]?.at ?? end) - q.at; q.sub = far(q.length) }); return out
}
