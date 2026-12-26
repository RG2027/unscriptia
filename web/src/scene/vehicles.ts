import * as THREE from 'three'
import { Parts } from './geo'

const GLASS = '#3f5560', CREAM = '#f3e8d2', DARK = '#26282e'
function wheels(k: Parts, w: number, zs: number[], r = .32) { for (const z of zs) for (const s of [-1, 1]) { k.cyl(r, r, .22, '#25262a', [s * (w / 2 - .06), r, z], [0, 0, Math.PI / 2], 12); k.cyl(r * .5, r * .5, .24, '#b9b4a8', [s * (w / 2 - .05), r, z], [0, 0, Math.PI / 2], 8) } }
function lights(k: Parts, w: number, l: number, y: number) { for (const s of [-1, 1]) { k.ball(.12, '#fff0c8', [s * w * .34, y, l / 2], [1, 1, .4], 'glow', 7); k.slab(.24, .12, .05, '#ff5a3c', [s * w * .36, y, -l / 2 - .01], undefined, 'glow') } }

/** The black and yellow taxi. */
export function taxi() {
  const k = new Parts(1), B = '#23242a', Y = '#f2b632'; k.box(1.66, .52, 3.8, B, [0, .62, 0], undefined, .16); k.box(1.58, .3, 1.1, B, [0, .86, 1.25], [.05, 0, 0], .12); k.box(1.56, .28, .8, B, [0, .86, -1.45], undefined, .12)
  k.box(1.44, .56, 1.9, GLASS, [0, 1.13, -.15], undefined, .1); for (const s of [-1, 1]) for (const z of [-1.04, -.16, .74]) k.slab(.06, .56, .08, Y, [s * .72, 1.13, z]); k.box(1.52, .16, 2, Y, [0, 1.46, -.15], undefined, .07); k.box(.5, .16, .2, '#ffe9a8', [0, 1.62, .1], undefined, .04, 'glow')
  for (const z of [1.93, -1.93]) k.box(1.6, .13, .12, '#c9c6bd', [0, .45, z], undefined, .04); k.slab(.9, .22, .05, '#c9c6bd', [0, .68, 1.91]); k.slab(1.68, .06, 3.3, Y, [0, .72, 0]); for (let i = 0; i < 2; i++) k.box(1.1, .22, .7, ['#8a5f3c', '#2f7f94'][i], [0, 1.65, -.7 + i * -.05], undefined, .06)
  wheels(k, 1.66, [1.2, -1.2]); lights(k, 1.66, 3.86, .72); return k
}
export function car() {
  const k = new Parts(2), W = '#ffffff'; k.box(1.7, .55, 3.7, W, [0, .62, 0], undefined, .2); k.box(1.46, .6, 2, GLASS, [0, 1.12, -.2], undefined, .18); k.box(1.5, .14, 1.7, W, [0, 1.44, -.2], undefined, .07); for (const s of [-1, 1]) k.slab(.05, .5, .09, W, [s * .73, 1.12, -.2]); for (const z of [1.88, -1.88]) k.box(1.6, .14, .12, '#55565c', [0, .43, z], undefined, .04)
  wheels(k, 1.7, [1.15, -1.15]); lights(k, 1.7, 3.8, .7); return k
}
/** The red double-decker bus. */
export function bus() {
  const k = new Parts(3), R = '#c23a2c'; k.box(2.35, 3.7, 8.6, R, [0, 2.2, 0], undefined, .22); k.slab(2.4, .22, 8.5, CREAM, [0, 2.3, 0]); k.box(2.38, .16, 8.4, CREAM, [0, 4.05, 0], undefined, .06)
  for (const y of [1.62, 3.2]) for (const s of [-1, 1]) for (let i = 0; i < 7; i++) if (!(y < 2 && s < 0 && i === 6)) k.slab(.05, .78, .98, i % 3 ? '#ffe0ac' : GLASS, [s * 1.18, y, -3.6 + i * 1.16], undefined, i % 3 ? 'glow' : 'solid')
  for (const y of [1.6, 3.2]) { k.slab(2.05, .95, .05, GLASS, [0, y, 4.31]); k.slab(1.7, .7, .05, GLASS, [0, y, -4.31]) } k.slab(1.6, .3, .06, '#ffd98a', [0, 2.42, 4.33], undefined, 'glow'); k.slab(.05, 1.8, .95, DARK, [-1.18, 1.2, 3.36]); k.box(2.4, .2, .2, '#c9c6bd', [0, .5, 4.3], undefined, .05)
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) if (i % 2) { k.ball(.13, ['#8d5834', '#a2683f'][i % 2], [s * .9, 1.62, -3.4 + i * 1.16], undefined, 'solid', 7) }
  wheels(k, 2.4, [2.7, -2.5], .46); lights(k, 2.3, 8.62, .78); return k
}
export function rickshaw() {
  const k = new Parts(4), Y = '#f2b632'; k.box(1.3, .5, 2.2, '#2f6b4a', [0, .55, -.1], undefined, .14); k.box(1.32, .5, 1.9, Y, [0, 1.62, -.25], undefined, .22); k.box(.7, .7, .3, '#2f6b4a', [0, .85, 1], [-.25, 0, 0], .12); k.slab(1.05, .55, .05, GLASS, [0, 1.42, .92], [-.2, 0, 0]); for (const s of [-1, 1]) for (const z of [-1.1, .75]) k.slab(.05, .9, .05, DARK, [s * .6, 1.1, z]); k.box(1.05, .16, .5, '#4a3a36', [0, .86, -.75], undefined, .05)
  k.ball(.13, '#8d5834', [0, 1.42, .3], [1, 1.1, 1], 'solid', 8); k.box(.4, .5, .25, '#b79a6a', [0, 1.05, .3], undefined, .08); k.cyl(.24, .24, .14, '#25262a', [0, .24, 1.08], [0, 0, Math.PI / 2], 10); wheels(k, 1.3, [-.75], .25); k.ball(.11, '#fff0c8', [0, .86, 1.19], undefined, 'glow', 7); for (const s of [-1, 1]) k.slab(.14, .1, .05, '#ff5a3c', [s * .5, .7, -1.22], undefined, 'glow'); return k
}
export function scooter() {
  const k = new Parts(5); k.box(.34, .3, 1, '#ffffff', [0, .55, -.2], undefined, .12); k.box(.42, .6, .1, '#ffffff', [0, .62, .45], [-.25, 0, 0], .05); k.box(.3, .1, .7, DARK, [0, .75, -.25], undefined, .04); k.slab(.55, .05, .05, DARK, [0, 1.02, .4]); for (const z of [.62, -.6]) k.cyl(.23, .23, .1, '#25262a', [0, .23, z], [0, 0, Math.PI / 2], 10)
  k.box(.36, .52, .24, '#2f7f94', [0, 1.12, -.2], [.1, 0, 0], .1); k.ball(.2, '#e8ae3c', [0, 1.6, -.14], [1, 1.02, 1.05], 'solid', 9); k.slab(.26, .1, .05, DARK, [0, 1.6, .06]); for (const s of [-1, 1]) { k.box(.12, .42, .14, '#33343a', [s * .15, .75, .05], [-1.1, 0, 0], .05); k.box(.09, .4, .1, '#2f7f94', [s * .22, 1.2, .1], [-1, 0, 0], .04) } k.ball(.09, '#fff0c8', [0, .85, .52], undefined, 'glow', 6); k.slab(.12, .08, .04, '#ff5a3c', [0, .6, -.72], undefined, 'glow'); return k
}
/** One coach of the local train: cream and purple, doors always open, people in the doorways. */
export function coach(end: 0 | 1 | -1) {
  const k = new Parts(6 + end), P = '#7a4a78', L = 12.3; k.box(2.7, 2.9, L, CREAM, [0, 2.15, 0], undefined, .14); k.slab(2.76, .62, L - .1, P, [0, 1.25, 0]); k.slab(2.76, .16, L - .1, P, [0, 3.3, 0]); k.box(2.5, .3, L - .2, '#b9b4a8', [0, 3.65, 0], undefined, .12); k.slab(2.4, .5, L - .6, DARK, [0, .55, 0])
  for (const s of [-1, 1]) {
    for (const z of [-3.6, 0, 3.6]) { k.slab(.06, 2.1, 1.35, '#3a2f36', [s * 1.36, 1.98, z]); k.slab(.06, .5, 1, '#ffe0ac', [s * 1.385, 2.7, z], undefined, 'glow'); k.cyl(.03, .03, 2, '#c9c6bd', [s * 1.42, 2, z], undefined, 5)
      for (const o of [-.36, .34]) if (k.rand() < .75) { const top = k.pick(['#c8432f', '#e8ae3c', '#2f7f94', '#f3e8d2', '#5f8f56', '#d9698a']); k.box(.34, .62, .36, top, [s * 1.34, 1.55, z + o], undefined, .1); k.box(.3, .5, .3, '#33343a', [s * 1.33, 1.05, z + o], undefined, .06); k.ball(.18, k.pick(['#8d5834', '#a2683f', '#b5794c']), [s * 1.38, 2.08, z + o], [1, 1.08, 1], 'solid', 8); k.ball(.185, '#1d1716', [s * 1.35, 2.15, z + o], [1, .85, 1], 'solid', 7) } }
    for (const z of [-5.4, -1.8, 1.8, 5.4]) { k.slab(.06, .8, 1.25, '#ffdf9e', [s * 1.355, 2.35, z], undefined, 'glow'); for (const o of [-.3, 0, .3]) k.slab(.08, .8, .035, CREAM, [s * 1.36, 2.35, z + o]) }
  }
  for (const z of [-4.2, 4.2]) for (const o of [-.8, .8]) for (const s of [-1, 1]) k.cyl(.36, .36, .16, '#3a3a3e', [s * .62, .5, z + o], [0, 0, Math.PI / 2], 12)
  if (end) { const z = end * L / 2; k.slab(2.2, 1, .06, GLASS, [0, 2.6, z + end * .02]); k.slab(1.4, .28, .08, '#ffb648', [0, 3.35, z + end * .02], undefined, 'glow'); for (const s of [-1, 1]) k.ball(.16, end > 0 ? '#fff0c8' : '#ff5a3c', [s * .85, 1.55, z], [1, 1, .4], 'glow', 8); for (const i of [0, 1, 2]) k.slab(2.4, .1, .06, i % 2 ? CREAM : '#e8ae3c', [0, 1 + i * .12, z + end * .03]) }
  if (end !== -1) { for (const s of [-1, 1]) k.slab(.05, .05, 1.4, '#5a5c60', [s * .5, 4.05, 0], [.7, 0, 0]); k.slab(1.6, .06, .2, '#5a5c60', [0, 4.5, .5]) } return k
}

