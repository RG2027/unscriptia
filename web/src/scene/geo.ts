import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { share } from './light'
import { seeded } from './luck'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type V3 = [number, number, number]
type Place = { p?: V3; r?: V3; s?: V3 | number }

export { seeded }

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color()
export function place(g: THREE.BufferGeometry, { p = [0, 0, 0], r = [0, 0, 0], s = 1 }: Place) {
  const k: V3 = typeof s === 'number' ? [s, s, s] : s
  return g.applyMatrix4(m4.compose(new THREE.Vector3(...p), q.setFromEuler(e.set(...r)), new THREE.Vector3(...k)))
}

/** All figures were first drawn with large heads. This gives any point of them the measures of a grown-up: a small head, long legs, narrow shoulders. */
export const NECK = 1.24, TALL = 1.16, SLIM = .84
const HX = .4, HY = .5, HZ = .455
export function adult(p: V3, head: boolean): V3 { return head ? [p[0] * HX, NECK * TALL + .012 + (p[1] - NECK) * HY, p[2] * HZ] : [p[0] * SLIM, p[1] * TALL, p[2] * SLIM] }
/** `trunk`: the part belongs to the upper body, which is wider at the shoulders than a turned shape can be. */
export function grownUp(g: THREE.BufferGeometry, head: boolean, trunk = false) {
  const p = g.attributes.position, n = g.attributes.normal, s = head ? [HX, HY, HZ] : [SLIM, TALL, SLIM]
  if (trunk) for (let i = 0; i < p.count; i++) { const y = p.getY(i), up = Math.min(1, Math.max(0, (y - .95) / .17)), off = Math.min(1, Math.max(0, (y - 1.17) / .065)); p.setX(i, p.getX(i) * (1 + .2 * up * up * (3 - 2 * up) * (1 - off))) }
  for (let i = 0; i < p.count; i++) { p.setXYZ(i, ...adult([p.getX(i), p.getY(i), p.getZ(i)], head)); const x = n.getX(i) / s[0], y = n.getY(i) / s[1], z = n.getZ(i) / s[2], l = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / l, y / l, z / l) }
}
const CUBE = (() => { const g = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(); return { p: g.attributes.position.array, n: g.attributes.normal.array } })(), tone = new THREE.Color(), inks = new Map<string, THREE.Color>(), ink = (s: string) => { let k = inks.get(s); if (!k) inks.set(s, k = new THREE.Color(s)); return k }
/** Colours that are bare or zinc-coated metal in a kit that says `metal`: roofs of platforms, masts, rails, lamp posts. The mark travels in the blue and is read back in solidMat. */
const METAL = new Set(['#8b959a', '#8f979b', '#b4babd', '#7f9aa8', '#a3aba8', '#6f8f9b', '#9aa79a', '#b8c2c6', '#8fa5a8', '#5b6468', '#7fa3b8', '#b5bcbf', '#8a9aa0', '#5d656b', '#8a8f92', '#6b7478', '#9aa3a6'])
const at4 = new THREE.Vector3(), one4 = new THREE.Vector3(1, 1, 1), place4 = (p: V3, r?: V3) => m4.compose(at4.set(...p), q.setFromEuler(r ? e.set(...r) : e.set(0, 0, 0)), one4)
/** Collects many small painted parts and turns them into one mesh, so a whole street is one draw call. */
export class Parts {
  solid: THREE.BufferGeometry[] = []; glow: THREE.BufferGeometry[] = []; leaf: THREE.BufferGeometry[] = []
  /** Lamp heads and the size of the light pool under them. */
  lamps: { p: V3; size: number; bare?: boolean }[] = []
  /** The colour of what is painted in the tone of each vehicle. All else keeps its own: chrome, glass, tyres, number plates. The mark travels in the colour and is read back in lacquerMat. */
  coat = ''
  private rnd: () => number
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()]
  constructor(seed = 1, /** Metal parts shine: only for what is painted with solidMat. */ private metal = false) { this.rnd = seeded(seed) }

  /** Everything added inside fn is moved and turned together. */
  at(p: V3, turn: number, fn: () => void, s = 1) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(s, s, s))))
    fn(); this.stack.pop()
  }
  add(g: THREE.BufferGeometry, color: string, pl: Place = {}, to: 'solid' | 'glow' | 'leaf' = 'solid', shade = .22) {
    let geo = g.index ? g.toNonIndexed() : g
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k)
    geo.computeBoundingBox()
    const { min, max } = geo.boundingBox!, pos = geo.attributes.position, col = new Float32Array(pos.count * 3)
    // Paint: a small change of tone for each part, and darker towards its foot, like hand-rubbed paint.
    c.set(color); const j = (this.rnd() - .5) * .07; c.offsetHSL((this.rnd() - .5) * .012, 0, j * .6)
    for (let i = 0; i < pos.count; i++) {
      const k = to === 'glow' ? 1 : 1 - shade * (1 - (pos.getY(i) - min.y) / (max.y - min.y || 1))
      col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k
    }
    if (this.metal && to === 'solid' && METAL.has(color)) for (let i = 2; i < col.length; i += 3) col[i] += 4
    if (this.coat && color !== this.coat && to === 'solid') for (let i = 0; i < col.length; i += 3) col[i] += 20
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    place(geo, pl)
    if (this.stack.length > 1) geo.applyMatrix4(this.stack[this.stack.length - 1])
    this[to].push(geo)
  }
  /** Everything painted inside fn stands in floodlight after dark: a landmark. The mark travels in the colour and is read back in solidMat. */
  flood(fn: () => void, /** 8: the bright white light of a stadium. */ mark = 4) {
    const n = this.solid.length; fn(); for (const g of this.solid.slice(n)) { const a = g.attributes.color.array as Float32Array; for (let i = 0; i < a.length; i++) a[i] += mark }
  }
  /** A flat painted strip on the ground. */
  paint(x0: number, x1: number, z0: number, z1: number, color: string, y = .05) {
    const pos: number[] = [], col: number[] = [], nor: number[] = []; c.set(color); for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) { pos.push(x, y, z); col.push(c.r, c.g, c.b); nor.push(0, 1, 0) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); this.solid.push(g)
  }
  /** Light on the ground from many small lights or a big window: a pool without a lamp head. */
  pool(p: V3, size: number) { this.lamp(p, size, true) }
  /** A lamp: a pool of light on the ground and a halo at its head. */
  lamp(p: V3, size = 7, bare = false) {
    const v = new THREE.Vector3(...p).applyMatrix4(this.stack[this.stack.length - 1])
    this.lamps.push({ p: [v.x, v.y, v.z], size, bare })
  }
  box(w: number, h: number, d: number, color: string, p: V3, r?: V3, round = .05, to?: 'solid' | 'glow') {
    this.add(round ? new RoundedBoxGeometry(w, h, d, 1, Math.min(round, w / 2.1, h / 2.1, d / 2.1)) : new THREE.BoxGeometry(w, h, d), color, { p, r }, to)
  }
  /** A plain sharp box: 12 triangles, for the thousands of small parts on big buildings. */
  slab(w: number, h: number, d: number, color: string, p: V3, r?: V3, to?: 'solid' | 'glow') {
    // The same as add(), without the detours: a station has thousands of them.
    const pos = new Float32Array(108), nor = new Float32Array(108), col = new Float32Array(108), shade = to === 'glow' ? 0 : .22, m = place4(p, r); tone.copy(ink(color)); const j = (this.rnd() - .5) * .07; tone.offsetHSL((this.rnd() - .5) * .012, 0, j * .6); if (this.stack.length > 1) m.premultiply(this.stack[this.stack.length - 1]); const e = m.elements, size = Math.hypot(e[0], e[1], e[2]), mark = this.metal && !to && METAL.has(color) ? 4 : 0, own = this.coat && to !== 'glow' && color !== this.coat ? 20 : 0
    for (let i = 0; i < 108; i += 3) {
      const x = CUBE.p[i] * w, y = CUBE.p[i + 1] * h, z = CUBE.p[i + 2] * d, a = CUBE.n[i], b = CUBE.n[i + 1], c = CUBE.n[i + 2], k = 1 - shade * (.5 - CUBE.p[i + 1])
      pos[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; nor[i] = (e[0] * a + e[4] * b + e[8] * c) / size; nor[i + 1] = (e[1] * a + e[5] * b + e[9] * c) / size; nor[i + 2] = (e[2] * a + e[6] * b + e[10] * c) / size; col[i] = tone.r * k + own; col[i + 1] = tone.g * k; col[i + 2] = tone.b * k + mark
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); this[to ?? 'solid'].push(g)
  }
  /** A body seen from the side: points of (length, height), as wide as `w`, with soft edges. */
  hull(pts: [number, number][], w: number, color: string, soft = .05, to?: 'solid' | 'glow') {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(q => new THREE.Vector2(q[0], q[1]))), { depth: w - soft * 2, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: 2, bevelOffset: -soft, steps: 1 }); g.translate(0, 0, -(w / 2 - soft)); g.rotateY(-Math.PI / 2); this.add(g, color, {}, to)
  }
  cyl(top: number, bottom: number, h: number, color: string, p: V3, r?: V3, seg = 12) { this.add(new THREE.CylinderGeometry(top, bottom, h, seg), color, { p, r }) }
  /** As glow, a ball is a bulb or lantern: it keeps its colour by day, while flat panes turn into glass. */
  ball(rad: number, color: string, p: V3, s?: V3, to?: 'solid' | 'glow' | 'leaf', seg = 10) {
    if (to === 'glow' && rad > .15) seg = Math.max(seg, 14) // lamp globes are looked at: keep them round
    this.add(new THREE.SphereGeometry(rad, seg, Math.ceil(seg * .7)), color, { p, s }, to)
    if (to === 'glow') { const a = this.glow[this.glow.length - 1].attributes.color.array as Float32Array; for (let i = 0; i < a.length; i++) a[i] += 4 }  // read back in glowMat
  }
  /** A lit clock face. It is no window: by day it stays the colour it was painted. */
  dial(rad: number, color: string, p: V3) { this.add(new THREE.CircleGeometry(rad, 28), color, { p }, 'glow'); const a = this.glow[this.glow.length - 1].attributes.color.array as Float32Array; for (let i = 0; i < a.length; i++) a[i] += 4 }
  puff(rad: number, color: string, p: V3, s?: V3) {
    // A soft clump: smooth shape, with normals pushed around so light breaks up like leaves.
    const g = new THREE.IcosahedronGeometry(rad, 3), a = g.attributes.position, nor = g.attributes.normal, o = this.rnd() * 9
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i) / rad, y = a.getY(i) / rad, z = a.getZ(i) / rad, n = 1 + .1 * Math.sin(x * 5 + o) * Math.cos(z * 4.3 + o) + .06 * Math.sin(y * 7 + o) + .05 * Math.sin(x * 13 + z * 11 + o) * Math.sin(y * 12 + o)
      a.setXYZ(i, x * n * rad, y * n * rad, z * n * rad)
      const u = x + .34 * Math.sin(y * 13 + z * 9 + o), v = y + .3 * Math.sin(x * 14 + z * 12 + o), w = z + .34 * Math.sin(x * 11 + y * 12 + o), l = Math.hypot(u, v, w); nor.setXYZ(i, u / l, v / l, w / l)
    }
    this.add(g, color, { p, s }, 'leaf', .42)
    // Loose leaves on the outside, so the edge of a crown is never a smooth line.
    const n = Math.round(70 * Math.min(1.6, rad * rad + .25)), L = .15 + rad * .07, pts: number[] = [], nrm: number[] = [], up = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + .5) / n, a = i * 2.39996 + this.rnd(), q = Math.sqrt(1 - y * y); up.set(Math.cos(a) * q, y, Math.sin(a) * q)
      const r = rad * (1 + this.rnd() * .13), cx = up.x * r, cy = up.y * r, cz = up.z * r; t1.set(this.rnd() - .5, this.rnd() - .5, this.rnd() - .5).normalize(); t2.crossVectors(t1, up).normalize().multiplyScalar(L * .5); t1.addScaledVector(up, .35).normalize().multiplyScalar(L)
      const A = [cx - t1.x, cy - t1.y, cz - t1.z], B = [cx + t2.x, cy + t2.y, cz + t2.z], C = [cx + t1.x, cy + t1.y, cz + t1.z], D = [cx - t2.x, cy - t2.y, cz - t2.z]
      pts.push(...A, ...B, ...C, ...A, ...C, ...D); for (let k = 0; k < 6; k++) nrm.push(up.x, up.y + .25, up.z)
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); lg.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); c.set(color).offsetHSL(.012, .05, .055); this.add(lg, '#' + c.getHexString(), { p, s }, 'leaf', .4)
  }
  /** Small extras with their own luck, so that adding them changes nothing else that was painted by chance. */
  aside(seed: number, fn: () => void) { const was = this.rnd; this.rnd = seeded(seed); fn(); this.rnd = was }
  pick<T>(list: T[]) { return list[Math.floor(this.rnd() * list.length)] }
  rand(a = 0, b = 1) { return a + this.rnd() * (b - a) }
  merged(kind: 'solid' | 'glow' | 'leaf') { return this[kind].length ? mergeGeometries(this[kind]) : null }
  /** The same, cut into cells along the coast, so that what is out of view or out of the sun's reach costs nothing. */
  private done: Partial<Record<'solid' | 'glow' | 'leaf', THREE.BufferGeometry[]>> = {}
  cells(kind: 'solid' | 'glow' | 'leaf', size = 40) { return this.done[kind] ??= [...this.cellsOf(kind, size)].filter(g => !!g) }
  /** The cells one after the other, with a stop (null) after every few hundred parts: the caller may go on in the next frame. */
  *cellsOf(kind: 'solid' | 'glow' | 'leaf', size = 40): Generator<THREE.BufferGeometry | null> {
    const by = new Map<number, THREE.BufferGeometry[]>(), all = this[kind]; this[kind] = [] // the small parts are not needed any more: this frees most of the memory of an area
    for (let i = 0; i < all.length; i++) { const g = all[i]; g.computeBoundingBox(); const b = g.boundingBox!, n = b.max.x - b.min.x > size * 1.5 ? 1e6 : Math.floor((b.min.x + b.max.x) / 2 / size), l = by.get(n); if (l) l.push(g); else by.set(n, [g]); if (i % 500 === 499) yield null }
    for (const l of by.values()) {
      const n = l.reduce((s, g) => s + g.attributes.position.count, 0) * 3, out = new THREE.BufferGeometry(), to = (['position', 'normal', 'color'] as const).map(k => { const a = new Float32Array(n); out.setAttribute(k, new THREE.BufferAttribute(a, 3)); return [k, a] as const })
      for (let i = 0, at = 0; i < l.length; i++) { for (const [k, a] of to) a.set(l[i].attributes[k].array as Float32Array, at); at += l[i].attributes.position.count * 3; if (i % 500 === 499) yield null }
      yield out
    }
  }
}

