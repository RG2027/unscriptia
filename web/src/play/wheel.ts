// A vehicle of his own: what it costs to hire, how it drives, what it drinks, and the rules of the road. Only numbers and words, so that the tests read it too. Where it drives is in scene/drive.ts.
import { today } from './prices.ts'
import { rs } from '../rupees.ts'
import { note, owe, type Life } from './life.ts'

export type Own = 'scooter' | 'auto' | 'car'
/** What he has hired: its paint, what is in the tank, where it stands, the second of his life at which the hire is over, the kilometres, and the letters of the rules for which he has been warned already. */
export type Hired = { kind: Own; tone: string; fuel: number; x: number; z: number; turn: number; until: number; km: number; said: string; /** The number of it among his own things (goods.ts), or nothing if it is hired. */ mine?: number }
/** price: for HOURS of the city. tank: litres (kilos of CNG for the rickshaw). per: kilometres on one of them. top: metres a second on a free road. pull: how well it gets going. tight: the sharpest bend, as one over its radius. half: half its width and half its length. open: one needs the licence. */
export const MAKES: Record<Own, { name: string; price: number; tank: number; gives: number; per: number; cost: number; what: string; top: number; pull: number; tight: number; half: [number, number]; licence: boolean; text: string }> = {
  scooter: { name: 'Scooter', price: 250, tank: 5, gives: 1.5, per: 9, cost: 105, what: 'petrol', top: 16.7, pull: 3.4, tight: .5, half: [.36, .95], licence: false, text: 'Slips through everywhere. Everybody may ride it, with a helmet.' },
  auto: { name: 'Rickshaw', price: 300, tank: 4, gives: 2, per: 8, cost: 80, what: 'CNG', top: 13.9, pull: 2.3, tight: .42, half: [.66, 1.3], licence: true, text: 'Carry passengers and earn with every ride.' },
  car: { name: 'Car', price: 900, tank: 30, gives: 4, per: 4, cost: 105, what: 'petrol', top: 22.2, pull: 3.6, tight: .23, half: [.86, 1.95], licence: true, text: 'Fast and dry, and friends can come along.' },
}
/** How long a hire lasts, in hours of the city, and in seconds of play. */
export const HOURS = 6, LASTS = HOURS * 600
export const TONES: Record<Own, string[]> = { scooter: ['#c23a2c', '#23608c', '#e8e4da', '#2f7d62'], auto: ['#e9ac1c'], car: ['#e8e4da', '#8f1f2c', '#2d5fa8', '#55606a', /* Rajhans Vayu */ '#7d1420', '#12305c', '#e3a91f', '#1d1e23', /* Rajhans Mahal */ '#15171b', '#efe9dc', '#3c1a2d', '#1e3c33'] }
/** What can be hired comes in the first four paints. The others belong to the two fine cars (goods.ts): whoever sees one knows by its paint which it is. */
export const PLAIN = 4
export type Make = typeof MAKES[Own]
export const FINE: Record<'vayu' | 'mahal', Make> = {
  vayu: { ...MAKES.car, name: 'Rajhans Vayu', price: 0, tank: 50, gives: 50, per: 3, top: 27.8, pull: 5.4, tight: .22, half: [.97, 2.28], text: 'Long, low and quick, for two.' },
  mahal: { ...MAKES.car, name: 'Rajhans Mahal', price: 0, tank: 60, gives: 60, per: 2.5, top: 25, pull: 3.9, tight: .19, half: [.98, 2.6], text: 'The big quiet one.' },
}
/** Which of the fine cars a paint belongs to, if any. */
export const fine = (kind: string, tone: string): 'vayu' | 'mahal' | null => { const i = kind === 'car' ? TONES.car.indexOf(tone) : -1; return i < PLAIN ? null : i < 2 * PLAIN ? 'vayu' : 'mahal' }
export const make = (q: { kind: Own; tone: string }): Make => { const f = fine(q.kind, q.tone); return f ? FINE[f] : MAKES[q.kind] }
export const LICENCE = 'driving'
/** Somebody comes with a can. */
/** What a litre or a kilo costs today. */
export const pump = (q: { cost: number }) => q.cost * today.fuel
export const CAN = { litres: 1, cost: 250 }

