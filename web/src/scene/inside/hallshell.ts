import * as THREE from 'three'
import { F, geometry, piece, Put, type Piece } from './build'
import { CIVIC, CIVIC_HIGH } from './civicware'
import { CLUB_HIGH, CLUBWARE } from './clubware'
import { FACTORY, FACTORY_HIGH } from './factoryware'
import { HIGH, HOLY } from './holy'
import { INN, INN_HIGH } from './innware'
import { GOODS, GOODS_HIGH } from './goods'
import { WARD, WARD_HIGH } from './ward'
import { HANGS, sheet, type mergeRoom, type Plan } from './shell'
import { DRAW } from './stuff'
import { VENUE, VENUE_HIGH } from './venueware'
import { WARE, WARE_HIGH } from './ware'

const SIDE = 24, BOARD = [['#5a2a22', '#ffe9bf'], ['#1f4a63', '#f2f6f7'], ['#2f5a3a', '#f6f0d6'], ['#eebf3a', '#3a2410'], ['#f4f0e6', '#8a2430'], ['#3f3368', '#f3ebff'], ['#b8402c', '#fff4e0'], ['#20242a', '#ffd98a'], ['#e9f0ee', '#1f5a52']].map(([bg, ink]) => ({ bg, ink }))
/** A hall for many people, built from its plan (hall.ts): walls in two colours, a ceiling with domes or a roof of two slopes, and all that stands in it. */
export function mergeHall(plan: Plan): ReturnType<typeof mergeRoom> {
  const L = plan.hall!, H = plan.h, cells = new Map<string, Piece>(), at = (what: string, x: number, z: number) => { const k = `${what}${Math.floor(x / SIDE)}_${Math.floor(z / SIDE)}`; let q = cells.get(k); if (!q) cells.set(k, q = piece()); return new Put(q) }
  const base = piece(), ground = new Put(base), caps = piece(), cap = new Put(caps), top = piece(), roof = new Put(top), xs = plan.outline.filter((_, i) => !(i % 2)), zs = plan.outline.filter((_, i) => i % 2), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, grow = 1 + 3 / Math.max(6, Math.max(...xs) - cx, Math.max(...zs) - cz)
  sheet(ground, -.05, plan.outline.map((v, i) => { const c = i % 2 ? cz : cx; return c + (v - c) * grow }), [], true, '#a9a296', F.tile); sheet(ground, 0, plan.outline, [], true, L.floor, L.floorF)
  for (const [k, ...o] of L.floors ?? []) sheet(ground, .006, o, [], true, L.tints![k].floor, L.tints![k].floorF)
  for (const [ax, az, bx, bz, lo, hi, sort, one = 0, two = one] of plan.walls) {
    if (sort === 12) continue // a railing, drawn with the furniture
    if (sort === 11) { // between two rooms: each side in the colours of its own
      const w = Math.hypot(bx - ax, bz - az); if (w < .03) continue; const mx = (ax + bx) / 2, mz = (az + bz) / 2, t = Math.atan2(-(bz - az), bx - ax), q = at('w', mx, mz).at(mx, mz, t); for (const [s, c] of [[1, L.tints![one]], [-1, L.tints![two]]] as const) { if (lo < .9) q.box(0, lo, s * .03, w + .06, .9 - lo, .06, c.dado, F.plaster); q.box(0, Math.max(.9, lo), s * .03, w + .06, hi - Math.max(.9, lo), .06, c.wall, F.plaster) } if (lo < .5) cap.at(mx, mz, t).flat(0, 0, 0, w + .12, .12, '#4c4038', F.plain); continue
    } // outside the wall stands on the outline, inside it is painted in two colours
    const w = Math.hypot(bx - ax, bz - az); if (w < .03) continue; const mx = (ax + bx) / 2, mz = (az + bz) / 2, t = Math.atan2(-(bz - az), bx - ax), q = at('w', mx, mz).at(mx, mz, t), T = .24; if (lo < .5) { q.box(0, 0, 0, w + T * .8, .16, T + .06, L.trim, F.marble); q.box(0, .16, 0, w + T * .8, .94, T, L.dado, F.plaster); q.box(0, 1.1, 0, w + T * .8, .07, T + .03, L.trim, F.plain); q.box(0, 1.17, 0, w + T * .8, hi - 1.17, T, L.wall, F.plaster); cap.at(mx, mz, t).flat(0, 0, 0, w + T, T, '#4c4038', F.plain) } else q.box(0, lo, 0, w, hi - lo, T, L.wall, F.plaster)
    q.box(0, hi - .16, 0, w + T, .16, T + .1, L.trim, F.plain)
  }
  // --- above: flat, with domes, or two slopes of wood ---
  const N = 24, circle = (x: number, z: number, r: number) => Array.from({ length: N }, (_, i) => [x + Math.sin(i / N * Math.PI * 2) * r, z + Math.cos(i / N * Math.PI * 2) * r]).flat()
  if (L.gable) { const [a, b, x, z, t, h] = L.gable; roof.at(x, z, t); const n = Math.max(2, Math.round(a / 1.8)), s = Math.hypot(b, h)
    for (const e of [-1, 1]) { const u = e * b; const A: [number, number, number] = [u, H, -a], B: [number, number, number] = [u, H, a], C: [number, number, number] = [0, H + h, a], D: [number, number, number] = [0, H + h, -a]; roof.quad(e > 0 ? [A, B, C, D] : [B, A, D, C], [-e * h / s, -b / s, 0], L.ceil, F.wood, a * 2, s); roof.quad(e > 0 ? [[b, H, a], [-b, H, a], [0, H + h, a], [0, H + h, a]] : [[-b, H, -a], [b, H, -a], [0, H + h, -a], [0, H + h, -a]], [0, 0, -e], L.wall, F.plaster, b * 2, h) }
    for (let i = 0; i <= n; i++) { const v = (i / n - .5) * a * 1.96; roof.box(0, H - .1, v, b * 2, .2, .16, '#6a4526', F.wood); roof.box(0, H + .1, v, .14, h - .2, .14, '#6a4526', F.wood); for (const e of [-1, 1]) { const P = [e * b, H + .02, v], Q = [0, H + h - .04, v]; roof.quad((e > 0 ? [[P[0], P[1], v - .08], [P[0], P[1], v + .08], [Q[0], Q[1], v + .08], [Q[0], Q[1], v - .08]] : [[P[0], P[1], v + .08], [P[0], P[1], v - .08], [Q[0], Q[1], v - .08], [Q[0], Q[1], v + .08]]) as [number, number, number][], [-e * h / s, -b / s, 0], '#6a4526', F.wood, .16, s) } }
  } else {
    sheet(roof, H, plan.outline, L.domes.map(d => circle(d[0], d[1], d[2])), false, L.ceil, F.plaster)
    for (const [x, z, r, c] of L.domes) { const k = 1.02, prof: [number, number][] = []; for (let i = 0; i <= 7; i++) { const t = i / 7 * Math.PI / 2; prof.push([Math.sin(t) * r * k * .97, H + .5 + Math.cos(t) * r * .82]) } roof.at(x, z, 0); roof.lathe(0, 0, [...prof, [r * k, H + .5], [r * k, H]], c, F.plaster, N); roof.lathe(0, 0, [[r * k * .99, H + .62], [r * k * .955, H + .5], [r * k * .99, H + .38]].reverse() as [number, number][], '#fff1d6', F.lamp, N); for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2, s = Math.sin(t), o = Math.cos(t), R = r * .84, y = H + .5 + r * .42, p = (a: number, h: number, q: number): [number, number, number] => [s * q + o * a, y + h, o * q - s * a]; roof.quad([p(.16, -.3, R + .06), p(-.16, -.3, R + .06), p(-.12, .3, R - r * .22), p(.12, .3, R - r * .22)], [-s * .8, -.6, -o * .8], '#e4f1fa', F.lamp, .3, .6) } }
  }
  // --- what stands in it ---
  for (const [kind, x, z, turn, w, d, n] of plan.items) { const shops = L.what === 'shop' || L.civic === 'centre', work = !shops && (L.what === 'hospital' || L.what === 'office' || L.what === 'hotel' || L.what === 'civic'), mill = (L.civic === 'works' || L.civic === 'club' && kind === 'bell') && !!FACTORY[kind], gym = L.civic === 'club' && !!CLUBWARE[kind], f = gym ? CLUBWARE[kind] : mill ? FACTORY[kind] : work ? CIVIC[kind] ?? VENUE[kind] ?? INN[kind] ?? WARD[kind] ?? WARE[kind] ?? GOODS[kind] ?? DRAW[kind] ?? HOLY[kind] : shops ? GOODS[kind] ?? DRAW[kind] ?? WARE[kind] ?? VENUE[kind] ?? HOLY[kind] : HOLY[kind] ?? WARE[kind] ?? DRAW[kind], high = gym ? CLUB_HIGH.has(kind) : mill ? FACTORY_HIGH.has(kind) : CIVIC[kind] && work ? CIVIC_HIGH.has(kind) : VENUE[kind] && work ? VENUE_HIGH.has(kind) : INN[kind] && work ? INN_HIGH.has(kind) : work && (WARD[kind] || GOODS[kind] && !WARE[kind]) ? WARD_HIGH.has(kind) || GOODS_HIGH.has(kind) : shops && GOODS[kind] ? GOODS_HIGH.has(kind) : shops && VENUE[kind] ? VENUE_HIGH.has(kind) : HIGH.has(kind) || WARE_HIGH.has(kind) || HANGS.has(kind), q = at(high ? 'w' : 's', x, z).at(x, z, turn); q.whole = !high; f(q, w, d, n) }
  const names = L.signs.map(([text], i) => L.mixed && i < L.signs.length - 1 ? { text, ...BOARD[[...text].reduce((s, c) => s * 7 + c.charCodeAt(0), 0) % BOARD.length] } : ({ text, bg: i === L.signs.length - 1 ? '#f4efe2' : L.dado.length ? '#5a2a22' : '#2b2522', ink: i === L.signs.length - 1 ? '#3a2c22' : '#ffe9bf' })) as ReturnType<typeof mergeRoom>['names']; if (L.what === 'mosque') names[0].bg = '#1f4f3c'; if (L.what === 'church' || L.what === 'synagogue') names[0].bg = '#2b3a52'; if (L.what === 'gurudwara') names[0].bg = '#23407a'
  return { solid: [geometry(base), geometry(top), ...[...cells].filter(([k]) => k[0] === 'w').map(([, q]) => geometry(q))], shade: [...cells].filter(([k]) => k[0] === 's').map(([, q]) => geometry(q)), caps: geometry(caps), glass: null, blade: null, names,
    boards(cols: number, rows: number) { const g = new THREE.BufferGeometry(), p: number[] = [], n: number[] = [], u: number[] = [], ix: number[] = []; L.signs.forEach(([, x, z, f, y, w], i) => { const h = w * 96 / 512, c = Math.cos(f), s = Math.sin(f), u0 = i % cols / cols, v1 = 1 - Math.floor(i / cols) / rows, e = i * 4; for (const [a, b, U, V] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) { p.push(x + c * a * w / 2 + s * .03, y + b * h / 2, z - s * a * w / 2 + c * .03); n.push(s, 0, c); u.push(u0 + U / cols, v1 - (1 - V) / rows) } ix.push(e, e + 1, e + 2, e, e + 2, e + 3) }); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g } }
}