/** Shared time for all shaders. */
export const uTime = { value: 0 }
/** The wind where people are: how far it pushes loose cloth, in metres along x and z of the city, how much of it comes in gusts, and 1 while cloth moves at all. */
export const uWind = { value: new THREE.Vector4(0, 0, 0, 0) }

export const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, metalness: 0 })
export const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, emissive: '#ffffff', emissiveIntensity: 0 })
/** The point and the side of a part as they were made: ribs of metal sheets need all of it, the other levels only the heights. */
const LIES = `
#ifdef SHADOWMAP_TYPE_BASIC
varying vec3 vAt, vLie;
#define HIGH_ vAt.y
#define UP_ vLie.y
#else
varying vec2 vLow;
#define HIGH_ vLow.x
#define UP_ vLow.y
#endif\n`
// Floodlit paint: lamps at the foot, so the light is strongest low down and on walls, and weakest on roofs.
solidMat.onBeforeCompile = s => {
  share(s); s.uniforms.uNight = uNight
  s.vertexShader = LIES + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef SHADOWMAP_TYPE_BASIC
    vAt = position; vLie = normal;
    #else
    vLow = vec2(position.y, normal.y);
    #endif`)
  s.fragmentShader = LIES + 'uniform float uNight, uWet; vec3 gRib = vec3(0.);\n' + s.fragmentShader
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef SHADOWMAP_TYPE_BASIC\n if (gRib != vec3(0.)) normal = normalize(normal + (viewMatrix * vec4(gRib, 0.)).xyz);\n#endif').replace('#include <color_fragment>', `float stage = step(7., vColor.r), flood = step(3., vColor.r) - stage; vec3 paint = vColor.rgb - flood * 4. - stage * 8.; float steel = step(3., paint.b), wet_ = uWet * step(.6, UP_); paint.b -= steel * 4.;
      #ifdef SHADOWMAP_TYPE_BASIC
      vec3 step_ = fwidth(vAt); if (steel > .5 && vLie.y > .7) { vec2 down = vLie.xz / max(length(vLie.xz), .02), side = length(vLie.xz) > .02 ? vec2(-down.y, down.x) : vec2(1., 0.); float a = dot(vAt.xz, side), w = max(step_.x, step_.z), rib = sin(a * 41.9), near = 1. - smoothstep(.02, .07, w), sheet = fract(sin(floor(a / 1.05) * 12.99) * 43758.5), run = .5 + .5 * sin(a * 9. + 2. * sin(a * 2.3)) * sin(dot(vAt.xz, down) * .9 + a * .7); // ribbed sheets, side by side, rain has washed streaks down them
        gRib = vec3(side.x, 0., side.y) * rib * .5 * near; paint *= (1.05 + .22 * sheet) * (.86 + .2 * run) * (1. - .18 * near * (.5 - .5 * rib)); paint = mix(paint, vec3(.36, .24, .16), .5 * smoothstep(.86, 1., sheet * run + .12)); }
      if (stage > .5 && vLie.y > .9 && paint.g > paint.r * 1.15 && paint.g > paint.b * 1.3) { vec2 g = vAt.xz; float w = max(step_.x, step_.z), a = fract(sin(dot(floor(g * 38.), vec2(12.99, 78.2))) * 43758.5), b = fract(sin(dot(floor(g * vec2(9., 61.)), vec2(39.3, 11.1))) * 27183.), big = sin(g.x * 1.3 + sin(g.y * .9)) * sin(g.y * 1.1 + 2. * sin(g.x * .5)); paint *= 1. + .05 * big + (.34 * (a - .5) + .24 * (b - .5)) * (1. - smoothstep(.006, .03, w)); } // blades of mown grass, close by
      #endif
      diffuseColor.rgb *= paint * (1. - .3 * wet_);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, .36, steel), .2, wet_ * .8);').replace('#include <metalnessmap_fragment>', `float metalnessFactor = 0.;
      #ifdef USE_ENVMAP
      metalnessFactor = steel * .5;
      #endif`)
    .replace('#include <emissivemap_fragment>', `if (stage > .5) totalEmissiveRadiance += paint * vec3(.96, 1., 1.02) * uNight * (.62 + .3 * max(0., (vec4(normal, 0.) * viewMatrix).y));
      if (flood > .5) { vec3 up = (vec4(normal, 0.) * viewMatrix).xyz;
      totalEmissiveRadiance += paint * vec3(1., .8, .52) * uNight * mix(.62, .26, smoothstep(1., 46., HIGH_)) * (.45 + .55 * clamp(dot(up, vec3(.5, -.4, .77)), 0., 1.)) * (1. - .6 * max(up.y, 0.)); }`)
}
/** Vehicles: lacquer and glass that mirror the sky, but dull rubber. */
export const lacquerMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4, metalness: 0 })
// The coarse shapes of vehicles have their panes in the paint, marked by a colour above 8: dark glass by day, lamplight after dark.
lacquerMat.onBeforeCompile = s => { share(s); s.uniforms.uNight = uNight; s.vertexShader = 'varying float vPane, vOwn;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vPane = step(8., color.b); if (vPane > .5) vColor.rgb = color.rgb - 10.; vOwn = step(15., color.r); if (vOwn > .5) vColor.rgb = color.rgb - vec3(20., 0., 0.);')
  s.fragmentShader = 'uniform float uNight, uWet; varying float vPane, vOwn;\n' + s.fragmentShader.replace('#include <color_fragment>', `float pane = step(.5, vPane); vec3 paint = vColor.rgb; if (vOwn > .5) diffuseColor.rgb = paint; else diffuseColor.rgb *= mix(paint, mix(vec3(.2, .3, .36), paint, .06 + .94 * uNight), pane);`)
  .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += paint * pane * uNight * 1.3;').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  float dim = dot(diffuseColor.rgb, vec3(.33)); roughnessFactor = dim < .021 ? .85 : distance(diffuseColor.rgb, vec3(.047, .085, .11)) < .05 ? .07 : roughness;
  #ifdef USE_ENVMAP
  if (roughnessFactor == roughness) roughnessFactor = .24 - .1 * uWet; // lacquer over the paint
  #endif`) }
