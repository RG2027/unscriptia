import * as THREE from 'three'
import { uNight, uTime } from '../geo'

// The paint of the real map. Every house is only a few triangles; windows, shops, signs of age and lamplight are painted by these small programs.
/** 0 dry to 1 raining: roads get darker and shine. */
export const uWet = { value: 0 }
const NOISE = `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  vec3 muted(vec3 c, float k) { return mix(vec3(dot(c, vec3(.35, .5, .15))) * vec3(1.03, 1., .94), c, k); }
  float box(vec2 p, vec2 lo, vec2 hi, vec2 w) { vec2 a = smoothstep(lo - w, lo + w, p) * (1. - smoothstep(hi - w, hi + w, p)); return a.x * a.y; }
`
type Kind = { uv: 2 | 4; color: string; light?: string; rough?: string; normal?: string }
function paint(m: THREE.MeshStandardMaterial, k: Kind) {
  const V = k.uv === 4 ? 'vec4' : 'vec2'
  m.onBeforeCompile = s => {
    s.uniforms.uNight = uNight; s.uniforms.uTime = uTime; s.uniforms.uWet = uWet
    s.vertexShader = `attribute ${V} aU; attribute vec4 aK; varying ${V} vU; varying vec4 vK; varying vec3 vP;\n` + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vU = aU; vK = aK; vP = position;')
    s.fragmentShader = `uniform float uNight, uTime, uWet; varying ${V} vU; varying vec4 vK; varying vec3 vP; float gLit = 0., gRough = 0.; vec3 gGlow = vec3(0.);\n` + NOISE + s.fragmentShader
      .replace('#include <color_fragment>', k.color)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor - gRough, .08, 1.);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gGlow;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (k.normal ?? ''))
  }
  m.customProgramCacheKey = () => 'real' + k.color.length + k.uv
  return m
}
const HOUSE = `
  int kind = int(mod(vK.x + .5, 32.)); bool roof = vK.x > 31.5; float s1 = fract(vK.y * .6180339), s2 = fract(vK.y * .7548776), s3 = fract(vK.y * .5698402), H = vK.z; vec3 c;
  if (roof) {
    float n = soft(vU * .35) * .6 + soft(vU * 1.7) * .4;
    if (kind == 0) { // small homes: rusty sheets, cement sheets, and blue plastic against the rain
      c = s1 < .3 ? vec3(.16, .33, .56) : s1 < .58 ? vec3(.45, .43, .41) : s1 < .8 ? vec3(.44, .27, .19) : vec3(.55, .52, .47);
      float a = s2 * 3.14, r = dot(vU, vec2(cos(a), sin(a))); c *= .84 + .16 * smoothstep(-.6, .6, sin(r * 24.)) * (1. - smoothstep(.01, .05, fwidth(r))); c *= .74 + .45 * n; c = mix(c, vec3(.34, .22, .16), smoothstep(.62, .8, soft(vU * .8 + 7.)) * .5);
    } else if (kind == 4) { float r = dot(vU, vec2(cos(s2 * 6.), sin(s2 * 6.))); c = s1 < .35 ? vec3(.36, .47, .55) : s1 < .7 ? vec3(.55, .55, .53) : vec3(.42, .5, .44); c *= (.86 + .14 * sin(r * 9.) * (1. - smoothstep(.02, .12, fwidth(r)))) * (.8 + .3 * n); }
    else if (kind == 6) c = vK.w > .5 ? mix(vec3(.93, .55, .2), vec3(.93, .87, .74), step(.45, s1)) : vec3(.8, .74, .63) * (.8 + .3 * n);
    else { c = mix(vec3(.54, .5, .45), vec3(.62, .42, .34), step(.72, s3)); c *= .72 + .42 * n; c = mix(c, vec3(.27, .27, .24), smoothstep(.55, .85, soft(vU * .22 + 3.)) * .45); } // flat roofs that stood through many monsoons
  } else {
    float fh = kind == 3 ? 3.7 : kind == 0 ? 2.9 : kind == 4 ? 4.2 : 3.1, y = vU.y, w0 = fwidth(vU.x) + .0001, w1 = fwidth(y) / fh + .0001, fl = floor(y / fh); vec2 q = vec2(fract(vU.x), fract(y / fh)), id = vec2(floor(vU.x) + vK.w * 3.1, fl + vK.y); vec2 w = vec2(w0, w1);
    float far = smoothstep(.22, .75, max(w0, w1)), r = hash(id), last = step(H - .75, y), full = step(vU.x, 0.) * 0.;
    vec3 P[8]; P[0] = vec3(.88, .79, .62); P[1] = vec3(.86, .7, .54); P[2] = vec3(.75, .79, .68); P[3] = vec3(.86, .82, .75); P[4] = vec3(.83, .66, .6); P[5] = vec3(.67, .76, .8); P[6] = vec3(.88, .72, .42); P[7] = vec3(.72, .67, .61);
    c = P[int(s1 * 7.99)]; c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .42 + .4 * s3) * (.86 + .16 * s2); vec3 trim = s2 < .5 ? vec3(.93, .89, .81) : s2 < .75 ? vec3(.62, .36, .27) : vec3(.42, .5, .55); float win = 0., lamp = 0.; vec3 pane = vec3(.13, .18, .21);
    if (kind == 0) { if (s3 < .3) c = vec3(.6, .38, .3) * (.86 + .28 * hash(floor(vec2(vU.x * 9., y * 9.)))); else if (s3 < .45) c = vec3(.38, .55, .62); else if (s3 > .85) c = vec3(.52, .66, .5); }
    if (kind == 4) { c = mix(vec3(.66, .66, .63), vec3(.5, .58, .62), step(.5, s1)); c *= .93 + .07 * sin(vU.x * 40.) * (1. - smoothstep(.02, .1, w0)); }
    if (kind == 6) { c = mix(vec3(.93, .8, .58), vec3(.9, .55, .3), step(.6, s1)); c = mix(c, vec3(.95, .91, .82), box(q, vec2(.0, .82), vec2(1., .95), w)); }
    bool glassy = kind == 3 && (s3 < .62 || H > 26.);
    if (glassy) { // offices of glass: floors of panes in thin frames
      win = box(q, vec2(.03, .13), vec2(.97, .97), w); vec3 g1 = s2 < .4 ? vec3(.17, .29, .35) : s2 < .7 ? vec3(.2, .27, .25) : vec3(.15, .2, .31); pane = g1 * (.75 + .5 * r); c = mix(vec3(.72, .73, .72), vec3(.45, .48, .5), s1);
      gRough = win * .62 * (1. - far * .5); lamp = win * step(.42, hash(id + floor(vU.x * .25) * .01 + 3.)); pane = mix(pane, vec3(.5, .63, .7), .25 + .25 * smoothstep(0., H, y));
    } else if (y < H - .8) {
      vec2 lo = vec2(.24, .3), hi = vec2(.78, .74); if (kind == 0) { lo = vec2(.32, .42); hi = vec2(.68, .75); } if (kind == 4) { lo = vec2(.12, .66); hi = vec2(.88, .84); } if (kind == 6) { lo = vec2(.36, .2); hi = vec2(.64, .68); } if (kind == 3) { lo = vec2(.08, .3); hi = vec2(.92, .78); }
      if (kind == 1 || kind == 2) { float wide = step(.55, fract(s1 * 5.3)), odd = hash(vec2(floor(vU.x) + vK.w, vK.y + 2.)); lo += vec2(-.1 * wide + .1 * (odd - .5), -.12 * wide * step(.5, s3)); hi += vec2(.1 * wide + .1 * (odd - .5), .04 * wide); } // every house has its own windows
      if (vU.x > 0. || q.x > 0.) win = box(q, lo, hi, w); if (kind == 0) win *= step(.38, r);
      float shade = box(q, lo - vec2(.05, -.42), hi + vec2(.05, .09), w); // the shadow of the little roof above each window
      c = mix(c, c * .72, shade * .5 * (1. - win)); c = mix(c, trim, box(q, lo - vec2(.05, .045), vec2(hi.x + .05, lo.y), w) * .8);
      float bars = kind == 0 || kind == 4 ? 0. : (1. - smoothstep(.0, .06 + w.x * 2., abs(fract(q.x * 9.) - .5) - .36)) * (1. - smoothstep(.02, .1, w0));
      if (kind == 1 || kind == 2) { // balconies in some rows of rooms, with washing out to dry
        float bal = step(.62, hash(vec2(floor(vU.x) + vK.w, vK.y))) * step(1., fl), rail = box(q, vec2(.02, .02), vec2(.98, .34), w) * bal; c = mix(c, c * .55, box(q, vec2(.04, .34), vec2(.96, .92), w) * bal * .85); c = mix(c, mix(trim, c, .3) * (.8 + .2 * step(.4, fract(q.x * 12.))), rail);
        float cloth = bal * step(.45, r) * box(vec2(fract(q.x * 5.), q.y), vec2(.12, .36), vec2(.82, .62), vec2(w.x * 5., w.y)); vec3 wash = muted(.62 + .3 * cos(6.28 * (hash(vec2(floor(q.x * 5.), r)) + vec3(0., .33, .62))), .62); c = mix(c, wash, cloth * .85); win *= 1. - cloth;
        c = mix(c, trim * .92, box(q, vec2(0.), vec2(1., .045), w) * step(.35, s3)); if (kind == 2) c = mix(c, trim, step(.86, fract((vU.x + vK.w) / 4.)) * .5);
      }
      { float frame = win * (1. - box(q, lo + vec2(.025, .02), hi - vec2(.025, .02), w)), post = win * (1. - smoothstep(.008, .016 + w.x, abs(q.x - (lo.x + hi.x) * .5))); pane = mix(pane, vec3(.3, .31, .3), max(frame, post) * (1. - far)); pane *= .45 + .55 * smoothstep(hi.y, hi.y - .16, q.y) ; pane = mix(pane, mix(vec3(.62, .55, .46), vec3(.5, .56, .6), step(.5, hash(id + 6.))), step(.62, hash(id + 7.)) * step(q.x, mix(lo.x, hi.x, .25 + .5 * r)) * .6); } // frames, the shadow inside the opening, curtains
      if (r > .8 && kind != 4 && kind != 6 && fl > 0.) { float ac = box(q, vec2(.8, .16), vec2(.97, .34), w); c = mix(c, vec3(.82, .82, .79), ac); c = mix(c, vec3(.3), ac * step(.6, sin(q.y * 160.)) * .4 * (1. - far)); }
      pane = mix(pane, vec3(.33, .42, .46), .35 * hash(id + 5.)) * (1. - bars * .45); gRough = win * .45; lamp = win * step(kind == 3 ? .3 : .46, hash(id + 9.)) * (1. - bars * .3);
      if (fl < .5 && kind != 4 && kind != 6 && (kind == 0 ? s2 > .62 : s2 > .22)) { // the ground floor: shops with a painted board, a shutter or an open front full of goods
        float open = step(.34, hash(id + 2.)), front = box(q, vec2(.05, .0), vec2(.95, .7), w), brd = box(q, vec2(.02, .73), vec2(.98, .97), w); vec3 tone = muted(.5 + .32 * cos(6.28 * (hash(id + 4.) + vec3(0., .36, .66))), .58);
        vec2 shelf = vec2(vU.x * 13., y * 3.4); vec3 goods = muted(.46 + .13 * cos(6.28 * (hash(floor(shelf) + r) * .45 + r + vec3(0., .33, .67))), .42) * vec3(1.05, .96, .82); goods *= (.55 + .45 * step(.16, fract(shelf.y))) * (.8 + .2 * step(.12, fract(shelf.x))) * (.72 + .4 * smoothstep(0., 2., y));  goods = mix(goods * .75, vec3(.34, .28, .24), far); vec3 shut = mix(vec3(.45, .5, .52), tone * .7, .4) * (.86 + .14 * sin(y * 42.) * (1. - smoothstep(.02, .08, w1 * fh)));
        c = mix(c, mix(shut, mix(vec3(.14, .11, .1), goods, step(.12, q.y) * .85), open), front); c = mix(c, tone, brd); float ink = step(.55, hash(floor(vec2(vU.x * 14., 1.)) + r)) * box(q, vec2(.12, .8), vec2(.88, .9), w); c = mix(c, vec3(.95, .92, .82), ink * .85 * (1. - far)); win = 0.; gRough = 0.;
        gGlow += (goods * front * open * vec3(1., .82, .55) * .75 + tone * brd * .4 + ink * .3) * uNight * (1. - .4 * far);
      } else if (fl < .5 && fract(vU.x * .25 + s3) < .25) { float dr = box(q, vec2(.28, 0.), vec2(.72, .72), w); c = mix(c, mix(vec3(.34, .22, .16), trim * .5, s1), dr); win *= 1. - dr; lamp *= 1. - dr; }
    }
    // Years of rain: dark streaks below the roof and a dirty foot.
    float drip = soft(vec2(vU.x * 2.3 + vK.w, y * .16)) * smoothstep(H - 7., H, y) + soft(vec2(vU.x * 1.1, y * .5 + vK.w)) * (1. - smoothstep(0., 2.2, y)) * .8; if (!glassy) c *= 1. - clamp(drip, 0., 1.) * (kind == 6 ? .15 : .42) * (.5 + s2 * .6); c *= .9 + .12 * soft(vec2(vU.x * .7, y * .3) + vK.y); c = mix(c, trim * .9, last * (kind == 0 || kind == 4 ? 0. : .5));
    c = mix(c, pane, win); c *= .8 + .2 * smoothstep(0., 1.6, y); vec3 warm = hash(id + 1.) < .3 ? vec3(.72, .86, 1.) : vec3(1., .74, .42); gGlow += lamp * warm * uNight * (.45 + .5 * r);
  }
  diffuseColor.rgb = c * c * 1.06;`
