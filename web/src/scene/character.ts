import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Look } from '../net'
import { adult, grownUp, personMat, type V3 } from './geo'

// One skinned mesh per person: one draw call, with soft bends at elbows, knees and waist.
const B = { hips: 0, spine: 1, head: 2, eyes: 3, mouth: 4, brows: 5, armL: 6, foreL: 7, armR: 8, foreR: 9, legL: 10, shinL: 11, legR: 12, shinR: 13 } as const
const JOINT: Record<keyof typeof B, V3> = {
  hips: [0, .72, 0], spine: [0, .8, 0], head: [0, 1.24, 0], eyes: [0, 1.5, .2], mouth: [0, 1.36, .22], brows: [0, 1.57, .2],
  armL: [.215, 1.15, 0], foreL: [.25, .92, 0], armR: [-.215, 1.15, 0], foreR: [-.25, .92, 0], legL: [.1, .7, 0], shinL: [.105, .39, 0], legR: [-.1, .7, 0], shinR: [-.105, .39, 0],
}
// The numbers in this file are of the first drawing. `adult` turns them into the measures of a grown-up.
const HEAD = new Set<string>(['head', 'eyes', 'mouth', 'brows'])
for (const n of Object.keys(JOINT) as (keyof typeof B)[]) JOINT[n] = adult(JOINT[n], HEAD.has(n) && n !== 'head')
const PARENT: Partial<Record<keyof typeof B, keyof typeof B>> = {
  spine: 'hips', head: 'spine', eyes: 'head', mouth: 'head', brows: 'head', armL: 'spine', foreL: 'armL', armR: 'spine', foreR: 'armR', legL: 'hips', shinL: 'legL', legR: 'hips', shinR: 'legR',
}
type BoneName = keyof typeof B
type Mix = (x: number, y: number, z: number) => [BoneName, BoneName, number]
type Many = (x: number, y: number, z: number) => [BoneName, number][]
type Weigh = BoneName | Mix | { many: Many }
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

type Spot = { p: V3; c?: THREE.Color; s?: number; off?: boolean }

// ---- The head. It is measured in metres from the foot of the neck and turned back into the old numbers by `up`.
const up = (x: number, y: number, z: number): V3 => [x / .4, 1.24 + y / .5, z / .455]
/** A soft line through rows of numbers; the first number of a row is where it stands. */
function line(rows: number[][]) {
  return (x: number) => { let k = 1; while (k < rows.length - 1 && rows[k][0] < x) k++; const a = rows[k - 1], b = rows[k], h = b[0] - a[0], t = Math.min(1, Math.max(0, (x - a[0]) / h)), pre = rows[k - 2] ?? a, post = rows[k + 1] ?? b
    return a.slice(1).map((v, i) => { const w = b[i + 1], m0 = (w - pre[i + 1]) / (b[0] - pre[0]) * h, m1 = (post[i + 1] - v) / (post[0] - a[0]) * h, u = t * t, c = u * t; return (2 * c - 3 * u + 1) * v + (c - 2 * u + t) * m0 + (3 * u - 2 * c) * w + (c - u) * m1 }) }
}
// Height, front, back and half width of the skull, from under the chin to the crown.
const SKULL = line([[.004, .045, .005, .012], [.008, .07, -.02, .03], [.018, .084, -.04, .046], [.035, .083, -.055, .0555], [.055, .086, -.068, .0605], [.078, .087, -.083, .066], [.105, .086, -.094, .0705], [.13, .085, -.1, .073], [.152, .089, -.101, .0745], [.18, .0865, -.097, .0735], [.205, .071, -.082, .0635], [.223, .048, -.058, .0465], [.234, .021, -.031, .0245], [.238, -.004, -.006, .001]])
const NOSE = line([[.076, 0, .012], [.081, .012, .0125], [.087, .0188, .0108], [.094, .0182, .0098], [.106, .0145, .0085], [.12, .0095, .008], [.134, .0065, .0085], [.146, .002, .012], [.155, 0, .014]])
const bump = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2)
const EYE = { x: .0325, y: .13, w: .019, h: .0142, d: .012 }
type Face = { nose: number; eye: number; soft: number; old: boolean; eyeZ: number }
/** A point of the head at height y, turned by a from the front (0) to the back (PI). Without a face it is the bare skull, for hair and beards. */
function skull(y: number, a: number, F?: Face): V3 {
  const [f, bk, w] = SKULL(y), mid = f * .42 + bk * .58, s = Math.sin(a), c = Math.cos(a), pw = (v: number, n: number) => Math.sign(v) * Math.abs(v) ** n
  const x = w * pw(s, .9) * (F ? 1 - .05 * F.soft * (1 - smooth(.03, .09, y)) : 1), X = Math.abs(x); let z = mid + (c > 0 ? f - mid : mid - bk) * pw(c, .9)
  if (F && c > 0) {
    const g = (cx: number, cy: number, sx: number, sy: number) => bump(X, y, cx, cy, sx, sy), k = .72 + .28 * F.nose
    z += (.0045 - .003 * F.soft) * g(.026, .152, .024, .008) - .0085 * g(EYE.x, .131, .018, .0115) - .005 * g(.0165, .134, .0075, .01) + .0045 * g(.045, .107, .017, .013) - .003 * g(.046, .074, .013, .016) + .004 * g(0, .06, .024, .013) - .0035 * g(0, .0415, .017, .006) + .0055 * g(0, .023, .016, .011) - .0012 * g(0, .069, .0032, .005)
    if (y > .07 && y < .156) { const [d, q] = NOSE(y); z += Math.max(0, d) * (.88 + .12 * F.nose) * Math.exp(-((X / (q * k)) ** 2.4)) } z += .0085 * g(.0128 * k, .0845, .0055, .006) - .004 * g(.0065 * k, .0785, .0032, .0028)
    if (F.old) z -= .0014 * g(.022 + (.09 - y) * .35, .078, .0035, .014)
    const e = 1 - ((X - EYE.x) / EYE.w / F.eye) ** 2 - ((y - EYE.y) / EYE.h / F.eye) ** 2; if (e > 0 && F.eyeZ) { const b = F.eyeZ + EYE.d * Math.sqrt(e), h = Math.max(0, 1 - Math.abs(b - z) / .002); z = Math.max(z, b) + h * h * .0005 }
  }
  return [x, y + (1 - smooth(.012, .13, y)) * (f - z) * .36, z]
}
const faceAt = (x: number, y: number, F: Face) => skull(y, Math.sign(x) * Math.asin(Math.min(1, (Math.abs(x) / SKULL(y)[2]) ** (1 / .9))), F)
const ROWS = [...Array(6)].map((_, i) => .004 + i * .004).concat([...Array(48)].map((_, i) => .027 + i * .0028), [.164, .17, .177, .185, .193, .201, .209, .216, .223, .229, .234, .237, .238])
/** From 0 to 1 around the head, with most of the points in the face. */
const turn = (u: number) => { const v = u * 2 - 1, q = Math.abs(v); return Math.sign(v) * Math.PI * (.32 * q + .68 * q ** 2.2) }
/** Rough luck that is the same each time. */
const luck = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v) }
const wob = (a: number, k: number) => { const i = Math.floor(a * k), t = a * k - i, q = t * t * (3 - 2 * t); return luck(i) * (1 - q) + luck(i + 1) * q - .5 }
// Where hair begins, by the turn from the front: the forehead, the temple, the sideburn, over the ear, the nape.
const LINE = line([[0, .192], [.4, .194], [.62, .186], [.82, .166], [1, .142], [1.12, .112], [1.35, .108], [1.5, .15], [1.85, .15], [2.1, .08], [2.45, .048], [3.2, .036]]), LOOSE = line([[0, .197], [.4, .19], [.7, .168], [.95, .13], [1.15, .1], [1.5, .09], [2.4, .06], [3.2, .05]])
const JAWLINE = line([[0, .044], [.3, .052], [.5, .068], [.75, .08], [1, .098], [1.12, .122], [1.3, .124], [1.6, .12]])
/** How far a point lies inside a beard (above 0) or outside. */
const bearded = (kind: string, x: number, y: number, a: number) => { const X = Math.abs(x), lip = (1 - Math.hypot(x / .032, (y - .0715 + X * .12) / .0068)) * .0075; if (kind === 'moustache') return lip; return Math.max(lip, Math.min(JAWLINE(Math.min(1.6, Math.abs(a)))[0] - y, (1.36 - Math.abs(a)) * .06, (Math.hypot(x / .0315, (y - .058) / .017) - 1) * .02)) }

const GIRTH: [number, number][] = [[.6, .2], [.74, .197], [.98, .2], [1.08, .205], [1.18, .178], [1.235, .1], [1.28, .07]]
/** How far the clothes of the upper body reach at a height. */
const girth = (y: number) => { let k = 1; while (k < GIRTH.length - 1 && GIRTH[k][0] < y) k++; const [a, r] = GIRTH[k - 1], [b, q] = GIRTH[k], t = Math.min(1, Math.max(0, (y - a) / (b - a))); return r + (q - r) * t }

