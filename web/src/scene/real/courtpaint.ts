// Lines and colours of a court as a function of the paint, for the ground (materials.ts) and for the few courts on a roof (tiles.ts). Its own file, because both the page and the tile worker read things of courts.
/** u: metres from the middle. K: kind and tone, width and length in half metres. n, m: two noises, a wide one and a fine one. */
export const COURT_LINES = `
  vec3 courtPaint(vec2 u, vec3 K, float n, float m_) { float wide = max(fwidth(u.x), fwidth(u.y)); int kt = int(K.r + .5), kd = kt - kt / 16 * 16, tn = kt / 16; vec2 h = K.gb * .25, off = kd == 0 ? vec2(5.485, 11.885) : kd == 1 || kd == 5 ? vec2(3.05, 6.7) : kd == 2 ? vec2(7.5, 14.) : kd == 3 ? vec2(4.5, 9.) : kd == 4 ? vec2(5., 10.) : h; vec2 k = off / h, p = abs(u) * k; float a = wide * max(k.x, k.y) * .7 + .004, L = 0., lw = .026; bool in_ = p.x < off.x && p.y < off.y;
    #define LN(d, on) L = max(L, (1. - smoothstep(lw, lw + a, abs(d))) * ((on) ? 1. : 0.))
    vec3 A = tn == 0 ? vec3(.23, .45, .36) : tn == 1 ? vec3(.2, .36, .56) : vec3(.6, .33, .24), B = tn == 0 ? vec3(.52, .3, .24) : tn == 1 ? vec3(.24, .42, .34) : vec3(.27, .44, .34);
    if (kd < 8) { LN(p.x - off.x, p.y < off.y + lw); LN(p.y - off.y, p.x < off.x + lw); }
    if (kd == 0) { LN(p.x - 4.115, p.y < off.y); LN(p.y - 6.4, p.x < 4.115); LN(p.x, p.y < 6.4 || p.y > 11.78 && in_); }
    else if (kd == 1) { LN(p.x - 2.59, p.y < off.y); LN(p.y - 1.98, p.x < off.x); LN(p.y - 5.94, p.x < off.x); LN(p.x, p.y > 1.98 && in_); }
    else if (kd == 5) { LN(p.y - 2.13, p.x < off.x); LN(p.x, p.y > 2.13 && in_); if (in_ && p.y < 2.13) A = mix(A, vec3(.62, .5, .3), .6); }
    else if (kd == 2) { float r = length(p), s = length(vec2(p.x, off.y - 1.575 - p.y)), e = length(vec2(p.x, off.y - 5.8 - p.y)); LN(p.y, in_); LN(r - 1.8, in_); LN(p.x - 2.45, p.y > off.y - 5.8 && in_); LN(p.y - off.y + 5.8, p.x < 2.45); LN(e - 1.8, in_); LN(s - 6.75, p.y < off.y - 2.99); LN(p.x - 6.6, p.y > off.y - 2.99 && in_); if (in_ && p.x < 2.45 && p.y > off.y - 5.8) A = B; }
    else if (kd == 3) { LN(p.y - 3., in_); LN(p.y, in_); if (in_ && p.y < 3.) A *= 1.14; }
    else if (kd == 4) { LN(p.y - 6.95, in_); LN(p.x, p.y < 6.95); A = vec3(.18, .36, .6); B = A; }
    else if (kd == 6) { float g = min(h.x / 34., 1.); lw = .06; vec2 m = h - p; float s = length(vec2(p.x, m.y - 11. * g)); LN(p.y, in_); LN(length(p) - 9.15 * g, in_); LN(p.x - 20.16 * g, m.y < 16.5 * g && in_); LN(m.y - 16.5 * g, p.x < 20.16 * g); LN(p.x - 9.16 * g, m.y < 5.5 * g && in_); LN(m.y - 5.5 * g, p.x < 9.16 * g); LN(s - 9.15 * g, m.y > 16.5 * g); L = max(L, 1. - smoothstep(.14, .14 + a, min(s, length(p)))); vec3 dry = vec3(.62, .52, .36); float worn = smoothstep(.45, .8, n * .6 + m_ * .4 + (1. - smoothstep(0., 12. * g, min(length(vec2(p.x, m.y)), length(p)))) * .3); A = mix(vec3(.3, .43, .2) * (mod(floor(u.y / 5.5), 2.) < 1. ? 1.07 : .95), dry, worn * (tn == 1 ? .15 : .75)); B = A; L *= tn == 1 ? 1. : .72; }
    else if (kd == 7) { lw = .05; vec2 m = h - p; LN(p.y, in_); LN(m.y - 22.9 * h.y / 45.7, in_); LN(length(vec2(max(0., p.x - 1.83), m.y)) - 14.63 * h.x / 27.5, in_); A = vec3(.16, .36, .58); B = vec3(.3, .46, .34); }
    else { A = vec3(.6, .59, .56); B = A; }
    vec3 c = in_ ? A : B; c *= .84 + .2 * n + .08 * m_; return mix(c, vec3(.92, .91, .86), L * .9);
  }
`
