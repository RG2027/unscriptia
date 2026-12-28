import type { Out } from './sites'
// The flag of India as the Flag Code has it: two high and three wide, three equal stripes, and in the middle of the white one the Ashoka Chakra in navy blue with 24 spokes. It is a cloth of some
// strips; its picture is worked out in the paint of the yards (siteMat in tiles.ts, kind 16), so it is sharp from near, the same from both sides, and moves in the wind without any work here.
export const TIRANGA = 16
const STEPS = 12
/** Hangs a flag on a pole: x, z its pole, y its upper edge, h its height, and the way the wind takes it. */
export function hoist(o: Out, x: number, y: number, z: number, h: number, dx = 1, dz = 0, seed = 0) {
  const e = o.p.length / 3; for (let i = 0; i <= STEPS; i++) for (const v of [0, 1]) { const u = i / STEPS * 1.5; o.p.push(x + dx * u * h, y - h + v * h, z + dz * u * h); o.n.push(-dz * 127, 0, dx * 127, 0); o.u.push(u, v); o.k.push(seed & 255, Math.min(255, Math.round(h * 50)), 0, TIRANGA) }
  for (let i = 0; i < STEPS; i++) { const a = e + i * 2; o.i.push(a, a + 2, a + 3, a, a + 3, a + 1) }
}
/** Moves the cloth: most at its free end, which also hangs a little. `aU` is the place on the flag in heights of it. */
export const FLAG_MOVES = `if (aK.w > 15.5 && aK.w < 16.5) { float h = aK.y / 50., b = aU.x * 5.2 - uTime * 4.6 + aK.x * .7, far_ = min(aU.x * 1.4, 1.); transformed += normal * (sin(b) * .13 + sin(b * 1.7 + 1.3) * .045 + .05 * sin(uTime * .7 + aK.x)) * far_ * h; transformed.y -= (aU.x * aU.x * .035 + .02 * sin(uTime * 1.1 + aK.x) * aU.x) * h; }
 #include <project_vertex>
 if (aK.w > 15.5 && aK.w < 16.5) transformed = position; // its shadow is that of the still cloth, or it would throw stripes on itself`
export const FLAG_PAINT = `vec3 tiranga(vec2 q, float t, float seed) {
      float w = max(fwidth(q.x), fwidth(q.y)) * .7 + 1e-4; vec3 c = mix(vec3(.018, .43, .21), vec3(.985, .985, .97), smoothstep(-w, w, q.y - 1. / 3.)); c = mix(c, vec3(1., .42, .11), smoothstep(-w, w, q.y - 2. / 3.));
      vec2 p = q - vec2(.75, .5); float r = length(p), R = .154, a = atan(p.x, p.y) / 6.2831853 * 24., s = abs(fract(a + .5) - .5) / 24. * 6.2831853 * r;
      float ink = 1. - smoothstep(-w, w, abs(r - R * .945) - R * .055); ink = max(ink, 1. - smoothstep(-w, w, r - R * .17)); ink = max(ink, (1. - smoothstep(-w, w, s - R * mix(.034, .012, r / R))) * step(r, R) * clamp(R * .06 / w, .3, 1.));
      float e = abs(fract(a) - .5) / 24. * 6.2831853 * R * .89; ink = max(ink, 1. - smoothstep(-w, w, length(vec2(e, r - R * .89)) - R * .034)); c = mix(c, vec3(.03, .05, .5), ink);
      float b = q.x * 5.2 - t * 4.6 + seed * .7, fold = cos(b) * .52 + cos(b * 1.7 + 1.3) * .3; c *= .94 + .13 * fold * min(q.x * 1.4, 1.); c *= 1. - .05 * smoothstep(.02, .0, min(q.x, 1.5 - q.x)); return c; }\n`
