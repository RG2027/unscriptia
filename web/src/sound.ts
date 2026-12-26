import { aim, lens } from './camera/Rig'
import { get, now, world } from './net'
import { coast, flat } from './scene/bend'
import { trainsAt } from './scene/rails'
import { night } from './scene/Town'

/** Ambient sound made in the browser: wind, water, rain, birds, crows, crickets, traffic, trains and hammers. No sound files. */
let ctx: AudioContext | null = null, timer = 0
export let soundOut: MediaStreamAudioDestinationNode | null = null
let wind: GainNode, water: GainNode, rain: GainNode, road: GainNode, rails: GainNode, master: GainNode, tap = 0, horn = 0, waiting = new Set<number>()

function noise(c: AudioContext, type: BiquadFilterType, freq: number, q: number) {
  const b = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = b.getChannelData(0); let last = 0
  for (let i = 0; i < d.length; i++) { last = last * .96 + (Math.random() * 2 - 1) * .2; d[i] = last }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0
  s.connect(f).connect(g).connect(master); s.start(); return g
}
function chirp(freq: number, len: number, vol: number, at: number, bend = 1.3) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); o.type = 'sine'; p.pan.value = Math.random() * 1.6 - .8
  o.frequency.setValueAtTime(freq, at); o.frequency.exponentialRampToValueAtTime(freq * bend, at + len * .5); o.frequency.exponentialRampToValueAtTime(freq * .9, at + len)
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + len * .2); g.gain.linearRampToValueAtTime(0, at + len); o.connect(g).connect(p).connect(master); o.start(at); o.stop(at + len + .02)
}
/** A rough sound from a few saw waves behind a filter: horns and crows. */
function voice(notes: number[], len: number, vol: number, at: number, mid: number, fall = 1, pan = 0) {
  const c = ctx!, f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); f.type = 'bandpass'; f.frequency.value = mid; f.Q.value = .9; p.pan.value = Math.max(-.9, Math.min(.9, pan))
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .03); g.gain.setValueAtTime(vol, at + len * .7); g.gain.linearRampToValueAtTime(0, at + len)
  for (const n of notes) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(n, at); o.frequency.linearRampToValueAtTime(n * fall, at + len); o.connect(f); o.start(at); o.stop(at + len + .02) }
  f.connect(g).connect(p).connect(master)
}
/** How loud something is at this distance from the middle of the picture. The camera's own distance counts too. */
const near = (d: number) => 1 / (1 + (Math.hypot(d, lens.far * .7) / 16) ** 2)
/** The street and the railway around the place the camera looks at. */
function town(t: number, dark: number, wet: boolean) {
  const l = get().layout; if (!l || get().paused) { road.gain.setTargetAtTime(0, t, .5); rails.gain.setTargetAtTime(0, t, .5); return }
  const x = aim.x, z = flat(aim.x, aim.z), street = near(Math.min(Math.abs(z - 13), Math.abs(z + 51.7)))
  road.gain.setTargetAtTime(street * (.34 - dark * .2), t, .8)
  let loud = 0
  for (const dir of [1, -1] as const) trainsAt(l, now(), dir, x - 200, x + 200).forEach(q => {
    const v = near(Math.hypot(Math.max(0, Math.abs(q.x - x) - 44), z - l.trains.tracks[dir > 0 ? 0 : 1]))
    if (q.moving) loud = Math.max(loud, v); else if (v > .12) waiting.add(dir)
    // Two long notes when a waiting train starts to move.
    if (q.moving && v > .12 && waiting.delete(dir) && t > horn) { horn = t + 6; voice([311, 370], .85, .16 * v, t + .05, 700, 1, (q.x - x) / 60) }
  })
  rails.gain.setTargetAtTime(loud * .9, t, .35)
  if (loud > .08) for (const k of [0, .11, .35, .46]) chirp(105, .06, .16 * loud, t + k, .6)
  if (street > .12 && Math.random() < .13 * (1 - dark * .75)) { const a = [420, 520, 610][Math.floor(Math.random() * 3)], pan = Math.random() * 1.6 - .8; for (let i = 0; i < 1 + Math.floor(Math.random() * 2); i++) voice([a, a * 1.26], .16, .05 * street, t + i * .24, 1100, 1, pan) }
  if (dark < .4 && !wet && Math.random() < .09) { const pan = Math.random() * 1.6 - .8; for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) voice([540, 566, 1090], .24, .022, t + i * .38, 1500, .78, pan) }
  let work = 0; for (const a of world.agents.values()) if (a.act.anim === 'hammer') work = Math.max(work, near(Math.hypot(a.act.x - x, a.act.z - z)))
  if (work > .05) { if (tap < t) tap = t + .05; while (tap < t + .7) { chirp(720, .05, .2 * work, tap, .5); chirp(210, .07, .22 * work, tap, .5); tap += .87 } }
}
export function setSound(on: boolean) {
  if (on && !ctx) {
    ctx = new AudioContext(); master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination); soundOut = ctx.createMediaStreamDestination(); master.connect(soundOut)
    wind = noise(ctx, 'lowpass', 420, .4); water = noise(ctx, 'bandpass', 900, .5); rain = noise(ctx, 'highpass', 1400, .3); road = noise(ctx, 'lowpass', 190, .5); rails = noise(ctx, 'bandpass', 330, .7)
    timer = window.setInterval(() => {
      const c = ctx!, t = c.currentTime, n = night(), wet = get().weather === 'rain'
      master.gain.setTargetAtTime(get().sound && !document.hidden ? .8 : 0, t, .3); if (!get().sound || document.hidden) return
      town(t, n, wet)
      wind.gain.setTargetAtTime(.16 + .07 * Math.sin(t * .23), t, 1.5); rain.gain.setTargetAtTime(wet ? .55 : 0, t, 2)
      water.gain.setTargetAtTime(.5 / (1 + Math.max(0, 40 + coast(aim.x) - aim.z) / 14), t, .6)
      if (n < .4 && !wet && Math.random() < .3) { const f = 2300 + Math.random() * 2200, k = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < k; i++) chirp(f * (1 + Math.random() * .15), .07 + Math.random() * .07, .018, t + i * .13, 1.1 + Math.random() * .4) }
      if (n > .6 && !wet) for (let i = 0; i < 3; i++) chirp(4300, .03, .007, t + i * .06, 1.01)
    }, 700)
  }
  if (ctx) { ctx.resume(); master.gain.setTargetAtTime(on ? .8 : 0, ctx.currentTime, .3) }
  return () => clearInterval(timer)
}