class Body {
  parts: THREE.BufferGeometry[] = []
  /** What a part is made of, read back by the shader in geo.ts: 0 cloth, 1 skin, 2 straight hair, 3 curls, 4 leather, eyes and metal. */
  mat = 0
  /** Parts of the head are measured with the scale of the head, also when they hang on several bones. */
  face = false
  constructor(private skin: string) {}
  add(g: THREE.BufferGeometry, color: string, w: Weigh, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 | number = 1, shade = .16) {
    const geo = g.index ? g.toNonIndexed() : g
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'tone' && k !== 'strand') geo.deleteAttribute(k)
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)))
    geo.computeBoundingBox()
    const { min, max } = geo.boundingBox!, pos = geo.attributes.position, n = pos.count, c = new THREE.Color(color)
    const tone = geo.attributes.tone, strand = geo.attributes.strand, kind = new Float32Array(n * 2), mat = color === this.skin ? 1 : this.mat
    const col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const y = pos.getY(i), k = 1 - shade * (1 - (y - min.y) / (max.y - min.y || 1))
      if (tone) c.setRGB(tone.getX(i), tone.getY(i), tone.getZ(i)); col.set([c.r * k, c.g * k, c.b * k], i * 3); kind.set([mat, strand ? strand.getX(i) : pos.getX(i) * .4 + pos.getZ(i) * .1], i * 2)
      if (typeof w === 'object') { w.many(pos.getX(i), y, pos.getZ(i)).slice(0, 4).forEach(([a, t], k) => { si[i * 4 + k] = B[a]; sw[i * 4 + k] = t }); continue }
      const [a, b, t] = typeof w === 'string' ? [w, w, 0] as const : w(pos.getX(i), y, pos.getZ(i))
      si.set([B[a], B[b], 0, 0], i * 4); sw.set([1 - t, t, 0, 0], i * 4)
    }
    geo.deleteAttribute('tone'); geo.deleteAttribute('strand'); geo.setAttribute('kind', new THREE.BufferAttribute(kind, 2))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4))
    grownUp(geo, this.face || (typeof w === 'string' && HEAD.has(w)), w === torsoW || w === 'spine'); this.parts.push(geo)
  }
  ball(r: number, color: string, w: Weigh, p: V3, s: V3 | number = 1, rot: V3 = [0, 0, 0], seg = 14) { this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * .75)), color, w, p, rot, s) }
  /** A surface from a formula. `f` gives a point, and if wanted a colour, a strand number and `off` for corners to leave out. It is turned so that it looks away from `mid`. */
  sheet(nu: number, nv: number, f: (u: number, v: number) => Spot, color: string, w: Weigh, o: { wrap?: boolean; mid?: V3; shade?: number } = {}) {
    const S: Spot[] = [], idx: number[] = [], W = o.wrap ? nu : nu + 1, mid = o.mid ?? up(0, .11, -.01), base = new THREE.Color(color)
    for (let j = 0; j <= nv; j++) for (let i = 0; i < W; i++) S.push(f(i / nu, j / nv))
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, b = j * W + (i + 1) % W, c = a + W, d = b + W; for (const t of [[a, b, c], [b, d, c]]) if (!t.every(k => S[k].off)) idx.push(...t) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(S.flatMap(q => q.p), 3)); g.setIndex(idx); g.computeVertexNormals()
    const n = g.attributes.normal; let out = 0; for (const i of idx) out += n.getX(i) * (S[i].p[0] - mid[0]) + n.getY(i) * (S[i].p[1] - mid[1]) + n.getZ(i) * (S[i].p[2] - mid[2])
    if (out < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals() }
    g.setAttribute('tone', new THREE.Float32BufferAttribute(S.flatMap(q => (q.c ?? base).toArray()), 3)); g.setAttribute('strand', new THREE.Float32BufferAttribute(S.map(q => q.s ?? 0), 1)); this.add(g, color, w, undefined, undefined, 1, o.shade ?? 0)
  }
  /** A lock of hair along points in metres, with a radius at each. */
  tress(pts: V3[], rad: number[], color: string, flat = 1, seg = 12, n = 12) {
    const path = new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q))), side = new THREE.Vector3(), nor = new THREE.Vector3(), t = new THREE.Vector3(), q = new THREE.Vector3()
    this.sheet(seg, n, (u, v) => { path.getPoint(v, q); path.getTangent(v, t); side.set(1, 0, 0).addScaledVector(t, -t.x).normalize(); nor.crossVectors(t, side); const k = v * (rad.length - 1), i = Math.min(rad.length - 2, Math.floor(k)), R = rad[i] + (rad[i + 1] - rad[i]) * (k - i), a = u * Math.PI * 2, x = Math.cos(a) * R, y = Math.sin(a) * R * flat; return { p: up(q.x + side.x * x + nor.x * y, q.y + side.y * x + nor.y * y, q.z + side.z * x + nor.z * y), s: Math.abs(u - .5) * .09 } }, color, 'head', { wrap: true, shade: .2, mid: up(...path.getPoint(.5).toArray() as V3) })
  }
  /** Cloth that lies flat on the front (or back) of the upper body: `f` gives x and y, `out` how far it stands off. */
  patch(f: (u: number, v: number) => [number, number], out: number, color: string, w: number, nu = 4, nv = 6, back = 1) { this.sheet(nu, nv, (u, v) => { const [x, y] = f(u, v), r = girth(y) + out; return { p: [x * w, y, back * Math.sqrt(Math.max(0, r * r - x * x)) * w * .8] } }, color, 'spine', { mid: [0, 1, 0], shade: .05 }) }
  /** A strip over the shoulder, from the chest to the back, and on under the arm. */
  strap(s: number, out: number, color: string, w: number) {
    const top = 1.165, tall = (r: number) => r > .178 ? top : r > .1 ? 1.18 + (.178 - r) / .078 * .055 : 1.235 + (.1 - r) / .03 * .045
    this.sheet(3, 34, (u, v) => { const x = .096 + u * .042, e = u === 0 || u === 1 ? -.006 : 0, R = girth(top), zt = Math.sqrt(R * R - x * x) * .8; let y, z
      if (v < .4 || v > .75) { y = v < .4 ? .9 + v / .4 * (top - .9) : top - (v - .75) / .25 * .1; const r = girth(y) + out + e; z = Math.sqrt(r * r - x * x) * .8 * (v < .5 ? 1 : -1) } else { const k = Math.cos((v - .4) / .35 * Math.PI); z = k * (zt + (out + e) * .8); y = tall(Math.hypot(x, k * zt / .8)) + (out + e) * (1 - Math.abs(k)) + .004 }
      return { p: [s * x * w, y, z * w] } }, color, 'spine', { mid: [s * .115 * w, 1.05, 0], shade: .1 })
    this.sheet(16, 2, (u, v) => { const a = .56 + u * 2, r = girth(.9) + out - .003; return { p: [s * Math.sin(a) * r * w, .905 - u * .04 + (v - .5) * .022, Math.cos(a) * r * w * .8] } }, color, 'spine', { mid: [0, .9, 0] })
  }
  /** A collar: it stands up at the neck and, with `leaf`, folds over into two points. */
  collar(color: string, gap: number, leaf: number, big = 1) {
    const P = leaf ? [[.078, 1.215], [.0735, 1.25], [.075, 1.268], [.0795, 1.272], [.086, 1.262], [.104, 1.232], [.12, 1.212]] : [[.084, 1.205], [.0765, 1.23], [.0735, 1.258], [.0765, 1.262], [.081, 1.235], [.09, 1.205]]
    this.sheet(36, P.length - 1, (u, v) => { const a = gap + u * (Math.PI * 2 - gap * 2), i = Math.round(v * (P.length - 1)), [r, y] = P[i], tip = leaf * Math.max(0, i - 3) / 3 * smooth(1.15, gap, Math.min(a, Math.PI * 2 - a)); return { p: [Math.sin(a) * r * (1 + tip * .18) * big, y - tip * .05 * big - .018 * Math.max(0, Math.cos(a)), Math.cos(a) * r * (1 + tip * .22) * big * .96 - .012] } }, color, 'spine', { mid: [0, 1.225, -.01], shade: .06 })
  }
  /** Cloth laid around the upper body, from the right hip over the left shoulder. */
  sash(half: number, color: string, out: number, w: number, shift = 0) {
    const at = girth
    const N = 40, M = 6, pos: number[] = [], idx: number[] = []
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const a = i / N * Math.PI * 2, y = THREE.MathUtils.clamp(.985 + .185 * Math.sin(a) + shift + (j / M * 2 - 1) * half, .79, 1.2), r = at(y) * out + (y > 1.17 ? .012 : 0); pos.push(Math.sin(a) * r * w, y, Math.cos(a) * r * w * .82) }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); this.add(g, color, 'spine')
  }
  lathe(pts: [number, number][], color: string, w: Weigh, s: V3 = [1, 1, 1], p: V3 = [0, 0, 0], seg = 24) { this.add(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), seg), color, w, p, [0, 0, 0], s) }
}
const torsoW: Mix = (_x, y) => ['hips', 'spine', smooth(.7, .95, y)]
const skirtW: Mix = (x, y) => { const down = 1 - smooth(.42, .78, y), side = smooth(-.14, .14, x); return side > .5 ? ['hips', 'legL', down * (side - .5) * 1.5] : ['hips', 'legR', down * (.5 - side) * 1.5] }
/** A skirt down to the feet follows both knees; in the middle it stays between them. */
const longW: Weigh = { many: (x, y) => { const h = smooth(.42, .78, y), k = (1 - smooth(.3, .42, y)) * (1 - h), s = smooth(-.16, .16, x), l = 1 - h - k; return h > 0 ? [['hips', h], ['legL', (l + k) * s], ['legR', (l + k) * (1 - s)]] : [['legL', l * s], ['legR', l * (1 - s)], ['shinL', k * s], ['shinR', k * (1 - s)]] } }
const tint = (c: string, l: number) => '#' + new THREE.Color(c).offsetHSL(0, 0, l).getHexString()

