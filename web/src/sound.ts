import { aboard } from './scene/aboard'
import * as THREE from 'three'
import { aim, lens } from './camera/Rig'
import { get, now, world } from './net'
import { heard, platforms, type Kind, type Mover } from './scene/heard'
import { flatSeen } from './scene/People'
import { MARKS, spotOf } from './scene/real/landmarks'
import { COACH, LONG, nextTrains, onPlatform, stationsNear, trainsNear, type Running } from './scene/rails'
import { night } from './scene/weather'
import { meter } from './sound/meter'

/** The sound of the city, computed in the browser. Everything near the viewer is heard from where it stands: engines, horns, trains, voices, bells. No sound files. */
let ctx: AudioContext | null = null, timer = 0, master: GainNode, hall: GainNode
export let soundOut: MediaStreamAudioDestinationNode | null = null

type Bed = { g: GainNode; f: BiquadFilterNode }
type Engine = { of: string; kind: Kind | ''; src: AudioBufferSourceNode | null; air: BiquadFilterNode; tyre: GainNode; out: GainNode; pan: PannerNode; d: number }
type Rail = { of: string; pan: PannerNode; out: GainNode; roll: GainNode; hiss: GainNode; hum: GainNode; o: OscillatorNode[]; squeal: GainNode; v: number; pull: number; click: number }
const beds: Record<string, Bed> = {}, buf: Record<string, AudioBuffer> = {}, engines: Engine[] = [], rails: Rail[] = [], next: Record<string, number> = {}
const ear = new THREE.Vector3(), ahead = new THREE.Vector3(), HEAR = 95
const chance = (perSecond: number) => Math.random() < perSecond * STEP, STEP = .1

function bed(name: string, b: AudioBuffer, type: BiquadFilterType, freq: number, q = .5) {
  const c = ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(master); s.start(0, Math.random() * b.duration); beds[name] = { g, f }
}
const level = (name: string, v: number, soft = .5) => beds[name]?.g.gain.setTargetAtTime(v, ctx!.currentTime, soft)
function panner(size = 5) { const p = ctx!.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = size; p.rolloffFactor = 1.25; p.maxDistance = 500; return p }
/** Positions are measured from the listener: in the whole city the numbers would be too large for the sound card. */
function put(p: PannerNode, x: number, y: number, z: number, soft = .05) { const t = ctx!.currentTime; p.positionX.setTargetAtTime(x - ear.x, t, soft); p.positionY.setTargetAtTime(y - ear.y, t, soft); p.positionZ.setTargetAtTime(z - ear.z, t, soft) }
/** A place from which one short sound comes. It is taken down again when the sound is over. */
function here(x: number, y: number, z: number, size: number, seconds: number, wet = .25) {
  const p = panner(size), s = ctx!.createGain(); p.positionX.value = x - ear.x; p.positionY.value = y - ear.y; p.positionZ.value = z - ear.z; s.gain.value = wet; p.connect(master); p.connect(s).connect(hall); setTimeout(() => { p.disconnect(); s.disconnect() }, seconds * 1000 + 400); return p
}
const count = (what: string) => { meter.played[what] = (meter.played[what] ?? 0) + 1 }

/** A tone with a start, a length and a slide. */
function tone(to: AudioNode, type: OscillatorType, f: [number, number][], len: number, vol: number, at: number, rise = .01, hold = .6) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(); o.type = type; f.forEach(([k, hz], i) => i ? o.frequency.exponentialRampToValueAtTime(hz, at + len * k) : o.frequency.setValueAtTime(hz, at))
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + rise); g.gain.setValueAtTime(vol, at + Math.max(rise, len * hold)); g.gain.linearRampToValueAtTime(0, at + len); o.connect(g).connect(to); o.start(at); o.stop(at + len + .02)
}
/** A burst of filtered noise. */
function puff(to: AudioNode, type: BiquadFilterType, f0: number, f1: number, q: number, len: number, vol: number, at: number, rise = .004) {
  const c = ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf.white; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + len)
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + rise); g.gain.exponentialRampToValueAtTime(.0004, at + len); s.connect(f).connect(g).connect(to); s.start(at, Math.random() * 3); s.stop(at + len + .02)
}
/** An electric horn: two steel plates that buzz a third apart, through a small trumpet. */
function blow(to: AudioNode, notes: number[], len: number, vol: number, at: number, mid: number) {
  const c = ctx!, f = c.createBiquadFilter(), h = c.createBiquadFilter(), shape = c.createWaveShaper(); f.type = 'peaking'; f.frequency.value = mid; f.gain.value = 11; f.Q.value = 1.1; h.type = 'lowpass'; h.frequency.value = mid * 3.2
  const k = new Float32Array(257); for (let i = 0; i < 257; i++) k[i] = Math.tanh((i / 128 - 1) * 2.4); shape.curve = k; shape.connect(f).connect(h).connect(to)
  for (const n of notes) { tone(shape, 'sawtooth', [[0, n * .955], [.06, n], [.9, n], [1, n * .97]], len, vol / notes.length, at, .014, .86); tone(shape, 'square', [[0, n * 1.003], [1, n]], len, vol * .3 / notes.length, at, .02, .86) }
}
const HORN: Record<Kind, [number[], number, number]> = { auto: [[498], 1250, .5], scooter: [[570, 575], 1500, .4], car: [[415, 518], 1100, .6], taxi: [[392, 494], 1000, .6], van: [[440, 554], 1100, .6], bus: [[233, 294, 349], 700, 1], truck: [[185, 233, 311, 370], 620, 1], metro: [[330, 440], 800, .5] }
/** People in Mumbai use the horn to say "I am here", so it is short, and often double. */
function honk(m: Mover, t: number) {
  const [notes, mid, vol] = HORN[m.kind], big = m.kind === 'bus' || m.kind === 'truck', n = big ? 1 : 1 + Math.floor(Math.random() * 2.6), p = here(m.x, m.y + 1, m.z, 6, 2.2, .32), off = 1 + ((m.id.length * 7 + m.id.charCodeAt(m.id.length - 1)) % 9 - 4) * .012
  let at = t + .02; for (let i = 0; i < n; i++) { const len = big ? .5 + Math.random() * .4 : m.stuck && i === n - 1 ? .24 + Math.random() * .35 : .09 + Math.random() * .08; blow(p, notes.map(q => q * off), len, vol * .55, at, mid); at += len + .07 } count('horn')
}

