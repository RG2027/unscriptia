import { Effect } from 'postprocessing'
import * as THREE from 'three'

// The look of the picture: a film curve and a colour grade for each hour, worked out here once and kept as a cube of colours. One look into the cube takes the place of tone mapping and of every other change of colour, so the grade costs no more than plain tone mapping did.
const N = 32, K = 512, TOP = 14 // the cube holds light from 0 to 32, finest in the dark: place = log2(1 + 512 light) / 14
/** ev: stops brighter; warm: redder and less blue in the light parts; cool: bluer in the dark parts; lift: haze in the dark; sat: strength of the colours; con: steepness around the middle. */
type Mood = { ev: number; warm: number; cool: number; lift: number; sat: number; con: number }
const MOODS = {
  dawn: { ev: .06, warm: .022, cool: .03, lift: .012, sat: .88, con: .97 }, noon: { ev: .02, warm: .012, cool: .008, lift: .002, sat: .93, con: 1.04 }, gold: { ev: .04, warm: .02, cool: .026, lift: .005, sat: .86, con: 1.02 },
  night: { ev: .12, warm: .026, cool: .016, lift: .002, sat: .9, con: 1.05 }, rain: { ev: .05, warm: -.012, cool: .012, lift: .01, sat: .8, con: 1 },
} satisfies Record<string, Mood>
export type MoodName = keyof typeof MOODS
/** The curve of film (after H. Uchimura): a soft toe, a straight middle, a long shoulder that lets white be white. */
const P = 1, A = 1.06, M = .22, L = .34, C = 1.22, L0 = (P - M) * L / A, S0 = M + L0, S1 = M + A * L0, C2 = A * P / (P - S1)
const film = (x: number) => { const t = Math.min(1, Math.max(0, x / M)), w0 = 1 - t * t * (3 - 2 * t), w2 = x >= M + L0 ? 1 : 0, w1 = 1 - w0 - w2; return M * (x / M) ** C * w0 + (M + A * (x - M)) * w1 + (P - (P - S1) * Math.exp(-C2 * (x - S0) / P)) * w2 }
const cubes = new Map<MoodName, Float32Array>()
/** Works out one look, a slice at a time. */
function* slices(name: MoodName): Generator<void> {
  const o = new Float32Array(N ** 3 * 3), m: Mood = MOODS[name], at = Array.from({ length: N }, (_, i) => (2 ** (i / (N - 1) * TOP) - 1) / K * 2 ** m.ev), smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
  let e = 0; for (let b = 0; b < N; b++, yield) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    const q = [at[r], at[g], at[b]], l = .2126 * q[0] + .7152 * q[1] + .0722 * q[2] + 1e-6, fl = film(l)
    // Half of it as film does it, each colour by itself, which washes out what is too bright; half with the hue kept.
    const over = smooth(.7, 5, Math.max(...q)); let c = q.map(v => { const own = film(v), kept = Math.min(1.2, v * fl / l); return own * (.55 + .45 * over) + kept * (.45 - .45 * over) })
    let y = Math.min(1, .2126 * c[0] + .7152 * c[1] + .0722 * c[2]); const vivid = m.sat * (1 - .25 * smooth(.35, 1, (Math.max(...c) - Math.min(...c)) / (Math.max(...c) + .001)) * smooth(.05, .4, y)); const blue = smooth(.02, .3, (c[2] - Math.max(c[0], c[1])) / (Math.max(...c) + .001)) * (1 - smooth(.12, .45, y)); c = c.map(v => y + (v - y) * vivid * (1 - .26 * blue)) // the strongest paints lose most: they are what looks drawn. Shade is less blue than the light of the sky makes it: an eye gets used to that
    const s = Math.sqrt(y), dark = (1 - s) ** 2 * smooth(0, .12, s), light = s * (1 - smooth(.8, 1, s)); const tone = [m.warm * light - m.cool * .6 * dark, m.warm * .25 * light, -m.warm * light + m.cool * dark]
    for (let i = 0; i < 3; i++) { let v = Math.sqrt(Math.min(1, Math.max(0, c[i]))); v = v + (v - .45) * (m.con - 1) * 4 * v * (1 - v); v = v * (1 - m.lift) + m.lift; o[e++] = Math.min(1, Math.max(0, v + tone[i])) }
  }
  cubes.set(name, o)
}
function cube(name: MoodName) { if (!cubes.has(name)) for (const _ of slices(name)) void _; return cubes.get(name)! }
let ahead: Generator<void> | null = null
/** The looks of the other hours are made in good time, a slice in a frame. */
let turn = 0
function prepare() { if (++turn % 5) return; if (ahead?.next().done === false) return; const next = (Object.keys(MOODS) as MoodName[]).find(k => !cubes.has(k)); ahead = next ? slices(next) : null }
/** How much of each look an hour has. */
export function moodOf(h: number, wet: number, grey: number): Record<MoodName, number> {
  const s = THREE.MathUtils.smoothstep, night = h < 12 ? 1 - s(h, 4.9, 6.1) : s(h, 18.7, 20), dawn = h < 12 ? (1 - night) * (1 - s(h, 7, 9.4)) : 0, gold = h > 12 ? (1 - night) * s(h, 15.6, 17.4) : 0, r = Math.min(.9, Math.max(wet * .85, grey * .55)) * (1 - night * .55)
  const out = { dawn, noon: 1 - night - dawn - gold, gold, night, rain: 0 }; for (const k of ['dawn', 'noon', 'gold', 'night'] as const) out[k] *= 1 - r; out.rain = r; return out
}
/** The same curve and the most of the same grade in a few plain steps, for low quality: no cube to look into. It smooths the edges in the same go, after the short form of FXAA (T. Lottes): five looks at the picture where nothing is to be smoothed, nine at an edge. That takes the place of two passes over the whole picture. */
export class PlainGrade extends Effect {
  constructor() {
    super('PlainGrade', `uniform vec3 uGain, uHazy; uniform float uSat;
      vec3 graded(vec3 c) { c = max(c, vec3(0.)) * uGain; c = c * (1.943 * c + .677) / (c * (2.003 * c + .173) + 1.); return mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, uSat) + uHazy; }
      vec3 look(vec2 at) { return sqrt(max(graded(texture2D(inputBuffer, at).rgb), vec3(0.))); } // light as the eye sees it
      float bright(vec3 c) { float l = dot(c, vec3(.299, .587, .114)); return l / (l + .28); } // about the same, for a first look
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec2 h = texelSize * .5; float m = bright(inputColor.rgb), a = bright(texture2D(inputBuffer, uv + vec2(-h.x, h.y)).rgb), b = bright(texture2D(inputBuffer, uv + h).rgb), d = bright(texture2D(inputBuffer, uv - h).rgb), e = bright(texture2D(inputBuffer, uv + vec2(h.x, -h.y)).rgb), lo = min(m, min(min(a, b), min(d, e))), hi = max(m, max(max(a, b), max(d, e)));
        if (hi - lo < max(.05, hi * .12)) { outputColor = vec4(graded(inputColor.rgb), 1.); return; }
        vec2 way = vec2(d + e - a - b, b + e - a - d); way *= 1. / (min(abs(way.x), abs(way.y)) + max((a + b + d + e) * .03125, .0078)); way = clamp(way, -8., 8.) * texelSize;
        vec3 p = .5 * (look(uv - way / 6.) + look(uv + way / 6.)), q = p * .5 + .25 * (look(uv - way * .5) + look(uv + way * .5)); float k = bright(q * q); q = k < lo - .02 || k > hi + .02 ? p : q; outputColor = vec4(q * q, 1.); }`,
      { uniforms: new Map<string, THREE.Uniform>([['uGain', new THREE.Uniform(new THREE.Vector3(1, 1, 1))], ['uHazy', new THREE.Uniform(new THREE.Vector3())], ['uSat', new THREE.Uniform(1)]]) })
  }
  mood(h: number, wet: number, grey: number) {
    const w = moodOf(h, wet, grey), g = this.uniforms.get('uGain')!.value as THREE.Vector3, z = this.uniforms.get('uHazy')!.value as THREE.Vector3; let sat = 0, ev = 0, warm = 0, lift = 0; for (const k of Object.keys(w) as MoodName[]) { const m: Mood = MOODS[k]; sat += m.sat * w[k]; ev += m.ev * w[k]; warm += m.warm * w[k]; lift += m.lift * w[k] }
    const b = 1.06 * 2 ** ev; g.set(b * (1 + warm * 1.8), b * (1 + warm * .4), b * (1 - warm * 1.8)); z.setScalar(lift * lift * 2); this.uniforms.get('uSat')!.value = sat
  }
}
export class Grade extends Effect {
  private map = new THREE.Data3DTexture(new Uint8Array(N ** 3 * 4).fill(255), N, N, N); private now: Record<MoodName, number> | null = null
  constructor(rim = .34) {
    super('Grade', `uniform lowp sampler3D tCube; uniform float uRim, uLight;
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) { vec2 d = uv - .5; float e = dot(d, d); vec3 c = max(inputColor.rgb, vec3(0.)) * uLight * (1. - uRim * smoothstep(.12, .62, e));
        c = texture(tCube, log2(1. + ${K}. * c) * ${((N - 1) / N / TOP).toFixed(8)} + ${(.5 / N).toFixed(8)}).rgb + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) * .0035; outputColor = vec4(c * c, 1.); }`, // a trace of grain, less than one step of the screen: no rings in the evening sky
      { uniforms: new Map<string, THREE.Uniform>([['tCube', new THREE.Uniform(null)], ['uRim', new THREE.Uniform(rim)], ['uLight', new THREE.Uniform(1.06)]]) })
    const t = this.map; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; this.uniforms.get('tCube')!.value = t
  }
  /** Mixes the looks of the hour into the one cube that the picture reads. */
  mood(h: number, wet: number, grey: number) {
    prepare(); const w = moodOf(h, wet, grey), names = Object.keys(w) as MoodName[], old = this.now; if (old && names.every(k => Math.abs(old[k] - w[k]) < .02)) return; this.now = w
    const used = names.filter(k => w[k] > .004).map(k => [cube(k), w[k]] as const), all = used.reduce((s, q) => s + q[1], 0), d = this.map.image.data as Uint8Array; for (let i = 0, j = 0, n = N ** 3; i < n; i++, j += 3) for (let c = 0; c < 3; c++) { let v = 0; for (const [o, k] of used) v += o[j + c] * k; d[i * 4 + c] = v / all * 255 + .5 } this.map.needsUpdate = true
  }
  dispose() { this.map.dispose(); super.dispose() }
}
