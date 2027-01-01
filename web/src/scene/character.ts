import { carry, holds, manner, type Joints, type Manner } from './manner'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Look } from '../net'
import { personMat, personShade, uTime, uWind, type V3 } from './geo'

// One skinned mesh per person: one draw call, with soft bends at elbows, knees and waist. All numbers are metres of a person of 1.70.
const B = { hips: 0, spine: 1, head: 2, eyes: 3, mouth: 4, brows: 5, armL: 6, foreL: 7, armR: 8, foreR: 9, legL: 10, shinL: 11, legR: 12, shinR: 13 } as const
type BoneName = keyof typeof B
// The head was drawn in other numbers: `up` makes them from metres above the foot of the neck, `Body.face` turns them back.
const FOOT = 1.45, up = (x: number, y: number, z: number): V3 => [x / .4, 1.24 + y / .5, z / .455]
const OLD = new THREE.Matrix4().makeScale(.4, .5, .455).setPosition(0, FOOT - .62, 0)
const HIP = .88, KNEE = .475, ARM = 1.338, UPPER = .275, WIDE = .36 // WIDE: how far the arms are spread while the clothes are cut, so that the armpits have room
const joints = (sx: number): Record<BoneName, V3> => ({
  hips: [0, .9, 0], spine: [0, 1.02, 0], head: [0, 1.45, -.012], eyes: [0, FOOT + .13, .091], mouth: [0, FOOT + .06, .1], brows: [0, FOOT + .165, .091],
  armL: [sx, ARM, -.008], foreL: [sx, ARM - UPPER, -.008], armR: [-sx, ARM, -.008], foreR: [-sx, ARM - UPPER, -.008], legL: [.085, HIP, 0], shinL: [.087, KNEE, 0], legR: [-.085, HIP, 0], shinR: [-.087, KNEE, 0],
})
const PARENT: Partial<Record<BoneName, BoneName>> = {
  spine: 'hips', head: 'spine', eyes: 'head', mouth: 'head', brows: 'head', armL: 'spine', foreL: 'armL', armR: 'spine', foreR: 'armR', legL: 'hips', shinL: 'legL', legR: 'hips', shinR: 'legR',
}
type Way = (x: number, y: number, z: number) => [BoneName, number][]
type Weigh = BoneName | Way
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const hill = (v: number, c: number, s: number) => Math.exp(-(((v - c) / s) ** 2))
/** Signs in the look that somebody is dressed as a woman. Only the character of a viewer says it himself. */
const womanly = (L: Look) => L.form ? L.form === 'woman' : L.beard === 'none' && (L.top === 'saree' || L.top === 'dress' || L.bottom === 'skirt' || L.hat === 'headscarf' || ['bob', 'bun', 'long', 'braids', 'ponytail'].includes(L.hair) || ((L.hair === 'wavy' || L.hair === 'topknot') && L.eyeSize > .98))

type Spot = { p: V3; n?: V3; c?: THREE.Color; s?: number; off?: boolean }

// ---- The head, in metres from the foot of the neck.
/** A soft line through rows of numbers; the first number of a row is where it stands. */
function line(rows: number[][]) {
  return (x: number) => { let k = 1; while (k < rows.length - 1 && rows[k][0] < x) k++; const a = rows[k - 1], b = rows[k], h = b[0] - a[0], t = Math.min(1, Math.max(0, (x - a[0]) / h)), pre = rows[k - 2] ?? a, post = rows[k + 1] ?? b
    return a.slice(1).map((v, i) => { const w = b[i + 1], m0 = (w - pre[i + 1]) / (b[0] - pre[0]) * h, m1 = (post[i + 1] - v) / (post[0] - a[0]) * h, u = t * t, c = u * t; return (2 * c - 3 * u + 1) * v + (c - 2 * u + t) * m0 + (3 * u - 2 * c) * w + (c - u) * m1 }) }
}
// Height, front, back and half width of the skull, from under the chin to the crown.
const SKULL = line([[.004, .045, .005, .012], [.008, .07, -.02, .03], [.018, .084, -.04, .046], [.035, .083, -.055, .0555], [.055, .086, -.068, .0605], [.078, .087, -.083, .066], [.105, .086, -.094, .0705], [.13, .085, -.1, .073], [.152, .089, -.101, .0745], [.18, .0865, -.097, .0735], [.205, .071, -.082, .0635], [.223, .048, -.058, .0465], [.234, .021, -.031, .0245], [.238, -.004, -.006, .001]])
const NOSE = line([[.076, 0, .012], [.081, .012, .0125], [.087, .0188, .0108], [.094, .0182, .0098], [.106, .0148, .0092], [.12, .0102, .0088], [.134, .0065, .0092], [.146, .0022, .013], [.156, 0, .015]])
const bump = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2)
const EYE = { x: .0325, y: .13, w: .019, h: .0142, d: .012 }
/** `fem` 0 to 1; `v` are small differences from person to person, -1 to 1: jaw, lips, bridge of the nose, cheeks. */
type Face = { nose: number; eye: number; soft: number; old: boolean; eyeZ: number; v: number[] }
/** The lower face is a little shorter than it was first drawn. */
const LOWER = .9, chin = (y: number) => y < .08 ? .08 - (.08 - y) * LOWER : y
/** A point of the head at height y, turned by a from the front (0) to the back (PI). Without a face it is the bare skull, for hair and beards. */
function skull(y: number, a: number, F?: Face): V3 {
  const [f, bk, w] = SKULL(y), mid = f * .42 + bk * .58, s = Math.sin(a), c = Math.cos(a), pw = (v: number, n: number) => Math.sign(v) * Math.abs(v) ** n, jaw = 1 - smooth(.03, .1, y)
  const x = w * pw(s, .9) * (F ? 1 - .02 * F.soft - jaw * (.1 * F.soft - .05 * F.v[0]) : 1), X = Math.abs(x); let z = mid + (c > 0 ? f - mid : mid - bk) * pw(c, .9)
  if (F && c > 0) {
    const g = (cx: number, cy: number, sx: number, sy: number) => bump(X, y, cx, cy, sx, sy), wide = (.72 + .28 * F.nose) * (1 - .1 * F.soft), long = (.9 + .1 * F.nose) * (1 - .12 * F.soft)
    z += (.0034 - .0032 * F.soft) * g(.024, .1535, .024, .009) - .0085 * g(EYE.x, .131, .018, .0115) - .0045 * g(.0165, .134, .0075, .01) + (.004 + .001 * F.v[3]) * g(.043, .105, .018, .014) + .0022 * F.soft * g(.036, .088, .018, .016) - (.0022 - .002 * F.soft - .0008 * F.v[3] + (F.old ? .002 : 0)) * g(.046, .072, .014, .017) + .0042 * g(0, .06, .024, .013) - .003 * g(0, .0415, .017, .006) + (.005 - .002 * F.soft) * g(0, .022, .017 - .003 * F.soft, .011) - .0012 * g(0, .069, .0032, .005)
    if (y > .07 && y < .156) { const [d, q] = NOSE(y); z += (Math.max(0, d) * long + .0016 * F.v[2] * hill(y, .118, .012)) * Math.exp(-((X / (q * wide * 1.12)) ** 2)) } z += .0092 * g(.0128 * wide, .0852, .0062, .0068) - .004 * g(.0065 * wide, .0785, .0032, .0028)
    if (F.old) z -= .0016 * g(.022 + (.09 - y) * .35, .078, .0035, .014) + .0007 * g(0, .172, .035, .0022) + .0007 * g(0, .181, .03, .0022) + .0012 * g(.031, .1165, .013, .003)
    const e = 1 - ((X - EYE.x) / EYE.w / F.eye) ** 2 - ((y - EYE.y) / EYE.h / F.eye) ** 2; if (e > 0 && F.eyeZ) { const b = F.eyeZ + EYE.d * Math.sqrt(e) - 55 * Math.max(0, X - EYE.x - .006) ** 2, h = Math.max(0, 1 - Math.abs(b - z) / .002); z = Math.max(z, b) + h * h * .0005 }
  }
  return [x, chin(y) + (1 - smooth(.012, .13, y)) * (f - z) * .36, z]
}
const faceAt = (x: number, y: number, F: Face) => { const [, , w] = SKULL(y), r = Math.abs(skull(y, Math.PI / 2, F)[0]); return skull(y, Math.sign(x) * Math.asin(Math.min(1, (Math.abs(x) / (r || w)) ** (1 / .9))), F) }
const ROWS = [.004, .009, .015, .021].concat([...Array(8)].map((_, i) => .027 + i * .0042), [...Array(11)].map((_, i) => .06 + i * .0029), [.0925, .097, .102, .107], [...Array(10)].map((_, i) => .112 + i * .0036), [.149, .154, .16, .167, .176, .186, .197, .208, .218, .227, .234, .238])
/** From 0 to 1 around the head, with most of the points in the face. */
const turn = (u: number) => { const v = u * 2 - 1, q = Math.abs(v); return Math.sign(v) * Math.PI * (.32 * q + .68 * q ** 2.2) }
/** Rough luck that is the same each time. */
const luck = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v) }
const wob = (a: number, k: number) => { const i = Math.floor(a * k), t = a * k - i, q = t * t * (3 - 2 * t); return luck(i) * (1 - q) + luck(i + 1) * q - .5 }
// Where hair begins, by the turn from the front: the forehead, the temple, the sideburn, over the ear, the nape.
const LINE = line([[0, .192], [.4, .194], [.62, .186], [.82, .166], [1, .148], [1.14, .121], [1.36, .118], [1.5, .15], [1.85, .15], [2.1, .08], [2.45, .048], [3.2, .036]]), LOOSE = line([[0, .197], [.4, .19], [.7, .168], [.95, .13], [1.15, .1], [1.5, .09], [2.4, .06], [3.2, .05]])
const JAWLINE = line([[0, .044], [.3, .052], [.5, .068], [.75, .08], [1, .098], [1.12, .122], [1.3, .124], [1.6, .12]])
/** How far a point lies inside a beard (above 0) or outside. */
const bearded = (kind: string, x: number, y: number, a: number) => { const X = Math.abs(x), lip = (1 - Math.hypot(x / .031, (y - .0725 + X * .2) / .0078)) * .009; if (kind === 'moustache') return lip; return Math.max(lip, Math.min(JAWLINE(Math.min(1.6, Math.abs(a)))[0] - y, (1.36 - Math.abs(a)) * .06, (Math.hypot(x / .0315, (y - .058) / .017) - 1) * .02)) }

// ---- The body. Clothes are cut from fields: each tells how far a point is outside a soft shape. Where a sleeve meets a shoulder both parts lie on the same blended surface, so no seam shows.
type Field = (x: number, y: number, z: number) => number
/** A soft joint of two shapes. */
const melt = (a: number, b: number, k: number) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * .25 }
/** A pipe around the middle, from rows of height, half width, front and back. It fades out below `lo` and above `hi`. */
function pipe(rows: number[][], lo = -9, hi = 9) {
  const f = line(rows), y0 = rows[0][0], tall = rows[rows.length - 1][0] - y0, n = Math.ceil(tall / .006), T = [...Array(n + 1)].map((_, i) => f(y0 + tall * i / n)), S = T.map((_, i) => 1 / Math.hypot(1, (T[Math.min(n, i + 1)][0] - T[Math.max(0, i - 1)][0]) / (2 * tall / n)))
  const radius = (sx: number, cz: number, y: number) => { const k = clamp((y - y0) / tall) * n, i = Math.min(n - 1, Math.floor(k)), t = k - i, a = T[i], b = T[i + 1], q = cz > 0 ? 1 : 2; return ((Math.abs(sx) / mix(a[0], b[0], t)) ** 2.3 + (Math.abs(cz) / mix(a[q], b[q], t)) ** 2.3) ** (-1 / 2.3) }
  const d: Field = (x, y, z) => { const l = Math.hypot(x, z); return (l - (l ? radius(x / l, z / l, y) : radius(0, 1, y))) * S[Math.round(clamp((y - y0) / tall) * n)] + Math.max(0, lo - y) * 1.3 + Math.max(0, y - hi) * 1.3 }
  return { radius, d }
}
type Pipe = ReturnType<typeof pipe>
// Height, half width, front, back
const MAN = [[.74, .15, .092, .104], [.86, .163, .104, .116], [.95, .158, .108, .104], [1.04, .148, .108, .09], [1.12, .15, .109, .09], [1.22, .163, .116, .102], [1.29, .169, .112, .108], [1.35, .163, .094, .103], [1.385, .136, .074, .093], [1.42, .092, .057, .076], [1.45, .065, .052, .068], [1.5, .0565, .046, .066], [1.53, .054, .04, .058], [1.56, .044, .034, .034]]
const WOMAN = [[.74, .156, .09, .108], [.86, .17, .1, .122], [.95, .157, .1, .1], [1.04, .13, .094, .078], [1.11, .127, .096, .078], [1.18, .138, .112, .086], [1.235, .145, .123, .094], [1.29, .148, .108, .098], [1.35, .143, .084, .094], [1.385, .118, .066, .085], [1.42, .078, .051, .069], [1.45, .055, .044, .06], [1.5, .047, .04, .058], [1.53, .046, .035, .052], [1.56, .038, .03, .03]]
const LIMB = line([[0, .045], [.06, .049], [.13, .046], [.2, .04], [.275, .0365], [.335, .0385], [.42, .032], [.51, .0255], [.56, .024]]), LEG = line([[.05, .036], [.1, .034], [.2, .042], [.31, .054], [.42, .047], [.475, .049], [.56, .058], [.7, .072], [.85, .086], [1, .088]]), CUT = line([[.05, .06], [.2, .061], [.33, .065], [.475, .067], [.62, .076], [.78, .087], [.9, .09], [1, .09]])

