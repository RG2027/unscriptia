import * as THREE from 'three'
import type { Parts, V3 } from '../geo'
import { ARENAS, type Arena } from './arenalist'
import { sign, type Make } from './marks'
import type { SignAt } from './shapes'
import { depth, edge, isStep, masts, on, pieces, points, screen, tiersOf, type P, type Stand } from './stands'

// The stadiums. Where the stands and the field lie is the map's (arenalist.ts); seats, steps, roofs, masts and walls are our own drawing in real measures. The seats that are built here are the ones that the crowd (arena.ts) sits on and that a viewer takes.
const PI = Math.PI, CONCRETE = '#b9b4a8', PALE = '#cfcabd', DARK = '#4b4a48', WHITE = '#f1efe8', STEEL = '#9aa0a3'
/** Collects four-cornered faces of one colour and hands them over as one part. */
class Faces {
  private pos: number[] = []; private col: number[] = []; private c = new THREE.Color()
  /** `to`: roughly where the face looks. */
  put(a: V3, b: V3, c: V3, d: V3, tone: string, to: V3, shade = 1) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], n = (uy * vz - uz * vy) * to[0] + (uz * vx - ux * vz) * to[1] + (ux * vy - uy * vx) * to[2], q = n >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]; this.c.set(tone); for (const p of q) { this.pos.push(...p); this.col.push(this.c.r * shade, this.c.g * shade, this.c.b * shade) } }
  give(k: Parts, part: 'solid' | 'glow' = 'solid') { if (!this.pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); k[part].push(g); this.pos = []; this.col = [] }
}
const SEATS = { blue: ['#2f6fa8', '#2a6296', '#3c80b6'], cream: ['#e3d6b4', '#d8c89f', '#b4503c'], mixed: ['#c9443a', '#e0b03a', '#2f7a58', '#2f6fa8'], green: ['#2f7a58', '#3a8a66', '#d8d2c0'] }