/** 0 by day, 1 at night: panes are cool glass by day and lamplight after dark. */
export const uNight = { value: 0 }
/** The same for shop fronts and lamps close by: 0 as well while the power is gone where one stands. */
export const uLamps = { value: 0 }
/** Where the power is gone: the middle and how far it reaches. r is 0 when there is light everywhere. */
export const gone = { x: 0, z: 0, r: 0 }
/** How dark it is outside, also for those who stand in a room: what they see through its windows. */
export const uDark = { value: 0 }
// By day a pane is dark glass that mirrors the sky, more so at a flat angle. After dark it is lamplight, never quite even, like a real room.
glowMat.onBeforeCompile = s => {
  share(s); s.uniforms.uNight = uNight
  s.vertexShader = 'varying vec3 vPane;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPane = position;')
  s.fragmentShader = `uniform float uNight; varying vec3 vPane;
    float soft(vec3 p) { return .5 + .5 * sin(p.x * 1.9 + sin(p.y * 1.3) * 1.4) * sin(p.y * 2.3 + p.z * 1.7 + 1.); }\n` + s.fragmentShader
    .replace('#include <color_fragment>', `vec3 tint = vColor.rgb; float bulb = step(3., tint.r); tint -= bulb * 4.;
      vec3 eye = normalize(vViewPosition), side = normalize(vNormal); float flat_ = 1. - abs(dot(eye, side)); vec3 back = (vec4(reflect(-eye, side), 0.) * viewMatrix).xyz;
      float streak = smoothstep(.42, .5, fract((vPane.x + vPane.z) * .21 + vPane.y * .16)) * smoothstep(.72, .62, fract((vPane.x + vPane.z) * .21 + vPane.y * .16));
      vec3 glass = mix(mix(vec3(.07, .13, .17), tint, .06), vec3(.34, .5, .6), clamp(.16 + smoothstep(-.1, .7, back.y) * .5 + flat_ * flat_ * .5, 0., 1.)) + streak * .05;
      diffuseColor.rgb *= mix(mix(glass, tint, bulb), tint, uNight);`)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= tint * (1. - (1. - bulb) * .3 * soft(vPane));').replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      #ifdef USE_ENVMAP
      roughnessFactor = mix(.08, roughness, bulb);
      #endif`)
}
/** What makes cloth, skin and hair look different close by: small heights that bend the light, not the shape. `vKind.x` tells them apart; `vKind.y` is the weave of cloth (0 plain, 1 knitted, 2 silk, 3 denim) or counts the strands of hair (see Body.mat in character.ts). */
const FOLDS = `{ vec3 r = vRest; float far = vViewPosition.z, tall = 0.;
  if (vKind.x < .5) { float cloth = 1. - smoothstep(6., 18., far), a = atan(r.x, r.z);
    if (cloth > 0.) {
      vec3 p = r * vec3(10., 5.5, 10.); p += .55 * sin(p.yzx * 1.6 + vec3(.3, 1.7, 4.)); p += .3 * sin(p.zxy * 2.9 + 2.);
      float ridge = 1. - abs(sin(p.x + p.y * .8 + sin(p.z * 1.3) * .8)), run = 1. - abs(sin(p.y * 2.1 - p.x * .7 + sin(p.z * 1.7 + p.x) * 1.1));
      float arm = smoothstep(.19, .27, abs(r.x)) * smoothstep(.8, .95, r.y), bend = exp(-pow((r.y - 1.02) * 9., 2.)) + exp(-pow((r.y - .475) * 9., 2.)) + exp(-pow((r.y - .1) * 14., 2.)) + arm * .5;
      tall = cloth * (.0055 * smoothstep(.1, 1., ridge) + .0045 * smoothstep(.15, 1., run) * (.2 + min(bend, 1.2)) + .0012 * sin(p.x * 2.3 + p.z * 1.9)) * (vKind.y > .5 && vKind.y < 1.5 ? .45 : 1.);
      if (vKind.y > .5 && vKind.y < 1.5) tall += .0011 * sin(a * 150.) * (1. - smoothstep(.4, 1.4, fwidth(r.x * 900.) + fwidth(r.z * 900.))); } }
  else if (vKind.x > 1.5 && vKind.x < 2.5) tall = .0011 * strands(vKind.y) * (1. - smoothstep(3., 9., far));
  else if (vKind.x > 2.5 && vKind.x < 3.5) tall = .0022 * curls(r) * (1. - smoothstep(3., 9., far));
  if (tall != 0.) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), R1 = cross(py, normal), R2 = cross(normal, px); float det = dot(px, R1); vec3 g = sign(det) * (dFdx(tall) * R1 + dFdy(tall) * R2); normal = normalize(abs(det) * normal - g + 1e-9 * normal); } }`