class Body {
  parts: THREE.BufferGeometry[] = []
  /** What a part is made of, read back by the shader in geo.ts: 0 cloth, 1 skin, 2 straight hair, 3 curls, 4 leather, eyes and metal. */
  mat = 0
  /** The weave of cloth: 0 plain, 1 knitted, 2 silk, 3 denim. */
  weave = 0
  /** While this is set, cloth hangs free: 0 where it is held, close to 1 at a loose end. */
  loose: Field | null = null
  /** The skirt, if there is one: what lies over it has to know. */
  skirt: Field | null = null; free: Field | null = null
  /** Parts of the head are drawn in the old numbers. */
  face = false
  /** The outside of all clothes so far: straps, pockets and scarves lie on it. */
  outer: Field = () => 1
  sx: number; body: Pipe; fem: boolean; thick: number; weigh: Way
  constructor(private skin: string, w: number, fem: boolean, public q: number) {
    this.fem = fem; this.thick = (fem ? .84 : 1) * mix(1, w, .6); this.sx = (fem ? .15 : .172) * mix(1, w, .5)
    this.body = pipe((fem ? WOMAN : MAN).map(r => { const k = mix(1, w, 1 - smooth(1.33, 1.44, r[0]) * .8); return [r[0], r[1] * mix(1, k, .85), r[2] * k * mix(1, 1 + (k - 1) * 1.2, hill(r[0], 1.02, .1)), r[3] * k] }))
    this.weigh = (x, y, z) => {
      const l = 1 - smooth(.79, .95, y), h = smooth(.95, 1.12, y), q = mix(.006, .06, smooth(.74, .84, y)), s = smooth(-q, q, x), k = 1 - smooth(.42, .53, y)
      if (Math.abs(x) > .07 && y > .6) { const e = smooth(-.07, .055, this.body.d(x, y, z) - this.arm(x, y, z)); if (e > .001) { const f = smooth(UPPER - .05, UPPER + .05, this.along(x, y)); return x > 0 ? [['spine', (1 - e) * h], ['armL', e * (1 - f)], ['foreL', e * f], ['hips', (1 - e) * (1 - h)]] : [['spine', (1 - e) * h], ['armR', e * (1 - f)], ['foreR', e * f], ['hips', (1 - e) * (1 - h)]] } }
      return l > 0 ? s < .001 || s > .999 ? s > .5 ? [['hips', 1 - l], ['legL', l * (1 - k)], ['shinL', l * k]] : [['hips', 1 - l], ['legR', l * (1 - k)], ['shinR', l * k]] : k > 0 ? [['legL', s * (1 - k)], ['legR', (1 - s) * (1 - k)], ['shinL', s * k], ['shinR', (1 - s) * k]] : [['hips', 1 - l], ['legL', l * s], ['legR', l * (1 - s)]] : [['hips', 1 - h], ['spine', h]]
    }
  }
  along(x: number, y: number) { return (Math.abs(x) - this.sx) * Math.sin(WIDE) - (y - ARM) * Math.cos(WIDE) }
  arm: Field = (x, y, z) => { const t = this.along(x, y), c = clamp(t, 0, .56), dx = Math.abs(x) - this.sx - Math.sin(WIDE) * c, dy = y - ARM + Math.cos(WIDE) * c; return Math.hypot(dx, dy, z + .008) - LIMB(c)[0] * this.thick }
  /** A point beside an arm: t along it, n away from the body, z forward. */
  beside(s: number, t: number, n: number, z: number): V3 { return [s * (this.sx + Math.sin(WIDE) * t + Math.cos(WIDE) * n), ARM - Math.cos(WIDE) * t + Math.sin(WIDE) * n, z - .008] }
  leg: Field = (x, y, z) => { const f = 1 - smooth(.1, .5, y); return Math.hypot(Math.abs(x) - .087, z + .016 * f) - LEG(clamp(y, .05, 1))[0] * mix(1, this.thick, .6) }
  /** The upper body with arms, `o` larger, with sleeves `os` larger. */
  trunk(o: number, os: number, creases = 1): Field {
    return (x, y, z) => { const t = this.along(x, y), a = this.arm(x, y, z) - os, r = Math.atan2(z + .008, Math.abs(x) - this.sx), bend = hill(t, UPPER, .06), cr = creases * (.0022 * Math.sin(t * 95 + r * 1.5) * bend + .0016 * Math.sin(t * 60 - r * 2) * hill(t, .1, .07)), b = this.body.d(x, y, z) - o - creases * (.0025 * Math.sin(Math.atan2(x, z) * 7 + y * 9) * smooth(1.25, 1, y)); return melt(b, a - cr, .05) }
  }
  add(g: THREE.BufferGeometry, color: string, w: Weigh, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 | number = 1, shade = .16) {
    const geo = g; for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'tone' && k !== 'strand') geo.deleteAttribute(k)
    if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()])
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)))
    geo.computeBoundingBox()
    const { min, max } = geo.boundingBox!, pos = geo.attributes.position, n = pos.count, c = new THREE.Color(color)
    const tone = geo.attributes.tone, strand = geo.attributes.strand, kind = new Float32Array(n * 2), mat = color === this.skin ? 1 : this.mat
    const col = new Float32Array(n * 3), si = new Uint8Array(n * 4), sw = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const y = pos.getY(i), k = 1 - shade * (1 - (y - min.y) / (max.y - min.y || 1))
      if (tone) c.setRGB(tone.getX(i), tone.getY(i), tone.getZ(i)); col.set([c.r * k, c.g * k, c.b * k], i * 3); kind.set([mat, mat === 0 ? this.weave + (this.loose ? clamp(this.loose(pos.getX(i), y, pos.getZ(i)), 0, .95) : 0) : strand ? strand.getX(i) : pos.getX(i) * .4 + pos.getZ(i) * .1], i * 2)
      if (typeof w === 'string') { si[i * 4] = B[w]; sw[i * 4] = 1 } else w(pos.getX(i), y, pos.getZ(i)).slice(0, 4).forEach(([a, t], k) => { si[i * 4 + k] = B[a]; sw[i * 4 + k] = t })
    }
    geo.deleteAttribute('tone'); geo.deleteAttribute('strand'); geo.setAttribute('kind', new THREE.BufferAttribute(kind, 2))
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4))
    if (this.face) geo.applyMatrix4(OLD); this.parts.push(geo)
  }
  ball(r: number, color: string, w: Weigh, p: V3, s: V3 | number = 1, rot: V3 = [0, 0, 0], seg = 14) { seg = Math.max(5, Math.round(seg * this.q)); this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * .75)), color, w, p, rot, s) }
  /** A surface from a formula. `f` gives a point, and if wanted a normal, a colour, a strand number and `off` for corners to leave out (a triangle goes when all its corners are off). Without normals it is turned so that it looks away from `mid`. `fix` keeps the number of points also for the cheap figure. */
  sheet(nu: number, nv: number, f: (u: number, v: number) => Spot, color: string, w: Weigh, o: { wrap?: boolean; mid?: V3; shade?: number; fix?: boolean } = {}) {
    if (!o.fix) { nu = Math.max(o.wrap ? 5 : 2, Math.round(nu * this.q)); nv = Math.max(1, Math.round(nv * this.q)) }
    const S: Spot[] = [], idx: number[] = [], W = o.wrap ? nu : nu + 1, mid = o.mid ?? (this.face ? up(0, .11, -.01) : [0, 1.1, 0]), base = new THREE.Color(color)
    for (let j = 0; j <= nv; j++) for (let i = 0; i < W; i++) S.push(f(i / nu, j / nv))
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, b = j * W + (i + 1) % W, c = a + W, d = b + W; for (const t of [[a, b, c], [b, d, c]]) if (!t.every(k => S[k].off)) idx.push(...t) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(S.flatMap(q => q.p), 3)); g.setIndex(idx); g.computeVertexNormals()
    const n = g.attributes.normal, P = new THREE.Vector3(), Q = new THREE.Vector3(); let out = 0
    if (S[0].n) { // each triangle looks the way its corners do, also where a sheet folds over itself
      for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [S[idx[i]], S[idx[i + 1]], S[idx[i + 2]]]; P.set(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]).cross(Q.set(c.p[0] - a.p[0], c.p[1] - a.p[1], c.p[2] - a.p[2])); if (P.x * (a.n![0] + b.n![0] + c.n![0]) + P.y * (a.n![1] + b.n![1] + c.n![1]) + P.z * (a.n![2] + b.n![2] + c.n![2]) < 0) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]] } g.setIndex(idx)
    } else for (const i of idx) { const q = S[i]; out += n.getX(i) * (q.p[0] - mid[0]) + n.getY(i) * (q.p[1] - mid[1]) + n.getZ(i) * (q.p[2] - mid[2]) }
    if (out < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals() }
    S.forEach((q, i) => q.n && g.attributes.normal.setXYZ(i, ...q.n))
    g.setAttribute('tone', new THREE.Float32BufferAttribute(S.flatMap(q => (q.c ?? base).toArray()), 3)); g.setAttribute('strand', new THREE.Float32BufferAttribute(S.map(q => q.s ?? 0), 1)); this.add(g, color, w, undefined, undefined, 1, o.shade ?? 0)
  }
  /** The way out of a field at a point. */
  way(F: Field, [x, y, z]: V3): V3 { const e = .005, d = F(x, y, z), n = new THREE.Vector3(F(x + e, y, z) - d, F(x, y + e, z) - d, F(x, y, z + e) - d).normalize(); return [n.x, n.y, n.z] }
  /** From g along d to where the field is `out`. */
  cast(F: Field, g: V3, d: V3, out: number, n = 22): V3 { let t = 0; const l = Math.hypot(...d) || 1; for (let i = 0; i < n; i++) { const v = F(g[0] + d[0] / l * t, g[1] + d[1] / l * t, g[2] + d[2] / l * t) - out; if (Math.abs(v) < .0004) break; t = clamp(t - v, -.1, .42) } return [g[0] + d[0] / l * t, g[1] + d[1] / l * t, g[2] + d[2] / l * t] }
  /** The nearest place on a field. */
  onto(F: Field, p: V3, out = 0, n = 4): V3 { for (let i = 0; i < n; i++) { const d = F(...p) - out; if (Math.abs(d) < .0003) break; const m = this.way(F, p), k = clamp(d, -.03, .03); p = [p[0] - m[0] * k, p[1] - m[1] * k, p[2] - m[2] * k] } return p }
  /** Folds and corners get less light. */
  dim(F: Field, p: V3, n: V3, c: THREE.Color) { return c.clone().multiplyScalar(.5 + .5 * clamp(F(p[0] + n[0] * .045, p[1] + n[1] * .045, p[2] + n[2] * .045) / .04)) }
  /** Cloth around the body between two heights. The part inside the arms is left out. A turned-in row at an open end gives the hem its thickness. */
  tube(F: Field, base: Pipe, y0: (a: number) => number, y1: (a: number) => number, color: string, o: { nu?: number; nv?: number; w?: Weigh; hem?: number; lip?: boolean; bare?: boolean; band?: [number, string]; far?: number } = {}) {
    const nv = Math.max(4, Math.round((o.nv ?? 17) * this.q)) + 1, C = new THREE.Color(color), D = new THREE.Color(o.band?.[1] ?? color), seam = o.band?.[0] ?? 0
    this.sheet(Math.max(12, Math.round((o.nu ?? 32) * this.q)), nv, (u, v) => {
      const a = (u * 2 - 1) * Math.PI, j = Math.round(v * nv), sx = Math.sin(a), cz = Math.cos(a), lo = y0(a), hi = y1(a), t = Math.max(0, j - 1) / (nv - 1), y = seam ? j === 1 ? lo : j === 2 ? lo + seam : mix(lo + seam + .001, hi, 1 - (1 - (j - 3) / (nv - 3)) ** 1.25) : mix(lo, hi, 1 - (1 - t) ** 1.25)
      const Y = j ? y : lo + .006, r0 = base.radius(sx, cz, Y)
      let r = r0; const lie = !o.bare && (Y > 1.28 || (Y > 1 && this.arm(sx * r0, Y, cz * r0) < .012)); if (!lie) { for (let i = 0; i < 9; i++) { const d = F(sx * r, Y, cz * r); if (Math.abs(d) < .0004) break; r = clamp(r - d, r0 - (o.far ?? .07), r0 + (o.far ?? .07)) } } if (!j) r -= o.lip === false ? .003 : .012
      const p: V3 = lie ? this.onto(F, [sx * r, Y, cz * r], 0, 9) : [sx * r, Y, cz * r], n = this.way(F, p); return { p, off: !o.bare && Y > 1.05 && (this.arm(...p) < this.body.d(...p) - .05 || Math.abs(F(...p)) > .004), n: j ? n : [-n[0] * .3, -1, -n[2] * .3], c: this.dim(F, p, n, j && j < 3 && seam ? D : C).multiplyScalar(j ? 1 : .5) }
    }, color, o.w ?? this.weigh, { wrap: true, fix: true })
  }
  /** Cloth or skin around an arm, from t0 to t1 along it. */
  sleeve(F: Field, s: number, t0: number, t1: number, color: string, o: { nu?: number; nv?: number; keep?: boolean; band?: [number, string]; wide?: number } = {}) {
    const nv = Math.max(4, Math.round((o.nv ?? 13) * this.q)) + 1, C = new THREE.Color(color), D = new THREE.Color(o.band?.[1] ?? color), seam = o.band?.[0] ?? 0
    this.sheet(Math.max(6, Math.round((o.nu ?? 13) * this.q)), nv, (u, v) => {
      const j = nv - Math.round(v * nv), a = u * Math.PI * 2, e = nv - 1, T = j === nv ? t1 - .004 : seam ? j === e ? t1 : j === e - 1 ? t1 - seam : mix(t0, t1 - seam - .001, (j / (e - 2)) ** (o.keep ? 1 : 1.3)) : mix(t0, t1, (j / e) ** (o.keep ? 1 : 1.3)), R = LIMB(clamp(T, 0, .56))[0] * this.thick + (o.wide ?? .01), k = T < 0 ? Math.sqrt(Math.max(0, R * R - T * T)) : R
      const at = (r: number) => this.beside(s, T, Math.cos(a) * r, Math.sin(a) * r)
      let r = k; const lie = !o.keep && T < .12; if (!lie) for (let i = 0; i < 9; i++) { const d = F(...at(r)); if (Math.abs(d) < .0004) break; r = clamp(r - d, .004, k + .06) } if (j === nv) r -= .009
      const p = lie ? this.onto(F, at(k), 0, 9) : at(r), n = this.way(F, p); return { p, n, off: !o.keep && (this.body.d(...p) < this.arm(...p) - .05 || (lie && Math.abs(F(...p)) > .004)), c: this.dim(F, p, n, seam && j >= e - 1 ? D : C).multiplyScalar(j === nv ? .5 : 1) }
    }, color, this.weigh, { wrap: true, fix: true })
  }
  /** Something flat that lies on the clothes: `f` gives a point inside the body and the way out. The edges turn in. */
  lay(nu: number, nv: number, f: (u: number, v: number) => [V3, V3], out: number | ((u: number, v: number) => number), color: string, o: { w?: Weigh; c?: (u: number, v: number) => THREE.Color; at?: (p: V3, u: number, v: number) => V3; ends?: boolean } = {}) {
    const N = Math.max(2, Math.round(nu * this.q)) + 2, M = Math.max(2, Math.round(nv * this.q)) + 2, F = this.outer, C = new THREE.Color(color)
    this.sheet(N, M, (u, v) => {
      const i = Math.round(u * N), j = Math.round(v * M), U = clamp((i - 1) / (N - 2)), V = clamp((j - 1) / (M - 2)), rim = i === 0 || i === N || (o.ends !== false && (j === 0 || j === M)), [g, d] = f(U, V), k = typeof out === 'number' ? out : out(U, V)
      let p = this.cast(F, g, d, rim ? -.003 : k); if (o.at) p = o.at(p, U, V); return { p, c: (o.c?.(U, V) ?? C).clone().multiplyScalar(rim ? .6 : 1) }
    }, color, o.w ?? this.weigh, { fix: true, mid: [0, 1.1, 0] })
  }
  /** The same on the front (or back): `f` gives x and y. */
  patch(nu: number, nv: number, f: (u: number, v: number) => [number, number], out: number | ((u: number, v: number) => number), color: string, back = 1, w?: Weigh) { this.lay(nu, nv, (u, v) => { const [x, y] = f(u, v); return [[x, y, 0], [0, 0, back]] }, out, color, { w }) }
  /** A strip along rows of: place on the strip, point inside the body, way out. */
  strap(rows: number[][], wide: number, out: number, color: string, n = 24, w?: Weigh) {
    const L = line(rows), P = (u: number): [V3, V3] => { const q = L(u); return [[q[0], q[1], q[2]], [q[3], q[4], q[5]]] }
    this.sheet(5, n, (u, v) => {
      const [g, d] = P(v), [g1, d1] = P(Math.min(1, v + .02)), [g0, d0] = P(Math.max(0, v - .02)), p = this.cast(this.outer, g, d, out), a = this.cast(this.outer, g0, d0, out), b = this.cast(this.outer, g1, d1, out)
      const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), m = new THREE.Vector3(...d).normalize(), s = new THREE.Vector3().crossVectors(t, m).normalize(), i = Math.round(u * 5), k = [-.5, -.5, -.17, .17, .5, .5][i] * wide, q: V3 = [p[0] + s.x * k, p[1] + s.y * k, p[2] + s.z * k], gap = this.outer(...q) - (i === 0 || i === 5 ? -.004 : out), c = this.way(this.outer, q)
      return { p: [q[0] - c[0] * gap, q[1] - c[1] * gap, q[2] - c[2] * gap] }
    }, color, w ?? this.weigh, { fix: true, mid: [0, 1.15, 0] })
  }
  /** A rope of hair, a finger, a roll of cloth: points with a radius at each. */
  tress(pts: V3[], rad: number[], color: string, flat = 1, seg = 12, n = 12, w: Weigh = 'head') {
    const path = new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q))), side = new THREE.Vector3(), nor = new THREE.Vector3(), t = new THREE.Vector3(), q = new THREE.Vector3(), to = (x: number, y: number, z: number): V3 => this.face ? up(x, y, z) : [x, y, z], [mx, my, mz] = path.getPoint(.5).toArray()
    this.sheet(seg, n, (u, v) => { path.getPoint(v, q); path.getTangent(v, t); side.set(1, 0, 0).addScaledVector(t, -t.x).normalize(); nor.crossVectors(t, side); const k = v * (rad.length - 1), i = Math.min(rad.length - 2, Math.floor(k)), R = rad[i] + (rad[i + 1] - rad[i]) * (k - i), a = u * Math.PI * 2, x = Math.cos(a) * R, y = Math.sin(a) * R * flat; return { p: to(q.x + side.x * x + nor.x * y, q.y + side.y * x + nor.y * y, q.z + side.z * x + nor.z * y), n: this.face ? undefined : [side.x * x / R + nor.x * y / R, side.y * x / R + nor.y * y / R, side.z * x / R + nor.z * y / R], s: Math.abs(u - .5) * .09 } }, color, w, { wrap: true, shade: this.face ? .2 : 0, mid: to(mx, my, mz) })
  }
  /** A collar along the neckline `top`: it stands at the neck and, with `leaf`, folds over into two points. */
  collar(color: string, top: (a: number) => number, gap: number, tall: number, leaf: number, out = 0) {
    const C = new THREE.Color(color), F = this.outer, n = leaf ? 6 : 3
    this.sheet(this.q > .7 ? 28 : 16, n, (u, v) => {
      const a = gap + u * (Math.PI * 2 - gap * 2), i = Math.round(v * n), sx = Math.sin(a), cz = Math.cos(a), y = top(a), g = Math.min(a, Math.PI * 2 - a), neck = this.body.radius(sx, cz, 1.47) + .005 + out, low = this.onto(F, [sx * (neck + .012), y, cz * (neck + .012)], .0015, 5), l = Math.hypot(low[0], low[2])
      const ring = (r: number, h: number, dim = 1): Spot => ({ p: [sx * r, h, cz * r], c: C.clone().multiplyScalar(dim) }), r1 = mix(l, neck, .85) + .002, tip = smooth(gap + .75, gap, g)
      if (!leaf) return [{ p: this.onto(F, [low[0] * 1.08, y - .012, low[2] * 1.08], .0025), c: C }, ring(r1 + .003, y + tall), ring(r1 - .001, y + tall, .8), ring(r1 - .002, y + tall * .5, .6)][i]
      if (i < 3) return [ring(r1 - .003, y + .004, .6), ring(r1 - .001, y + tall * .8, .75), ring(r1 + .003, y + tall)][i]
      if (i === 3) return ring(r1 + .0065, y + tall - .002); if (i === 4) return ring(mix(r1, l, .5) + .0085, y + tall * .5)
      const m = this.way(F, low), dn = Math.hypot(m[1] * m[0], 1 - m[1] * m[1], m[1] * m[2]) || 1, len = .012 + leaf * (.012 + .026 * tip), side = (a < Math.PI ? 1 : -1) * tip * .014 * leaf, q = this.onto(F, [low[0] + m[1] * m[0] / dn * len + cz * side, low[1] - (1 - m[1] * m[1]) / dn * len, low[2] + m[1] * m[2] / dn * len], .0045); return i === 5 ? { p: q, c: C } : { p: [q[0] * .985, q[1] + .001, q[2] * .985], c: C.clone().multiplyScalar(.5) }
    }, color, 'spine', { fix: true, mid: [0, 1.4, -.01] })
  }
}
/** Skirts and long coats follow both legs, softly mixed in the middle. */
const skirtW: Way = (x, y, _z) => { const l = 1 - smooth(.79, .95, y), k = (1 - smooth(.4, .54, y)) * l, s = smooth(-.13, .13, x); return k > 0 ? [['legL', s * (l - k)], ['legR', (1 - s) * (l - k)], ['shinL', s * k], ['shinR', (1 - s) * k]] : [['hips', 1 - l], ['legL', s * l], ['legR', (1 - s) * l]] }
const tint = (c: string, l: number) => '#' + new THREE.Color(c).offsetHSL(0, 0, l).getHexString()