/** Concrete with seats on it, seen from far. */
const half = (c: string) => '#' + new THREE.Color(c).lerp(new THREE.Color(CONCRETE), .5).getHexString()
function stand(k: Parts, s: Stand, big: boolean) {
  const f = new Faces(), g = new Faces(), n = pieces(s), T = tiersOf(s), tone = SEATS[s.tone], top = T[T.length - 1], N = s.a.length / 2, at = (i: number, q: number, y: number): V3 => { const [x, z] = on(s, i === N ? 0 : i >= N - 1 && !s.closed ? N - 2 : i, i >= N - 1 && !s.closed ? 1 : 0, q); return [x, y, z] }
  for (let i = 0; i < n; i++) {
    const out: V3 = [s.b[i * 2] - s.a[i * 2], 0, s.b[i * 2 + 1] - s.a[i * 2 + 1]], back: V3 = [-out[0], 0, -out[2]], UP: V3 = [0, 1, 0], step = isStep(i), wall = (q: number, y0: number, y1: number, c: string, to: V3, F = f, sh = 1) => F.put(at(i, q, y0), at(i + 1, q, y0), at(i + 1, q, y1), at(i, q, y1), c, to, sh), floor = (q0: number, q1: number, y: number, c: string, sh = 1, up = UP) => f.put(at(i, q0, y), at(i + 1, q0, y), at(i + 1, q1, y), at(i, q1, y), c, up, sh)
    T.forEach((t, e) => {
      const seat = tone[Math.floor(i / 6 + (e ? 1 : 0) + .5) % tone.length], dk = (t.k1 - t.k0) / t.rows, dy = (t.y1 - t.y0) / t.rows
      if (!e) { wall(t.k0, 0, t.y0, PALE, back); if (t.k0 > .04) floor(.0, t.k0, .12, '#9a958a') } else { wall(t.k0, t.y0 - .9, t.y0 + .5, WHITE, back); wall(t.k0 + .004, t.y0 - .9, t.y0 + .5, PALE, out) }
      for (let r = 0; r < t.rows; r++) { const q = t.k0 + dk * r, y = t.y0 + dy * r; floor(q, q + dk, y, step ? '#d6d1c4' : half(seat), .82 + .1 * (r / t.rows)); wall(q + dk, y, y + dy, step ? '#e8e2cf' : seat, back, f, step ? .92 : .8 + .2 * (r / t.rows)) }
      if (e) { // the boxes between the tiers, and the underside of the upper one
        const u = T[e - 1], q = u.k1; wall(q, u.y1, t.y0 - .9, DARK, back); wall(q - .004, u.y1 + 1, t.y0 - 1.2, i % 5 === 1 ? '#ffd9a0' : '#ffcf87', back, g); f.put(at(i, t.k0, t.y0 - .9), at(i + 1, t.k0, t.y0 - .9), at(i + 1, q, t.y0 - .9), at(i, q, t.y0 - .9), '#8d8a82', [0, -1, 0]) }
    })
    // The back: a wall in floors, open walks between them, columns, and the ends.
    const H = top.y1, rows = Math.max(1, Math.round(H / 4)); floor(top.k1, 1, H, CONCRETE, .9); wall(1, H, H + 1.1, PALE, out); wall(.995, H, H + 1.1, PALE, back)
    if (big) { for (let r = 0; r < rows; r++) { const y0 = H * r / rows, y1 = H * (r + 1) / rows; wall(1, y1 - 1.5, y1, i % 2 ? '#dcd6c6' : '#d3ccba', out); wall(.95, y0, y1 - 1.5, DARK, out); if ((i * 7 + r * 3) % 5 < 2) wall(.951, y0 + .9, y1 - 1.8, '#ffcf87', out, g); f.put(at(i, .95, y1 - 1.5), at(i + 1, .95, y1 - 1.5), at(i + 1, 1, y1 - 1.5), at(i, 1, y1 - 1.5), '#77746c', [0, -1, 0]); floor(.95, 1, y0 + .1, '#8f8b80') } }
    else wall(1, 0, H, i % 2 ? '#d3ccba' : '#c9c1ad', out)
    if (i % 2 === 0) { const [x, z] = on(s, i, 0, 1); k.slab(.7, H + .6, .7, '#c4bda9', [x, (H + .6) / 2, z], [0, Math.atan2(out[0], out[2]), 0]) }
  }
  if (!s.closed) for (const i of [0, n]) { const to: V3 = i ? [s.a[n * 2] - s.a[n * 2 - 2], 0, s.a[n * 2 + 1] - s.a[n * 2 - 1]] : [s.a[0] - s.a[2], 0, s.a[1] - s.a[3]]; for (const t of T) for (let r = 0; r < t.rows; r++) { const q0 = t.k0 + (t.k1 - t.k0) * r / t.rows, q1 = q0 + (t.k1 - t.k0) / t.rows, y = t.y0 + (t.y1 - t.y0) * r / t.rows, low = t === T[0] ? 0 : t.y0 - .9; f.put(at(i, q0, low), at(i, q1, low), at(i, q1, y), at(i, q0, y), '#cbc5b6', to) } f.put(at(i, top.k1, 0), at(i, 1, 0), at(i, 1, top.y1 + 1.1), at(i, top.k1, top.y1), '#cbc5b6', to) }
  // The roof hangs from the back: sheets with a gap between two of them, ribs below, and struts behind.
  if (s.roof) {
    const q1 = 1.02, q0 = Math.max(0, 1 - s.roof), y1 = top.y1 + (big ? 6.6 : 3.6), y0 = y1 + (big ? 2.4 : .7), sail = big && s.roof > .6; for (let i = 0; i < n; i++) { if (sail && isStep(i)) continue; const A = at(i, q0, y0), B = at(i + 1, q0, y0), C = at(i + 1, q1, y1), E = at(i, q1, y1); f.put(A, B, C, E, sail ? '#f6f4ee' : s.tone === 'cream' ? '#c9b48e' : '#a9b2b6', [0, 1, 0]); const d = (p: V3): V3 => [p[0], p[1] - .3, p[2]]; f.put(d(A), d(B), d(C), d(E), sail ? '#d9d6cd' : '#8c9498', [0, -1, 0]); const out: V3 = [s.b[i * 2] - s.a[i * 2], 0, s.b[i * 2 + 1] - s.a[i * 2 + 1]]; f.put(d(A), d(B), B, A, WHITE, [-out[0], 0, -out[2]]); f.put(d(E), d(C), C, E, WHITE, out) }
    for (let i = 0; i <= n - (s.closed ? 1 : 0); i += 3) { const p = at(i, q0, y0 - .35), q = at(i, q1 - .02, y1 - .35), L = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), turn = Math.atan2(p[0] - q[0], p[2] - q[2]), mid: V3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - .35, (p[2] + q[2]) / 2]; k.slab(.28, big ? .9 : .4, L, WHITE, mid, [-Math.asin((p[1] - q[1]) / L), turn, 0]); const foot = at(i, .985, top.y1); k.cyl(big ? .3 : .16, big ? .36 : .18, y1 - top.y1, WHITE, [foot[0], (y1 + top.y1) / 2, foot[2]], undefined, 7) }
  }
  f.give(k); g.give(k, 'glow')
}

