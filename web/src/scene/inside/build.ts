import * as THREE from 'three'

// Boxes, plates and round things for the rooms, as few corners as possible: the paint (paint.ts) does the rest. A finish says what something is made of.
export const F = { plain: 0, wood: 1, marble: 2, plaster: 3, cloth: 4, metal: 5, lamp: 6, rail: 7, tile: 8, carpet: 9, screen: 10, leaves: 11, shutter: 12, books: 13, packs: 14, poster: 15, step: 16, sky: 17, mat: 18, fruit: 19, film: 20, stained: 21, inlay: 22, saf: 23, jali: 24, day: 25, board: 26, street: 27, heap: 28, chess: 29, baked: 30, mirror: 31, brick: 32 } as const
export type Tone = string | number
const C = new THREE.Color(), hex = new Map<Tone, number[]>()
const rgb = (c: Tone) => { let q = hex.get(c); if (!q) { C.set(c as string); C.convertLinearToSRGB(); hex.set(c, q = [C.r * 255, C.g * 255, C.b * 255].map(Math.round)) } return q }
export type Piece = { p: number[]; n: number[]; u: number[]; c: number[]; i: number[] }
export const piece = (): Piece => ({ p: [], n: [], u: [], c: [], i: [] })
export function geometry(o: Piece) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(o.n), 3, true)); g.setAttribute('aU', new THREE.Float32BufferAttribute(o.u, 2)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(o.c), 4))
  g.setIndex(o.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(o.i, 1) : new THREE.Uint16BufferAttribute(o.i, 1)); g.computeBoundingSphere(); return g
}
/** Things are put down in their own directions: x to the right, y up, z to the front. `t` turns them as everywhere in the city. */
export class Put {
  private c = 1; private s = 0; private x = 0; private z = 0; private y = 0
  /** What is whole is never cut off when one looks from above. */
  whole = false
  constructor(public o: Piece) {}
  at(x: number, z: number, turn: number, y = 0) { this.x = x; this.z = z; this.y = y; this.c = Math.cos(turn); this.s = Math.sin(turn); return this }
  spot(a: number, b: number): [number, number] { return [this.x + a * this.c + b * this.s, this.z - a * this.s + b * this.c] }
  private corner(a: number, y: number, b: number, n: [number, number, number], u: number, v: number, col: number[], f: number) { const [x, z] = this.spot(a, b); this.o.p.push(x, this.y + y, z); this.o.n.push((n[0] * this.c + n[2] * this.s) * 127, n[1] * 127, (n[2] * this.c - n[0] * this.s) * 127); this.o.u.push(u, v); this.o.c.push(col[0], col[1], col[2], this.whole ? f + 64 : f) }
  /** Four corners in turn, seen from the side that `n` points to: against the clock. */
  quad(q: [number, number, number][], n: [number, number, number], col: Tone, f = 0, w = 1, h = 1, u0 = 0, v0 = 0) { const e = this.o.p.length / 3, c = rgb(col), U = [[u0, v0], [u0 + w, v0], [u0 + w, v0 + h], [u0, v0 + h]]; q.forEach((p, i) => this.corner(p[0], p[1], p[2], n, U[i][0], U[i][1], c, f)); this.o.i.push(e, e + 1, e + 2, e, e + 2, e + 3) }
  /** One corner after the other on the level y; the pattern follows the axes. */
  tri(q: { x: number; y: number }[], y: number, up: boolean, col: Tone, f = 0) { const e = this.o.p.length / 3, c = rgb(col); for (const p of q) this.corner(p.x, y, p.y, [0, up ? 1 : -1, 0], p.x, p.y, c, f); this.o.i.push(e, e + 1, e + 2) }
  /** A box that stands on y: width along x, height, depth along z. Its front may have a finish of its own. */
  box(a: number, y: number, b: number, w: number, h: number, d: number, col: Tone, f = 0, front = f, top = f) {
    const x0 = a - w / 2, x1 = a + w / 2, y1 = y + h, z0 = b - d / 2, z1 = b + d / 2
    this.quad([[x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], col, front, w, h, 0, y); this.quad([[x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], col, f, w, h, 0, y)
    this.quad([[x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], col, f, d, h, 0, y); this.quad([[x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], col, f, d, h, 0, y)
    this.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], col, top, w, d); if (y > .5) this.quad([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, -1, 0], col, f, w, d)
  }
  /** Small goods on a shelf along a wall: a box without the back and the bottom, which nobody sees. */
  ware(a: number, y: number, b: number, w: number, h: number, d: number, col: Tone, f = 0) {
    const x0 = a - w / 2, x1 = a + w / 2, y1 = y + h, z0 = b - d / 2, z1 = b + d / 2; this.quad([[x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], col, f, w, h, 0, y); this.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], col, f, w, d)
    this.quad([[x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], col, f, d, h, 0, y); this.quad([[x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], col, f, d, h, 0, y)
  }
  /** Something flat on the floor or on a table. */
  flat(a: number, y: number, b: number, w: number, d: number, col: Tone, f = 0) { this.quad([[a - w / 2, y, b + d / 2], [a + w / 2, y, b + d / 2], [a + w / 2, y, b - d / 2], [a - w / 2, y, b - d / 2]], [0, 1, 0], col, f, w, d) }
  /** A plate that stands upright and looks to the front. */
  plate(a: number, y: number, b: number, w: number, h: number, col: Tone, f = 0) { this.quad([[a - w / 2, y, b], [a + w / 2, y, b], [a + w / 2, y + h, b], [a - w / 2, y + h, b]], [0, 0, 1], col, f, w, h) }
  /** Round and upright: [radius, height] from below. */
  lathe(a: number, b: number, prof: [number, number][], col: Tone, f = 0, seg = 10) {
    const c = rgb(col); for (let k = 1; k < prof.length; k++) { const [r0, y0] = prof[k - 1], [r1, y1] = prof[k], L = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / L, nr = (y1 - y0) / L, e = this.o.p.length / 3
      for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, x = Math.sin(t), z = Math.cos(t), n: [number, number, number] = [x * nr, ny, z * nr]; this.corner(a + x * r0, y0, b + z * r0, n, t * Math.max(r0, r1), y0, c, f); this.corner(a + x * r1, y1, b + z * r1, n, t * Math.max(r0, r1), y1, c, f); if (i && r0) this.o.i.push(e + i * 2 - 2, e + i * 2, e + i * 2 - 1); if (i && r1) this.o.i.push(e + i * 2 - 1, e + i * 2, e + i * 2 + 1) } } // a tip has only one triangle for each side
  }
  /** A leaf or a strip of cloth through the air: bends down towards its end. */
  frond(a: number, y: number, b: number, t: number, long: number, drop: number, w: number, col: Tone, f = F.leaves) {
    const sx = Math.sin(t), sz = Math.cos(t), at = (k: number): [number, number, number] => [a + sx * long * k, y + drop * (k * .55 - k * k * 1.55), b + sz * long * k]; for (let i = 0; i < 3; i++) { const p = at(i / 3), q = at((i + 1) / 3), w0 = w * [.35, 1, .8][i], w1 = w * [1, .8, .08][i], e = this.o.p.length / 3, c = rgb(col); for (const [v, k] of [[p, w0], [q, w1]] as const) for (const s of [-1, 1]) this.corner(v[0] + sz * k * s, v[1] - Math.abs(k) * .3, v[2] - sx * k * s, [0, 1, 0], s, i / 3, c, f); this.o.i.push(e, e + 1, e + 3, e, e + 3, e + 2, e, e + 3, e + 1, e, e + 2, e + 3) }
  }
}