export function buildBody(L: Look) {
  const b = new Body(L.skin), skin = L.skin, w = L.build, hair = L.hairColor, top = L.topColor, acc = L.accent, hatC = L.hatColor ?? acc, extraC = L.extraColor ?? acc
  // Legs and shoes
  for (const [s, leg, shin] of [[1, 'legL', 'shinL'], [-1, 'legR', 'shinR']] as const) {
    const wLeg: Weigh = (_x, y) => [leg, shin, 1 - smooth(.33, .46, y)], bare = L.bottom === 'shorts', skirt = L.bottom === 'skirt' || L.top === 'dress' || L.top === 'saree'
    const round = (r: [number, number][], c: string, dz = 0) => b.add(new THREE.LatheGeometry(r.map(q => new THREE.Vector2(q[0] * (q[1] > .5 ? w : 1), q[1])), 14), c, wLeg, [s * .1, 0, dz])
    if (skirt || bare) round([[.036, .06], [.038, .12], [.05, .2], [.057, .29], [.049, .37], [.05, .42], [.062, .5], [.078, .6], [.086, .7], [0, .74]], skin)
    else round([[.05, .085], [.062, .08], [.064, .1], [.061, .2], [.064, .29], [.063, .36], [.067, .42], [.077, .52], [.09, .62], [.093, .7], [0, .75]], L.bottomColor)
    if (bare) b.add(new THREE.CylinderGeometry(.115 * w, .12 * w, .3, 14, 4), L.bottomColor, wLeg, [s * .1, .58, 0])
    b.mat = 4; b.ball(.095, L.shoes, shin, [s * .104, .05, .05], [.62, .46, 1.42]); b.ball(.1, tint(L.shoes, -.08), shin, [s * .104, .014, .05], [.64, .14, 1.42]); b.add(new THREE.CylinderGeometry(.045, .056, .07, 12), L.shoes, shin, [s * .1, .075, -.01]); b.mat = 0
  }
  // Body and clothes
  const slim = L.top === 'dress' || L.top === 'saree' || L.bottom === 'skirt' ? 1 : 0
  const t = L.top === 'saree' ? 'dress' : L.top === 'kurta' ? 'shirt' : L.top, long = t === 'coat' ? .5 : t === 'dress' ? .3 : t === 'sweater' || t === 'poncho' ? .68 : .72
  b.lathe([[0, .64], [.17, .65], [.195, .74], [.19, .84], [.2, .98], [.205, 1.08], [.175, 1.18], [.09, 1.235], [0, 1.24]], t === 'overalls' || L.top === 'saree' ? acc : top, torsoW, [w, 1, w * .8])
  b.add(new THREE.LatheGeometry([[.1, 1.2], [.088, 1.222], [.071, 1.245], [.0625, 1.275], [.061, 1.31], [.063, 1.36]].map(q => new THREE.Vector2(...q as [number, number])), 22), skin, (_x, y) => ['spine', 'head', smooth(1.215, 1.29, y)], [0, 0, -.016], undefined, [1 - .08 * slim, 1, 1.04], .1)
  if (t === 'overalls') { b.lathe([[.21, .62], [.206, .8], [.204, .95]], L.bottomColor, torsoW, [w, 1, w * .82]); b.add(new RoundedBoxGeometry(.24, .22, .03, 1, .012), L.bottomColor, 'spine', [0, 1.03, .165 * w]); for (const s of [-1, 1]) b.add(new RoundedBoxGeometry(.045, .3, .02, 1, .008), L.bottomColor, 'spine', [s * .1, 1.12, .135 * w], [-.32, 0, 0]) }
  else if (t === 'coat' || t === 'jacket') {
    b.lathe([[.215 + (.8 - long) * .22, long], [.21, .8], [.222, 1], [.2, 1.17], [.1, 1.24]], top, (x, y, z) => y < .72 ? skirtW(x, y, z) : torsoW(x, y, z), [w, 1, w * .84])
    b.patch((u, v) => [(u - .5) * .012, .74 + v * .24], .04, tint(top, -.12), w, 1, 6); b.mat = 4; for (const y of [.8, .88, .96]) b.ball(.012, t === 'coat' ? '#efe4cf' : '#3a2c22', 'spine', [.028, y, (girth(y) + .04) * w * .8], [1, .72, .35], undefined, 9); b.mat = 0
    b.patch((u, v) => [(u - .5) * .15 * v ** .8, .97 + v * .22], .037, acc, w, 6, 8); for (const s of [-1, 1]) { b.patch((u, v) => [s * (.004 + .06 * v + u * (.012 + .07 * Math.sin(Math.min(1, v * 1.25) * 1.9))), .965 + v * .225], .043, tint(top, .045), w, 4, 10); b.patch((u, v) => [s * (.07 + u * .085), .79 + v * .03], .042, tint(top, -.05), w, 4, 1) } b.collar(tint(acc, .04), .13, 1); b.collar(tint(top, .03), .5, .7, 1.14)
  } else if (t === 'sweater') { b.lathe([[.2, .66], [.225, .68], [.225, .76], [.214, .78], [.222, 1], [.2, 1.17], [.1, 1.235]], top, torsoW, [w, 1, w * .84]); b.add(new THREE.TorusGeometry(.083, .034, 8, 18), acc, 'spine', [0, 1.21, 0], [Math.PI / 2, 0, 0]); for (const y of [.9, .95]) b.lathe([[.222, y - .012], [.227, y], [.222, y + .012]], acc, torsoW, [w, 1, w * .84]) }
  else if (t === 'vest' || t === 'shirt') { if (t === 'vest') b.lathe([[.21, .7], [.206, .8], [.218, .95], [.219, 1.06], [.21, 1.11], [.186, 1.17]], acc, torsoW, [w, 1, w * .84]); const o = t === 'vest' ? .034 : .006
    if (L.top !== 'kurta') { b.patch((u, v) => [(u - .5) * .034, .76 + v * (t === 'vest' ? .3 : .425)], o, t === 'vest' ? tint(acc, -.05) : tint(top, .03), w, 2, 12); b.mat = 4; for (const y of t === 'vest' ? [.8, .88, .96, 1.04] : [.82, .9, .98, 1.06, 1.13]) b.ball(.0085, '#efe4cf', 'spine', [0, y, (girth(y) + o + .001) * w * .8], [1, .72, .35], undefined, 8); b.mat = 0; b.collar(tint(top, .035), .13, 1) }
    if (t === 'shirt' && L.top !== 'kurta') { b.patch((u, v) => [.052 + u * .078, 1.012 + v * .078 - (v < .1 ? .012 * (1 - Math.abs(u * 2 - 1)) - .012 : 0)], .006, tint(top, -.035), w, 4, 6); b.patch((u, v) => [.05 + u * .082, 1.086 + v * .014], .009, tint(top, .02), w, 4, 1) }
    b.lathe([[0, .615], [.1, .622], [.175, .65], [.203, .7], [.203, .73]], L.bottomColor, 'hips', [w, 1, w * .82]); b.lathe([[.196, .725], [.207, .73], [.207, .76], [.196, .765]], '#4e3526', 'hips', [w, 1, w * .84]) }
  else if (t === 'poncho') { b.lathe([[.38, .72], [.385, .74], [.3, .95], [.235, 1.12], [.1, 1.235]], top, (_x, y) => ['spine', 'hips', (1 - smooth(.7, .95, y)) * .5], [w, 1, w * .84]); b.lathe([[.372, .77], [.366, .8]], acc, 'spine', [w * 1.01, 1, w * .85]); b.lathe([[.335, .87], [.326, .9]], acc, 'spine', [w * 1.01, 1, w * .85]) }
  if (t === 'dress' || L.bottom === 'skirt') { const sari = L.top === 'saree', lo = sari ? .06 : t === 'dress' ? .3 : .36, sw: Weigh = sari ? longW : skirtW, belt = t === 'vest' ? .222 : .206, col = t === 'dress' ? top : L.bottomColor; const R = sari ? .225 : .29; b.lathe([[R - .01, lo], [R, lo + .01], ...(sari ? [[.222, .2], [.222, .32], [.226, .42]] as [number, number][] : []), [sari ? .228 : .256, .52], [.226, .64], [belt + .008, .74], [belt - .002, .82], [.15, .87]], col, sw, [w, 1, w * .86]); b.lathe([[R + .003, lo + .02], [R - .001, lo + .055]], acc, sw, [w * 1.01, 1, w * .87]); b.lathe([[belt - .02, .775], [belt + .006, .785], [belt + .007, .83], [belt - .02, .84]], sari ? top : acc, torsoW, [w, 1, w * .86]) }
  if (L.top === 'kurta') { // a long shirt to the knee, slit at the sides, with a patterned hem
    b.lathe([[.262, .4], [.258, .42], [.232, .58], [.212, .74], [.21, .84]], top, skirtW, [w, 1, w * .86], undefined, 24); b.lathe([[.264, .405], [.257, .45]], acc, skirtW, [w * 1.01, 1, w * .87], undefined, 24); b.patch((u, v) => [(u - .5) * .05, .9 + v * .29], .007, acc, w, 2, 10); b.mat = 4; for (const y of [.97, 1.04, 1.11]) b.ball(.008, '#efe4cf', 'spine', [0, y, (girth(y) + .009) * w * .8], [1, .72, .4], undefined, 8); b.mat = 0; b.collar(acc, .1, 0)
  }
  if (L.top === 'saree') { // pleats in front, and the long end over the left shoulder and down the back
    for (let i = 0; i < 5; i++) b.add(new THREE.CapsuleGeometry(.016, .62, 3, 6, 8), tint(top, i % 2 ? .03 : -.02), longW, [(i - 2) * .03, .44, .185 * w - Math.abs(i - 2) * .005], [-.02, 0, 0])
b.sash(.115, top, 1.075, w); b.sash(.016, acc, 1.1, w, -.1)
    b.add(new RoundedBoxGeometry(.19, .72, .035, 2, .015), top, (_x, y) => ['spine', 'hips', 1 - smooth(.6, .95, y)], [.12, .82, -.2 * w], [.06, 0, .06]); b.add(new RoundedBoxGeometry(.2, .1, .04, 1, .012), acc, 'hips', [.14, .48, -.225 * w], [.06, 0, .06])
    b.ball(.012, '#c8432f', 'head', [0, 1.565, .227], 1, undefined, 7)
  }
  if (t === 'dress' || t === 'overalls' || t === 'poncho') b.add(new THREE.TorusGeometry(.082, .011, 6, 22), t === 'overalls' || L.top === 'saree' ? tint(acc, -.04) : tint(top, -.05), 'spine', [0, 1.234, -.008], [Math.PI / 2 + .12, 0, 0])
  // Arms and hands
  const sleeve = L.top === 'saree' ? acc : t === 'vest' ? top : t === 'overalls' ? acc : top, short = L.top === 'saree' || t === 'dress' || (t === 'shirt' && L.top !== 'kurta' && !!(new THREE.Color(top).getHex() & 1))
  for (const [s, arm, fore] of [[1, 'armL', 'foreL'], [-1, 'armR', 'foreR']] as const) {
    const wArm: Weigh = (_x, y) => [arm, fore, 1 - smooth(.87, .98, y)], X = .235 + (w - 1) * .16
    const limb = (r: [number, number][], c: string) => b.add(new THREE.LatheGeometry(r.map(q => new THREE.Vector2(q[0], q[1])), 14), c, wArm, [s * X, .945, 0], [0, 0, s * .07])
    if (short) { limb([[.028, -.24], [.031, -.2], [.042, -.1], [.043, -.05], [.042, -.01], [.046, .04], [.052, .12], [.05, .2]], skin); limb([[.056, .062], [.066, .058], [.068, .08], [.07, .14], [.066, .19], [.045, .225], [0, .235]], sleeve); limb([[.066, .056], [.0695, .058], [.0705, .076], [.068, .078]], tint(sleeve, -.05)) }
    else limb([[.03, -.222], [.043, -.226], [.045, -.2], [.05, -.1], [.051, -.05], [.052, -.01], [.055, .04], [.063, .12], [.066, .17], [.058, .205], [.035, .228], [0, .235]], sleeve)
    if (!short) b.add(new THREE.CylinderGeometry(.045, .047, .028, 14), tint(sleeve, -.05), fore, [s * (X + .015), .735, 0], [0, 0, s * .07])
    b.ball(.034, skin, fore, [s * (X + .02), .683, .004], [.5, 1.15, 1.1]); for (let i = 0; i < 4; i++) b.add(new THREE.CapsuleGeometry(.0092, [.04, .05, .046, .032][i], 2, 6), skin, fore, [s * (X + .019), .628 + [.004, 0, .002, .009][i], .03 - i * .0185], [.05, 0, s * -.12]); b.add(new THREE.CapsuleGeometry(.0105, .034, 2, 6), skin, fore, [s * (X + .008), .676, .042], [-.5, 0, s * -.1])
  }
  // Head
  b.face = true
  const C = (c: string) => new THREE.Color(c), S = C(skin), W = L.face * .5 + .5, soft = slim, hsl = C(hair).getHSL({ h: 0, s: 0, l: 0 }), old = hsl.l > .5 && hsl.s < .3, h = L.hair, brim = L.hat !== 'none'
  const F: Face = { nose: L.nose, eye: .55 + .45 * L.eyeSize, soft, old, eyeZ: 0 }; F.eyeZ = faceAt(EYE.x, EYE.y, F)[2] - EYE.d + .0055
  const at3 = (q: V3) => up(q[0] * W, q[1], q[2]), blood = C(skin).lerp(C('#a83a30'), .5), dark = C(skin).multiplyScalar(.45), hairC = C(hair), shaved = C(skin).lerp(C(hair), .5), loose = h === 'bob' || h === 'long' || h === 'wavy'
  b.sheet(60, ROWS.length - 1, (u, v) => {
    const y = ROWS[Math.round(v * (ROWS.length - 1))], a = turn(u), q = skull(y, a, F), X = Math.abs(q[0]), c = S.clone(), g = (cx: number, cy: number, sx: number, sy: number) => Math.abs(a) < 1.5 ? bump(X, y, cx, cy, sx, sy) : 0
    c.lerp(blood, .13 * g(.044, .095, .017, .014) * (L.cheeks ? 2 : 1) + .16 * g(0, .088, .012, .008) + .12 * g(0, .06, .03, .014)); c.lerp(dark, .28 * g(EYE.x, .119, .015, .005) * (old ? 1.7 : 1) + .22 * g(.02, .137, .01, .008) + .85 * g(.0068 * (.72 + .28 * L.nose), .0785, .0034, .0024) + (old ? .3 * g(.024 + (.09 - y) * .35, .076, .0025, .014) : 0) + .16 * g(0, .042, .014, .004))
    if (h !== 'bald') c.lerp(hairC, .7 * smooth(-.005, .005, y - LINE(Math.abs(a))[0])); else c.lerp(shaved, .16 * smooth(-.012, .01, q[1] - LINE(Math.abs(a))[0]))
    if (L.beard !== 'none' && Math.abs(a) < 1.6) c.lerp(L.beard === 'stubble' ? shaved : hairC, (L.beard === 'stubble' ? .55 : .7) * smooth(-.005, .005, bearded(L.beard, q[0], y, a)))
    return { p: at3(q), c }
  }, skin, 'head', { wrap: true })
  const E = F.eye, half = .0148 * E, almond = (x: number, top: boolean) => { const k = Math.max(0, 1 - (Math.abs(x) / half) ** 2.3) ** .72; return (top ? .0056 : -.0044) * E * k }, ball = (x: number, y: number) => F.eyeZ + EYE.d * Math.sqrt(Math.max(.02, 1 - (x / EYE.w / E) ** 2 - (y / EYE.h / E) ** 2))
  b.mat = 4
  for (const s of [-1, 1]) {
    // The eye lies on the lid like a leaf. When it closes, the lid under it is seen.
    const eye = (dx: number, dy: number, out: number): V3 => up(s * (EYE.x + dx) * W, EYE.y + dy + dx * .07, ball(dx, dy) + out), reach = (a: number) => { let lo = 0, hi = half; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2, x = Math.cos(a) * m, y = Math.sin(a) * m; if (Math.abs(y) < Math.abs(almond(x, y > 0))) lo = m; else hi = m } return lo }
    const ringOf = (r0: number, r1: number, c: string, out: number, rim?: string) => b.sheet(28, 1, (u, v) => { const a = u * Math.PI * 2, r = Math.min(reach(a), v ? r1 : r0) ; return { p: eye(Math.cos(a) * r, Math.sin(a) * r + (r1 < .01 ? .0004 : 0), out), c: C(v && rim ? rim : c) } }, c, 'eyes', { wrap: true, mid: up(s * EYE.x * W, EYE.y, 0) })
    ringOf(.0058, 1, '#e9e2da', .0006, '#cdb5aa'); ringOf(.0026, .0062, tint(L.eyes, .05), .0008, tint(L.eyes, -.1)); ringOf(0, .0028, '#0d0a09', .0009)
    b.ball(.0011, '#ffffff', 'eyes', eye(.0021, .0024, .0011), [1 / .4, 1 / .5, 1 / .455], undefined, 6)
    const strip = (n: number, f: (x: number, v: number) => [number, number], c: THREE.Color, c2: THREE.Color, w: Weigh) => b.sheet(18, n, (u, v) => { const x = (u * 2 - 1) * half * 1.02, [y, out] = f(x, v); return { p: eye(x, y, out), c: c.clone().lerp(c2, v) } }, '#ffffff', w, { mid: up(s * EYE.x * W, EYE.y, 0) })
    strip(1, (x, v) => [almond(x, true) - .0006 + v * (.0013 + .0004 * soft), .0013 + v * .0009], C('#1a1210'), C('#2a1c16'), 'eyes'); strip(1, (x, v) => [almond(x, false) + .0004 - v * .0012, .0009 + v * .0002], C(skin).lerp(blood, .35), S, 'eyes')
    b.mat = 1; strip(4, (x, v) => { const k = Math.max(0, 1 - (Math.abs(x) / half / 1.03) ** 2.4) ** .6; return [almond(x, true) + .0004 + v * .0048 * k, .0002 + .0017 * Math.sin((.18 + .82 * v) * Math.PI) * k] }, C(skin).multiplyScalar(.86), C(skin).multiplyScalar(.7), (_x, y) => ['eyes', 'head', smooth(1.24 + (EYE.y + .003 * E) / .5, 1.24 + (EYE.y + .0095 * E) / .5, y)]); b.mat = 4
    // The brow: short hairs that thin out to the side
    b.mat = 2; b.sheet(12, 3, (u, v) => { const x = .0125 + u * .038, th = (.0058 - .0018 * soft) * (Math.min(1, .55 + u * 3) * (1 - u ** 2.2 * .8)), q = faceAt(x, .1505 + .0052 * Math.sin(u * 2.3) - .001 * u + (x - .031) * Math.tan(L.brow) * .55 + (v - .5) * th, F); return { p: up(s * q[0] * W, q[1], q[2] + .0004 + .0016 * Math.sin(v * Math.PI)), s: x * .8 + v * .003 } }, h === 'bald' && !old ? '#3a2820' : tint(hair, old ? -.12 : -.02), 'brows'); b.mat = 4
    if (L.freckles) for (let i = 0; i < 6; i++) { const q = faceAt(.02 + luck(i) * .03, .092 + luck(i + 9) * .014, F); b.ball(.0011 + luck(i) * .0005, '#' + C(skin).lerp(dark, .35).getHexString(), 'head', up(s * q[0] * W, q[1], q[2]), [1 / .4, 1 / .5, .5], undefined, 5) }
    if (L.glasses) { b.add(new THREE.TorusGeometry(.054, .0045, 6, 26), '#2c2624', 'head', up(s * EYE.x * W, .128, .097), [0, s * .1, 0]); b.add(new RoundedBoxGeometry(.006, .012, .23, 1, .003), '#2c2624', 'head', up(s * .0655 * W, .134, .043), [0, s * -.17, 0]) }
    // The ear: a rim that rolls over, the fold inside it, the hollow and the lobe
    const ear = (z: number, y: number, x: number): V3 => up(s * (.0705 * W + x), y, z), ex = (z: number, y: number) => .002 + (-.004 - z) * (.12 + .28 * smooth(.095, .125, y)), tube = (q: [number, number][], r: number) => b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q.map(([z, y]) => new THREE.Vector3(...ear(z, y, ex(z, y))))), 18, r, 6), skin, 'head', undefined, undefined, 1, .1)
    b.add(new THREE.SphereGeometry(1, 14, 10), '#' + C(skin).lerp(C('#7a2c20'), .22).getHexString(), 'head', ear(-.0135, .12, .0045), [0, s * .42, 0], [.0035 / .4, .027 / .5, .0135 / .455]); tube([[-.004, .121], [-.003, .136], [-.01, .1475], [-.021, .146], [-.0275, .134], [-.025, .118], [-.017, .107], [-.01, .1]], .0074); tube([[-.012, .138], [-.0195, .133], [-.0195, .12], [-.013, .11], [-.006, .112]], .0058); b.ball(1, skin, 'head', ear(-.0085, .099, .0022), [.0038 / .4, .0072 / .5, .0062 / .455], [0, s * .3, 0], 10)
  }
  if (L.glasses) b.add(new THREE.CylinderGeometry(.0045, .0045, .05, 6), '#2c2624', 'head', up(0, .131, .1), [0, 0, Math.PI / 2])
  // The mouth: the outer edge of the lips stays on the face, the inner edge follows the bone. It is built open; at rest the bone closes it.
  const lips = (top: boolean) => { const c0 = C(skin).lerp(C('#9a3434'), .3 + .14 * soft), c1 = C(skin).lerp(C('#8a2a2c'), .46 + .14 * soft); return b.sheet(24, 6, (u, v) => { const x = (u * 2 - 1), k = Math.sqrt(Math.max(0, 1 - x * x)), outer = top ? .0605 + .0072 * k ** 1.5 * (1 - .2 * Math.exp(-((x / .17) ** 2))) : .0595 - .0085 * k ** 1.3, inner = .06 + (top ? .0022 : -.0052) * k, y = outer + (inner - outer) * v, q = faceAt(x * .0245, y, F); return { p: up(q[0] * W, q[1] - .0008, q[2] + .0003 + (top ? .003 : .0042) * k * Math.sin((.08 + .8 * v) * Math.PI)), c: c0.clone().lerp(c1, v * v), s: v } }, '#ffffff', { many: (px, py) => { const x = Math.abs(px * .4 / W / .0245), k = Math.sqrt(Math.max(0, 1 - x * x)), y = (py - 1.24) * .5 + .0008, outer = top ? .0605 + .0072 * k ** 1.5 : .0595 - .0085 * k ** 1.3, inner = .06 + (top ? .0022 : -.0052) * k, m = k < .1 ? 1 : Math.min(1, Math.max(0, (y - outer) / (inner - outer))); return [['mouth', m], ['head', 1 - m]] } }) }
  lips(true); lips(false); b.sheet(16, 4, (u, v) => { const x = u * 2 - 1, k = Math.sqrt(Math.max(0, 1 - x * x)), q = faceAt(x * .0235, .06 + (.0024 - v * .0079) * k, F); return { p: up(q[0] * W, q[1] - .0008, q[2] + .0007), c: C(v < .3 ? '#d8cfc4' : '#3a1212') } }, '#ffffff', 'mouth')
  // Hair: a second skin over the skull. Where it ends it dives under the real one, so the hairline is soft and never a cut edge.
  const cover = (T: (a: number, y: number, x: number, z: number) => number, m: (a: number, y: number, x: number) => number, st: (a: number, x: number, y: number, z: number) => number, soft_ = .013, nu = 64, ys = ROWS, low?: (a: number) => number) => b.sheet(nu, ys.length - 1, (u, v) => {
    const a = (u * 2 - 1) * Math.PI, lo = low?.(a) ?? 0, y = low ? lo + (.238 - lo) * v ** 1.35 : ys[Math.round(v * (ys.length - 1))], q = skull(y, a, F), k = low ? y - lo : m(a, q[1], q[0]), n = new THREE.Vector3(q[0] / .0056, (q[1] - .125) / .013, (q[2] + .006) / .009).normalize(), d = -.004 + (T(a, q[1], q[0], q[2]) + .004) * smooth(-.002, soft_, k)
    return { p: up((q[0] + n.x * d) * W, q[1] + n.y * d, q[2] + n.z * d), s: st(a, q[0], q[1], q[2]), off: k < -.004 }
  }, hair, 'head', { wrap: true })
  b.mat = h === 'curly' || h === 'afro' ? 3 : 2
  if (h !== 'bald') {
    const fringe = (a: number) => .0045 * wob(a + 9, 22) + .003 * wob(a + 9, 60), back = h === 'bun' || h === 'topknot' || h === 'ponytail' || h === 'braids', part = .022
    const lean = (a: number, x: number, y: number, z: number) => back ? Math.atan2(x, Math.max(.004, y - .1)) * .09 : h === 'short' ? x * .8 + z * .25 + a * .02 : h === 'sidepart' && y > .17 ? z * .9 + x * .12 : loose && y > .18 ? z * .9 + Math.abs(x) * .2 : a * .085
    const crown = (y: number) => smooth(.14, .215, y), under = (d: number, y: number) => brim ? d + (.004 - d) * smooth(.135, .165, y) : d
    const T = (a: number, y: number, x: number, z: number) => {
      const c = crown(y), f = smooth(-.03, .07, z)
      if (h === 'short') return under(.005 + c * (.009 + .007 * f) + c * .005 * wob(x * 40 + z * 14 + 7, 3.4), y)
      if (h === 'sidepart') { const d = x - part, side = d < 0 ? 1 : .55; return under(.0055 + c * side * (.011 + .008 * f) * Math.min(1, .25 + Math.abs(d) * 90) + c * .003 * wob(z * 40 + 9, 3), y) }
      if (loose) return under(.008 + .009 * smooth(.19, .13, y) + c * .008 * Math.min(1, .3 + Math.abs(x - .008) * 80) + .002 * wob(a * 2 + 9, 9), y)
      if (h === 'curly') return under(.011 + c * .011 + .009 * wob(a * 3 + y * 25 + 20, 2.6) * Math.cos(y * 190 + a * 7) + .004 * Math.sin(a * 21 + y * 90), y)
      if (h === 'afro') return brim ? under(.022, y) : .036 + .012 * c + .004 * Math.sin(a * 17 + y * 120) * Math.cos(y * 210 - a * 9)
      return under(.0055 + c * .005 + .0012 * wob(lean(a, x, y, z) * 60 + 30, 3), y) - (h === 'braids' ? .004 * Math.exp(-((x / .003) ** 2)) * c : 0)
    }
    cover(T, () => 0, lean, h === 'afro' ? .03 : back ? .02 : .013, 90, ROWS.slice(0, 27), a => (loose ? LOOSE : LINE)(Math.abs(a))[0] - fringe(a))
    if (loose) { // hair that hangs down: outside, round the ends and up again inside
      const end = h === 'bob' ? .012 : -.125, a0 = .98, wave = h === 'wavy' ? 1 : .15
      b.sheet(46, 24, (u, v) => {
        const a = a0 + u * (Math.PI * 2 - a0 * 2), side = Math.min(u, 1 - u), out = v < .7, k = out ? v / .7 : 1 - (v - .7) / .3 * .8, tip = end + .05 * (1 - smooth(0, .2, side)) * (h === 'bob' ? .2 : 1) + .012 * wob(u + 3, 26), y = .178 + (tip - .178) * k, q = skull(Math.max(y, .128), a), low = smooth(.06, -.1, y), hang = smooth(.17, .1, y)
        const th = .013 * smooth(0, .12, side), curl = wave * hang * (.006 * Math.sin(y * 85 + a * 2.2 + 2.4 * wob(a + 7, 4)) + .003 * Math.sin(y * 150 + a * 9)), bobIn = h === 'bob' ? -.016 * smooth(.06, .012, y) : 0, r = .003 + .016 * smooth(.178, .13, y) + curl + bobIn + .0022 * wob(a + 5, 13) - (out ? 0 : th), l = Math.hypot(q[0], q[2] + .01), back_ = Math.max(0, -Math.cos(a))
        return { p: up((q[0] + q[0] / l * r) * W, y, q[2] + (q[2] + .01) / l * r - low * (h === 'bob' ? -.02 : .034) * back_ + low * .02 * (1 - back_) * (h === 'bob' ? 0 : 1)), s: a * .085 + curl * .3 }
      }, tint(hair, -.004), 'head', { mid: up(0, .05, -.03), shade: .12 })
    }
    if (h === 'bun' || (h === 'topknot' && !brim)) {
      const at: V3 = h === 'bun' ? [0, .135, -.128] : [0, .262, -.02], R = h === 'bun' ? .037 : .031, flip = h === 'bun'
      b.sheet(26, 12, (u, v) => { const a = u * Math.PI * 2, f = (v - .5) * Math.PI, r = R * (1 + .07 * Math.sin(a * 3 + f * 5)) * Math.cos(f), d = Math.sin(f) * R * .78; const x = Math.cos(a) * r, y = Math.sin(a) * r; return { p: up(at[0] + x, at[1] + (flip ? y : d), at[2] + (flip ? d : y)), s: (a * .45 + f * 1.3) * .03 } }, hair, 'head', { wrap: true, mid: up(...at), shade: .15 })
      b.mat = 0; b.add(new THREE.TorusGeometry(1, .13, 6, 20), acc, 'head', flip ? up(0, .137, -.107) : up(0, .243, -.018), flip ? [.1, 0, 0] : [Math.PI / 2, 0, 0], flip ? [.024 / .4, .024 / .5, .024 / .455] : [.021 / .4, .021 / .455, .021 / .5]); b.mat = 2
    }
    if (h === 'ponytail') { b.tress([[0, .163, -.1], [0, .168, -.13], [.002, .135, -.152], [.004, .07, -.15], [.002, 0, -.142], [0, -.075, -.15]], [.012, .018, .027, .028, .023, .015, .002], hair, .8, 16, 20); b.mat = 0; b.add(new THREE.TorusGeometry(.036, .014, 6, 16), acc, 'head', up(0, .166, -.114), [.25, 0, 0]); b.mat = 2 }
    if (h === 'braids') for (const s of [-1, 1]) {
      const path = new THREE.CatmullRomCurve3(([[.066, .075, -.045], [.079, .045, -.02], [.085, 0, .035], [.088, -.05, .098], [.086, -.12, .127], [.084, -.17, .132]] as V3[]).map(q => new THREE.Vector3(s * q[0], q[1], q[2])))
      for (let i = 0; i < 22; i++) { const q = path.getPoint(i / 21), k = 1 - i / 21 * .38, o = i % 2 ? 1 : -1; b.ball(1, hair, 'head', up(q.x + o * .0042 * k, q.y, q.z), [.0125 * k / .4, .0165 * k / .5, .0125 * k / .455], [0, 0, o * .7], 8) }
      b.tress([[s * .084, -.17, .132], [s * .084, -.19, .134], [s * .083, -.212, .134]], [.007, .009, .001], hair, 1, 8, 5); b.mat = 0; b.ball(1, acc, 'head', up(s * .084, -.172, .132), [.0095 / .4, .007 / .5, .0095 / .455], undefined, 10); b.mat = 2
    }
    if (h === 'curly' || (h === 'afro' && !brim)) for (let i = 0; i < 90; i++) { // single curls that break the outline
      const y = .1 + .137 * luck(i), a = (luck(i + 200) * 2 - 1) * Math.PI, m = y - LINE(Math.abs(a))[0]; if (m < .006 || (brim && y > .14)) continue
      const q = skull(y, a), r = T(a, y, q[0], q[2]) - .003, n = new THREE.Vector3(q[0] / .0056, (q[1] - .125) / .013, (q[2] + .006) / .009).normalize(), R = (h === 'afro' ? .009 : .0085) * (.7 + .6 * luck(i + 50)); b.ball(1, hair, 'head', up((q[0] + n.x * r) * W, q[1] + n.y * r, q[2] + n.z * r), [R / .4, R / .5, R / .455], [luck(i) * 3, luck(i + 3) * 3, 0], 7)
    }
  }
  b.mat = 2
  if (L.beard === 'full' || L.beard === 'moustache') cover((a, y, x) => { const c = bump(x, y, 0, .012, .034, .024); return bearded('moustache', x, y, a) > 0 ? .0062 : .0075 + .013 * c + .003 * wob(a * 3 + y * 60 + 20, 5) }, (a, y, x) => Math.abs(a) > 1.6 ? -1 : bearded(L.beard, x, y - .001, a) + .0012 * wob(a + 5, 60), (a, _x, y) => a * .08 + y * .1, L.beard === 'full' ? .008 : .0035, 110, ROWS.filter(y => y < .125))
  if (L.top === 'saree') { b.mat = 0; const q = faceAt(0, .1535, F); b.ball(1, '#b3261e', 'head', up(0, q[1], q[2]), [.0042 / .4, .0042 / .5, .0012 / .455], undefined, 10) }
  b.mat = 0; b.face = false
  // Hats
  const H = (pts: [number, number][], c: string, y = 1.6, s: V3 = [1, 1, 1], rot: V3 = [-.1, 0, 0]) => b.add(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), 26), c, 'head', [0, y, -.012], rot, [s[0] * .87, s[1], s[2]])
  const big = h === 'afro' ? 1.12 : 1.03
  if (L.hat === 'straw') { H([[.44, -.02], [.43, .01], [.25, .03], [.245, .14], [.2, .19], [0, .2]], '#dcb870', 1.6, [big, 1, big]); H([[.254, .035], [.252, .08]], hatC, 1.6, [big, 1, big]) }
  if (L.hat === 'bowler') { H([[.33, .02], [.32, .0], [.255, .02], [.255, .1], [.21, .2], [.1, .245], [0, .25]], tint(hatC, -.12), 1.6, [big, 1, big]); H([[.262, .03], [.262, .07]], top, 1.6, [big, 1, big]) }
  if (L.hat === 'bucket') { H([[.36, -.06], [.35, -.05], [.262, .05], [.235, .17], [0, .19]], hatC, 1.61, [big, 1, big]) }
  if (L.hat === 'beanie') { H([[.262, -.03], [.27, 0], [.262, .04]], tint(hatC, -.08), 1.585, [big, 1, big]); H([[.257, .03], [.24, .13], [.15, .21], [0, .24]], hatC, 1.585, [big, 1, big]); b.ball(.05, '#f3e3c8', 'head', [0, 1.835, -.04]) }
  if (L.hat === 'beret') { b.ball(.27, hatC, 'head', [.045, 1.685, -.03], [1.08, .38, 1.05], [-.1, 0, -.2]); b.ball(.016, hatC, 'head', [.07, 1.8, -.03]) }
  if (L.hat === 'flatcap') { b.ball(.262, hatC, 'head', [0, 1.645, -.01], [1.02, .5, 1.08], [.06, 0, 0]); b.ball(.17, tint(hatC, -.06), 'head', [0, 1.61, .205], [1.15, .16, .8], [.18, 0, 0]) }
  if (L.hat === 'topi') { H([[.246, .02], [.25, .06], [.235, .15], [.2, .165], [0, .15]], '#f6f0e2', 1.585, [big * .98, 1, big * 1.06]) }
  if (L.hat === 'headscarf') { b.add(new THREE.SphereGeometry(.262, 24, 14, 0, Math.PI * 2, 0, 1.5), hatC, 'head', [0, 1.5, -.02], [-.38, 0, 0], [1.03, 1.05, 1.03]); b.ball(.055, hatC, 'head', [0, 1.4, -.25]); for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(.05, .17, 6), hatC, 'head', [s * .05, 1.31, -.26], [Math.PI + .2, 0, s * .4], [1, 1, .4]) }
  if (L.hat === 'turban') { b.ball(.252, hatC, 'head', [0, 1.66, -.02], [1.02, .72, 1.04]); for (const [y, r, q] of [[1.6, .235, .16], [1.645, .238, -.2], [1.7, .222, .24], [1.75, .185, -.16]]) b.add(new THREE.TorusGeometry(r, .046, 8, 26), tint(hatC, q > 0 ? .05 : -.04), 'head', [0, y, -.015], [Math.PI / 2 + q * .6, q, 0], [big, big * 1.04, 1]); b.ball(.026, '#f2cf63', 'head', [0, 1.7, .225]) }
  if (L.hat === 'chef') { H([[.235, -.02], [.24, .13]], '#fbf5e8', 1.62, [big, 1, big]); b.ball(.265, '#fbf5e8', 'head', [0, 1.82, -.03], [1.02, .52, 1.02]) }
  // Extras
  const x = L.extra
  if (x === 'apron') { b.lathe([[.272, .44], [.25, .6], [.23, .78], [.216, .85]], '#f3e6cd', skirtW, [w, 1, w * .92]); b.add(new THREE.LatheGeometry([[.217, .84], [.222, .95], [.222, 1.08], [.21, 1.14]].map(q => new THREE.Vector2(...q as [number, number])), 10, -.62, 1.24), '#f3e6cd', 'spine', [0, 0, 0], [0, 0, 0], [w, 1, w * .84]); b.add(new RoundedBoxGeometry(.1, .07, .008, 1, .003), tint('#f3e6cd', -.08), 'spine', [0, .97, .188 * w]) }
  if (x === 'scarf') { b.add(new THREE.TorusGeometry(.105, .044, 9, 20), extraC, 'spine', [0, 1.235, .012], [Math.PI / 2 - .1, 0, 0]); b.add(new RoundedBoxGeometry(.09, .3, .035, 1, .015), extraC, 'spine', [.07, 1.07, .19 * w], [-.06, 0, .08]) }
  if (x === 'satchel' || x === 'basket') { b.add(new THREE.TorusGeometry(.25, .013, 6, 26), '#6b4a33', 'spine', [0, .98, 0], [0, .1, .62], [.92, 1.25, .85]); b.add(new RoundedBoxGeometry(.08, .2, .24, 1, .03), x === 'satchel' ? '#8a5f3c' : '#c79a5b', 'hips', [.27 * w, .74, .02]); if (x === 'basket') for (let i = 0; i < 4; i++) b.ball(.045, ['#c8442f', '#e39a2e', '#8fa83f', '#c8442f'][i], 'hips', [.27 * w, .86, -.06 + i * .05], 1, undefined, 8) }
  if (x === 'backpack') { b.add(new RoundedBoxGeometry(.3, .36, .17, 2, .06), extraC, 'spine', [0, 1, -.24 * w]); b.add(new RoundedBoxGeometry(.22, .13, .06, 1, .025), tint(extraC, -.09), 'spine', [0, .92, -.335 * w]); for (const s of [-1, 1]) b.strap(s, t === 'sweater' || t === 'jacket' || t === 'coat' || t === 'vest' ? .046 : .014, tint(extraC, -.1), w) }
  if (x === 'flower') { b.ball(.03, '#f2cf63', 'spine', [.1, 1.1, .185 * w], 1, undefined, 8); for (let i = 0; i < 5; i++) b.ball(.026, '#e8776a', 'spine', [.1 + Math.cos(i * 1.257) * .04, 1.1 + Math.sin(i * 1.257) * .04, .18 * w], 1, undefined, 7) }
  if (x === 'bowtie') { for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(.045, .085, 8), extraC, 'spine', [s * .045, 1.195, .128], [0, 0, s * Math.PI / 2], [1, 1, .5]); b.ball(.021, tint(extraC, -.1), 'spine', [0, 1.195, .135]) }
  return mergeGeometries(b.parts)!
}