export function whole(raw: unknown): Hired | null {
  const r = raw as Hired | null, n = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null; if (!r || typeof r !== 'object' || !Object.hasOwn(MAKES, r.kind)) return null
  const x = n(r.x, -1e5, 1e5), z = n(r.z, -1e5, 1e5), until = n(r.until, 0, 2e9); if (x === null || z === null || until === null || until > 1e9 && !Number.isInteger(r.mine)) return null
  return { kind: r.kind, tone: TONES[r.kind].includes(r.tone) ? r.tone : TONES[r.kind][0], fuel: n(r.fuel, 0, make({ kind: r.kind, tone: r.tone }).tank) ?? 0, x, z, turn: n(r.turn, -1e4, 1e4) ?? 0, until, km: n(r.km, 0, 1e6) ?? 0, said: typeof r.said === 'string' ? r.said.replace(/[^rwso]/g, '').slice(0, 4) : '', ...(Number.isInteger(r.mine) && { mine: r.mine }) }
}
/** Why he cannot have it, or nothing. */
export const noHire = (l: Life, kind: Own) => MAKES[kind].licence && !l.certs.includes(LICENCE) ? 'Needs the driving licence: three lessons at a school.' : l.money < MAKES[kind].price ? 'Not enough money.' : l.health < 15 ? 'Too ill to drive.' : ''
/** He hires one. What he had before goes back. */
export function hire(l: Life, kind: Own, tone: string, x: number, z: number, turn: number): Life | null {
  if (noHire(l, kind)) return null; const q = MAKES[kind]
  return { ...note({ ...l, money: l.money - q.price }, `Hired a ${q.name.toLowerCase()} for ${HOURS} hours.`, -q.price), ride: { kind, tone: TONES[kind].slice(0, PLAIN).includes(tone) ? tone : TONES[kind][0], fuel: q.gives, x, z, turn, until: l.age + LASTS, km: 0, said: '' } }
}
/** Fills the tank, or puts in what the money is enough for. Null when nothing goes in. */
export function fill(l: Life, can = false): Life | null {
  const r = l.ride; if (!r) return null; const q = make(r), cost = pump(q), room = q.tank - r.fuel; if (can) return l.money < CAN.cost || room <= 0 ? null : { ...note({ ...l, money: l.money - CAN.cost }, 'Somebody came with a can of fuel.', -CAN.cost), ride: { ...r, fuel: Math.min(q.tank, r.fuel + CAN.litres) } }
  const n = Math.min(Math.ceil(room * cost), Math.floor(l.money)); if (n < 10) return null; return { ...note({ ...l, money: l.money - n }, `${(n / cost).toFixed(1)} ${r.kind === 'auto' ? 'kilos of CNG' : 'litres of petrol'}.`, -n), ride: { ...r, fuel: Math.min(q.tank, r.fuel + n / cost) } }
}

