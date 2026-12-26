import type { Kind } from '../scene/heard'

/** Every sound is computed here from numbers. There are no sound files. Loops join without a click. */
let seed = 7
const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, TAU = Math.PI * 2
function make(rate: number, seconds: number, peak: number, fill: (d: Float32Array, rate: number, n: number) => void, side = 1) {
  const n = Math.round(seconds * rate), all: Float32Array<ArrayBuffer>[] = []
  for (let k = 0; k < side; k++) { const d = new Float32Array(n); all.push(d); fill(d, rate, n); let m = 1e-6; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] *= peak / m }
  return all
}
/** Noise that falls with the frequency; `soft` 0 is white, near 1 is a deep rumble. The end is blended into the start. */
export const noise = (c: number, seconds: number, soft: number, side = 1) => make(c, seconds, .8, (d, rate, n) => {
  const f = Math.round(rate * .25), t = new Float32Array(n + f); let y = 0; for (let i = 0; i < n + f; i++) { y = y * soft + (r() * 2 - 1) * (1 - soft); t[i] = y }
  for (let i = 0; i < n; i++) { const k = i < f ? i / f : 1; d[i] = t[i] * Math.sqrt(k) + (i < f ? t[n + i] * Math.sqrt(1 - k) : 0) }
}, side)
/** An engine at idle, as a row of exhaust strokes: [strokes a second, cylinders, body tone, how long it rings, share of clatter, unevenness]. */
const ENGINES: Record<Kind, [number, number, number, number, number, number]> = {
  auto: [27, 1, 118, 46, .34, .34], scooter: [33, 1, 165, 62, .3, .24], car: [44, 4, 82, 38, .1, .1], taxi: [40, 4, 88, 36, .2, .16], bus: [31, 6, 58, 26, .42, .2], truck: [28, 6, 52, 24, .5, .24], van: [40, 4, 76, 34, .24, .14], metro: [40, 4, 70, 30, .1, .1],
}
export const engine = (c: number, kind: Kind) => make(c, 2, .8, (d, rate, n) => {
  const [hz, cyl, tone, ring, clatter, rough] = ENGINES[kind], strokes = hz * 2, own = Array.from({ length: cyl }, () => 1 - r() * rough), len = Math.round(rate * .11)
  for (let k = 0; k < strokes; k++) {
    const at = Math.round((k + (r() - .5) * rough * .16) * n / strokes), a = own[k % cyl] * (1 - r() * rough), f = tone * (1 + (r() - .5) * .06); let low = 0
    for (let i = 0; i < len; i++) { const t = i / rate, w = r() * 2 - 1; low = low * .55 + w * .45; d[(at + i + n) % n] += a * ((Math.sin(TAU * f * t) + .5 * Math.sin(TAU * f * 2.03 * t + .6) + .24 * Math.sin(TAU * f * 3.9 * t)) * Math.exp(-t * ring) + (w - low) * clatter * Math.exp(-t * 210) + low * .5 * Math.exp(-t * 75)) }
  }
})
/** One voice that talks without words: a buzz in the throat, shaped by the vowels of the mouth. */
function talk(d: Float32Array, rate: number, n: number, pitch: number, vol: number, busy: number) {
  const VOWELS = [[730, 1150, 2440], [530, 1840, 2480], [300, 2200, 2950], [570, 860, 2410], [330, 900, 2240], [640, 1190, 2390]]; let i = Math.round(r() * rate * .4)
  while (i < n) {
    const words = 2 + Math.floor(r() * 7); let tune = pitch * (1 + r() * .16)
    for (let w = 0; w < words && i < n; w++) {
      const [a, b, e] = VOWELS[Math.floor(r() * VOWELS.length)], len = Math.round(rate * (.09 + r() * .12)), f0 = tune, f1 = tune * (.92 + r() * .16); tune = f1 * .985; let ph = 0; const s = [0, 0, 0, 0, 0, 0], co = [a, b, e].map((f, q) => { const R = Math.exp(-Math.PI * [80, 110, 160][q] / rate); return [2 * R * Math.cos(TAU * f / rate), -R * R, 1 - R] })
      for (let k = 0; k < len; k++) { const t = k / len, f = f0 + (f1 - f0) * t; ph += f / rate; const x = (ph % 1 < .5 ? 1 - 4 * (ph % 1) ** 2 : 0) - .33 + (r() - .5) * .12; let y = 0; for (let q = 0; q < 3; q++) { const o = x * co[q][2] + co[q][0] * s[q * 2] + co[q][1] * s[q * 2 + 1]; s[q * 2 + 1] = s[q * 2]; s[q * 2] = o; y += o * [1, .7, .3][q] } d[(i + k) % n] += y * vol * Math.sin(Math.PI * Math.min(1, t * 1.04)) ** .6 }
      if (r() < .5) { const h = Math.round(rate * .045); for (let k = 0; k < h; k++) d[(i + len + k) % n] += (r() * 2 - 1) * vol * .035 * Math.sin(Math.PI * k / h) } i += len + Math.round(rate * (.02 + r() * .05))
    }
    i += Math.round(rate * (.25 + r() * 1.6 / busy))
  }
}
/** Many people talking at once, as on a platform. */
export const babble = (c: number) => make(c, 7, .8, (d, rate, n) => { for (let k = 0; k < 15; k++) talk(d, rate, n, k % 5 < 2 ? 185 + r() * 60 : 100 + r() * 45, .25 + r() ** 2, 1.3) }, 2)
/** One person talking. */
export const mumble = (c: number) => make(c, 9, .8, (d, rate, n) => talk(d, rate, n, 130, 1, 3))
/** Drops on leaves, stones and sheet metal. */
export const drops = (c: number) => make(c, 5, .8, (d, rate, n) => { for (let k = 0; k < 1500; k++) { const at = Math.floor(r() * n), f = 900 + r() ** 2 * 5200, a = r() ** 3, len = Math.round(rate * .018); for (let i = 0; i < len; i++) { const t = i / rate; d[(at + i) % n] += a * Math.sin(TAU * f * (1 + t * 9) * t) * Math.exp(-t * 330) } } }, 2)
/** Food in hot oil. */
export const sizzle = (c: number) => make(c, 3, .8, (d, rate, n) => { let y = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; y = y * .3 + w * .7; d[i] = (w - y) * .3 } for (let k = 0; k < 260; k++) { const at = Math.floor(r() * n), a = r() ** 2; for (let i = 0; i < rate * .004; i++) d[(at + i) % n] += a * (r() * 2 - 1) * Math.exp(-i / rate * 900) } })
/** Crickets: three of them, never quite together. */
export const crickets = (c: number) => make(c, 6, .8, (d, rate, n) => { for (const [f, gap, a] of [[4350, .62, 1], [4720, .81, .5], [3980, 1.13, .6]]) for (let at = r() * gap; at < 6; at += gap * (.94 + r() * .12)) for (let p = 0; p < 4; p++) { const s = Math.round((at + p * .034) * rate), len = Math.round(rate * .022); for (let i = 0; i < len; i++) d[(s + i) % n] += a * Math.sin(TAU * f * i / rate) * Math.sin(Math.PI * i / len) } }, 2)
/** The echo between tall houses and under station roofs. */
export const echo = (c: number) => make(c, 1.9, .5, (d, rate, n) => { let y = 0; for (let i = 0; i < n; i++) { const t = i / rate; y = y * .45 + (r() * 2 - 1) * .55; d[i] = t < .012 ? 0 : y * Math.exp(-t * 3.6) } for (const [t, a] of [[.031, 3], [.047, 2.2], [.083, 1.7], [.127, 1.1]]) d[Math.round((t + r() * .006) * rate)] += a * .5 }, 2)
/** All sounds by name. They are made in a worker, so that the picture never stops for them. */
export const SOUNDS: Record<string, (rate: number) => Float32Array<ArrayBuffer>[]> = {
  white: c => noise(c, 4, 0), soft: c => noise(c, 4, .9, 2), deep: c => noise(c, 5, .985), echo,
  auto: c => engine(c, 'auto'), taxi: c => engine(c, 'taxi'), car: c => engine(c, 'car'), scooter: c => engine(c, 'scooter'), bus: c => engine(c, 'bus'), truck: c => engine(c, 'truck'), van: c => engine(c, 'van'),
  sizzle, drops, crickets, mumble, babble,
}
