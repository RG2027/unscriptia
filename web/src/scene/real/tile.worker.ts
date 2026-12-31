import { either } from '../../files'
import { COURTS } from './courtdata'
import { court, covers, ground, mown, type Court } from './courts'
import { Earcut } from 'three/src/extras/Earcut.js'
import { aside, lower, type Metro } from './viaduct'
import { garden, mall, plus, room, school, worship } from './looks'
import { kerb } from './kerb'
import { frame, inside, yard, type Work } from './sites'
import { beds } from '../tall'

// Turns one packed tile of the real map into shapes for the graphics chip, away from the page, so that nothing stutters.
// The format is written by tools/city/build.py.
const FOOT = 1.4
type Out = { p: number[]; n: number[]; u: number[]; i: number[]; k: number[]; /** Of the house that a corner belongs to: its middle and its half size, in steps of 2 m. */ c: number[] }
const shape = (): Out => ({ p: [], n: [], u: [], i: [], k: [], c: [] })
const pack = (o: Out) => ({ p: new Float32Array(o.p), n: new Int8Array(o.n), u: new Float32Array(o.u), k: new Uint8Array(o.k), c: new Int8Array(o.c), i: o.p.length / 3 > 65535 ? new Uint32Array(o.i) : new Uint16Array(o.i) })
/** The ground is painted from the top down (materials.ts), so what lies on top, which was added last, must be drawn first. */
const flat = (o: Out) => { const i = o.i, r: number[] = []; for (let k = i.length - 3; k >= 0; k -= 3) r.push(i[k], i[k + 1], i[k + 2]); o.i = r; return pack(o) }
const area = (r: number[]) => { let s = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) s += r[j] * r[i + 1] - r[i] * r[j + 1]; return s }

const GOD: [string, RegExp][] = [['M', /masjid|mosque|dargah|jamat ?khana|jamaat|madrasa|musjid|imambara|idgah/i], ['G', /gurud?wara/i], ['A', /agiary|atash|fire temple|dadgah|adaran/i], ['S', /synagogue/i], ['B', /buddh?a |vihar\b|bauddh|stupa|pagoda/i], ['J', /\bjain\b|derasar|jinalay|digamb/i], ['D', /balaji|murug|ayyapp|mariamm|venkate|subram|guruvay|kovil/i], ['C', /church|chapel|cathedral|basilica|\bst\.? |saint|our lady|infant jesus|christ|sacred heart|holy (family|name|spirit)/i], ['T', /mandir|temple|devalay|ganesh|ganpati|hanuman|maruti|\bshiv|mahadev|devi\b|mata\b/i]]
/** The name of a mall, not of a shop in one. */
const MALL = /^[^-,|(]*\bmall\b\W*$|palladium$|market ?city|galleria$/i
const kindOf = (name: string) => GOD.find(q => q[1].test(name))?.[0]
const onWall = (r: number[], x: number, z: number) => { for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const bx = r[i] - r[j], bz = r[i + 1] - r[j + 1], t = Math.max(0, Math.min(1, ((x - r[j]) * bx + (z - r[j + 1]) * bz) / (bx * bx + bz * bz || 1))); if (Math.hypot(x - r[j] - bx * t, z - r[j + 1] - bz * t) < .6) return true } return false }

