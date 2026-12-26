import { Earcut } from 'three/src/extras/Earcut.js'

// Turns one packed tile of the real map into shapes for the graphics chip, away from the page, so that nothing stutters.
// The format is written by tools/city/build.py.
const FOOT = 1.4
type Out = { p: number[]; n: number[]; u: number[]; i: number[]; k: number[] }
const shape = (): Out => ({ p: [], n: [], u: [], i: [], k: [] })
const pack = (o: Out) => ({ p: new Float32Array(o.p), n: new Int8Array(o.n), u: new Float32Array(o.u), k: new Uint8Array(o.k), i: o.p.length / 3 > 65535 ? new Uint32Array(o.i) : new Uint16Array(o.i) })
const area = (r: number[]) => { let s = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) s += r[j] * r[i + 1] - r[i] * r[j + 1]; return s }

function build(buf: ArrayBuffer) {
  const v = new DataView(buf); let o = 0
  const u8 = () => v.getUint8(o++), u16 = () => { o += 2; return v.getUint16(o - 2, true) }, i16 = () => { o += 2; return v.getInt16(o - 2, true) / 20 }
  const ring = (n: number) => { const r = new Array<number>(n * 2); for (let i = 0; i < n * 2; i++) r[i] = i16(); return r }
  if (v.getUint32(0, true) !== 0x31435355) throw new Error('not a tile'); o = 4
  const nB = u16(), nR = u16(), nG = u16(), nP = u16(), nT = v.getUint32(o, true); o += 4

  // --- buildings, in four quarters, so that what is out of view costs little ---
  const quarters = [shape(), shape(), shape(), shape()], solid: number[] = [], tanks: number[] = [], rooms: number[] = []
  for (let b = 0; b < nB; b++) {
    const n = u8(), kh = u8(), kind = kh & 15, hc = u8(), seed = u8(), h = hc > 100 ? 100 + (hc - 100) * 2 : hc, rings = [ring(n)]
    for (let i = kh >> 4; i > 0; i--) rings.push(ring(u8()))
    let cx = 0, cz = 0; for (let i = 0; i < n * 2; i += 2) { cx += rings[0][i] / n; cz += rings[0][i + 1] / n }
    const q = quarters[(cx > 0 ? 1 : 0) + (cz > 0 ? 2 : 0)], flat = kind === 1 || kind === 2 || kind === 3 || kind === 5, top = flat && h > 5 ? h - .7 : h, size = Math.abs(area(rings[0])) / 2
    rings.forEach((r, ri) => {
      const s = (area(r) > 0 ? 1 : -1) * (ri ? -1 : 1), m = r.length
      for (let i = 0; i < m; i += 2) {
        const x0 = r[i], z0 = r[i + 1], x1 = r[(i + 2) % m], z1 = r[(i + 3) % m], w = Math.hypot(x1 - x0, z1 - z0); if (w < .05) continue
        const nx = (z1 - z0) / w * s * 127, nz = -(x1 - x0) / w * s * 127, cells = w < 1.7 ? 0 : Math.max(1, Math.round(w / (kind === 4 ? 5 : kind === 3 ? 1.9 : 2.7))), a = q.p.length / 3
        q.p.push(x0, 0, z0, x1, 0, z1, x1, h, z1, x0, h, z0); for (let c = 0; c < 4; c++) { q.n.push(nx, 0, nz, 0); q.k.push(kind, seed, Math.min(255, h), (i * 37 + ri * 11) & 255) }
        q.u.push(0, 0, cells, 0, cells, h, 0, h); if (s > 0) q.i.push(a, a + 2, a + 1, a, a + 3, a + 2); else q.i.push(a, a + 1, a + 2, a, a + 2, a + 3)
      }
    })
    const flatR = rings.flat(), holes: number[] = []; let at = n; for (let i = 1; i < rings.length; i++) { holes.push(at); at += rings[i].length / 2 }
    const tri = Earcut.triangulate(flatR, holes.length ? holes : undefined as any, 2), a = q.p.length / 3
    for (let i = 0; i < flatR.length; i += 2) { q.p.push(flatR[i], top, flatR[i + 1]); q.n.push(0, 127, 0, 0); q.u.push(flatR[i], flatR[i + 1]); q.k.push(kind | 32, seed, Math.min(255, h), 0) }
    for (let i = 0; i < tri.length; i += 3) { const [A, B, C] = [tri[i], tri[i + 1], tri[i + 2]], up = (flatR[B * 2] - flatR[A * 2]) * (flatR[C * 2 + 1] - flatR[A * 2 + 1]) - (flatR[B * 2 + 1] - flatR[A * 2 + 1]) * (flatR[C * 2] - flatR[A * 2]) < 0; q.i.push(a + A, a + (up ? B : C), a + (up ? C : B)) }
    if (kind === 6 && size > 12) { // the tower of a temple
      const R = Math.min(3.4, Math.sqrt(size) * .32), H = R * 2.6; for (let i = 0; i < 8; i++) { const t0 = i / 8 * 6.2832, t1 = (i + 1) / 8 * 6.2832; for (const [r0, y0, r1, y1] of [[R, h, R * .82, h + H * .45], [R * .82, h + H * .45, .05, h + H]]) { const e = q.p.length / 3; q.p.push(cx + Math.cos(t0) * r0, y0, cz + Math.sin(t0) * r0, cx + Math.cos(t1) * r0, y0, cz + Math.sin(t1) * r0, cx + Math.cos(t1) * r1, y1, cz + Math.sin(t1) * r1, cx + Math.cos(t0) * r1, y1, cz + Math.sin(t0) * r1); for (let c = 0; c < 4; c++) { q.n.push(Math.cos((t0 + t1) / 2) * 116, 50, Math.sin((t0 + t1) / 2) * 116, 0); q.u.push(0, 0); q.k.push(38, seed, 9, 1) } q.i.push(e, e + 2, e + 1, e, e + 3, e + 2) } }
    } else if (flat && size > 40 && h > 6) { let bx = Infinity, on = false; for (let i = 0, j = n * 2 - 2; i < n * 2; j = i, i += 2) { const r = rings[0]; if (r[i + 1] > cz !== r[j + 1] > cz && cx < (r[j] - r[i]) * (cz - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) on = !on; bx = Math.min(bx, Math.hypot(r[i] - cx, r[i + 1] - cz)) } if (on && bx > 2.4) { tanks.push(cx + 1.1, top, cz); if (h > 14) rooms.push(cx - 1.2, top, cz + .4, Math.atan2(rings[0][2] - rings[0][0], rings[0][3] - rings[0][1])) } }
    const xs = rings[0].filter((_, i) => !(i % 2)), zs = rings[0].filter((_, i) => i % 2); solid.push(h, n, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), ...rings[0])
  }

  // --- roads ---
  type Road = { c: number; f: number; w: number; r: number[]; y: number[] | null; s: number[]; L: number; za: number; zb: number }
  const roads: Road[] = []
  for (let k = 0; k < nR; k++) {
    const c = u8(), f = u8(), w = u8() / 10, n = u8(), r = ring(n), y = f & 2 ? Array.from({ length: n }, () => u8() / 10) : null, s = [0]
    for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(r[i * 2] - r[i * 2 - 2], r[i * 2 + 1] - r[i * 2 - 1])); roads.push({ c, f, w: w / 2, r, y, s, L: s[n - 1], za: 0, zb: 0 })
  }
  const wide = new Map<string, number>(), key = (x: number, z: number) => Math.round(x * 20) + ',' + Math.round(z * 20)
  for (const q of roads) if (!q.y) for (const i of [0, q.r.length - 2]) { const k = key(q.r[i], q.r[i + 1]); wide.set(k, Math.max(wide.get(k) ?? 0, q.w)) }
  for (const q of roads) { const e = q.r.length - 2; if (q.f & 8) q.za = Math.min(q.L * .45, (wide.get(key(q.r[0], q.r[1])) ?? 3) + 1.8); if (q.f & 16) q.zb = Math.min(q.L * .45, (wide.get(key(q.r[e], q.r[e + 1])) ?? 3) + 1.8) }
  const walk = shape(), tar = shape(), deck = shape(), extra = shape()
  /** One ribbon along a line, mitred at the bends. u: metres across, metres along; then half width, length, both zebra places. */
  const ribbon = (o: Out, q: Road, w: number, lift: number) => {
    const n = q.r.length / 2, a = o.p.length / 3
    for (let i = 0; i < n; i++) {
      const p = Math.max(0, i - 1), e = Math.min(n - 1, i + 1), x = q.r[i * 2], z = q.r[i * 2 + 1]
      let ax = x - q.r[p * 2], az = z - q.r[p * 2 + 1], bx = q.r[e * 2] - x, bz = q.r[e * 2 + 1] - z; const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; ax /= la; az /= la; bx /= lb; bz /= lb; if (!i) { ax = bx; az = bz } if (i === n - 1) { bx = ax; bz = az }
      let mx = ax + bx, mz = az + bz; const lm = Math.hypot(mx, mz) || 1; mx /= lm; mz /= lm; const k = w / Math.max(.5, mx * ax + mz * az), y = (q.y ? q.y[i] : 0) + lift
      o.p.push(x + mz * k, y, z - mx * k, x - mz * k, y, z + mx * k); o.n.push(0, 127, 0, 0, 0, 127, 0, 0); o.u.push(w, q.s[i], w, q.L, -w, q.s[i], w, q.L); for (let j = 0; j < 2; j++) o.k.push(q.c, q.f, Math.round(q.za * 10), Math.round(q.zb * 10))
      if (i) o.i.push(a + i * 2 - 2, a + i * 2 - 1, a + i * 2, a + i * 2 - 1, a + i * 2 + 1, a + i * 2)
    }
  }
  const disc = (o: Out, x: number, z: number, r: number, c: number, y: number) => { const a = o.p.length / 3; o.p.push(x, y, z); o.n.push(0, 127, 0, 0); o.u.push(0, 0, 0, 0); o.k.push(c, 64, 0, 0); for (let i = 0; i <= 10; i++) { const t = i / 10 * 6.2832; o.p.push(x + Math.cos(t) * r, y, z + Math.sin(t) * r); o.n.push(0, 127, 0, 0); o.u.push(0, 0, 0, 0); o.k.push(c, 64, 0, 0); if (i) o.i.push(a, a + i + 1, a + i) } }
  const slab = (x: number, z: number, y0: number, y1: number, hw: number, hd: number, turn: number, tone: number) => { const c = Math.cos(turn), s = Math.sin(turn), P = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]); for (let i = 0; i < 4; i++) { const A = P[i], B = P[(i + 1) % 4], e = extra.p.length / 3, L = Math.hypot(B[0] - A[0], B[1] - A[1]); extra.p.push(A[0], y0, A[1], B[0], y0, B[1], B[0], y1, B[1], A[0], y1, A[1]); for (let k = 0; k < 4; k++) { extra.n.push((B[1] - A[1]) / L * 127, 0, -(B[0] - A[0]) / L * 127, 0); extra.u.push(0, 0); extra.k.push(tone, tone, tone, 255) } extra.i.push(e, e + 2, e + 1, e, e + 3, e + 2) } }
  const edges: number[] = [], posts: number[] = []
  for (const q of roads.sort((a, b) => b.c - a.c)) {
    const foot = q.w >= 3.5 && q.c <= 5, w = foot ? q.w - FOOT : q.w, y = q.c <= 3 ? .06 : q.c <= 5 ? .045 : .03, e = q.r.length - 2
    if (foot) { ribbon(q.y ? deck : walk, q, q.w, .02); if (!q.y) { disc(walk, q.r[0], q.r[1], q.w, q.c, .02); disc(walk, q.r[e], q.r[e + 1], q.w, q.c, .02) } }
    ribbon(q.y ? deck : tar, q, w, y); if (!q.y && q.w > 1) { disc(tar, q.r[0], q.r[1], w, q.c, y); disc(tar, q.r[e], q.r[e + 1], w, q.c, y) }
    edges.push(q.c, q.f, q.w, q.L, q.za, q.zb, q.r.length / 2, q.y ? 1 : 0, ...q.r, ...(q.y ?? []))
    if (q.y) { // a flyover: parapets, the edge of the deck, and pillars below
      for (const s of [1, -1]) for (let i = 1; i < q.r.length / 2; i++) { const x0 = q.r[i * 2 - 2], z0 = q.r[i * 2 - 1], x1 = q.r[i * 2], z1 = q.r[i * 2 + 1], L = Math.hypot(x1 - x0, z1 - z0) || 1, ox = (z1 - z0) / L * s * q.w, oz = -(x1 - x0) / L * s * q.w, a = extra.p.length / 3, th = q.c > 5 ? .35 : 1.1, up = q.c > 5 ? 1.1 : .85; extra.p.push(x0 + ox, Math.max(0, q.y[i - 1] - th), z0 + oz, x1 + ox, Math.max(0, q.y[i] - th), z1 + oz, x1 + ox, q.y[i] + up, z1 + oz, x0 + ox, q.y[i - 1] + up, z0 + oz); for (let k = 0; k < 4; k++) { extra.n.push(ox / q.w * 127, 0, oz / q.w * 127, 0); extra.u.push(0, 0); if (q.c > 5) extra.k.push(146, 166, 176, 255); else extra.k.push(168, 168, 168, 255) } extra.i.push(a, a + 1, a + 2, a, a + 2, a + 3) }
      const a = extra.p.length / 3; for (let i = 0; i < q.r.length / 2; i++) { const p = Math.max(0, i - 1), n = Math.min(q.r.length / 2 - 1, i + 1), dx = q.r[n * 2] - q.r[p * 2], dz = q.r[n * 2 + 1] - q.r[p * 2 + 1], L = Math.hypot(dx, dz) || 1, yy = Math.max(.03, q.y[i] - (q.c > 5 ? .35 : 1.1)); for (const s of [1, -1]) { extra.p.push(q.r[i * 2] + dz / L * q.w * s, yy, q.r[i * 2 + 1] - dx / L * q.w * s); extra.n.push(0, -127, 0, 0); extra.u.push(0, 0); extra.k.push(130, 128, 124, 255) } if (i) extra.i.push(a + i * 2 - 2, a + i * 2, a + i * 2 - 1, a + i * 2 - 1, a + i * 2, a + i * 2 + 1) }
      let last = -20; for (let i = 0; i < q.r.length / 2; i++) if (q.y[i] > 3.4 && q.s[i] - last > (q.c > 5 ? 14 : 24)) { last = q.s[i]; const j = Math.min(q.r.length / 2 - 1, i + 1), t = Math.atan2(q.r[j * 2] - q.r[i * 2 - (j === i ? 2 : 0)], q.r[j * 2 + 1] - q.r[i * 2 + 1 - (j === i ? 2 : 0)]); slab(q.r[i * 2], q.r[i * 2 + 1], 0, q.y[i] - 1, q.c > 5 ? .22 : Math.min(1.5, q.w * .4), q.c > 5 ? .22 : .7, t, 150) }
    } else if (q.za || q.zb) for (const [d, i, j] of [[q.za, 0, 1], [q.zb, q.r.length / 2 - 1, -1]] as const) if (d) { // signal posts on the left, where drivers look
      const at = pointAt(q, i ? q.L - d : d), o = q.w - .35; posts.push(at[0] - at[3] * j * o + at[2] * j * 2.2, at[1] + at[2] * j * o + at[3] * j * 2.2, Math.atan2(at[2] * j, at[3] * j), q.r[i * 2], q.r[i * 2 + 1], at[0], at[1], q.w) }
  }
  function pointAt(q: Road, d: number) { let i = 1; while (i < q.s.length - 1 && q.s[i] < d) i++; const L = q.s[i] - q.s[i - 1] || 1, k = (d - q.s[i - 1]) / L, dx = (q.r[i * 2] - q.r[i * 2 - 2]) / L, dz = (q.r[i * 2 + 1] - q.r[i * 2 - 1]) / L; return [q.r[i * 2 - 2] + dx * k * L, q.r[i * 2 - 1] + dz * k * L, dx, dz] }

  // --- the ground: grass, sand, water and so on. Water is kept apart, it moves. ---
  const land = shape(), water = shape()
  for (let g = 0; g < nG; g++) {
    const kind = u8(), n = u8(), rings = Array.from({ length: n }, () => ring(u16())), all = rings.flat(), holes: number[] = []; let at = rings[0].length / 2; for (let i = 1; i < n; i++) { holes.push(at); at += rings[i].length / 2 }
    const o2 = kind ? land : water, a = o2.p.length / 3, tri = Earcut.triangulate(all, holes.length ? holes : undefined as any, 2)
    for (let i = 0; i < all.length; i += 2) { o2.p.push(all[i], kind === 9 ? .004 : .008 + kind * .0008, all[i + 1]); o2.n.push(0, 127, 0, 0); o2.u.push(all[i], all[i + 1]); o2.k.push(kind, 0, 0, 0) }
    for (let i = 0; i < tri.length; i += 3) { const [A, B, C] = [tri[i], tri[i + 1], tri[i + 2]], up = (all[B * 2] - all[A * 2]) * (all[C * 2 + 1] - all[A * 2 + 1]) - (all[B * 2 + 1] - all[A * 2 + 1]) * (all[C * 2] - all[A * 2]) < 0; o2.i.push(a + A, a + (up ? B : C), a + (up ? C : B)) }
  }
  const points: number[][] = [[], [], [], [], [], []]
  for (let i = 0; i < nP; i++) { const k = u8(), val = u8(), x = i16(), z = i16(); (points[k] ??= []).push(x, z, val) }
  const boards = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, o, nT)))
  return { walls: quarters.map(pack), walk: pack(walk), tar: pack(tar), deck: pack(deck), extra: pack(extra), land: pack(land), water: pack(water), solid: new Float32Array(solid), edges: new Float32Array(edges), points: points.map(p => new Float32Array(p)), tanks: new Float32Array(tanks), rooms: new Float32Array(rooms), posts: new Float32Array(posts), boards }
}
export type Shape = ReturnType<typeof pack>
export type Built = ReturnType<typeof build>
self.onmessage = async (e: MessageEvent<{ key: string; url: string }>) => {
  const { key, url } = e.data
  try {
    const r = await fetch(url); if (!r.ok) throw new Error(String(r.status))
    const t = build(await r.arrayBuffer()), move: ArrayBuffer[] = []
    for (const s of [...t.walls, t.walk, t.tar, t.deck, t.extra, t.land, t.water]) for (const a of Object.values(s)) move.push(a.buffer as ArrayBuffer)
    for (const a of [t.solid, t.edges, t.tanks, t.rooms, t.posts, ...t.points]) move.push(a.buffer as ArrayBuffer)
    ;(self as unknown as Worker).postMessage({ key, tile: t }, [...new Set(move)])
  } catch (x) { (self as unknown as Worker).postMessage({ key, error: String(x) }) }
}
