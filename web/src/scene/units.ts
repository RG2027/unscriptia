import type { Room } from './rooms'
import type { Order } from './inside/hall'
import { busy, cafe } from './irani'

// The shops, restaurants, banks and clinics behind the name boards. A board hangs on a wall; behind it lies a room that takes its width from the boards beside it and its depth from the house. What is sold there says one letter (tradedata.ts, made by tools/city/trades.py). Small, and without three.js: the tests read this file too.
type House = { h: number; x0: number; z0: number; x1: number; z1: number; r: ArrayLike<number> }
type Board = { x: number; w?: number; y?: number; z: number; face: number; kind: number; name: string; /** Which board of its tile it is, counted before any is left out. */ i?: number }
/** What each letter stands for: the word for people, how wide and how deep such a room is where there is space, and when it is open. */
export const TRADE: Record<string, [name: string, wide: number, deep: number, from: number, to: number]> = {
  r: ['restaurant', 9, 14, 8, 23.6], q: ['snacks and fast food', 6, 9, 8, 23.2], c: ['cafe', 7, 10, 8, 23], b: ['bar', 9, 13, 12, 25], k: ['sweets and bakery', 6, 8, 8, 22.5], z: ['hotel', 10, 12, 0, 24],
  f: ['clothes', 7, 11, 10.5, 21.5], h: ['shoes', 5, 8, 10.5, 21.5], j: ['jewellery', 6, 8, 11, 20.5], e: ['phones and electronics', 6, 8, 10.5, 21.5], w: ['hardware and home', 6, 10, 10, 20.5], g: ['groceries', 8, 12, 7, 22.5], u: ['general goods', 6, 9, 10, 21.5],
  m: ['medicines', 5, 6, 8, 23], o: ['spectacles', 5, 7, 10.5, 21], s: ['salon', 6, 9, 9.5, 21.5], d: ['clinic', 7, 11, 9.5, 21], l: ['laundry', 5, 7, 9, 21], x: ['gym', 11, 15, 6, 22.5], v: ['garage', 7, 10, 9, 20.5], y: ['car and bike showroom', 12, 14, 10, 20],
  n: ['bank', 10, 13, 10, 16.5], i: ['cash machine', 2.6, 3.2, 0, 24], a: ['office', 7, 11, 9.5, 19.5], t: ['play zone', 10, 12, 10.5, 21.5],
  p: ['booking hall', 26, 17, 4, 25.3],
}
/** How full a room of this trade is at an hour, 0 to 1. A closed one is empty. */
export function trade(k: string, h: number, day: number) {
  const t = TRADE[k] ?? TRADE.u, x = h < t[3] && t[4] > 24 ? h + 24 : h; if (x < t[3] || x > t[4] || day === 0 && 'na'.includes(k)) return 0
  const up = (a: number, w: number) => Math.exp(-(((h - a) / w) ** 2)), hour = Math.min(1, (x - t[3]) / .7 + .15, (t[4] - x) / .7 + .1)
  if ('rq'.includes(k)) return hour * Math.min(1, .22 + .75 * up(13.3, 1.1) + .85 * up(20.8, 1.5) + .3 * up(17.5, 1)) * (day === 0 || day === 6 ? 1.1 : 1); if ('ck'.includes(k)) return hour * Math.min(1, .3 + .55 * up(18.2, 1.8) + .3 * up(10.5, 1.5)); if (k === 'b') return hour * Math.min(1, .12 + .9 * up(21.8, 1.8))
  if (k === 'p') return hour * Math.min(1, .16 + .8 * up(9.2, 1.3) + .85 * up(18.8, 1.6) + .3 * up(13.5, 3)) * (day === 0 ? .6 : 1); if (k === 'x') return hour * Math.min(1, .12 + .8 * up(7.6, 1.3) + .85 * up(19.4, 1.7)); if (k === 'n') return hour * (.5 + .4 * up(11.5, 1.2)); if (k === 'd') return hour * (.25 + .5 * up(11, 1.3) + .6 * up(19, 1.4)); if (k === 'a') return hour * (.85 - .4 * up(13.5, .5)); if (k === 'z' || k === 'i') return .2 + .35 * up(11, 2) + .3 * up(19, 2.5)
  return hour * Math.min(1, .28 + .3 * up(12, 1.6) + .6 * up(19, 1.7)) * (day === 0 ? 1.15 : 1)
}
/** The same for one shop: the old Irani cafes keep hours of their own. */
export function custom(q: { trade?: string; name: string; x: number; z: number }, h: number, day: number) { const c = cafe(q.name, q.x, q.z); return c ? busy(c, h, day) : trade(q.trade ?? 'u', h, day) }
/** The letters of a tile, one for each of its boards. */
export function spell(s: string | undefined) { return (s ?? '').replace(/(\d+),/g, (_, n) => '.'.repeat(+n)) }
/** The corners of a room, and one of them again to tell quickly what is far away. */
type Cut = number[]
const inside = (r: ArrayLike<number>, x: number, z: number) => { let on = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; return on }
/** Do two rectangles that lie at any angle overlap? Tried along the sides of both. */
function meet(a: number[], b: number[]) { for (const q of [a, b]) for (let i = 0; i < 4; i += 2) { const nx = q[i + 3] - q[i + 1], nz = q[i] - q[i + 2], L = Math.hypot(nx, nz) || 1; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let k = 0; k < 8; k += 2) { const p = (a[k] * nx + a[k + 1] * nz) / L, s = (b[k] * nx + b[k + 1] * nz) / L; a0 = Math.min(a0, p); a1 = Math.max(a1, p); b0 = Math.min(b0, s); b1 = Math.max(b1, s) } if (a1 < b0 + .05 || b1 < a0 + .05) return false } return true }
/** A house for every board: the one whose wall it hangs on. Houses are looked up by squares of 40 m, for a tile can hold two thousand of them. */
export function hosts<H extends House>(boards: Board[], houses: H[], X: number, Z: number): (H | null)[] {
  const G = 40, grid = new Map<number, H[]>(); for (const h of houses) for (let i = Math.floor((h.x0 - 1) / G); i <= Math.floor((h.x1 + 1) / G); i++) for (let j = Math.floor((h.z0 - 1) / G); j <= Math.floor((h.z1 + 1) / G); j++) { const k = i * 4096 + j, l = grid.get(k); if (l) l.push(h); else grid.set(k, [h]) }
  return boards.map(b => { const x = b.x - X, z = b.z - Z; let best: H | null = null, d = .9; for (const h of grid.get(Math.floor(x / G) * 4096 + Math.floor(z / G)) ?? []) { if (x < h.x0 - 1 || x > h.x1 + 1 || z < h.z0 - 1 || z > h.z1 + 1) continue; const e = gap(h.r, x, z); if (e < d) { d = e; best = h } } return best })
}
/** The wall of a house that a board hangs on: how far the board is from it. */
export const gap = (r: ArrayLike<number>, x: number, z: number) => { let d = 1e9; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const bx = r[i] - r[j], bz = r[i + 1] - r[j + 1], t = Math.max(0, Math.min(1, ((x - r[j]) * bx + (z - r[j + 1]) * bz) / (bx * bx + bz * bz || 1))); d = Math.min(d, Math.hypot(x - r[j] - bx * t, z - r[j + 1] - bz * t)) } return d }
/** The rooms behind the boards of one tile, whose middle is X, Z. */
export function units(boards: Board[], letters: string, houses: House[], X: number, Z: number, room: (name: string, what: Order['what'], ring: number[], h: number, x: number, z: number, face: number) => Room, on = hosts(boards, houses, X, Z)): Room[] {
  const out: Room[] = [], said = spell(letters), of = new Map<House, { b: Board; k: string; e: number; s: number; L: number }[]>(), /** Whose board hangs above the ground floor: they have their rooms upstairs, and no front in the street. */ high: { h: House; q: { b: Board; k: string; e: number; s: number; L: number } }[] = []
  boards.forEach((b, n) => { // which wall, and where on it
    const h = on[n], k = said[b.i ?? n] ?? '.'; if (!h || k === '.' || h.h < 2) return; const r = h.r, m = r.length, x = b.x - X, z = b.z - Z; let e = 0, d = 1e9, s = 0, L = 1
    for (let i = 0; i < m; i += 2) { const ax = r[i], az = r[i + 1], bx = r[(i + 2) % m] - ax, bz = r[(i + 3) % m] - az, l = Math.hypot(bx, bz); if (l < 1.8) continue; const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (l * l))), q = Math.hypot(x - ax - bx * t, z - az - bz * t); if (q < d) { d = q; e = i; s = t * l; L = l } } if (d > 1.2) return
    const q = { b, k: k === '?' ? 'u' : k, e, s, L }; if ((b.y ?? 3) > 6) { high.push({ h, q }); return } const l = of.get(h); if (l) l.push(q); else of.set(h, [q])
  })
  const cut: Cut[] = [], late: { h: House; q: { b: Board; k: string; e: number; s: number }; turn: number }[] = []
  const put = (h: House, b: Board, k: string, c: number[], fx: number, fz: number, face: number, hid = false) => { const o = room(b.name, 'shop', c.map((v, i) => Math.round((v + (i % 2 ? Z : X)) * 100) / 100), h.h, fx + X, fz + Z, face); o.hall!.trade = k; o.hall!.front = Math.max(1.9, Math.min(3.4, b.y ?? 3.3, h.h - .3)) /* its upper edge lies behind the board */; o.tall = 1; o.id = o.base = 'in' + o.id; if (hid) { o.hall!.hid = true; let n = 1; const id = o.id; while (out.some(q => q.id === o.id)) o.id = o.base = `${id}+${n++}` } out.push(o) }
  for (const [h, list] of of) { const r = h.r, m = r.length; let sum = 0; for (let i = 0, j = m - 2; i < m; j = i, i += 2) sum += r[j] * r[i + 1] - r[i] * r[j + 1]; const turn = sum > 0 ? 1 : -1
    for (const q of list) {
      const { e, s, L, k } = q, ax = r[e], az = r[e + 1], ux = (r[(e + 2) % m] - ax) / L, uz = (r[(e + 3) % m] - az) / L, nx = -uz * turn, nz = ux * turn /* inwards */, T = TRADE[k]; let lo = .12, hi = L - .12
      for (const o of list) if (o !== q && o.e === e) { if (Math.abs(o.s - s) < 1) { if (list.indexOf(o) < list.indexOf(q)) { lo = 1; hi = 0 } } else if (o.s < s) lo = Math.max(lo, (o.s + s) / 2 + .06); else hi = Math.min(hi, (o.s + s) / 2 - .06) } if (hi - lo < 1.7) { late.push({ h, q, turn }); continue }
      let a = Math.max(lo, s - T[1] / 2), b = Math.min(hi, a + T[1]); a = Math.max(lo, b - T[1]); let deep = T[2]; const P = (t: number, d: number): [number, number] => [ax + ux * t + nx * d, az + uz * t + nz * d]
      for (let t = a + .05; ; t += Math.max(.25, (b - a) / 24)) { const u = Math.min(t, b - .05), [px, pz] = P(u, .15); for (let i = 0; i < m; i += 2) { const cx = r[i], cz = r[i + 1], dx = r[(i + 2) % m] - cx, dz = r[(i + 3) % m] - cz, den = nx * dz - nz * dx; if (Math.abs(den) < 1e-6) continue; const f = ((cx - px) * dz - (cz - pz) * dx) / den, g = ((cx - px) * nz - (cz - pz) * nx) / den; if (f > .02 && g >= -.001 && g <= 1.001) deep = Math.min(deep, f - .02) } if (u !== t) break }
      const ring = (d: number) => [...P(a, .02), ...P(b, .02), ...P(b, d), ...P(a, d)]; let c = ring(deep); for (let n = 0; n < 12 && deep > 1.5 && cut.some(o => Math.abs(o[0] - c[0]) < 34 && Math.abs(o[1] - c[1]) < 34 && meet(o, c)); n++) c = ring(deep *= .82)
      if (deep < 1.7 || cut.some(o => Math.abs(o[0] - c[0]) < 34 && Math.abs(o[1] - c[1]) < 34 && meet(o, c)) || ![.25, .5, .75].every(t => { const [x, z] = P(a + (b - a) * t, deep * .5); return inside(r, x, z) })) { late.push({ h, q, turn }); continue } cut.push(c)
      const [fx, fz] = P((a + b) / 2, 0); put(h, q.b, k, c, fx, fz, Math.atan2(-nx, -nz))
    } }
  // Whoever found no room behind the own board, because the house is flat there or several boards hang on one spot, takes the nearest free piece of a wall of the same house that has air before it.
  for (const { h, q, turn } of late) {
    const r = h.r, m = r.length, bx = q.b.x - X, bz = q.b.z - Z, T = TRADE[q.k]; let best: { c: number[]; x: number; z: number; face: number } | null = null, far = 16; const by = houses.filter(o => o !== h && o.x1 > h.x0 - 2 && o.x0 < h.x1 + 2 && o.z1 > h.z0 - 2 && o.z0 < h.z1 + 2), near = cut.filter(o => Math.abs(o[0] - bx) < 40 && Math.abs(o[1] - bz) < 40)
    for (let e = 0; e < m; e += 2) {
      const ax = r[e], az = r[e + 1], L = Math.hypot(r[(e + 2) % m] - ax, r[(e + 3) % m] - az); if (L < 2.7) continue; const ux = (r[(e + 2) % m] - ax) / L, uz = (r[(e + 3) % m] - az) / L, nx = -uz * turn, nz = ux * turn, P = (t: number, d: number): [number, number] => [ax + ux * t + nx * d, az + uz * t + nz * d]
      for (const w of [Math.min(T[1], 4.2), 3, 2.5]) for (let s = w / 2 + .12; s <= L - w / 2 - .1; s += .9) {
        const [x, z] = P(s, 0), d = Math.hypot(x - bx, z - bz) + (4.2 - w) * 1.5 + (e === q.e ? 0 : 3); if (d >= far) continue; const [sx, sz] = P(s, -1.2); if (by.some(o => sx > o.x0 && sx < o.x1 && sz > o.z0 && sz < o.z1 && inside(o.r, sx, sz))) continue
        for (const deep of [Math.min(T[2], 6), 4, 3]) { const c = [...P(s - w / 2, .02), ...P(s + w / 2, .02), ...P(s + w / 2, deep), ...P(s - w / 2, deep)]; if (near.some(o => meet(o, c))) continue
          let ok = true; for (let i = 0; ok && i <= 6; i++) for (let j = 1; ok && j <= 4; j++) { const [px, pz] = P(s - w / 2 + .04 + (w - .08) * i / 6, deep * j / 4 - .03); ok = inside(r, px, pz) } if (!ok) continue; best = { c, x, z, face: Math.atan2(-nx, -nz) }; far = d; break }
      }
    }
    if (best) { cut.push(best.c); put(h, q.b, q.k, best.c, best.x, best.z, best.face) } else high.push({ h, q: { ...q, L: 0 } })
  }
  // Whoever has no wall of their own to the street, because others have it or because they are upstairs, is reached through the house: the room is as large as the house allows, and nothing of it is to be seen from outside.
  const lead = (n: string) => n.toLowerCase().match(/[^\s&.,'-]{4,}/)?.[0]
  for (const { h, q } of high) { if (out.some(o => (o.hall!.trade === q.k || q.k === 'u') && Math.hypot(o.x - q.b.x, o.z - q.b.z) < 25 && lead(o.name) === lead(q.b.name))) continue /* the same shop, on the map twice */; const r = h.r, m = r.length, bx = q.b.x - X, bz = q.b.z - Z, T = TRADE[q.k]; let sum = 0; for (let i = 0, j = m - 2; i < m; j = i, i += 2) sum += r[j] * r[i + 1] - r[i] * r[j + 1]; const turn = sum > 0 ? 1 : -1; let best: { c: number[]; x: number; z: number; face: number } | null = null, top = 0
    for (let e = 0; e < m; e += 2) { const ax = r[e], az = r[e + 1], L = Math.hypot(r[(e + 2) % m] - ax, r[(e + 3) % m] - az); if (L < 1.7) continue; const ux = (r[(e + 2) % m] - ax) / L, uz = (r[(e + 3) % m] - az) / L, nx = -uz * turn, nz = ux * turn, at = (bx - ax) * ux + (bz - az) * uz, P = (t: number, d: number): [number, number] => [ax + ux * t + nx * d, az + uz * t + nz * d]
      for (const w of new Set([T[1], 7, 5, 3.6, 2.6, 1.5].map(v => Math.min(v, T[1], L - .16)))) { const s = Math.max(w / 2 + .06, Math.min(L - w / 2 - .06, at)); let deep = T[2]; for (let t = s - w / 2 + .02; ; t += Math.max(.25, w / 12)) { const u = Math.min(t, s + w / 2 - .02), [px, pz] = P(u, .12); for (let i = 0; i < m; i += 2) { const cx = r[i], cz = r[i + 1], dx = r[(i + 2) % m] - cx, dz = r[(i + 3) % m] - cz, den = nx * dz - nz * dx; if (Math.abs(den) < 1e-6) continue; const f = ((cx - px) * dz - (cz - pz) * dx) / den, g = ((cx - px) * nz - (cz - pz) * nx) / den; if (f > .02 && g >= -.001 && g <= 1.001) deep = Math.min(deep, f - .02) } if (u !== t) break }
        if (deep < 1.3 || ![.2, .5, .8].every(t => { const [x, z] = P(s + (t - .5) * w, deep * .5); return inside(r, x, z) })) continue; const [x, z] = P(s, 0), v = Math.min(w, 6) * Math.min(deep, 9) - Math.hypot(x - bx, z - bz) * 1.2 + 40; if (v > top) { top = v; best = { c: [...P(s - w / 2, .02), ...P(s + w / 2, .02), ...P(s + w / 2, deep), ...P(s - w / 2, deep)], x, z, face: Math.atan2(-nx, -nz) } } } }
    if (best) put(h, q.b, q.k, best.c, best.x, best.z, best.face, true)
  }
  return out
}