const TOP: Record<Kind, number> = { auto: 9, scooter: 9.5, car: 10.5, taxi: 9.5, bus: 8, truck: 7, van: 11, metro: 13 }, LOUD: Record<Kind, number> = { auto: .62, scooter: .42, car: .24, taxi: .32, bus: .8, truck: .85, van: .34, metro: .3 }
/** Speed of the engine against its idle, with a gear change on the way up. */
function revs(m: Mover) { const gears = m.kind === 'bus' || m.kind === 'truck' ? 4 : m.kind === 'scooter' ? 1 : 4, q = Math.min(.999, m.v / TOP[m.kind]) * gears, g = Math.floor(q), load = Math.max(0, m.pull) * .07; return m.v < .25 ? 1 : gears === 1 ? 1.35 + q * 1.1 + load : 1.18 + (q - g) * (.95 - g * .14) + g * .12 + load }
function traffic(t: number, dark: number, wet: number) {
  const list: [number, Mover][] = []; for (const m of heard.movers.values()) if (m.kind !== 'metro') { const d = Math.hypot(m.x - ear.x, m.y - ear.y, m.z - ear.z); if (d < HEAR) list.push([d, m]) } list.sort((a, b) => a[0] - b[0])
  const want = list.slice(0, engines.length), ids = new Set(want.map(q => q[1].id)); meter.engines = want.length
  for (const e of engines) if (e.of && !ids.has(e.of)) { e.out.gain.setTargetAtTime(0, t, .12); e.of = '' }
  for (const [d, m] of want) {
    let e = engines.find(q => q.of === m.id); const fresh = !e
    if (!e) { e = engines.find(q => !q.of); if (!e) continue; e.of = m.id; e.d = d; if (e.kind !== m.kind) { e.src?.stop(); e.src?.disconnect(); const s = e.src = ctx!.createBufferSource(); s.buffer = buf[m.kind]; s.loop = true; s.connect(e.air); s.start(0, Math.random() * 1.9); e.kind = m.kind } }
    put(e.pan, m.x, m.y + .5, m.z, fresh ? .001 : .06)
    // The pitch rises while something comes closer and falls when it has passed.
    const toward = Math.max(-20, Math.min(20, (e.d - d) / STEP)), shift = 340 / (340 - toward); e.d = d; const n = revs(m), own = .95 + (m.id.charCodeAt(m.id.length - 1) % 10) * .011
    e.src!.playbackRate.setTargetAtTime(n * own * shift, t, fresh ? .001 : .14); e.air.frequency.setTargetAtTime((900 + n * 1100 + Math.max(0, m.pull) * 420) * (m.kind === 'car' ? .6 : 1) / (1 + d / 38), t, .15); e.out.gain.setTargetAtTime(LOUD[m.kind] * (.5 + Math.min(1, m.v / 6) * .38 + Math.max(0, m.pull) * .12), t, fresh ? .3 : .15)
    e.tyre.gain.setTargetAtTime(Math.min(1, Math.max(0, m.v / 11) ** 1.6) * (.3 + wet * .85), t, .2)
    if (m.stuck && m.v < 2.5 ? chance(.2 * (1 - dark * .55)) : m.v > 3 && chance(.022 * (1 - dark * .6))) if (t > (next.honk ?? 0) && d < 75) { next.honk = t + .35; honk(m, t) }
    // A heavy vehicle lets the air out of its brakes when it has stopped.
    const was = 'v:' + m.id; if ((m.kind === 'bus' || m.kind === 'truck') && m.v < .1 && next[was] > .5 && d < 60) { const p = here(m.x, .8, m.z, 5, 1.2, .2); puff(p, 'highpass', 2600, 1500, .4, .55, .42, t + .05, .01); if (m.kind === 'bus') tone(p, 'sine', [[0, 2350], [1, 2180]], .35, .02, t, .05); count('brake') }
    if (m.kind === 'bus' || m.kind === 'truck') next[was] = m.v
    if (m.kind === 'van' && t > (next['s:' + m.id] ?? 0)) { next['s:' + m.id] = t + 1.18; const p = here(m.x, 2, m.z, 12, 1.3, .3); for (const [k, f] of [[0, 650], [.6, 870]]) blow(p, [f], .56, .34, t + k, 1500); count('siren') }
  }
  for (const k of Object.keys(next)) if (k[1] === ':' && !heard.movers.has(k.slice(2))) delete next[k]
  // Beyond the nearest ones, the rest of the traffic is one low murmur.
  level('road', Math.min(.3, list.length * .009 + .05) * (1 - dark * .45), .8)
}

