import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { bend } from './bend'

export type V3 = [number, number, number]
type Place = { p?: V3; r?: V3; s?: V3 | number }

/** A steady random number for things that should look the same for everybody. */
export function seeded(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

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
/** Collects many small painted parts and turns them into one mesh, so a whole street is one draw call. */
export class Parts {
  solid: THREE.BufferGeometry[] = []; glow: THREE.BufferGeometry[] = []; leaf: THREE.BufferGeometry[] = []
  /** Lamp heads and the size of the light pool under them. */
  lamps: { p: V3; size: number; bare?: boolean }[] = []
  private rnd: () => number
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()]
  /** With an origin, everything placed at the top level follows the curve of the coast. */
  constructor(seed = 1, private ox?: number) { this.rnd = seeded(seed) }
  private bent(p: V3) { const b = bend(p[0] + this.ox!, p[2]); return new THREE.Matrix4().makeRotationY(b.turn).setPosition(b.x, p[1], b.z).multiply(new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2])) }

  /** Everything added inside fn is moved and turned together. */
  at(p: V3, turn: number, fn: () => void, s = 1) {
    const top = this.stack.length === 1 && this.ox !== undefined ? this.bent(p) : this.stack[this.stack.length - 1]
    this.stack.push(top.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(s, s, s))))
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
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
    place(geo, pl)
    if (this.stack.length > 1) geo.applyMatrix4(this.stack[this.stack.length - 1])
    else if (this.ox !== undefined) geo.applyMatrix4(this.bent(pl.p ?? [0, 0, 0]))
    this[to].push(geo)
  }
  /** Everything painted inside fn stands in floodlight after dark: a landmark. The mark travels in the colour and is read back in solidMat. */
  flood(fn: () => void) {
    const n = this.solid.length; fn(); for (const g of this.solid.slice(n)) { const a = g.attributes.color.array as Float32Array; for (let i = 0; i < a.length; i++) a[i] += 4 }
  }
  /** A flat painted strip on the ground that follows the curve. */
  paint(x0: number, x1: number, z0: number, z1: number, color: string, y = .05) {
    const n = Math.max(1, Math.ceil(Math.abs(x1 - x0) / 5)), pos: number[] = [], col: number[] = [], nor: number[] = []; c.set(color)
    for (let i = 0; i < n; i++) {
      const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n
      for (const [x, z] of [[a, z0], [a, z1], [b, z1], [a, z0], [b, z1], [b, z0]]) { const o = this.ox ?? 0, q = this.ox === undefined ? { x, z } : bend(x + o, z); pos.push(q.x, y, q.z); col.push(c.r, c.g, c.b); nor.push(0, 1, 0) }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); this.solid.push(g)
  }
  /** Light on the ground from many small lights or a big window: a pool without a lamp head. */
  pool(p: V3, size: number) { this.lamp(p, size, true) }
  /** A lamp: a pool of light on the ground and a halo at its head. */
  lamp(p: V3, size = 7, bare = false) {
    const v = new THREE.Vector3(...p); if (this.stack.length > 1) v.applyMatrix4(this.stack[this.stack.length - 1]); else if (this.ox !== undefined) v.applyMatrix4(this.bent(p))
    this.lamps.push({ p: [v.x, v.y, v.z], size, bare })
  }
  box(w: number, h: number, d: number, color: string, p: V3, r?: V3, round = .05, to?: 'solid' | 'glow') {
    this.add(round ? new RoundedBoxGeometry(w, h, d, 1, Math.min(round, w / 2.1, h / 2.1, d / 2.1)) : new THREE.BoxGeometry(w, h, d), color, { p, r }, to)
  }
  /** A plain sharp box: 12 triangles, for the thousands of small parts on big buildings. */
  slab(w: number, h: number, d: number, color: string, p: V3, r?: V3, to?: 'solid' | 'glow') { this.add(new THREE.BoxGeometry(w, h, d), color, { p, r }, to) }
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
  cells(kind: 'solid' | 'glow' | 'leaf', size = 40) {
    const was = this.done[kind]; if (was) return was
    const by = new Map<number, THREE.BufferGeometry[]>()
    for (const g of this[kind]) { g.computeBoundingBox(); const b = g.boundingBox!, wide = b.max.x - b.min.x > size * 1.5, n = wide ? 1e6 : Math.floor((b.min.x + b.max.x) / 2 / size); by.set(n, [...(by.get(n) ?? []), g]) }
    this[kind] = [] // the small parts are not needed any more: this frees most of the memory of an area
    return this.done[kind] = [...by.values()].map(l => mergeGeometries(l)!)
  }
}

/** Shared time for all shaders. */
export const uTime = { value: 0 }

