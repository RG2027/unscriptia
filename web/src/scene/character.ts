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

class Body {
  parts: THREE.BufferGeometry[] = []
  add(g: THREE.BufferGeometry, color: string, w: Weigh, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: V3 | number = 1, shade = .16, neck = false) {
    const geo = g.index ? g.toNonIndexed() : g
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k)
    geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)))
    geo.computeBoundingBox()
    const { min, max } = geo.boundingBox!, pos = geo.attributes.position, n = pos.count, c = new THREE.Color(color)
    const col = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const y = pos.getY(i), k = 1 - shade * (1 - (y - min.y) / (max.y - min.y || 1))
      col.set([c.r * k, c.g * k, c.b * k], i * 3)
      if (typeof w === 'object') { w.many(pos.getX(i), y, pos.getZ(i)).slice(0, 4).forEach(([a, t], k) => { si[i * 4 + k] = B[a]; sw[i * 4 + k] = t }); continue }
      const [a, b, t] = typeof w === 'string' ? [w, w, 0] as const : w(pos.getX(i), y, pos.getZ(i))
      si.set([B[a], B[b], 0, 0], i * 4); sw.set([1 - t, t, 0, 0], i * 4)
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4))
    grownUp(geo, typeof w === 'string' && HEAD.has(w) && !neck, w === torsoW || w === 'spine'); this.parts.push(geo)
  }
  ball(r: number, color: string, w: Weigh, p: V3, s: V3 | number = 1, rot: V3 = [0, 0, 0], seg = 14) { this.add(new THREE.SphereGeometry(r, seg, Math.ceil(seg * .75)), color, w, p, rot, s) }
  /** Cloth laid around the upper body, from the right hip over the left shoulder. */
  sash(half: number, color: string, out: number, w: number, shift = 0) {
    const P: [number, number][] = [[.6, .2], [.74, .197], [.98, .2], [1.08, .205], [1.18, .178], [1.235, .1], [1.28, .07]], at = (y: number) => { let k = 1; while (k < P.length - 1 && P[k][0] < y) k++; const [a, r] = P[k - 1], [b, q] = P[k], t = Math.min(1, Math.max(0, (y - a) / (b - a))); return r + (q - r) * t }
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
  const b = new Body(), skin = L.skin, w = L.build, hair = L.hairColor, top = L.topColor, acc = L.accent, hatC = L.hatColor ?? acc, extraC = L.extraColor ?? acc
  // Legs and shoes
  for (const [s, leg, shin] of [[1, 'legL', 'shinL'], [-1, 'legR', 'shinR']] as const) {
    const wLeg: Weigh = (_x, y) => [leg, shin, 1 - smooth(.33, .46, y)], bare = L.bottom === 'shorts', skirt = L.bottom === 'skirt' || L.top === 'dress' || L.top === 'saree'
    const round = (r: [number, number][], c: string, dz = 0) => b.add(new THREE.LatheGeometry(r.map(q => new THREE.Vector2(q[0] * (q[1] > .5 ? w : 1), q[1])), 14), c, wLeg, [s * .1, 0, dz])
    if (skirt || bare) round([[.036, .06], [.038, .12], [.05, .2], [.057, .29], [.049, .37], [.05, .42], [.062, .5], [.078, .6], [.086, .7], [0, .74]], skin)
    else round([[.05, .085], [.062, .08], [.064, .1], [.061, .2], [.064, .29], [.063, .36], [.067, .42], [.077, .52], [.09, .62], [.093, .7], [0, .75]], L.bottomColor)
    if (bare) b.add(new THREE.CylinderGeometry(.115 * w, .12 * w, .3, 14, 4), L.bottomColor, wLeg, [s * .1, .58, 0])
    b.ball(.095, L.shoes, shin, [s * .104, .05, .05], [.62, .46, 1.42]); b.ball(.1, tint(L.shoes, -.08), shin, [s * .104, .014, .05], [.64, .14, 1.42]); b.add(new THREE.CylinderGeometry(.045, .056, .07, 12), L.shoes, shin, [s * .1, .075, -.01])
  }
  // Body and clothes
  const t = L.top === 'saree' ? 'dress' : L.top === 'kurta' ? 'shirt' : L.top, long = t === 'coat' ? .5 : t === 'dress' ? .3 : t === 'sweater' || t === 'poncho' ? .68 : .72
  b.lathe([[0, .64], [.17, .65], [.195, .74], [.19, .84], [.2, .98], [.205, 1.08], [.175, 1.18], [.09, 1.235], [0, 1.24]], t === 'overalls' || L.top === 'saree' ? acc : top, torsoW, [w, 1, w * .8])
  b.add(new THREE.CylinderGeometry(.062, .075, .14, 12), skin, 'head', [0, 1.26, 0], undefined, 1, .16, true)
  if (t === 'overalls') { b.lathe([[.21, .62], [.206, .8], [.204, .95]], L.bottomColor, torsoW, [w, 1, w * .82]); b.add(new RoundedBoxGeometry(.24, .22, .03, 1, .012), L.bottomColor, 'spine', [0, 1.03, .165 * w]); for (const s of [-1, 1]) b.add(new RoundedBoxGeometry(.045, .3, .02, 1, .008), L.bottomColor, 'spine', [s * .1, 1.12, .135 * w], [-.32, 0, 0]) }
  else if (t === 'coat' || t === 'jacket') {
    b.lathe([[.215 + (.8 - long) * .22, long], [.21, .8], [.222, 1], [.2, 1.17], [.1, 1.24]], top, (x, y, z) => y < .72 ? skirtW(x, y, z) : torsoW(x, y, z), [w, 1, w * .84])
    b.add(new RoundedBoxGeometry(.018, .42, .014, 1, .005), tint(top, -.14), 'spine', [0, 1, .19 * w]); for (const y of [.88, 1, 1.12]) b.ball(.016, '#e0b050', 'spine', [.035, y, .19 * w], 1, undefined, 8)
    for (const s of [-1, 1]) b.add(new RoundedBoxGeometry(.075, .2, .018, 1, .008), tint(top, .07), 'spine', [s * .062, 1.13, .165 * w], [-.3, 0, s * .35]); b.add(new THREE.TorusGeometry(.085, .03, 7, 18), acc, 'spine', [0, 1.215, .01], [Math.PI / 2, 0, 0])
  } else if (t === 'sweater') { b.lathe([[.2, .66], [.225, .68], [.225, .76], [.214, .78], [.222, 1], [.2, 1.17], [.1, 1.235]], top, torsoW, [w, 1, w * .84]); b.add(new THREE.TorusGeometry(.083, .034, 8, 18), acc, 'spine', [0, 1.21, 0], [Math.PI / 2, 0, 0]); for (const y of [.9, .95]) b.lathe([[.222, y - .012], [.227, y], [.222, y + .012]], acc, torsoW, [w, 1, w * .84]) }
  else if (t === 'vest' || t === 'shirt') { if (t === 'vest') b.lathe([[.21, .7], [.206, .8], [.218, .95], [.219, 1.06], [.21, 1.11], [.186, 1.17]], acc, torsoW, [w, 1, w * .84]); const front = t === 'vest' ? .178 : .161; b.add(new RoundedBoxGeometry(.034, .4, .012, 1, .005), tint(top, .035), 'spine', [0, .98, front * w]); for (const y of [.84, .92, 1, 1.08]) b.ball(.0075, '#f6ead2', 'spine', [0, y, (front + .007) * w], 1, undefined, 7); for (const s of [-1, 1]) b.add(new THREE.ConeGeometry(.05, .1, 3), tint(top, .1), 'spine', [s * .05, 1.2, .085], [2.3, 0, s * .5], [1, 1, .4]); b.lathe([[0, .615], [.1, .622], [.175, .65], [.203, .7], [.203, .73]], L.bottomColor, 'hips', [w, 1, w * .82]); b.lathe([[.196, .725], [.207, .73], [.207, .76], [.196, .765]], '#4e3526', 'hips', [w, 1, w * .84]) }
  else if (t === 'poncho') { b.lathe([[.38, .72], [.385, .74], [.3, .95], [.235, 1.12], [.1, 1.235]], top, (_x, y) => ['spine', 'hips', (1 - smooth(.7, .95, y)) * .5], [w, 1, w * .84]); b.lathe([[.372, .77], [.366, .8]], acc, 'spine', [w * 1.01, 1, w * .85]); b.lathe([[.335, .87], [.326, .9]], acc, 'spine', [w * 1.01, 1, w * .85]) }
  if (t === 'dress' || L.bottom === 'skirt') { const sari = L.top === 'saree', lo = sari ? .06 : t === 'dress' ? .3 : .36, sw: Weigh = sari ? longW : skirtW, belt = t === 'vest' ? .222 : .206, col = t === 'dress' ? top : L.bottomColor; const R = sari ? .225 : .29; b.lathe([[R - .01, lo], [R, lo + .01], ...(sari ? [[.222, .2], [.222, .32], [.226, .42]] as [number, number][] : []), [sari ? .228 : .256, .52], [.226, .64], [belt + .008, .74], [belt - .002, .82], [.15, .87]], col, sw, [w, 1, w * .86]); b.lathe([[R + .003, lo + .02], [R - .001, lo + .055]], acc, sw, [w * 1.01, 1, w * .87]); b.lathe([[belt - .02, .775], [belt + .006, .785], [belt + .007, .83], [belt - .02, .84]], sari ? top : acc, torsoW, [w, 1, w * .86]) }
  if (L.top === 'kurta') { // a long shirt to the knee, slit at the sides, with a patterned hem
    b.lathe([[.262, .4], [.258, .42], [.232, .58], [.212, .74], [.21, .84]], top, skirtW, [w, 1, w * .86], undefined, 24); b.lathe([[.264, .405], [.257, .45]], acc, skirtW, [w * 1.01, 1, w * .87], undefined, 24); b.add(new RoundedBoxGeometry(.05, .3, .012, 1, .005), acc, 'spine', [0, 1.05, .163 * w]); b.add(new THREE.TorusGeometry(.083, .018, 6, 18), acc, 'spine', [0, 1.215, .01], [Math.PI / 2, 0, 0])
  }
  if (L.top === 'saree') { // pleats in front, and the long end over the left shoulder and down the back
    for (let i = 0; i < 5; i++) b.add(new THREE.CapsuleGeometry(.016, .62, 3, 6, 8), tint(top, i % 2 ? .03 : -.02), longW, [(i - 2) * .03, .44, .185 * w - Math.abs(i - 2) * .005], [-.02, 0, 0])
b.sash(.115, top, 1.075, w); b.sash(.016, acc, 1.1, w, -.1)
    b.add(new RoundedBoxGeometry(.19, .72, .035, 2, .015), top, (_x, y) => ['spine', 'hips', 1 - smooth(.6, .95, y)], [.12, .82, -.2 * w], [.06, 0, .06]); b.add(new RoundedBoxGeometry(.2, .1, .04, 1, .012), acc, 'hips', [.14, .48, -.225 * w], [.06, 0, .06])
    b.ball(.012, '#c8432f', 'head', [0, 1.565, .227], 1, undefined, 7)
  }
  // Arms and hands
  const sleeve = L.top === 'saree' ? acc : t === 'vest' ? top : t === 'overalls' ? acc : top, short = L.top === 'saree' || t === 'dress' || (t === 'shirt' && L.top !== 'kurta' && !!(new THREE.Color(top).getHex() & 1))
  for (const [s, arm, fore] of [[1, 'armL', 'foreL'], [-1, 'armR', 'foreR']] as const) {
    const wArm: Weigh = (_x, y) => [arm, fore, 1 - smooth(.87, .98, y)], X = .235 + (w - 1) * .16
    const limb = (r: [number, number][], c: string) => b.add(new THREE.LatheGeometry(r.map(q => new THREE.Vector2(q[0], q[1])), 14), c, wArm, [s * X, .945, 0], [0, 0, s * .07])
    if (short) { limb([[.028, -.24], [.031, -.2], [.042, -.1], [.043, -.05], [.042, -.01], [.046, .04], [.052, .12], [.05, .2]], skin); limb([[.056, .062], [.066, .058], [.068, .08], [.07, .14], [.066, .19], [.045, .225], [0, .235]], sleeve) }
    else limb([[.03, -.222], [.043, -.226], [.045, -.2], [.05, -.1], [.051, -.05], [.052, -.01], [.055, .04], [.063, .12], [.066, .17], [.058, .205], [.035, .228], [0, .235]], sleeve)
    if (!short) b.add(new THREE.CylinderGeometry(.045, .047, .028, 14), tint(sleeve, -.05), fore, [s * (X + .015), .735, 0], [0, 0, s * .07])
    b.ball(.034, skin, fore, [s * (X + .02), .683, .004], [.5, 1.15, 1.1]); for (let i = 0; i < 4; i++) b.add(new THREE.CapsuleGeometry(.0092, [.04, .05, .046, .032][i], 2, 6), skin, fore, [s * (X + .019), .628 + [.004, 0, .002, .009][i], .03 - i * .0185], [.05, 0, s * -.12]); b.add(new THREE.CapsuleGeometry(.0105, .034, 2, 6), skin, fore, [s * (X + .008), .676, .042], [-.5, 0, s * -.1])
  }
  // Head: a little wider at the cheeks, narrower at the chin
  const head = new THREE.SphereGeometry(.235, 26, 20), hp = head.attributes.position
  for (let i = 0; i < hp.count; i++) { const y = hp.getY(i) / .235, k = y < 0 ? 1 - .3 * y * y : 1 - .05 * y, z = hp.getZ(i); hp.setXYZ(i, hp.getX(i) * k * L.face, hp.getY(i) * 1.06, z * (z > 0 ? .96 : 1.02)) }
  head.computeVertexNormals(); b.add(head, skin, 'head', [0, 1.475, 0], undefined, 1, .08)
  for (const s of [-1, 1]) {
    b.ball(.05, skin, 'head', [s * .23 * L.face, 1.465, -.005], [.5, 1.1, .85]); const ex = s * .083, z = .203, r = .026 * L.eyeSize
    b.ball(r, '#efe8dd', 'eyes', [ex, 1.5, z], [1.4, .82, .5]); b.ball(r * 1.12, tint(skin, -.03), 'head', [ex, 1.5 + r * .52, z - .002], [1.42, .56, .56]); b.ball(r * .64, L.eyes, 'eyes', [ex, 1.5, z + r * .36], [1, 1, .4]); b.ball(r * .36, '#17120f', 'eyes', [ex, 1.5, z + r * .54], [1, 1.1, .4], undefined, 10); b.ball(r * .17, '#ffffff', 'eyes', [ex + r * .24, 1.5 + r * .34, z + r * .66], 1, undefined, 6)
    b.add(new THREE.CapsuleGeometry(.0105, .052, 3, 8), L.hair === 'bald' ? '#4a3024' : tint(hair, -.07), 'brows', [ex, 1.566, .203], [0, s * .32, Math.PI / 2 + s * L.brow])
    if (L.freckles) for (let i = 0; i < 4; i++) b.ball(.0065, tint(skin, -.17), 'head', [s * (.07 + i * .02), 1.44 + (i % 2) * .018, .211 - i * .006], 1, undefined, 5)
    if (L.glasses) { b.add(new THREE.TorusGeometry(.058, .0085, 6, 22), '#3a3230', 'head', [ex, 1.5, .238]); b.add(new RoundedBoxGeometry(.008, .012, .22, 1, .003), '#3a3230', 'head', [s * .165, 1.51, .13], [0, s * .32, 0]) }
  }
  if (L.glasses) b.add(new THREE.CylinderGeometry(.007, .007, .055, 6), '#3a3230', 'head', [0, 1.505, .242], [0, 0, Math.PI / 2])
  b.ball(.033, tint(skin, -.025), 'head', [0, 1.448, .222], [.82 * L.nose, .8, .9 * L.nose]); b.add(new THREE.CapsuleGeometry(.017, .07, 3, 8), skin, 'head', [0, 1.488, .216], [-.2, 0, 0]); const lip = (k: number) => new THREE.Color(skin).lerp(new THREE.Color('#8a3a38'), k).getStyle(); b.ball(.03, lip(.62), 'mouth', [0, 1.368, .197], [1.75, .26, .5]); b.ball(.026, lip(.45), 'mouth', [0, 1.356, .2], [1.6, .32, .5])
  // Hair
  const cap = (r: number, cut: number, p: V3 = [0, 1.492, -.014], s: V3 = [1.04 * L.face, 1.08, 1.05], rot: V3 = [-.3, 0, 0]) => b.add(new THREE.SphereGeometry(r, 24, 14, 0, Math.PI * 2, 0, cut), hair, 'head', p, rot, s, .2)
  const h = L.hair, brim = L.hat !== 'none'
  if (h !== 'bald') {
    cap(brim ? .234 : .242, 1.52)
    if (!brim && h === 'short') for (let i = 0; i < 5; i++) b.ball(.068, hair, 'head', [-.12 + i * .06, 1.665 - Math.abs(i - 2) * .012, .1], [1, .6, 1.2], [.5, 0, 0])
    if (!brim && h === 'sidepart') { b.ball(.13, hair, 'head', [.075, 1.66, .075], [1.3, .55, 1.05], [.25, 0, -.3]); b.ball(.09, hair, 'head', [-.12, 1.64, .07], [1, .6, 1.1], [.3, 0, .4]) }
    if (h === 'bob' || h === 'long' || h === 'wavy') { const len = h === 'bob' ? .2 : .36; b.add(new THREE.CapsuleGeometry(.15, len, 6, 16), hair, 'head', [0, 1.45 - len / 2.6, -.115], undefined, [1.38, 1, .72], .28); for (const s of [-1, 1]) b.add(new THREE.CapsuleGeometry(.05, len * .8, 5, 10), hair, 'head', [s * .218, 1.48 - len / 2.4, .02], [0, 0, s * .05], [.8, 1, 1.25]); if (!brim) b.ball(.12, hair, 'head', [.05, 1.665, .09], [1.45, .5, .95], [.35, 0, -.15]); if (h === 'wavy') for (let i = 0; i < 9; i++) b.ball(.07, hair, 'head', [-.2 + i * .05, 1.13 + Math.sin(i * 2) * .03, -.13 - Math.sin(i / 8 * Math.PI) * .06]) }
    if (h === 'bun' || (h === 'topknot' && !brim)) { b.ball(.1, hair, 'head', h === 'bun' ? [0, 1.62, -.21] : [0, 1.775, -.03]); b.add(new THREE.TorusGeometry(.06, .017, 6, 14), acc, 'head', h === 'bun' ? [0, 1.605, -.155] : [0, 1.72, -.025], h === 'bun' ? [.4, 0, 0] : [Math.PI / 2, 0, 0]); if (!brim) b.ball(.1, hair, 'head', [.04, 1.66, .085], [1.6, .5, .9], [.35, 0, 0]) }
    if (h === 'ponytail') { b.add(new THREE.CapsuleGeometry(.062, .27, 5, 12), hair, 'head', [0, 1.4, -.285], [.25, 0, 0]); b.ball(.055, acc, 'head', [0, 1.57, -.235]); if (!brim) b.ball(.1, hair, 'head', [.04, 1.66, .085], [1.6, .5, .9], [.35, 0, 0]) }
    if (h === 'braids') for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) b.ball(.052 - i * .004, hair, 'head', [s * (.21 + i * .008), 1.4 - i * .07, -.01 + i * .012]); b.ball(.03, acc, 'head', [s * .245, 1.06, .04]) }
    if (h === 'curly' || h === 'afro') { const R = h === 'afro' ? .115 : .078, n = h === 'afro' ? 34 : 30; for (let i = 0; i < n; i++) { const y = 1 - (i / (n - 1)) * 1.08, a = i * 2.4, q = Math.sqrt(Math.max(0, 1 - y * y)), x = Math.cos(a) * q, z = Math.sin(a) * q; if (z > .5 && y < .55) continue; if (brim && y > .3) continue; b.ball(R, hair, 'head', [x * .235, 1.5 + y * .22, z * .225 - .02], 1, undefined, 8) } }
  }
  if (L.beard === 'full') { b.add(new THREE.SphereGeometry(.2, 20, 12, 0, Math.PI * 2, Math.PI * .56, Math.PI * .44), hair, 'head', [0, 1.45, .038], [-.12, 0, 0], [1.02, 1.12, 1]); b.ball(.1, hair, 'head', [0, 1.27, .12], [1.1, .95, .75]) }
  if (L.beard === 'full' || L.beard === 'moustache') for (const s of [-1, 1]) b.ball(.04, hair, 'head', [s * .036, 1.398, .216], [1.25, .5, .55], [0, 0, s * -.35])
  if (L.beard === 'stubble') b.add(new THREE.SphereGeometry(.203, 20, 10, 0, Math.PI * 2, Math.PI * .6, Math.PI * .4), new THREE.Color(skin).lerp(new THREE.Color(hair), .3).getStyle(), 'head', [0, 1.452, .02], [-.12, 0, 0], [1.02, 1.09, 1])
  // Hats
  const H = (pts: [number, number][], c: string, y = 1.6, s: V3 = [1, 1, 1], rot: V3 = [-.1, 0, 0]) => b.add(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), 26), c, 'head', [0, y, -.012], rot, s)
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
  if (x === 'backpack') { b.add(new RoundedBoxGeometry(.3, .36, .17, 2, .06), extraC, 'spine', [0, 1, -.24 * w]); b.add(new RoundedBoxGeometry(.22, .13, .06, 1, .025), tint(extraC, -.09), 'spine', [0, .92, -.335 * w]); for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(.13, .017, 6, 14, Math.PI), tint(extraC, -.12), 'spine', [s * .12, 1.04, .03], [0, -Math.PI / 2, 0], [1.42, 1.05, 1]) }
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
    B_.eyes.scale.y = this.blink < 0 ? .08 : low ? .8 : 1; const m = o.speaking ? .8 + 2.1 * Math.abs(sin(t * 11) * sin(t * 6.3)) : 1
    B_.mouth.scale.set(this.go('mw', GLAD.has(o.mood) ? 1.3 : low ? .8 : 1, dt), this.go('mo', m, dt, 24), 1); B_.brows.position.y = JOINT.brows[1] - JOINT.head[1] + this.go('brow', o.mood === 'angry' ? -.01 : o.mood === 'curious' || o.speaking ? .007 : 0, dt)
  }
  dispose() { this.hold(''); this.mesh.geometry.dispose(); this.mesh.skeleton.dispose() }
}