const FUZZ = `uniform float uNight, uFill; varying vec3 vRest; varying vec2 vKind;
  float dice(float n) { return fract(sin(n * 91.7) * 437.58); }
  float thread(float x) { float i = floor(x), t = x - i; t = t * t * (3. - 2. * t); return mix(dice(i), dice(i + 1.), t) * (1. - smoothstep(.5, 1.6, fwidth(x))); }
  float strands(float s) { return .5 * thread(s * 260. + 400.) + .35 * thread(s * 700. + 900.) + .2 * thread(s * 1500. + 2000.); }
  float curls(vec3 p) { return sin(p.x * 330. + sin(p.y * 210.) * 2.) * sin(p.y * 350. + sin(p.z * 190.) * 2.) * sin(p.z * 310. + sin(p.x * 230.) * 2.); }\n`
const TONE = `#include <color_fragment>
  if (vKind.x < .5) { vec2 q = vec2(atan(vRest.x, vRest.z) * .16, vRest.y) * 2400.; float near = 1. - smoothstep(.8, 2.4, max(fwidth(q.x), fwidth(q.y))); diffuseColor.rgb *= 1. - .1 * near * (.5 + .5 * sin(q.x) * sin(q.y));
    if (vKind.y > 2.5) diffuseColor.rgb *= .9 + .2 * sin(vRest.x * 21. + sin(vRest.y * 13.) * 2.) * sin(vRest.y * 9. + vRest.z * 17.) + .1 * smoothstep(.09, .0, abs(vRest.y - .68)); }
  else if (vKind.x > 1.5 && vKind.x < 2.5) diffuseColor.rgb *= .72 + .62 * strands(vKind.y);
  else if (vKind.x > 2.5 && vKind.x < 3.5) diffuseColor.rgb *= .95 + .35 * curls(vRest);`
