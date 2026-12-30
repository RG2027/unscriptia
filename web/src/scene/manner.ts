// How somebody carries himself: the walk of a sad one and of a proud one, what hands do while nothing happens, whom the eyes follow, an umbrella in the rain.
// Only numbers, added to the walk and the stand of character.ts for the few people near the camera. Nothing is asked from the server for it.
export type Joints = { hipY: number; hipRoll: number; spX: number; spY: number; spZ: number; hX: number; hY: number; hZ: number; aLx: number; aLy: number; aLz: number; fL: number; aRx: number; aRy: number; aRz: number; fR: number; /** How far the hands are turned about the forearm. */ tL: number; tR: number; lL: number; lR: number; kL: number; kR: number }
export type Manner = { kind: string; pose?: string | null; anim?: string | null; speaking: boolean; mood: string; t: number; phase: number; /** What the act is called. */ label?: string; /** How fast the body turns, radians a second. */ bend?: number; /** Where something is that catches the eye, to the left positive, or nothing. */ look?: number | null; /** 0 to 1 while a friend is greeted. */ greet?: number; rain?: boolean }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k, soft = (k: number) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k) }
/** arms: how far they swing; bounce; lean: forward; chin: down is positive. */
type Carry = { arms: number; bounce: number; lean: number; chin: number }
const PLAIN: Carry = { arms: 1, bounce: 1, lean: 0, chin: 0 }, LOW: Carry = { arms: .55, bounce: .55, lean: .05, chin: .1 }, LIGHT: Carry = { arms: 1.18, bounce: 1.35, lean: -.02, chin: -.05 }, SPENT: Carry = { arms: .5, bounce: .7, lean: .09, chin: .08 }, HARD: Carry = { arms: 1.3, bounce: 1.05, lean: .07, chin: .03 }
const CARRY: Record<string, Carry> = { sad: LOW, lonely: LOW, wistful: LOW, ashamed: { ...LOW, chin: .2 }, tired: SPENT, ill: SPENT, bored: { ...LOW, arms: .7 }, happy: LIGHT, excited: { ...LIGHT, bounce: 1.6 }, amused: LIGHT, proud: { arms: 1.05, bounce: 1.1, lean: -.05, chin: -.09 }, hopeful: LIGHT, angry: HARD, worried: { arms: .8, bounce: .9, lean: .05, chin: .05 }, restless: { ...HARD, arms: 1.15, lean: .04 } }
export const carry = (mood: string, label = ''): Carry => { const c = CARRY[mood] ?? PLAIN; return /\blate\b|hurrying|running/.test(label) ? { arms: c.arms * 1.25, bounce: c.bounce, lean: c.lean + .06, chin: c.chin } : c }
/** What the hands hold because of what somebody does: the same names as in PROPS of character.ts. */
export const holds = (label = '', anim: string | null | undefined, rain = false) => /^standing with a candle/.test(label) ? 'candle' : anim === 'write' && /^taking pictures/.test(label) ? 'camera' : anim && !/typing the story/.test(label) ? anim : /on the phone|scrolling|into the phone|filing a case on the phone/.test(label) ? 'phone' : /reading the (newspaper|morning)|reading a neighbour/.test(label) ? 'paper' : rain ? 'rain' : anim && 'phone'
/** A number from 0 to 1 that is the same for the same moment of the same person. */
const luck = (n: number, phase: number) => { const v = Math.sin(n * 127.1 + phase * 311.7) * 43758.5453; return v - Math.floor(v) }
const SPAN = 8.5
type Small = (j: Joints, k: number, t: number) => void
const to = (j: Joints, k: number, v: Partial<Joints>) => { for (const n in v) j[n as keyof Joints] = mix(j[n as keyof Joints], v[n as keyof Joints]!, k) }
/** What people do while they stand and wait, each for a few seconds. */
export const SMALL: Record<string, Small> = {
  watch: (j, k) => to(j, k, { aLx: -.66, aLy: -.7, fL: -1.5, aLz: -.05, hX: .3, hY: .1 }),
  neck: (j, k, t) => to(j, k, { aRx: -1.42, fR: -2.2 + .07 * Math.sin(t * 7), aRz: .1, hZ: .1, hX: .1 }),
  brow: (j, k, t) => to(j, k, { aRx: -1.62, fR: -2.12, aRz: .3 + .16 * Math.sin(t * 2.6), hX: .05 }),
  folded: (j, k) => to(j, k, { aLx: -.5, aRx: -.42, fL: -1.62, fR: -1.7, aLy: -1.05, aRy: 1.1, aLz: .06, aRz: -.06, spX: -.03 }),
  hip: (j, k) => to(j, k, { aRx: .34, aRy: 1.15, aRz: -.72, fR: -1.42, hipRoll: .05, spZ: -.04, lL: .03, kR: .16 }),
  stretch: (j, k) => to(j, k, { aLx: -2.72, aRx: -2.78, fL: -.5, fR: -.42, aLz: .24, aRz: -.2, spX: -.12, hX: -.22, hipY: .012 }),
  round: (j, k, t) => to(j, k, { hY: Math.sin(t * .9) * .95, spY: Math.sin(t * .9) * .26 }),
  tap: (j, k, t) => { j.kR += k * .1; j.lR -= k * (.09 + .05 * Math.max(0, Math.sin(t * 9))) },
  sleeve: (j, k, t) => to(j, k, { aLx: -.42, aLy: -.35, fL: -1.2, aRx: -.5, aRy: .85, fR: -1.45 + .1 * Math.sin(t * 5), hX: .26, hY: .1 }),
}
const ANY = ['', '', 'neck', 'folded', 'hip', 'round', 'sleeve', 'watch'], WAITS = ['watch', 'round', 'tap', 'folded', 'hip', 'round', 'watch', ''], WEARY = ['stretch', 'brow', 'neck', 'hip', '', 'brow'], UNEASY = ['watch', 'round', 'neck', 'tap', 'watch', 'folded'], SOFTLY = ['folded', '', '', 'neck', 'folded']
/** Which small thing somebody does now, and how far into it he is. */
export function small(o: Manner): [string, number] {
  const at = o.t / SPAN + o.phase * 1.7, n = Math.floor(at), f = at - n, list = o.mood === 'tired' || o.mood === 'ill' ? WEARY : o.mood === 'worried' || o.mood === 'restless' || o.mood === 'angry' ? UNEASY : o.mood === 'sad' || o.mood === 'lonely' ? SOFTLY : o.kind === 'wait' ? WAITS : ANY
  return [list[Math.floor(luck(n, o.phase) * list.length)], soft(f / .1) * soft((.74 - f) / .12)]
}
/** Everything on top of the plain walk or stand. `free`: the hands hold nothing. */
export function manner(j: Joints, o: Manner, walking: boolean, free: boolean) {
  const { t, phase } = o, sin = Math.sin
  if (o.bend) { const b = clamp(o.bend, -2.6, 2.6); j.hY += clamp(b * .2, -.45, .45); if (walking) { j.hipRoll -= b * .022; j.spZ -= b * .02 } } // the head goes first into a turn, and the body leans into it
  const sits = o.pose === 'sit', idle = !walking && !sits && free && (o.kind === 'look' || o.kind === 'wait' || o.kind === 'idle') && !o.greet
  if (idle) { const [what, k] = small(o); if (k > .001) SMALL[what]?.(j, k, t); const side = sin(t * .21 + phase) > 0 ? 1 : -1; j.hipRoll += side * .02; if (side > 0) j.kR += .07; else j.kL += .07 } // the weight rests on one leg
  if (sits && free && o.kind !== 'talk') {
    const way = Math.floor(luck(3, phase) * 4), low = o.mood === 'sad' || o.mood === 'lonely' || o.mood === 'worried'
    if (low) to(j, 1, { spX: .38, aLx: -.62, aRx: -.6, aLy: -.5, aRy: .5, fL: -1.05, fR: -1.1, hX: .2 }); else if (way === 1) { j.lR = -1.62; j.kR = 1.02; j.lL = -1.4 } else if (way === 2) { j.spX = -.1; j.aLx = -.2; j.aLz = .34; j.fL = -.35 } else if (way === 3) to(j, 1, { aLx: -.5, aRx: -.42, fL: -1.62, fR: -1.7, aLy: -1.05, aRy: 1.1, aLz: .06, aRz: -.06 })
  }
  if (/sneez|cough|shiver/.test(o.label ?? '')) { const f = (t + phase * 5) % 5.5, k = soft(f / .35) * soft((1.6 - f) / .4); to(j, k, { aRx: -1.1, aRy: .55, fR: -2.2, aRz: 0, hX: .28 }); j.spX += k * .1 * (1 + .5 * sin(t * 15)) }
  if (/^with folded hands/.test(o.label ?? '')) to(j, 1, { aLx: -.35, aRx: -.35, aLy: -.23, aRy: .23, aLz: -.35, aRz: .35, fL: -2, fR: -2, tL: -.4, tR: .4, hX: .24 })
  if (o.look != null && o.kind !== 'think') { const y = clamp(o.look, -1.15, 1.15); j.hY = mix(j.hY, y, .82); if (!walking && !sits) j.spY += y * .16 }
  if (o.greet) { const k = Math.sin(Math.PI * clamp(o.greet, 0, 1)); j.hX += .2 * Math.max(0, sin(o.greet * 9)) * k; if (free) to(j, k * .9, { aRx: -1.35, fR: -1.5 + .16 * sin(t * 11), aRz: -.3 }) }
}