export const solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, metalness: 0 })
export const glowMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, emissive: '#ffffff', emissiveIntensity: 0 })
// Floodlit paint: lamps at the foot, so the light is strongest low down and on walls, and weakest on roofs.
solidMat.onBeforeCompile = s => {
  s.uniforms.uNight = uNight
  s.vertexShader = 'varying float vHigh;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHigh = position.y;')
  s.fragmentShader = 'uniform float uNight; varying float vHigh;\n' + s.fragmentShader
    .replace('#include <color_fragment>', 'float flood = step(3., vColor.r); vec3 paint = vColor.rgb - flood * 4.; diffuseColor.rgb *= paint;')
    .replace('#include <emissivemap_fragment>', `if (flood > .5) { vec3 up = (vec4(normal, 0.) * viewMatrix).xyz;
      totalEmissiveRadiance += paint * vec3(1., .8, .52) * uNight * mix(.62, .26, smoothstep(1., 46., vHigh)) * (.45 + .55 * clamp(dot(up, vec3(.5, -.4, .77)), 0., 1.)) * (1. - .6 * max(up.y, 0.)); }`)
}
/** Vehicles: lacquer and glass that mirror the sky, but dull rubber. */
export const lacquerMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4, metalness: 0 })
lacquerMat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  float dim = dot(diffuseColor.rgb, vec3(.33)); roughnessFactor = dim < .021 ? .85 : distance(diffuseColor.rgb, vec3(.047, .085, .11)) < .05 ? .07 : roughness;`) }
/** 0 by day, 1 at night: panes are cool glass by day and lamplight after dark. */
export const uNight = { value: 0 }
// By day a pane is dark glass that mirrors the sky, more so at a flat angle. After dark it is lamplight, never quite even, like a real room.
glowMat.onBeforeCompile = s => {
  s.uniforms.uNight = uNight
  s.vertexShader = 'varying vec3 vPane;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPane = position;')
  s.fragmentShader = `uniform float uNight; varying vec3 vPane;
    float soft(vec3 p) { return .5 + .5 * sin(p.x * 1.9 + sin(p.y * 1.3) * 1.4) * sin(p.y * 2.3 + p.z * 1.7 + 1.); }\n` + s.fragmentShader
    .replace('#include <color_fragment>', `vec3 tint = vColor.rgb; float bulb = step(3., tint.r); tint -= bulb * 4.;
      vec3 eye = normalize(vViewPosition), side = normalize(vNormal); float flat_ = 1. - abs(dot(eye, side)); vec3 back = (vec4(reflect(-eye, side), 0.) * viewMatrix).xyz;
      float streak = smoothstep(.42, .5, fract((vPane.x + vPane.z) * .21 + vPane.y * .16)) * smoothstep(.72, .62, fract((vPane.x + vPane.z) * .21 + vPane.y * .16));
      vec3 glass = mix(mix(vec3(.07, .13, .17), tint, .06), vec3(.34, .5, .6), clamp(.16 + smoothstep(-.1, .7, back.y) * .5 + flat_ * flat_ * .5, 0., 1.)) + streak * .05;
      diffuseColor.rgb *= mix(mix(glass, tint, bulb), tint, uNight);`)
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= tint * (1. - (1. - bulb) * .3 * soft(vPane));')
}
/** What makes cloth, skin and hair look different close by: small heights that bend the light, not the shape. `vKind.x` tells them apart, `vKind.y` counts the strands of hair (see Body.mat in character.ts). */
const FOLDS = `{ vec3 r = vRest; float far = vViewPosition.z, tall = 0.;
  if (vKind.x < .5) { float cloth = (1. - smoothstep(1.36, 1.42, r.y)) * smoothstep(.1, .16, r.y) * (1. - smoothstep(5., 14., far));
    if (cloth > 0.) { float a = atan(r.x, r.z), waist = exp(-pow((r.y - .92) * 5., 2.)); tall = cloth * (.0035 * sin(a * 9. + sin(r.y * 8.) * 1.5) * (1. - .6 * smoothstep(.9, 1.2, r.y)) + .003 * waist * sin(r.y * 62. + a * 3.) + .0022 * sin(r.y * 31. + r.x * 40. + sin(a * 5.) * 2.)); } }
  else if (vKind.x > 1.5 && vKind.x < 2.5) tall = .0011 * strands(vKind.y) * (1. - smoothstep(3., 9., far));
  else if (vKind.x > 2.5 && vKind.x < 3.5) tall = .0022 * curls(r) * (1. - smoothstep(3., 9., far));
  if (tall != 0.) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), R1 = cross(py, normal), R2 = cross(normal, px); float det = dot(px, R1); vec3 g = sign(det) * (dFdx(tall) * R1 + dFdy(tall) * R2); normal = normalize(abs(det) * normal - g + 1e-9 * normal); } }`
const FUZZ = `uniform float uNight, uFill; varying vec3 vRest; varying vec2 vKind;
  float dice(float n) { return fract(sin(n * 91.7) * 437.58); }
  float thread(float x) { float i = floor(x), t = x - i; t = t * t * (3. - 2. * t); return mix(dice(i), dice(i + 1.), t) * (1. - smoothstep(.5, 1.6, fwidth(x))); }
  float strands(float s) { return .5 * thread(s * 260. + 400.) + .35 * thread(s * 700. + 900.) + .2 * thread(s * 1500. + 2000.); }
  float curls(vec3 p) { return sin(p.x * 330. + sin(p.y * 210.) * 2.) * sin(p.y * 350. + sin(p.z * 190.) * 2.) * sin(p.z * 310. + sin(p.x * 230.) * 2.); }\n`
const TONE = `#include <color_fragment>
  if (vKind.x < .5) { vec2 q = vec2(atan(vRest.x, vRest.z) * .16, vRest.y) * 2400.; float near = 1. - smoothstep(.8, 2.4, max(fwidth(q.x), fwidth(q.y))); diffuseColor.rgb *= 1. - .1 * near * (.5 + .5 * sin(q.x) * sin(q.y)); }
  else if (vKind.x > 1.5 && vKind.x < 2.5) diffuseColor.rgb *= .72 + .62 * strands(vKind.y);
  else if (vKind.x > 2.5 && vKind.x < 3.5) diffuseColor.rgb *= .95 + .35 * curls(vRest);`
// Skin lets a little red light through where the shadow begins; cloth catches light at its edge.
const GLOW = `#include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
  if (vKind.x > .5 && vKind.x < 1.5) { float d = dot(normal, directionalLights[0].direction); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(.085, .026, .012) * smoothstep(-.4, .02, d) * (1. - smoothstep(.05, .5, d)); }
  #endif
  if (vKind.x < .5) { float rim = 1. - max(0., dot(normal, normalize(vViewPosition))); reflectedLight.indirectDiffuse *= 1. + .35 * rim * rim * rim; }`
/** People keep a soft warm light of their own after dark, as if the photographer brought a lamp. It costs no real light. */
const lit = (k: number) => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .86, metalness: 0 }), uFill = { value: k }
  m.onBeforeCompile = s => {
    s.uniforms.uNight = uNight; s.uniforms.uFill = uFill; s.vertexShader = 'attribute vec2 kind; varying vec3 vRest; varying vec2 vKind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = position; vKind = kind;')
    s.fragmentShader = FUZZ + s.fragmentShader.replace('#include <color_fragment>', TONE).replace('#include <normal_fragment_maps>', FOLDS).replace('#include <lights_fragment_end>', GLOW)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vKind.x < .5 ? .92 : vKind.x < 1.5 ? .56 : vKind.x < 2.5 ? .5 : vKind.x < 3.5 ? .75 : .34;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vec3(1., .85, .7) * uNight * uFill * (.35 + .65 * max(0., dot(normal, normalize(vViewPosition))));')
  }; return m
}
export const personMat = lit(.16), chosenMat = lit(.36)
export const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide })
leafMat.onBeforeCompile = s => {
  s.uniforms.uTime = uTime
  s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    float sway = clamp(position.y * .12, 0., .6);
    transformed.x += sin(uTime * 1.1 + position.x * .35 + position.z * .2) * .09 * sway + sin(uTime * 3.7 + position.y * 3.) * .012 * sway;
    transformed.z += cos(uTime * .9 + position.x * .3) * .07 * sway;`)
  // Both sides of a leaf are lit from outside, and leaves close to the camera dissolve instead of hiding people.
  s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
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