/** The field: grass in stripes as the mower leaves it, the lines, and what stands on it. */
function field(k: Parts, a: Arena) {
  const f = new Faces(), r = points(a.field), UP: V3 = [0, 1, 0], A = '#5f9443', B = '#6fa44e', blue = a.sport === 'hockey', at = (p: P, q: number, y = .14): V3 => [p[0] * q, y, p[1] * q], turn = a.turn, s = Math.sin(turn), c = Math.cos(turn), put = (u: number, v: number): P => [u * s + v * c, u * c - v * s]
  const strip = (u0: number, u1: number, v0: number, v1: number, tone: string, y: number) => { const [p, q, o, t] = [put(u0, v0), put(u1, v0), put(u1, v1), put(u0, v1)]; f.put([p[0], y, p[1]], [q[0], y, q[1]], [o[0], y, o[1]], [t[0], y, t[1]], tone, UP) }, line = (u0: number, v0: number, u1: number, v1: number, w = .12, y = .2) => { const L = Math.hypot(u1 - u0, v1 - v0) || 1, nx = -(v1 - v0) / L * w / 2, nz = (u1 - u0) / L * w / 2, q = ([[u0 + nx, v0 + nz], [u1 + nx, v1 + nz], [u1 - nx, v1 - nz], [u0 - nx, v0 - nz]] as P[]).map(p => put(...p)); f.put([q[0][0], y, q[0][1]], [q[1][0], y, q[1][1]], [q[2][0], y, q[2][1]], [q[3][0], y, q[3][1]], '#f7f6ee', UP) }, arc = (u: number, v: number, R: number, a0: number, a1: number, w = .12) => { const n = Math.max(4, Math.round(Math.abs(a1 - a0) * R / 1.6)); for (let i = 0; i < n; i++) { const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n; line(u + Math.cos(p) * R, v + Math.sin(p) * R, u + Math.cos(q) * R, v + Math.sin(q) * R, w) } }
  // out to the foot of the stands the ground is mown short as well
  const wide = a.stands.some(q => q.closed || q.a.length > 100) ? 1 : 1.03; if (a.sport === 'cricket') {
    const n = 12; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; for (let j = 0; j < n; j++) { const q0 = j / n * wide, q1 = (j + 1) / n * wide; f.put(at(p, q0), at(p, q1), at(q, q1), at(q, q0), j % 2 || !j ? A : B, UP) } }
    const all = r.length, E = .955; for (let i = 0; i < all; i++) { const p = r[i], q = r[(i + 1) % all], L = Math.hypot(q[0] - p[0], q[1] - p[1]) * E, m = Math.max(1, Math.round(L / 3)); for (let j = 0; j < m; j++) { const x = (p[0] + (q[0] - p[0]) * (j + .5) / m) * E, z = (p[1] + (q[1] - p[1]) * (j + .5) / m) * E; k.slab(L / m, .2, .22, j % 2 ? '#f7f6ee' : '#d8433a', [x, .24, z], [0, Math.atan2(-(q[1] - p[1]), q[0] - p[0]), 0]) } }
    for (let i = -4; i <= 4; i++) if (i) strip(-10.9, 10.9, i * 3.05 - 1.525, i * 3.05 + 1.525, i % 2 ? '#84a852' : '#8fae5c', .17); for (const e of [-1, 1]) for (const v of [-.1, 0, .1]) { const p = put(e * 10.06, v); k.cyl(.02, .02, .72, '#e8d2a0', [p[0], .54, p[1]], undefined, 6) } strip(-11, 11, -1.53, 1.53, '#cdb88c', .18); strip(-6, 6, -.8, .8, '#c5ae80', .185)
    for (const e of [-1, 1]) { line(e * 10.06, -1.32, e * 10.06, 1.32, .06); line(e * 8.84, -1.83, e * 8.84, 1.83, .06); for (const v of [-1.32, 1.32]) line(e * 8.84, v, e * 11.2, v, .05) } for (let i = 0; i < 40; i++) { const w = i / 40 * PI * 2, u = Math.cos(w), v = Math.sin(w), R = 27.4, p = put(u * R + (Math.abs(v) < .2 ? Math.sign(u) * 9 : 0), v * R), g = new THREE.CircleGeometry(.14, 7).rotateX(-PI / 2); k.add(g, '#f7f6ee', { p: [p[0], .19, p[1]] }, 'solid', 0) }
    // the white sheets behind both ends, so that the batsman sees the ball
    for (const e of [-1, 1]) { const way = turn + (e > 0 ? 0 : PI), d = Math.min(edge(a, way) - 1, edge(a, way) * .985), x = Math.sin(way) * d, z = Math.cos(way) * d; k.at([x, 0, z], way + PI, () => { k.slab(9, 4.6, .16, '#fbfaf6', [0, 2.9, 0]); for (const u of [-3.6, 0, 3.6]) k.slab(.14, 5, .5, STEEL, [u, 2.5, -.25]) }) }
  } else {
    const L = a.sport === 'hockey' ? 91.4 : Math.min(100, a.long * .93), W = a.sport === 'hockey' ? 55 : Math.min(64, a.wide * .9), n = 14, edgeC = blue ? '#3a8a52' : '#7fa858', tones = blue ? ['#2f6fb8', '#2f6fb8'] : [A, B]; strip(-L / 2 - 5, L / 2 + 5, -W / 2 - 4, W / 2 + 4, edgeC, .13); for (let i = 0; i < n; i++) strip(-L / 2 + L * i / n, -L / 2 + L * (i + 1) / n, -W / 2, W / 2, tones[i % 2], .16)
    line(-L / 2, -W / 2, L / 2, -W / 2); line(-L / 2, W / 2, L / 2, W / 2); line(0, -W / 2, 0, W / 2); for (const e of [-1, 1]) { line(e * L / 2, -W / 2, e * L / 2, W / 2)
      if (blue) { arc(e * L / 2, 1.83, 14.63, e > 0 ? PI / 2 : PI / 2, e > 0 ? PI : 0); arc(e * L / 2, -1.83, 14.63, e > 0 ? PI : 0, e > 0 ? PI * 1.5 : -PI / 2); line(e * (L / 2 - 14.63), -1.83, e * (L / 2 - 14.63), 1.83); line(e * (L / 2 - 22.9), -W / 2, e * (L / 2 - 22.9), W / 2) }
      else { for (const [d, w] of [[16.5, 20.16], [5.5, 9.16]]) { line(e * L / 2, -w, e * (L / 2 - d), -w); line(e * L / 2, w, e * (L / 2 - d), w); line(e * (L / 2 - d), -w, e * (L / 2 - d), w) } arc(e * (L / 2 - 11), 0, 9.15, e > 0 ? PI - .93 : -.93, e > 0 ? PI + .93 : .93); arc(e * (L / 2 - 11), 0, .12, 0, PI * 2, .2) }
      goal(k, put(e * L / 2, 0), turn + (e > 0 ? PI : 0), blue) } if (!blue) arc(0, 0, 9.15, 0, PI * 2)
    for (const e of [-1, 1]) for (const v of [-1, 1]) { const p = put(e * L / 2, v * W / 2); k.cyl(.02, .02, 1.5, '#f1efe8', [p[0], .9, p[1]], undefined, 5); k.slab(.3, .22, .02, '#d8433a', [p[0] + .16, 1.5, p[1]]) }
  }
  f.give(k)
}
/** A goal with its net, looking along +z. */
function goal(k: Parts, p: P, turn: number, small: boolean) { const w = small ? 3.66 : 7.32, h = small ? 2.14 : 2.44, d = small ? 1.2 : 2; k.at([p[0], .1, p[1]], turn, () => { for (const x of [-w / 2, w / 2]) { k.cyl(.06, .06, h, '#ffffff', [x, h / 2, 0], undefined, 7); k.slab(.04, .04, d, '#ffffff', [x, .06, -d / 2]) } k.slab(w + .12, .12, .12, '#ffffff', [0, h, 0]); const L = Math.hypot(d, h), t = Math.atan2(d, h); for (let i = 0; i <= Math.round(w / .5); i++) k.slab(.015, L, .015, '#e8e8e4', [-w / 2 + i * .5, h / 2, -d / 2], [t, 0, 0]); for (let j = 1; j < 6; j++) k.slab(w, .015, .015, '#e8e8e4', [0, h * (1 - j / 6), -d * j / 6]) }) }