const PROPS: Record<string, () => THREE.Mesh[]> = {}
function prop(name: string, fn: () => [THREE.BufferGeometry, string, V3, V3?][]) { PROPS[name] = () => fn().map(([g, c, p, r]) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c, roughness: .8 })); m.position.set(...p); if (r) m.rotation.set(...r); m.castShadow = true; return m }) }
prop('hammer', () => [[new THREE.CylinderGeometry(.016, .018, .34, 7), '#a8744a', [0, 0, .1], [Math.PI / 2, 0, 0]], [new THREE.BoxGeometry(.07, .15, .07), '#5a5c60', [0, 0, .26]]])
prop('sweep', () => [[new THREE.CylinderGeometry(.016, .016, 1.35, 7), '#a8744a', [0, -.2, .1], [.25, 0, 0]], [new THREE.ConeGeometry(.12, .3, 9), '#d5ad5f', [0, -.9, -.07], [.25, 0, 0]]])
prop('water', () => [[new THREE.CylinderGeometry(.085, .1, .19, 12), '#4c8a80', [0, -.1, .06]], [new THREE.CylinderGeometry(.013, .02, .24, 7), '#4c8a80', [0, -.06, .22], [1, 0, 0]], [new THREE.TorusGeometry(.07, .012, 6, 12), '#4c8a80', [0, .01, .05], [0, Math.PI / 2, 0]]])
prop('fish', () => [[new THREE.CylinderGeometry(.007, .017, 2.1, 7), '#8a5f3c', [0, .5, .75], [1, 0, 0]], [new THREE.CylinderGeometry(.003, .003, 1.9, 4), '#f5efe0', [0, .1, 1.63]], [new THREE.SphereGeometry(.045, 8, 6), '#c8442f', [0, -.85, 1.63]]])
prop('write', () => [[new THREE.BoxGeometry(.2, .015, .27), '#fff7e6', [.12, .03, .12], [.3, 0, 0]], [new THREE.CylinderGeometry(.007, .007, .14, 6), '#33506b', [0, .06, .06], [.4, 0, .3]]])
prop('eat', () => [[new THREE.CylinderGeometry(.075, .045, .06, 12), '#f3e6cd', [.05, .01, .07]], [new THREE.CylinderGeometry(.062, .062, .01, 12), '#c8743a', [.05, .04, .07]]])
prop('serve', () => [[new THREE.CylinderGeometry(.045, .036, .09, 12), '#fbf5e8', [0, .03, .06]]])