const SPAN = LONG * COACH / 2
function railway(t: number) {
  // A train is heard from its closest coach, and its horn from the front.
  const l = get().layout!, spot = (q: Running, d: number) => q.on.at(q.on.go(q.v, d), q.line.track)
  const list = trainsNear(l, now(), ear.x, ear.z, 420).map(q => { const far = q.on.between(q.v, q.on.near(ear.x, ear.z).v), p = spot(q, Math.max(-SPAN, Math.min(SPAN, far))); return { q, x: p.x, z: p.z, beside: Math.abs(far) < SPAN, d: Math.hypot(p.x - ear.x, p.z - ear.z, ear.y - 1.5), id: q.line.id + q.k } }).sort((a, b) => a.d - b.d).slice(0, rails.length)
  meter.trains = list.length; for (const r of rails) if (r.of && !list.some(q => q.id === r.of)) { r.out.gain.setTargetAtTime(0, t, .4); r.of = '' }
  for (const n of list) {
    let r = rails.find(q => q.of === n.id); if (!r) { r = rails.find(q => !q.of); if (!r) continue; r.of = n.id; r.v = Math.max(0, n.q.moving); r.pull = 0; r.click = t; put(r.pan, n.x, 1.5, n.z, .001) }
    const v = Math.max(0, n.q.moving), acc = (v - r.v) / STEP; r.pull += (acc - r.pull) * .3; const left = r.v < .25 && v >= .25; if (left && n.d < 220) { const f = spot(n.q, n.q.line.way * SPAN), p = here(f.x, 3, f.z, 16, 3.6, .5); blow(p, [311, 370], .5, .55, t + .1, 760); blow(p, [311, 370], 1.15, .6, t + .75, 760); puff(here(n.x, 1, n.z, 7, 1.4), 'highpass', 1900, 900, .4, .9, .4, t); count('train horn') }
    if (r.v > .3 && v <= .3 && n.d < 90) { puff(here(n.x, 1, n.z, 7, 1.8), 'highpass', 2300, 800, .4, 1.3, .5, t); count('train brake') }
    r.v = v; put(r.pan, n.x, 1.5, n.z); r.out.gain.setTargetAtTime(1, t, .3); const s = Math.min(1, v / 19)
    r.roll.gain.setTargetAtTime(s ** .8 * 1.5, t, .15); r.hiss.gain.setTargetAtTime(s ** 1.7 * .5, t, .15)
    // The electric motors sing: in steps when they start, then higher and higher with the speed. Braking plays it backwards.
    const work = Math.min(1, Math.abs(r.pull) / .5) * Math.min(1, v * 1.4), hz = v < 2.2 ? 330 : v < 4.6 ? 440 : v < 7 ? 523 : 523 + (v - 7) * 46; r.o.forEach((o, i) => o.frequency.setTargetAtTime(hz * [1, 1.005, 2.51][i], t, .07)); r.hum.gain.setTargetAtTime((.055 * work + .012 * s) * (v > .2 ? 1 : 0), t, .12)
    r.squeal.gain.setTargetAtTime(r.pull < -.2 && v < 5.5 && v > .35 ? .035 * (1 - Math.abs(v - 2.4) / 3.4) : 0, t, .2)
    // Wheels over the joints: two wheels, then the two of the next coach.
    if (v > 1.2 && n.d < 70 && n.beside) { const gap = COACH / v; while (r.click < t + STEP) { if (r.click < t - gap) r.click = t; for (const k of [0, 2.4 / v, 5.6 / v, 8 / v]) { const at = r.click + k + Math.random() * .006; tone(r.pan, 'sine', [[0, 150], [1, 62]], .075, .34 * (.4 + s), at, .002, .1); puff(r.pan, 'bandpass', 1900, 1100, 1.2, .035, .2 * (.4 + s), at, .001) } r.click += gap } } else r.click = t
  }
}