export const houseMat = paint(new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }), { uv: 2, color: HOUSE })
houseMat.shadowSide = THREE.DoubleSide

const ROAD = `
  float across = vU.x, along = vU.y, hw = max(abs(vU.z), .01), L = vU.w, k = floor(vK.x + .5), fl = floor(vK.y + .5); bool disc = fl > 63.5; float ax = fwidth(across) + .001, al = fwidth(along) + .001; vec2 g = vP.xz; vec3 c;
  float grit = soft(g * 9.) * .5 + soft(g * 31.) * .5, big = soft(g * .16), patchy = smoothstep(.66, .7, soft(g * .33 + 11.));
  if (k < 3.5) { c = vec3(.4, .395, .4) * (.82 + .2 * grit) * (.88 + .2 * big); c = mix(c, vec3(.33, .33, .34), patchy * .6); }
  else if (k < 5.5) { c = mix(vec3(.5, .47, .44), vec3(.6, .57, .52), big) * (.84 + .22 * grit); c = mix(c, vec3(.42, .4, .39), patchy * .5); }
  else if (k < 6.5) { vec2 t = g * 2.2; vec2 e = abs(fract(t) - .5); c = mix(vec3(.62, .5, .42), vec3(.68, .62, .54), hash(floor(t))) * (1. - .22 * smoothstep(.42, .48, max(e.x, e.y)) * (1. - smoothstep(.05, .3, ax * 2.2))); }
  else c = mix(vec3(.63, .52, .4), vec3(.55, .46, .35), big) * (.85 + .25 * grit);
  if (!disc && k < 5.5) {
    float m = 0., yellow = 0., a = abs(across), one = mod(fl, 2.), wear = .55 + .45 * smoothstep(.2, .55, soft(g * 1.4)), za = vK.z * .1, zb = vK.w * .1, da = along, db = L - along;
    float clear = 1.; if (za > .05) clear *= smoothstep(za + 3.2, za + 3.4, da); if (zb > .05) clear *= smoothstep(zb + 3.2, zb + 3.4, db);
    if (k < 3.5) {
      float dash = step(fract(along / 6.), .45);
      if (one < .5) { float mid = k < 2.5 && hw > 5. ? smoothstep(.1, .1 - ax, abs(a - .16)) : smoothstep(.07 + ax, .07, a) * dash; yellow = mid * clear; if (hw > 6.) m += smoothstep(.07 + ax, .07, abs(a - hw * .5)) * dash * clear; }
      else if (hw > 3.) m += smoothstep(.07 + ax, .07, a) * dash * clear;
      m += smoothstep(.06 + ax, .06, abs(a - hw + .34)) * (k < 2.5 ? 1. : 0.) * clear;
      for (int i = 0; i < 2; i++) { float d = i == 0 ? da : db, z = i == 0 ? za : zb; if (z > .05) { m += step(abs(d - z), 1.5) * step(fract(across / 1.1 + .25), .52) * step(a, hw - .2); float side = i == 0 ? across : -across; m += step(abs(d - z - 2.6), .18) * (one > .5 ? 1. : step(side, 0.)) * step(a, hw - .3); } } // the crossing, and the line where drivers stop
    }
    c = mix(c, vec3(.86, .85, .8), clamp(m, 0., 1.) * wear * .85); c = mix(c, vec3(.85, .64, .2), clamp(yellow, 0., 1.) * wear * .85);
    if (fl < 1.5 || fl > 3.5) { float kerb = smoothstep(hw - .2 - ax, hw - .2, a) * step(2., hw); c = mix(c, k < 3.5 ? mix(vec3(.17), vec3(.84, .66, .2), step(fract(along * .5), .5)) : vec3(.56, .54, .5), kerb * (1. - smoothstep(.2, .7, al)) * .9); }
  }
  c *= 1. - uWet * .36; float pool = smoothstep(.5, .66, soft(g * .5)); gRough = uWet * (.45 + .3 * pool); diffuseColor.rgb = c * c * 1.05;
  #ifdef USE_FOG
  if (uWet > .02) { float low = 1. - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0., 1.), rip = soft(g * 5. + uTime * 1.4) - .5; gGlow += fogColor * uWet * (.05 + .75 * pow(low, 3.)) * mix(.3, .95 + rip * .5, pool); }
  #endif`
