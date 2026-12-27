import type { Arena } from './arenalist'

// Where the rows of a stadium are: read by the builder (bowl.ts), by the crowd (arena.ts), by the camera (stadium.ts) and by the tests. No three.js here.
const PI = Math.PI
export type P = [number, number]
export type Stand = Arena['stands'][number]
export type Tier = { /** Where it begins and ends: shares of the depth. */ k0: number; k1: number; y0: number; y1: number; rows: number }
export const points = (r: number[]): P[] => Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]])
/** Metres from the front row to the back wall, on average. */
export const depth = (s: Stand) => { let d = 0; for (let i = 0; i < s.a.length; i += 2) d += Math.hypot(s.b[i] - s.a[i], s.b[i + 1] - s.a[i + 1]); return d / (s.a.length / 2) }
/** The parts of a stand, one above the other. */
export function tiersOf(s: Stand): Tier[] {
  const D = depth(s), rows = (k: number) => Math.max(3, Math.round(D * k / .79)); if (s.tiers < 2) return [{ k0: .06, k1: .95, y0: 1.1, y1: s.high, rows: rows(.89) }]
  const top = 1.2 + D * .43 * .42, up = top + 3.4; return [{ k0: .03, k1: .46, y0: 1.2, y1: top, rows: rows(.43) }, { k0: .42, k1: .95, y0: up, y1: Math.max(s.high, up + D * .53 * .5), rows: rows(.53) }]
}
/** Every sixth piece is a flight of steps between two blocks. */
export const isStep = (i: number) => i % 6 === 3
/** A point of a stand: which piece, how far along it (0 to 1), how deep (0 to 1). */
export function on(s: Stand, i: number, f: number, k: number): P { const n = s.a.length / 2, j = (i + 1) % n, x = (r: number[], o: number) => r[i * 2 + o] + (r[j * 2 + o] - r[i * 2 + o]) * f; const ax = x(s.a, 0), az = x(s.a, 1); return [ax + (x(s.b, 0) - ax) * k, az + (x(s.b, 1) - az) * k] }
export const pieces = (s: Stand) => s.a.length / 2 - (s.closed ? 0 : 1)
/** The width of a seat. */
export const SEAT = .52
export type Chair = { d: number; x: number; y: number; z: number; face: number; id: number }
/** Every seat within some metres of an eye, x and z from the middle of the field: where it stands, which way it looks, and a number of its own. */
export function chairs(a: Arena, x: number, eye: number, z: number, far = 14): Chair[] {
  const all: Chair[] = []; for (const [w, s] of a.stands.entries()) for (const [e, t] of tiersOf(s).entries()) { if (eye < t.y0 - 6 || eye > t.y1 + 12) continue; for (let i = 0; i < pieces(s); i++) {
    const [mx, mz] = on(s, i, .5, (t.k0 + t.k1) / 2); if (isStep(i) || Math.hypot(mx - x, mz - z) > 32) continue; for (let r = 0; r < t.rows; r++) {
      const y = t.y0 + (t.y1 - t.y0) * r / t.rows; if (Math.abs(y - eye + 1) > 13) continue; const k = t.k0 + (t.k1 - t.k0) * (r + .45) / t.rows, A = on(s, i, 0, k), B = on(s, i, 1, k), L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.floor(L / SEAT), nx = -(B[1] - A[1]) / L, nz = (B[0] - A[0]) / L, f = nx * A[0] + nz * A[1] > 0 ? -1 : 1
      for (let j = 0; j < n; j++) { const q = (j + .5) / n, X = A[0] + (B[0] - A[0]) * q, Z = A[1] + (B[1] - A[1]) * q, d = Math.hypot(X - x, y + 1.1 - eye, Z - z); if (d < far) all.push({ d, x: X, y, z: Z, face: Math.atan2(nx * f, nz * f), id: (w * 7 + e * 3 + i * 131 + r * 17 + j * 29) % 3900 }) }
    } } } return all.sort((p, q) => p.d - q.d)
}
/** The edge of the field from its middle, in a direction. */
export function edge(a: Arena, way: number) { const dx = Math.sin(way), dz = Math.cos(way), r = a.field; let best = 1e9; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, px = r[i], pz = r[i + 1], qx = r[j] - px, qz = r[j + 1] - pz, den = dx * qz - dz * qx; if (Math.abs(den) < 1e-6) continue; const t = (px * qz - pz * qx) / den, u = (px * dz - pz * dx) / den; if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t) } return best < 1e9 ? best : 40 }
/** The four masts with the floodlights: x, z and height. Small grounds have none. */
export function masts(a: Arena): [number, number, number][] {
  if (!['wankhede', 'brabourne', 'dypatil', 'andheri', 'hockey', 'thane'].includes(a.id)) return []; const h = a.id === 'hockey' ? 26 : a.id === 'andheri' ? 34 : a.id === 'thane' ? 40 : 52
  return [PI / 4, PI * .75, -PI * .75, -PI / 4].map(w => { const way = w + (a.sport === 'cricket' ? 0 : a.turn + (w > 0 === Math.abs(w) < PI / 2 ? .2 : -.2)), dx = Math.sin(way), dz = Math.cos(way); let far = edge(a, way) + 8; for (const s of a.stands) for (let i = 0; i < s.b.length; i += 2) { const d = Math.hypot(s.b[i], s.b[i + 1]); if (Math.abs(Math.atan2(s.b[i] * dz - s.b[i + 1] * dx, s.b[i] * dx + s.b[i + 1] * dz)) < .12) far = Math.max(far, d + 4) } return [dx * far, dz * far, h] })
}
/** Where the big screen stands, its middle, the way it looks, and its size. On a stand across from most of the seats. */
export function screen(a: Arena): { x: number; y: number; z: number; face: number; w: number; h: number } | null {
  if (['university', 'mumbra', 'cooperage'].includes(a.id)) { const way = Math.atan2(-a.stands[0].a[(a.stands[0].a.length >> 2) * 2], -a.stands[0].a[(a.stands[0].a.length >> 2) * 2 + 1]) + .5, d = edge(a, way) + 5; return { x: Math.sin(way) * d, z: Math.cos(way) * d, y: 4.2, face: way + PI, w: 7, h: 3.5 } }
  const want = { wankhede: PI / 2 + .35, brabourne: -.2, dypatil: -PI / 2, andheri: PI / 2, hockey: PI, thane: -PI / 2 - .3 }[a.id] ?? 0, big = a.id === 'hockey' ? 8 : a.id === 'andheri' || a.id === 'thane' ? 12 : 22; let best: { d: number; x: number; z: number; y: number } | null = null
  for (const s of a.stands) { const top = tiersOf(s).at(-1)!; for (let i = 0; i < s.b.length; i += 2) { const w = Math.atan2(s.b[i], s.b[i + 1]), d = Math.abs(Math.atan2(Math.sin(w - want), Math.cos(w - want))); if (!best || d < best.d) best = { d, x: s.b[i] * .985, z: s.b[i + 1] * .985, y: top.y1 + (s.roof > .5 ? 8.6 : 2) + big / 4 } } }
  if (a.id === 'hockey' || !best || best.d > .5) { const d = edge(a, want) + 9; best = { d: 0, x: Math.sin(want) * d, z: Math.cos(want) * d, y: big / 4 + 4 } } return { x: best.x, y: best.y, z: best.z, face: Math.atan2(-best.x, -best.z), w: big, h: big / 2 }
}