let voices: SpeechSynthesisVoice[] = [], told = ''
/** The voice of an Indian woman, if the visitor's computer has one of its own. */
function speak(text: string, volume: number, after: number) {
  if (!('speechSynthesis' in window)) return; if (!voices.length) voices = speechSynthesis.getVoices(); const mine = voices.filter(v => v.localService && /^en/i.test(v.lang)), v = mine.find(q => /en.IN/i.test(q.lang) && /female|heera|neerja|veena/i.test(q.name)) ?? mine.find(q => /en.IN/i.test(q.lang)) ?? mine[0]; if (!v) return
  setTimeout(() => { if (!get().sound || document.hidden) return; const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = .88; u.pitch = 1.08; u.volume = volume; speechSynthesis.speak(u) }, after)
}
/** On board: two notes and the next station, soon after the vehicle has left the last one and again before it arrives. */
function aloud(t: number) {
  const R = aboard.on!, n = R.news(aboard.t), next = n.next; if (!next || document.hidden) return; const near = n.left < 26 && n.left > 14, key = R.seat.id + next + near; if (told === key || !(near || aboard.at && aboard.at.moving > 5 && n.left > 40)) return; const first = told === ''; told = key; if (first && !near) return
  const p = here(aboard.at!.x, aboard.at!.y + 3.2, aboard.at!.z, 6, 3, .3); [[0, 784], [.38, 587]].forEach(([q, f]) => { tone(p, 'sine', [[0, f], [1, f]], .9, .2, t + q, .01, .08); tone(p, 'sine', [[0, f * 2.01], [1, f * 2]], .6, .05, t + q, .01, .05) }); count('chime')
  const text = near ? `${next}.` : `Next ${R.seat.kind === 'bus' ? 'stop' : 'station'}, ${next}.`; meter.said = text; speak(text, .7, 1300)
}
/** The next train is announced on the platform: three notes, then a voice of the visitor's own computer. Nothing is sent anywhere. */
function announce(t: number) {
  if (aboard.on) return aloud(t)
  const l = get().layout!, f = stationsNear(aim.x, aim.z, 65)[0]; if (!f) return; const d = Math.hypot(f.far(aim.x, aim.z), lens.far * .6); if (d > 65 || t < (next.speak ?? 0) || document.hidden) return
  for (const k of f.tracks) { const n = nextTrains(l, f.area, k, 1)[0]; if (!n) continue; const wait = n.at - now(); if (wait < 14 || wait > 24) continue; const key = n.line.id + Math.round(n.at); if (next.last === key as any) continue; (next as any).last = key; next.speak = t + 34
    const x = f.in(aim.x, aim.z)[0], [px, pz] = f.out(f.cx + (x - f.cx) * .6, f.trackZ(x, f.tracks[0])), p = here(px, 5, pz, 13, 3, .9); [[0, 659], [.42, 523], [.84, 587]].forEach(([q, f]) => { tone(p, 'sine', [[0, f], [1, f]], 1.1, .24, t + q, .01, .08); tone(p, 'sine', [[0, f * 2.01], [1, f * 2]], .7, .07, t + q, .01, .05) }); count('chime')
    const plat = platforms.get(k.key), ends = n.line.stops[n.line.stops.length - 1][0] === f.area, kind = /slow|fast/i.exec(n.line.name)?.[0].toLowerCase(), to = n.line.name.replace(/ (Slow|Fast|Local)$/, '').replace('CSMT', 'C S M T'), text = `Attention please. The train arriving${plat ? ` on platform number ${plat}` : ''} ${ends ? 'ends here. Please do not board this train' : `is the ${kind ? kind + ' ' : ''}local to ${to}`}. Please stand behind the yellow line.`; meter.said = text
    speak(text, Math.max(.12, .75 - d / 110), 1900); return }
}