// Skin lets a little red light through where the shadow begins; cloth catches light at its edge.
const GLOW = `#include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
  if (vKind.x > .5 && vKind.x < 1.5) { float d = dot(normal, directionalLights[0].direction); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(.085, .026, .012) * smoothstep(-.4, .02, d) * (1. - smoothstep(.05, .5, d)); }
  #endif
  if (vKind.x < .5) { float rim = 1. - max(0., dot(normal, normalize(vViewPosition))); reflectedLight.indirectDiffuse *= 1. + .35 * rim * rim * rim; }`
/** Cloth that hangs free swings with its wearer and in the wind. How loose a spot is stands behind the comma of its weave (Body.loose in character.ts); where the cloth wants to be is the place of the last bone (Figure.swing). No simulation: one push for everybody, and small waves that run down to the hem. */
const LOOSE = `#include <begin_vertex>
  vRest = position; vKind = vec2(kind.x, kind.x < .5 ? floor(kind.y + .001) : kind.y);
  #ifdef USE_SKINNING
  float free_ = kind.x < .5 ? fract(kind.y + .001) - .001 : 0.;
  if (free_ > .01 && uWind.w > .5) {
    vec3 push = (bindMatrixInverse * getBoneMatrix(14.) * vec4(0., 0., 0., 1.)).xyz; float far_ = length(push); vec2 away = position.xz / max(length(position.xz), .02); float wave = sin(uTime * 5.2 - position.y * 9. + position.x * 7. + position.z * 5.) + .5 * sin(uTime * 8.3 - position.y * 15. - position.x * 11.);
    push.xz -= away * min(0., dot(push.xz, away)) * .92; // never into the body: there it slides along
    transformed += push * free_; transformed.xz += away * (wave + 1.2) * free_ * (.003 + .06 * min(far_, .3)); transformed.y += far_ * far_ * free_ * .9;
  }
  #endif`
