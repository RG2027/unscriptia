import * as THREE from 'three'
import { origin } from '../bend'
import { uNight, uTime } from '../geo'
import { layers, NAMED } from './photos'
import { SIGN_COLS, SIGN_ROWS, signMap } from './signs'

// The paint of the real map. Every house is only a few triangles; windows, shops, signs of age and lamplight are painted by these small programs.
/** 0 dry to 1 raining: roads get darker and shine. */
export const uWet = { value: 0 }
/** What the drawn world lacks to the real map, without whole 4 km, so that numbers stay small. With it a pattern lies still when the zero point moves, and runs on from tile to tile. */
const HERE = new THREE.Vector2(), uBase = { get value() { return HERE.set(origin.x - Math.round(origin.x / 4000) * 4000, origin.z - Math.round(origin.z / 4000) * 4000) } }
/** How far along the coast the drawn world lies: south of Mahalaxmi the houses are older, many of them of stone. A tile has one answer. */
/** Metres from the eye to where a house becomes a plain box. */
export const uPlain = { value: 200 }
const uSpot = { get value() { return origin.x } }
const NOISE = NAMED + `
  float hash(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  vec3 muted(vec3 c, float k) { return mix(vec3(dot(c, vec3(.35, .5, .15))) * vec3(1.03, 1., .94), c, k); }
  float box(vec2 p, vec2 lo, vec2 hi, vec2 w) { vec2 a = smoothstep(lo - w, lo + w, p) * (1. - smoothstep(hi - w, hi + w, p)); return a.x * a.y; }
  float light(vec3 c) { return dot(c, vec3(.35, .5, .15)); }
  // A photo at two sizes, turned against each other and mixed in patches: no eye finds the place where it repeats.
  vec3 twice(sampler2DArray t, vec2 p, float l) { return mix(texture(t, vec3(p, l)).rgb, texture(t, vec3(mat2(.8, .6, -.6, .8) * p * .43 + .37, l)).rgb, .25 + .5 * smoothstep(.3, .7, soft(p * .9))) * 2.; }
  vec3 pic(sampler2DArray t, vec2 p, float l) { return texture(t, vec3(p, l)).rgb * 2.; }
`
// What people walk on. Slabs: one stone of the photo (it has 6 x 6) for every stone on the ground, picked by chance. Other stretches have blocks that lock into each other, or small square tiles.
const STONES = `
  vec2 stoneAt(vec2 t) { float h = hash(floor(t)); return (vec2(floor(h * 5.99), floor(fract(h * 37.) * 5.99)) + fract(t)) / 6.; }
  float laid(vec2 g) { float z = soft(g * .021 + 3.) * .8 + soft(g * .09) * .2; return z < .44 ? G_SLAB : z < .6 ? G_PAVER : G_SQUARE; }
  vec4 stone(vec2 g, float l) { return l == G_SLAB ? vec4(stoneAt(g * 2.4), dFdx(g) * .4) : l == G_PAVER ? vec4(g / 1.5, dFdx(g) / 1.5) : vec4(g / 1.8, dFdx(g) / 1.8); }
`
// The eye gets used to the colour of the light: without this a red evening sun paints every wall red.
const EYE = `
#if NUM_DIR_LIGHTS > 0
 { vec3 sl = directionalLights[0].color; diffuseColor.rgb *= pow(clamp(light(sl) / max(sl, vec3(.0001)), .5, 3.), vec3(.4)); }
#endif
`
type Kind = { uv: 2 | 4; color: string; light?: string; rough?: string; normal?: string; signs?: boolean; walls?: boolean; grounds?: boolean }
let kinds = 0
function paint(m: THREE.MeshStandardMaterial, k: Kind) {
  const V = k.uv === 4 ? 'vec4' : 'vec2', maps = [...k.walls ? ['tWall', 'tWallN'] : [], ...k.grounds ? ['tGround', 'tGroundN'] : []], id = 'real' + kinds++
  m.onBeforeCompile = (s, r) => {
    s.uniforms.uNight = uNight; s.uniforms.uTime = uTime; s.uniforms.uWet = uWet; s.uniforms.uBase = uBase; if (k.signs) s.uniforms.uSigns = { value: signMap() }; if (k.walls) { s.uniforms.tWall = layers(r, 'wall'); s.uniforms.tWallN = layers(r, 'wall', true); s.uniforms.uSpot = uSpot; s.uniforms.uPlain = uPlain } if (k.grounds) { s.uniforms.tGround = layers(r, 'ground'); s.uniforms.tGroundN = layers(r, 'ground', true) }
    s.vertexShader = `uniform vec2 uBase;${k.walls ? ' uniform float uSpot, uPlain; varying float vOld; flat varying float vFar; attribute vec4 aC;' : ''} attribute ${V} aU; attribute vec4 aK; varying ${V} vU; varying vec4 vKi; varying vec3 vP;\n` + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vU = aU; vKi = aK; vP = position + vec3(modelMatrix[3].x + uBase.x, 0., modelMatrix[3].z + uBase.y);' + (k.walls ? ' vOld = smoothstep(-13600., -9000., modelMatrix[3].x + uSpot); vec4 mid = modelMatrix * vec4(aC.x * 2., aK.z, aC.y * 2., 1.); vFar = step(uPlain, length(vec2(length(mid.xz - cameraPosition.xz) - aC.z * 2., max(cameraPosition.y - mid.y, 0.))));' : ''))
    s.fragmentShader = `uniform float uNight, uTime, uWet;${k.walls ? ' varying float vOld; flat varying float vFar;' : ''} varying ${V} vU; varying vec4 vKi; varying vec3 vP; vec4 vK; float gLit = 0., gRough = 0.; vec3 gGlow = vec3(0.), gBend = vec3(0.);${k.signs ? ' uniform sampler2D uSigns;' : ''}${maps.map(n => ` uniform sampler2DArray ${n};`).join('')}\n` + NOISE + (k.grounds ? STONES : '') + s.fragmentShader
      .replace('#include <color_fragment>', 'vK = floor(vKi + .5);\n' + k.color) // the numbers of a house are whole: a trace of blending between corners would be blown up to noise by hash()
      .replace('#include <alphatest_fragment>', EYE + '#include <alphatest_fragment>')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor - gRough, .08, 1.);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += clamp(gGlow, vec3(0.), vec3(30.));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (k.normal ?? ''))
  }
  m.customProgramCacheKey = () => id
  return m
}
const HOUSE = `
  int kind = int(mod(vK.x + .5, 32.)); bool roof = vK.x > 31.5; float s1 = fract(vK.y * .6180339), s2 = fract(vK.y * .7548776), s3 = fract(vK.y * .5698402), s4 = fract(vK.y * .4142135 + .2), s5 = fract(vK.y * .7320508 + .4), H = vK.z; vec3 c;
  if (vFar > .5) { // far away: a box in its colour, with dark windows by day and lamps after dark
    if (roof) c = kind == 6 ? vec3(.84, .72, .55) : kind == 0 || kind == 4 ? (s1 < .5 ? vec3(.47, .4, .36) : vec3(.55, .54, .52)) : (s3 < .7 ? vec3(.5, .46, .41) : vec3(.58, .56, .52)) * (.94 + .12 * s2);
    else {
      vec3 P[8]; P[0] = vec3(.93, .85, .67); P[1] = vec3(.92, .75, .6); P[2] = vec3(.73, .84, .72); P[3] = vec3(.93, .9, .84); P[4] = vec3(.9, .69, .66); P[5] = vec3(.66, .79, .88); P[6] = vec3(.93, .78, .48); P[7] = vec3(.87, .86, .83);
      vec2 U = max(vU, 0.); float fh = kind == 3 ? 3.7 : kind == 0 ? 2.9 : kind == 4 ? 4.2 : 3.1; vec2 q = fract(vec2(U.x, U.y / fh)), id = vec2(floor(U.x) + vK.w * 3.1, floor(U.y / fh) + vK.y), w = vec2(fwidth(U.x), fwidth(U.y) / fh) + .0001; float r = hash(id); bool glassy = kind == 3 && (s4 < .4 + .22 * (1. - vOld) || H > 26.);
      c = P[int(s1 * 7.99)]; c = mix(vec3(light(c)), c, .65 + .4 * s3) * (.76 + .14 * s2); if (kind == 0 && s4 < .52) c = s4 < .24 ? vec3(.54, .39, .32) : s4 < .38 ? vec3(.53, .51, .47) : vec3(.5, .48, .46); vec3 rock = s5 < .34 ? vec3(.5, .49, .47) : s5 < .72 ? vec3(.74, .64, .48) : vec3(.7, .6, .5); if (kind == 0 && s4 >= .7) c = s3 < .3 ? vec3(.38, .58, .66) : s3 < .5 ? vec3(.52, .68, .5) : s3 < .7 ? vec3(.8, .56, .56) : c;
      if (kind == 1 || kind == 5) { float st = vOld * (kind == 5 ? .75 : .42), v = (s4 - st) / (1. - st); if (s4 < st) c = rock * .9; else if (v >= .7 && v < .76) c = mix(vec3(.6, .53, .47), c, .5); else if (kind == 1 && v >= .76 && v < .88) c = s3 < .4 ? vec3(.7, .63, .54) : s3 < .7 ? vec3(.52, .45, .39) : vec3(.57, .61, .6); }
      if (kind == 2 && s4 > .82 && s4 <= .9) c = vec3(.62, .6, .56); if (kind == 3) c = s4 > 1. - .55 * vOld ? rock * .9 : s4 > .86 ? vec3(.6, .58, .54) : s5 < .5 ? vec3(.68, .62, .54) : vec3(.55, .52, .49); if (kind == 4 && s4 >= .7) c = s4 < .88 ? vec3(.54, .38, .31) : vec3(.54, .52, .48); if (kind == 6) c = vec3(.86, .76, .62); if (glassy) c = mix(vec3(.72, .73, .72), vec3(.45, .48, .5), s1);
      vec2 lo = glassy ? vec2(.03, .13) : kind == 0 ? vec2(.32, .42) : kind == 4 ? vec2(.12, .66) : kind == 3 ? vec2(.08, .3) : vec2(.22, .28), hi = glassy ? vec2(.97, .97) : kind == 0 ? vec2(.68, .75) : kind == 4 ? vec2(.88, .84) : kind == 3 ? vec2(.92, .78) : vec2(.8, .75);
      float win = U.x > 0. && U.y < H - .8 ? box(q, lo, hi, w) * (kind == 0 ? step(.38, r) : 1.) : 0.; vec3 pane = glassy ? (s2 < .4 ? vec3(.19, .31, .37) : s2 < .7 ? vec3(.22, .29, .27) : vec3(.17, .22, .33)) : mix(vec3(.22, .23, .23), c * .5, .35); c *= 1. - .16 * smoothstep(.9, .95, q.y) - .12 * smoothstep(H - 7., H, U.y) * s2; c = mix(c, pane, win); c *= .8 + .2 * smoothstep(0., 1.6, U.y);
      gGlow += win * step(.46, hash(id + 9.)) * (hash(id + 1.) < .3 ? vec3(.72, .86, 1.) : vec3(1., .74, .42)) * uNight * (.25 + .3 * r) + c * c * fogColor * .1; gRough = win * .4;
    }
  } else if (roof) {
    float n = soft(vU * .35) * .6 + soft(vU * 1.7) * .4, a = kind == 0 ? s2 * 3.14 : s2 * 6.; vec2 sh = vec2(dot(vU, vec2(cos(a), sin(a))), dot(vU, vec2(-sin(a), cos(a)))), hx = dFdx(sh), hy = dFdy(sh); // the direction of the sheets
    int top = 0; if (kind == 0) top = s1 < .24 ? 1 : s1 < .5 ? 2 : s1 < .74 ? 3 : s1 < .86 ? 4 : 0; else if (kind == 4) top = s1 < .7 ? 2 : s1 < .86 ? 3 : 4; else if (kind == 1 || kind == 5) top = s4 < .13 + .1 * vOld ? 2 : s4 > .9 - .14 * vOld && H < 16. ? 4 : 0; // concrete, blue plastic, sheets, rusty sheets, clay tiles
    if (kind == 6) c = vK.w > .5 ? mix(vec3(.93, .55, .2), vec3(.93, .87, .74), step(.45, s1)) : vec3(.8, .74, .63) * (.8 + .3 * n);
    else if (top == 2 || top == 3) {
      vec3 iron = vec3(.42, .3, .245) * textureGrad(tWall, vec3(sh / 2.2 + s3, W_RUST), hx / 2.2, hy / 2.2).rgb * 2., plate = textureGrad(tWall, vec3(sh / 1.8 + s3, W_SHEET), hx / 1.8, hy / 1.8).rgb * 2.; float each = hash(floor(sh / vec2(.95, 2.4)) + s2 * 90.); vec2 lap = abs(fract(sh / vec2(.95, 2.4)) - .5);
      c = s5 < .34 ? vec3(.36, .47, .58) : s5 < .62 ? vec3(.6, .6, .58) : s5 < .76 ? vec3(.42, .52, .45) : vec3(.55, .52, .47); c = mix(c * plate, iron, top == 3 ? .85 : smoothstep(.6, .82, n * .5 + each * .42 + s2 * .16) * .75) * (.84 + .3 * each); c *= 1. - .3 * smoothstep(.485, .5, max(lap.x, lap.y)) * (1. - smoothstep(.03, .2, length(hx) + length(hy)));
    } else if (top == 4) c = mix(vec3(.62, .36, .25), vec3(.45, .33, .27), s5 * .8) * textureGrad(tWall, vec3(sh / 2.6, W_CLAY), hx / 2.6, hy / 2.6).rgb * 2. * (.75 + .4 * n);
    else { // flat roofs that stood through many monsoons: bare, painted against the water, with a silver coat, or under plastic
      vec3 old = twice(tWall, vU / 3.1 + s3, W_CONCRETE), moss = twice(tWall, vU / 3.7, W_MOSS); c = s3 < .6 ? vec3(.54, .5, .45) : s3 < .7 ? vec3(.55, .43, .37) : s3 < .84 ? vec3(.66, .66, .64) : vec3(.6, .57, .5); c *= (.76 + .36 * n) * old; c = mix(c, vec3(.33, .32, .28) * moss, smoothstep(.5, .85, soft(vU * .22 + 3.) + (light(moss) - 1.) * .35) * (.35 + .35 * s2));
      if (top == 1) { float fold = soft(sh * vec2(2.5, .5)); c = mix(vec3(.16, .34, .58), vec3(.2, .42, .62), fold) * (.74 + .4 * n); vec2 st = floor(sh / 1.7); float hd = length(fract(sh / 1.7) - .5 - .2 * (hash(st) - .5)); c = mix(c, vec3(.42, .36, .31), step(hd, .09) * step(.55, hash(st + 3.))); }
    }
  } else {
    vec2 U = max(vU, 0.); float fh = kind == 3 ? 3.7 : kind == 0 ? 2.9 : kind == 4 ? 4.2 : 3.1, cw = kind == 4 ? 5. : kind == 3 ? 1.9 : 2.7, y = U.y, w0 = fwidth(U.x) + .0001, w1 = fwidth(y) / fh + .0001, fl = floor(y / fh); vec2 q = vec2(fract(U.x), fract(y / fh)), id = vec2(floor(U.x) + vK.w * 3.1, fl + vK.y), w = vec2(w0, w1), dx = vec2(dFdx(U.x), dFdx(y)), dy = vec2(dFdy(U.x), dFdy(y));
    float far = smoothstep(.22, .75, max(w0, w1)), near = 1. - smoothstep(.02, .09, max(w0, w1)), r = hash(id), last = step(H - .75, y), mir = 1.;
    // The eye and the sun as the wall sees them (along it, up, out of it): what lies deeper slides behind its edge, and edges throw shadows.
    vec3 eye = normalize(vViewPosition), Nv = normalize(vNormal); if (dot(Nv, eye) < 0.) { Nv = -Nv; mir = -1.; } vec3 Up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz, Tv = cross(Up, Nv); vec2 slip = -vec2(dot(eye, Tv) * mir / cw, dot(eye, Up) / fh) / max(dot(eye, Nv), .22) * (1. - far), bump = vec2(0.); vec3 sun = vec3(0., .6, .5);
    #if NUM_DIR_LIGHTS > 0
    sun = vec3(dot(directionalLights[0].direction, Tv) * mir, dot(directionalLights[0].direction, Up), dot(directionalLights[0].direction, Nv));
    #endif
    float lit = smoothstep(.02, .2, sun.z) * step(0., sun.y), steep = clamp(sun.y / max(sun.z, .12), 0., 3.) / fh, lean = clamp(sun.x / max(sun.y, .2), -2., 2.) * fh / cw; vec2 thrown = vec2(clamp(sun.x / max(sun.z, .12), -3., 3.) / cw, steep);
    vec3 P[8]; P[0] = vec3(.93, .85, .67); P[1] = vec3(.92, .75, .6); P[2] = vec3(.73, .84, .72); P[3] = vec3(.93, .9, .84); P[4] = vec3(.9, .69, .66); P[5] = vec3(.66, .79, .88); P[6] = vec3(.93, .78, .48); P[7] = vec3(.87, .86, .83);
    c = P[int(s1 * 7.99)]; c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .85 + .45 * s3) * (.96 + .14 * s2); vec3 trim = s2 < .5 ? vec3(.93, .89, .81) : s2 < .75 ? vec3(.57, .39, .31) : vec3(.42, .5, .55); float win = 0., lamp = 0., shop = 0.; vec3 pane = vec3(.17, .18, .18);
    if (kind == 6) { c = mix(vec3(.93, .8, .58), vec3(.9, .55, .3), step(.6, s1)); c = mix(c, vec3(.95, .91, .82), box(q, vec2(.0, .82), vec2(1., .95), w)); }
    bool glassy = kind == 3 && (s4 < .4 + .22 * (1. - vOld) || H > 26.);
    vec2 wp = vec2(U.x * cw + vK.w * 7.3, y + vK.y * 3.7); float age = .3 + .7 * s2, blot = soft(wp * vec2(.55, .4)), fine = soft(wp * 2.3), wl = 1.; vec2 gx = vec2(dx.x * cw, dx.y), gy = vec2(dy.x * cw, dy.y); // metres on the wall, and how fast they pass from pixel to pixel
    // What the house is made of. La: the layer of the photo, Sc: metres that it covers, Ph: how strong it is, Re: how deep; coat: paint on plaster.
    float La = W_PEEL, Sc = 2.4, Ph = 1., Re = 1.1; bool coat = true, iron = false, woody = false; vec3 timber = s5 < .5 ? vec3(.44, .29, .2) : s5 < .75 ? vec3(.3, .42, .36) : vec3(.36, .42, .46);
    vec3 rock = s5 < .34 ? vec3(.5, .49, .47) : s5 < .72 ? vec3(.74, .64, .48) : vec3(.7, .6, .5), tin = s5 < .4 ? vec3(.36, .47, .57) : s5 < .62 ? vec3(.62, .62, .6) : s5 < .78 ? vec3(.42, .54, .46) : vec3(.66, .6, .48); // basalt, yellow Malad stone, Porbandar stone; painted sheets
    if (kind == 0) { if (s4 < .24) { La = W_BRICK; Sc = 2.6; c = mix(vec3(.62, .44, .355), vec3(.52, .37, .315), s2) * (.86 + .2 * s3); coat = false; } else if (s4 < .38) { La = W_BLOCK; Sc = 2.; c = vec3(.57, .55, .51); coat = false; } else if (s4 < .52) iron = true; else if (s4 < .7) { La = W_PATCH; Sc = 2.1; c = mix(vec3(.66, .57, .51), c, .35); } else { La = W_FLAKE; Ph = .75; c = s3 < .3 ? vec3(.38, .58, .66) : s3 < .5 ? vec3(.52, .68, .5) : s3 < .7 ? vec3(.8, .56, .56) : c; } }
    else if (kind == 1 || kind == 5) { float st = vOld * (kind == 5 ? .75 : .42); if (s4 < st) { La = s3 < .55 ? W_STONE : W_ASHLAR; Sc = s3 < .55 ? 3. : 2.6; Re = 1.3; c = rock; coat = false; trim = mix(rock * 1.18, vec3(.86, .8, .7), .5); woody = true; } else { float v = (s4 - st) / (1. - st); woody = v < .3 * vOld; if (v < .4) La = W_PEEL; else if (v < .56) { La = W_FLAKE; Ph = .7; } else if (v < .7) { La = W_MOSS; Ph = .65; } else if (v < .76) { La = W_PATCH; c = mix(vec3(.68, .59, .52), c, .5); } else if (v < .88 && kind == 1) { La = W_MOSAIC; Sc = 1.6; c = s3 < .4 ? vec3(.78, .7, .6) : s3 < .7 ? vec3(.58, .5, .43) : vec3(.63, .68, .66); coat = false; } else if (kind == 1) { La = W_TILE; Sc = 1.27; c = mix(c, vec3(.84, .8, .72), .6); coat = false; } } }
    else if (kind == 2) { Ph = .55; if (s4 > .9) { La = W_TILE; Sc = 1.9; Ph = 1.; coat = false; } else if (s4 > .82) { La = W_CONCRETE; Ph = 1.; c = vec3(.66, .64, .6); } }
    else if (kind == 3) { coat = false; if (s4 > 1. - .55 * vOld) { La = W_STONE; Sc = 3.; c = rock; Re = 1.3; woody = s3 < .4; } else if (s4 > .86) { La = W_CONCRETE; c = vec3(.64, .62, .58); } else { La = W_ASHLAR; Sc = 2.6; Ph = .7; c = s5 < .5 ? vec3(.74, .67, .58) : vec3(.6, .56, .53); } }
    else if (kind == 4) { if (s4 < .7) iron = true; else { La = s4 < .88 ? W_BRICK : W_BLOCK; c = s4 < .88 ? vec3(.58, .41, .335) : vec3(.58, .56, .52); coat = false; } }
    else if (kind == 6 && s4 < .6) { La = W_ASHLAR; Sc = 2.6; Ph = .45; c = mix(vec3(.93, .9, .84), vec3(.85, .68, .55), step(.7, s5)); coat = false; } // marble, or pink stone
    if (iron) { La = W_SHEET; Sc = 1.8; coat = false; c = tin; }
    if (!glassy) {
      vec2 at = wp / Sc; vec3 a1 = textureGrad(tWall, vec3(at, La), gx / Sc, gy / Sc).rgb * 2.; if (coat) a1 = mix(a1, textureGrad(tWall, vec3(at * .57 + s2, La), gx / Sc * .57, gy / Sc * .57).rgb * 2., .35); a1 = mix(vec3(1.), a1, Ph); wl = clamp(light(a1), .4, 1.5);
      if (iron) { // sheets a metre wide and twice as high, lapped over each other, with rust at the laps and at the foot
        vec2 sq = vec2(.98, 2.35), sf = fract(wp / sq), sc = floor(wp / sq); float each = hash(sc + vK.y), lap = max(smoothstep(.96, .99, sf.x), smoothstep(.975, .99, sf.y)), foot = 1. - smoothstep(.1, 1.1, y), rust = smoothstep(.6, .72, blot * .55 + fine * .22 + s2 * .2 + foot * .35 + each * .2 + (1. - sf.y) * .1 - .12); vec3 ir = vec3(.45, .3, .235) * textureGrad(tWall, vec3(wp / 2.2 + each, W_RUST), gx / 2.2, gy / 2.2).rgb * 2.;
        c = mix(c * a1, ir, clamp(rust * .85 + step(.93, each) * .8, 0., 1.)) * (.84 + .28 * each); c *= 1. - .32 * lap * (1. - far); c *= 1. - .5 * (1. - smoothstep(.012, .03, length(vec2((abs(fract(wp.x * 3.) - .5)) / 3., (sf.y - .5) * 2.35)))) * near; // a row of bolts
      } else c *= a1;
      if (coat) { // plaster: patched, faded, and peeling where the house is old
        c *= .92 + .1 * blot; c = mix(c, c * vec3(.88, .86, .84), smoothstep(.46, .6, soft(wp * vec2(.23, .31) + 9.) + (wl - 1.) * .3) * .5);
        float peel = smoothstep(.68, .72, blot * .62 + fine * .38 + .04 - (wl - 1.) * .4) * step(.45, s2) * (kind == 6 ? 0. : 1.); c = mix(c, vec3(.6, .57, .52) * (.85 + .25 * fine) * wl, peel * .7);
      } else c *= .9 + .18 * blot;
      #ifdef USE_ENVMAP
      bump += (textureGrad(tWallN, vec3(at, La), gx / Sc, gy / Sc).xy * 2. - 1.) * Re * (1. - far);
      #endif
    }
    if (glassy) { // offices of glass: floors of panes in thin frames, each hung a little differently, so that each mirrors another bit of sky
      win = box(q, vec2(.03, .13), vec2(.97, .97), w); vec3 g1 = s2 < .4 ? vec3(.17, .29, .35) : s2 < .7 ? vec3(.2, .27, .25) : vec3(.15, .2, .31); pane = g1 * (.7 + .3 * r); c = mix(vec3(.72, .73, .72), vec3(.45, .48, .5), s1); c *= 1. - .35 * box(q, vec2(0., .04), vec2(1., .13), w) * (1. - far);
      pane = mix(pane, pane * 1.5 + .06, step(.8, hash(id + 7.)) * step(.55, q.y) * .7 * (1. - far)); gRough = win * .7 * (1. - far * .4); lamp = win * step(.42, hash(id + floor(U.x * .25) * .01 + 3.));
    } else if (y < H - .8) {
      vec2 lo = vec2(.24, .3), hi = vec2(.78, .74); if (kind == 0) { lo = vec2(.32, .42); hi = vec2(.68, .75); } if (kind == 4) { lo = vec2(.12, .66); hi = vec2(.88, .84); } if (kind == 6) { lo = vec2(.36, .2); hi = vec2(.64, .68); } if (kind == 3) { lo = vec2(.08, .3); hi = vec2(.92, .78); }
      if (kind == 1 || kind == 2) { float wide = step(.55, fract(s1 * 5.3)), odd = hash(vec2(floor(U.x) + vK.w, vK.y + 2.)); lo += vec2(-.1 * wide + .1 * (odd - .5), -.12 * wide * step(.5, s3)); hi += vec2(.1 * wide + .1 * (odd - .5), .04 * wide); } // every house has its own windows
      float has = kind == 0 ? step(.38, r) : 1., bal = kind == 1 || kind == 2 ? step(.62, hash(vec2(floor(U.x) + vK.w, vK.y))) * step(1., fl) : 0.; if (U.x > 0. || q.x > 0.) win = box(q, lo, hi, w) * has;
      // the little roof above each window, its shadow, the sill, and the stain that runs down from it
      float roofY = hi.y + .035, hang = max(.42 * steep, .06) + .01, under = roofY - q.y, qx = q.x + lean * under; float shade = step(0., under) * (1. - smoothstep(hang - .03, hang + .02 + w1, under)) * smoothstep(lo.x - .07, lo.x - .05, qx) * (1. - smoothstep(hi.x + .05, hi.x + .07, qx)) * has * (kind == 4 ? 0. : 1.) * (.3 + .7 * lit);
      float stain = (1. - smoothstep(0., .3, lo.y - q.y)) * step(q.y, lo.y) * smoothstep(lo.x - .03, lo.x + .02, q.x) * (1. - smoothstep(hi.x - .02, hi.x + .03, q.x)) * smoothstep(.35, .75, soft(vec2(q.x * 17. + r * 40., y * .5))) * has; c *= 1. - stain * .42 * age;
      c = mix(c, trim * .94, box(q, lo - vec2(.05, .045), vec2(hi.x + .05, lo.y), w) * .8 * has); c *= 1. - .3 * box(q, lo - vec2(.05, .085), vec2(hi.x + .05, lo.y - .045), w) * has * (1. - far);
      if (kind != 4 && kind != 6) { float slab = box(q, vec2(lo.x - .06, roofY), vec2(hi.x + .06, roofY + .035), w) * has; c = mix(c, trim * .97, slab * .85); bump.y += slab * .35 * (1. - far); }
      // the opening goes a hand deep into the wall
      vec2 p = q + slip * .2; float inn = box(p, lo, hi, w), sunny = box(p + thrown * .2, lo, hi, w + .012), rev = win * (1. - inn); c = mix(c, c * (p.y > hi.y ? .38 : p.y < lo.y ? .98 : .66), rev);
      float gf = 1. - smoothstep(.12, .45, w0 * 21.), bars = kind == 0 || kind == 4 || woody ? 0. : mix(.16, max(1. - smoothstep(.07, .1 + w.x * 21., abs(fract(q.x * 21.) - .5)), 1. - smoothstep(.05, .08 + w.y * 9., abs(fract((q.y - lo.y) * 9.) - .5))), gf); // the iron grille before the glass
      { float frame = 1. - box(p, lo + vec2(.028, .022), hi - vec2(.028, .022), w), post = 1. - smoothstep(.008, .016 + w.x, abs(p.x - (lo.x + hi.x) * .5)); vec2 pc = q + slip * .5; pane *= .8 + .5 * r; pane = mix(pane, mix(vec3(.62, .55, .46), vec3(.5, .56, .6), step(.5, hash(id + 6.))) * (.8 + .2 * sin(pc.x * 90.) * near), step(.55, hash(id + 7.)) * step(pc.x, mix(lo.x, hi.x, .25 + .5 * r)) * .62); if (woody && hash(id + 6.) < .55) { float hx = (p.x - lo.x) / (hi.x - lo.x), closed = step(hash(id + 7.) < .5 ? 0. : abs(hx - .5), .5) * step(hash(id + 8.), .75); pane = mix(pane, timber * light(textureGrad(tWall, vec3(wp.yx / .9 + r, W_WOOD), gx.yx / .9, gy.yx / .9).rgb) * 2. * (.72 + .34 * smoothstep(.1, .9, fract(p.y * fh * 14.)) * near + .14 * (1. - near)), closed); } pane *= .5 + .5 * smoothstep(hi.y, hi.y - .18, p.y); pane = mix(pane, woody ? timber * .85 : s1 < .5 ? vec3(.34, .27, .22) : vec3(.55, .56, .55), max(frame, post) * (1. - far) * .9); pane *= 1. - .4 * (1. - sunny) * lit; } // curtains, the dark top of the opening, frames, the edge of sunlight
      win *= mix(inn, 1., far); pane = mix(mix(pane, vec3(.38, .42, .43), .25 * hash(id + 5.)), s3 < .4 ? vec3(.5, .48, .44) : s3 < .7 ? vec3(.2, .18, .17) : trim * .6, bars * .8); gRough = win * .5; lamp = win * step(kind == 3 ? .3 : .46, hash(id + 9.)) * (1. - bars * .5);
      c *= 1. - shade * .42; pane *= 1. - shade * .3;
      if (bal > .5) { // balconies in some rows of rooms: a metre deep, with a door at the back and washing out to dry
        vec2 b0 = vec2(.04, .34), b1 = vec2(.96, .92), pb = q + slip * .95; float hole = box(q, b0, b1, w), back = step(.04, pb.x) * step(pb.x, .96) * step(pb.y, .92), rail = box(q, vec2(.02, .0), vec2(.98, .34), w), slats = step(.4, fract(q.x * 12.)), door = box(pb, vec2(.3, -.2), vec2(.7, .76), w), glow = 1. - smoothstep(.0, .5, .92 - steep * .95 - pb.y);
        vec3 deep = c * mix(.42, mix(.5, .78, (1. - glow) * lit), back); deep = mix(deep, pane * .8, door * back); c = mix(c, deep, hole); win = mix(win, door * back, hole) * (1. - rail); lamp = mix(lamp, door * back * step(.46, hash(id + 9.)), hole); gRough *= 1. - hole; bump *= 1. - hole;
        bool solidRail = fract(s1 * 7.7) < .55; vec3 rc = solidRail ? mix(trim, c, .3) : mix(mix(c * .4, trim * .75, slats), trim * .75, step(.3, q.y)); rc = mix(rc, mix(trim, c, .3) * .8, far); c = mix(c, rc, rail); c *= 1. - .3 * box(q, vec2(.02, .3), vec2(.98, .325), w) * near; bump.y += box(q, vec2(.02, .325), vec2(.98, .345), w) * .5 * (1. - far);
        float cn = 5., ci = floor(q.x * cn), ch = hash(vec2(ci + 3., floor(r * 997.))); float cloth = step(.5, r) * step(.28, ch) * box(vec2(fract(q.x * cn), q.y + .012 * sin(q.x * 31. + r * 9.)), vec2(.04 + .16 * ch, .2 + .26 * fract(ch * 7.)), vec2(.97 - .2 * fract(ch * 5.), .63), vec2(w.x * cn, w.y)); vec3 wash = ch < .55 ? vec3(.86, .84, .8) * (.8 + .3 * fract(ch * 13.)) : muted(.52 + .3 * cos(6.28 * (fract(ch * 17.) + vec3(0., .2, .45))), .6); c = mix(c, wash * (.88 + .12 * sin(q.x * 95.) * near), cloth * .88); win *= 1. - cloth; lamp *= 1. - cloth;
      }
      if (r > .74 && kind != 4 && kind != 6 && fl > 0. && bal < .5) { // the cooler on its bracket, with a shadow, a fan and a wet streak
        vec2 a0 = vec2(.68, .04), a1 = vec2(.965, .215); float ac = box(q, a0, a1, w); c *= 1. - .45 * box(q + thrown * .3 * lit + vec2(0., .02), a0, a1, w + .01) * (1. - ac); c *= 1. - .3 * step(q.y, .06) * box(q, vec2(.72, 0.), vec2(.75, .06), w + .01);
        vec2 fq = (q - vec2(.79, .128)) * vec2(cw, fh); float fan = length(fq), grille = 1. - smoothstep(.02, .06, w0 * cw); c = mix(c, vec3(.79, .77, .7) * (.82 + .14 * r) * (.94 + .06 * wl) * (1. - .16 * step(.87, q.x) * step(.5, fract(q.y * 70.)) * grille), ac); c = mix(c, mix(vec3(.3, .3, .29), vec3(.2) + .1 * smoothstep(-.2, .8, sin(atan(fq.y, fq.x) * 5. + fan * 14.)) + .22 * step(.8, fract(fan * 36.)) + .2 * step(fan, .035), grille), ac * smoothstep(.215, .205, fan) * .85 * (1. - far)); bump *= 1. - ac; win *= 1. - ac; lamp *= 1. - ac;
      }
      if (kind == 1 || kind == 2 || kind == 5) { // the edge of every floor, with its shadow; bands of colour; pipes from the roof to the drain
        float led = step(s3, .5), top = 1. - q.y, cs = led * (1. - smoothstep(.0, max(.14 * steep, .02) + .02 + w1, top)) * (.35 + .65 * lit) * (1. - far); c *= 1. - cs * .4 * (1. - win); c = mix(c, trim * .93, box(q, vec2(-1.), vec2(2., .042), w) * led * (1. - .5 * far)); if (kind == 2) c = mix(c, trim, step(.86, fract((U.x + vK.w) / 4.)) * .5 * (1. - win));
        float col = floor(U.x + .5), px = (U.x - col) * cw, has2 = step(.72, hash(vec2(col, vK.w + vK.y))) * step(.5, col), rad = .06; float pip = (1. - smoothstep(rad - w0 * cw * .5, rad + w0 * cw * .5, abs(px))) * has2, ps = (1. - smoothstep(.05, .1, abs(px + clamp(sun.x / max(sun.z, .3), -1., 1.) * .13))) * has2; c *= 1. - ps * .28 * (1. - pip) * lit * (1. - far); c = mix(c, mix(vec3(.5, .49, .47), vec3(.42, .28, .2), step(.6, s1)) * (.65 + .5 * sqrt(max(0., 1. - px * px / (rad * rad)))) * (1. - .3 * step(.93, fract(y / 1.6))), pip * (1. - .6 * far)); win *= 1. - pip; lamp *= 1. - pip;
      }
      if (fl < .5 && kind != 4 && kind != 6 && (kind == 0 ? s2 > .62 : s2 > .22)) { // the ground floor: shops with a painted board, a shutter or an open front full of goods
        shop = 1.; float b0 = kind == 3 ? .8 : .72, b1 = min(.98, b0 + (kind == 3 ? .15 : .2 + .06 * hash(id + 8.))), top = b0 - .02, open = step(.34, hash(id + 2.)), front = box(q, vec2(.05, .0), vec2(.95, top), w), brd = box(q, vec2(.015, b0), vec2(.985, b1), w); 
        float pick = floor(hash(id + 4.) * 63.99); vec2 cell = vec2(mod(pick, COLS), floor(pick / COLS)), grid = vec2(COLS, ROWS), sq = vec2((q.x - .015) / .97, (q.y - b0) / (b1 - b0)); vec2 gs = vec2(1. / .97, 1. / (b1 - b0) / fh) / grid;
        vec3 tone = textureLod(uSigns, (cell + .5) / grid, 6.).rgb, sign = mix(textureGrad(uSigns, (cell + clamp(sq, .012, .988)) / grid, dx * gs, dy * gs).rgb, tone, smoothstep(.1, .3, w0)); sign *= .86 + .14 * blot; // the picture of all boards; far away only its mean colour is left
        // inside, five kinds: provisions, clothes, sweets and food, phones and repairs, medicine. A back wall and two sides, a counter, a floor and a ceiling with a tube. The board and the goods belong together (signs.ts).
        int S = pick < 15.5 ? 0 : pick < 27.5 ? 1 : pick < 43.5 ? 2 : pick < 55.5 ? 3 : 4; vec2 ps = q + slip * 1.5, pk = q + slip * .45; float side = clamp(max(.05 - ps.x, ps.x - .95) * 2.5, 0., 1.), fine2 = 1. - smoothstep(.25, .7, w0 * 15.), roll = floor(r * 997.); vec2 M = vec2((ps.x + side * .7) * cw, clamp(ps.y, 0., top) * fh); vec3 goods, bulb = S < 1 || S == 2 ? vec3(1., .86, .64) : S == 1 ? vec3(1., .94, .82) : vec3(.92, 1., 1.04), mean = S == 0 ? vec3(.38, .31, .25) : S == 1 ? vec3(.42, .32, .32) : S == 2 ? vec3(.58, .49, .38) : S == 3 ? vec3(.47, .52, .56) : vec3(.62, .64, .62);
        goods = mean; if (fine2 <= 0.) {} else if (S == 0) { vec2 g = M / vec2(.18, .345), sf = fract(g), si = floor(g); float item = hash(vec2(floor(si.x / 3.) + si.y * 7., roll)), tall = .5 + .34 * hash(si + r * 50.); goods = item < .3 ? vec3(.74, .66, .52) : item < .45 ? vec3(.62, .25, .18) : item < .62 ? vec3(.75, .56, .24) : item < .74 ? vec3(.3, .42, .3) : item < .86 ? vec3(.32, .4, .5) : vec3(.5, .36, .27); // rows of the same packet, three wide, below each board
          goods = mix(vec3(.17, .14, .11), goods * (.78 + .3 * sf.y) * (1. - .3 * step(.36, sf.y / tall) * step(sf.y / tall, .6) * step(.5, item)), step(abs(sf.x - .5), .43) * step(sf.y, tall)); goods = mix(goods, vec3(.46, .37, .27), step(.92, sf.y)); vec2 sk = vec2(fract(M.x / .5) - .5, M.y); goods = mix(goods, vec3(.62, .5, .34) * (.7 + .5 * sk.y) * (.9 + .1 * sin(sk.x * 60.)), step(length(sk * vec2(1.05, .85)), .52)); } // sacks of rice on the floor
        else if (S == 1) { float hang = step(1.28, M.y), gc = floor(M.x / .1), h1 = hash(vec2(gc, roll)), len = 1.3 + .35 * hash(vec2(floor(gc / 6.), roll + 3.)); vec2 st = vec2(floor(M.x / .36), floor(M.y / .05)); vec3 dye = mix(vec3(.78, .74, .68), .45 + .24 * cos(6.28 * (hash(vec2(floor(gc / 2.), roll)) + vec3(0., .22, .42))), step(.25, h1)), fold = mix(vec3(.8, .77, .72), .48 + .26 * cos(6.28 * (hash(vec2(st.x, floor(st.y / 4.)) + roll) + .12 * hash(st) + vec3(0., .2, .4))), step(.2, hash(st + 9.)));
          goods = hang > .5 ? mix(vec3(.24, .19, .17), dye * (.62 + .45 * sin(fract(M.x / .1) * 3.14)), step(len, M.y) * step(M.y, 2.05)) : fold * (.6 + .5 * fract(M.y / .05)) * step(.04, fract(M.x / .36)) * (1. - .75 * step(.84, fract(M.y / .43))); goods = mix(goods, vec3(.7, .68, .62), step(abs(M.y - 2.08), .015)); } // shirts on a rail, folded saris in the shelves below
        else if (S == 2) { vec2 tl = fract(M / .2); goods = vec3(.74, .7, .62) * (.86 + .14 * step(.05, min(tl.x, tl.y))); vec2 jr = fract(M / vec2(.24, .42)), ji = floor(M / vec2(.24, .42)); float jh = hash(ji + roll); goods = mix(goods, jh < .35 ? vec3(.72, .2, .16) : jh < .6 ? vec3(.85, .62, .22) : jh < .8 ? vec3(.7, .46, .26) : vec3(.82, .8, .74), step(.9, M.y) * step(M.y, 1.68) * step(abs(jr.x - .5), .4) * step(jr.y, .66)); goods = mix(goods, vec3(.4, .28, .2), step(.9, M.y) * step(M.y, 1.7) * step(.93, jr.y)); // jars and boxes on two boards, and the list of prices
          vec2 mb = (M - vec2(cw * .5, 2.)) / vec2(cw * .34, .2); goods = mix(goods, mix(vec3(.16, .2, .17), vec3(.82, .8, .7), step(.45, fract(mb.y * 3.)) * step(.3, hash(floor(vec2(mb.x * 16., mb.y * 3.))))), step(max(abs(mb.x), abs(mb.y)), 1.)); }
        else if (S == 3) { vec2 g = M / vec2(.13, .21), sf = fract(g), si = floor(g); float ih = hash(si + roll); goods = vec3(.52, .6, .66); goods = mix(goods, vec3(.84, .85, .83), step(abs(sf.x - .5), .42) * step(abs(sf.y - .5), .44)); goods = mix(goods, ih < .45 ? vec3(.13, .14, .16) : .48 + .36 * cos(6.28 * (ih * 7. + vec3(0., .33, .66))), step(abs(sf.x - .5), .25) * step(abs(sf.y - .46), .3)); // covers and cables on hooks, a lit poster above
          goods = mix(goods, mix(tone, vec3(.75, .85, .95), .35 + .4 * smoothstep(.2, .8, fract(M.x / .9 + .2 * M.y))) * 1.15, step(1.72, M.y)); }
        else { vec2 g = M / vec2(.085, .235), sf = fract(g), si = floor(g); float ih = hash(vec2(floor(si.x / 2.) + si.y * 5., roll)), tall = .42 + .4 * ih; vec3 mark = ih < .3 ? vec3(.26, .5, .72) : ih < .55 ? vec3(.3, .6, .42) : ih < .75 ? vec3(.8, .42, .34) : vec3(.84, .68, .34); goods = mix(vec3(.4, .42, .42), mix(vec3(.84, .84, .81), mark, step(.3, sf.y / tall) * step(sf.y / tall, .62)) * (.84 + .2 * hash(si)), step(abs(sf.x - .5), .45) * step(sf.y, tall)); goods = mix(goods, vec3(.78, .78, .75), max(step(.9, sf.y), step(.95, fract(M.x / 1.02)))); } // small boxes, white with a band
        goods = mix(mean, goods, fine2 * (1. - .75 * step(.001, side))) * (1. - .35 * step(.001, side)); goods = mix(goods, S > 2 ? vec3(.6, .6, .57) : vec3(.38, .33, .28), step(ps.y, 0.)); goods = mix(goods, vec3(.62, .6, .55), step(top, ps.y)); goods = muted(goods, .8); float tube = step(top, ps.y) * step(abs(fract(ps.x) - .5), .3) * (1. - smoothstep(.03, .05, abs(ps.y - top - .12))); goods += tube * .5;
        float ct = S == 2 ? .38 : S == 1 ? .2 : .3, cl = pk.y / ct; if (pk.y < ct && pk.x > .12 && pk.x < (S == 2 || S == 4 ? .84 : .72)) { // the counter: wood and tins, or glass with trays, phones and boxes in it
          vec3 body = mix(tone, vec3(.6, .5, .4), .6) * (.75 - .2 * step(.92, fract(pk.x * 5.2))); if (S > 1) { vec2 tg = vec2(pk.x * cw / (S == 2 ? .3 : .13), cl * 3.), tf = fract(tg) - .5; float th = hash(floor(tg) + roll); vec3 it = S == 2 ? (th < .3 ? vec3(.92, .55, .16) : th < .5 ? vec3(.93, .87, .72) : th < .68 ? vec3(.5, .28, .16) : th < .84 ? vec3(.62, .68, .32) : vec3(.94, .76, .3)) * (.75 + .3 * step(.5, fract((tf.x + tf.y * 2.) * 4.))) : S == 3 ? vec3(.14, .15, .18) + .3 * step(.6, th) * step(abs(tf.y), .3) : mix(vec3(.85), vec3(.4, .62, .66), step(.5, th)); body = mix(mix(vec3(.75, .73, .66), it, step(max(abs(tf.x) - .02, abs(tf.y)), .4) * fine2 + (1. - fine2) * .5), vec3(.5, .47, .42), step(cl, .3)); }
          goods = mix(body, vec3(.82, .82, .78), step(.93, cl)); }
        goods *= .5 + .5 * smoothstep(1., .1, length(ps - vec2(.5, .35)));
        float strip = S == 0 || S == 2 && r > .5 ? step(.35, hash(id + 15.)) * fine2 : 0., sx = q.x * 11. + .5, hangs = strip * step(top - .1 - .22 * hash(vec2(floor(sx), r * 77.)), pk.y) * step(.16, fract(sx)) * step(fract(sx), .84); goods = mix(goods, muted(.55 + .28 * cos(6.28 * (hash(vec2(floor(sx), 5. + floor(r * 99.))) + vec3(0., .12, .3))), .75) * (.7 + .4 * step(.25, fract(pk.y * fh * 5.))), hangs * .9); // strips of packets hang in the opening
        vec3 shut = mix(vec3(.47, .5, .52), tone * .8, step(.6, hash(id + 11.)) * .7) * textureGrad(tWall, vec3(wp / 1.7 + r, W_SHUTTER), gx / 1.7, gy / 1.7).rgb * 2. * (.86 + .2 * fine); { vec3 ir = vec3(.46, .3, .225) * textureGrad(tWall, vec3(wp.yx / 1.9 + r, W_RUST), gx.yx / 1.9, gy.yx / 1.9).rgb * 2.; shut = mix(shut, ir, smoothstep(.66, .92, soft(wp * vec2(1.4, .7) + 3.) * .6 + fine * .4 + .22 * age - q.y * .35) * .6); } shut *= 1. - .5 * (1. - smoothstep(.0, .03, abs(q.y - .02)));
        float below = smoothstep(max(.3 * steep, .05) + .03, 0., top - q.y); vec3 fc = mix(shut * (1. - .45 * below), goods * .8, open); c = mix(c, c * .6, step(q.y, b0) * (1. - front) * below); c = mix(c, fc, front); c = mix(c, vec3(.16), step(top, q.y) * step(q.y, b0) * .7 * (1. - far)); c = mix(c, sign, brd); bump *= 1. - max(brd, front); win = 0.; lamp = 0.; gRough = brd * .35;
        float neon = hash(id + 13.); gGlow += (goods * goods * front * open * bulb * (1.1 + tube * 2.) * (.4 + .6 * uNight) + sign * sign * brd * (neon > .45 ? .95 : .16) * uNight) * (1. - .35 * far);
      } else if (fl < .5 && fract(U.x * .25 + s3) < .25) { float dr = box(q, vec2(.28, 0.), vec2(.72, .72), w); c = mix(c, mix(vec3(.4, .27, .19), trim * .6, s1) * (light(textureGrad(tWall, vec3(wp / 1.1, W_WOOD), gx / 1.1, gy / 1.1).rgb) * 2.) * (.8 + .2 * step(.06, abs(fract(q.x * 4.5) - .5)) * step(.05, abs(q.y - .36))), dr); win *= 1. - dr; lamp *= 1. - dr; }
    }
    // Years of rain: dark and green streaks below the roof, and a dirty foot.
    if (!glassy) { float run = smoothstep(.3, .8, soft(vec2(wp.x * 1.9, y * .13)) * .65 + soft(vec2(wp.x * 6.5, y * .22)) * .35) * smoothstep(H - 8., H, y), foot = smoothstep(.25, .8, soft(wp * vec2(.5, .8)) + .35 - y * .3) * (1. - smoothstep(.6, 2.6, y)), damp = smoothstep(.6, .8, soft(wp * vec2(.17, .12) + 40.)) * .4; float dirt = clamp((run + foot * .8 + damp) * (1.6 - .75 * wl), 0., 1.) * (kind == 6 ? .12 : coat ? .36 : .24) * age * (1. - shop * step(y, fh)); c = mix(c, c * mix(vec3(.38, .37, .34), vec3(.4, .43, .33), s3), dirt); }
    c = mix(c, trim * .9 * (.8 + .2 * blot), last * (kind == 0 || kind == 4 ? 0. : .5)); if (kind != 0 && kind != 4) { float up = H - .75 - y; c *= 1. - .3 * step(0., up) * (1. - smoothstep(.0, .12 + .2 * steep * fh * lit, up)) * (1. - far); }
    c = mix(c, pane, win); c *= .8 + .2 * smoothstep(0., 1.6, y); vec3 warm = hash(id + 1.) < .3 ? vec3(.72, .86, 1.) : vec3(1., .74, .42); gGlow += lamp * warm * uNight * (.35 + .5 * r) * mix(.45 + 1.7 * light(pane), 1., .4 * far) * (.55 + .45 * smoothstep(.2, .8, q.y));
    gGlow += c * c * mix(vec3(light(fogColor)), fogColor, .35 - .3 * smoothstep(.1, .4, fogColor.r - fogColor.b)) * (1. - win) * (.11 + .16 * exp(-y * .08)) * (1. - lit * .7) * vec3(1.1, 1., .86); // the sunny street lights up the shade
    gBend = (Tv * bump.x * mir + Up * bump.y) * (1. - win);
    #ifdef USE_FOG
    if (win > .01) { // glass gives back the sky, the haze and the roofs across the road
      vec3 pn = normalize(Nv + (Tv * (hash(id + 21.) - .5) + Up * (hash(id + 22.) - .5)) * (glassy ? .07 : .12)), R = reflect(-eye, pn); float ry = dot(R, Up), ra = dot(R, Tv) * 5. + s1 * 40., edge = 1. - max(dot(eye, pn), 0.), sky = smoothstep(-.02, .02, ry - .04 - .2 * hash(vec2(floor(ra), s1))); vec3 up = mix(fogColor, fogColor * vec3(.42, .62, .95), smoothstep(0., .7, ry)); up *= .85 + .4 * smoothstep(.45, .75, soft(vec2(ra * .7, ry * 9.)));
      gGlow += up * mix(.22, 1., sky) * win * (glassy ? .3 + .6 * pow(edge, 3.) : .07 + .5 * pow(edge, 4.));
    }
    #endif
  }
  diffuseColor.rgb = c * c * 1.06;`.replaceAll('COLS', SIGN_COLS + '.').replaceAll('ROWS', SIGN_ROWS + '.')