export type Pose = { kind: string; pose?: string | null; anim?: string | null; speaking: boolean; mood: string; walked: number; speed: number; t: number; dt: number; phase: number }
const SAD = new Set(['sad', 'worried', 'lonely', 'tired']), GLAD = new Set(['happy', 'amused', 'hopeful', 'proud', 'content'])

export class Figure {
  mesh: THREE.SkinnedMesh; root = new THREE.Group(); bone = {} as Record<BoneName, THREE.Bone>
  private now: Record<string, number> = {}; private held = ''; private props: THREE.Mesh[] = []; private blink = 2; private base = JOINT.hips[1]
  constructor(public look: Look, public gait: Record<string, number>) {
    const names = Object.keys(B) as BoneName[], geo = buildBody(look)
    for (const n of names) { const b = new THREE.Bone(), p = PARENT[n], o = p ? JOINT[p] : [0, 0, 0]; b.position.set(JOINT[n][0] - o[0], JOINT[n][1] - o[1], JOINT[n][2] - o[2]); this.bone[n] = b; if (p) this.bone[p].add(b) }
    this.mesh = new THREE.SkinnedMesh(geo, personMat); this.mesh.add(this.bone.hips); this.mesh.bind(new THREE.Skeleton(names.map(n => this.bone[n])))
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.root.add(this.mesh)
    this.root.scale.set(look.height, look.height, look.height)
  }
  /** Move a joint angle softly towards its target. */
  private go(key: string, v: number, dt: number, rate = 9) { const o = this.now[key]; return (this.now[key] = o === undefined ? v : o + (v - o) * Math.min(1, dt * rate)) }
  private hold(name: string) {
    if (name === this.held) return
    this.props.forEach(p => { p.removeFromParent(); p.geometry.dispose(); (p.material as THREE.Material).dispose() }); this.held = name; this.props = PROPS[name]?.() ?? []
    this.props.forEach(p => { p.position.add(new THREE.Vector3(-.02, -.28, .02)); this.bone.foreR.add(p) })
  }
  update(o: Pose) {
    const { t, dt } = o, g = this.gait, B_ = this.bone, sin = Math.sin, cos = Math.cos, walking = o.kind === 'walk' && o.speed > .05
    // Targets: x swings forward (negative) and back, z opens outward.
    let hipY = 0, hipZ = 0, hipYaw = 0, hipRoll = 0, spX = g.lean, spY = 0, spZ = 0, hX = 0, hY = 0, hZ = 0
    let aLx = 0, aLz = .1, fL = -.22, aRx = 0, aRz = -.1, fR = -.22, lL = 0, lR = 0, kL = .03, kR = .03, rate = 9
    const br = sin(t * 1.7 + o.phase)
    if (walking) {
      const stride = 1.44 * g.stride * this.look.height, ph = (o.walked / stride) * Math.PI * 2, A = .5 * g.stride, s = sin(ph), c = cos(ph); rate = 26
      lL = -A * s; lR = A * s; const swingL = Math.max(0, c), swingR = Math.max(0, -c)
      kL = .1 + .98 * Math.pow(swingL, 1.4) + .1 * Math.max(0, -s) * (1 - swingL); kR = .1 + .98 * Math.pow(swingR, 1.4) + .1 * Math.max(0, s) * (1 - swingR)
      hipY = (-.034 * s * s + .012) * g.bounce; hipRoll = .035 * c * g.sway; hipYaw = .1 * s * g.sway; hipZ = .012 * c * g.sway; spY = -.17 * s * g.arms; spZ = -.03 * c * g.sway; spX = g.lean + .045 + .012 * cos(ph * 2)
      aLx = .5 * s * g.arms + .03; aRx = -.5 * s * g.arms + .03; fL = -.3 - .24 * Math.max(0, -s); fR = -.3 - .24 * Math.max(0, s); hY = .08 * s; hX = -.03 - .02 * cos(ph * 2)
    } else {
      spX += br * .012; aLz += br * .012; aRz -= br * .012; hY = sin(t * .43 + o.phase) * .3 * (sin(t * .19 + o.phase) > 0 ? 1 : .2); hX = sin(t * .6 + o.phase) * .04
      hipZ = sin(t * .35 + o.phase) * .018; hipRoll = -hipZ * 1.4; lL = hipZ; lR = -hipZ
      if (o.pose === 'sit') { hipY = -.285; hipZ = 0; hipRoll = 0; lL = -1.46 + sin(t * .5 + o.phase) * .03; lR = -1.43; kL = 1.42 + .05 * sin(t * .8 + o.phase); kR = 1.36; aLx = -.48; aRx = -.44; fL = -.62; fR = -.68; aLz = .13; aRz = -.13; spX = .02 + br * .012 }
      if (o.kind === 'talk') {
        hY = o.speaking ? sin(t * 1.3) * .08 : 0
        if (o.speaking) { const a = sin(t * 2.6 + o.phase), b = sin(t * 1.9 + o.phase * 2), up = .5 + .5 * sin(t * .8 + o.phase); aRx = -.42 - .32 * up + a * .13; fR = -1.05 - .32 * b * up; aRz = -.2 - .1 * a; aLx = -.22 - .25 * (1 - up); fL = -.72 + .24 * a; hX = .05 * sin(t * 3.4); hZ = .05 * a; spY = .06 * b }
        else { hX = .06 + .07 * Math.max(0, sin(t * 2.3 + o.phase)) * (sin(t * .7 + o.phase) > .1 ? 1 : 0); hZ = .07 * sin(t * .5 + o.phase) }
      }
      if (o.kind === 'think') { aRx = -1.02; fR = -1.95; aRz = .22; hX = -.1 + .05 * sin(t); hZ = .1; aLx = -.35; fL = -1.25; aLz = -.12 }
      switch (o.anim) {
        case 'knead': aLx = aRx = -.78; fL = -.62 + .3 * sin(t * 4); fR = -.62 + .3 * sin(t * 4 + .6); spX = .2 + .05 * sin(t * 4); hX = .22; hY = 0; break
        case 'hammer': { const k = (t * 1.15 + o.phase) % 1, hit = k < .62 ? smooth(0, .62, k) : 1 - smooth(.62, .74, k); aRx = -.55 - 1.15 * hit; fR = -.5 - .75 * hit; aLx = -.65; fL = -.6; spX = .24 - .12 * hit; hX = .25; hY = 0; rate = 20; break }
        case 'serve': aRx = -.75 + .14 * sin(t * .9); fR = -.85; aLx = -.35 + .2 * sin(t * 1.4); fL = -.95; spY = .22 * sin(t * .6 + o.phase); hY = .28 * sin(t * .6 + o.phase); break
        case 'write': aLx = -.62; fL = -1.15; aLz = -.12; aRx = -.72; fR = -1.12 + .06 * sin(t * 9); aRz = .12 + .05 * sin(t * 2.2); hX = .3; hY = 0; break
        case 'water': aRx = -.8 + .1 * sin(t * .9); fR = -.4 + .1 * sin(t * 1.3); spY = .3 * sin(t * .5); spX = .15; hX = .22; break
        case 'fish': aRx = -.62 + .05 * sin(t * .8); fR = -.62; aLx = -.62; fL = -.72; aLz = -.18; hX = .12; hY = .1 * sin(t * .3); break
        case 'sweep': { const k = sin(t * 2.3); aRx = -.62 + .25 * k; fR = -.72; aLx = -.82 + .25 * k; fL = -.8; aLz = -.12; spY = .3 * k; spX = .18; hX = .2; break }
        case 'eat': { const k = smooth(.3, .9, sin(t * 1.4 + o.phase)); aRx = -.62 - .25 * k; fR = -1.15 - .85 * k; aRz = .1; aLx = -.55; fL = -1.05; hX = .14 - .1 * k; hY = 0; break }
        case 'wave': aRx = -2.5; fR = -.5 + .1 * sin(t * 5); aRz = -.3 + .32 * sin(t * 5); aLx = -.1; fL = -.3; hY = .25 * sin(t * .7 + o.phase); break
        case 'cheer': { const k = Math.abs(sin(t * 5)); aLx = aRx = -2.6 - .2 * k; fL = fR = -.3; aLz = .32; aRz = -.32; hipY = .05 * k; hX = -.15; break }
      }
    }
    const low = SAD.has(o.mood); if (low && !o.speaking) { hX += .12; spX += .05 }
    this.hold(o.anim && !walking && PROPS[o.anim] ? o.anim : '')
    const set = (b: THREE.Bone, k: string, x: number, y: number, z: number, r = rate) => b.rotation.set(this.go(k + 'x', x, dt, r), this.go(k + 'y', y, dt, r), this.go(k + 'z', z, dt, r))
    B_.hips.position.y = this.base + this.go('hipY', hipY, dt, rate); B_.hips.position.x = this.go('hipX', hipZ, dt, rate); set(B_.hips, 'h', 0, hipYaw, hipRoll)
    set(B_.spine, 's', spX, spY, spZ); set(B_.head, 'n', hX, hY, hZ, 6); set(B_.armL, 'al', aLx, 0, aLz); set(B_.armR, 'ar', aRx, 0, aRz); set(B_.foreL, 'fl', fL, 0, 0); set(B_.foreR, 'fr', fR, 0, 0)
    set(B_.legL, 'll', lL, 0, 0); set(B_.legR, 'lr', lR, 0, 0); set(B_.shinL, 'kl', kL, 0, 0); set(B_.shinR, 'kr', kR, 0, 0)
    // Face
    if ((this.blink -= dt) < -.13) this.blink = 1.6 + Math.random() * 3.6
    B_.eyes.scale.y = this.blink < 0 ? .08 : low ? .8 : 1; const m = o.speaking ? .1 + 1.15 * Math.abs(sin(t * 11) * sin(t * 6.3)) : .04
    B_.mouth.scale.set(this.go('mw', GLAD.has(o.mood) ? 1.12 : low ? .94 : 1, dt), this.go('mo', m, dt, 24), 1); B_.brows.position.y = JOINT.brows[1] - JOINT.head[1] + this.go('brow', o.mood === 'angry' ? -.01 : o.mood === 'curious' || o.speaking ? .007 : 0, dt)
  }
  dispose() { this.hold(''); this.mesh.geometry.dispose(); this.mesh.skeleton.dispose() }
}
