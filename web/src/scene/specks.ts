import * as THREE from 'three'
import { uTime } from './geo'
import { stage, uLight } from './light'

// Everything small that floats, falls or glows, in one draw call. Each speck knows where and when it began; the graphics chip works out where it is now, so nothing is moved here. Three parts lie behind each other in the same lists: specks that come again and again at a place (leaves under trees, smoke of kitchens, insects round a lamp), those that are always around the viewer (dust in the sun, spray in the rain), and single puffs behind an engine or over a pan.
/** What a speck is. Below 10: a puff of that tone. 10 to 19: the same, again and again. */
export const SPECK = { steam: 0, smoke: 1, dust: 2, spray: 3, hearth: 4, incense: 5, powder: 6, /** From a house that burns: black, high, and seen from afar. */ blaze: 7, /** The red powder of Ganpati. */ gulal: 8, mote: 20, leaf: 21, insect: 22, spark: 23, petal: 24, confetti: 25, veil: 26 } as const
/** A place that gives off specks: which, how many on high quality, where (metres of the map), how wide. */
export type Air = { k: number; n: number; x: number; y: number; z: number; r: number }
const VERTEX = `attribute vec4 aP, aV, aL; uniform float uTime, uTall, uDay, uWet; uniform vec3 uMid, uSun, uGlow; uniform mat4 uNear; uniform highp sampler2DShadow tNear; uniform float uShaft; varying vec4 vC; varying vec4 vS;
  float h(float n) { return fract(sin(n * 91.7) * 437.58); }
  void main() {
    float kind = aL.w, again = step(9.5, kind) * step(kind, 19.5), tone = kind - 10. * again, life = max(aV.w, .01), run = (uTime - aP.w) / life, turn_ = 0., q = run; vec3 at = aP.xyz; vec3 c = vec3(1.); float a = 0., size = aL.x, add = 0., shape = 0.;
    if (kind < 19.5) { // a puff: pushed out, slowed by the air, taken along by the wind
      vec3 v = aV.xyz; float n = 0.; if (again > .5) { n = floor(run); q = run - n; float s = aP.w + n * 1.7; at += vec3(h(s) - .5, 0., h(s + 1.) - .5) * aL.y * .5; v += (vec3(h(s + 2.), h(s + 3.), h(s + 4.)) - .5) * vec3(.2, .22, .2); }
      float t = q * life, d = (1. - exp(-.9 * t)) / .9; if (q >= 0. && q < 1.) { at += vec3((v.x - .2) * d + .2 * t, v.y * t, v.z * d); size += aL.y * q; a = aL.z * min(1., q * 7.) * (1. - q); }
      c = tone < .5 ? vec3(.93, .93, .94) : tone < 1.5 ? vec3(.36, .35, .37) : tone < 2.5 ? vec3(.7, .6, .46) : tone < 3.5 ? vec3(.86, .9, .94) : tone < 4.5 ? vec3(.58, .6, .64) : tone < 5.5 ? vec3(.8, .83, .9) : tone > 7.5 ? mix(vec3(.93, .16, .38), vec3(.98, .3, .2), h(aP.w * 3.1)) : tone > 6.5 ? mix(vec3(.11, .1, .1), vec3(.3, .29, .29), q) : .55 + .45 * cos(6.2832 * (h(aP.w * 3.1) + vec3(0., .33, .67))); c *= uDay;
    } else if (kind < 20.5) { // dust: a box of it goes along with the viewer; it shows where the sun strikes it, most against the light
      vec3 box = vec3(30., 11., 30.); at = aP.xyz * box + vec3(.16, .03 * sin(uTime * .3 + aP.w), .07) * uTime + .3 * sin(vec3(.31, .23, .27) * uTime + aP.www * vec3(1., 2., 3.)); at = mod(at - uMid + box * .5, box) - box * .5 + uMid; at.y = max(at.y, .1);
      vec3 w = (modelMatrix * vec4(at, 1.)).xyz, s = (uNear * vec4(w, 1.)).xyz; float lit = uShaft > .5 && all(lessThan(abs(s - .5), vec3(.49))) ? texture(tNear, vec3(s.xy, s.z - .001)) : 0., on = dot(normalize(w - cameraPosition), uSun); a = lit * (.025 + .8 * pow(max(on, 0.), 4.)) * (.5 + .5 * sin(uTime * (1. + aV.x) + aP.w * 9.)); c = uGlow; add = 1.; vec3 e = abs(at - uMid) / box * 2.; a *= 1. - smoothstep(.6, 1., max(e.x, e.z));
    } else if (kind < 21.5) { // a leaf comes loose, rocks down and lies a while
      float n = floor(run), s = aP.w + n * 3.3, fall = min(1., (run - n) * 1.35), t = fall * life * .74; q = run - n; at += vec3(h(s) - .5, 0., h(s + 1.) - .5) * aL.y; at.y = mix(at.y * (.75 + .3 * h(s + 2.)), .07, fall); float sw = (1. - step(1., fall)); at.xz += vec2(sin(t * 2.1 + s), cos(t * 1.7 + s)) * .45 * fall + vec2(.9, .3) * fall * fall * (.4 + h(s + 5.)); turn_ = sin(t * 2.1 + s) * 1.3 + s; shape = 1.; a = step(h(s + 7.), .55) * smoothstep(0., .04, q) * smoothstep(1., .93, q) * .95; c = mix(mix(vec3(.42, .46, .16), vec3(.62, .5, .16), h(s + 3.)), vec3(.46, .3, .14), step(.7, h(s + 4.))) * uDay * (.75 + .4 * abs(cos(t * 3. + s))); vS.w = mix(.35 + .65 * abs(cos(t * 3. + s)), .55, fall);
    } else if (kind < 22.5) { // insects round a lamp
      float t = uTime * (1.1 + aV.x * 1.6) + aP.w * 7.; at += vec3(sin(t * 1.9 + 2. * sin(t * .7)), .55 * sin(t * 2.7 + 1.) - .25, cos(t * 2.3 + 1.6 * sin(t * .9))) * (.25 + aL.y * aV.y); a = .75 * (.6 + .4 * sin(t * 23.)); c = vec3(1.5, 1.15, .7); add = 1.;
    } else if (kind < 23.5) { // a fountain of sparks
      float n = floor(run), s = aP.w + n * 2.3, w = h(s) * 6.283, up = 3.2 + 3.4 * h(s + 1.), out_ = .25 + 1.1 * h(s + 2.); q = run - n; float t = q * life; at += vec3(cos(w) * out_ * t, up * t - 3.6 * t * t, sin(w) * out_ * t); at.y = max(at.y, .06); a = (1. - q) * (1. - .4 * sin(uTime * 40. + s)); c = mix(vec3(3.4, 2.4, 1.1), vec3(2.6, .8, .2), q); add = 1.; a *= step(.22, fract(uTime * .031 + floor(aP.x) * .37)); // it burns down, and the next one is lit
    } else if (kind < 25.5) { // petals and paper
      float n = floor(run), s = aP.w + n * 2.9; q = run - n; float t = q * life; at += vec3(h(s) - .5, 0., h(s + 1.) - .5) * aL.y * 2.; at.y = max(.09, at.y * (1. - q * 1.15)); at.xz += vec2(sin(t * 2.6 + s), cos(t * 2.2 + s)) * .3; turn_ = t * 2.4 * (h(s + 2.) - .5) + s; shape = kind < 24.5 ? 1. : 2.; vS.w = .3 + .7 * abs(cos(t * 4. + s)); a = smoothstep(1., .92, q); float k = h(s + 3.); c = (kind < 24.5 ? k < .55 ? vec3(.95, .5, .08) : k < .8 ? vec3(.97, .76, .14) : vec3(.72, .1, .16) : .55 + .4 * cos(6.2832 * (k + vec3(0., .33, .67)))) * (uDay * .6 + .4) * (.7 + .5 * abs(cos(t * 4. + s)));
    } else { // rain beaten to fine spray, driven low over the ground
      vec3 box = vec3(46., 1., 46.); at = aP.xyz * box + vec3(1.9, 0., .7) * uTime * (.7 + .6 * aV.x); at.xz = mod(at.xz - uMid.xz + box.xz * .5, box.xz) - box.xz * .5 + uMid.xz; at.y = size * .47 + aP.y * .5; vec2 e = abs(at.xz - uMid.xz) / 23.; /* it hangs just over the ground: no hard edge where it would cut in */ a = uWet * .075 * (.5 + .5 * sin(uTime * (.8 + aV.y) + aP.w * 9.)) * (1. - smoothstep(.55, 1., max(e.x, e.y))); c = vec3(.86, .9, .94) * uDay;
    }
    if (a < .004) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
    vec4 p = modelViewMatrix * vec4(at, 1.); float px = size * uTall * projectionMatrix[1][1] * .5 / max(.5, -p.z), thin_ = clamp(px / 1.4, .0, 1.); a *= thin_ * (kind > 19.5 && kind < 20.5 ? 1. : smoothstep(.6, 3., -p.z)) * (1. - smoothstep(kind > 16.5 && kind < 17.5 ? 500. : 70., kind > 16.5 && kind < 17.5 ? 760. : 118., -p.z)); vC = vec4(c * a, a * (1. - add)); vS.xyz = vec3(shape, cos(turn_), sin(turn_)); gl_Position = projectionMatrix * p; gl_PointSize = clamp(px, 1.4, 220.);
  }`