const layer = (n: number, m: THREE.MeshStandardMaterial) => { m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -n; m.polygonOffsetUnits = -n * 4; return m }
export const roadMat = layer(4, paint(new THREE.MeshStandardMaterial({ roughness: .95 }), { uv: 4, color: ROAD }))
/** The same road on a bridge. It hides what is below it. */
export const deckMat = paint(new THREE.MeshStandardMaterial({ roughness: .95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), { uv: 4, color: ROAD + '\n' })
const PAVE = `
  vec2 g = vP.xz, t = g * 2.4, e = abs(fract(t) - .5); float fw = fwidth(t.x) + fwidth(t.y), n = soft(g * .3); vec3 c = mix(vec3(.64, .58, .5), vec3(.66, .5, .42), step(.55, hash(floor(t)))) * (.82 + .3 * n); c *= 1. - .25 * smoothstep(.43, .48, max(e.x, e.y)) * (1. - smoothstep(.1, .6, fw));
  c *= .86 + .2 * soft(g * 7.); c *= 1. - uWet * .3; gRough = uWet * .35; diffuseColor.rgb = c * c * 1.05;`
export const pathMat = layer(3, paint(new THREE.MeshStandardMaterial({ roughness: .95 }), { uv: 4, color: PAVE }))
/** The floor of the platforms. */
export const floorMat = paint(new THREE.MeshStandardMaterial({ roughness: .9 }), { uv: 4, color: PAVE + '\n\n' })
export const landMat = layer(2, paint(new THREE.MeshStandardMaterial({ roughness: 1 }), { uv: 2, color: `
  int k = int(vK.x + .5); float n = soft(vU * .09), f = soft(vU * 1.3) * .5 + soft(vU * 5.) * .5; vec3 c = vec3(.63, .56, .46);
  if (k == 1) c = mix(vec3(.5, .57, .31), vec3(.62, .6, .36), n) * (.82 + .3 * f); else if (k == 2) c = mix(vec3(.33, .43, .24), vec3(.45, .48, .28), n) * (.75 + .4 * f); else if (k == 3) c = mix(vec3(.36, .42, .27), vec3(.45, .4, .31), smoothstep(.35, .65, n)) * (.78 + .36 * f);
  else if (k == 4) c = mix(vec3(.86, .74, .53), vec3(.8, .67, .47), n) * (.92 + .12 * f); else if (k == 5) c = mix(vec3(.6, .58, .34), vec3(.68, .53, .36), n) * (.86 + .2 * f); else if (k == 6) { vec2 t = vU * .5, e = abs(fract(t) - .5); c = vec3(.63, .59, .53) * (.86 + .2 * n + .06 * f) * (1. - .12 * smoothstep(.46, .49, max(e.x, e.y)) * (1. - smoothstep(.05, .3, fwidth(t.x)))); }
  else if (k == 7) { vec2 t = vU / vec2(46., 31.), e = abs(fract(t) - .5); float ridge = smoothstep(.465, .48, max(e.x, e.y)); float full = hash(floor(t)); c = mix(full < .5 ? vec3(.62, .66, .66) : vec3(.82, .8, .76), vec3(.5, .42, .33), ridge); gRough = (1. - ridge) * step(full, .5) * .6; }
  else if (k == 8) c = mix(vec3(.62, .49, .36), vec3(.7, .58, .43), n) * (.85 + .25 * f); else if (k == 9) c = mix(vec3(.62, .57, .5), vec3(.57, .53, .45), n) * (.88 + .2 * f);
  c *= 1. - uWet * .22; diffuseColor.rgb = c * c * 1.05;` }))
export const waterMat = layer(2.5, paint(new THREE.MeshStandardMaterial({ roughness: .16, metalness: .06 }), { uv: 2, color: `
  float n = soft(vU * .05 + uTime * .02), r = sin(vU.x * .7 + sin(vU.y * .5 + uTime * .5) * 1.6 + uTime * .8) * .5 + .5; vec3 c = mix(vec3(.3, .43, .42), vec3(.38, .49, .44), n) + r * .025; diffuseColor.rgb = c * c * 1.05;`,
  normal: 'float wa = sin(vU.x * .9 + uTime * .9 + sin(vU.y * .7 + uTime * .5)), wb = sin(vU.y * 1.3 - uTime * 1.2 + sin(vU.x * .6)); normal = normalize(normal + (viewMatrix * vec4(wa * .06, 0., wb * .07, 0.)).xyz / (1. + length(vViewPosition) * .02));' }))
/** Concrete: flyovers, pillars and parapets. The tone comes with the shape. */
export const stoneMat = paint(new THREE.MeshStandardMaterial({ roughness: .95, side: THREE.DoubleSide }), { uv: 2, color: 'vec3 c = vK.rgb / 255. * (.82 + .26 * soft(vP.xz * .5 + vP.y * .8)); c *= 1. - .3 * soft(vec2(vP.x + vP.z, vP.y * .3) * 1.7) * .6; diffuseColor.rgb = c * c * 1.1;' })
export const baseMat = new THREE.MeshStandardMaterial({ color: '#a8977c', roughness: 1 })
baseMat.onBeforeCompile = s => {
  s.uniforms.uWet = uWet; s.vertexShader = 'varying vec2 vG;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vG = (modelMatrix * vec4(position, 1.)).xz;')
  s.fragmentShader = 'uniform float uWet; varying vec2 vG;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', `float a = soft(vG * .021) * .6 + soft(vG * .09) * .4, f = soft(vG * 1.9) * .6 + soft(vG * 7.) * .4; vec3 c = mix(vec3(.66, .59, .49), vec3(.6, .58, .54), smoothstep(.4, .6, a)); // bare earth and old concrete, with weeds here and there
  c = mix(c, vec3(.5, .54, .33), smoothstep(.6, .74, soft(vG * .055 + 31.)) * (.45 + .5 * f)); c *= (.84 + .24 * f) * (1. - uWet * .25); diffuseColor.rgb = c * c * 1.05;`)
}
/** Broken stone with sleepers in it. u: metres from the middle of the track, metres along it. */
export const bedMat = layer(5, paint(new THREE.MeshStandardMaterial({ roughness: 1 }), { uv: 2, color: `
  float a = abs(vU.x), fw = fwidth(vU.y) + .001, chip = soft(vP.xz * 7.) * .6 + hash(floor(vP.xz * 14.)) * .4; vec3 c = mix(vec3(.4, .34, .3), vec3(.56, .52, .48), chip) * (.85 + .25 * soft(vP.xz * .3)); c = mix(c, vec3(.42, .33, .26), smoothstep(1.4, .2, a) * .35);
  float s = smoothstep(.0, fw, .13 - abs(fract(vU.y / .65) * .65 - .325)) * step(a, 1.3) * (1. - smoothstep(.12, .5, fw)); c = mix(c, vec3(.6, .57, .52) * (.85 + .2 * chip), s); c *= 1. - .35 * smoothstep(2., 2.6, a); diffuseColor.rgb = c * c * 1.05;` }))
bedMat.depthWrite = false