/** Painted ground: cobbles, grass and planks drawn once in the browser. */
export type Ground = 'cobble' | 'grass' | 'gravel' | 'path' | 'road' | 'sand' | 'tile'
export function groundTexture(kind: Ground) {
  const n = 512, cv = document.createElement('canvas'); cv.width = cv.height = n
  const g = cv.getContext('2d')!, r = seeded(kind.length * 77)
  if (kind === 'grass') {
    g.fillStyle = '#8c9f5c'; g.fillRect(0, 0, n, n)
    for (let i = 0; i < 5200; i++) {
      g.strokeStyle = `hsla(${66 + r() * 24},${26 + r() * 18}%,${36 + r() * 22}%,.5)`; g.lineWidth = 1 + r() * 1.6
      const x = r() * n, y = r() * n; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 6, y - 3 - r() * 8); g.stroke()
    }
  } else if (kind === 'gravel') {
    // Broken stone under the rails: small grey and rust-brown chips with a shadow below each.
    g.fillStyle = '#5b514a'; g.fillRect(0, 0, n, n)
    for (let i = 0; i < 5200; i++) {
      const x = r() * n, y = r() * n, R = 4 + r() * 5, a0 = r() * 6, warm = r() < .4, l = 40 + r() * 26
      for (const [d, c] of [[2, 'rgba(38,32,30,.55)'], [0, `hsl(${warm ? 22 : 34},${warm ? 20 : 8}%,${l}%)`]] as const) { g.fillStyle = c; g.beginPath(); for (let k = 0; k < 5; k++) { const q = a0 + k * 1.257, e = R * (.75 + .25 * Math.sin(i + k * 2.3)); g.lineTo(x + Math.cos(q) * e, y + d + Math.sin(q) * e * .8) } g.fill() }
    }
  } else if (kind === 'road' || kind === 'sand') {
    const road = kind === 'road'; g.fillStyle = road ? '#6d6a69' : '#dcc18d'; g.fillRect(0, 0, n, n)
    for (let i = 0; i < 9000; i++) { const l = road ? 34 + r() * 22 : 62 + r() * 20; g.fillStyle = `hsla(${road ? 24 : 36 + r() * 8},${road ? 4 : 42}%,${l}%,.4)`; g.fillRect(r() * n, r() * n, 1 + r() * 2.4, 1 + r() * 2.4) }
    for (let i = 0; i < 16; i++) { const x = r() * n, y = r() * n, R = 30 + r() * 70, d = g.createRadialGradient(x, y, 2, x, y, R); d.addColorStop(0, road ? 'rgba(60,55,58,.16)' : 'rgba(196,160,108,.13)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; for (const a of [-n, 0, n]) for (const b of [-n, 0, n]) { g.setTransform(1, 0, 0, 1, a, b); g.fillRect(x - R, y - R, R * 2, R * 2) } g.setTransform(1, 0, 0, 1, 0, 0) }
  } else if (kind === 'tile') {
    // Promenade paving: warm squares with a darker diamond, laid by hand.
    const m = 8, z = n / m; g.fillStyle = '#b3a189'; g.fillRect(0, 0, n, n)
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const odd = (x + y) % 2; g.fillStyle = `hsl(${30 + r() * 8},${odd ? 22 : 30}%,${(odd ? 66 : 76) + r() * 6}%)`; g.beginPath(); g.roundRect(x * z + 2, y * z + 2, z - 4, z - 4, 5); g.fill(); if (odd) { g.fillStyle = `hsl(14,24%,${50 + r() * 6}%)`; g.beginPath(); g.moveTo(x * z + z / 2, y * z + 14); g.lineTo(x * z + z - 14, y * z + z / 2); g.lineTo(x * z + z / 2, y * z + z - 14); g.lineTo(x * z + 14, y * z + z / 2); g.fill() } }
  } else {
    const path = kind === 'path', rows = path ? 7 : 12, size = n / rows
    g.fillStyle = path ? '#a58c6c' : '#85725f'; g.fillRect(0, 0, n, n)
    for (let y = 0; y < rows; y++) for (let x = -1; x <= rows; x++) {
      const w = size * (.86 + (r() - .5) * .08), h = size * (.84 + (r() - .5) * .08), px = (x + (y % 2) * .5) * size + size * .07, py = y * size + size * .08
      const hue = 26 + r() * 14, l = (path ? 70 : 60) + r() * 11, seedL = `hsl(${hue},${17 + r() * 9}%,`
      for (const dx of [0]) {
        g.fillStyle = seedL + (l - 12) + '%)'; g.beginPath(); g.roundRect(px + dx, py + 2, w, h, size * .27); g.fill()
        g.fillStyle = seedL + l + '%)'; g.beginPath(); g.roundRect(px + dx + 1, py, w - 2, h - 3, size * .25); g.fill()
      }
    }
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8
  return t
}
let spotMap: THREE.CanvasTexture | null = null
/** A pool of warm light. One copy for the whole page. */
export const spot = () => spotMap ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, 'rgba(255,196,110,.95)'); r.addColorStop(.4, 'rgba(255,176,90,.38)'); r.addColorStop(1, 'rgba(255,160,80,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c) })()
let coneMap: THREE.CanvasTexture | null = null
/** The beam of a headlight. One copy for the whole page. */
export const cone = () => coneMap ??= (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 128, 4, 32, 100, 74); r.addColorStop(0, 'rgba(255,226,170,.9)'); r.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 128); return new THREE.CanvasTexture(c) })()