const FRAGMENT = `varying vec4 vC; varying vec4 vS;
  void main() { vec2 p = gl_PointCoord * 2. - 1.; float m; if (vS.x < .5) { float d = min(1., dot(p, p)); m = (1. - d) * (1. - d); } else { p = mat2(vS.y, vS.z, -vS.z, vS.y) * p; p.y /= max(vS.w, .15); m = vS.x < 1.5 ? step(length(vec2(p.x * 1.05, p.y * 1.9 + .3 * p.x * p.x)), .95) : step(max(abs(p.x) * 1.3, abs(p.y) * 1.8), .9); } if (m < .01) discard; gl_FragColor = vC * m;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
const SIZE = { high: [520, 900, 2600], medium: [340, 40, 200], low: [150, 0, 0] } as const
export class Specks {
  o: THREE.Points; mat: THREE.ShaderMaterial; base = new THREE.Vector3(1e9, 0, 0); private p: THREE.BufferAttribute; private v: THREE.BufferAttribute; private l: THREE.BufferAttribute; private at = 0; private from = 1e9; private to = -1; private last = -1e9; private around = -1; private loops = 0; private puffs: number; private box: number; private room: number; private born: Float32Array
  constructor(private level: 'low' | 'medium' | 'high') {
    [this.puffs, this.box, this.room] = SIZE[level]; const n = this.puffs + this.box + this.room, g = new THREE.BufferGeometry(), put = (k: string) => { const a = new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a }; this.p = put('aP'); this.v = put('aV'); this.l = put('aL'); g.setAttribute('position', this.p); this.born = new Float32Array(this.puffs).fill(-1e9)
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTime, uTall: { value: 800 }, uDay: { value: 1 }, uWet: { value: 0 }, uMid: { value: new THREE.Vector3() }, uSun: { value: stage.dir }, uGlow: { value: new THREE.Color() }, uNear: { value: new THREE.Matrix4() }, tNear: { value: null }, uShaft: { value: 0 } }, vertexShader: VERTEX, fragmentShader: FRAGMENT })
    this.o = new THREE.Points(g, this.mat); this.o.frustumCulled = false; this.o.renderOrder = 5; for (let i = 0; i < this.puffs; i++) this.v.setW(i, .01); for (let i = 0; i < this.puffs; i++) this.p.setW(i, -1e9)
  }
  /** One puff, in metres of the map. */
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, grow: number, a: number, tone: number) {
    const i = this.at, t = uTime.value; if (this.born[i] > t) return; this.at = (i + 1) % this.puffs; this.born[i] = t + life; this.last = Math.max(this.last, t + life); this.p.setXYZW(i, x - this.base.x, y, z - this.base.z, t); this.v.setXYZW(i, vx, vy, vz, life); this.l.setXYZW(i, size, grow, a, tone); this.from = Math.min(this.from, i); this.to = Math.max(this.to, i)
  }
  /** Sets the places that give off specks anew. */
  places(list: Air[]) {
    if (!this.room) return; const few = this.level === 'high' ? 1 : .12, o = this.puffs + this.box, r = Math.random; let i = 0
    for (const a of list) { const c = Math.max(1, Math.round(a.n * (a.k === SPECK.blaze ? Math.max(few, .5) : few))); for (let j = 0; j < c && i < this.room; j++, i++) { const e = o + i, k = a.k, x = a.x - this.base.x, z = a.z - this.base.z, b = r() * 60
      if (k === SPECK.leaf) { this.p.setXYZW(e, x, a.y, z, b); this.v.setXYZW(e, 0, 0, 0, 8 + r() * 7); this.l.setXYZW(e, .12 + r() * .08, a.r * 2, 1, k) } else if (k === SPECK.insect) { this.p.setXYZW(e, x, a.y, z, b); this.v.setXYZW(e, r(), r(), 0, 1); this.l.setXYZW(e, .035, a.r, 1, k) }
      else if (k === SPECK.spark) { this.p.setXYZW(e, x, a.y, z, b); this.v.setXYZW(e, 0, 0, 0, .9 + r() * .5); this.l.setXYZW(e, .06, 0, 1, k) } else if (k === SPECK.petal || k === SPECK.confetti) { this.p.setXYZW(e, x, a.y, z, b); this.v.setXYZW(e, 0, 0, 0, 5 + r() * 4); this.l.setXYZW(e, .09 + r() * .05, a.r, 1, k) }
      else if (k === SPECK.blaze) { this.p.setXYZW(e, x, a.y, z, b); this.v.setXYZW(e, 1.5, 2.6 + r() * .9, .5, 13 + r() * 5); this.l.setXYZW(e, 1.3 + r(), 8 + r() * 5, .5, k + 10) }
      else { const fine = k === SPECK.incense, big = k === SPECK.hearth || k === SPECK.powder || k === SPECK.gulal; this.p.setXYZW(e, x, a.y, z, b); this.v.setXYZW(e, .1, fine ? .32 : big ? .75 : .55, .04, fine ? 4 + r() * 2 : big ? 6 + r() * 4 : 2 + r()); this.l.setXYZW(e, fine ? .05 : a.r * .5, fine ? .42 : a.r * 2, fine ? .16 : k === SPECK.powder || k === SPECK.gulal ? .3 : k === SPECK.hearth ? .11 : .2, k + 10) } } }
    this.loops = i; for (const a of [this.p, this.v, this.l]) { a.addUpdateRange(o * 4, i * 4); a.needsUpdate = true }
  }
  /** What is always around the viewer: 0 nothing, 1 dust, 2 spray. */
  private fill(kind: number) { if (kind === this.around || !this.box) return; this.around = kind; const o = this.puffs, r = Math.random; for (let i = 0; i < this.box; i++) { const e = o + i; this.p.setXYZW(e, r(), r(), r(), r() * 60); this.v.setXYZW(e, r(), r(), r(), 1); this.l.setXYZW(e, kind === 2 ? 1.1 + r() * 1.5 : .011 + r() * .012, 0, 1, kind === 2 ? SPECK.veil : SPECK.mote) } for (const a of [this.p, this.v, this.l]) { a.addUpdateRange(o * 4, this.box * 4); a.needsUpdate = true } }
  /** x, z: where the viewer looks at. True when the zero point has moved and the places must be set again. */
  update(cam: THREE.Camera, x: number, z: number, tall: number, night: number, wet: number): boolean {
    const b = this.base, u = this.mat.uniforms; let moved = false; if (Math.hypot(x - b.x, z - b.z) > 700) { b.set(Math.round(x / 100) * 100, 0, Math.round(z / 100) * 100); this.o.position.copy(b); this.born.fill(-1e9); this.last = -1e9; for (let i = 0; i < this.puffs; i++) this.p.setW(i, -1e9); this.from = 0; this.to = this.puffs - 1; moved = true }
    const sun = stage.sun, map = sun?.shadow.map?.depthTexture, high = this.level === 'high', air = wet > .1 ? 2 : high && night < .5 && uLight.uSoft.value.x > 0 && map ? 1 : 0; if (air) this.fill(air)
    u.uTall.value = tall; u.uDay.value = 1 - night * .68; u.uWet.value = wet; u.uShaft.value = air === 1 ? 1 : 0; u.tNear.value = map ?? null; if (sun) u.uNear.value.copy(sun.shadow.matrix); u.uGlow.value.copy(stage.glow).multiplyScalar(.5)
    const c = cam.position, k = Math.min(1, 11 / Math.max(1, Math.hypot(x - c.x, z - c.z))); u.uMid.value.set(c.x + (x - c.x) * k - b.x, Math.max(4, c.y), c.z + (z - c.z) * k - b.z)
    if (this.to >= this.from) { for (const a of [this.p, this.v, this.l]) { a.addUpdateRange(this.from * 4, (this.to - this.from + 1) * 4); a.needsUpdate = true } this.from = 1e9; this.to = -1 }
    // Only the parts that hold something are drawn.
    const live = this.last > uTime.value, start = live ? 0 : air && c.y < 40 ? this.puffs : this.puffs + this.box, end = this.loops ? this.puffs + this.box + this.loops : air && c.y < 40 ? this.puffs + this.box : live ? this.puffs : 0; this.o.visible = end > start; this.o.geometry.setDrawRange(start, Math.max(0, end - start)); return moved
  }
  dispose() { this.o.geometry.dispose(); this.mat.dispose() }
}
