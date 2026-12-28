import { GONE, THINGS } from './powerdata'

// Water towers, tanks and chimneys of the map, gathered in groups that are put up together. Read by round3.ts, by the landmarks and by the tests. No three.js here.
export type Round = { /** 0 water tower, 1 tank, 2 chimney, 3 silo, 4 lattice mast for radio and television. */ kind: number; x: number; z: number; r: number; h: number }
const n = (s: string) => parseInt(s, 36)
/** The height is the one of the map where it has one; else it follows from the kind and the width (our own guess). */
function high(kind: number, r: number, h: number, luck: number) {
  if (h) return h; if (kind === 1) return Math.max(3.2, Math.min(15, 5 + r * .55)); if (kind === 2) return r ? Math.max(28, Math.min(110, r * 22)) : 42 + luck * 14; if (kind === 3) return Math.max(9, r * 3.4); if (kind === 4) return 44 + luck * 18
  return r > 13 ? 9 : 17 + Math.min(9, r * .9) + luck * 3
}
export const ROUND: Round[] = THINGS.split(' ').map((s, i) => { const [k, x, z, r, h] = s.split(','), kind = +k, R = n(r) / 10; return { kind, x: n(x) / 2, z: n(z) / 2, r: R || [5.2, 4, 0, 3, 2.4][kind], h: high(kind, R, n(h), i * .618 % 1) } })
/** The groups: their middle, how far they reach, and who is in them. */
export const GROUPS: { x: number; z: number; r: number; all: Round[]; /** Middles of houses that make room. */ gone: number[][] }[] = (() => {
  const gone = GONE.split(' ').map(q => q.split(',').map(v => n(v) / 2)), by = new Map<string, Round[]>(); for (const q of ROUND) { const k = Math.round(q.x / 170) + '_' + Math.round(q.z / 170), l = by.get(k); if (l) l.push(q); else by.set(k, [q]) }
  return [...by.values()].map(all => { const x = all.reduce((s, q) => s + q.x, 0) / all.length, z = all.reduce((s, q) => s + q.z, 0) / all.length; return { x, z, all, gone: gone.filter(q => all.some(o => Math.hypot(o.x - q[0], o.z - q[1]) < 60)), r: Math.max(...all.map(q => Math.hypot(q.x - x, q.z - z) + Math.max(q.r, 2))) } })
})()