export const houseMat = paint(new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }), { uv: 2, color: HOUSE, signs: true, walls: true, normal: 'normal = normalize(normal + gBend);' })
houseMat.shadowSide = THREE.DoubleSide

const ROAD = `
  float across = vU.x, along = vU.y, hw = max(abs(vU.z), .01), L = vU.w, k = floor(vK.x + .5), fl = floor(vK.y + .5); bool disc = fl > 63.5; vec2 g = vP.xz; float px = max(length(dFdx(g)), length(dFdy(g))) + .001, ax = disc ? px : fwidth(across) + .001, al = disc ? px : fwidth(along) + .001; vec3 c, tar = twice(tGround, g / 2.6, G_ROAD), rough = pic(tGround, g / 1.7, G_GRAIN); vec3 rent = pic(tGround, g / 3.4, G_CRACKED);
  float tl = mix(light(tar), light(rough), .35 + .3 * smoothstep(.35, .65, soft(g * .11 + 2.))), grit = clamp(.5 + (tl - 1.) * 2., 0., 1.4), big = soft(g * .16), patchy = smoothstep(.66, .7, soft(g * .33 + 11.)), near = 1. - smoothstep(.03, .14, max(ax, al)), worn = 0., slick = 0.;
  tl = mix(tl, light(rent), smoothstep(.6, .66, soft(g * .13 + 47.)) * (k < 5.5 ? 1. : 0.)); float lay = laid(g), lane = k > 4.5 && k < 5.5 ? smoothstep(.6, .605, soft(g * .008 + 71.) + .02 * soft(g * .3)) : 0.; if (lane > .5) lay = G_PAVER; vec4 at = stone(g, lay); vec3 slab = textureGrad(tGround, vec3(at.xy, lay), vec2(length(at.zw), 0.), vec2(0., length(at.zw))).rgb * 2.;
  if (k < 3.5) { c = vec3(.425, .405, .385) * (.7 + .3 * tl) * (.88 + .2 * big); c = mix(c, vec3(.35, .34, .33) * tl, patchy * .6); worn = 1.; }
  else if (k < 5.5) { c = mix(vec3(.45, .425, .39), vec3(.54, .51, .465), big) * (.55 + .45 * tl); c = mix(c, vec3(.4, .38, .36) * tl, patchy * .5); c = mix(c, mix(vec3(.55, .5, .45), vec3(.56, .42, .35), step(.55, soft(g * .004 + 5.))) * slab * (.9 + .16 * big), lane); }
  else if (k < 6.5) c = mix(vec3(.62, .5, .42), vec3(.68, .62, .54), lay == G_SLAB ? hash(floor(g * 2.4)) : .5) * slab;
  else c = mix(vec3(.63, .52, .4), vec3(.55, .46, .35), big) * mix(pic(tGround, g / 1.9, G_MUD), twice(tGround, g / 2.5, G_EARTH), .5);
  if (disc && k < 3.5) { c *= .97; slick = .04; }
  if (!disc && k < 4.5 && hw > 1.6) { // where wheels run it is dark and smooth, with oil between them; dust gathers at the edge
    float lanes = max(2., floor(hw / 1.6 + .3)), lw = 2. * hw / lanes, lx = (fract((across + hw) / lw) - .5) * lw, tr = smoothstep(.42, .1, abs(abs(lx) - .78)) * (.55 + .45 * soft(vec2(across, along * .12))), oil = smoothstep(.5, .0, abs(lx)) * smoothstep(.45, .8, soft(vec2(lx * 2., along * .35))); c *= 1. - (tr * .1 + oil * .12) * (.4 + 1.1 * soft(g * vec2(.6, .5))) * (1. - smoothstep(.3, 1., ax)); slick = tr * .12;
    c = mix(c, vec3(.56, .5, .42) * (.85 + .2 * grit), smoothstep(hw - 1.1, hw, abs(across)) * smoothstep(.3, .7, soft(g * .7 + 5.)) * .5);
    // places that were dug up and closed again: straight sides, fresh tar, a sealed seam
    vec2 cut = vec2(floor(along / 11.), step(0., across)); float ch = hash(cut + floor(L)), cx = (.25 + .5 * hash(cut + 3.)) * hw * (cut.y * 2. - 1.), cy = (cut.x + .5) * 11. + (hash(cut + 5.) - .5) * 5.; vec2 hs = vec2(.35 + .9 * hash(cut + 7.), .6 + 2.2 * hash(cut + 9.)), cd = abs(vec2(across - cx, along - cy) + (soft(g * 2.) - .5) * .12) - hs; float ce = max(cd.x, cd.y), aa = max(ax, al), dug = step(.52, ch) * (1. - smoothstep(-aa, aa, ce)); c = mix(c, mix(vec3(.27, .27, .28), vec3(.47, .46, .45), step(.8, ch)) * (.86 + .22 * grit), dug * .8); c *= 1. - .4 * step(.52, ch) * (1. - smoothstep(.02, .04 + aa, abs(ce))) * near;
    float mw = floor(along / 34.), md = length(vec2(across - (hash(vec2(mw, floor(L))) - .5) * hw, along - (mw + .3 + .4 * hash(vec2(mw, 4.))) * 34.)), iron = 1. - smoothstep(.36 - aa, .36 + aa, md); if (k < 4.) { c *= 1. - .35 * (1. - smoothstep(.45, .62, md)); vec2 st = abs(fract(vec2(across, along) * 9.) - .5); c = mix(c, vec3(.3, .28, .27) * (1. + .5 * step(.3, max(st.x, st.y)) * near) * (md > .29 && md < .32 ? .6 : 1.), iron); slick += iron * .25; worn *= 1. - iron; }
  }
  if (k < 5.5 && near > 0.) { // cracks, in old places only, some of them filled with tar
    float zone = smoothstep(.56, .7, soft(g * .19 + 23.)); vec2 cp = g * .8 + (vec2(soft(g * 3.1), soft(g * 3.1 + 40.)) - .5) * .45; float s0 = soft(cp), open = length(vec2(soft(cp + vec2(.05, 0.)) - s0, soft(cp + vec2(0., .05)) - s0)) * 20. * .8; // how steep the noise is there: with it every crack is equally thin
    float off = abs(s0 - .5) / max(open, .12), wide = .005 + .012 * soft(g * 1.7); c *= 1. - zone * .45 * near * min(1., wide / (px * .5)) * (1. - smoothstep(wide, wide + px, off)) * smoothstep(.2, .5, open);
  }
  if (!disc && k < 5.5) {
    float m = 0., yellow = 0., a = abs(across), one = mod(fl, 2.), wear = (.45 + .55 * smoothstep(.2, .55, soft(g * 1.4))) * (1. - .75 * smoothstep(.52, .72, soft(g * 5.) * .6 + soft(g * .4 + 60.) * .4)) * mix(.75, 1., worn), za = vK.z * .1, zb = vK.w * .1, da = along, db = L - along;
    float clear = 1.; if (za > .05) clear *= smoothstep(za + 3.2, za + 3.4, da); if (zb > .05) clear *= smoothstep(zb + 3.2, zb + 3.4, db);
    if (k < 3.5) {
      float dash = step(fract(along / 6.), .45);
      if (one < .5) { float mid = k < 2.5 && hw > 5. ? smoothstep(.1, .1 - ax, abs(a - .16)) : smoothstep(.07 + ax, .07, a) * dash; yellow = mid * clear; if (hw > 6.) m += smoothstep(.07 + ax, .07, abs(a - hw * .5)) * dash * clear; }
      else if (hw > 3.) m += smoothstep(.07 + ax, .07, a) * dash * clear;
      m += smoothstep(.06 + ax, .06, abs(a - hw + .34)) * (k < 2.5 ? 1. : 0.) * clear;
      for (int i = 0; i < 2; i++) { float d = i == 0 ? da : db, z = i == 0 ? za : zb; if (z > .05) { m += step(abs(d - z), 1.5) * step(fract(across / 1.1 + .25), .52) * step(a, hw - .2); float side = i == 0 ? across : -across; m += step(abs(d - z - 2.6), .18) * (one > .5 ? 1. : step(side, 0.)) * step(a, hw - .3); } } // the crossing, and the line where drivers stop
    }
    c = mix(c, vec3(.86, .85, .8), clamp(m, 0., 1.) * wear * .85); c = mix(c, vec3(.85, .64, .2), clamp(yellow, 0., 1.) * wear * .85);
    if (fl < 1.5 || fl > 3.5) { float kerb = smoothstep(hw - .2 - ax, hw - .2, a) * step(2., hw); c = mix(c, k < 3.5 ? mix(vec3(.17), vec3(.84, .66, .2), step(fract(along * .5), .5)) : vec3(.5, .47, .42), kerb * (k < 3.5 ? 1. : .7 * smoothstep(.4, .65, soft(g * .8)) * (1. - lane)) * (1. - smoothstep(.2, .7, al)) * .9); }
  }
  c *= 1. - uWet * .36; float pool = smoothstep(.5, .58, soft(mat2(.8, .6, -.6, .8) * g * .42) * .62 + soft(g * 1.1 + 9.) * .26 + soft(g * 4.) * .12 + (1. - tl) * .15); gRough = uWet * (.45 + .3 * pool) + slick * (1. - uWet); diffuseColor.rgb = c * c * 1.05;
  #ifdef USE_FOG
  if (uWet > .02) { float low = 1. - clamp(dot(normalize(vViewPosition), normalize(vNormal)), 0., 1.), rip = soft(g * 5. + uTime * 1.4) - .5; gGlow += fogColor * uWet * (.05 + .75 * pow(low, 3.)) * mix(.25, .7 + rip * .4, pool); }
  #endif`