function bark(p: AudioNode, t: number, low: number) { for (let i = 0; i < 1 + Math.floor(Math.random() * 4); i++) { const at = t + i * (.3 + Math.random() * .12); tone(p, 'sawtooth', [[0, low], [.25, low * 1.7], [1, low * .7]], .13, .14, at, .012, .3); puff(p, 'bandpass', 900, 500, 1.4, .13, .3, at, .008) } }
function caw(p: AudioNode, t: number) { const n = 2 + Math.floor(Math.random() * 3), f = 520 + Math.random() * 90; for (let i = 0; i < n; i++) { const at = t + i * .42, b = ctx!.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 1550; b.Q.value = 1.3; b.connect(p); for (const k of [1, 1.047, 2.02]) tone(b, 'sawtooth', [[0, f * k * .9], [.25, f * k * 1.08], [1, f * k * .8]], .27, .17, at, .025, .55); puff(p, 'bandpass', 1900, 1300, 1.5, .25, .11, at, .03) } count('crow') }
/** The koel, heard all over the city in the morning: the same two notes, higher and higher. */
function koel(p: AudioNode, t: number) { for (let i = 0; i < 6; i++) { const f = 860 * 1.065 ** i, at = t + i * .78; tone(p, 'sine', [[0, f], [.3, f * 1.06], [1, f * 1.04]], .17, .05 + i * .012, at, .03, .6); tone(p, 'sine', [[0, f * 1.12], [.35, f * 1.62], [1, f * 1.5]], .36, .07 + i * .016, at + .19, .05, .6) } count('koel') }
function bell(p: AudioNode, t: number, f: number, vol: number) { for (const [k, a, len] of [[.5, .5, 3.2], [1, 1, 2.6], [1.19, .7, 2], [1.5, .45, 1.7], [2.01, .6, 1.3], [2.66, .3, .8], [3.9, .22, .4]]) { const c = ctx!, o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a, t + .003); g.gain.exponentialRampToValueAtTime(.0002, t + len); o.connect(g).connect(p); o.start(t); o.stop(t + len + .05) } }
function thunder(far: number, t: number) {
  const near = 1 / (1 + far / 700), c = ctx!; if (far < 900) puff(master, 'highpass', 1200, 300, .3, .5, .5 * near, t, .002)
  for (let i = 0; i < 5; i++) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), at = t + i * (.35 + Math.random() * .7), len = 2.5 + Math.random() * 3; s.buffer = buf.deep; s.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(110 + 520 * near / (i + 1), at); f.frequency.exponentialRampToValueAtTime(55, at + len); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime((1.5 - i * .2) * (.35 + near), at + .06 + i * .1); g.gain.exponentialRampToValueAtTime(.001, at + len); s.connect(f).connect(g); g.connect(master); g.connect(hall); s.start(at, Math.random() * 3); s.stop(at + len + .1) } count('thunder')
}
let sparked = 0, cracked = 0
const steps = { x: 0, z: 0, run: 0, id: '' }
let drumBar = 0
/** Where the sea can be heard. */
const SHORE = ['promenade', 'beach', 'gateway', 'dock', 'dadar_beach', 'bandstand', 'carter', 'juhu'], WALLS = MARKS.filter(m => /^(marinedrive|versova|hajiali|worlifort|bandrafort|madh|arnala)/.test(m.id)).map(m => spotOf(m.lat, m.lon))
/** People, animals and places. */
function life(t: number, dark: number, wet: number, hour: number) {
  const l = get().layout!, x = aim.x, z = aim.z, sea = Math.min(...WALLS.map(p => Math.hypot(p[0] - x, p[1] - z) - 120), ...SHORE.map(k => l.places[k]).filter(Boolean).map(p => Math.hypot(p.x - x, p.z - z))), away = Math.max(0, 1 - lens.far / 150), st = stationsNear(ear.x, ear.z, 10)[0], roof = !!st && ear.y < 6 && onPlatform(ear.x, ear.z)
  level('crowd', Math.min(.5, heard.crowd * .012) * (.25 + .75 * away)); level('rain', wet * .2); level('drops', wet * (.12 + .3 * away)); level('roof', roof ? wet * .55 : 0); level('wind', .035 + .02 * Math.sin(t * .23) + Math.min(.12, lens.far * .0006) + wet * .05, 1.5); hall.gain.setTargetAtTime(roof ? .85 : .42, t, .6)
  // A stadium: the murmur of thousands, and the roar when something happens.
  const A = heard.arena; level('roar', Math.min(.75, A.much * .16 + A.shout * .75), A.shout > .1 ? .12 : .7); if (A.crack && A.crack.n !== cracked) { cracked = A.crack.n; const p = here(A.crack.x, 1, A.crack.z, 40, 1, .5); tone(p, 'triangle', [[0, 1150], [1, 520]], .05, .5, t + .01, .001, .04); puff(p, 'bandpass', 2300, 900, 1.2, .05, .7, t + .01, .001); count('bat') }
  level('crickets', dark > .6 && wet < .3 ? .03 + (st ? 0 : .03) : 0, 1.5); level('water', sea > 260 ? 0 : .5 / (1 + Math.max(0, sea - 40) / 14) * (.75 + .25 * Math.sin(t * .7) * Math.sin(t * .31)), .6)
  // The oil of the nearest food stall.
  let stall: { x: number; z: number } | null = null, sd = 34; for (const p of Object.values(l.places)) if (p.style === 'stall') { const d = Math.hypot(p.x - x, p.z - z); if (d < sd) { sd = d; stall = p } } level('sizzle', stall && (hour > 6.5 && hour < 23.5) ? .11 * (1 - sd / 34) * away : 0)
  if (stall && sd < 22 && chance(.12)) { const p = here(stall.x, 1, stall.z, 3, 1, .1); for (let i = 0; i < 2 + Math.random() * 3; i++) { const f = 2300 + Math.random() * 1500; tone(p, 'sine', [[0, f], [1, f * .99]], .22, .05, t + i * .19, .001, .02); tone(p, 'sine', [[0, f * 2.4], [1, f * 2.4]], .1, .025, t + i * .19, .001, .02) } count('cups') }
  if (chance(.09 * (1 - dark)) && wet < .4) caw(here(ear.x + (Math.random() - .5) * 60, 9 + Math.random() * 12, ear.z + (Math.random() - .5) * 60, 9, 3, .4), t)
  if (hour > 5 && hour < 10.5 && wet < .4 && t > (next.koel ?? 0) && chance(.05)) { next.koel = t + 25; koel(here(ear.x + (Math.random() - .5) * 90, 10, ear.z + (Math.random() - .5) * 90, 14, 6, .5), t) }
  if (dark < .5 && wet < .4 && chance(.35)) { const p = here(ear.x + (Math.random() - .5) * 40, 6, ear.z + (Math.random() - .5) * 40, 7, 1.5, .2), f = 2900 + Math.random() * 2100; for (let i = 0; i < 2 + Math.random() * 5; i++) tone(p, 'sine', [[0, f * (1 + Math.random() * .1)], [.4, f * 1.22], [1, f * .92]], .06 + Math.random() * .05, .035, t + i * .12, .012, .4) }
  if (dark > .6 && chance(.03)) { bark(here(ear.x + (Math.random() - .5) * 120, 1, ear.z + (Math.random() - .5) * 120, 10, 3, .5), t, 210 + Math.random() * 130); count('dog') }
  // Morning and evening prayers at the temples.
  if ((hour > 6 && hour < 9 || hour > 18.3 && hour < 20.5) && t > (next.bell ?? 0)) { const p = Object.entries(l.places).find(([k, q]) => k.endsWith('_temple') && Math.hypot(q.x - x, q.z - z) < 130); if (p) { next.bell = t + 5 + Math.random() * 9; const at = here(p[1].x, 3, p[1].z, 12, 6, .5); for (let i = 0; i < 2 + Math.random() * 3; i++) bell(at, t + i * .85, 640, .13); count('bell') } }
  let work: { x: number; z: number } | null = null, wd = 60; for (const a of world.agents.values()) { const p = flatSeen.get(a.id); if (!p) continue; const d = Math.hypot(p.x - x, p.z - z); if (a.act.anim === 'hammer' && d < wd) { wd = d; work = p } if (a.act.kind === 'talk' && a.act.with && d < 26 && a.act.with > a.id && t > (next.talk ?? 0)) { next.talk = t + 1.1 + Math.random(); const one = Math.random() < .5 ? a : world.agents.get(a.act.with), q = one && flatSeen.get(one.id); if (one && q) { const s = ctx!.createBufferSource(), g = ctx!.createGain(), len = .7 + Math.random() * 1.1; s.buffer = buf.mumble; s.playbackRate.value = 1.42 - (Number(one.look?.height) || 1) * .42 + (one.id.charCodeAt(one.id.length - 1) % 7) * .05; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.3, t + .06); g.gain.setValueAtTime(.3, t + len - .1); g.gain.linearRampToValueAtTime(0, t + len); s.connect(g).connect(here(q.x, 1.5, q.z, 2.6, len, .12)); s.start(t, Math.random() * 7, len + .1); count('talk') } } }
  if (work && t > (next.tap ?? 0)) { next.tap = t + .84; const p = here(work.x, 1, work.z, 5, 1, .35); tone(p, 'triangle', [[0, 820], [1, 640]], .07, .3, t + .02, .001, .05); tone(p, 'sine', [[0, 230], [1, 120]], .09, .5, t + .02, .001, .05); puff(p, 'bandpass', 2600, 1700, 1, .05, .5, t + .02, .001); count('hammer') }
  // The feet of the person the camera follows.
  const sel = get().follow ? get().sel : null, me = sel ? flatSeen.get(sel) : null, act = sel ? world.agents.get(sel)?.act : null
  if (me && sel === steps.id && act?.kind === 'walk' && !act.by && lens.far < 30) { steps.run += Math.min(1, Math.hypot(me.x - steps.x, me.z - steps.z)); if (steps.run > .66) { steps.run %= .66; const p = here(me.x, .1, me.z, 2.4, .5, .12); puff(p, 'lowpass', 420, 150, .8, .09, .75, t + .01, .002); puff(p, 'bandpass', wet > .4 ? 1500 : 3000, wet > .4 ? 700 : 2000, .8, wet > .4 ? .16 : .05, wet > .4 ? .4 : .14, t + .03, .004); count('step') } } else steps.run = 0; if (me) { steps.x = me.x; steps.z = me.z } steps.id = sel ?? ''
  // Dhol and tasha: a beat of eight, the deep side on 1, 4 and 6, the thin sticks between, and a roll at the end of every fourth.
  if (heard.drums && Math.hypot(heard.drums[0] - ear.x, heard.drums[1] - ear.z) < 170 && t > (next.drums ?? 0) - .12) {
    const at = Math.max(next.drums ?? 0, t + .03), eighth = .19, p = here(heard.drums[0], 1.4, heard.drums[1], 16, 2.4, .4), bar = drumBar++; next.drums = at + eighth * 8; for (const k of [0, 3, 5]) { tone(p, 'sine', [[0, 118], [.5, 74], [1, 60]], .26, .85, at + k * eighth, .002, .15); puff(p, 'lowpass', 520, 160, .7, .07, .5, at + k * eighth, .001) }
    for (let k = 0; k < 8; k++) { const roll = bar % 4 === 3 && k > 4, n = roll ? 3 : 1; for (let q = 0; q < n; q++) puff(p, 'bandpass', 3300, 2300, 1.4, .045, [.42, .2, .3, .2, .36, .2, .3, .26][k] * (roll ? .8 : 1), at + (k + q / n) * eighth, .001); if (k === 2 || k === 6) tone(p, 'triangle', [[0, 330], [1, 210]], .09, .3, at + k * eighth, .001, .1) } count('drums')
  }
  if (heard.crackers > 0 && chance(1.1 * heard.crackers)) { const far = 25 + Math.random() * 130, way = Math.random() * 6.283, p = here(x + Math.sin(way) * far, 3, z + Math.cos(way) * far, 14, 2.6, .55), many = Math.random() < .3 ? 6 + Math.floor(Math.random() * 14) : 1; for (let i = 0; i < many; i++) { const q = t + .02 + i * (.05 + Math.random() * .03); puff(p, 'bandpass', many > 1 ? 2100 : 900, 260, .6, many > 1 ? .06 : .22, many > 1 ? .5 : .95, q, .001); if (many === 1) tone(p, 'sine', [[0, 140], [1, 46]], .24, .7, q, .001, .1) } count('cracker') }
  if (heard.thunder && performance.now() > heard.thunder.at) { thunder(heard.thunder.far, t); heard.thunder = null }
  if (heard.spark && heard.spark.n !== sparked) { const q = heard.spark; sparked = q.n; if (Math.hypot(q.x - ear.x, q.z - ear.z) < 70) { const p = here(q.x, q.y, q.z, 6, .6, .3); for (let i = 0; i < 4; i++) puff(p, 'bandpass', 4200, 2600, 1, .03 + Math.random() * .05, .5, t + Math.random() * .16, .001); count('spark') } }
}
/** The ears are not up at the camera, or a view from above would be silent. They come down along the line of sight. */
function listen(camera: THREE.Camera) {
  const c = ctx!, L = c.listener, t = c.currentTime; ahead.copy(aim).sub(camera.position); const far = ahead.length() || 1; ahead.divideScalar(far); const keep = Math.min(far, 14 + Math.max(0, far - 14) * .32); ear.copy(aim).addScaledVector(ahead, -keep); if (ear.y < 1.6) ear.y = 1.6
  if (L.forwardX) { for (const [p, v] of [[L.forwardX, ahead.x], [L.forwardY, ahead.y], [L.forwardZ, ahead.z]] as const) p.setTargetAtTime(v, t, .05) } else L.setOrientation(ahead.x, ahead.y, ahead.z, 0, 1, 0)
}
function build() {
  const c = ctx = new AudioContext(), limit = c.createDynamicsCompressor(); master = c.createGain(); master.gain.value = 0; limit.threshold.value = -14; limit.ratio.value = 7; limit.attack.value = .004; limit.release.value = .22; master.connect(limit); limit.connect(c.destination); soundOut = c.createMediaStreamDestination(); limit.connect(soundOut); meter.node = c.createAnalyser(); meter.node.fftSize = 8192; limit.connect(meter.node)
  hall = c.createGain(); hall.gain.value = .4
  // The sounds come from the worker one by one. Whatever is ready starts.
  const makers = () => { for (let i = 0; i < 11; i++) { const air = c.createBiquadFilter(), tyre = c.createGain(), out = c.createGain(), pan = panner(4.5), s = c.createBufferSource(), f = c.createBiquadFilter(); air.type = 'lowpass'; air.frequency.value = 900; out.gain.value = 0; tyre.gain.value = 0; s.buffer = buf.white; s.loop = true; f.type = 'bandpass'; f.frequency.value = 950; f.Q.value = .5; s.connect(f).connect(tyre).connect(out); air.connect(out).connect(pan).connect(master); s.start(0, i * .3); engines.push({ of: '', kind: '', src: null, air, tyre, out, pan, d: 0 }) } }
  const wheels = () => { for (let i = 0; i < 3; i++) { const pan = panner(11), out = c.createGain(), mk = (b: AudioBuffer, type: BiquadFilterType, f: number, q: number) => { const s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k).connect(g).connect(out); s.start(0, Math.random() * 3); return g }, hum = c.createGain(); out.gain.value = 0; hum.gain.value = 0; const o = [0, 1, 2].map(k => { const q = c.createOscillator(), g = c.createGain(); q.type = k < 2 ? 'triangle' : 'sine'; g.gain.value = [.6, .5, .3][k]; q.connect(g).connect(hum); q.start(); return q }); hum.connect(out); const sq = c.createGain(); sq.gain.value = 0; for (const f of [2710, 3390, 4120]) { const q = c.createOscillator(), w = c.createOscillator(), d = c.createGain(); q.frequency.value = f; w.frequency.value = 5 + Math.random() * 6; d.gain.value = 26; w.connect(d).connect(q.frequency); q.connect(sq); q.start(); w.start() } sq.connect(out)
      const wet = c.createGain(); wet.gain.value = .3; out.connect(pan).connect(master); pan.connect(wet).connect(hall); rails.push({ of: '', pan, out, roll: mk(buf.deep, 'lowpass', 340, .6), hiss: mk(buf.white, 'bandpass', 1500, .4), hum, o, squeal: sq, v: 0, pull: 0, click: 0 }) } }
  const parts: Record<string, () => void> = {
    echo: () => { const v = c.createConvolver(); v.buffer = buf.echo; hall.connect(v).connect(master) },
    soft: () => { bed('wind', buf.soft, 'lowpass', 420); bed('water', buf.soft, 'bandpass', 700); bed('roof', buf.soft, 'bandpass', 620, .7); bed('road', buf.soft, 'bandpass', 300, .6); bed('roar', buf.soft, 'bandpass', 950, .55) }, white: () => { bed('rain', buf.white, 'highpass', 2200, .3); makers() }, deep: wheels,
    sizzle: () => bed('sizzle', buf.sizzle, 'highpass', 1800), drops: () => bed('drops', buf.drops, 'highpass', 500), crickets: () => bed('crickets', buf.crickets, 'highpass', 2500), babble: () => { bed('crowd', buf.babble, 'lowpass', 3400); all = true },
  }
  let all = false; const w = new Worker(new URL('./sound/worker.ts', import.meta.url), { type: 'module' })
  w.onmessage = (e: MessageEvent<{ name: string; data: Float32Array<ArrayBuffer>[] }>) => { const { name, data } = e.data, b = buf[name] = c.createBuffer(data.length, data[0].length, c.sampleRate); data.forEach((d, i) => b.copyToChannel(d, i)); parts[name]?.(); if (all) w.terminate() }; w.postMessage(c.sampleRate)
  if ('speechSynthesis' in window) { voices = speechSynthesis.getVoices(); speechSynthesis.addEventListener?.('voiceschanged', () => { voices = speechSynthesis.getVoices() }) }
  timer = window.setInterval(() => {
    const t = c.currentTime, on = get().sound && !document.hidden; master.gain.setTargetAtTime(on ? .85 : 0, t, .25); if (!on) { if ('speechSynthesis' in window && speechSynthesis.speaking) speechSynthesis.cancel(); return } if (!all || !get().layout || !heard.camera) return
    const l = get().layout!, wet = get().weather === 'rain' ? 1 : 0; listen(heard.camera); if (get().paused) { for (const e of engines) { e.out.gain.setTargetAtTime(0, t, .3); e.of = '' } for (const r of rails) { r.out.gain.setTargetAtTime(0, t, .3); r.of = '' } level('road', 0) } else { traffic(t, night(), wet); railway(t); announce(t) } life(t, night(), wet, (l.startHour + now() / l.minute / 60) % 24)
  }, STEP * 1000)
}
export function setSound(on: boolean) {
  if (on && !ctx) build()
  if (ctx) { ctx.resume(); master.gain.setTargetAtTime(on ? .85 : 0, ctx.currentTime, .25) }
  return () => clearInterval(timer)
}
/** The phone of whoever plays: it rings twice, or says that money has gone. Only where the sound is on; a phone in the hand shakes a little too. */
export function chime(what: 'ring' | 'paid') {
  if (what === 'ring') navigator.vibrate?.([220, 120, 220]); const c = ctx; if (!c || !get().sound) return () => {}
  const out = c.createGain(), t = c.currentTime + .03, notes: [at: number, hz: number, long: number][] = what === 'paid' ? [[0, 784, .16], [.13, 1175, .34]] : [0, 1.7].flatMap(k => [[k, 659, .2], [k + .18, 880, .2], [k + .36, 659, .2], [k + .54, 988, .42]] as [number, number, number][]); out.gain.value = .16; out.connect(master)
  for (const [at, hz, long] of notes) for (const [k, loud] of [[1, 1], [2.01, .28]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz * k; g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(loud, t + at + .012); g.gain.exponentialRampToValueAtTime(.001, t + at + long); o.connect(g).connect(out); o.start(t + at); o.stop(t + at + long + .05) }
  return () => { out.gain.setTargetAtTime(0, c.currentTime, .04) }
}
