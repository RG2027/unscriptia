import * as THREE from 'three'
import { uNight, uTime } from '../geo'
import { SIGN_COLS, SIGN_ROWS, signMap } from './signs'

// The paint of the real map. Every house is only a few triangles; windows, shops, signs of age and lamplight are painted by these small programs.
/** 0 dry to 1 raining: roads get darker and shine. */
export const uWet = { value: 0 }
const NOISE = `
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  vec3 muted(vec3 c, float k) { return mix(vec3(dot(c, vec3(.35, .5, .15))) * vec3(1.03, 1., .94), c, k); }
  float box(vec2 p, vec2 lo, vec2 hi, vec2 w) { vec2 a = smoothstep(lo - w, lo + w, p) * (1. - smoothstep(hi - w, hi + w, p)); return a.x * a.y; }
`
type Kind = { uv: 2 | 4; color: string; light?: string; rough?: string; normal?: string; signs?: boolean }
function paint(m: THREE.MeshStandardMaterial, k: Kind) {
  const V = k.uv === 4 ? 'vec4' : 'vec2'
  m.onBeforeCompile = s => {
    s.uniforms.uNight = uNight; s.uniforms.uTime = uTime; s.uniforms.uWet = uWet; if (k.signs) s.uniforms.uSigns = { value: signMap() }
    s.vertexShader = `attribute ${V} aU; attribute vec4 aK; varying ${V} vU; varying vec4 vK; varying vec3 vP;\n` + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vU = aU; vK = aK; vP = position;')
    s.fragmentShader = `uniform float uNight, uTime, uWet; varying ${V} vU; varying vec4 vK; varying vec3 vP; float gLit = 0., gRough = 0.; vec3 gGlow = vec3(0.), gBend = vec3(0.);${k.signs ? ' uniform sampler2D uSigns;' : ''}\n` + NOISE + s.fragmentShader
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
    float fh = kind == 3 ? 3.7 : kind == 0 ? 2.9 : kind == 4 ? 4.2 : 3.1, cw = kind == 4 ? 5. : kind == 3 ? 1.9 : 2.7, y = vU.y, w0 = fwidth(vU.x) + .0001, w1 = fwidth(y) / fh + .0001, fl = floor(y / fh); vec2 q = vec2(fract(vU.x), fract(y / fh)), id = vec2(floor(vU.x) + vK.w * 3.1, fl + vK.y), w = vec2(w0, w1), dx = vec2(dFdx(vU.x), dFdx(y)), dy = vec2(dFdy(vU.x), dFdy(y));
    float far = smoothstep(.22, .75, max(w0, w1)), near = 1. - smoothstep(.02, .09, max(w0, w1)), r = hash(id), last = step(H - .75, y), mir = dx.x * dy.y - dx.y * dy.x < 0. ? -1. : 1.;
    // The eye and the sun as the wall sees them (along it, up, out of it): what lies deeper slides behind its edge, and edges throw shadows.
    vec3 eye = normalize(vViewPosition), Nv = normalize(vNormal); if (dot(Nv, eye) < 0.) Nv = -Nv; vec3 Up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz, Tv = cross(Up, Nv); vec2 slip = -vec2(dot(eye, Tv) * mir / cw, dot(eye, Up) / fh) / max(dot(eye, Nv), .22) * (1. - far), bump = vec2(0.); vec3 sun = vec3(0., .6, .5);
    #if NUM_DIR_LIGHTS > 0
    sun = vec3(dot(directionalLights[0].direction, Tv) * mir, dot(directionalLights[0].direction, Up), dot(directionalLights[0].direction, Nv));
    #endif
    float lit = smoothstep(.02, .2, sun.z) * step(0., sun.y), steep = clamp(sun.y / max(sun.z, .12), 0., 3.) / fh, lean = clamp(sun.x / max(sun.y, .2), -2., 2.) * fh / cw; vec2 thrown = vec2(clamp(sun.x / max(sun.z, .12), -3., 3.) / cw, steep);
    vec3 P[8]; P[0] = vec3(.88, .79, .62); P[1] = vec3(.86, .7, .54); P[2] = vec3(.75, .79, .68); P[3] = vec3(.86, .82, .75); P[4] = vec3(.83, .66, .6); P[5] = vec3(.67, .76, .8); P[6] = vec3(.88, .72, .42); P[7] = vec3(.72, .67, .61);
    c = P[int(s1 * 7.99)]; c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, .42 + .4 * s3) * (.86 + .16 * s2); vec3 trim = s2 < .5 ? vec3(.93, .89, .81) : s2 < .75 ? vec3(.62, .36, .27) : vec3(.42, .5, .55); float win = 0., lamp = 0., shop = 0.; vec3 pane = vec3(.13, .18, .21);
    if (kind == 0) { if (s3 < .3) c = vec3(.6, .38, .3) * (.86 + .28 * hash(floor(vec2(vU.x * 9., y * 9.)))); else if (s3 < .45) c = vec3(.38, .55, .62); else if (s3 > .85) c = vec3(.52, .66, .5); }
    if (kind == 4) { c = mix(vec3(.66, .66, .63), vec3(.5, .58, .62), step(.5, s1)); c *= .93 + .07 * sin(vU.x * 40.) * (1. - smoothstep(.02, .1, w0)); }
    if (kind == 6) { c = mix(vec3(.93, .8, .58), vec3(.9, .55, .3), step(.6, s1)); c = mix(c, vec3(.95, .91, .82), box(q, vec2(.0, .82), vec2(1., .95), w)); }
    bool glassy = kind == 3 && (s3 < .62 || H > 26.);
    vec2 wp = vec2(vU.x * cw + vK.w * 7.3, y + vK.y * 3.7); float age = .3 + .7 * s2, blot = soft(wp * vec2(.55, .4)), fine = soft(wp * 2.3); // metres on the wall
    if (!glassy && kind != 4) { // plaster: patched, faded, and peeling where the house is old
      c *= .9 + .1 * blot + .1 * fine; c = mix(c, c * vec3(.86, .85, .84), smoothstep(.5, .56, soft(wp * vec2(.23, .31) + 9.)) * .55);
      float peel = smoothstep(.66, .69, blot * .62 + fine * .38 + soft(wp * 9.) * .12 * near) * step(.45, s2) * (kind == 6 ? 0. : 1.); c = mix(c, vec3(.6, .57, .52) * (.85 + .25 * fine), peel * .75);
      #ifdef USE_ENVMAP
      if (near > 0.) { vec2 e = wp * 5.; float h0 = soft(e); bump += (h0 - vec2(soft(e + vec2(.25, 0.)), soft(e + vec2(0., .25)))) * .3 * near; }
      #endif
    }
    if (glassy) { // offices of glass: floors of panes in thin frames, each hung a little differently, so that each mirrors another bit of sky
      win = box(q, vec2(.03, .13), vec2(.97, .97), w); vec3 g1 = s2 < .4 ? vec3(.17, .29, .35) : s2 < .7 ? vec3(.2, .27, .25) : vec3(.15, .2, .31); pane = g1 * (.7 + .3 * r); c = mix(vec3(.72, .73, .72), vec3(.45, .48, .5), s1); c *= 1. - .35 * box(q, vec2(0., .04), vec2(1., .13), w) * (1. - far);
      pane = mix(pane, pane * 1.5 + .06, step(.8, hash(id + 7.)) * step(.55, q.y) * .7 * (1. - far)); gRough = win * .7 * (1. - far * .4); lamp = win * step(.42, hash(id + floor(vU.x * .25) * .01 + 3.));
    } else if (y < H - .8) {
      vec2 lo = vec2(.24, .3), hi = vec2(.78, .74); if (kind == 0) { lo = vec2(.32, .42); hi = vec2(.68, .75); } if (kind == 4) { lo = vec2(.12, .66); hi = vec2(.88, .84); } if (kind == 6) { lo = vec2(.36, .2); hi = vec2(.64, .68); } if (kind == 3) { lo = vec2(.08, .3); hi = vec2(.92, .78); }
      if (kind == 1 || kind == 2) { float wide = step(.55, fract(s1 * 5.3)), odd = hash(vec2(floor(vU.x) + vK.w, vK.y + 2.)); lo += vec2(-.1 * wide + .1 * (odd - .5), -.12 * wide * step(.5, s3)); hi += vec2(.1 * wide + .1 * (odd - .5), .04 * wide); } // every house has its own windows
      float has = kind == 0 ? step(.38, r) : 1., bal = kind == 1 || kind == 2 ? step(.62, hash(vec2(floor(vU.x) + vK.w, vK.y))) * step(1., fl) : 0.; if (vU.x > 0. || q.x > 0.) win = box(q, lo, hi, w) * has;
      // the little roof above each window, its shadow, the sill, and the stain that runs down from it
      float roofY = hi.y + .035, hang = max(.42 * steep, .06) + .01, under = roofY - q.y, qx = q.x + lean * under; float shade = step(0., under) * (1. - smoothstep(hang - .03, hang + .02 + w1, under)) * smoothstep(lo.x - .07, lo.x - .05, qx) * (1. - smoothstep(hi.x + .05, hi.x + .07, qx)) * has * (kind == 4 ? 0. : 1.) * (.3 + .7 * lit);
      float stain = (1. - smoothstep(0., .3, lo.y - q.y)) * step(q.y, lo.y) * smoothstep(lo.x - .03, lo.x + .02, q.x) * (1. - smoothstep(hi.x - .02, hi.x + .03, q.x)) * smoothstep(.35, .75, soft(vec2(q.x * 17. + r * 40., y * .5))) * has; c *= 1. - stain * .42 * age;
      c = mix(c, trim * .94, box(q, lo - vec2(.05, .045), vec2(hi.x + .05, lo.y), w) * .8 * has); c *= 1. - .3 * box(q, lo - vec2(.05, .085), vec2(hi.x + .05, lo.y - .045), w) * has * (1. - far);
      if (kind != 4 && kind != 6) { float slab = box(q, vec2(lo.x - .06, roofY), vec2(hi.x + .06, roofY + .035), w) * has; c = mix(c, trim * .97, slab * .85); bump.y += slab * .35 * (1. - far); }
      // the opening goes a hand deep into the wall
      vec2 p = q + slip * .2; float inn = box(p, lo, hi, w), sunny = box(p + thrown * .2, lo, hi, w + .012), rev = win * (1. - inn); c = mix(c, c * (p.y > hi.y ? .38 : p.y < lo.y ? .98 : .66), rev);
      float bars = kind == 0 || kind == 4 ? 0. : (1. - smoothstep(.0, .06 + w.x * 2., abs(fract(q.x * 9.) - .5) - .36)) * (1. - smoothstep(.02, .1, w0));
      { float frame = 1. - box(p, lo + vec2(.028, .022), hi - vec2(.028, .022), w), post = 1. - smoothstep(.008, .016 + w.x, abs(p.x - (lo.x + hi.x) * .5)); vec2 pc = q + slip * .5; pane *= .8 + .5 * r; pane = mix(pane, mix(vec3(.62, .55, .46), vec3(.5, .56, .6), step(.5, hash(id + 6.))) * (.8 + .2 * sin(pc.x * 90.) * near), step(.55, hash(id + 7.)) * step(pc.x, mix(lo.x, hi.x, .25 + .5 * r)) * .62); pane *= .5 + .5 * smoothstep(hi.y, hi.y - .18, p.y); pane = mix(pane, s1 < .5 ? vec3(.34, .27, .22) : vec3(.55, .56, .55), max(frame, post) * (1. - far) * .9); pane *= 1. - .4 * (1. - sunny) * lit; } // curtains, the dark top of the opening, frames, the edge of sunlight
      win *= mix(inn, 1., far); pane = mix(pane, vec3(.33, .42, .46), .25 * hash(id + 5.)) * (1. - bars * .45); gRough = win * .5; lamp = win * step(kind == 3 ? .3 : .46, hash(id + 9.)) * (1. - bars * .3);
      c *= 1. - shade * .42; pane *= 1. - shade * .3;
      if (bal > .5) { // balconies in some rows of rooms: a metre deep, with a door at the back and washing out to dry
        vec2 b0 = vec2(.04, .34), b1 = vec2(.96, .92), pb = q + slip * .95; float hole = box(q, b0, b1, w), back = step(.04, pb.x) * step(pb.x, .96) * step(pb.y, .92), rail = box(q, vec2(.02, .0), vec2(.98, .34), w), slats = step(.4, fract(q.x * 12.)), door = box(pb, vec2(.3, -.2), vec2(.7, .76), w), glow = 1. - smoothstep(.0, .5, .92 - steep * .95 - pb.y);
        vec3 deep = c * mix(.42, mix(.5, .78, (1. - glow) * lit), back); deep = mix(deep, pane * .8, door * back); c = mix(c, deep, hole); win = mix(win, door * back, hole) * (1. - rail); lamp = mix(lamp, door * back * step(.46, hash(id + 9.)), hole); gRough *= 1. - hole;
        bool solidRail = fract(s1 * 7.7) < .55; vec3 rc = solidRail ? mix(trim, c, .3) : mix(mix(c * .4, trim * .75, slats), trim * .75, step(.3, q.y)); rc = mix(rc, mix(trim, c, .3) * .8, far); c = mix(c, rc, rail); c *= 1. - .3 * box(q, vec2(.02, .3), vec2(.98, .325), w) * near; bump.y += box(q, vec2(.02, .325), vec2(.98, .345), w) * .5 * (1. - far);
        float cloth = step(.45, r) * box(vec2(fract(q.x * 5.), q.y + .03 * sin(q.x * 31. + r * 9.)), vec2(.12, .36), vec2(.82, .62), vec2(w.x * 5., w.y)); vec3 wash = muted(.62 + .3 * cos(6.28 * (hash(vec2(floor(q.x * 5.), r)) + vec3(0., .33, .62))), .62); c = mix(c, wash * (.88 + .12 * sin(q.x * 95.) * near), cloth * .88); win *= 1. - cloth; lamp *= 1. - cloth;
      }
      if (r > .74 && kind != 4 && kind != 6 && fl > 0. && bal < .5) { // the cooler on its bracket, with a shadow, a fan and a wet streak
        vec2 a0 = vec2(.8, .1), a1 = vec2(.985, .28); float ac = box(q, a0, a1, w); c *= 1. - .45 * box(q + thrown * .3 * lit + vec2(0., .02), a0, a1, w + .01) * (1. - ac); c *= 1. - .3 * step(q.y, .1) * box(q, vec2(.86, 0.), vec2(.9, .12), w + .01);
        vec2 fq = (q - vec2(.875, .19)) * vec2(cw, fh); float fan = length(fq); c = mix(c, vec3(.8, .8, .77) * (.9 + .1 * r), ac); c = mix(c, vec3(.22), ac * smoothstep(.2, .18, fan) * (.55 + .3 * step(.5, fract(fan * 22.)) * near) * (1. - far)); win *= 1. - ac; lamp *= 1. - ac;
      }
      if (kind == 1 || kind == 2 || kind == 5) { // the edge of every floor, with its shadow; bands of colour; pipes from the roof to the drain
        float led = step(s3, .5), top = 1. - q.y, cs = led * (1. - smoothstep(.0, max(.14 * steep, .02) + .02 + w1, top)) * (.35 + .65 * lit) * (1. - far); c *= 1. - cs * .4 * (1. - win); c = mix(c, trim * .93, box(q, vec2(-1.), vec2(2., .042), w) * led * (1. - .5 * far)); if (kind == 2) c = mix(c, trim, step(.86, fract((vU.x + vK.w) / 4.)) * .5 * (1. - win));
        float col = floor(vU.x + .5), px = (vU.x - col) * cw, has2 = step(.72, hash(vec2(col, vK.w + vK.y))) * step(.5, col), rad = .06; float pip = (1. - smoothstep(rad - w0 * cw * .5, rad + w0 * cw * .5, abs(px))) * has2, ps = (1. - smoothstep(.05, .1, abs(px + clamp(sun.x / max(sun.z, .3), -1., 1.) * .13))) * has2; c *= 1. - ps * .28 * (1. - pip) * lit * (1. - far); c = mix(c, mix(vec3(.5, .49, .47), vec3(.42, .28, .2), step(.6, s1)) * (.65 + .5 * sqrt(max(0., 1. - px * px / (rad * rad)))) * (1. - .3 * step(.93, fract(y / 1.6))), pip * (1. - .6 * far)); win *= 1. - pip; lamp *= 1. - pip;
      }
      if (fl < .5 && kind != 4 && kind != 6 && (kind == 0 ? s2 > .62 : s2 > .22)) { // the ground floor: shops with a painted board, a shutter or an open front full of goods
        shop = 1.; float b0 = kind == 3 ? .8 : .72, b1 = min(.98, b0 + (kind == 3 ? .15 : .2 + .06 * hash(id + 8.))), top = b0 - .02, open = step(.34, hash(id + 2.)), front = box(q, vec2(.05, .0), vec2(.95, top), w), brd = box(q, vec2(.015, b0), vec2(.985, b1), w); 
        float pick = floor(hash(id + 4.) * 63.99); vec2 cell = vec2(mod(pick, COLS), floor(pick / COLS)), grid = vec2(COLS, ROWS), sq = vec2((q.x - .015) / .97, (q.y - b0) / (b1 - b0)); if (mir < 0.) sq.x = 1. - sq.x; vec2 gs = vec2(mir / .97, 1. / (b1 - b0) / fh) / grid;
        vec3 tone = textureLod(uSigns, (cell + .5) / grid, 6.).rgb, sign = mix(textureGrad(uSigns, (cell + clamp(sq, .012, .988)) / grid, dx * gs, dy * gs).rgb, tone, smoothstep(.1, .3, w0)); sign *= .86 + .14 * blot; // the picture of all boards; far away only its mean colour is left
        // inside: shelves on the back wall and the sides, a counter, a floor and a ceiling with a tube
        vec2 ps = q + slip * 1.5, pk = q + slip * .45; float side = clamp(max(.05 - ps.x, ps.x - .95) * 2.5, 0., 1.); vec2 shelf = vec2((ps.x + side * .7) * 13., clamp(ps.y, 0., top) * fh * 3.4); float item = hash(floor(shelf) + r * 37.);
        vec3 goods = muted(.48 + .2 * cos(6.28 * (item * .5 + r + vec3(0., .33, .67))), .55) * vec3(1.05, .97, .85); goods *= (.5 + .5 * step(.14, fract(shelf.y))) * (.72 + .28 * step(.12, fract(shelf.x))) * (.75 + .4 * item); goods = mix(goods, vec3(.36, .3, .25), far) * (1. - .35 * step(.001, side));
        goods = mix(goods, vec3(.38, .33, .28), step(ps.y, 0.)); goods = mix(goods, vec3(.62, .6, .55), step(top, ps.y)); float tube = step(top, ps.y) * step(abs(fract(ps.x * 1.) - .5), .3) * (1. - smoothstep(.03, .05, abs(ps.y - top - .12))); goods += tube * .5;
        float count = step(pk.y, .3) * step(.16, pk.x) * step(pk.x, .72); goods = mix(goods, mix(tone, vec3(.6, .5, .4), .6) * (pk.y > .275 ? 1.15 : .75), count); goods *= .62 + .38 * smoothstep(.9, 0., length(ps - vec2(.5, .3)));
        vec3 shut = mix(vec3(.47, .5, .52), tone * .8, step(.6, hash(id + 11.)) * .7) * (.88 + .12 * sin(y * 52.) * (1. - smoothstep(.02, .08, w1 * fh))) * (.82 + .25 * fine); shut *= 1. - .5 * (1. - smoothstep(.0, .03, abs(q.y - .02)));
        float below = smoothstep(max(.3 * steep, .05) + .03, 0., top - q.y); vec3 fc = mix(shut * (1. - .45 * below), goods * .8, open); c = mix(c, c * .6, step(q.y, b0) * (1. - front) * below); c = mix(c, fc, front); c = mix(c, vec3(.16), step(top, q.y) * step(q.y, b0) * .7 * (1. - far)); c = mix(c, sign, brd); bump *= 1. - max(brd, front); win = 0.; lamp = 0.; gRough = brd * .35;
        float neon = hash(id + 13.); gGlow += (goods * front * open * vec3(1., .88, .68) * (.95 + tube * 2.) + sign * sign * brd * (neon > .45 ? 1.15 : .16)) * uNight * (1. - .35 * far);
      } else if (fl < .5 && fract(vU.x * .25 + s3) < .25) { float dr = box(q, vec2(.28, 0.), vec2(.72, .72), w); c = mix(c, mix(vec3(.34, .22, .16), trim * .5, s1) * (.8 + .2 * step(.06, abs(fract(q.x * 4.5) - .5)) * step(.05, abs(q.y - .36))), dr); win *= 1. - dr; lamp *= 1. - dr; }
    }
    // Years of rain: dark and green streaks below the roof, and a dirty foot.
    if (!glassy) { float run = smoothstep(.3, .8, soft(vec2(wp.x * 1.9, y * .13)) * .65 + soft(vec2(wp.x * 6.5, y * .22)) * .35) * smoothstep(H - 8., H, y), foot = smoothstep(.25, .8, soft(wp * vec2(.5, .8)) + .35 - y * .3) * (1. - smoothstep(.6, 2.6, y)), damp = smoothstep(.6, .8, soft(wp * vec2(.17, .12) + 40.)) * .4; float dirt = clamp(run + foot * .8 + damp, 0., 1.) * (kind == 6 ? .12 : .5) * age * (1. - shop * step(y, fh)); c = mix(c, c * mix(vec3(.38, .37, .34), vec3(.4, .43, .33), s3), dirt); }
    c = mix(c, trim * .9 * (.8 + .2 * blot), last * (kind == 0 || kind == 4 ? 0. : .5)); if (kind != 0 && kind != 4) { float up = H - .75 - y; c *= 1. - .3 * step(0., up) * (1. - smoothstep(.0, .12 + .2 * steep * fh * lit, up)) * (1. - far); }
    c = mix(c, pane, win); c *= .8 + .2 * smoothstep(0., 1.6, y); vec3 warm = hash(id + 1.) < .3 ? vec3(.72, .86, 1.) : vec3(1., .74, .42); gGlow += lamp * warm * uNight * (.4 + .5 * r) * (.55 + .45 * smoothstep(.2, .8, q.y));
    gBend = (Tv * bump.x * mir + Up * bump.y) * (1. - win);
    #ifdef USE_FOG
    if (win > .01) { // glass gives back the sky, the haze and the roofs across the road
      vec3 pn = normalize(Nv + (Tv * (hash(id + 21.) - .5) + Up * (hash(id + 22.) - .5)) * (glassy ? .07 : .12)), R = reflect(-eye, pn); float ry = dot(R, Up), ra = dot(R, Tv) * 5. + s1 * 40., edge = 1. - max(dot(eye, pn), 0.), sky = smoothstep(-.02, .02, ry - .04 - .2 * hash(vec2(floor(ra), s1))); vec3 up = mix(fogColor, fogColor * vec3(.42, .62, .95), smoothstep(0., .7, ry)); up *= .85 + .4 * smoothstep(.45, .75, soft(vec2(ra * .7, ry * 9.)));
      gGlow += up * mix(.22, 1., sky) * win * (glassy ? .3 + .6 * pow(edge, 3.) : .07 + .5 * pow(edge, 4.));
    }
    #endif
  }
  diffuseColor.rgb = c * c * 1.06;`.replaceAll('COLS', SIGN_COLS + '.').replaceAll('ROWS', SIGN_ROWS + '.')
export const houseMat = paint(new THREE.MeshStandardMaterial({ roughness: .9, side: THREE.DoubleSide }), { uv: 2, color: HOUSE, signs: true, normal: 'normal = normalize(normal + gBend);' })
houseMat.shadowSide = THREE.DoubleSide

const ROAD = `
  float across = vU.x, along = vU.y, hw = max(abs(vU.z), .01), L = vU.w, k = floor(vK.x + .5), fl = floor(vK.y + .5); bool disc = fl > 63.5; float ax = fwidth(across) + .001, al = fwidth(along) + .001; vec2 g = vP.xz; vec3 c;
  float grit = soft(g * 9.) * .5 + soft(g * 31.) * .5, big = soft(g * .16), patchy = smoothstep(.66, .7, soft(g * .33 + 11.)), near = 1. - smoothstep(.03, .14, max(ax, al)), worn = 0., slick = 0.;
  if (k < 3.5) { c = vec3(.4, .395, .4) * (.82 + .2 * grit) * (.88 + .2 * big); c = mix(c, vec3(.33, .33, .34), patchy * .6); worn = 1.; }
  else if (k < 5.5) { c = mix(vec3(.5, .47, .44), vec3(.6, .57, .52), big) * (.84 + .22 * grit); c = mix(c, vec3(.42, .4, .39), patchy * .5); }
  else if (k < 6.5) { vec2 t = g * 2.2; vec2 e = abs(fract(t) - .5); c = mix(vec3(.62, .5, .42), vec3(.68, .62, .54), hash(floor(t))) * (1. - .22 * smoothstep(.42, .48, max(e.x, e.y)) * (1. - smoothstep(.05, .3, ax * 2.2))); }
  else c = mix(vec3(.63, .52, .4), vec3(.55, .46, .35), big) * (.85 + .25 * grit);
  if (!disc && k < 4.5 && hw > 1.6) { // where wheels run it is dark and smooth, with oil between them; dust gathers at the edge
    float lanes = max(2., floor(hw / 1.6 + .3)), lw = 2. * hw / lanes, lx = (fract((across + hw) / lw) - .5) * lw, tr = smoothstep(.42, .1, abs(abs(lx) - .78)) * (.55 + .45 * soft(vec2(across, along * .12))), oil = smoothstep(.5, .0, abs(lx)) * smoothstep(.45, .8, soft(vec2(lx * 2., along * .35))); c *= 1. - (tr * .13 + oil * .16) * (1. - smoothstep(.3, 1., ax)); slick = tr * .12;
    c = mix(c, vec3(.56, .5, .42) * (.85 + .2 * grit), smoothstep(hw - 1.1, hw, abs(across)) * smoothstep(.3, .7, soft(g * .7 + 5.)) * .5);
    // places that were dug up and closed again: straight sides, fresh tar, a sealed seam
    vec2 cut = vec2(floor(along / 11.), step(0., across)); float ch = hash(cut + floor(L)), cx = (.25 + .5 * hash(cut + 3.)) * hw * (cut.y * 2. - 1.), cy = (cut.x + .5) * 11. + (hash(cut + 5.) - .5) * 5.; vec2 hs = vec2(.35 + .9 * hash(cut + 7.), .6 + 2.2 * hash(cut + 9.)), cd = abs(vec2(across - cx, along - cy) + (soft(g * 2.) - .5) * .12) - hs; float ce = max(cd.x, cd.y), aa = max(ax, al), dug = step(.52, ch) * (1. - smoothstep(-aa, aa, ce)); c = mix(c, mix(vec3(.27, .27, .28), vec3(.47, .46, .45), step(.8, ch)) * (.86 + .22 * grit), dug * .8); c *= 1. - .4 * step(.52, ch) * (1. - smoothstep(.02, .04 + aa, abs(ce))) * near;
    float mw = floor(along / 34.), md = length(vec2(across - (hash(vec2(mw, floor(L))) - .5) * hw, along - (mw + .3 + .4 * hash(vec2(mw, 4.))) * 34.)), iron = 1. - smoothstep(.36 - aa, .36 + aa, md); if (k < 4.) { c *= 1. - .35 * (1. - smoothstep(.45, .62, md)); vec2 st = abs(fract(vec2(across, along) * 9.) - .5); c = mix(c, vec3(.3, .28, .27) * (1. + .5 * step(.3, max(st.x, st.y)) * near) * (md > .29 && md < .32 ? .6 : 1.), iron); slick += iron * .25; worn *= 1. - iron; }
  }
  if (k < 5.5 && near > 0.) { // cracks, in old places only, some of them filled with tar
    float zone = smoothstep(.48, .66, soft(g * .21 + 23.)), wob = soft(g * 2.7) * .22; float c1 = abs(soft(g * .75 + wob) - .5), c2 = abs(soft(g * 1.9 + wob * 2. + 17.) - .5); float cr = max(1. - smoothstep(.006, .022 + ax * .6, c1), (1. - smoothstep(.01, .04 + ax, c2)) * smoothstep(.6, .8, zone)); c *= 1. - cr * zone * .5 * near; c *= 1. + (hash(floor(g * 60.)) - .5) * .14 * near * (1. - smoothstep(.006, .02, ax));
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
    if (fl < 1.5 || fl > 3.5) { float kerb = smoothstep(hw - .2 - ax, hw - .2, a) * step(2., hw); c = mix(c, k < 3.5 ? mix(vec3(.17), vec3(.84, .66, .2), step(fract(along * .5), .5)) : vec3(.56, .54, .5), kerb * (1. - smoothstep(.2, .7, al)) * .9); }
  }
  c *= 1. - uWet * .36; float pool = smoothstep(.5, .66, soft(g * .5)); gRough = uWet * (.45 + .3 * pool) + slick * (1. - uWet); diffuseColor.rgb = c * c * 1.05;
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