const LIE = (map: string, at: string, k: string) => `
#ifdef USE_ENVMAP
 { vec2 b = texture(${map}, ${at}).xy * 2. - 1.; normal = normalize(normal + (viewMatrix * vec4(b.x, 0., b.y, 0.)).xyz * ${k}); }
#endif` // the bumps of a photo that lies on the ground
/** The ground lies in layers: earth, fields, footpaths, roads, tracks. They are painted from the top down, and where one has painted, those below leave the spot alone: so the costly paint is worked out once for every dot, not five times. */
const once = <T extends THREE.Material>(m: T) => { m.stencilWrite = true; m.stencilRef = 1; m.stencilFunc = THREE.NotEqualStencilFunc; m.stencilZPass = THREE.ReplaceStencilOp; return m }
const layer = (n: number, m: THREE.MeshStandardMaterial) => { once(m); m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -n; m.polygonOffsetUnits = -n * 4; return m }
const ROADS = { grounds: true, normal: LIE('tGroundN', 'vec3(vP.xz / 1.7, G_GRAIN)', '(1. - uWet * .7)') }
export const roadMat = layer(4, paint(new THREE.MeshStandardMaterial({ roughness: .95 }), { uv: 4, color: ROAD, ...ROADS }))
/** The same road on a bridge. It hides what is below it. */
export const deckMat = paint(new THREE.MeshStandardMaterial({ roughness: .95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), { uv: 4, color: ROAD, ...ROADS })
const PAVE = `
  vec2 g = vP.xz; float n = soft(g * .3), lay = laid(g); vec4 at = stone(g, lay); float lw = length(at.zw); vec3 c = lay == G_SLAB ? mix(vec3(.64, .58, .5), vec3(.65, .51, .43), step(.55, hash(floor(g * 2.4)))) : lay == G_PAVER ? mix(vec3(.6, .55, .49), vec3(.6, .43, .36), smoothstep(.45, .55, soft(g * .03 + 60.))) : vec3(.6, .56, .5);
  c *= (.88 + .22 * n) * textureGrad(tGround, vec3(at.xy, lay), vec2(lw, 0.), vec2(0., lw)).rgb * 2.; c = mix(c, vec3(.6, .53, .43) * twice(tGround, g / 2.5, G_EARTH), smoothstep(.5, .75, soft(g * .55 + 3.) * .7 + soft(g * 2.3) * .3) * .45); // dust lies in patches
  c *= 1. - uWet * .3; gRough = uWet * .35; diffuseColor.rgb = c * c * 1.05;`
export const pathMat = layer(3, paint(new THREE.MeshStandardMaterial({ roughness: .95 }), { uv: 4, grounds: true, color: PAVE, normal: `
#ifdef USE_ENVMAP
 { vec2 g = vP.xz; float lay = laid(g); vec4 at = stone(g, lay); float lw = length(at.zw); vec2 b = textureGrad(tGroundN, vec3(at.xy, lay), vec2(lw, 0.), vec2(0., lw)).xy * 2. - 1.; normal = normalize(normal + (viewMatrix * vec4(b.x, 0., b.y, 0.)).xyz); }
#endif` }))
/** The floor of the platforms: granite, two feet to a tile, worn dull where people walk and with darker stretches that were laid later. */
export const floorMat = paint(new THREE.MeshStandardMaterial({ roughness: .8 }), { uv: 4, grounds: true, normal: LIE('tGroundN', 'vec3(vP.xz / 1.8, G_GRANITE)', '.7'), color: `
  vec2 g = vP.xz; float n = soft(g * .3), late = step(.62, hash(floor(g / vec2(7.2, 3.6)))); vec3 c = mix(vec3(.66, .63, .58), vec3(.59, .56, .51), late) * pic(tGround, g / 1.8, G_GRANITE) * (.88 + .1 * hash(floor(g / .6)) + .12 * n); c = mix(c, vec3(.44, .4, .35), smoothstep(.62, .8, soft(g * 1.3) * .6 + soft(g * 5.) * .4) * .4); // stains
  c *= 1. - uWet * .15; gRough = .12 * n + uWet * .2; gGlow += c * c * light(fogColor) * .1; diffuseColor.rgb = c * c * 1.05;` })
export const landMat = layer(2, paint(new THREE.MeshStandardMaterial({ roughness: 1 }), { uv: 2, grounds: true, normal: LIE('tGroundN', 'vec3(vP.xz / 2.4, vK.x > 3.5 && vK.x != 5. ? G_MUD : G_DRY)', '.8'), color: `
  int k = int(vK.x + .5); vec2 g = vP.xz; vec3 soil = twice(tGround, g / 2.5, G_EARTH), other = twice(tGround, g / 2.3, k == 1 || k == 2 ? G_LUSH : k == 3 || k == 5 || k == 9 ? G_DRY : G_MUD); float sl = light(soil), ol = light(other), leaf = clamp(.25 + (soil.g - soil.r) * 2., 0., 1.), n = soft(g * .09); vec3 c = vec3(.63, .56, .46) * mix(soil, other, .5);
  if (k == 1) c = mix(vec3(.46, .54, .27), vec3(.6, .59, .33), n) * other; else if (k == 2) c = mix(vec3(.3, .4, .21), vec3(.43, .46, .26), n) * other; else if (k == 3) c = mix(vec3(.36, .42, .27), vec3(.45, .4, .31), smoothstep(.35, .65, n)) * other;
  else if (k == 4) c = mix(vec3(.84, .72, .52), vec3(.78, .65, .46), n) * (.8 + .2 * ol) * (1. - .16 * smoothstep(.5, .7, soft(g * .05))); else if (k == 5) c = mix(vec3(.63, .58, .36), vec3(.68, .54, .37), n) * other; else if (k == 6) { vec2 t = g * .25, e = abs(fract(t) - .5); float wear = soft(g * .045 + 12.) * .65 + soft(g * .21) * .35 + (sl - 1.) * .3; // old concrete in bays of four metres, broken up by earth and weeds, with oil on it
    c = vec3(.6, .565, .51) * (.8 + .24 * n) * light(mix(twice(tGround, g / 2.8, G_ROAD), pic(tGround, g / 2.9, G_CRACKED), smoothstep(.56, .66, soft(g * .14 + 80.)))) * (1. - .1 * smoothstep(.485, .495, max(e.x, e.y)) * (1. - smoothstep(.02, .15, fwidth(t.x)))); c = mix(c, vec3(.58, .505, .4) * soil, smoothstep(.42, .74, wear) * .8); c = mix(c, vec3(.47, .47, .3) * other, smoothstep(.58, .9, wear) * .75); c *= 1. - .22 * smoothstep(.68, .8, soft(g * .6 + 30.)); }
  else if (k == 7) { vec2 t = g / vec2(46., 31.), e = abs(fract(t) - .5); float ridge = smoothstep(.465, .48, max(e.x, e.y)); float full = hash(floor(t)); c = mix(full < .5 ? vec3(.62, .66, .66) : vec3(.82, .8, .76), vec3(.5, .42, .33) * other, ridge); gRough = (1. - ridge) * step(full, .5) * .6; }
  else if (k == 8) c = mix(vec3(.62, .49, .36), vec3(.7, .58, .43), n) * other; else if (k == 9) c = mix(vec3(.62, .57, .5), vec3(.57, .53, .45), n) * mix(vec3(1.), other, .7);
  if (k == 1 || k == 2 || k == 3 || k == 5) c = mix(c, vec3(.58, .5, .39) * soil, smoothstep(.44, .8, soft(g * .17 + 5.) + (.5 - leaf) * .22) * (k == 2 ? .4 : .8)); // trodden bare here and there
  float mire = uWet * smoothstep(.5, .7, soft(g * .5 + 9.)) * (k == 6 || k == 7 ? 0. : 1.); c *= 1. - uWet * .22 - mire * .2; gRough += mire * .55; diffuseColor.rgb = c * c * 1.05;` }))
export const waterMat = layer(2.5, paint(new THREE.MeshStandardMaterial({ roughness: .14, metalness: .04 }), { uv: 2, color: `
  float n = soft(vP.xz * .012 + uTime * .01), m = soft(vP.xz * .05 - uTime * .015), len = length(vViewPosition); vec3 eye = vViewPosition / len, up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; float low = 1. - abs(dot(eye, up)), sky = low * low * low * low;
  vec3 c = mix(vec3(.25, .39, .4), vec3(.38, .42, .37), n * .7 + m * .3); float chop = soft(vP.xz * .35 + vec2(uTime * .35, uTime * .2)) * .6 + soft(vP.xz * vec2(1.1, .8) - uTime * .5) * .4, near = 1. - smoothstep(60., 320., len); c *= 1. + (chop - .5) * .3 * near; c = mix(c, vec3(.66, .7, .68), smoothstep(.84, .9, chop) * .3 * near); // silt from the creeks, and short waves
  #ifdef USE_FOG
  gGlow += fogColor * vec3(.62, .78, .92) * sky * low * mix(.7, .45 + .6 * chop, near) * .62;
  #endif
  diffuseColor.rgb = c * c * (1.05 - .6 * sky);`,
  normal: 'float wa = sin(vP.x * .9 + uTime * .9 + sin(vP.z * .7 + uTime * .5)), wb = sin(vP.z * 1.3 - uTime * 1.2 + sin(vP.x * .6)), wc = sin(vP.x * 2.7 + vP.z * 2.1 + uTime * 1.7); normal = normalize(normal + (viewMatrix * vec4(wa * .05 + wc * .03, 0., wb * .06 - wc * .03, 0.)).xyz / (1. + length(vViewPosition) * .02));' }))
/** Concrete: flyovers, pillars and parapets. The tone comes with the shape. */
export const stoneMat = paint(new THREE.MeshStandardMaterial({ roughness: .95, side: THREE.DoubleSide }), { uv: 2, walls: true, color: 'vec2 at = vec2(vP.x + vP.z * .6, vP.y + vP.z * .8); vec3 c = vK.rgb / 255. * (.86 + .2 * soft(at * .5)) * light(twice(tWall, at / 3.3, W_CONCRETE)); c *= 1. - .3 * soft(vec2(vP.x + vP.z, vP.y * .3) * 1.7) * .6; diffuseColor.rgb = c * c * 1.1;' })
export const baseMat = once(new THREE.MeshStandardMaterial({ color: '#a8977c', roughness: 1, depthWrite: false }))
/** How far away the earth is, drawn before its paint, which comes last. */
export const earthVeil = new THREE.MeshBasicMaterial({ colorWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })
baseMat.onBeforeCompile = (s, r) => {
  s.uniforms.uWet = uWet; s.uniforms.uBase = uBase; s.uniforms.tGround = layers(r, 'ground'); s.uniforms.tGroundN = layers(r, 'ground', true)
  s.vertexShader = 'uniform vec2 uBase; varying vec2 vG;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vG = position.xz + modelMatrix[3].xz + uBase;')
  s.fragmentShader = 'uniform float uWet; uniform sampler2DArray tGround, tGroundN; varying vec2 vG;\n' + NOISE + s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + LIE('tGroundN', 'vec3(vG / 2.4, G_DRY)', '.75')).replace('#include <color_fragment>', `vec3 soil = twice(tGround, vG / 2.4, G_DRY), slabs = mix(twice(tGround, vG / 2.8, G_ROAD), pic(tGround, vG / 3.1, G_CRACKED), smoothstep(.56, .66, soft(vG * .14 + 80.))); float sl = light(soil), rl = light(slabs), leaf = clamp(.25 + (soil.g - soil.r) * 2., 0., 1.), a = soft(vG * .021) * .6 + soft(vG * .09) * .4, paved = smoothstep(.3, .6, a + (sl - 1.) * .25);
  vec3 dirt = vec3(.6, .515, .405) * soil, old = vec3(.535, .5, .445) * rl, c = mix(dirt, old, paved); // bare earth and old concrete, with weeds where nobody walks
  c = mix(c, vec3(.5, .47, .31) * soil, smoothstep(.56, .95, soft(vG * .055 + 31.) + leaf * .08) * .6); c *= (.9 + .14 * soft(vG * .4)) * (1. - uWet * .25); diffuseColor.rgb = c * c * 1.05;` + EYE)
}
/** Broken stone with sleepers in it. u: metres from the middle of the track, metres along it. */
export const bedMat = layer(5, paint(new THREE.MeshStandardMaterial({ roughness: 1 }), { uv: 2, grounds: true, normal: LIE('tGroundN', 'vec3(vP.xz / 1.5, G_BALLAST)', '1.2'), color: `
  float a = abs(vU.x), fw = fwidth(vU.y) + .001, chip = light(pic(tGround, vP.xz / 1.5, G_BALLAST)) * .5; vec3 c = vec3(.47, .425, .385) * twice(tGround, vP.xz / 1.5, G_BALLAST) * (.85 + .25 * soft(vP.xz * .3)); c = mix(c, vec3(.42, .33, .26), smoothstep(1.4, .2, a) * .35);
  float s = smoothstep(.0, fw, .13 - abs(fract(vU.y / .65) * .65 - .325)) * step(a, 1.3) * (1. - smoothstep(.12, .5, fw)); c = mix(c, vec3(.6, .57, .52) * (.85 + .2 * chip), s); c *= 1. - .35 * smoothstep(2., 2.6, a); diffuseColor.rgb = c * c * 1.05;` }))
bedMat.depthWrite = false