/** The whole person as one shape. `q` below 1 makes a cheap one for the distance. */
export function buildBody(L: Look, q = 1) {
  const fem = womanly(L), w = L.build, b = new Body(L.skin, w, fem, q), near = q > .7, skin = L.skin, hair = L.hairColor, top = L.topColor, acc = L.accent, hatC = L.hatColor ?? acc, extraC = L.extraColor ?? acc, x = L.extra, soft = fem ? 1 : 0
  const T = L.top as string, suit = T === 'suit', regal = T === 'sherwani', heavy = T === 'jacket' || T === 'coat' || suit, saree = T === 'saree', gown = T === 'dress' || saree || L.bottom === 'skirt', shorts = L.bottom === 'shorts' && !gown, button = (y: number, out = .001, c = '#efe4cf', X = 0) => { if (!near) return; b.mat = 4; b.ball(.0052, c, b.weigh, b.cast(b.outer, [X, y, 0], [0, 0, 1], out), [1, 1, .45], undefined, 5); b.mat = 0 }
  // Legs, skirts and shoes
  const cut: Field = (x, y, z) => { const f = smooth(.45, .1, y), R = CUT(clamp(y, .05, 1))[0] * mix(1, b.thick, .7) * (fem ? .94 : 1) + (shorts ? .012 : 0), X = Math.abs(x) - .087, a = Math.atan2(X, z); return melt(Math.hypot(X, z + .014 * f) - R + (shorts ? 0 : .0025 * Math.sin(y * 78 + a) * (hill(y, .11, .05) + .8 * hill(y, KNEE - .02, .06) * smooth(.3, -.6, z / R))) + Math.max(0, y - .96), b.body.d(x, y, z) - .003 + Math.max(0, .82 - y) * 1.3, .05) }
  const long = saree ? .035 : T === 'dress' ? .4 : .36, R0 = saree ? .2 : T === 'dress' ? .27 : .25, K = mix(1, w, .8), W1 = b.body.radius(1, 0, 1.03), F1 = b.body.radius(0, 1, 1.03), F2 = b.body.radius(0, -1, 1.03)
  const bell = pipe((saree ? [[.02, R0, .165, .17], [.1, .196, .16, .165], [.3, .186, .15, .15], [.55, .187, .142, .145], [.75, .19, .134, .142], [.88, .186, .124, .138], [.97, .166, .115, .115]] : [[long, R0, .21, .22], [.55, .222, .18, .19], [.75, .196, .144, .154], [.88, .184, .122, .138], [.97, .164, .114, .114]]).map(r => [r[0], r[1] * K, r[2] * K, r[3] * K]).concat([[1.03, W1 + .006, F1 + .006, F2 + .006], [1.08, W1 + .006, F1 + .006, F2 + .006]]), -9, 1.05)
  const pleat: Field = (x, y, z) => { const a = Math.atan2(x, z), open = smooth(1, .6, y); return saree ? .0065 * Math.sin(a * 38) * smooth(.62, .3, Math.abs(a + .1)) * smooth(1, .9, y) + .003 * Math.sin(a * 9 + y * 4) * open : open * (.011 * Math.sin(a * 13 + .6 * Math.sin(y * 7)) + .003 * Math.sin(a * 29)) }
  const flare: Field = (x, y, z) => bell.d(x, y, z) - pleat(x, y, z), low = gown ? (b.skirt = flare) : cut, lowC = saree || T === 'dress' ? top : L.bottomColor; b.outer = low
  const bare: Field = (x, y, z) => b.leg(x, y, z)
  for (const s of [-1, 1]) {
    const pants = (F: Field, y0: number, y1: number, nv: number, nu: number, c: string, R: (y: number) => number) => { const C = new THREE.Color(c), n = Math.max(5, Math.round(nv * q)) + 1; b.sheet(Math.max(7, Math.round(nu * q)), n, (u, v) => {
      const a = u * Math.PI * 2, j = Math.round(v * n), y = j ? mix(y0, y1, (j - 1) / (n - 1)) : y0 + .005, dx = Math.sin(a), dz = Math.cos(a), at = (r: number): V3 => [s * .087 + dx * r, y, dz * r]; let r = R(y)
      for (let i = 0; i < 10; i++) { const d = F(...at(r)); if (Math.abs(d) < .0004) break; r = clamp(r - d, .01, .17) }
      let p = at(r); if (p[0] * s < 0) { let z = Math.sign(dz) * .09; for (let i = 0; i < 12; i++) z = Math.sign(dz) * clamp(Math.abs(z) - F(0, y, z), 0, .2); p = [0, y, z] } if (!j) p = at(r - .008)
      const m = b.way(F, p); return { p, n: j ? m : [0, -1, 0], c: b.dim(F, p, m, C).multiplyScalar(j ? 1 : .5) } }, c, b.weigh, { wrap: true, fix: true, mid: [s * .087, .6, 0] }) }
    if (gown || shorts) pants(bare, .06, saree ? .17 : .66, saree ? 4 : 13, 14, skin, () => .05)
    if (!gown) { b.weave = /^#(2f4a74|3f5f8a|2f6f9f|3f5a4e)$/i.test(L.bottomColor) ? 3 : 0; pants(cut, shorts ? .5 : .062, 1.0, shorts ? 9 : 15, 14, L.bottomColor, () => .08); b.weave = 0 }
    // Shoes: men wear closed ones, women flat ones that show the foot.
    const shin = s > 0 ? 'shinL' : 'shinR', unshod = L.shoes === 'bare', open = fem || unshod, P = line([[0, .003, .045], [.02, .02, .05], [.07, .03, open ? .062 : .078], [.25, .034, open ? .075 : .1], [.42, .036, open ? .066 : .086], [.62, .042, .056], [.8, .043, .04], [.92, .034, .032], [.98, .019, .026], [1, .001, .021]]), C = new THREE.Color(unshod ? skin : L.shoes), S = unshod ? C.clone().multiplyScalar(.82) : new THREE.Color(L.shoes).multiplyScalar(.35).lerp(new THREE.Color(open ? '#6b4a33' : '#d8d0c2'), L.shoes === '#2f3a40' || open ? .6 : .06), Sk = new THREE.Color(skin); b.mat = unshod ? 1 : 4
    b.sheet(near ? 12 : 8, near ? 9 : 6, (u, v_) => {
      const v = mix(v_, .5 - .5 * Math.cos(v_ * Math.PI), .65), [hw, h] = P(v), z = mix(-.07, unshod ? .152 : open ? .172 : .19, v), A = u * Math.PI * 2, c = Math.cos(A), si = Math.sin(A), heel = open ? .008 : .014, X = si * (hw + (c < 0 ? .002 : 0)), y = c < 0 ? Math.max(0, .02 + c * .06) + heel * 0 : .02 + (h - .02) * c ** .7, foot = open && c > .1 && v > .2 && v < .72 && (c > .45 || v < .5 && c > .3)
      return { p: [s * (.088 + X + z * .09 + .004 * Math.sin(v * 3)), y + .001 + .006 * smooth(.85, 1, v), z], c: c < .12 ? S : foot ? Sk : C } }, unshod ? skin : L.shoes, shin, { wrap: true, fix: true, mid: [s * .095, .035, .06] }); if (unshod) [[-.027, .148, .0115], [-.009, .153, .0088], [.006, .148, .0082], [.02, .138, .0078], [.032, .124, .0072]].forEach(([X, z, r]) => b.ball(r, skin, shin, [s * (.088 + X + z * .09), r * .82 + .002, z], [1, .85, 1.7], undefined, 9)); b.mat = 0
  }
  if (gown) {
    if (saree) b.weave = 2; b.loose = b.free = (_x, y) => (saree ? .34 : .62) * smooth(.86, long, y); b.tube(flare, bell, () => long, () => saree ? 1.035 : 1.045, lowC, { nu: saree ? 64 : 48, nv: saree ? 9 : 8, w: skirtW, bare: true, band: [saree ? .055 : .028, acc] }); b.weave = 0; b.loose = null
  }
  // The upper body. Each cloth lies outside the one before it.
  const under = (F: Field, gap: number, to = 1.02): Field => (x, y, z) => { const d = F(x, y, z); return y > .72 && y < 1.1 ? melt(d, low(x, y, z) - gap + Math.max(0, y - to) * 1.2, .02) : d }
  const arms = (F: Field, t1: number, c: string, o: { band?: [number, string]; wide?: number; nv?: number } = {}) => { for (const s of [-1, 1]) { // a patch over the shoulder closes what the two sheets leave open
    const g: V3 = [s * (b.sx - .045), 1.335, -.006]; b.sheet(near ? 10 : 7, near ? 4 : 3, (u, v) => { const a = u * Math.PI * 2; let p: V3 = g; for (let e = v * 1.15, i = 0; i < 6; i++, e *= .75) { const X = Math.sin(a) * Math.sin(e), Y = Math.cos(e); p = b.cast(F, g, [X + s * Y * .9, Y - s * X * .9, Math.cos(a) * Math.sin(e) * 1.3], .0007, 14); if (Math.abs(p[0]) > b.sx - .075) break }
      const n = b.way(F, p); return { p, n, c: b.dim(F, p, n, new THREE.Color(c)) } }, c, b.weigh, { wrap: true, fix: true }); b.sleeve(F, s, -.998 * (LIMB(0)[0] * b.thick + (o.wide ?? .01)), t1, c, o) } }
  const neckline = (y: number, deep = 0, wide = .5) => (a: number) => { const g = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); return y - .013 * Math.cos(a) - deep * smooth(wide, .02, g) }
  const body = (F: Field, y0: (a: number) => number, y1: (a: number) => number, c: string, o: Parameters<Body['tube']>[5] = {}) => b.tube(F, b.body, y0, y1, c, o)
  const own = (F: Field) => { const was = low; return (x: number, y: number, z: number) => Math.min(F(x, y, z), was(x, y, z)) }
  const short = saree || T === 'dress' || T === 'overalls' || T === 'poncho' || (T === 'shirt' && !!(new THREE.Color(top).getHex() & 1)), cuff = .505
  let bone: Field = b.trunk(0, 0, 0), sleeve = heavy ? .513 : cuff; const flesh = bone
  body(flesh, () => T === 'dress' ? 1.24 : 1.32, () => 1.555, skin, { nu: 24, nv: 9, w: (x, y, z) => { const k = smooth(1.45, 1.52, y); return y > 1.44 ? [['spine', 1 - k], ['head', k]] : b.weigh(x, y, z) }, lip: false })
  const shirt = (c: string, o: number, os: number, end: number, gap: number, deep: number, wide = .3, band?: [number, string]) => { // a shirt with an open first button and a collar
    const tuck = end > .95, F0 = b.trunk(o, os), F = tuck ? (x: number, y: number, z: number) => F0(x, y, z) - .01 * hill(y, 1.055, .035) : under(F0, .008), top_ = neckline(1.447, deep, wide)
    body(F, a => tuck ? .985 : end + .028 * Math.sin(a) ** 2, top_, c, { nv: heavy ? 9 : tuck ? 14 : 18 }); b.outer = own(F); if (!heavy) arms(F, sleeve, c, { band, wide: os }); else if (near) for (const s of [-1, 1]) b.sleeve(F, s, .42, sleeve, c, { band, wide: os, keep: true, nv: 4 }); b.collar(tint(c, .02), top_, gap, .023, 1); return F }
  if (T === 'shirt') {
    if (short) sleeve = .205; const F = shirt(top, .009, short ? .017 : .011, short ? .79 : 1, .3, .05, .3, short ? [.018, tint(top, -.03)] : [.045, tint(top, .015)])
    b.patch(2, 12, (u, v) => [(u - .5) * .026, mix(short ? .8 : 1.005, 1.375, v)], .0022, tint(top, .02)); for (let y = short ? .87 : 1.06; y < 1.38; y += .078) button(y, .003)
    b.patch(4, 5, (u, v) => [.042 + u * .066 * (1 - .1 * (v < .1 ? 1 : 0)), 1.185 + v * .078 + (v < .1 ? .008 * Math.abs(u * 2 - 1) : 0)], .002, tint(top, -.015)); b.patch(3, 1, (u, v) => [.042 + u * .066, 1.262 + v * .012], .003, tint(top, .015)); void F
    if (!short) belt()
  } else if (T === 'kurta' || regal) { // to the knee, open at the sides, with a hem and a standing collar
    const G = pipe([[.5, .208, .165, .18], [.62, .203, .155, .17], [.78, .196, .14, .154], [.9, .19, .13, .142], [1.0, .172, .124, .116]].map(r => [r[0], r[1] * K, r[2] * K, r[3] * K]), -9, 1), F0 = under(b.trunk(regal ? .019 : .013, regal ? .018 : .013), .018), F: Field = (x, y, z) => { const d = F0(x, y, z); return y < 1.12 ? Math.min(b.arm(x, y, z) - (regal ? .018 : .013), melt(d + Math.max(0, .95 - y), G.d(x, y, z) - (regal ? .004 : 0) - (regal ? .0012 : .0035) * Math.sin(Math.atan2(x, z) * 11 + y * 5) * smooth(1, .7, y), .03)) : d }, T_ = neckline(1.449, .035, .16), end = regal ? .47 : fem ? .5 : .53, gold = '#c79a3c'
    b.loose = (_x, y) => .55 * smooth(.9, end, y); const slit = (a: number) => end + .2 * smooth(.055, .0, Math.abs(Math.abs(a) - Math.PI / 2)); body(F, slit, T_, top, { nu: 48, nv: 18, w: (x, y, z) => y > .97 ? b.weigh(x, y, z) : skirtW(x, y, z), band: [regal ? .05 : .03, acc] }); b.loose = null; b.outer = own(F); arms(F, cuff - (regal ? 0 : .02), top, { wide: regal ? .018 : .013, band: [regal ? .042 : .028, acc] })
    if (regal) { // closed to the neck, with a row of gold buttons, needlework at both sides of it and a folded cloth in the pocket
      const wS: Weigh = (x, y, z) => y > .97 ? b.weigh(x, y, z) : skirtW(x, y, z); b.loose = (_x, y) => .55 * smooth(.9, end, y); b.patch(2, 18, (u, v) => [(u - .5) * .03, end + .004 + v * (1.41 - end)], .0028, acc, 1, wS); b.loose = null
      for (let i = 0; i < 9; i++) button(1.0 + i * .047, .0042, gold); if (near) { b.mat = 4; for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { const y = 1.055 + i * .033, X = s * (.03 + .013 * Math.sin(i * 1.7)), q = b.cast(F, [X, y, 0], [0, 0, 1], .0015); b.ball(.0062, i % 2 ? gold : acc, b.weigh, q, [1.25, .7, .4], [0, 0, s * (i % 2 ? .8 : -.8)], 7) } b.mat = 0 }
      b.patch(3, 2, (u, v) => [.06 + u * .05, 1.262 + v * (.016 + .012 * Math.abs(Math.sin(u * 7)))], .006, '#a8324a')
    } else { b.patch(2, 10, (u, v) => [(u - .5) * .036, 1.17 + v * .235], .0025, acc); for (const y of [1.21, 1.27, 1.33]) button(y, .0035) } b.collar(acc, T_, regal ? .05 : .13, regal ? .036 : .03, 0)
  } else if (T === 'vest' || T === 'jacket' || T === 'coat' || suit) {
    const vest = T === 'vest', in_ = vest ? top : suit ? '#f4f1ea' : tint(acc, .04), F1_ = shirt(in_, .008, .01, 1, .16, .012, .2, [.045, tint(in_, .015)]), end = vest ? .9 : T === 'coat' ? .52 : .77, C = vest ? acc : top, y0 = vest ? 1.16 : 1.1
    const H = T === 'coat' ? pipe([[.5, .225, .185, .19], [.7, .21, .16, .17], [.9, .193, .138, .148], [1.0, .175, .13, .124]].map(r => [r[0], r[1] * K, r[2] * K, r[3] * K]), -9, 1) : null, base = vest ? (x: number, y: number, z: number) => b.body.d(x, y, z) - .015 - .013 * hill(y, 1.04, .07) : b.trunk(.022, .021), F0 = under(base, .018), F: Field = H ? (x, y, z) => { const d = F0(x, y, z); return y < 1.12 ? Math.min(b.arm(x, y, z) - .021, melt(d + Math.max(0, .95 - y), H.d(x, y, z), .03)) : d } : F0
    if (suit) { b.patch(2, 10, (u, v) => [(u - .5) * mix(.05, .026, v), 1.06 + v * .335], .0035, acc); b.patch(2, 2, (u, v) => [(u - .5) * mix(.022, .036, v), 1.392 + v * .03], .0075, tint(acc, .03)) } // a tie, and its knot
    // The opening runs from the top button to the back of the neck.
    const edge = (y: number) => .008 + .075 * clamp((y - y0) / .3) ** .85, V = (a: number) => { const g = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (g > 1.25) return 1.446; let lo = y0, hi = 1.44; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2, r = b.body.radius(Math.sin(g), Math.cos(g), m) + .02; if (edge(m) < r * Math.sin(g)) lo = m; else hi = m } return lo }
    if (H) b.loose = (_x, y) => .5 * smooth(.92, end, y); body(F, a => end - (vest ? .035 * smooth(.5, .1, Math.abs(a)) : 0), V, C, { nu: 48, nv: T === 'coat' ? 19 : 16, w: H ? (x, y, z) => y > .97 ? b.weigh(x, y, z) : skirtW(x, y, z) : b.weigh, bare: vest }); b.loose = null; if (!vest) arms(F, cuff + .012, C, { wide: .021 }); const inner = b.outer; b.outer = (x, y, z) => Math.min(F(x, y, z), inner(x, y, z))
    if (H) b.loose = (_x, y) => .5 * smooth(.92, end, y); b.patch(1, 12, (u, v) => [.012 + (u - .5) * .004, mix(end + .01, y0, v)], .0012, tint(C, -.14), 1, H ? (x, y, z) => y > .97 ? b.weigh(x, y, z) : skirtW(x, y, z) : b.weigh); b.loose = null; for (let i = 0; i < (vest ? 4 : 3); i++) button(y0 - .02 - i * .062, .002, vest || T === 'jacket' || suit ? '#3a2c22' : '#cfc6b4', -.008)
    if (!vest) { const F2_ = b.outer; b.outer = F; for (const s of [-1, 1]) b.lay(4, 14, (u, v) => { const y = mix(y0 - .005, 1.425, v), notch = v > .74 && v < .8 ? .35 : 1, wide = (.004 + .06 * Math.sin(Math.min(1, v * 1.15) * 2.1) ** .8) * notch * (1 - .85 * smooth(.84, 1, v)); return [[s * (edge(y) - .004 + u * wide), y, 0], [0, 0, 1]] }, .0045, tint(C, .025), {}); b.outer = F2_; b.collar(tint(C, .015), a => Math.max(V(a), 1.434), .62, .03, .35, .012)
      for (const s of [-1, 1]) b.patch(4, 1, (u, v) => [s * (.075 + u * .07), .9 + v * .02 + u * .006], .004, tint(C, -.03)); if (suit) b.patch(3, 1, (u, v) => [.078 + u * .05, 1.27 + v * (.014 + .006 * u)], .005, '#f4f1ea') } void F1_
  } else if (T === 'sweater') {
    b.weave = 1; const F = under(b.trunk(.017, .019), .013), T_ = neckline(1.455); body(F, () => .84, T_, top, { band: [.045, tint(top, -.04)] }); arms(F, cuff, top, { wide: .019, band: [.045, tint(top, -.04)] }); b.outer = own(F); b.collar(tint(top, -.04), T_, 0, .014, 0); b.patch(16, 1, (u, v) => [(u - .5) * .25 * b.thick, 1.195 + v * .016], .0012, acc); b.weave = 0
  } else if (T === 'poncho') {
    const N = pipe([[.8, .335, .235, .235], [.95, .315, .215, .215], [1.12, .29, .185, .185], [1.27, .28, .152, .152], [1.34, .258, .126, .13], [1.39, .218, .098, .11], [1.425, .14, .073, .088], [1.46, .076, .06, .073]]), F: Field = (x, y, z) => { const a = Math.atan2(x, z); return N.d(x, y, z) - smooth(1.36, .85, y) * (.016 * Math.sin(a * 9 + Math.sin(y * 6)) + .005 * Math.sin(a * 21)) }, wP: Weigh = (_x, y) => { const h = smooth(.75, 1.1, y); return [['spine', h], ['hips', 1 - h]] }; sleeve = .5; const G = b.trunk(.004, .008); arms(G, .5, tint(acc, .03)); body(G, () => .95, () => 1.44, tint(acc, .03), { nv: 8 }); b.weave = 1
    b.tube(F, N, a => .84 - .07 * Math.cos(a) ** 2, neckline(1.45), top, { nu: 56, nv: 16, w: wP, bare: true, band: [.035, acc] }); b.outer = F; b.collar(tint(top, -.04), neckline(1.45), 0, .015, 0); b.weave = 0
  } else { // dress, blouse under a saree, T-shirt under overalls
    const c = T === 'dress' ? top : acc, end = T === 'dress' ? 1.03 : saree ? 1.09 : .98, tee = T === 'overalls', F = b.trunk(tee ? .012 : .006, tee ? .018 : saree ? .006 : .012, saree ? .5 : 1), T_ = tee ? neckline(1.447) : neckline(1.432, saree ? .075 : .06, .95)
    if (saree) body(flesh, () => 1.0, () => 1.13, skin, { nv: 5 }); body(F, () => end, T_, c, { nv: saree ? 14 : 16 }); b.outer = own(F); sleeve = tee ? .2 : saree ? .15 : .17; arms(F, sleeve, c, { wide: tee ? .018 : .01, nv: 10, band: [.014, saree ? tint(top, 0) : tint(c, -.03)] }); if (tee) b.collar(tint(c, -.03), T_, 0, .008, 0)
    if (T === 'dress') b.lay(30, 2, (u, v) => { const a = u * Math.PI * 2; return [[0, 1.022 + v * .03, 0], [Math.sin(a), 0, Math.cos(a)]] }, .008, acc)
    if (tee) { // bib, straps and pockets
      b.weave = 3; const D = L.bottomColor; b.lay(26, 3, (u, v) => { const a = u * Math.PI * 2; return [[0, .98 + v * .07, 0], [Math.sin(a), 0, Math.cos(a)]] }, .003, D); b.patch(8, 8, (u, v) => [(u - .5) * mix(.27, .19, v) * b.thick, 1.03 + v * .24], .005, D); b.patch(4, 4, (u, v) => [(u - .5) * .11, 1.13 + v * .085], .009, tint(D, .03))
      for (const s of [-1, 1]) { b.strap([[0, s * .075, 1.24, 0, 0, 0, 1], [.3, s * .085, 1.34, .0, 0, .35, 1], [.48, s * .09, 1.34, -.01, 0, 1, 0], [.65, s * .085, 1.3, 0, 0, .1, -1], [1, s * .04, 1.04, 0, 0, 0, -1]], .034, .007, D, 24); b.weave = 0; button(1.25, .012, '#d9b45a', s * .075); b.weave = 3 } b.weave = 0
    }
    if (saree) { // the long end: from the right hip over the left shoulder and down the back
      const E0 = line([[0, 0, 1.07, 0, -1, 0, -.35], [.14, 0, 1.1, 0, -.8, 0, .6], [.3, -.03, 1.17, 0, 0, 0, 1], [.45, .035, 1.33, 0, 0, .12, 1], [.55, .062, 1.36, -.01, 0, 1, 0], [.65, .06, 1.33, 0, 0, .15, -1], [.8, .035, 1.1, 0, 0, 0, -1], [1, .015, .62, 0, 0, 0, -1]]), E1 = line([[0, 0, 1.0, 0, -1, 0, -.35], [.14, 0, .995, 0, -.8, 0, .6], [.3, .045, 1.0, 0, 0, 0, 1], [.45, .125, 1.19, 0, .25, 0, 1], [.55, .15, 1.335, -.01, .12, 1, 0], [.65, .15, 1.29, 0, .1, 0, -1], [.8, .15, 1.08, 0, 0, 0, -1], [1, .165, .6, 0, 0, 0, -1]])
      const cl = new THREE.Color(top), ac = new THREE.Color(acc); b.weave = 2; b.loose = (_x, y, z) => z < -.05 ? .95 * smooth(1.2, .62, y) : 0; b.lay(12, 30, (v, u_) => { const n = Math.round(30 * q), i = Math.round(u_ * n), u = i < n - 2 ? i / (n - 3) * .952 : .956 + (i - n + 2) / 2 * .044, p = E0(u), r = E1(u), m = p.map((k, i) => mix(k, r[i], v)); return [[m[0], m[1], m[2]], [m[3], m[4], m[5]]] }, (v, u) => .0075 + .004 * hill(u, .55, .14) + .0075 * (.5 + .5 * Math.sin(v * Math.PI * 9)) * hill(u, .55, .22) + .0025 * Math.sin(v * 12 + u * 9), top, { c: (v, u) => v < .07 || v > .93 || u > 1 - 2.5 / Math.round(30 * q) ? ac : cl, at: (p, v, u) => u > .7 ? [p[0], p[1], Math.min(p[2], -.128 * K - .006 * Math.sin(v * 16) - .012 * smooth(.8, 1, u))] : p, w: (x, y, z) => y < .97 ? skirtW(x, y, z) : b.weigh(x, y, z) }); b.weave = 0; b.loose = null
      b.mat = 4; if (near) for (const s of [-1, 1]) for (const t of [.478, .488, .497]) { const [px, py, pz] = b.beside(s, t, 0, 0); b.add(new THREE.TorusGeometry(.0295 * b.thick + .002, .002, 4, 14), t === .488 ? acc : '#d9a83c', s > 0 ? 'foreL' : 'foreR', [px, py, pz], [Math.PI / 2, 0, 0]) } b.mat = 0
    }
  }
  function belt() { b.mat = 4; b.lay(24, 2, (u, v) => { const a = u * Math.PI * 2; return [[0, .982 + v * .034, 0], [Math.sin(a), 0, Math.cos(a)]] }, .004, '#3a261a', { w: 'hips' }); b.patch(2, 2, (u, v) => [(u - .5) * .042, .984 + v * .03], .0075, '#b9a77c', 1, 'hips'); b.mat = 0 }
  // Arms and hands
  for (const s of [-1, 1]) {
    if (sleeve < .45) b.sleeve(flesh, s, sleeve - .06, .515, skin, { keep: true, wide: 0, nu: 12, nv: 11 }); else b.sleeve(flesh, s, .46, .515, skin, { keep: true, wide: 0, nu: 10, nv: 3 })
    const fore = s > 0 ? 'foreL' : 'foreR', k = fem ? .9 : 1, P = line([[0, .0225, .0185], [.015, .024, .018], [.035, .033, .0165], [.06, .04, .0155], [.085, .041, .0135], [.1, .037, .0105], [.107, .03, .006]]), at = (t: number, n: number, z: number) => b.beside(s, .5 + t * k, n * k, z * k)
    b.sheet(near ? 12 : 7, near ? 7 : 4, (u, v) => { const t = v * .107, [hz, hn] = P(t), a = u * Math.PI * 2, c = Math.cos(a), i = Math.sin(a); return { p: at(t, i * hn - .02 * smooth(.02, .1, t) * .25 + (i < 0 ? .003 * smooth(.6, 0, Math.abs(c)) : 0), .002 + c * hz) } }, skin, fore, { wrap: true, fix: true, mid: at(.05, 0, 0) })
    if (near) { [[.029, .07, .0088], [.0098, .077, .0092], [-.0095, .072, .0088], [-.0275, .056, .0078]].forEach(([z, l, r], i) => { const c = .018 + i * .005; b.tress([at(.086, -.004, z), at(.1 + l * .3, -.005 - c * .15, z * .98), at(.1 + l * .66, -.006 - c * .62, z * .95), at(.1 + l * .97, -.008 - c * 1.35, z * .92), at(.1 + l, -.0085 - c * 1.45, z * .92)], [r * k, r * 1.02 * k, r * .93 * k, r * .72 * k, .001], skin, .95, 5, 5, fore) })
      b.tress([at(.022, -.004, .02), at(.045, -.009, .043), at(.072, -.014, .055), at(.094, -.017, .058), at(.099, -.0175, .058)], [.0125 * k, .0125 * k, .0102 * k, .0082 * k, .001], skin, .95, 5, 5, fore) }
    else { b.sheet(6, 3, (u, v) => { const a = u * Math.PI * 2, e = 1 - v ** 3 * .8; return { p: at(.09 + v * .08, -.005 - .025 * v * v + Math.sin(a) * .0085 * e, Math.cos(a) * .036 * e) } }, skin, fore, { wrap: true, fix: true, mid: at(.13, -.01, 0) }); b.tress([at(.03, -.006, .025), at(.07, -.014, .055), at(.098, -.017, .058)], [.012, .011, .003], skin, 1, 5, 3, fore) }
  }
  // Head
  b.face = true
  const veil = L.hat === 'headscarf' || L.hat === 'helmet over scarf', h = veil ? 'topknot' : L.hair, hsl = new THREE.Color(hair).getHSL({ h: 0, s: 0, l: 0 }), old = hsl.l > .5 && hsl.s < .3, brim = L.hat !== 'none'
  const C = (c: string) => new THREE.Color(c), S = C(skin), W = L.face * .5 + .5, own_ = (k: number) => { const v = Math.sin(L.nose * 917.3 + L.face * 377.1 + L.eyeSize * 531.7 + k * 12.9) * 43758.5; return (v - Math.floor(v)) * 2 - 1 }
  const F: Face = { nose: L.nose, eye: (.6 + .42 * L.eyeSize) * (1 + .09 * soft), soft, old, eyeZ: 0, v: [0, 1, 2, 3].map(own_) }; F.eyeZ = faceAt(EYE.x, EYE.y, F)[2] - EYE.d + .0055
  const at3 = (q: V3) => up(q[0] * W, q[1], q[2]), blood = C(skin).lerp(C('#a83a30'), .5), dark = C(skin).multiplyScalar(.45), hairC = C(hair), shaved = C(skin).lerp(C(hair), .5), loose = h === 'bob' || h === 'long' || h === 'wavy'
  b.sheet(36, ROWS.length - 1, (u, v) => {
    const y = ROWS[Math.round(v * (ROWS.length - 1))], a = turn(u), q = skull(y, a, F), X = Math.abs(q[0]), c = S.clone(), g = (cx: number, cy: number, sx: number, sy: number) => Math.abs(a) < 1.5 ? bump(X, y, cx, cy, sx, sy) : 0
    c.lerp(blood, .13 * g(.044, .095, .017, .014) * (L.cheeks ? 2 : 1) + .16 * g(0, .088, .012, .008) + .12 * g(0, .06, .03, .014)); c.lerp(dark, .28 * g(EYE.x, .119, .015, .005) * (old ? 1.7 : 1) + .22 * g(.02, .137, .01, .008) + .85 * g(.0068 * (.72 + .28 * L.nose), .0785, .0034, .0024) + (old ? .3 * g(.024 + (.09 - y) * .35, .076, .0025, .014) : 0) + .16 * g(0, .042, .014, .004))
    if (h !== 'bald') c.lerp(hairC, (old ? .35 : .7) * smooth(-.005, .005, y - LINE(Math.abs(a))[0])); else c.lerp(shaved, .16 * smooth(-.012, .01, q[1] - LINE(Math.abs(a))[0]))
    if (L.beard !== 'none' && Math.abs(a) < 1.6) c.lerp(L.beard === 'stubble' ? shaved : hairC, (L.beard === 'stubble' ? .55 : .7) * smooth(-.005, .005, bearded(L.beard, q[0], y, a)))
    if (old) c.lerp(dark, .1 * hill(y, .172, .0022) + .1 * hill(y, .181, .0022)); if (fem) c.lerp(blood, .1 * g(.04, .094, .016, .013)); return { p: at3(q), c }
  }, skin, 'head', { wrap: true, fix: near })
  const E = F.eye, half = .0148 * E, almond = (x: number, top: boolean) => { const k = Math.max(0, 1 - (Math.abs(x) / half) ** 2.3) ** .72; return (top ? .0056 : -.0044) * E * k }, ball = (x: number, y: number) => F.eyeZ + EYE.d * Math.sqrt(Math.max(.02, 1 - (x / EYE.w / E) ** 2 - (y / EYE.h / E) ** 2)) - 55 * Math.max(0, x - .006) ** 2 + .0007
  b.mat = 4
  for (const s of [-1, 1]) {
    // The eye lies on the lid like a leaf. When it closes, the lid under it is seen.
    const eye = (dx: number, dy: number, out: number): V3 => up(s * (EYE.x + dx) * W, EYE.y + dy + dx * .07, ball(dx, dy) + out), reach = (a: number) => { let lo = 0, hi = half; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2, x = Math.cos(a) * m, y = Math.sin(a) * m; if (Math.abs(y) < Math.abs(almond(x, y > 0))) lo = m; else hi = m } return lo }
    const ringOf = (r0: number, r1: number, c: string, out: number, rim?: string) => b.sheet(r1 < .01 ? 14 : 22, 1, (u, v) => { const a = u * Math.PI * 2, r = Math.min(reach(a), v ? r1 : r0) ; return { p: eye(Math.cos(a) * r, Math.sin(a) * r + (r1 < .01 ? .0004 : 0), out), c: C(v && rim ? rim : c) } }, c, 'eyes', { wrap: true, mid: up(s * EYE.x * W, EYE.y, 0) })
    ringOf(.0058, 1, '#dbd2c9', .0006, '#a98d82'); ringOf(.0026, .0062, tint(L.eyes, .05), .0008, tint(L.eyes, -.1)); ringOf(0, .0028, '#0d0a09', .0009)
    b.ball(.0011, '#ffffff', 'eyes', eye(.0021, .0024, .0011), [1 / .4, 1 / .5, 1 / .455], undefined, 6)
    const strip = (n: number, f: (x: number, v: number) => [number, number], c: THREE.Color, c2: THREE.Color, w: Weigh) => b.sheet(14, n, (u, v) => { const x = (u * 2 - 1) * half * 1.02, [y, out] = f(x, v); return { p: eye(x, y, out), c: c.clone().lerp(c2, v) } }, '#ffffff', w, { mid: up(s * EYE.x * W, EYE.y, 0) })
    strip(1, (x, v) => [almond(x, true) - .0006 + v * (.0013 + .0011 * soft * (.6 + .4 * x / half)), .0013 + v * (.0009 + .0016 * soft)], C('#1a1210'), C('#2a1c16'), 'eyes'); strip(1, (x, v) => [almond(x, false) + .0004 - v * .0012, .0009 + v * .0002], C(skin).lerp(blood, .35), S, 'eyes')
    b.mat = 1; strip(3, (x, v) => { const k = Math.max(0, 1 - (Math.abs(x) / half / 1.03) ** 2.4) ** .6; return [almond(x, true) + .0004 + v * .0048 * k, .0002 + .0017 * Math.sin((.18 + .82 * v) * Math.PI) * k] }, C(skin).multiplyScalar(.86), C(skin).multiplyScalar(.7), (_x, y) => { const t = smooth(1.24 + (EYE.y + .003 * E) / .5, 1.24 + (EYE.y + .0095 * E) / .5, y); return [['eyes', 1 - t], ['head', t]] }); b.mat = 4
    // The brow: short hairs that thin out to the side
    b.mat = 2; b.sheet(12, 4, (u, v) => { const x = .0115 + u * (.037 - .002 * soft), th = (.0066 - .0026 * soft) * (Math.min(1, .6 + u * 3) * (1 - u ** 2.4 * .8)), q = faceAt(x, .1508 + .0032 * soft + (.0052 + .0016 * soft) * Math.sin(u * 2.35) - .0022 * u + (x - .031) * (Math.tan(L.brow) * .3 - .05) + (v - .5) * th, F); return { p: up(s * q[0] * W, q[1], q[2] - .0004 + .0017 * Math.sin(v * Math.PI)), s: x * .8 + v * .003 } }, h === 'bald' && !old ? '#3a2820' : tint(hair, old ? -.12 : .012), 'brows'); b.mat = 4
    if (L.freckles) for (let i = 0; i < 6; i++) { const q = faceAt(.02 + luck(i) * .03, .092 + luck(i + 9) * .014, F); b.ball(.0011 + luck(i) * .0005, '#' + C(skin).lerp(dark, .35).getHexString(), 'head', up(s * q[0] * W, q[1], q[2]), [1 / .4, 1 / .5, .5], undefined, 5) }
    if (L.glasses === 'shades') b.add(new THREE.SphereGeometry(.05, near ? 16 : 8, near ? 10 : 6), '#15161b', 'head', up(s * EYE.x * 1.06 * W, .1255, .0985), [.06, s * .17, s * -.1], [1.02, .84, .12])
    if (L.glasses) { b.add(new THREE.TorusGeometry(.054, .0045, near ? 5 : 3, near ? 20 : 10), '#2c2624', 'head', up(s * EYE.x * W, .128, .097), [0, s * .1, 0]); b.add(new RoundedBoxGeometry(.006, .012, .23, 1, .003), '#2c2624', 'head', up(s * .0655 * W, .134, .043), [0, s * -.17, 0]) }
    // The ear: a rim that rolls over, the fold inside it, the hollow and the lobe
    const ear = (z: number, y: number, x: number): V3 => up(s * (.0705 * W + x), y, z), ex = (z: number, y: number) => .002 + (-.004 - z) * (.12 + .28 * smooth(.095, .125, y)), tube = (q: [number, number][], r: number) => b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q.map(([z, y]) => new THREE.Vector3(...ear(z, y, ex(z, y))))), near ? 10 : 5, r, near ? 5 : 3), skin, 'head', undefined, undefined, 1, .1)
    b.add(new THREE.SphereGeometry(1, 8, 6), '#' + C(skin).lerp(C('#7a2c20'), .22).getHexString(), 'head', ear(-.0135, .12, .0045), [0, s * .42, 0], [.0035 / .4, .027 / .5, .0135 / .455]); tube([[-.004, .121], [-.003, .136], [-.01, .1475], [-.021, .146], [-.0275, .134], [-.025, .118], [-.017, .107], [-.01, .1]], .0074); tube([[-.012, .138], [-.0195, .133], [-.0195, .12], [-.013, .11], [-.006, .112]], .0058); b.ball(1, skin, 'head', ear(-.0105, .1005, .0008), [.0032 / .4, .0066 / .5, .0052 / .455], [.25, s * .3, 0], 9); if (fem) b.ball(1, '#d9a83c', 'head', ear(-.0095, .0955, .0042), [.0028 / .4, .0028 / .5, .0028 / .455], undefined, 7)
  }
  if (L.glasses) b.add(new THREE.CylinderGeometry(.0045, .0045, .05, 6), '#2c2624', 'head', up(0, .131, .1), [0, 0, Math.PI / 2])
  // The mouth: the outer edge of the lips stays on the face, the inner edge follows the bone. It is built open; at rest the bone closes it.
  const full = (1 + .16 * soft + .16 * F.v[1]) , half_ = .0238 - .0012 * soft, curve = (x: number) => .0024 * x * x, rim = (top: boolean, k: number, x: number) => top ? .0605 + .0086 * full * k ** 1.4 * (1 - .2 * Math.exp(-((x / .17) ** 2))) : .0595 - .0086 * full * k ** 1.3, inn = (top: boolean, k: number) => .06 + (top ? .0022 : -.0052) * k
  const lips = (upper: boolean) => { const c0 = C(skin).lerp(C('#a33a3c'), .3 + .22 * soft), c1 = C(skin).lerp(C('#8a2a2c'), .45 + .2 * soft); return b.sheet(20, 5, (u, v) => { const x = (u * 2 - 1), k = Math.sqrt(Math.max(0, 1 - x * x)), o = rim(upper, k, x), y = o + (inn(upper, k) - o) * v + curve(x), q = faceAt(x * half_, y, F); return { p: up(q[0] * W, q[1], q[2] + (upper ? .0028 : .004) * full * k * Math.sin((.03 + .74 * v) * Math.PI)), c: c0.clone().lerp(c1, v * v), s: v } }, '#ffffff', (px, py) => { const x = Math.min(1, Math.abs(px * .4 / W / half_)), k = Math.sqrt(Math.max(0, 1 - x * x)), y = .08 - (.08 - (py - 1.24) * .5) / LOWER - curve(x), o = rim(upper, k, x), i = inn(upper, k), m = k < .1 ? 1 : Math.min(1, Math.max(0, (y - o) / (i - o))); return [['mouth', m], ['head', 1 - m]] }) }
  lips(true); lips(false); b.sheet(14, 4, (u, v) => { const x = u * 2 - 1, k = Math.sqrt(Math.max(0, 1 - x * x)), q = faceAt(x * half_ * .92, .06 + curve(x) + (.0024 - v * .0079) * k, F); return { p: up(q[0] * W, q[1], q[2] + .0008 * k - .0003), c: C(v < .3 ? '#d8cfc4' : '#3a1212') } }, '#ffffff', 'mouth')
  // Hair: a second skin over the skull. Where it ends it dives under the real one, so the hairline is soft and never a cut edge.
  const cover = (T: (a: number, y: number, x: number, z: number) => number, m: (a: number, y: number, x: number) => number, st: (a: number, x: number, y: number, z: number) => number, soft_ = .013, nu = 64, ys = ROWS, low?: (a: number) => number) => b.sheet(nu, ys.length - 1, (u, v) => {
    const a = (u * 2 - 1) * Math.PI, lo = low?.(a) ?? 0, y = low ? lo + (.238 - lo) * Math.sin(v * Math.PI / 2) ** 1.08 : ys[Math.round(v * (ys.length - 1))], q = skull(y, a, F), k = low ? y - lo : m(a, q[1], q[0]), n = new THREE.Vector3(q[0] / .0056, (q[1] - .125) / .013, (q[2] + .006) / .009).normalize(), d = -.004 + (T(a, q[1], q[0], q[2]) + .004) * smooth(-.002, soft_, k)
    return { p: up((q[0] + n.x * d) * W, q[1] + n.y * d, q[2] + n.z * d), s: st(a, q[0], q[1], q[2]), off: k < -.004 }
  }, hair, 'head', { wrap: true })
  b.mat = h === 'curly' || h === 'afro' ? 3 : 2
  if (h !== 'bald') {
    const fringe = (a: number) => .0045 * wob(a + 9, 22) + .003 * wob(a + 9, 60), back = h === 'bun' || h === 'topknot' || h === 'ponytail' || h === 'braids', part = .022
    const lean = (a: number, x: number, y: number, z: number) => back ? Math.atan2(x, Math.max(.004, y - .1)) * .09 : h === 'short' ? x * .8 + z * .25 + a * .02 : h === 'sidepart' && y > .17 ? z * .9 + x * .12 : loose ? mix(a * .085, z * .9 + Math.abs(x) * .2, smooth(.17, .21, y)) : a * .085
    const crown = (y: number) => smooth(.14, .215, y), under = (d: number, y: number) => brim ? d + (.004 - d) * smooth(.135, .165, y) : d
    const T = (a: number, y: number, x: number, z: number) => {
      const c = crown(y), f = smooth(-.03, .07, z)
      if (h === 'short') return under(.005 + c * (.009 + .007 * f) + c * .005 * wob(x * 40 + z * 14 + 7, 3.4), y)
      if (h === 'sidepart') { const d = x - part, side = d < 0 ? 1 : .55; return under(.0055 + c * side * (.011 + .008 * f) * Math.min(1, .25 + Math.abs(d) * 90) + c * .003 * wob(z * 40 + 9, 3), y) }
      if (loose) return under(.008 + c * .008 * Math.min(1, .3 + Math.abs(x - .008) * 80) + .002 * wob(a * 2 + 9, 9), y)
      if (h === 'curly') return under(.011 + c * .011 + .009 * wob(a * 3 + y * 25 + 20, 2.6) * Math.cos(y * 190 + a * 7) + .004 * Math.sin(a * 21 + y * 90), y)
      if (h === 'afro') return brim ? under(.022, y) : .036 + .012 * c + .004 * Math.sin(a * 17 + y * 120) * Math.cos(y * 210 - a * 9)
      return under(.0055 + c * .005 + .0012 * wob(lean(a, x, y, z) * 60 + 30, 3), y) - (h === 'braids' ? .004 * Math.exp(-((x / .003) ** 2)) * c : 0)
    }
    cover(T, () => 0, lean, h === 'afro' ? .03 : back ? .02 : .013, 40, ROWS.slice(0, 15), a => (loose ? LOOSE : LINE)(Math.abs(a))[0] - fringe(a))
    if (loose) { // hair that hangs down: outside, round the ends and up again inside
      const end = h === 'bob' ? .012 : -.125, a0 = .98, wave = h === 'wavy' ? 1 : .15
      b.sheet(34, 16, (u, v) => {
        const a = a0 + u * (Math.PI * 2 - a0 * 2), side = Math.min(u, 1 - u), out = v < .7, k = out ? v / .7 : 1 - (v - .7) / .3 * .8, tip = end + .05 * (1 - smooth(0, .2, side)) * (h === 'bob' ? .2 : 1) + .012 * wob(u + 3, 26), y = .198 + (tip - .198) * k, q = skull(Math.max(y, .128), a), low = smooth(.06, -.1, y), hang = smooth(.17, .1, y)
        const th = .013 * smooth(0, .12, side), curl = wave * hang * (.006 * Math.sin(y * 85 + a * 2.2 + 2.4 * wob(a + 7, 4)) + .003 * Math.sin(y * 150 + a * 9)), bobIn = h === 'bob' ? -.016 * smooth(.06, .012, y) : 0, r = .0035 + .0145 * smooth(.2, .13, y) + curl + bobIn + .0022 * wob(a + 5, 13) - (out ? 0 : th), l = Math.hypot(q[0], q[2] + .01), back_ = Math.max(0, -Math.cos(a))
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
      for (let i = 0; i < 18; i++) { const q = path.getPoint(i / 17), k = 1.1 - i / 17 * .4, o = i % 2 ? 1 : -1; b.ball(1, hair, 'head', up(q.x + o * .0042 * k, q.y, q.z), [.0125 * k / .4, .0165 * k / .5, .0125 * k / .455], [0, 0, o * .7], 7) }
      b.tress([[s * .084, -.17, .132], [s * .084, -.19, .134], [s * .083, -.212, .134]], [.007, .009, .001], hair, 1, 8, 5); b.mat = 0; b.ball(1, acc, 'head', up(s * .084, -.172, .132), [.0095 / .4, .007 / .5, .0095 / .455], undefined, 10); b.mat = 2
    }
    if (h === 'curly' || (h === 'afro' && !brim)) for (let i = 0; i < 56; i++) { // single curls that break the outline
      const y = .1 + .137 * luck(i), a = (luck(i + 200) * 2 - 1) * Math.PI, m = y - LINE(Math.abs(a))[0]; if (m < .013 || (brim && y > .14)) continue
      const q = skull(y, a), r = T(a, y, q[0], q[2]) - .003, n = new THREE.Vector3(q[0] / .0056, (q[1] - .125) / .013, (q[2] + .006) / .009).normalize(), R = (h === 'afro' ? .009 : .0085) * (.7 + .6 * luck(i + 50)); b.ball(1, hair, 'head', up((q[0] + n.x * r) * W, q[1] + n.y * r, q[2] + n.z * r), [R / .4, R / .5, R / .455], [luck(i) * 3, luck(i + 3) * 3, 0], 5)
    }
  }
  b.mat = 2
  if (L.beard === 'full' || L.beard === 'moustache') cover((a, y, x) => { const c = bump(x, y, 0, .012, .034, .024); return bearded('moustache', x, y, a) > 0 ? .0062 : .0075 + .013 * c + .003 * wob(a * 3 + y * 60 + 20, 5) }, (a, y, x) => Math.abs(a) > 1.6 ? -1 : bearded(L.beard, x, y - .001, a) + .0012 * wob(a + 5, 60), (a, _x, y) => a * .08 + y * .1, L.beard === 'full' ? .008 : .0035, 70, ROWS.filter(y => y < .125))
  if (saree) { b.mat = 0; const q = faceAt(0, .1575, F); b.ball(1, '#a8201c', 'head', up(0, q[1], q[2]), [.0034 / .4, .0034 / .5, .001 / .455], undefined, 10) }
  b.mat = 0
  // Hats, in the old numbers
  const H = (pts: [number, number][], c: string, y = 1.6, s: V3 = [1, 1, 1], rot: V3 = [-.1, 0, 0]) => b.add(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), near ? 28 : 12), c, 'head', [0, y, -.012], rot, [s[0] * .87, s[1], s[2]])
  const big = h === 'afro' ? 1.12 : 1.03
  if (L.hat === 'straw') { H([[.25, .02], [.43, -.005], [.44, .0], [.43, .01], [.25, .035], [.245, .14], [.2, .19], [0, .2]], '#dcb870', 1.6, [big, 1, big]); H([[.254, .035], [.252, .08]], hatC, 1.6, [big, 1, big]) }
  if (L.hat === 'bowler') { H([[.25, .02], [.32, .0], [.335, .02], [.32, .012], [.258, .03], [.256, .09], [.245, .14], [.222, .185], [.185, .218], [.13, .24], [.07, .249], [0, .251]], tint(hatC, -.12), 1.6, [big, 1, big]); H([[.262, .03], [.262, .07]], tint(hatC, -.2), 1.6, [big, 1, big]) }
  if (L.hat === 'bucket') { H([[.255, .04], [.35, -.06], [.36, -.055], [.262, .055], [.255, .065], [.235, .17], [.22, .182], [0, .19]], hatC, 1.61, [big, 1, big]) }
  if (L.hat === 'beanie') { b.weave = 1; H([[.25, -.03], [.262, -.03], [.27, 0], [.268, .045], [.256, .05]], tint(hatC, -.05), 1.585, [big, 1, big]); H([[.257, .03], [.252, .1], [.21, .19], [.12, .235], [0, .25]], hatC, 1.585, [big, 1, big]); b.weave = 0 }
  // Soft hats follow the skull: `r` how far they stand off, from a rim that may dip at the back.
  const cap = (rim: (a: number) => number, r: (a: number, y: number, k: number) => number, c: string, nu = 40, nv = 14, colour?: (a: number, k: number) => THREE.Color, topY = .238) => { const C = new THREE.Color(c); b.sheet(nu, nv, (u, v) => { const a = (u * 2 - 1) * Math.PI, lo = rim(a), y = lo + (topY - lo) * (v < .08 ? 0 : (v - .08) / .92) ** 1.2 * .9999, q = skull(y, a), n = new THREE.Vector3(q[0] / .0056, (q[1] - .125) / .013, (q[2] + .006) / .009).normalize(), d = v < .04 ? 0 : r(a, y, v); return { p: up((q[0] + n.x * d) * W, q[1] + n.y * d, q[2] + n.z * d), c: colour?.(a, v) ?? C } }, c, 'head', { wrap: true, fix: near }) }
  if (L.hat === 'beret') { b.sheet(36, 12, (u, v) => { const a = u * Math.PI * 2, k = v, r = k < .5 ? mix(.082, .128, Math.sin(k * Math.PI)) : .128 * Math.sqrt(Math.max(0, 1 - ((k - .5) * 2) ** 2.6)), y = .185 + .012 * Math.sin(Math.min(1, k * 2) * 1.57) + .034 * smooth(.45, 1, k); return { p: up(Math.sin(a) * r * .92 + .022 * k, y + Math.sin(a) * -.018 - Math.cos(a) * -.006 + .002 * Math.sin(a * 7) * k, Math.cos(a) * r * 1.03 - .012 - .01 * k) } }, hatC, 'head', { wrap: true, mid: up(0, .15, -.01) }); b.ball(.012, hatC, 'head', [.055, 1.67, -.05]) }
  if (L.hat === 'flatcap') { cap(a => .182 - .03 * smooth(.6, 2.6, Math.abs(a)), (a, y) => .013 + .012 * hill(y, .2, .02) + .012 * Math.max(0, Math.cos(a)) * smooth(.17, .2, y), hatC); b.sheet(16, 5, (u, v) => { const a = (u * 2 - 1) * 1.05, q = skull(.186, a), k = Math.cos(a * 1.35), e = v < .5 ? v * 2 : (1 - v) * 2, l = Math.hypot(q[0], q[2]); return { p: up((q[0] + q[0] / l * (.01 + .046 * e * k)) * W, .185 - .017 * e * k + (v > .5 ? -.004 * (1 - e) - .002 : .002), q[2] + q[2] / l * (.012 + .05 * e * k)) } }, tint(hatC, -.05), 'head', { mid: up(0, .19, .06) }) }
  if (L.hat === 'topi') b.sheet(36, 9, (u, v) => { const a = u * Math.PI * 2, k = clamp((v - .1) / .6), t = clamp((v - .72) / .28), sx = Math.sin(a), cz = Math.cos(a), rx = v < .1 ? .08 : mix(.0845, .05, k ** 1.4) * (1 - t), rz = v < .1 ? .1 : mix(.1035, .1, k) * (1 - t * .15); return { p: up(sx * rx * W, .168 + .083 * k + .008 * cz * cz * k - .01 * t * (1 - cz * cz * .6), cz * rz - .011) } }, '#f1ebdd', 'head', { wrap: true, mid: up(0, .18, -.01) })
  // For a house of worship: a knitted cap, a kerchief tied at the back, a kippah.
  if (L.hat === 'skullcap') cap(a => .178 - .012 * smooth(1.2, 3, Math.abs(a)), () => .015, hatC, 36, 12, (_, k) => new THREE.Color(hatC).multiplyScalar(k > .12 && k < .2 ? .82 : 1))
  if (L.hat === 'kerchief') { cap(a => line([[0, .188], [.35, .178], [.8, .16], [1.3, .142], [1.8, .12], [2.5, .092], [3.2, .084]])(Math.abs(a))[0], (a, y) => .0145 + .0025 * Math.sin(a * 5 + y * 60), hatC); b.ball(.017, hatC, 'head', up(0, .1, -.118)); for (const s of [-1, 1]) b.sheet(3, 6, (u, v) => ({ p: up(s * (.006 + .02 * u + .012 * v), .098 - v * .1, -.12 - .008 * v) }), hatC, 'head', { mid: up(0, .05, 0) }) }
  if (L.hat === 'mortarboard') { // on the day of the degree: a cap, the square board on it, and a tassel at the left
    cap(a => .17 - .03 * smooth(.8, 2.6, Math.abs(a)), () => .012, hatC, 32, 8); b.add(new THREE.BoxGeometry(.54, .016, .48), hatC, 'head', up(0, .253, -.008), [-.08, .785, 0], [1, 1, 1]); b.add(new THREE.SphereGeometry(.024, 8, 6), '#d9a92e', 'head', up(0, .262, -.008), [0, 0, 0], [1, .6, .9])
    b.add(new THREE.BoxGeometry(.36, .01, .012), '#d9a92e', 'head', up(.073, .262, -.006), [0, 0, 0], [1, 1, 1]); b.add(new THREE.CylinderGeometry(.012, .024, .17, 7), '#d9a92e', 'head', up(.146, .218, -.006), [0, 0, 0], [1, 1, .88])
  }
  if (L.hat === 'kippah') cap(a => .222 - .03 * smooth(.9, 3, Math.abs(a)), () => .012, hatC, 24, 6)
  if (L.hat === 'chef') { H([[.228, -.02], [.24, -.02], [.243, .13], [.23, .135]], '#fbf5e8', 1.6, [big, 1, big]); b.sheet(44, 12, (u, v) => { const a = u * Math.PI * 2, r = mix(.082, .117, Math.sin(Math.min(1, v * 1.7) * 1.57)) * (v < .59 ? 1 : Math.sqrt(Math.max(0, 1 - ((v - .59) / .41) ** 2.4))) * (1 + .05 * Math.sin(a * 11) * Math.sin(v * 3.1)), y = .24 + .07 * v; return { p: up(Math.sin(a) * r * .95, y, Math.cos(a) * r * 1.05 - .012) } }, '#fbf5e8', 'head', { wrap: true, mid: up(0, .26, -.01) }) }
  if (L.hat.startsWith('helmet')) { // for the road: a shell down over the ears, padded at its rim, with the visor pushed up
    const shell = veil ? '#2b2c31' : hatC, rim = (a: number) => { const k = Math.abs(a); return .17 - .125 * smooth(.62, 1.02, k) + .012 * smooth(2, 3, k) }, out_ = (y: number) => .03 + .006 * hill(y, .17, .05)
    cap(rim, (_a, y) => out_(y), shell, 44, 16, (a, k) => new THREE.Color(k < .11 ? '#17181b' : shell).multiplyScalar(k > .55 && Math.abs(Math.abs(Math.sin(a)) - .34) < .05 ? .62 : 1))
    b.sheet(20, 6, (u, v) => { const a = (u * 2 - 1) * 1.12, y = .164 + .058 * v, q = skull(y, a), l = Math.hypot(q[0], q[2]) || 1, e = out_(y) + .004 + .013 * (1 - v) * Math.cos(a * 1.2); return { p: up((q[0] + q[0] / l * e) * W, q[1] + .012 * v, q[2] + q[2] / l * e) } }, '#20242c', 'head', { fix: near, mid: up(0, .15, -.02) })
  }
  if (veil) { // cloth around the head and the neck, open at the face
    const C = new THREE.Color(hatC), open = line([[-.07, .02], [-.012, .02], [.004, .5], [.03, .8], [.08, .98], [.14, .98], [.17, .82], [.186, .5], [.197, 0], [.24, 0]]), thick_ = .0125
    b.sheet(38, 21, (u, v) => { const y = .238 - v * .29, g = open(y)[0], a = g + u * (Math.PI * 2 - g * 2), sx = Math.sin(a), cz = Math.cos(a), q = skull(Math.max(y, .05), a), fold = .0025 * Math.sin(a * 9 + y * 60) + .002 * Math.sin(y * 150 + a * 3), k = smooth(.075, -.02, y), l = Math.hypot(q[0], q[2] + .01) || 1, side = Math.min(u, 1 - u), t = (thick_ + fold) * smooth(0, .035, side) + .0025
      const n = b.cast(b.outer, [0, FOOT + Math.min(y, -.005), -.01], [sx, 0, cz], .0125 + fold), nk = [clamp(Math.abs(n[0]), .072 * Math.abs(sx), .118) * Math.sign(sx), Math.sign(n[2]) * Math.max(Math.abs(n[2]), (cz > 0 ? .066 : .09) * Math.abs(cz))]
      const p: V3 = v === 0 ? [0, .238 + thick_, -.005] : [mix(q[0] + q[0] / l * t, nk[0], k) * W, mix(q[1], y, k) + (y > .19 ? thick_ * smooth(.19, .238, y) : 0), mix(q[2] + (q[2] + .01) / l * t, nk[1], k)]; return { p: up(...p), c: C.clone().multiplyScalar(side < .012 ? .7 : 1) } }, hatC, (_x, y) => { const t = smooth(1.24 - .08, 1.24 + .07, y); return [['spine', 1 - t], ['head', t]] }, { fix: near, mid: up(0, .09, -.02) })
  }
  if (L.hat === 'turban') { // a dastar with a peak, laid in layers that cross over the forehead; or a wound pheta with its end hanging down
    const sikh = L.beard === 'full' || L.top !== 'kurta', C = new THREE.Color(hatC), deep = C.clone().multiplyScalar(.6), n = sikh ? 6 : 4, turnOf = (a: number, k: number) => sikh ? k * n * .82 + Math.abs(a) * .62 * (1 - k * .5) : k * n + a * .55 + .25 * Math.sin(a * 2), saw = (v: number) => { const f = v - Math.floor(v); return smooth(0, .2, f) * (1 - f * .72) }
    const rim = line(sikh ? [[0, .186], [.35, .176], [.8, .158], [1.3, .14], [1.8, .118], [2.5, .09], [3.2, .082]] : [[0, .176], [.8, .168], [1.3, .152], [1.8, .135], [2.5, .115], [3.2, .11]])
    b.sheet(near ? 42 : 18, near ? 24 : 10, (u, v) => { const a = (u * 2 - 1) * Math.PI, A = Math.abs(a), lo = rim(A)[0], k = v < .04 ? 0 : (v - .04) / .96, el = k * Math.PI / 2, t = turnOf(a, k), f = t - Math.floor(t), fold = v < .02 ? -.012 : (sikh ? .0095 : .013) * saw(t) * Math.cos(el * .92) , peak = sikh ? .014 * hill(a, 0, .55) * Math.sin(el * 1.3) : 0
      const rx = .083 + (sikh ? .021 : .026) * Math.sin(Math.min(1, k * 2.6) * 1.57), rz = .1 + (sikh ? .022 : .025) * Math.sin(Math.min(1, k * 2.6) * 1.57), hi = sikh ? .118 : .088, c = Math.cos(el) ** .72, x = Math.sin(a) * (rx * c + fold), z = Math.cos(a) * (rz * c + fold) - .012 + peak, y = lo + (.176 + hi - lo) * Math.sin(el) ** (sikh ? 1.02 : .9) + (sikh ? .012 * hill(a, 0, .5) * Math.sin(el * 2) : 0)
      return { p: up(x * W, y, z), c: C.clone().lerp(deep, .55 * smooth(.16, .02, f) + .35 * smooth(.93, 1, f)) } }, hatC, 'head', { wrap: true, fix: true, mid: up(0, .18, -.012) })
    if (sikh) b.sheet(10, 3, (u, v) => { const a = (u * 2 - 1) * .5, q = skull(.19 + v * .02 * (1 - Math.abs(u * 2 - 1)), a); return { p: up(q[0] * W * 1.03, q[1], q[2] + .006) } }, tint(hatC, -.14), 'head')
    else { b.sheet(6, 14, (u, v) => { const e = u - .5; return { p: up(e * (.05 + .05 * v) + .01 * Math.sin(v * 4), .15 - v * .34, -.119 - .02 * Math.sin(v * 2.4) - .004 * Math.cos(u * 14)) } }, hatC, (_x, y) => { const t = smooth(1.05, 1.4, y); return [['spine', 1 - t], ['head', t]] }, { mid: up(0, .02, 0) }) }
  }
  b.face = false
  // Extras lie on the clothes, whatever these are.
  if (x === 'apron') {
    if (L.top === 'saree') { const G = b.outer; b.outer = (x, y, z) => G(x, y, z) - .018 } // over the cloth that crosses the chest
    const c = '#efe2c8', wide = (y: number) => y > 1.04 ? mix(.115, .085, (y - 1.04) / .22) : mix(.21, .115, smooth(.96, 1.05, y)), F = b.outer, hang = (x_: number, y: number): V3 => { const Y = Math.max(y, .93), p = b.cast(F, [x_, Y, 0], [0, 0, 1], .009); const X = x_ * (1 + .12 * smooth(.93, .5, y)), Z = Math.max(p[2], .1) + .008 * hill(y, .84, .06) + .035 * smooth(.95, .5, y) + .004 * Math.sin(x_ * 40) * smooth(.95, .7, y); return [X, y, b.skirt && y < .97 ? Math.max(Z, b.cast(b.skirt, [X, y, 0], [0, 0, 1], .014 + .016 * smooth(.95, .6, y))[2]) : Z] }
    b.loose = b.free ?? ((_x, y) => .75 * smooth(.88, .5, y)); b.lay(14, 22, (u, v) => { const y = mix(.52, 1.26, v); return [[(u * 2 - 1) * Math.min(wide(y), .15 * b.thick * 1.05), y, 0], [0, 0, 1]] }, .009, c, { w: (x, y, z) => y > .97 ? b.weigh(x, y, z) : skirtW(x, y, z), at: (p, u, v) => { const y = mix(.52, 1.26, v); return y < .97 ? hang((u * 2 - 1) * .155 * b.thick, y) : p } }); b.loose = null
    b.patch(6, 4, (u, v) => [(u - .5) * .13, 1.07 + v * .075], .014, tint(c, -.05)); b.lay(30, 1, (u, v) => { const a = u * Math.PI * 2; return [[0, 1.0 + v * .018, 0], [Math.sin(a), 0, Math.cos(a)]] }, .011, tint(c, -.05)); for (const s of [-1, 1]) b.strap([[0, s * .08, 1.25, 0, 0, 0, 1], [.35, s * .088, 1.34, 0, 0, .3, 1], [.55, s * .096, 1.35, -.01, 0, 1, 0], [.75, s * .08, 1.34, 0, 0, .4, -1], [1, 0, 1.385, 0, 0, .1, -1]], .016, .006, tint(c, -.05), 16)
  }
  if (x === 'scarf') {
    const C = new THREE.Color(extraC), D = C.clone().multiplyScalar(.6), nk = heavy ? .012 : 0
    b.weave = 1; b.sheet(34, 10, (u, v) => { const a = u * Math.PI * 2, e = v * Math.PI * 2, sx = Math.sin(a), cz = Math.cos(a), R = b.body.radius(sx, cz, 1.45) + .021 + nk, r = .021 + .004 * Math.sin(a * 5 + e * 2) + .003 * Math.sin(e * 5 + a), y = 1.452 - .022 * cz + .006 * Math.sin(a * 3 + 1); return { p: [sx * (R + Math.cos(e) * r), y + Math.sin(e) * r * 1.25, cz * (R + Math.cos(e) * r) - .004], c: C.clone().lerp(D, .5 * smooth(-.2, -1, Math.sin(e * 5 + a))) } }, extraC, 'spine', { wrap: true, mid: [0, 1.45, 0] })
    b.loose = (_x, y) => .85 * smooth(1.38, 1.1, y); for (const s of [-1, 1]) b.lay(5, 14, (u, v) => { const y = mix(1.44, s > 0 ? 1.08 : 1.15, v); return [[s * (.03 + .028 * v) + (u - .5) * (.045 + .035 * smooth(0, .4, v)), Math.min(y, 1.38), 0], [0, 0, 1]] }, (u, v) => .01 + .005 * Math.sin(u * 9 + v * 3) + .02 * smooth(.25, 0, v), s > 0 ? extraC : tint(extraC, -.02), { at: (p, _u, v) => [p[0], mix(1.44, s > 0 ? 1.08 : 1.15, v), p[2]], c: (_u, v) => v > .93 ? D : C }); b.weave = 0; b.loose = null
  }
  if (x === 'satchel' || x === 'basket') { // the strap runs from the bag at the left hip over the right shoulder
    const X = b.sx, zb = .015, hx = b.cast(b.outer, [0, .9, 0], [1, 0, 0], 0)[0]; b.mat = 4
    b.strap([[0, .03, .95, .02, 1, 0, .22], [.13, .06, 1.05, .0, .75, 0, 1], [.3, .0, 1.2, 0, 0, 0, 1], [.43, -X * .5, 1.33, 0, 0, .15, 1], [.5, -X * .56, 1.35, -.01, 0, 1, 0], [.57, -X * .5, 1.32, 0, 0, .15, -1], [.72, .0, 1.18, 0, 0, 0, -1], [.88, .06, 1.03, 0, .75, 0, -1], [1, .03, .95, 0, 1, 0, -.22]], .026, heavy ? .0105 : .005, '#5d3f2b', 34)
    const wB: Weigh = 'hips'; if (x === 'satchel') { b.add(new RoundedBoxGeometry(.075, .2, .27, 1, .022), '#8a5f3c', wB, [hx + .042, .85, zb]); b.add(new RoundedBoxGeometry(.02, .125, .275, 1, .008), '#7b5233', wB, [hx + .077, .89, zb]); for (const z of [-.07, .07]) b.add(new THREE.BoxGeometry(.008, .1, .022), '#5d3f2b', wB, [hx + .088, .85, zb + z]); for (const z of [-.07, .07]) b.ball(.009, '#c9a85a', wB, [hx + .093, .815, zb + z], [.5, 1, 1], undefined, 5); for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(.03, .1, .012), '#5d3f2b', wB, [hx + .036, .94, zb + s * .125], [s * .25, 0, 0]) }
    else { b.mat = 0; b.sheet(28, 9, (u, v) => { const a = u * Math.PI * 2, i = v > .67, k = i ? (1 - v) / .33 : v / .67, r = mix(.092, .125, k) - (i ? .008 : 0) + (i ? 0 : .003 * Math.sin(a * 14 + Math.round(v * 9) * 3.1)); return { p: [hx + .105 + Math.cos(a) * r * .85, .77 + k * .15, zb + Math.sin(a) * r * 1.15], c: new THREE.Color('#c79a5b').multiplyScalar(i ? .5 : .82 + .2 * Math.sin(a * 14 + Math.round(v * 9) * 3.1)) } }, '#c79a5b', wB, { wrap: true, mid: [hx + .105, .83, zb] }); [['#c8442f', -.02, -.06], ['#e39a2e', .035, -.02], ['#8fa83f', -.03, .02], ['#c8442f', .02, .06], ['#e39a2e', -.01, .1], ['#8fa83f', .03, -.09]].forEach(([c, dx, dz], i) => b.ball(.038, c as string, wB, [hx + .105 + (dx as number), .9 + i % 2 * .008, zb + (dz as number)], 1, undefined, 10)) }
    b.mat = 0
  }
  if (x === 'backpack') {
    const bz = Math.min(...[1.05, 1.2, 1.3].map(y => b.cast(b.outer, [0, y, 0], [0, 0, -1], 0)[2])), C = new THREE.Color(extraC), D = new THREE.Color(tint(extraC, -.08)), box = (cy: number, hx: number, hy: number, depth: number, z0: number, c: THREE.Color, n: number) => b.sheet(n, 8, (u, v) => { const a = u * Math.PI * 2, e = v < .5 ? v * 2 : 1, k = v < .5 ? 0 : (v - .5) * 2, sq = (t: number) => Math.sign(t) * Math.abs(t) ** .5, r = v < .5 ? .97 + .03 * Math.sin(e * 1.57) : (1 - k ** 3) ** .4; return { p: [sq(Math.sin(a)) * hx * r, cy + sq(Math.cos(a)) * hy * r * (v < .5 ? 1 : .99), z0 - depth * (v < .5 ? e * .7 : .7 + .3 * Math.sin(k * 1.57))], c: v > .22 && v < .35 ? D : c } }, extraC, 'spine', { wrap: true, mid: [0, cy, z0] })
    box(1.17, .145, .21, .15, bz + .015, C, 28); box(1.09, .11, .1, .05, bz - .125, D, 20); b.add(new RoundedBoxGeometry(.06, .012, .02, 1, .004), tint(extraC, -.12), 'spine', [0, 1.385, bz - .02])
    for (const s of [-1, 1]) { const X = b.sx * .62; b.strap([[0, s * .06, 1.04, 0, s * .55, 0, -1], [.14, s * .06, 1.06, 0, s, 0, -.05], [.27, s * .07, 1.1, 0, s * .55, 0, 1], [.45, s * X, 1.24, 0, 0, 0, 1], [.62, s * X, 1.34, 0, 0, .25, 1], [.74, s * X * .98, 1.35, -.01, 0, 1, 0], [.87, s * X * .92, 1.33, 0, 0, .2, -1], [1, s * X * .85, 1.24, 0, 0, 0, -1]], .042, .009, tint(extraC, -.07), 26) }
  }
  if (x === 'flower') { const [fx, fy, fz] = b.cast(b.outer, [.075, 1.27, 0], [0, 0, 1], .008); for (let i = 0; i < 9; i++) { const a = i * .698 + (i % 2) * .2, r = i % 2 ? .014 : .02; b.ball(.0135, i % 2 ? '#ef9184' : '#e8776a', 'spine', [fx + Math.cos(a) * r, fy + Math.sin(a) * r, fz + (i % 2) * .005], [1, 1, .4], undefined, 7) } b.ball(.009, '#f2cf63', 'spine', [fx, fy, fz + .009], 1, undefined, 7); b.ball(.016, '#5f8f56', 'spine', [fx + .012, fy - .03, fz - .002], [.5, 1.2, .3], [0, 0, .5], 7) }
  if (x === 'watch') { const g = '#d3a642', [px, py, pz] = b.beside(1, .512, 0, 0), [dx, dy, dz] = b.beside(1, .512, .0265, 0), lie = Math.PI / 2 - WIDE; b.mat = 4; b.add(new THREE.TorusGeometry(.0265, .0052, 5, near ? 20 : 9), g, 'foreL', [px, py, pz], [Math.PI / 2, WIDE, 0], [.86, 1, 1.5]); b.add(new THREE.CylinderGeometry(.0165, .0165, .009, near ? 20 : 8), g, 'foreL', [dx, dy, dz], [0, 0, -lie]); const [fx, fy, fz] = b.beside(1, .512, .0318, 0); b.add(new THREE.CylinderGeometry(.0135, .0135, .0015, near ? 18 : 7), '#1c2436', 'foreL', [fx, fy, fz], [0, 0, -lie]); b.mat = 0 }
  if (x === 'chain') { const g = '#d9a83c', n = near ? 30 : 12, pts: V3[] = []; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, X = Math.sin(a) * .078, front = Math.cos(a) > 0, y = front ? 1.437 - .185 * Math.cos(a) ** .8 : 1.437 + .012 * -Math.cos(a); pts.push(b.cast(b.outer, [X, y, 0], [X * (front ? 0 : 1), 0, front ? 1 : -1], .0055)) }
    b.mat = 4; if (near) pts.forEach((p, i) => { if (i < n) { const e = pts[i + 1]; b.add(new THREE.TorusGeometry(.0078, .0026, 4, 9), i % 2 ? g : '#b98a2c', b.weigh, [(p[0] + e[0]) / 2, (p[1] + e[1]) / 2, (p[2] + e[2]) / 2 + (p[2] > 0 ? .001 : -.001)], [0, 0, Math.atan2(e[1] - p[1], e[0] - p[0])], [1.5, .9, 1]) } }); else b.tress(pts, pts.map(() => .0045), g, 1, n, 4, b.weigh)
    const q = b.cast(b.outer, [0, 1.235, 0], [0, 0, 1], .006); b.ball(.0125, '#e2b548', b.weigh, q, [1, 1.15, .35], undefined, 12); b.mat = 0 }
  if (x === 'bowtie') { const Y = 1.418, [, , fz] = b.cast(b.outer, [0, 1.405, 0], [0, 0, 1], .012); for (const s of [-1, 1]) b.sheet(12, 6, (u, v) => { const a = u * Math.PI * 2, r = mix(.007, .021, smooth(0, .8, v)) * (v === 1 ? .7 : 1); return { p: [s * (.004 + v * .046), Y + Math.cos(a) * r, fz - .012 * v + Math.sin(a) * mix(.006, .007, v) + .002 * Math.cos(a * 2) * (1 - v)] } }, extraC, 'spine', { wrap: true, mid: [s * .025, Y, fz - .006] }); b.ball(.0095, tint(extraC, -.05), 'spine', [0, Y, fz + .001], [.9, 1.1, .8], undefined, 9) }
  return mergeGeometries(b.parts)!
}