/** People keep a soft warm light of their own after dark, as if the photographer brought a lamp. It costs no real light. */
const lit = (k: number) => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }), uFill = { value: k }
  m.onBeforeCompile = s => {
    share(s); s.uniforms.uNight = uNight; s.uniforms.uFill = uFill; s.uniforms.uTime = uTime; s.uniforms.uWind = uWind; s.vertexShader = 'attribute vec2 kind; varying vec3 vRest; varying vec2 vKind; uniform float uTime; uniform vec4 uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', LOOSE)
    s.fragmentShader = FUZZ + s.fragmentShader.replace('#include <color_fragment>', TONE).replace('#include <normal_fragment_maps>', FOLDS).replace('#include <lights_fragment_end>', GLOW)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vKind.x < .5 ? (vKind.y > 1.5 && vKind.y < 2.5 ? .55 : .92) : vKind.x < 1.5 ? .56 : vKind.x < 2.5 ? .5 : vKind.x < 3.5 ? .75 : .34;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vec3(1., .85, .7) * uNight * uFill * (.35 + .65 * max(0., dot(normal, normalize(vViewPosition))));')
  }; return m
}
export const personMat = lit(.16), chosenMat = lit(.36)
/** For the shadow of a person: loose cloth moves in it as it does on its wearer. */
export const personShade = new THREE.MeshDepthMaterial()
personShade.onBeforeCompile = s => { s.uniforms.uTime = uTime; s.uniforms.uWind = uWind; s.vertexShader = 'attribute vec2 kind; varying vec3 vRest; varying vec2 vKind; uniform float uTime; uniform vec4 uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', LOOSE + '\n  transformed += normal * .03 * ( 1. - smoothstep( .3, .6, position.y ) ); // thin legs fall between the dots of the shadow map, and the shadow would begin beside the feet') }
export const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide })
leafMat.onBeforeCompile = s => {
  share(s); s.uniforms.uTime = uTime
  s.vertexShader = 'uniform float uTime; varying vec3 vLeaf;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    vLeaf = position; float sway = clamp(position.y * .12, 0., .6);
    transformed.x += sin(uTime * 1.1 + position.x * .35 + position.z * .2) * .09 * sway + sin(uTime * 3.7 + position.y * 3.) * .012 * sway;
    transformed.z += cos(uTime * .9 + position.x * .3) * .07 * sway;`)
  // Both sides of a leaf are lit from outside, and leaves close to the camera dissolve instead of hiding people.
  s.fragmentShader = 'varying vec3 vLeaf; float bit(vec3 p) { return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.72))) * 43758.54); }\n' + s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
    .replace('#include <color_fragment>', '#include <color_fragment>\n { float far = smoothstep(.08, .5, length(fwidth(vLeaf))), a = bit(vLeaf * 7. + sin(vLeaf.zxy * 9.) * .8), b = bit(vLeaf * 2.6 + sin(vLeaf.yzx * 4.) * .7); diffuseColor.rgb *= mix(.5 + .55 * a, .77, far) * (.72 + .5 * b) * vec3(.92 + .16 * b, 1., .9); }') // light and dark leaves
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
    { float near = smoothstep(5., 11., length(vViewPosition)); vec2 q = floor(mod(gl_FragCoord.xy, 4.)); float d = fract(52.98 * fract(dot(q + .5, vec2(.0671, .5837)))); if (near < .999 && d > near) discard; }`)
}

