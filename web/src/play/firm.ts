// A business of one's own: from a stall in the street to a company. It earns while somebody plays, if somebody stands behind the counter: he himself, or people whom he pays. Only numbers and words; the stall itself is drawn by scene/Things.tsx.
import { note, pay, type Life } from './life.ts'
import { rs } from '../rupees.ts'

export type Firm = { kind: string; name: string; level: number; staff: number; till: number; x: number; z: number; face: number; area: string; /** The day it opened, and what it has taken in all. */ since: number; took: number }
/** What one can sell: what it is called, its goods, what the stall costs, how well it goes, the colour of its roof and when people come. */
export const TRADES: Record<string, { name: string; sells: string; cost: number; go: number; color: string; best: [number, number][]; shape: string }> = {
  chai: { name: 'Chai stall', sells: 'cutting chai', cost: 6000, go: 1, color: '#c8432f', best: [[7, 11], [16, 20]], shape: 'thela' }, flowers: { name: 'Flower stall', sells: 'garlands', cost: 6500, go: 1, color: '#d9608a', best: [[6, 11], [17, 20]], shape: 'flowers' }, fruit: { name: 'Fruit cart', sells: 'fruit', cost: 7000, go: 1.06, color: '#3f8f5a', best: [[9, 20]], shape: 'fruit' },
  bhel: { name: 'Bhel stall', sells: 'bhel and sev puri', cost: 8000, go: 1.16, color: '#e6a32e', best: [[16, 23]], shape: 'bhel' }, vadapav: { name: 'Vada pav stall', sells: 'vada pav', cost: 9000, go: 1.26, color: '#d97b29', best: [[8, 11], [17, 22]], shape: 'vada pav' }, books: { name: 'Book stall', sells: 'books', cost: 10000, go: 1.3, color: '#3a6ea5', best: [[10, 20]], shape: 'books' },
}
/** How it grows: what it is then, what the step costs, rupees a minute in an ordinary hour, the people it needs, and how much the till holds before somebody has to empty it. */
export const LEVELS: { is: string; cost: number; rate: number; staff: number; till: number }[] = [
  { is: 'a stall', cost: 0, rate: 90, staff: 1, till: 2000 }, { is: 'a bigger stall', cost: 15000, rate: 220, staff: 2, till: 5000 }, { is: 'a shop', cost: 50000, rate: 650, staff: 4, till: 15000 }, { is: 'five shops', cost: 200000, rate: 2200, staff: 12, till: 50000 }, { is: 'a company with shops all over the city', cost: 800000, rate: 8000, staff: 40, till: 200000 },
]
export const WAGES = 300
const level = (f: Firm) => LEVELS[f.level]
/** How many come at this hour: none in the night, and most when the goods are wanted. */
export const crowd = (kind: string, h: number) => h < 6 || h >= 23.5 ? 0 : TRADES[kind].best.some(([a, b]) => h >= a && h < b) ? 1.35 : .7
/** Rupees a minute now. here: does he stand behind the counter himself? */
export const rate = (f: Firm, h: number, here: boolean) => level(f).rate * TRADES[f.kind].go * crowd(f.kind, h) * Math.min(1, (f.staff + (here ? 1 : 0)) / level(f).staff)
/** `dt` seconds of business. What does not fit into the till is not sold. */
export function trade(f: Firm, dt: number, h: number, here: boolean): Firm { const n = Math.min(level(f).till - f.till, rate(f, h, here) * dt / 60); return n > 0 ? { ...f, till: f.till + n, took: f.took + n } : f }
export const full = (f: Firm) => f.till >= level(f).till - 1
export function begin(l: Life, kind: string, name: string, x: number, z: number, face: number, area: string): Life | null {
  const t = TRADES[kind]; if (!t || l.firm) return null; const called = name.trim().slice(0, 28) || t.name, out = pay(l, t.cost, `Opened a business: ${called}.`); return out && { ...out, firm: { kind, name: called, level: 0, staff: 0, till: 0, x, z, face, area, since: l.day, took: 0 } }
}
/** The takings go into his own pocket. */
export function empty(l: Life): Life { const n = Math.floor(l.firm?.till ?? 0); return n ? note({ ...l, money: l.money + n, earned: l.earned + n, firm: { ...l.firm!, till: l.firm!.till - n } }, `The takings of ${l.firm!.name}.`, n) : l }
export function grow(l: Life): Life | null { const f = l.firm, next = f && LEVELS[f.level + 1]; if (!next) return null; const out = pay(l, next.cost, `${f.name} is ${next.is} now.`); return out && { ...out, firm: { ...f, level: f.level + 1 } } }
export function hire(l: Life, n: number): Life { const f = l.firm; return f ? { ...l, firm: { ...f, staff: Math.max(0, Math.min(level(f).staff, f.staff + n)) } } : l }
/** Wages for a day, out of the till first. Whoever cannot pay stands there alone again. */
export function payday(l: Life): Life {
  const f = l.firm; if (!f?.staff) return l; const all = f.staff * WAGES, till = Math.min(Math.floor(f.till), all), own = all - till
  if (own > l.money) return note({ ...l, firm: { ...f, staff: 0 } }, `No money for the wages: everybody at ${f.name} has gone.`)
  return note({ ...l, money: l.money - own, firm: { ...f, till: f.till - till } }, `Wages for ${f.staff} at ${f.name}${till ? own ? ', partly from the till' : ', from the till' : ''}.`, -all)
}
/** What somebody gives for it: half of what was put in, and what is in the till. */
export const value = (f: Firm) => Math.round((TRADES[f.kind].cost + LEVELS.slice(1, f.level + 1).reduce((s, q) => s + q.cost, 0)) / 2 + f.till)
export function sell(l: Life): Life { const f = l.firm; if (!f) return l; const n = value(f); return note({ ...l, money: l.money + n, firm: null }, `Sold ${f.name} for ${rs(n)}.`, n) }
/** As a browser has kept it, or nothing. */
export function wholeFirm(raw: unknown): Firm | null {
  const f = raw as Firm | null; if (!f || typeof f !== 'object' || !Object.hasOwn(TRADES, f.kind) || ![f.x, f.z, f.face, f.level, f.staff, f.till].every(n => Number.isFinite(n)) || typeof f.name !== 'string') return null; const lv = Math.max(0, Math.min(LEVELS.length - 1, Math.round(f.level)))
  return { kind: f.kind, name: f.name.slice(0, 28), level: lv, staff: Math.max(0, Math.min(LEVELS[lv].staff, Math.round(f.staff))), till: Math.max(0, Math.min(LEVELS[lv].till, f.till)), x: f.x, z: f.z, face: f.face, area: typeof f.area === 'string' ? f.area.slice(0, 40) : '', since: Number.isFinite(f.since) ? Math.round(f.since) : 1, took: Number.isFinite(f.took) ? Math.max(0, f.took) : 0 }
}

/** A parcel to carry: what it brings by the way, and the seconds in which somebody who hurries is there. */
export type Parcel = { to: string; x: number; z: number; pay: number; until: number; all: number }
export const fee = (metres: number) => Math.round((80 + metres * .5) / 10) * 10, seconds = (metres: number) => Math.round(45 + metres / 2.4), TIP = .25
/** Handed over: in time with a tip, late with a half. */
export const handed = (p: Pick<Parcel, 'pay'>, late: boolean) => late ? Math.round(p.pay / 2) : Math.round(p.pay * (1 + TIP))
