import * as THREE from 'three'
import { F, geometry, piece, Put, type Piece, type Tone } from './build'
import type { Hall } from './hall'
import { BAND, DRAW, shopTone, WALLS } from './stuff'

/** What tools/city/inside.py writes: metres from the point x, z of the city. */
export type Plan = { name: string; kind: 'home' | 'mall' | 'hall'; x: number; z: number; h: number; outline: number[]; floors: number[][]; holes?: number[][]; /** Upstairs: the halls that are open down to the ground, x, z, radius and how many floors, and the edges of those openings. */ wells?: [number, number, number, number][]; open?: number[][]; /** Which colours the corridors have. */ look?: number; /** The level where the cars stand. */ park?: boolean; /** x0, z0, x1, z1, from, to, sort, and for the wall of a shop which one */ walls: number[][]; /** What, x, z, turn, width, depth, tone. */ items: [string, number, number, number, number, number, number][]
  /** Name, sort, x, z, face, width, depth, number, place. Without a name it is not open yet. */ shops: [string, string, number, number, number, number, number, number, string][]; ways: number[][]; halls: [number, number, number][]; floors_up?: number; /** x, z, direction, 0 who stands, 1 who sits, 2 who works there, and how high the floor is. */ folk?: [number, number, number, number, number?][]; roof?: number[][][]; /** A house of worship: what it has beside all that. */ hall?: Hall }