const PROPS: Record<string, () => THREE.Mesh[]> = {}
/** A color that begins with ! gives light of its own. */
function prop(name: string, fn: () => [THREE.BufferGeometry, string, V3, V3?][]) { PROPS[name] = () => fn().map(([g, c, p, r]) => { const own = c[0] === '!', col = own ? c.slice(1) : c, m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: .8, ...(own && { emissive: col, emissiveIntensity: 2.2 }) })); m.position.set(...p); if (r) m.rotation.set(...r); m.castShadow = !own; return m }) }
prop('hammer', () => [[new THREE.CylinderGeometry(.016, .018, .34, 7), '#a8744a', [0, 0, .1], [Math.PI / 2, 0, 0]], [new THREE.BoxGeometry(.07, .15, .07), '#5a5c60', [0, 0, .26]]])
prop('sweep', () => [[new THREE.CylinderGeometry(.016, .016, 1.35, 7), '#a8744a', [0, -.2, .1], [.25, 0, 0]], [new THREE.ConeGeometry(.12, .3, 9), '#d5ad5f', [0, -.9, -.07], [.25, 0, 0]]])
prop('water', () => [[new THREE.CylinderGeometry(.085, .1, .19, 12), '#4c8a80', [0, -.1, .06]], [new THREE.CylinderGeometry(.013, .02, .24, 7), '#4c8a80', [0, -.06, .22], [1, 0, 0]], [new THREE.TorusGeometry(.07, .012, 6, 12), '#4c8a80', [0, .01, .05], [0, Math.PI / 2, 0]]])
prop('fish', () => [[new THREE.CylinderGeometry(.007, .017, 2.1, 7), '#8a5f3c', [0, .5, .75], [1, 0, 0]], [new THREE.CylinderGeometry(.003, .003, 1.9, 4), '#f5efe0', [0, .1, 1.63]], [new THREE.SphereGeometry(.045, 8, 6), '#c8442f', [0, -.85, 1.63]]])
prop('write', () => [[new THREE.BoxGeometry(.2, .015, .27), '#fff7e6', [.12, .03, .12], [.3, 0, 0]], [new THREE.CylinderGeometry(.007, .007, .14, 6), '#33506b', [0, .06, .06], [.4, 0, .3]]])
prop('eat', () => [[new THREE.CylinderGeometry(.075, .045, .06, 12), '#f3e6cd', [.05, .01, .07]], [new THREE.CylinderGeometry(.062, .062, .01, 12), '#c8743a', [.05, .04, .07]]])
prop('phone', () => [[new THREE.BoxGeometry(.074, .012, .15), '#1c1f28', [.01, -.02, .05], [.35, 0, 0]], [new THREE.BoxGeometry(.066, .004, .136), '#a9c7dd', [.01, -.013, .052], [.35, 0, 0]]])
prop('ear', () => [[new THREE.BoxGeometry(.012, .15, .07), '#1c1f28', [-.03, -.03, .02]]])
prop('paper', () => [[new THREE.BoxGeometry(.24, .008, .34), '#ece6d6', [.1, .02, .16], [-.55, 0, .16]], [new THREE.BoxGeometry(.24, .008, .34), '#e4ddca', [.335, .02, .16], [-.55, 0, -.16]]])
prop('camera', () => [[new THREE.BoxGeometry(.13, .085, .06), '#22242b', [.07, .01, .06]], [new THREE.CylinderGeometry(.034, .038, .08, 12), '#15171c', [.07, -.045, .06]]])
const UP = 2.42, rise = (d: number, up = UP): V3 => [0, Math.cos(up) * d, Math.sin(up) * d] // straight up, seen from the hand that holds an umbrella
prop('rain', () => [[new THREE.CylinderGeometry(.008, .008, .86, 6), '#3a3d45', rise(.3), [UP, 0, 0]], [new THREE.ConeGeometry(.58, .24, 10, 1, true), '#2b2f45', rise(.7), [UP, 0, 0]], [new THREE.ConeGeometry(.575, .235, 10, 1, true).scale(1, 1, -1), '#20232f', rise(.695), [UP, 0, 0]]])
const LIT = 1.85 // the same for the hand with a candle
prop('candle', () => [[new THREE.CylinderGeometry(.011, .012, .15, 10), '#f6efdf', rise(.07, LIT), [LIT, 0, 0]], [new THREE.ConeGeometry(.045, .05, 14, 1, true).scale(1, -1, 1), '#efe3c8', rise(.045, LIT), [LIT, 0, 0]], [new THREE.SphereGeometry(.011, 8, 8).scale(1, 2, 1), '!#ffc258', rise(.168, LIT), [LIT, 0, 0]]])
prop('serve', () => [[new THREE.CylinderGeometry(.045, .036, .09, 12), '#fbf5e8', [0, .03, .06]]])

