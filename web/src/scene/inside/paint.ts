import * as THREE from 'three'
import { uTime } from '../geo'
import { share } from '../light'

// The paint of everything indoors: one material, and a number for each thing that says what it is made of. Goods on shelves and clothes on rails are painted, not built: a shelf has six faces.
/** Whatever is higher than this is left out, so that one can look into a room from above. */
export const uCut = { value: 99 }
const NOISE = `float dice(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float mild(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dice(i), dice(i + vec2(1, 0)), f.x), mix(dice(i + vec2(0, 1)), dice(i + vec2(1, 1)), f.x), f.y); }
  vec3 dye(float k) { return .58 + .3 * cos(6.2832 * (k + vec3(0., .33, .67))); }
  float joint(vec2 u, float w) { vec2 d = min(fract(u), 1. - fract(u)); return min(d.x, d.y) < w ? 1. : 0.; }`
export function paint() {
  const m = new THREE.MeshStandardMaterial({ roughness: .82, metalness: 0 })
  m.onBeforeCompile = s => {
    share(s); s.uniforms.uCut = uCut; s.uniforms.uTime = uTime
    s.vertexShader = 'attribute vec2 aU; attribute vec4 aC; varying vec2 vU; flat varying vec4 vC; varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vU = aU; vC = aC; vP = position;')
    s.fragmentShader = 'uniform float uCut, uTime; varying vec2 vU; flat varying vec4 vC; varying vec3 vP; vec3 gGlow = vec3(0.); float gRough = .82;\n' + NOISE + '\n' + s.fragmentShader.replace('#include <color_fragment>', `bool whole = vC.w > 63.5; if (!whole && vP.y > uCut) discard;
      vec3 c = vC.rgb / 255.; int f = int(vC.w + .5); if (whole) f -= 64; vec2 u = vU; float wide = max(fwidth(u.x), fwidth(u.y)), fine = 1. - smoothstep(.015, .09, wide), n = mild(vP.xz * 1.3 + vP.y);
      if (f == 1) { vec2 q = vec2(u.x / 1.1 + floor(u.y / .14) * .37, u.y / .14); float g = mild(vec2(u.x * 1.2, u.y * 34.)); c *= mix(1., (.82 + .26 * dice(floor(q))) * (.86 + .24 * g) * (1. - .35 * joint(q, .03)), fine); gRough = .55; }
      else if (f == 2) { vec2 q = u / 1.2, i = floor(q); float v = abs(mild(u * .9 + i * 3.7) + .5 * mild(u * 2.3 + i) - .75); c *= .95 + .07 * dice(i); c = mix(c, c * vec3(.88, .84, .79), (1. - smoothstep(.0, .035, v)) * .45 * fine); c *= 1. - .22 * joint(q, .006 + wide * .3) * fine; gRough = .2; }
      else if (f == 3) { c *= .95 + .07 * n; c *= mix(.86, 1., smoothstep(0., .5, vP.y)); }
      else if (f == 4) { c *= .84 + .22 * mild(u * vec2(9., 3.)) + .06 * dice(floor(u * 160.)) * fine; gRough = .95; }
      else if (f == 5) { c *= .9 + .2 * mild(vec2(u.x * 2., u.y * 40.)); gRough = .32; }
      else if (f == 6) gGlow = c * 1.35;
      else if (f == 7) { float g = u.x / .062, k = floor(g), x = fract(g), a = dice(vec2(k, vC.x)), y = u.y, len = .62 + .1 * floor(a * 3.) + .03 * dice(vec2(k, 5.)); if (y < 1.62 - len || (y > 1.52 && abs(x - .5) > .5 - (1.62 - y) * 4.)) discard; // clothes on hangers, seen from the side: thin, close together, their hems nearly in line
        vec3 d = mix(mix(c, dye(floor(a * 7.) * .143), .6), vec3(.93, .9, .84), step(.72, fract(a * 13.))); float crease = mild(vec2(g * 5., y * 2.5 + a * 9.)); if (fract(a * 17.) > .74) d *= .7 + .35 * step(.5, fract(y * 14. + a)); c = d * (.66 + .3 * crease + .16 * x) * (x < .1 ? .45 : 1.); gRough = .95; }
      else if (f == 8) { vec2 q = u / .6; c *= .95 + .08 * dice(floor(q)); c *= 1. - .3 * joint(q, .012 + wide * .5) * fine; gRough = .34; }
      else if (f == 9) { c *= .82 + .3 * dice(floor(u * 70.)) * fine + .12 * n; gRough = 1.; }
      else if (f == 10) { vec2 q = u * vec2(1.7, 2.4); float t = floor(uTime / 4.); vec3 a = dye(dice(vec2(t, 1.))), b = dye(dice(vec2(t, 7.)) + .3); float w = smoothstep(.2, .8, mild(q * 2. + vec2(uTime * .6, t))); c = mix(a, b, w) * (.6 + .5 * mild(q * 5. - uTime)); gGlow = c * .8; }
      else if (f == 11) { c *= .7 + .5 * abs(u.x) * .6 + .25 * n; gRough = .7; }
      else if (f == 12) { float r = abs(fract(u.y / .11) - .5) * 2.; c *= mix(.92, .7 + .4 * r, fine); gRough = .5; }
      else if (f == 13) { float row = floor(u.y / .34), k = floor(u.x / .038 + row * 7.3), a = dice(vec2(k, row)), y = fract(u.y / .34); if (y < .08) c = vec3(.42, .3, .2); else { float up = .66 + .28 * a; c = y > up ? vec3(.12, .1, .09) : dye(a * 5.) * .8 * (.75 + .35 * fract(u.x / .038)); if (abs(y - .5) < .05) c += .16; } gRough = .8; }
      else if (f == 14) { float row = floor(u.y / .4), y = fract(u.y / .4), sx = .12 + .1 * dice(vec2(row, vC.y)), k = floor(u.x / sx), a = dice(vec2(k, row + vC.x)), up = .45 + .45 * dice(vec2(floor(k / 3.), row)); if (y < .06) c = c * .8; else if (y > up) c = vec3(.2, .18, .17) + .1 * c; else { vec3 d = mix(dye(dice(vec2(floor(k / 3.), row * 3.1 + vC.z)) * 2.), vec3(.9), .18); float lab = step(abs(fract(u.x / sx) - .5), .3) * step(abs(y / up - .5), .22); c = mix(d * (.72 + .3 * a), vec3(.95, .93, .88), lab * .75) * (.75 + .5 * min(fract(u.x / sx), 1. - fract(u.x / sx)) * 2.); } }
      else if (f == 15) { vec2 q = u / vec2(3.2, 2.6), i = floor(q); vec3 a = dye(dice(i + vC.x)), b = dye(dice(i + 3.) + .4); float w = length(fract(q) - vec2(.3 + .4 * dice(i), .45)); vec3 d = mix(b, mix(a, vec3(1.), .55), smoothstep(.2, .26, w)); d = mix(d, vec3(.97), step(.86, fract(q.y)) * step(.2, fract(q.x)) * step(fract(q.x), .8)); c = mix(d, c, .25); gGlow = c * .32; gRough = .4; }
      else if (f == 16) { float y = fract(u.y / .3 - uTime * 1.4); c *= y < .16 ? .45 : .9 + .15 * step(.5, fract(u.x * 14.)); gRough = .4; }
      else if (f == 17) { float bar = joint(u / 1.6, .035); c = mix(c, vec3(.55), bar); gGlow = c * (1. - bar) * .9; }
      else if (f == 18) { float r = min(min(u.x, vC.x * .01 + 1. - u.x), u.y); c *= .72 + .34 * step(.5, fract(u.y * 5.)) * (.6 + .4 * step(.5, fract(u.x * 7. + floor(u.y * 5.) * .5))) + .1 * dice(floor(u * 60.)) * fine; gRough = 1.; }
      else if (f == 19) { vec2 q = u / .085, i = floor(q); q = fract(q) - .5; float r = length(q); vec3 d = mix(c, dye(dice(floor(i / vec2(6., 40.)) + vC.x) * .35 + .02), .55); c = d * (1.15 - 1.3 * r * r) * (r > .5 ? .45 : 1.); }
      diffuseColor.rgb = c * c * 1.06;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gGlow * gGlow;')
  }
  return m
}
export const glassPaint = () => { const m = new THREE.MeshStandardMaterial({ color: '#cfe6e8', roughness: .08, metalness: .1, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide }); m.onBeforeCompile = s => { share(s); s.uniforms.uCut = uCut; s.vertexShader = 'varying float vH;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vH = position.y;'); s.fragmentShader = 'uniform float uCut; varying float vH;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n if (vH > uCut) discard;') }; return m }
/** Names of shops: one picture for all of them, four in a row. */
export const COLS = 4
export function boards(names: { text: string; bg: string; ink: string }[], w: number, h: number) {
  const rows = Math.ceil(names.length / COLS), cv = document.createElement('canvas'); cv.width = w * COLS; cv.height = h * rows; const g = cv.getContext('2d')!
  names.forEach((q, i) => { const x = i % COLS * w, y = Math.floor(i / COLS) * h; g.fillStyle = q.bg; g.fillRect(x, y, w, h); g.fillStyle = q.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = h * .56; do { g.font = `${s}px "Young Serif", serif`; s *= .94 } while (g.measureText(q.text).width > w * .9 && s > 8); g.fillText(q.text, x + w / 2, y + h * .53) })
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return { map: t, rows }
}