/** These hang on a wall or from the ceiling, so they go with the upper part of the walls. All other things stay whole. */
export const HANGS = new Set(['tube', 'window', 'board', 'niche', 'mirror', 'curtain', 'gate', 'desk2'])
const SIDE = 40, ring = (o: number[]) => Array.from({ length: o.length / 2 }, (_, i) => new THREE.Vector2(o[i * 2], o[i * 2 + 1]))
/** A flat piece of any shape that looks up or down. */
export function sheet(q: Put, y: number, outer: number[], holes: number[][], up: boolean, col: Tone, f: number) {
  const a = ring(outer), h = holes.map(ring), all = [a, ...h].flat(); q.at(0, 0, 0)
  for (const t of THREE.ShapeUtils.triangulateShape(a, h)) { const [A, B, C] = t.map(i => all[i]), turn = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) < 0; q.tri(up === turn ? [A, B, C] : [A, C, B], y, up, col, f) }
}
const inside = (o: number[], x: number, z: number) => { let on = false; for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) if (o[i + 1] > z !== o[j + 1] > z && x < (o[j] - o[i]) * (z - o[i + 1]) / (o[j + 1] - o[i + 1]) + o[i]) on = !on; return on }
/** The walls of the shops: at the sides, and at the back. */
const PAINT = [['#eee4d2', '#c98f6a'], ['#e6ebe6', '#7fa79a'], ['#f0e2dc', '#b9736a'], ['#e6e8ef', '#7d8fb3'], ['#f2ead0', '#cfa850'], ['#ece4ec', '#9a7fa3'], ['#e9ece0', '#8fa56f'], ['#efe6da', '#a98a6a'], ['#e3ecee', '#6fa0ae']]
const STOREY = 4.8
/** What one sees from the rail of an open hall: the galleries of the floors below, their shops behind, and the pattern of the ground. */
function shafts(q: Put, wells: [number, number, number, number][]) {
  const N = 28, at = (k: number, r: number): [number, number] => [Math.sin(k / N * Math.PI * 2) * r, Math.cos(k / N * Math.PI * 2) * r]
  for (const [x, z, r, floors] of wells) {
    q.at(x, z, 0); const R = r + .02, back = r + 4.2
    for (let k = 0; k < N; k++) {
      const [a, b] = at(k, R), [e, f] = at(k + 1, R), [A, B] = at(k, back), [E, G] = at(k + 1, back), n: [number, number, number] = [-Math.sin((k + .5) / N * Math.PI * 2), 0, -Math.cos((k + .5) / N * Math.PI * 2)], w = Math.hypot(e - a, f - b), W = Math.hypot(E - A, G - B)
      for (let j = 0; j < floors; j++) {
        const y = -j * STOREY, low = y - STOREY; q.quad([[e, y - .5, f], [a, y - .5, b], [a, y, b], [e, y, f]], n, '#caa978', F.wood, w, .5); q.quad([[a, y - .5, b], [e, y - .5, f], [E, y - .5, G], [A, y - .5, B]], [0, -1, 0], '#f3ecdf', k % 4 ? F.plaster : F.lamp)
        q.quad([[E, low, G], [A, low, B], [A, y - .5, B], [E, y - .5, G]], n, k % 4 ? shopTone(k + j * 3) : '#efe6d6', k % 4 ? F.poster : F.plaster, W, STOREY - .5, k * W, low)
        if (j < floors - 1) { q.quad([[a, low, b], [e, low, f], [E, low, G], [A, low, B]].reverse() as [number, number, number][], [0, 1, 0], '#d8cfc0', F.marble, W, 4); q.quad([[e, low, f], [a, low, b], [a, low + 1.1, b], [e, low + 1.1, f]], n, '#a9b8ba', F.metal, w, 1.1) }
      }
      const y = -floors * STOREY; for (const [i, o, c] of [[0, .3, '#a98a6a'], [.3, .62, '#e6e0d4'], [.62, .78, '#d3bfa3'], [.78, 1, '#e6e0d4']] as const) { const [a0, b0] = at(k, back * i), [a1, b1] = at(k + 1, back * i), [c1, d1] = at(k + 1, back * o), [c0, d0] = at(k, back * o); q.quad([[a0, y, b0], [c0, y, d0], [c1, y, d1], [a1, y, b1]], [0, 1, 0], c, F.marble, W, 2) }
    }
  }
}
/** The corridors of a mall: floor, dark band, line across, pale ring, foot of the walls, walls, ceiling, wood of the galleries. The first is Phoenix; the other malls take the rest in turn, so that they do not look like one another. */
const LOOKS = [['#eee6d8', '#a98a6a', '#c3a988', '#d3bfa3', '#c7a988', '#f0e6d4', '#f3ecdf', '#caa978'], ['#e4e6e6', '#5d6a72', '#a9b2b6', '#c3cbce', '#8f9aa0', '#eceff0', '#f4f6f6', '#9aa5ab'], ['#efe7dc', '#8c4a3c', '#cfa590', '#dfc3b2', '#b5796a', '#f3e8df', '#f7efe8', '#a8604e'],
  ['#e9ebe0', '#5f7a52', '#aebd9c', '#c9d4b9', '#8ea47c', '#eff1e6', '#f5f6ee', '#9c8a5c'], ['#e9e4dd', '#3f3a38', '#a59a90', '#c4b9ad', '#6b625c', '#f1ece5', '#faf6f0', '#c2a24e'], ['#ece6ea', '#6a5a83', '#b9abc6', '#d3c8da', '#9c8bab', '#f2ecf2', '#f7f3f7', '#c08a96']]