/** People of the crowd: simple figures that a small shader program makes walk, stand or sit. */
export function crowdGeometry(saree: boolean) {
  const pos: number[] = [], nor: number[] = [], part: number[] = [], leg: number[] = []
  // part: 0 skin, 1 top, 2 trousers or skirt, 3 hair, 4 dark. leg: 1 or -1 for legs, 2 or -2 for arms, 0 for the body.
  const add = (g: THREE.BufferGeometry, p: number, l: number, x: number, y: number, z: number, s: [number, number, number] = [1, 1, 1], rz = 0) => {
    const q = (g.index ? g.toNonIndexed() : g).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)), new THREE.Vector3(...s)))
    for (let i = 0; i < q.attributes.position.count; i++) { pos.push(q.attributes.position.getX(i), q.attributes.position.getY(i), q.attributes.position.getZ(i)); nor.push(q.attributes.normal.getX(i), q.attributes.normal.getY(i), q.attributes.normal.getZ(i)); part.push(p); leg.push(l) }
  }
  for (const s of [1, -1]) { add(new THREE.CylinderGeometry(.09, .075, .66, 7, 2), saree ? 0 : 2, s, s * .1, .4, 0); add(new THREE.SphereGeometry(.09, 7, 5), 4, s, s * .1, .05, .045, [.95, .6, 1.5]); add(new THREE.CylinderGeometry(.065, .05, .44, 6), 1, s * 2, s * .25, .95, 0, undefined, s * .12); add(new THREE.SphereGeometry(.055, 6, 5), 0, s * 2, s * .28, .7, 0) }
  add(new THREE.CylinderGeometry(.13, .2, .56, 9), 1, 0, 0, .95, 0, [1, 1, .78]); add(new THREE.CylinderGeometry(.2, .2, .1, 9), saree ? 1 : 2, 0, 0, .67, 0, [1, 1, .78])
  if (saree) { add(new THREE.CylinderGeometry(.2, .29, .62, 10, 2), 2, 0, 0, .52, 0, [1, 1, .85]); add(new THREE.BoxGeometry(.13, .6, .04), 2, 0, .1, .98, -.17, undefined, .1); add(new THREE.TorusGeometry(.2, .05, 5, 12), 2, 0, 0, 1, 0, [1, 1.15, .8], .7) }
  add(new THREE.CylinderGeometry(.06, .07, .14, 7), 0, 0, 0, 1.26, 0); add(new THREE.SphereGeometry(.225, 12, 9), 0, 0, 0, 1.475, 0, [1, 1.06, .98]); add(new THREE.SphereGeometry(.238, 12, 7, 0, Math.PI * 2, 0, 1.5), 3, 0, 0, 1.5, -.03, [1.02, 1.05, 1.02]); if (saree) add(new THREE.SphereGeometry(.1, 8, 6), 3, 0, 0, 1.56, -.23); for (const s of [-1, 1]) add(new THREE.SphereGeometry(.03, 6, 5), 4, 0, s * .08, 1.49, .205, [1, 1.2, .6])
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); g.setAttribute('leg', new THREE.Float32BufferAttribute(leg, 1)); return g
}
/** The walk: aPose is (phase of the step, 0 standing to 1 walking, 1 sitting). */
export function crowdMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: .88 })
  m.onBeforeCompile = s => {
    s.vertexShader = 'attribute float part, leg; attribute vec3 aTop, aLow, aSkin, aHair, aPose; varying vec3 vTone;\nvoid rx(inout vec3 p, inout vec3 n, float a, float y0, float z0){ float c = cos(a), q = sin(a); p.yz -= vec2(y0, z0); p.yz = vec2(c * p.y - q * p.z, q * p.y + c * p.z); p.yz += vec2(y0, z0); n.yz = vec2(c * n.y - q * n.z, q * n.y + c * n.z); }\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal; vec3 P = position; vTone = part < .5 ? aSkin : part < 1.5 ? aTop : part < 2.5 ? aLow : part < 3.5 ? aHair : vec3(.03, .025, .025);
        float sw = sin(aPose.x) * aPose.y, side = sign(leg);
        if (abs(leg) > .5 && abs(leg) < 1.5) { float knee = aPose.z * 1.42 + max(0., side * cos(aPose.x)) * .8 * aPose.y; if (P.y < .4) rx(P, objectNormal, knee, .4, 0.); rx(P, objectNormal, -side * sw * .5 - aPose.z * 1.45, .72, 0.); }
        if (abs(leg) > 1.5) rx(P, objectNormal, side * sw * .5 - aPose.z * .55 - .06, 1.14, 0.);
        if (part > 1.5 && part < 2.5 && abs(leg) < .5) { P.z += sw * .05 * (1. - P.y); if (aPose.z > .5 && P.y < .72) { P.z += (.72 - P.y) * .75; P.y = mix(P.y, .72, .45); } }
        P.y += abs(cos(aPose.x)) * .025 * aPose.y - aPose.z * .17;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = P;')
    s.fragmentShader = 'varying vec3 vTone;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vTone;')
  }
  return m
}