/** Fills a whole stadium into the parts of a landmark. Its frame is the world's, moved to the middle of the field. */
export function bowl(k: Parts, s: SignAt[], a: Arena) {
  k.flood(() => { field(k, a); for (const q of a.stands) stand(k, q, q.high > 12)
    for (const [x, z, h] of masts(a)) { k.cyl(.55, 1.15, h, '#d8d8d4', [x, h / 2, z], undefined, 9); k.at([x, h, z], Math.atan2(-x, -z), () => { k.slab(9, 7, .5, '#8f979b', [0, 0, 0], [.28, 0, 0]); for (let i = 0; i < 7; i++) k.slab(9.2, .12, .8, STEEL, [0, -3 + i, .2 + (i - 3) * .28], [.28, 0, 0]) }) }
    const b = screen(a); if (b) k.at([b.x, b.y, b.z], b.face, () => { k.slab(b.w + .7, b.h + .7, .5, '#2b2d30', [0, 0, -.34]); for (const e of [-1, 1]) k.slab(.35, b.y > 9 ? 5 : b.y, .35, STEEL, [e * b.w * .36, -(b.y > 9 ? 5 : b.y) / 2, -.6]) }) }, 8)
  for (const [x, z, h] of masts(a)) k.at([x, h, z], Math.atan2(-x, -z), () => { for (let i = 0; i < 48; i++) k.add(new THREE.CircleGeometry(.42, 8), '#fff6e0', { p: [-3.9 + (i % 8) * 1.11, -2.5 + Math.floor(i / 8), .42 + (Math.floor(i / 8) - 2.5) * -.28], r: [.28, 0, 0] }, 'glow') })
  const big = a.stands.reduce((p, q) => depth(q) * q.a.length > depth(p) * p.a.length ? q : p), i = big.a.length >> 2, [x, z] = on(big, i, .5, 1.012), [x0, z0] = on(big, i, .5, 0); s.push(sign(a.name, Math.min(22, 6 + a.name.length * .62), 1.9, [x, tiersOf(big).at(-1)!.y1 * .62, z], Math.atan2(x - x0, z - z0), '#1f4e6b', '#ffffff'))
}
export const arena: Make = (k, s, arg = 0) => bowl(k, s, ARENAS[arg])