export function mergeRoom(plan: Plan) {
  const LOOK = LOOKS[plan.look ?? 0]
  const mall = plan.kind === 'mall', cells = new Map<string, Piece>(), at = (what: string, x: number, z: number) => { const k = `${what}${Math.floor(x / SIDE)}_${Math.floor(z / SIDE)}`; let q = cells.get(k); if (!q) cells.set(k, q = piece()); return new Put(q) }
  const base = piece(), ground = new Put(base), rim = piece(), beside = new Put(rim), glass = piece(), pane = new Put(glass), caps = piece(), cap = new Put(caps), tone = plan.items.find(i => i[0] === 'doorway')?.[6] ?? 0, H = plan.h
  // --- the ground around the building, and the floors ---
  const xs = plan.outline.filter((_, i) => !(i % 2)), zs = plan.outline.filter((_, i) => i % 2), far = mall ? 16 : 2.2, x0 = Math.min(...xs) - far, x1 = Math.max(...xs) + far, z0 = Math.min(...zs) - far, z1 = Math.max(...zs) + far
  const wells = plan.wells ?? [], deep = wells.length ? wells[0][3] * STOREY : 0
  if (deep) { beside.flat((x0 + x1) / 2, -deep - .06, (z0 + z1) / 2, x1 - x0, z1 - z0, '#8f8b84', F.tile); sheet(ground, -.05, plan.outline, plan.open ?? [], true, '#b9b4aa', F.tile); shafts(ground, wells) }
  else if (mall) beside.flat((x0 + x1) / 2, -.05, (z0 + z1) / 2, x1 - x0, z1 - z0, '#b9b4aa', F.tile); else { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; sheet(beside, -.05, plan.outline.map((v, i) => v + (v - (i % 2 ? cz : cx)) * .22), [], true, '#a39a8c', F.tile) } sheet(ground, -.02, plan.outline, plan.open ?? [], true, mall ? '#8b8680' : '#6b655d', F.plain)
  plan.floors.forEach((f, i) => { const open = !mall || !i || plan.shops[i - 1][0]; sheet(ground, i ? .012 : 0, f.slice(1), i ? [] : plan.holes ?? [], true, open ? ['#c9b79c', '#d9d2c6', '#e6e0d4', ['#b98f63', '#a97c52', '#c7a77e'][i % 3], LOOK[0], '#c9b79c', '#86847e'][f[0]] : '#9d978f', open ? [F.tile, F.tile, F.tile, F.wood, F.marble, F.tile, F.plaster][f[0]] : F.plain) })
  // Bands of darker stone lead along the corridors and round the halls.
  if (mall && !plan.park) { for (const [w, ...p] of plan.ways) for (let i = 2; i < p.length; i += 2) { const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = Math.hypot(dx, dz); ground.at((p[i] + p[i - 2]) / 2, (p[i + 1] + p[i - 1]) / 2, Math.atan2(dx, dz)); for (const s of [-1, 1]) ground.flat(s * (w / 2 - 1), .006, 0, .34, L, LOOK[1], F.marble); for (let s = 5; s < L - 3; s += 5) { ground.flat(0, .005, s - L / 2, w - 2.3, .16, LOOK[2], F.marble) } }
    for (const [x, z, r] of plan.halls) for (const [a, b, c] of [[r - 1.6, r - 1.1, LOOK[1]], [r * .42, r * .62, LOOK[3]], [0, r * .3, LOOK[1]]] as const) { if (deep && b < r - 2) continue; ground.at(x, z, 0); for (let k = 0; k < 32; k++) { const t = k / 32 * Math.PI * 2, u = (k + 1) / 32 * Math.PI * 2; ground.quad([[Math.sin(t) * b, .009, Math.cos(t) * b], [Math.sin(u) * b, .009, Math.cos(u) * b], [Math.sin(u) * a, .009, Math.cos(u) * a], [Math.sin(t) * a, .009, Math.cos(t) * a]], [0, 1, 0], c, F.marble, 1.2, 1.2) } } }
  // --- walls ---
  const wall = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, thick: number, out: number, paint: (q: Put, w: number, h0: number, h1: number, t: number, b: number) => void) => {
    const w = Math.hypot(x1 - x0, z1 - z0), t = Math.atan2(-(z1 - z0), x1 - x0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, q = at('w', mx, mz).at(mx, mz, t); paint(q, w, y0, y1, thick, out * thick / 2)
    if (y0 < 1 && y1 > 1.3) cap.at(mx, mz, t).flat(0, 0, out * thick / 2, w + (out ? thick * 2 : 0), thick, mall ? '#4a4744' : '#4c4038', F.plain)
  }
  for (const [ax, az, bx, bz, lo, hi, sort, shop = 0] of plan.walls) {
    if (sort === 5) continue; const L = Math.hypot(bx - ax, bz - az), nx = (bz - az) / -L, nz = (bx - ax) / L, mx = (ax + bx) / 2, mz = (az + bz) / 2, out = inside(plan.outline, mx + nx * .1, mz + nz * .1) ? -1 : 1
    // The side of a wall that `out` points to is outdoors.
    if (sort === 0) wall(ax, az, bx, bz, lo, hi, .2, out, (q, w, a, b, t, m) => { for (const [y0, y1, c, f] of [[0, 1, BAND[tone % 6], F.plaster], [1, H, WALLS[tone % 6], F.plaster]] as const) { const y = Math.max(a, y0), e = Math.min(b, y1); if (e > y) q.box(0, y, m, w + t * 2 * (lo ? 0 : 1), e - y, t, c, f) } if (!a) q.box(0, 0, m - out * (t / 2 + .012), w, .1, .02, '#7a5a44', F.wood) })
    else if (sort === 1) wall(ax, az, bx, bz, lo, hi, .1, 0, (q, w, a, b, t) => { if (a < 1) q.box(0, a, 0, w, 1 - a, t, BAND[tone % 6], F.plaster); q.box(0, Math.max(1, a), 0, w, b - Math.max(1, a), t, WALLS[tone % 6], F.plaster) })
    else if (sort === 2) wall(ax, az, bx, bz, lo, hi, .16, 0, (q, w, a, b, t) => q.box(0, a, 0, w, b - a, t, PAINT[(shop >> 1) % 9][shop & 1], F.plaster))
    else if (sort === 3) wall(ax, az, bx, bz, lo, hi, .26, 0, (q, w, a, b, t) => { q.box(0, a, 0, w, .9, t, LOOK[4], F.marble); q.box(0, .9, 0, w, b - .9, t, LOOK[5], F.plaster); const n = Math.floor(w / 4.6); for (let i = 0; i < n; i++) for (const s of [1, -1]) { const x = ((i + .5) / n - .5) * w; q.box(x, 1.25, s * (t / 2 + .03), 2.7, 2.3, .06, '#3a3532', F.metal); q.quad(s > 0 ? [[x - 1.25, 1.35, .2], [x + 1.25, 1.35, .2], [x + 1.25, 3.45, .2], [x - 1.25, 3.45, .2]] : [[x + 1.25, 1.35, -.2], [x - 1.25, 1.35, -.2], [x - 1.25, 3.45, -.2], [x + 1.25, 3.45, -.2]], [0, 0, s], shopTone(i * 3 + Math.round(L)), F.poster, 2.5, 2.1, i * 3.2 + .35, .2) } })
    else if (sort === 8) { const t = Math.atan2(-(bz - az), bx - ax), n = Math.max(1, Math.round(L / 1.6)), q = at('w', mx, mz).at(mx, mz, t); pane.at(mx, mz, t).plate(0, .1, 0, L, .95, '#ffffff'); q.box(0, 1.05, 0, L, .06, .08, '#8a5a35', F.wood); q.box(0, 0, 0, L, .1, .12, '#8d9296', F.metal); for (let i = 0; i < n; i++) q.box((i + .5) / n * L - L / 2, .1, 0, .035, .95, .035, '#8d9296', F.metal) }
    else if (sort === 9) wall(ax, az, bx, bz, lo, hi, .3, 0, (q, w, a, b, t) => { q.box(0, a, 0, w, b - a, t, '#bdbab2', F.plaster); q.box(0, .95, 0, w, .34, t + .02, '#d9a22e', F.plain) })
    else if (sort === 6) wall(ax, az, bx, bz, lo, hi, .1, 0, (q, w, a, b, t) => q.box(0, a, 0, w, b - a, t, ['#8f979c', '#a59a86', '#7f8f94'][Math.round(L * 10) % 3], F.shutter))
    else if (sort === 7) wall(ax, az, bx, bz, lo, hi, .1, 0, (q, w, a, b, t) => { q.box(0, a, 0, w, .4, t + .04, '#5b514a', F.marble); q.box(0, .4, 0, w, b - .4, t, shopTone(Math.round(L * 10)), F.poster) })
    else if (sort === 4) { const t = Math.atan2(-(bz - az), bx - ax), n = Math.max(1, Math.round(L / 2.4)), q = at('w', mx, mz).at(mx, mz, t); pane.at(mx, mz, t).plate(0, .12, 0, L, hi - .12, '#ffffff'); for (let i = 0; i <= n; i++) q.box((i / n - .5) * L, 0, 0, .06, hi, .08, '#3a3d40', F.metal); q.box(0, 0, 0, L, .12, .1, '#3a3d40', F.metal) }
  }
  // --- boards over the shops ---
  const signs: { x: number; z: number; f: number; w: number }[] = [], names: { text: string; bg: string; ink: string; at?: [number, number] }[] = []
  for (const [name, , x, z, face, w, d, i] of plan.shops) {
    const q = at('w', x, z).at(x, z, face), c = name ? shopTone(i) : '#cfc6b6'; q.box(0, 3, 0, w + .2, 1.8, .34, c, F.plain); q.box(0, 2.96, .1, w, .05, .2, '#ffe9c4', name ? F.lamp : F.plain); if (!name) continue
    const b = Math.min(w * .84, 6.2); signs.push({ x: x + Math.sin(face) * .19, z: z + Math.cos(face) * .19, f: face, w: b }); names.push({ text: name, bg: '#2b2522', ink: '#ffe9bf', at: [x - Math.sin(face) * d * .5, z - Math.cos(face) * d * .5] })
  }
  // --- ceilings: they look down only, so whoever looks from above sees the rooms ---
  const top = piece(), roof = new Put(top), down = (q: Put, a: number, y: number, b: number, w: number, d: number, col: Tone, f: number) => q.quad([[a - w / 2, y, b - d / 2], [a + w / 2, y, b - d / 2], [a + w / 2, y, b + d / 2], [a - w / 2, y, b + d / 2]], [0, -1, 0], col, f, w, d)
  if (!mall) sheet(roof, H, plan.outline, [], false, '#f1ece0', F.plaster)
  else if (plan.park) { // low and grey, with a row of tubes over every lane and pipes beside them
    sheet(roof, H, plan.outline, [], false, '#a5a29b', F.plaster)
    for (const [, ...p] of plan.ways) for (let i = 2; i < p.length; i += 2) { const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = Math.hypot(dx, dz); if (L < 1) continue; const t = Math.atan2(dx, dz), q = at('w', p[i], p[i + 1]).at((p[i] + p[i - 2]) / 2, (p[i + 1] + p[i - 1]) / 2, t); q.box(1.9, H - .42, 0, .16, .16, L, '#b8463a', F.metal); q.box(-1.9, H - .5, 0, .34, .26, L, '#c9ccce', F.metal); for (let s = -L / 2 + 2; s < L / 2 - 1; s += 6.5) q.box(0, H - .16, s, .16, .07, 2.2, '#f4f8ff', F.lamp) }
  }
  else {
    for (const [o, ...h] of plan.roof ?? []) sheet(roof, H, o, h, false, LOOK[6], F.plaster)
    for (const [w, ...p] of plan.ways) for (let i = 2; i < p.length; i += 2) { const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], L = Math.hypot(dx, dz), t = Math.atan2(dx, dz); for (let s = 2.5; s < L; s += 5) { const x = p[i - 2] + dx / L * s, z = p[i - 1] + dz / L * s; if (plan.halls.some(h => Math.hypot(h[0] - x, h[1] - z) < h[2] + 1)) continue; roof.at(x, z, t); down(roof, 0, H - .03, 0, .5, 3.2, '#fff1d6', F.lamp); for (const k of [-1, 1]) down(roof, k * w * .36, H - .03, 0, .3, .3, '#fff1d6', F.lamp) } }
    for (const [name, sort, x, z, face, w, d] of plan.shops) { if (!name) continue; const dark = sort === 'screen'; roof.at(x, z, face); down(roof, 0, 4.58, -d / 2, w, d, dark ? '#2c262b' : '#ece4d6', F.plaster); if (dark) continue; const n = Math.max(2, Math.round(w / 3)); for (let i = 0; i < n; i++) down(roof, ((i + .5) / n - .5) * w, 4.55, -d / 2, .22, d - 1.6, '#fff1d6', F.lamp) }
    // Above each hall the upper floors go round, and daylight falls in through a roof of glass.
    const up = (plan.floors_up ?? 2) - 1, step = 4.6, N = 28
    for (const [x, z, r] of plan.halls) { const R = r - .5, back = R + 3.4, c = (k: number, q: number): [number, number] => [Math.sin(k / N * Math.PI * 2) * q, Math.cos(k / N * Math.PI * 2) * q]; roof.at(x, z, 0); pane.at(x, z, 0)
      for (let k = 0; k < N; k++) { const [a, b] = c(k, R), [e, f] = c(k + 1, R), [A, B] = c(k, back), [E, G] = c(k + 1, back), n: [number, number, number] = [-Math.sin((k + .5) / N * Math.PI * 2), 0, -Math.cos((k + .5) / N * Math.PI * 2)], long = Math.hypot(e - a, f - b)
        for (let l = 0; l < up; l++) { const y = H + l * step; roof.quad([[e, y - .02, f], [a, y - .02, b], [a, y + .5, b], [e, y + .5, f]], n, LOOK[7], F.wood, long, .5); pane.quad([[e, y + .5, f], [a, y + .5, b], [a, y + 1.5, b], [e, y + 1.5, f]], n, '#ffffff'); roof.quad([[e, y + 1.5, f], [a, y + 1.5, b], [a, y + 1.57, b], [e, y + 1.57, f]], n, '#8d9296', F.metal, long, .07)
          roof.quad([[E, y + .4, G], [A, y + .4, B], [A, y + step, B], [E, y + step, G]], n, k % 4 ? shopTone(k + l * 3) : '#efe6d6', k % 4 ? F.poster : F.plaster, 3.2, 4.2, k * 3.2, y); roof.quad([[a, y + step - .02, b], [e, y + step - .02, f], [E, y + step - .02, G], [A, y + step - .02, B]], [0, -1, 0], LOOK[6], F.plaster) }
        const y = H + up * step; roof.quad([[e, y, f], [a, y, b], [0, y + 2.2, 0], [0, y + 2.2, 0]], [n[0] * .3, -.95, n[2] * .3], '#e4f1fa', F.sky, long, R) } }
  }
  // --- furniture ---
  for (const [kind, x, z, turn, w, d, n] of plan.items) { if (kind === 'fan' && !DRAW.fan) continue; const q = at(HANGS.has(kind) || kind === 'fan' ? 'w' : 's', x, z).at(x, z, turn); q.whole = !HANGS.has(kind) && kind !== 'fan'; DRAW[kind](q, w, d, n) }
  let blade: THREE.BufferGeometry | null = null; if (plan.items.some(i => i[0] === 'fan')) { const b = piece(), q = new Put(b); for (let i = 0; i < 3; i++) { q.at(0, 0, i * Math.PI * 2 / 3); q.box(.36, 2.55, 0, .5, .015, .13, '#8a6a4a', F.wood) } blade = geometry(b) }
  return { /** The ground beside the house, where no city is drawn. */ rim: geometry(rim), solid: [geometry(base), geometry(top), ...[...cells].filter(([k]) => k[0] === 'w').map(([, q]) => geometry(q))], shade: [...cells].filter(([k]) => k[0] === 's').map(([, q]) => geometry(q)), caps: geometry(caps), glass: glass.i.length ? geometry(glass) : null, blade, names,
    boards(cols: number, rows: number) { const g = new THREE.BufferGeometry(), p: number[] = [], n: number[] = [], u: number[] = [], ix: number[] = []; signs.forEach((s, i) => { const h = s.w * 96 / 512, c = Math.cos(s.f), q = Math.sin(s.f), u0 = i % cols / cols, v1 = 1 - Math.floor(i / cols) / rows, e = i * 4; for (const [a, y, U, V] of [[-1, 3.88 - h / 2, 0, 0], [1, 3.88 - h / 2, 1, 0], [1, 3.88 + h / 2, 1, 1], [-1, 3.88 + h / 2, 0, 1]]) { p.push(s.x + c * a * s.w / 2, y, s.z - q * a * s.w / 2); n.push(q, 0, c); u.push(u0 + U / cols, v1 - (1 - V) / rows) } ix.push(e, e + 1, e + 2, e, e + 2, e + 3) }); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g } }
}