/** From degrees to metres, as in landmarks.ts, which may not be loaded here. */
const spots = (q: number[]) => q.flatMap((v, i) => i % 2 ? [] : [-1000 - (v - 18.88) * 110690, -2494.4 - (q[i + 1] - 72.85) * 111320 * Math.cos(19.28 * Math.PI / 180)])
/** Dharavi between Sion-Bandra Link Road, 90 Feet Road, 60 Feet Road and the railway. */
const DHARAVI = spots([19.0500, 72.8515, 19.0478, 72.8600, 19.0420, 72.8605, 19.0372, 72.8562, 19.0352, 72.8500, 19.0385, 72.8462, 19.0455, 72.8478])
/** The potters' yard of marks2.ts. */
const KILNS = spots([19.04425, 72.8540])
/** The forest of the Aarey Milk Colony and Film City, east of the highway. */
const AAREY = spots([19.1770, 72.8700, 19.1740, 72.8990, 19.1330, 72.8990, 19.1290, 72.8800, 19.1400, 72.8700, 19.1560, 72.8640])
/** Outlines and boxes of the houses that stand, for finding free ground. */
function solidBoxes(d: number[]) { const out: { a: number; b: number; c: number; d: number; r: number[] }[] = []; for (let i = 0; i < d.length;) { const n = d[i + 1]; out.push({ a: d[i + 2], b: d[i + 3], c: d[i + 4], d: d[i + 5], r: d.slice(i + 6, i + 6 + n * 2) }); i += 6 + n * 2 } return out }
/** holy: places of worship [kind, x, z]. cut: circles x, z, r in which a landmark stands instead of the plain houses. */
function build(buf: ArrayBuffer, cut: number[] = [], holy: [string, number, number][] = [], X = 0, Z = 0, keep: number[] = [], hub: number[] = [], metro: Metro = { way: [], stops: [] }) {
  const v = new DataView(buf); let o = 0
  const u8 = () => v.getUint8(o++), u16 = () => { o += 2; return v.getUint16(o - 2, true) }, i16 = () => { o += 2; return v.getInt16(o - 2, true) / 20 }
  const ring = (n: number) => { const r = new Array<number>(n * 2); for (let i = 0; i < n * 2; i++) r[i] = i16(); return r }
  if (v.getUint32(0, true) !== 0x31435355) throw new Error('not a tile'); o = 4
  const nB = u16(), nR = u16(), nG = u16(), nP = u16(), nT = v.getUint32(o, true); o += 4
  const named = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, buf.byteLength - nT, nT))) as [number, number, number, number, number, number, string, number][]; named.forEach((q, i) => { q[7] = i }); const own = named.filter(q => q[5] < 10 && q[5] === 6)

  /** Where the tank and the hut of the stairs stand on a roof: in the middle, or beside the court or the pool that lies there. */
  const laid = ((COURTS[`${(X - 250) / 500}_${(Z - 250) / 500}`] ?? []) as Court[]).filter(q => q[6] > 0).map(q => [q[1], q[2], q[3], q[4] / 2 + 1.4, q[5] / 2 + 1.6] as [number, number, number, number, number])
  const roofSpot = (r: number[], x: number, z: number): [number, number] | null => { const ok = (a: number, b: number) => !laid.some(q => covers(q, a, b, 2.6)); if (ok(x, z)) return [x, z]; for (let d = 4; d < 60; d += 3) for (let i = 0; i < 16; i++) { const a = x + Math.cos(i * .3927) * d, b = z + Math.sin(i * .3927) * d; if (ok(a, b) && [[-2.6, 0], [2.6, 0], [0, -2.6], [0, 2.6]].every(p => inside(r, a + p[0], b + p[1]))) return [a, b] } return null }

  // --- buildings, in four quarters, so that what is out of view costs little ---
  const quarters = [shape(), shape(), shape(), shape()], solid: number[] = [], /** For each of them its kind, its seed, and the wall and the window column of its front door, counted from 1. */ sorts: number[] = [], /** Houses with homes, whose front door is still to be found: where in the list, and the walls with their first corner in the shape. */ fronts: { h: number; at: number; r: number[]; /** It has a door in any case; a public house only as a hospital. */ open: boolean; q: Out; cx: number; cz: number; walls: number[][]; x0: number; z0: number; x1: number; z1: number }[] = [], tanks: number[] = [], rooms: number[] = [], /** Houses round a courtyard: which one in the list, what it is, and the corners of the courtyard. */ cores: number[] = [], raw = shape(), yards = shape(), works: Work[] = [], lands: number[][] = [], whole: number[][] = [], lost: number[][] = []
  for (let b = 0; b < nB; b++) {
    const n = u8(), kh = u8(), hc = u8(), seed = u8(), rings = [ring(n)]; let kind = kh & 15, h = hc > 100 ? 100 + (hc - 100) * 2 : hc
    for (let i = kh >> 4; i > 0; i--) rings.push(ring(u8()))
    let cx = 0, cz = 0; for (let i = 0; i < n * 2; i += 2) { cx += rings[0][i] / n; cz += rings[0][i + 1] / n }
    let gone = false; for (let i = 0; i < cut.length; i += 3) if (Math.hypot(cx - cut[i], cz - cut[i + 1]) < cut[i + 2]) gone = true; if (gone) { lost.push(rings[0]); continue }
    if (metro.way.length || metro.stops.length) { const q = aside(metro, rings, cx, cz, kind === 5); if (q === true) { lost.push(rings[0]); continue } if (q) h = Math.min(h, q); cx = cz = 0; for (let i = 0; i < n * 2; i += 2) { cx += rings[0][i] / n; cz += rings[0][i + 1] / n } }
    if (kind === 1 && h < 24 && inside(DHARAVI, cx + X, cz + Z) && Math.abs(area(rings[0])) < 1100) { kind = 0; h = 3.4 + seed % 3 * 2.7 + seed % 7 * .1 } // workshops and homes of one to three floors
    whole.push(rings[0]); if (kind === 7) { const r = rings[0], xs = r.filter((_, i) => !(i % 2)), zs = r.filter((_, i) => i % 2); frame(raw, r, h, seed, Earcut.triangulate(r, undefined as any, 2), cx, cz); works.push({ r, h, seed, cx, cz }); solid.push(h, n, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), ...r); sorts.push(7, seed, 0, 0); continue } // not finished yet: see sites.ts
    { // houses of worship and malls have a look of their own
      const r = rings[0], xs = r.filter((_, i) => !(i % 2)), zs = r.filter((_, i) => i % 2), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), A = Math.abs(area(r)) / 2, sign = own.find(q => q[0] > x0 - 1 && q[0] < x1 + 1 && q[2] > z0 - 1 && q[2] < z1 + 1 && onWall(r, q[0], q[2])), god = kind === 6 || sign?.[5] === 6 && h < 11 && A < 420 && kind !== 2 && kind !== 3
      const done = (H: number) => { solid.push(H, n, x0, z0, x1, z1, ...r); sorts.push(6, seed, 0, 0) }, cutting = () => Earcut.triangulate(r, undefined as any, 2)
      if (god && A > 5) { const spot = holy.find(q => q[0] !== 'X' && q[1] > x0 - 2 && q[1] < x1 + 2 && q[2] > z0 - 2 && q[2] < z1 + 2), t = sign && sign[5] === 6 ? kindOf(sign[6]) ?? spot?.[0] : spot?.[0]; done(worship(raw, r, h, seed, cutting(), t ?? 'T', sign ? sign[3] : null)); continue }
      if (A > 900 && kind !== 4 && (holy.some(q => q[0] === 'X' && q[1] > x0 && q[1] < x1 && inside(r, q[1], q[2])) || kind === 3 && named.some(q => q[5] === 3 && MALL.test(q[6]) && q[0] > x0 - 1 && q[0] < x1 + 1 && q[2] > z0 - 1 && q[2] < z1 + 1 && onWall(r, q[0], q[2])))) { done(mall(raw, r, Math.min(h, 40), seed, cutting(), named.find(q => q[5] < 10 && q[0] > x0 - 1 && q[0] < x1 + 1 && q[2] > z0 - 1 && q[2] < z1 + 1 && /mall|cent|city|palladium|orbit|drive/i.test(q[6]) && onWall(r, q[0], q[2]))?.[3] ?? null)); continue }
    }
    const q = quarters[(cx > 0 ? 1 : 0) + (cz > 0 ? 2 : 0)], flat = kind === 1 || kind === 2 || kind === 3 || kind === 5, top = flat && h > 5 ? h - .7 : h, size = Math.abs(area(rings[0])) / 2
    const walls: number[][] = []
    rings.forEach((r, ri) => {
      const s = (area(r) > 0 ? 1 : -1) * (ri ? -1 : 1), m = r.length
      for (let i = 0; i < m; i += 2) {
        const from = s > 0 ? (i + 2) % m : i, to = s > 0 ? i : (i + 2) % m, x0 = r[from], z0 = r[from + 1], x1 = r[to], z1 = r[to + 1], w = Math.hypot(x1 - x0, z1 - z0); if (w < .05) continue // always from left to right as seen from the street, so that the boards can be read
        const nx = -(z1 - z0) / w * 127, nz = (x1 - x0) / w * 127, cells = w < 1.7 ? 0 : Math.max(1, Math.round(w / (kind === 4 ? 5 : kind === 3 ? 1.9 : 2.7) + 1e-4)), a = q.p.length / 3; if (!ri && kind < 6 && cells) { const c = cells >> 1, t = (c + .5) / cells; if (c < 126) walls.push([i / 2, c, a, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, nx / 127, nz / 127, w]) }
        q.p.push(x0, 0, z0, x1, 0, z1, x1, h, z1, x0, h, z0); for (let c = 0; c < 4; c++) { q.n.push(nx, 0, nz, 0); q.k.push(kind, seed, Math.min(255, h), (i * 37 + ri * 11) & 255) }
        q.u.push(0, 0, cells, 0, cells, h, 0, h); q.i.push(a, a + 1, a + 2, a, a + 2, a + 3)
      }
    })
    const flatR = rings.flat(), holes: number[] = []; let at = n; for (let i = 1; i < rings.length; i++) { holes.push(at); at += rings[i].length / 2 }
    const tri = Earcut.triangulate(flatR, holes.length ? holes : undefined as any, 2), a = q.p.length / 3
    for (let i = 0; i < flatR.length; i += 2) { q.p.push(flatR[i], top, flatR[i + 1]); q.n.push(0, 127, 0, 0); q.u.push(flatR[i], flatR[i + 1]); q.k.push(kind | 32, seed, Math.min(255, h), 0) }
    for (let i = 0; i < tri.length; i += 3) { const [A, B, C] = [tri[i], tri[i + 1], tri[i + 2]], up = (flatR[B * 2] - flatR[A * 2]) * (flatR[C * 2 + 1] - flatR[A * 2 + 1]) - (flatR[B * 2 + 1] - flatR[A * 2 + 1]) * (flatR[C * 2] - flatR[A * 2]) < 0; q.i.push(a + A, a + (up ? B : C), a + (up ? C : B)) }
    if (kind === 6 && size > 12) { // the tower of a temple
      const R = Math.min(3.4, Math.sqrt(size) * .32), H = R * 2.6; for (let i = 0; i < 8; i++) { const t0 = i / 8 * 6.2832, t1 = (i + 1) / 8 * 6.2832; for (const [r0, y0, r1, y1] of [[R, h, R * .82, h + H * .45], [R * .82, h + H * .45, .05, h + H]]) { const e = q.p.length / 3; q.p.push(cx + Math.cos(t0) * r0, y0, cz + Math.sin(t0) * r0, cx + Math.cos(t1) * r0, y0, cz + Math.sin(t1) * r0, cx + Math.cos(t1) * r1, y1, cz + Math.sin(t1) * r1, cx + Math.cos(t0) * r1, y1, cz + Math.sin(t0) * r1); for (let c = 0; c < 4; c++) { q.n.push(Math.cos((t0 + t1) / 2) * 116, 50, Math.sin((t0 + t1) / 2) * 116, 0); q.u.push(0, 0); q.k.push(38, seed, 9, 1) } q.i.push(e, e + 2, e + 1, e, e + 3, e + 2) } }
    } else if (flat && size > 40 && h > 6) { let bx = Infinity, on = false; for (let i = 0, j = n * 2 - 2; i < n * 2; j = i, i += 2) { const r = rings[0]; if (r[i + 1] > cz !== r[j + 1] > cz && cx < (r[j] - r[i]) * (cz - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; bx = Math.min(bx, Math.hypot(r[i] - cx, r[i + 1] - cz)) } const g = on && bx > 2.4 ? roofSpot(rings[0], cx, cz) : null; if (g) { tanks.push(g[0] + 1.1, top, g[1]); if (h > 14) rooms.push(g[0] - 1.2, top, g[1] + .4, Math.atan2(rings[0][2] - rings[0][0], rings[0][3] - rings[0][1])) } }
    const xs = rings[0].filter((_, i) => !(i % 2)), zs = rings[0].filter((_, i) => i % 2); solid.push(h, n, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), ...rings[0]); sorts.push(rings.length > 1 ? 5 : kind, seed, 0, 0); if (rings.length > 1) { const all = rings.slice(1).flat(); cores.push(sorts.length / 4 - 1, kind, all.length, ...all) }
    const near = (v: number) => Math.max(-127, Math.min(127, Math.round(v / 2))), mid = [near(cx), near(cz), near(Math.max(...xs.map((x, i) => Math.hypot(x - cx, zs[i] - cz)))), 0]; while (q.c.length < q.k.length) q.c.push(...mid)
    const xs0 = Math.min(...xs), zs0 = Math.min(...zs), xs1 = Math.max(...xs), zs1 = Math.max(...zs), court = rings.slice(1).flat(), wing = (w: number[]) => { let d = 99; for (let i = 0; i < court.length; i += 2) d = Math.min(d, (w[3] - court[i]) * w[5] + (w[4] - court[i + 1]) * w[6]); return d } // of a house round a courtyard one enters the wing that is deep enough for rooms
    const named_ = (kind === 5 || rings.length > 1) && named.some(q => q[5] < 10 && (rings.length === 1 || /hospital|nursing/i.test(q[6])) && q[1] < 6 && q[0] > xs0 - 1 && q[0] < xs1 + 1 && q[2] > zs0 - 1 && q[2] < zs1 + 1 && onWall(rings[0], q[0], q[2])) // it is entered below its name
    if (walls.length && !(named_ && rings.length > 1)) fronts.push({ h, at: sorts.length - 4, r: rings[0], open: kind < 6 && !named_, q, cx, cz, walls: court.length && walls.some(w => wing(w) > 4.5) ? walls.filter(w => wing(w) > 4.5) : walls, x0: xs0, z0: zs0, x1: xs1, z1: zs1 })
  }

  // --- roads ---
  type Road = { c: number; f: number; w: number; r: number[]; y: number[] | null; s: number[]; L: number; za: number; zb: number }
  const roads: Road[] = []
  for (let k = 0; k < nR; k++) {
    const c = u8(), f = u8(), w = u8() / 10, n = u8(), r = ring(n), y = f & 2 ? Array.from({ length: n }, () => u8() / 10) : null, s = [0]
    for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(r[i * 2] - r[i * 2 - 2], r[i * 2 + 1] - r[i * 2 - 1])); 
    if (y && metro.way.length) lower(metro, r, y, w / 2); roads.push({ c, f, w: w / 2, r, y, s, L: s[n - 1], za: 0, zb: 0 })
  }
  // --- the front door of every house with homes: in the wall that looks to the nearest road, and not against the house next door. It is painted by the wall itself (materials.ts), so it costs no shapes. ---
  if (fronts.length) {
    const G = 25, way = new Map<number, number[][]>(), near = new Map<number, number[][]>(), put = (m: Map<number, number[][]>, x0: number, z0: number, x1: number, z1: number, v: number[]) => { for (let i = Math.floor(x0 / G); i <= Math.floor(x1 / G); i++) for (let j = Math.floor(z0 / G); j <= Math.floor(z1 / G); j++) { const k = i * 1000 + j, l = m.get(k); if (l) l.push(v); else m.set(k, [v]) } }
    for (const q of roads) if (!q.y) for (let i = 2; i < q.r.length; i += 2) { const [a, b, c, d] = [q.r[i - 2], q.r[i - 1], q.r[i], q.r[i + 1]], k = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / G)); for (let j = 0; j < k; j++) { const s = [a + (c - a) * j / k, b + (d - b) * j / k, a + (c - a) * (j + 1) / k, b + (d - b) * (j + 1) / k, q.w]; put(way, Math.min(s[0], s[2]) - 20, Math.min(s[1], s[3]) - 20, Math.max(s[0], s[2]) + 20, Math.max(s[1], s[3]) + 20, s) } }
    for (const r of whole) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]) } put(near, x0, z0, x1, z1, r) }
    const shops = named.filter(q => q[5] === 3 && q[1] < 6), ill = named.filter(q => beds(q[6], q[5])); for (const f of fronts) { let best = 1e9, to: number[] | null = null; const care = (f.x1 - f.x0) * (f.z1 - f.z0) < 90 ? [] : ill.filter(q => q[0] > f.x0 - 1 && q[0] < f.x1 + 1 && q[2] > f.z0 - 1 && q[2] < f.z1 + 1 && onWall(f.r, q[0], q[2])); if (!f.open && !care.length) continue; for (const w of f.walls) { const x = w[3] + w[5] * 1.1, z = w[4] + w[6] * 1.1, k = Math.floor(x / G) * 1000 + Math.floor(z / G); let d = 45; for (const [a, b, c, e, h] of way.get(k) ?? []) { const bx = c - a, bz = e - b, t = Math.max(0, Math.min(1, ((x - a) * bx + (z - b) * bz) / (bx * bx + bz * bz || 1))); d = Math.min(d, Math.hypot(x - a - bx * t, z - b - bz * t) - h) } d -= Math.min(6, w[7]) * .35; if (d < best && shops.some(q => Math.abs(q[0] - w[3]) < 2.6 && Math.abs(q[2] - w[4]) < 2.6)) d += 30 /* not where the board of a shop hangs */; if (care.some(q => Math.abs((q[0] - w[3]) * w[5] + (q[2] - w[4]) * w[6]) < 1 && Math.abs((q[0] - w[3]) * w[6] - (q[2] - w[4]) * w[5]) < w[7] / 2 + .3)) d -= 40 /* a hospital is entered below its name */; if (d < best) { if (near.get(k)?.some(r => r !== f.r && inside(r, x, z))) d += 60; if (d < best) { best = d; to = w } } }
      if (to) { sorts[f.at + 2] = to[0] + 1; sorts[f.at + 3] = to[1] + 1; for (let c = 0; c < 4; c++) f.q.c[(to[2] + c) * 4 + 3] = (to[1] + 1) * (care.length ? -1 : 1); for (const q of named) if (care.length && f.h > 4.8 && q[5] < 10 && q[1] < 4 && Math.hypot(q[0] - to[3], q[2] - to[4]) < 4.4) q[1] = 4 /* no board over the band with the cross */ } }
  }
  const wide = new Map<string, number>(), arms = new Map<string, number>(), key = (x: number, z: number) => Math.round(x * 20) + ',' + Math.round(z * 20)
  for (const q of roads) if (!q.y) for (const i of [0, q.r.length - 2]) { const k = key(q.r[i], q.r[i + 1]); wide.set(k, Math.max(wide.get(k) ?? 0, q.w)) }
  for (const q of roads) { const e = q.r.length - 2; if (q.f & 8) q.za = Math.min(q.L * .45, (wide.get(key(q.r[0], q.r[1])) ?? 3) + 1.8); if (q.f & 16) q.zb = Math.min(q.L * .45, (wide.get(key(q.r[e], q.r[e + 1])) ?? 3) + 1.8) }
  for (const q of roads) if (q.c <= 5) for (const i of [0, q.r.length - 2]) { const k = key(q.r[i], q.r[i + 1]); arms.set(k, (arms.get(k) ?? 0) + 1) }
  const walk = shape(), tar = shape(), deck = shape(), extra = shape()
  /** One ribbon along a line, mitred at the bends. u: metres across, metres along; then half width, length, both zebra places. */
  const ribbon = (o: Out, q: Road, w: number, lift: number) => {
    const n = q.r.length / 2, a = o.p.length / 3
    for (let i = 0; i < n; i++) {
      const p = Math.max(0, i - 1), e = Math.min(n - 1, i + 1), x = q.r[i * 2], z = q.r[i * 2 + 1]
      let ax = x - q.r[p * 2], az = z - q.r[p * 2 + 1], bx = q.r[e * 2] - x, bz = q.r[e * 2 + 1] - z; const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; ax /= la; az /= la; bx /= lb; bz /= lb; if (!i) { ax = bx; az = bz } if (i === n - 1) { bx = ax; bz = az }
      let mx = ax + bx, mz = az + bz; const lm = Math.hypot(mx, mz) || 1; mx /= lm; mz /= lm; const k = w / Math.max(.5, mx * ax + mz * az), y = (q.y ? q.y[i] : 0) + lift
      o.p.push(x + mz * k, y, z - mx * k, x - mz * k, y, z + mx * k); o.n.push(0, 127, 0, 0, 0, 127, 0, 0); o.u.push(w, q.s[i], w, q.L, -w, q.s[i], w, q.L); for (let j = 0; j < 2; j++) o.k.push(q.c, q.f & 31, Math.round(q.za * 10), Math.round(q.zb * 10))
      if (i) o.i.push(a + i * 2 - 2, a + i * 2 - 1, a + i * 2, a + i * 2 - 1, a + i * 2 + 1, a + i * 2)
    }
  }
  const disc = (o: Out, x: number, z: number, r: number, c: number, y: number) => { const a = o.p.length / 3; o.p.push(x, y, z); o.n.push(0, 127, 0, 0); o.u.push(0, 0, 0, 0); o.k.push(c, 64, 0, 0); for (let i = 0; i <= 10; i++) { const t = i / 10 * 6.2832; o.p.push(x + Math.cos(t) * r, y, z + Math.sin(t) * r); o.n.push(0, 127, 0, 0); o.u.push(0, 0, 0, 0); o.k.push(c, 64, 0, 0); if (i) o.i.push(a, a + i + 1, a + i) } }
  const slab = (x: number, z: number, y0: number, y1: number, hw: number, hd: number, turn: number, tone: number) => { const c = Math.cos(turn), s = Math.sin(turn), P = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]); for (let i = 0; i < 4; i++) { const A = P[i], B = P[(i + 1) % 4], e = extra.p.length / 3, L = Math.hypot(B[0] - A[0], B[1] - A[1]); extra.p.push(A[0], y0, A[1], B[0], y0, B[1], B[0], y1, B[1], A[0], y1, A[1]); for (let k = 0; k < 4; k++) { extra.n.push((B[1] - A[1]) / L * 127, 0, -(B[0] - A[0]) / L * 127, 0); extra.u.push(0, 0); extra.k.push(tone, tone, tone, 255) } extra.i.push(e, e + 2, e + 1, e, e + 3, e + 2) } }
  /** The ground on both sides of a road, up to `w` metres from its middle: across, along; then the kind 11, where the footpath ends, a number for its paving, the class of the road. */
  const strip = (o: Out, q: Road, w: number) => {
    const n = q.r.length / 2, a = o.p.length / 3, luck = Math.abs(Math.round((q.r[0] + X) * 3 + (q.r[1] + Z) * 7)) % 251
    for (let i = 0; i < n; i++) {
      const p = Math.max(0, i - 1), e = Math.min(n - 1, i + 1), x = q.r[i * 2], z = q.r[i * 2 + 1]; let ax = x - q.r[p * 2], az = z - q.r[p * 2 + 1], bx = q.r[e * 2] - x, bz = q.r[e * 2 + 1] - z; const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; ax /= la; az /= la; bx /= lb; bz /= lb; if (!i) { ax = bx; az = bz } if (i === n - 1) { bx = ax; bz = az }
      let mx = ax + bx, mz = az + bz; const lm = Math.hypot(mx, mz) || 1; mx /= lm; mz /= lm; const k = w / Math.max(.6, mx * ax + mz * az)
      o.p.push(x + mz * k, .012, z - mx * k, x - mz * k, .012, z + mx * k); o.n.push(0, 127, 0, 0, 0, 127, 0, 0); o.u.push(w, q.s[i], -w, q.s[i]); for (let j = 0; j < 2; j++) o.k.push(11, Math.min(255, Math.round(q.w * 10)), luck, q.c); if (i) o.i.push(a + i * 2 - 2, a + i * 2 - 1, a + i * 2, a + i * 2 - 1, a + i * 2 + 1, a + i * 2)
    }
  }
  /** The ground at the foot of a house, a metre and a half wide: metres from the wall, metres along it. */
  const foot = (o: Out, r: number[]) => {
    const s = area(r) > 0 ? 1 : -1, m = r.length, luck = Math.abs(Math.round((r[0] + X) * 5 + (r[1] + Z) * 11)) % 251; for (let i = 0; i < m; i += 2) {
      const j = (i + 2) % m, x0 = r[i], z0 = r[i + 1], x1 = r[j], z1 = r[j + 1], w = Math.hypot(x1 - x0, z1 - z0); if (w < 1.2) continue; const ux = (x1 - x0) / w, uz = (z1 - z0) / w, nx = uz * s * 1.5, nz = -ux * s * 1.5, a = o.p.length / 3
      o.p.push(x0, .014, z0, x1, .014, z1, x1 + nx + ux * 1.5, .014, z1 + nz + uz * 1.5, x0 + nx - ux * 1.5, .014, z0 + nz - uz * 1.5); o.u.push(0, 0, 0, w, 1.5, w + 1.5, 1.5, -1.5); for (let k = 0; k < 4; k++) { o.n.push(0, 127, 0, 0); o.k.push(12, 0, luck, 0) } if (s > 0) o.i.push(a, a + 1, a + 2, a, a + 2, a + 3); else o.i.push(a, a + 2, a + 1, a, a + 3, a + 2)
    }
  }
  const edges: number[] = [], posts: number[] = []
  for (const q of roads.sort((a, b) => b.c - a.c)) {
    const foot = q.w >= 3.5 && q.c <= 5, w = foot ? q.w - FOOT : q.w, y = q.c <= 3 ? .06 : q.c <= 5 ? .045 : .03, e = q.r.length - 2
    if (foot) { ribbon(q.y ? deck : walk, q, q.w, .02); if (!q.y) { disc(walk, q.r[0], q.r[1], q.w, q.c, .02); disc(walk, q.r[e], q.r[e + 1], q.w, q.c, .02) } }
    ribbon(q.y ? deck : tar, q, w, y); if (!q.y && q.w > 1) { disc(tar, q.r[0], q.r[1], w, q.c, y); disc(tar, q.r[e], q.r[e + 1], w, q.c, y) }
    edges.push(q.c, q.f, q.w, q.L, q.za, q.zb, q.r.length / 2, q.y ? 1 : 0, ...q.r, ...(q.y ?? []))
    for (const [bit, i, j] of [[32, 0, 2], [64, e, e - 2]]) if (q.f & bit) { // the mouth of an underpass or a tunnel: two walls, a beam, and the dark behind them
      const x = q.r[i], z = q.r[i + 1], L = Math.hypot(q.r[j] - x, q.r[j + 1] - z) || 1, dx = (q.r[j] - x) / L, dz = (q.r[j + 1] - z) / L, t = Math.atan2(dx, dz), W = q.w + .5
      for (const s of [1, -1]) slab(x + dz * W * s + dx * 1.6, z - dx * W * s + dz * 1.6, 0, 5.3, .35, 2.4, t, 150); slab(x + dx * .4, z + dz * .4, 4.3, 5.9, W + .3, .5, t, 172); slab(x, z, 0, 4.4, W, .1, t, 14)
    }
    if (q.y) { // a flyover: parapets, the edge of the deck, solid sides where it is low, and pillars below
      const busy = q.c > 5 ? [false, false] : [0, e].map(i => (arms.get(key(q.r[i], q.r[i + 1])) ?? 0) > 2); if (q.c <= 5) for (const i of [0, e]) if ((busy[i ? 1 : 0] || q.w < 5) && q.y[i / 2] > .1) disc(deck, q.r[i], q.r[i + 1], w, q.c & 31, q.y[i / 2] + y - .01)
      for (const s of [1, -1]) for (let i = 1; i < q.r.length / 2; i++) { const x0 = q.r[i * 2 - 2], z0 = q.r[i * 2 - 1], x1 = q.r[i * 2], z1 = q.r[i * 2 + 1], L = Math.hypot(x1 - x0, z1 - z0) || 1, ox = (z1 - z0) / L * s * q.w, oz = -(x1 - x0) / L * s * q.w, a = extra.p.length / 3, open = busy[0] && q.s[i - 1] < q.w + 4 || busy[1] && q.L - q.s[i] < q.w + 4, low = (h: number) => q.c <= 5 && h < 3.4 ? 0 : Math.max(0, h - (q.c > 5 ? .35 : 1.1)), up = q.c > 5 ? 1.1 : open ? .02 : .85; if (q.y[i - 1] + q.y[i] < .3 && q.c <= 5) continue; extra.p.push(x0 + ox, low(q.y[i - 1]), z0 + oz, x1 + ox, low(q.y[i]), z1 + oz, x1 + ox, q.y[i] + up, z1 + oz, x0 + ox, q.y[i - 1] + up, z0 + oz); for (let k = 0; k < 4; k++) { extra.n.push(ox / q.w * 127, 0, oz / q.w * 127, 0); extra.u.push(0, 0); if (q.c > 5) extra.k.push(146, 166, 176, 255); else extra.k.push(168, 168, 168, 255) } extra.i.push(a, a + 1, a + 2, a, a + 2, a + 3) }
      const a = extra.p.length / 3; for (let i = 0; i < q.r.length / 2; i++) { const p = Math.max(0, i - 1), n = Math.min(q.r.length / 2 - 1, i + 1), dx = q.r[n * 2] - q.r[p * 2], dz = q.r[n * 2 + 1] - q.r[p * 2 + 1], L = Math.hypot(dx, dz) || 1, yy = Math.max(.03, q.y[i] - (q.c > 5 ? .35 : 1.1)); for (const s of [1, -1]) { extra.p.push(q.r[i * 2] + dz / L * q.w * s, yy, q.r[i * 2 + 1] - dx / L * q.w * s); extra.n.push(0, -127, 0, 0); extra.u.push(0, 0); extra.k.push(130, 128, 124, 255) } if (i) extra.i.push(a + i * 2 - 2, a + i * 2, a + i * 2 - 1, a + i * 2 - 1, a + i * 2, a + i * 2 + 1) }
      let last = -20; for (let i = 0; i < q.r.length / 2; i++) if (q.y[i] > 3.4 && q.s[i] - last > (q.c > 5 ? 14 : 24)) { last = q.s[i]; const j = Math.min(q.r.length / 2 - 1, i + 1), t = Math.atan2(q.r[j * 2] - q.r[i * 2 - (j === i ? 2 : 0)], q.r[j * 2 + 1] - q.r[i * 2 + 1 - (j === i ? 2 : 0)]); slab(q.r[i * 2], q.r[i * 2 + 1], 0, q.y[i] - 1, q.c > 5 ? .22 : Math.min(1.5, q.w * .4), q.c > 5 ? .22 : .7, t, 150) }
    } else if (q.za || q.zb) for (const [d, i, j] of [[q.za, 0, 1], [q.zb, q.r.length / 2 - 1, -1]] as const) if (d) { // signal posts on the left, where drivers look
      const at = pointAt(q, i ? q.L - d : d), o = q.w - .35; posts.push(at[0] - at[3] * j * o + at[2] * j * 2.2, at[1] + at[2] * j * o + at[3] * j * 2.2, Math.atan2(at[2] * j, at[3] * j), q.r[i * 2], q.r[i * 2 + 1], at[0], at[1], q.w) }
  }
  function pointAt(q: Road, d: number) { let i = 1; while (i < q.s.length - 1 && q.s[i] < d) i++; const L = q.s[i] - q.s[i - 1] || 1, k = (d - q.s[i - 1]) / L, dx = (q.r[i * 2] - q.r[i * 2 - 2]) / L, dz = (q.r[i * 2 + 1] - q.r[i * 2 - 1]) / L; return [q.r[i * 2 - 2] + dx * k * L, q.r[i * 2 - 1] + dz * k * L, dx, dz] }

  // --- the ground: grass, sand, water and so on. Water is kept apart, it moves. ---
  // From the top down: parks and fields, the ground at the foot of the houses, the strips along the roads, and the ground of the town below all of them.
  const land = shape(), water = shape(), town = shape(), home = shape(), greens: number[][] = [], waters: number[][] = []
  for (const q of roads) { const wide = q.y || q.c > 5 || q.L < 1 ? 0 : q.c < 2 ? 3 : q.w >= 3.5 ? 6 : 3.4; if (wide) strip(town, q, q.w + wide) }
  for (const r of whole) if (Math.abs(area(r)) > 110) foot(town, r)
  for (let g = 0; g < nG; g++) {
    const kind = u8(), n = u8(), rings = Array.from({ length: n }, () => ring(u16())), all = rings.flat(), holes: number[] = []; let at = rings[0].length / 2; for (let i = 1; i < n; i++) { holes.push(at); at += rings[i].length / 2 } if (kind === 10) lands.push(rings[0]); if (kind === 1) greens.push(rings[0]); if (kind === 0) waters.push(rings[0])
    const o2 = !kind ? water : kind === 6 || kind === 9 ? home : land, a = o2.p.length / 3, tri = Earcut.triangulate(all, holes.length ? holes : undefined as any, 2)
    for (let i = 0; i < all.length; i += 2) { o2.p.push(all[i], kind === 9 ? .004 : .008 + kind * .0008, all[i + 1]); o2.n.push(0, 127, 0, 0); o2.u.push(all[i], all[i + 1]); o2.k.push(kind, 0, 0, 0) }
    for (let i = 0; i < tri.length; i += 3) { const [A, B, C] = [tri[i], tri[i + 1], tri[i + 2]], up = (all[B * 2] - all[A * 2]) * (all[C * 2 + 1] - all[A * 2 + 1]) - (all[B * 2 + 1] - all[A * 2 + 1]) * (all[C * 2] - all[A * 2]) < 0; o2.i.push(a + A, a + (up ? B : C), a + (up ? C : B)) }
  }
  for (const o of [town, land]) { const a = home.p.length / 3; for (const k of ['p', 'n', 'u', 'k'] as const) for (const v of o[k]) home[k].push(v); for (const i of o.i) home.i.push(a + i) }
  const boards = (named as any[]).filter(q => !lost.some(r => { for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const bx = r[i] - r[j], bz = r[i + 1] - r[j + 1], t = Math.max(0, Math.min(1, ((q[0] - r[j]) * bx + (q[2] - r[j + 1]) * bz) / (bx * bx + bz * bz || 1))); if (Math.hypot(q[0] - r[j] - bx * t, q[2] - r[j + 1] - bz * t) < 1.5) return true } return false })) // no name boards on houses that are not there
  const care = boards.filter(q => q[5] < 10 && /hospital|nursing home|maternity|medical cent/i.test(q[6]) && !/dent|eye|skin|hair|animal|\bvet/i.test(q[6])), learn = boards.filter(q => (q[5] === 5 || q[5] === 19) && /school|vidyalaya|vidya ?mandir|high ?sch|college|convent/i.test(q[6])), parks = boards.filter(q => q[5] === 11 && !/cemet|kabra|smash|burial|farm|golf|race|graveyard/i.test(q[6]))
  const fields = (COURTS[`${(X - 250) / 500}_${(Z - 250) / 500}`] ?? []) as Court[], used = fields.map(ground).filter(g => !!g), floors = shape() // courts and pools
  if (care.length || learn.length || parks.length || fields.length) {
    const houses = solidBoxes(solid), free = (x: number, z: number, m: number) => { if (Math.abs(x) > 249 - m || Math.abs(z) > 249 - m || used.some(g => covers(g, x, z, m))) return false; for (const q of houses) if (x > q.a - m && x < q.c + m && z > q.b - m && z < q.d + m && (m > 1 || inside(q.r, x, z))) return false; for (const q of roads) if (!q.y) { for (let i = 2; i < q.r.length; i += 2) { const ax = q.r[i - 2], az = q.r[i - 1], bx = q.r[i] - ax, bz = q.r[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1))); if (Math.hypot(x - ax - bx * t, z - az - bz * t) < q.w + m) return false } } for (let c = 0; c < cut.length; c += 3) if (Math.hypot(x - cut[c], z - cut[c + 1]) < cut[c + 2] + m) return false; return true }, edge = (x: number, z: number) => Math.abs(x) > 249.8 || Math.abs(z) > 249.8
    care.forEach(q => plus(raw, q[0], q[1] + .9, q[2], q[3])); learn.slice(0, 6).forEach((q, i) => school(yards, q[0], q[2], q[3] + (q[5] === 19 ? Math.PI : 0), i + Math.round(q[0]), free))
    const did = new Set<number[]>(); for (const q of parks) { const g = greens.filter(r => !did.has(r) && (inside(r, q[0], q[2]) || onWall(r, q[0], q[2]))).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0]; if (g) { did.add(g); garden(yards, g, q[6], Math.round(q[0] * 3), free, edge, fields.some(c => c[0] === 'g' && inside(g, c[1], c[2]))) } }
    for (const q of fields) { const g = ground(q), own = g ? used.findIndex(u => u[0] === g[0] && u[1] === g[1]) : -1, mine = own < 0 ? null : used.splice(own, 1)[0]; court(yards, floors, q, free, r => Earcut.triangulate(r, undefined as any, 2)); if (mine) used.push(mine) }
    const a = home.p.length / 3; for (const k of ['p', 'n', 'u', 'k'] as const) for (const v of floors[k]) home[k].push(v); for (const i of floors.i) home.i.push(a + i)
  }
  if (works.length || lands.length) { // fences keep off the roads, and off the cut at the edge of the tile
    const road = (x: number, z: number) => { let d = 1e9; for (const q of roads) if (!q.y) for (let i = 2; i < q.r.length; i += 2) { const ax = q.r[i - 2], az = q.r[i - 1], bx = q.r[i] - ax, bz = q.r[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1))); d = Math.min(d, Math.hypot(x - ax - bx * t, z - az - bz * t) - q.w) } return d }
    yard(yards, works, lands, whole, road, (x, z) => Math.abs(x) > 249.8 || Math.abs(z) > 249.8)
  }
  const points: number[][] = [[], [], [], [], [], []]
  for (let i = 0; i < nP; i++) { const k = u8(), val = u8(), x = i16(), z = i16(); let on = !(k < 2 && used.some(g => covers(g, x, z, .6))); for (let c = 0; c < cut.length; c += 3) if (Math.hypot(x - cut[c], z - cut[c + 1]) < cut[c + 2]) on = false; if (on) (points[k] ??= []).push(x, z, val) }
  if ([[-250, -250], [250, -250], [250, 250], [-250, 250], [0, 0], [-125, 0], [125, 0], [0, 125], [0, -125]].some(q => inside(DHARAVI, q[0] + X, q[1] + Z))) { // the lanes of Dharavi are full: rooms and workshops between the houses that the map knows
    const houses = solidBoxes(solid), lines = roads.filter(q => !q.y), step = 7.4; for (let i = 0; i < 67; i++) for (let j = 0; j < 67; j++) { const s0 = Math.sin(i * 12.9898 + j * 78.233 + X * .37 + Z * .71) * 43758.5453, a = s0 - Math.floor(s0), b = (a * 97.13) % 1, c = (a * 31.7) % 1, x = -246 + i * step + a, z = -246 + j * step + b; if (Math.max(Math.abs(x), Math.abs(z)) > 246 || c < .08 || !inside(DHARAVI, x + X, z + Z)) continue; const m = 3.5; if (houses.some(q => x > q.a - m && x < q.c + m && z > q.b - m && z < q.d + m) || [...waters, ...greens].some(r => inside(r, x, z))) continue
      let turn = 0, on = true, best = 1e9; for (let k = 0; k < cut.length; k += 3) if (Math.hypot(x - cut[k], z - cut[k + 1]) < cut[k + 2] + 4) on = false; if (Math.hypot(x + X - KILNS[0], z + Z - KILNS[1]) < 15) on = false; if (!on) continue; for (const q of lines) for (let k = 2; k < q.r.length; k += 2) { const ax = q.r[k - 2], az = q.r[k - 1], bx = q.r[k] - ax, bz = q.r[k + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1))), dx = ax + bx * t - x, dz = az + bz * t - z, d = Math.hypot(dx, dz) - q.w; if (d < best) { best = d; turn = Math.atan2(dx, dz) } } if (best < 4.6) continue
      const w = 5.4 + b * 1.3, d = 4.8 + c * 1.3; turn = Math.round(turn / 1.5708) * 1.5708 + (a - .5) * .16; const h = room(raw, x, z, w, d, turn, i * 71 + j), C = Math.cos(turn), S = Math.sin(turn), ring = [[-w, -d], [w, -d], [w, d], [-w, d]].flatMap(([p, q]) => [x + p / 2 * C + q / 2 * S, z - p / 2 * S + q / 2 * C]); solid.push(h, 4, x - 4, z - 4, x + 4, z + 4, ...ring); sorts.push(0, i * 71 + j & 255, 0, 0) }
  }
  if ([[-250, -250], [250, -250], [250, 250], [-250, 250], [0, 0]].some(q => inside(AAREY, q[0] + X, q[1] + Z))) { // woods where the map has only one green field
    const houses = solidBoxes(solid), wet: number[][] = waters, near = roads.filter(q => !q.y); for (let i = 0; i < 21; i++) for (let j = 0; j < 21; j++) { const s = Math.sin(i * 12.9898 + j * 78.233 + X * .37 + Z * .71) * 43758.5453, a = s - Math.floor(s), b = (a * 97.13) % 1, c = (a * 31.7) % 1, x = -245 + i * 23.8 + a * 20, z = -245 + j * 23.8 + b * 20; if (Math.abs(x) > 249 || Math.abs(z) > 249 || !inside(AAREY, x + X, z + Z) || Math.sin((x + X) * .013) + Math.cos((z + Z) * .017) + c * 1.7 < -.35) continue; if (houses.some(q => x > q.a - 3 && x < q.c + 3 && z > q.b - 3 && z < q.d + 3) || wet.some(r => inside(r, x, z)) || near.some(q => { for (let i = 2; i < q.r.length; i += 2) { const ax = q.r[i - 2], az = q.r[i - 1], bx = q.r[i] - ax, bz = q.r[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1))); if (Math.hypot(x - ax - bx * t, z - az - bz * t) < q.w + 2.6) return true } return false })) continue; let on = true; for (let c = 0; c < cut.length; c += 3) if (Math.hypot(x - cut[c], z - cut[c + 1]) < cut[c + 2]) on = false; if (on) points[c < .1 ? 1 : 0].push(x, z, Math.floor(c * 251)) }
  }
  const given = [points[0].length / 3, points[1].length / 3], along = kerb({ X, Z, ways: roads, solid, waters: [...waters, ...lands], greens, cut: [...cut, ...used.flatMap(g => { const r = Math.min(g[3], g[4]), far = Math.max(g[3], g[4]) - r, n = Math.ceil(far / r) * 2 + 1, a = g[2] + (g[3] > g[4] ? Math.PI / 2 : 0); return Array.from({ length: n }, (_, i) => { const d = n > 1 ? -far + 2 * far * i / (n - 1) : 0; return [g[0] + Math.sin(a) * d, g[1] + Math.cos(a) * d, r] }).flat() })], keep, hub, points })
  if (used.length) for (const k of [0, 1]) { const p = points[k], own = given[k] * 3; points[k] = p.filter((_, i) => { const o = i - i % 3; return o < own || !used.some(g => covers(g, p[o], p[o + 1], .6)) }) } // nor on a court
  { const I = (X - 250) / 500, J = (Z - 250) / 500, F = [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(j => ((COURTS[`${I + i}_${J + j}`] ?? []) as Court[]).filter(q => q[0] === 'c' && !q[6]).map(q => [q[0], q[1] + i * 500, q[2] + j * 500, ...q.slice(3)] as Court))); if (F.length) for (const k of [0, 1]) { const out: number[] = [], p = points[k]; let own = 0; for (let i = 0; i < p.length; i += 3) if (!F.some(q => mown(q, p[i], p[i + 1]))) { out.push(p[i], p[i + 1], p[i + 2]); if (i < given[k] * 3) own++ } points[k] = out; given[k] = own } } // nor on a cricket field, also one of the next tile
  // No tree beside a street grows through a flyover, a ramp or a bridge above it.
  const above = roads.filter(q => q.y && q.y.some(h => h > 1)); if (above.length) for (const k of [0, 1]) { const p = points[k], out = p.slice(0, given[k] * 3); for (let i = out.length; i < p.length; i += 3) { const x = p[i], z = p[i + 1]; if (!above.some(q => { for (let j = 2; j < q.r.length; j += 2) { if (Math.max(q.y![j / 2 - 1], q.y![j / 2]) < 1) continue; const ax = q.r[j - 2], az = q.r[j - 1], bx = q.r[j] - ax, bz = q.r[j + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1))); if (Math.hypot(x - ax - bx * t, z - az - bz * t) < q.w + 1.8) return true } return false })) out.push(x, z, p[i + 2]) } points[k] = out }
  return { own: given, along: new Float32Array(along), walls: quarters.map(pack), walk: flat(walk), tar: flat(tar), deck: pack(deck), extra: pack(extra), land: flat(home), water: flat(water), raw: pack(raw), yards: pack(yards), solid: new Float32Array(solid), sorts: new Uint8Array(sorts), edges: new Float32Array(edges), points: points.map(p => new Float32Array(p)), tanks: new Float32Array(tanks), rooms: new Float32Array(rooms), cores: new Float32Array(cores), posts: new Float32Array(posts), boards }
}
export type Shape = ReturnType<typeof pack>
export type Built = ReturnType<typeof build>
self.onmessage = async (e: MessageEvent<{ key: string; url: string; /** The same file in the bucket. */ away?: string; cut?: number[]; holy?: [string, number, number][]; keep?: number[]; hub?: number[]; metro?: Metro }>) => {
  const { key, url, away, cut, holy, keep, hub, metro } = e.data
  try {
    const r = await either(away ?? '', url); if (!r.ok) throw new Error(String(r.status))
    const t = build(await r.arrayBuffer(), cut, holy, +key.split('_')[0] * 500 + 250, +key.split('_')[1] * 500 + 250, keep, hub, metro), move: ArrayBuffer[] = []
    for (const s of [...t.walls, t.walk, t.tar, t.deck, t.extra, t.land, t.water, t.raw, t.yards]) for (const a of Object.values(s)) move.push(a.buffer as ArrayBuffer)
    for (const a of [t.along, t.solid, t.sorts, t.edges, t.tanks, t.rooms, t.cores, t.posts, ...t.points]) move.push(a.buffer as ArrayBuffer)
    ;(self as unknown as Worker).postMessage({ key, tile: t }, [...new Set(move)])
  } catch (x) { (self as unknown as Worker).postMessage({ key, error: String(x) }) }
}