// --- how it drives ---
export type Wheel = { x: number; z: number; turn: number; /** Metres a second, below 0 backwards. */ v: number; /** How sharp the bend is now, as one over its radius: above 0 to the left. */ bend: number }
export type Foot = { /** -1 to 1: what the foot and the hand say. */ gas: number; left: number; stop: boolean; /** Off the road it goes at the pace of a bicycle. */ road: boolean; /** 0 dry to 1 a cloudburst. */ wet: number; /** Is anything in the tank? Without it he pushes. */ fuel: boolean; /** The fastest that is safe because of who walks before it. */ most: number }
/** One moment of driving. Returns the metres it went. */
export function roll(w: Wheel, kind: Own, f: Foot, dt: number, q: Make = MAKES[kind]): number {
  const grip = 1 - .38 * f.wet, top = Math.min(f.fuel ? f.road ? q.top * (1 - .15 * f.wet) : 4.2 : 1.1, f.most), brake = (kind === 'car' ? 7.5 : 6.2) * grip
  if (f.stop) w.v -= Math.sign(w.v) * Math.min(Math.abs(w.v), 8.5 * grip * dt)
  else if (f.gas > 0) { if (w.v < 0) w.v = Math.min(0, w.v + brake * dt); else if (w.v < top) w.v = Math.min(top, w.v + q.pull * f.gas * (1 - .75 * w.v / q.top) * dt) }
  else if (f.gas < 0) { if (w.v > .05) w.v = Math.max(0, w.v + brake * f.gas * dt); else w.v = Math.max(f.fuel ? -2.2 : -.8, w.v - 1.6 * dt) }
  else w.v -= Math.sign(w.v) * Math.min(Math.abs(w.v), (.55 + .0045 * w.v * w.v) * dt)
  if (w.v > top) w.v = Math.max(top, w.v - (f.most < q.top && w.v > f.most ? 9 : 5) * dt)
  const most = Math.min(q.tight, 4.6 * grip / Math.max(1, w.v * w.v)); w.bend += (f.left * most - w.bend) * Math.min(1, dt * (kind === 'car' ? 5 : 6.5)); w.bend = Math.max(-most, Math.min(most, w.bend))
  const go = w.v * dt; w.turn += w.bend * go / 2; w.x += Math.sin(w.turn) * go; w.z += Math.cos(w.turn) * go; w.turn += w.bend * go / 2; return Math.abs(go)
}
/** Metres that it needs to stand. */
export const needs = (v: number, wet: number) => v * v / (2 * 7 * (1 - .38 * wet)) + v * .12
/** The fastest at which it still stands within `room` metres. */
export const within = (room: number, wet: number) => room <= 0 ? 0 : Math.sqrt(2 * 7 * (1 - .38 * wet) * room * .8)
/** What a way drinks, for the metres it is long. */
export const drinks = (q: { kind: Own; tone: string }, metres: number) => metres / 1000 / make(q).per

// --- the rules ---
export type Rule = 'r' | 'w' | 's' | 'o'
export const RULES: Record<Rule, { fine: number; warn: string; text: string }> = {
  r: { fine: 500, warn: 'That signal was red. Next time it costs', text: 'Drove through a red signal.' },
  w: { fine: 500, warn: 'In India one keeps to the left. Next time it costs', text: 'Drove on the wrong side of the road.' },
  s: { fine: 400, warn: 'Too fast here. Next time it costs', text: 'Drove too fast.' },
  o: { fine: 500, warn: 'This is a one-way street. Next time it costs', text: 'Drove against a one-way street.' },
}
/** The speed that is allowed on a road, in kilometres an hour, by its class on the map: a highway, a main road, a lane. */
export const limit = (c: number) => c <= 1 ? 60 : c <= 3 ? 50 : 30
/** He has broken a rule: the first time of each there is a warning, then the fine. Returns the words for him too. */
export function caught(l: Life, rule: Rule): [Life, string] {
  const r = l.ride, q = RULES[rule]; if (!r) return [l, '']; if (!r.said.includes(rule)) return [{ ...l, ride: { ...r, said: r.said + rule } }, `${q.warn} ${rs(q.fine)}.`]
  return [owe(l, q.fine, q.text), `${q.text} ${rs(q.fine)}.`]
}

// --- passengers ---
/** A passenger of the rickshaw: where he wants to go, what he pays, and how he likes it: every bump and every fine takes something off. */
export type Guest = { to: string; x: number; z: number; pay: number; mood: number }
export const fareFor = (metres: number) => Math.round((90 + metres * .42) / 10) * 10
export const paid = (g: Guest) => Math.max(10, Math.round(g.pay * (.7 + .3 * g.mood) / 5) * 5)
/** A ride is over: it counts as work, and it tires a little. */
export function drove(l: Life, g: Guest): Life {
  const n = paid(g), back = Math.min(l.debt, Math.floor(n / 2)), t = 'rickshaw driver', out = note({ ...l, money: l.money + n - back, debt: l.debt - back, earned: l.earned + n, shifts: l.shifts + 1, trades: { ...l.trades, [t]: (l.trades[t] ?? 0) + 1 }, rest: Math.max(0, l.rest - 4), food: Math.max(0, l.food - 3) }, `Drove a passenger to ${g.to}.`, n)
  return back ? note(out, 'Paid back a part of the debts.', -back) : out
}