/** Paper-cut sign lettering. */
export function signTexture(text: string, bg: string, ink: string, w = 512, h = 128) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h
  const g = cv.getContext('2d')!
  g.fillStyle = bg; g.fillRect(0, 0, w, h)
  g.strokeStyle = ink; g.globalAlpha = .55; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20); g.globalAlpha = 1
  let size = h * .5
  do { g.font = `${size}px "Young Serif", Georgia, serif`; size -= 2 } while (g.measureText(text).width > w - 54 && size > 12)
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2)
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}

let spotMap: THREE.CanvasTexture | null = null
/** A pool of warm light. One copy for the whole page. */
export const spot = () => spotMap ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, 'rgba(255,196,110,.95)'); r.addColorStop(.4, 'rgba(255,176,90,.38)'); r.addColorStop(1, 'rgba(255,160,80,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c) })()
let coneMap: THREE.CanvasTexture | null = null
/** The light of two headlights on the road, seen from above: bright near the car (the lower edge), wider and weaker ahead, and nothing left at the borders. One copy for the whole page. */
export const cone = () => coneMap ??= (() => { const c = document.createElement('canvas'), W = 64, H = 128; c.width = W; c.height = H; const g = c.getContext('2d')!, im = g.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = (x + .5) / W * 2 - 1, v = 1 - (y + .5) / H, w = .2 + .3 * v, lamp = (o: number) => Math.exp(-(((u - o) / w) ** 2)), a = .62 * (lamp(-.26) + lamp(.26)) * Math.min(1, v / .1) * (1 - v) ** 1.4 * Math.min(1, (1 - Math.abs(u)) / .35) ** 2; im.data.set([255, 224, 166, Math.round(Math.min(1, a) * 235)], (y * W + x) * 4) } g.putImageData(im, 0, 0); return new THREE.CanvasTexture(c) })()