export type Pose = Manner & { walked: number; speed: number; dt: number }
const SAD = new Set(['sad', 'worried', 'lonely', 'tired', 'ill', 'uneasy', 'bored', 'confused', 'disgusted', 'moved', 'envious', 'wistful']), GLAD = new Set(['happy', 'amused', 'hopeful', 'proud', 'content', 'impressed', 'amazed', 'calm', 'excited', 'relieved', 'satisfied'])

/** Nobody has a body before somebody looks at him. It has the same sorts of numbers as a body, so that the shader for it is made with all the others at the start. */
const NOBODY = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['skinIndex', 4], ['skinWeight', 4]] as const) NOBODY.setAttribute(k, new THREE.BufferAttribute(k === 'skinIndex' ? new Uint16Array(3 * n) : new Float32Array(3 * n), n))
/** Stands in the scene, never seen, so that its shader is made at the start and not when the first person comes near. */
export function spare() { const b = new THREE.Bone(), m = new THREE.SkinnedMesh(NOBODY, personMat); m.add(b); m.bind(new THREE.Skeleton([b])); m.visible = false; m.receiveShadow = m.castShadow = true; m.customDepthMaterial = personShade; return m }
/** Who puts the bodies together: forge.ts hands it to a worker. */
export const maker = { body: async (look: Look, q: number): Promise<THREE.BufferGeometry | null> => buildBody(look, q) }
const suits = new WeakMap<Look, Record<string, Look>>(), CLOTH = ['#e07a1f', '#1d2f5e', '#ece8dc', '#7a1f2c', '#1f6f78', '#d9a92e']
/** What somebody wears in a house of worship, or on a scooter. */
export function attire(L: Look, what: string): Look {
  const all = suits.get(L) ?? suits.set(L, {}).get(L)!; if (all[what]) return all[what]
  if (what === 'scooter') return all[what] = L.hat === 'turban' ? L : { ...L, hat: L.hat === 'headscarf' ? 'helmet over scarf' : 'helmet', hatColor: L.hat === 'headscarf' ? L.hatColor : ['#a8322c', '#22262e', '#e9e6de', '#23508a', '#d9a02e'][Math.floor(Math.abs(Math.sin(L.nose * 917 + L.face * 377)) * 997) % 5] }
  const her = womanly(L), n = Math.floor(Math.abs(Math.sin(L.nose * 917 + L.face * 377)) * 997), shoes = /temple|jain|vihar|mosque|gurudwara/.test(what) ? 'bare' : L.shoes, own = ['turban', 'headscarf', 'topi'].includes(L.hat), hat = what === 'mosque' ? her ? 'headscarf' : L.hat === 'turban' ? 'turban' : 'skullcap' : what === 'gurudwara' ? her ? 'headscarf' : L.hat === 'turban' ? 'turban' : 'kerchief' : what === 'synagogue' && !her ? 'kippah' : own ? L.hat : 'none'
  return all[what] = shoes === L.shoes && hat === L.hat ? L : { ...L, shoes, hat, hatColor: hat === L.hat ? L.hatColor : hat === 'skullcap' ? '#ebe7da' : hat === 'kippah' ? '#1a2038' : what === 'mosque' ? ['#22304a', '#e6dfd2', '#5a3f46', '#17181b'][n % 4] : CLOTH[n % CLOTH.length] }
}
export class Figure {
  mesh: THREE.SkinnedMesh; root = new THREE.Group(); bone = {} as Record<BoneName, THREE.Bone>
  private now: Record<string, number> = {}; private held = ''; private props: THREE.Mesh[] = []; private blink = 2; private base = .9; private J: Record<BoneName, V3>; private fine: THREE.BufferGeometry | null = null; private rough: THREE.BufferGeometry | null = null
  private old: THREE.BufferGeometry[] = []; private turn = 0; private own: Look
  constructor(public look: Look, public gait: Record<string, number>, far = false) {
    this.own = look; const names = Object.keys(B) as BoneName[], J = this.J = joints((womanly(look) ? .15 : .172) * mix(1, look.build, .5))
    for (const n of names) { const b = new THREE.Bone(), p = PARENT[n], o = p ? J[p] : [0, 0, 0]; b.position.set(J[n][0] - o[0], J[n][1] - o[1], J[n][2] - o[2]); this.bone[n] = b; if (p) this.bone[p].add(b) }
    this.bone.armL.rotation.z = WIDE; this.bone.armR.rotation.z = -WIDE; this.mesh = new THREE.SkinnedMesh(NOBODY, personMat); this.mesh.customDepthMaterial = personShade; this.mesh.visible = false; this.mesh.add(this.bone.hips, this.swing); this.mesh.bind(new THREE.Skeleton([...names.map(n => this.bone[n]), this.swing]))
    this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.root.add(this.mesh)
    this.root.scale.set(look.height, look.height, look.height); if (!far) this.near(0)
  }
  /** Tell the figure how far the camera is: beyond some metres a cheap shape is enough. Each shape is made when it is first needed. */
  near(dist: number) {
    this.last = dist; const was = this.mesh.geometry, close = dist < (was === this.fine ? 15 : 12); this.want(close ? 'fine' : 'rough'); if (close && !this.fine && !this.rough && !this.bare) this.want('rough')
    const g = (close ? this.fine ?? this.rough : this.rough ?? this.fine) ?? was; if (g !== was) { this.mesh.geometry = g; this.mesh.visible = true; for (const o of this.old) if (o !== g) o.dispose(); this.old = [] }
  }
  /** The way somebody goes into a house of worship: bare feet, and cloth on the head where that is the custom. null: his own clothes. The body he has stays until the other one is made. */
  dress(what: string | null) {
    const look = what ? attire(this.own, what) : this.own; if (look === this.look) return; this.look = look; this.turn++; for (const g of [this.fine, this.rough]) if (g) this.old.push(g); this.fine = this.rough = null; this.asked = { fine: false, rough: false }
  }
  /** Not a joint: where loose cloth hangs to, seen from its wearer. The shader reads it (LOOSE in geo.ts). */
  private swing = new THREE.Bone(); private drift = new THREE.Vector3()
  /** One soft spring for all the loose cloth of somebody: the wind, the air that meets who walks, and what is left of a turn. */
  private cloth(o: Pose, walking: boolean) {
    const p = this.swing.position, v = this.drift, W = uWind.value; if (!W.w) { p.set(0, 0, 0); v.set(0, 0, 0); return }
    const e = this.mesh.matrixWorld.elements, k = 1 / (Math.hypot(e[0], e[2]) || 1), gust = 1 - W.z + W.z * (.5 + .5 * Math.sin(uTime.value * .8 + e[12] * .07 + e[14] * .05) + .3 * Math.sin(uTime.value * 2.1 + e[12] * .2)), still = o.pose === 'sit' ? .35 : 1
    const tx = ((e[0] * W.x + e[2] * W.y) * gust * k - clamp(o.bend ?? 0, -3, 3) * .035) * still, tz = ((e[8] * W.x + e[10] * W.y) * gust * k - (walking ? Math.min(o.speed, 4) * .062 + .02 * Math.sin(o.walked * 8.7) : 0)) * still
    for (let left = Math.min(o.dt, .1); left > 0; left -= .02) { const d = Math.min(left, .02); v.x += ((tx - p.x) * 42 - v.x * 4.6) * d; v.z += ((tz - p.z) * 42 - v.z * 4.6) * d; p.x += v.x * d; p.z += v.z * d }
  }
  private last = 0; private asked = { fine: false, rough: false }; private gone = false
  private want(k: 'fine' | 'rough') { if (this.asked[k]) return; this.asked[k] = true; const n = this.turn; void maker.body(this.look, k === 'fine' ? 1 : .5).then(g => { if (this.gone || n !== this.turn) g?.dispose(); else if (g) { this[k] = g; this.near(this.last) } }) }
  /** Has nothing on yet. */
  get bare() { return this.mesh.geometry === NOBODY }
  /** Move a joint angle softly towards its target. */
  private go(key: string, v: number, dt: number, rate = 9) { const o = this.now[key]; return (this.now[key] = o === undefined ? v : o + (v - o) * Math.min(1, dt * rate)) }
  private hold(name: string) {
    if (name === this.held) return
    this.props.forEach(p => { p.removeFromParent(); p.geometry.dispose(); (p.material as THREE.Material).dispose() }); this.held = name; this.props = PROPS[name]?.() ?? []
    this.props.forEach(p => { p.position.add(new THREE.Vector3(-.005, -.325, -.005)); this.bone.foreR.add(p) })
  }
  update(o: Pose) {
    const { t, dt } = o, g = this.gait, B_ = this.bone, sin = Math.sin, cos = Math.cos, walking = o.kind === 'walk' && o.speed > .05
    // Targets: x swings forward (negative) and back, z opens outward.
    let hipY = 0, hipZ = 0, hipYaw = 0, hipRoll = 0, spX = g.lean, spY = 0, spZ = 0, hX = 0, hY = 0, hZ = 0
    let aLx = 0, aLy = 0, aLz = .1, fL = -.22, aRx = 0, aRy = 0, aRz = -.1, fR = -.22, tL = 0, tR = 0, lL = 0, lR = 0, kL = .03, kR = .03, rate = 9
    const br = sin(t * 1.7 + o.phase), C = carry(o.mood, o.label), prop = holds(o.label, o.anim, o.rain)
    if (walking) {
      const tight = this.look.top === 'saree' ? .7 : 1, stride = 1.44 * g.stride * this.look.height * tight, ph = (o.walked / stride) * Math.PI * 2, A = .43 * g.stride * tight, knee = tight < 1 ? .6 : .98, held = this.look.top === 'poncho' ? .35 : 1, s = sin(ph), c = cos(ph); rate = 26
      lL = -A * s; lR = A * s; const swingL = Math.max(0, c), swingR = Math.max(0, -c)
      kL = .1 + knee * Math.pow(swingL, 1.4) + .1 * Math.max(0, -s) * (1 - swingL); kR = .1 + knee * Math.pow(swingR, 1.4) + .1 * Math.max(0, s) * (1 - swingR)
      hipY = (-.034 * s * s + .012) * g.bounce * C.bounce; hipRoll = .035 * c * g.sway; hipYaw = .1 * s * g.sway; hipZ = .012 * c * g.sway; spY = -.17 * s * g.arms * C.arms; spZ = -.03 * c * g.sway; spX = g.lean + C.lean + .045 + .012 * cos(ph * 2)
      aLx = .5 * s * g.arms * C.arms * held + .03; aRx = -.5 * s * g.arms * C.arms * held + .03; fL = (-.3 - .24 * Math.max(0, -s)) * held; fR = (-.3 - .24 * Math.max(0, s)) * held; hY = .08 * s; hX = C.chin - .03 - .02 * cos(ph * 2)
      const run = smooth(2.6, 4.4, o.speed); if (run) { // from a fast walk into a run: longer, higher in the knees, arms bent, and off the ground twice in every round
        const to = (a: number, b: number) => mix(a, b, run), hop = Math.abs(c); lL = to(lL, -.78 * s * tight - .12); lR = to(lR, .78 * s * tight - .12); kL = to(kL, .28 + 1.5 * swingL ** 1.2 * tight + .25 * Math.max(0, s)); kR = to(kR, .28 + 1.5 * swingR ** 1.2 * tight + .25 * Math.max(0, -s))
        hipY = to(hipY, .055 * hop - .03); spX = to(spX, .19 + .03 * cos(ph * 2)); spY = to(spY, -.24 * s); hX = to(hX, -.12); aLx = to(aLx, .92 * s * held + .12); aRx = to(aRx, -.92 * s * held + .12); fL = to(fL, -1.55 - .2 * s); fR = to(fR, -1.55 + .2 * s); aLz = to(aLz, .16); aRz = to(aRz, -.16) }
    } else {
      spX += br * .012; aLz += br * .012; aRz -= br * .012; hY = sin(t * .43 + o.phase) * .3 * (sin(t * .19 + o.phase) > 0 ? 1 : .2); hX = sin(t * .6 + o.phase) * .04
      hipZ = sin(t * .35 + o.phase) * .018; hipRoll = -hipZ * 1.4; lL = hipZ; lR = -hipZ
      if (o.pose === 'sit') { hipY = -.35; hipZ = 0; hipRoll = 0; lL = -1.46 + sin(t * .5 + o.phase) * .03; lR = -1.43; kL = 1.42 + .05 * sin(t * .8 + o.phase); kR = 1.36; aLx = -.48; aRx = -.44; fL = -.62; fR = -.68; aLz = .13; aRz = -.13; spX = .02 + br * .012 }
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
        case 'drive': aLx = aRx = -.86; fL = fR = -.72; aLz = .03; aRz = -.03; spX = .05; hX = 0; hY = (o.bend ?? 0) * .3; break
        case 'ride': aLx = aRx = -.98; fL = fR = -.5; aLz = .16; aRz = -.16; spX = .1; hX = -.04; hY = (o.bend ?? 0) * .3; break
        case 'write': aLx = -.62; fL = -1.15; aLz = -.12; aRx = -.72; fR = -1.12 + .06 * sin(t * 9); aRz = .12 + .05 * sin(t * 2.2); hX = .3; hY = 0; break
        case 'water': aRx = -.8 + .1 * sin(t * .9); fR = -.4 + .1 * sin(t * 1.3); spY = .3 * sin(t * .5); spX = .15; hX = .22; break
        case 'fish': aRx = -.62 + .05 * sin(t * .8); fR = -.62; aLx = -.62; fL = -.72; aLz = -.18; hX = .12; hY = .1 * sin(t * .3); break
        case 'sweep': { const k = sin(t * 2.3); aRx = -.62 + .25 * k; fR = -.72; aLx = -.82 + .25 * k; fL = -.8; aLz = -.12; spY = .3 * k; spX = .18; hX = .2; break }
        case 'eat': { const k = smooth(.3, .9, sin(t * 1.4 + o.phase)); aRx = -.62 - .25 * k; fR = -1.15 - .85 * k; aRz = .1; aLx = -.55; fL = -1.05; hX = .14 - .1 * k; hY = 0; break }
        case 'wave': aRx = -2.5; fR = -.5 + .1 * sin(t * 5); aRz = -.3 + .32 * sin(t * 5); aLx = -.1; fL = -.3; hY = .25 * sin(t * .7 + o.phase); break
        case 'leap': spX = .1; aLx = -.95; aRx = -.7; aLz = .55; aRz = -.55; fL = fR = -.7; lL = -.85; kL = 1.25; lR = .12; kR = .75; hX = -.06; hY = 0; rate = 16; break
        case 'ground': { const k = sin(t * .9 + o.phase); hipY = -.79; hipZ = 0; hipRoll = 0; spX = .16 + .012 * k; lL = -2.28; kL = 1.76; lR = -2.2; kR = 1.7; aLx = -1.02; aRx = -.98; aLy = -.3; aRy = .3; fL = fR = -.78; hX = -.1; break }
        case 'dance': { // our own steps: the weight goes from foot to foot, one arm up and then the other, a turn of the hips on each beat
          const q = t * 5.6, s = sin(q), up = smooth(-.25, .25, sin(q / 4)), two = Math.abs(sin(q / 2 + Math.PI / 4)); hipY = -.045 - .035 * Math.abs(s); hipZ = .055 * sin(q / 2); hipRoll = .1 * sin(q / 2); hipYaw = .22 * sin(q / 2); spZ = -.1 * sin(q / 2); spX = .02; spY = -.2 * sin(q / 2); hY = .2 * sin(q / 2); hX = .07 * Math.abs(s); lL = -.1 - .42 * Math.max(0, sin(q / 2)); kL = .22 + .75 * Math.max(0, sin(q / 2)); lR = -.1 - .42 * Math.max(0, -sin(q / 2)); kR = .22 + .75 * Math.max(0, -sin(q / 2))
          aLx = mix(-.75, -2.65, up) + .16 * s; aRx = mix(-2.65, -.75, up) + .16 * s; aLz = mix(.55, .3, up) + .14 * two; aRz = -mix(.3, .55, up) - .14 * two; fL = mix(-1.5, -.5, up) + .25 * s; fR = mix(-.5, -1.5, up) + .25 * s; rate = 14; break }
        case 'cheer': { const k = Math.abs(sin(t * 5)); aLx = aRx = -2.6 - .2 * k; fL = fR = -.3; aLz = .32; aRz = -.32; hipY = .05 * k; hX = -.15; break }
      }
    }
    switch (prop) {
      case 'phone': if (/scroll|typing|filing/.test(o.label ?? '')) { aRx = -.5; aRy = .5; fR = -1.6; aRz = 0; hX = .34; hY *= .2 } else { aRx = -.95; aRy = .28; fR = -2.42; aRz = -.16; hZ = -.1; hX = .03 } break
      case 'paper': aLx = aRx = -.62; fL = fR = -1.22; aLz = .02; aRz = -.02; hX = .2 + .03 * sin(t * .4); hY = .16 * sin(t * .23 + o.phase); break
      case 'camera': aLx = -1.05; aRx = -1.05; aLy = -.42; aRy = .3; fL = -1.86; fR = -1.9; aLz = 0; aRz = 0; hX = .02; hY = 0; spY = .3 * sin(t * .5 + o.phase); break
      case 'candle': aRx = -.5; fR = -1.35; aRy = .55; aRz = .06; aLx = -.3; aLy = -.6; fL = -1.25; hX = .24 + .03 * sin(t * .5 + o.phase); hY *= .3; spX = .04; break
      case 'rain': aRx = -.92 + (walking ? .03 * sin(o.walked * 4) : 0); fR = -1.5; aRz = .1; break
    }
    const J: Joints = { hipY, hipRoll, spX, spY, spZ, hX, hY, hZ, aLx, aLy, aLz, fL, aRx, aRy, aRz, fR, tL, tR, lL, lR, kL, kR }; manner(J, o, walking, !prop); ({ hipY, hipRoll, spX, spY, spZ, hX, hY, hZ, aLx, aLy, aLz, fL, aRx, aRy, aRz, fR, tL, tR, lL, lR, kL, kR } = J)
    const low = SAD.has(o.mood); if (low && !o.speaking) { hX += .12; spX += .05 }
    this.hold(prop === 'phone' && !/scroll|typing|filing/.test(o.label ?? '') ? 'ear' : prop && PROPS[prop] && (!walking || prop === 'rain' || prop === 'phone' || prop === 'candle') ? prop : '')
    const set = (b: THREE.Bone, k: string, x: number, y: number, z: number, r = rate) => b.rotation.set(this.go(k + 'x', x, dt, r), this.go(k + 'y', y, dt, r), this.go(k + 'z', z, dt, r))
    B_.hips.position.y = this.base + this.go('hipY', hipY, dt, rate); B_.hips.position.x = this.go('hipX', hipZ, dt, rate); set(B_.hips, 'h', 0, hipYaw, hipRoll)
    set(B_.spine, 's', spX, spY, spZ); set(B_.head, 'n', hX, hY, hZ, 6); set(B_.armL, 'al', aLx, aLy, aLz); set(B_.armR, 'ar', aRx, aRy, aRz); set(B_.foreL, 'fl', fL, tL, 0); set(B_.foreR, 'fr', fR, tR, 0)
    set(B_.legL, 'll', lL, 0, 0); set(B_.legR, 'lr', lR, 0, 0); set(B_.shinL, 'kl', kL, 0, 0); set(B_.shinR, 'kr', kR, 0, 0)
    this.cloth(o, walking)
    // Face
    if ((this.blink -= dt) < -.13) this.blink = 1.6 + Math.random() * 3.6
    B_.eyes.scale.y = this.blink < 0 ? .08 : low ? .8 : 1; const m = o.speaking ? .1 + 1.15 * Math.abs(sin(t * 11) * sin(t * 6.3)) : .04
    B_.mouth.scale.set(this.go('mw', GLAD.has(o.mood) ? 1.12 : low ? .94 : 1, dt), this.go('mo', m, dt, 24), 1); B_.brows.position.y = this.J.brows[1] - this.J.head[1] + this.go('brow', o.mood === 'angry' || o.mood === 'envious' ? -.01 : o.mood === 'curious' || o.speaking ? .007 : 0, dt)
  }
  dispose() { this.gone = true; this.hold(''); this.old.forEach(g => g.dispose()); this.fine?.dispose(); this.rough?.dispose(); this.mesh.skeleton.dispose() }
}
