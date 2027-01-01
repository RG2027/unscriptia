// A business of one's own: from a stall in the street to a company, alone or with up to three partners. It earns while one of them plays, if somebody stands behind the counter: they themselves, or people whom they pay. Only numbers and words; the stall itself is drawn by scene/Things.tsx.
// The server keeps it (server/unscriptia/api/lives.py, with the same numbers) and does every step, because money in it belongs to more than one. What is here lets the page count along until it hears from there.

import { earns } from './prices.ts'

export type Firm = { kind: string; name: string; level: number; staff: number; till: number; x: number; z: number; face: number; area: string; /** What it has taken in all. */ took: number; id: string; /** Did he open it? Then it is his to move, to sell and to share. */ boss: boolean; /** Who runs it: he who opened it first. put: what each has paid into it. */ mates: { id: string; name: string; put: number; on: boolean }[]
  /** The day of the city, and what it took on each of the last seven: [day, rupees]. */ today: number; days: [number, number][]; /** May others work here? */ jobs: boolean; /** Who has worked here: how many shifts, and the name. */ crew: [number, string][] }
/** What one can sell: what it is called, its goods, what the stall costs, how well it goes, the colour of its roof and when people come. */
export const TRADES: Record<string, { name: string; sells: string; cost: number; go: number; color: string; best: [number, number][]; shape: string }> = {
  chai: { name: 'Chai stall', sells: 'cutting chai', cost: 6000, go: 1, color: '#c8432f', best: [[7, 11], [16, 20]], shape: 'thela' }, flowers: { name: 'Flower stall', sells: 'garlands', cost: 6500, go: 1, color: '#d9608a', best: [[6, 11], [17, 20]], shape: 'flowers' }, fruit: { name: 'Fruit cart', sells: 'fruit', cost: 7000, go: 1.06, color: '#3f8f5a', best: [[9, 20]], shape: 'fruit' },
  bhel: { name: 'Bhel stall', sells: 'bhel and sev puri', cost: 8000, go: 1.16, color: '#e6a32e', best: [[16, 23]], shape: 'bhel' }, vadapav: { name: 'Vada pav stall', sells: 'vada pav', cost: 9000, go: 1.26, color: '#d97b29', best: [[8, 11], [17, 22]], shape: 'vada pav' }, books: { name: 'Book stall', sells: 'books', cost: 10000, go: 1.3, color: '#3a6ea5', best: [[10, 20]], shape: 'books' },
}
/** How it grows: what it is then, what the step costs, rupees a minute in an ordinary hour, the people it needs, and how much the till holds before somebody has to empty it. */
export const LEVELS: { is: string; cost: number; rate: number; staff: number; till: number }[] = [
  { is: 'a stall', cost: 0, rate: 90, staff: 1, till: 2000 }, { is: 'a bigger stall', cost: 15000, rate: 220, staff: 2, till: 5000 }, { is: 'a shop', cost: 50000, rate: 650, staff: 4, till: 15000 }, { is: 'five shops', cost: 200000, rate: 2200, staff: 12, till: 50000 }, { is: 'a company with shops all over the city', cost: 800000, rate: 8000, staff: 40, till: 200000 },
]
/** Rupees a minute for everybody who is paid, off what comes in while it is open; and how many can run it together. */
export const WAGE = 7, MATES = 4, FIRMS = 5
/** A shift at somebody else's business, by its size, and what its owner has of it. Whoever has worked there fifteen times gets a quarter more, after forty times a half. */
export const JOBS = [220, 260, 320, 380, 450], MORE = .25
export const wageAt = (level: number, n: number) => earns(JOBS[level] * (n >= 40 ? 1.5 : n >= 15 ? 1.25 : 1))
const level = (f: Firm) => LEVELS[f.level]
/** How many come at this hour: none in the night, and most when the goods are wanted. */
export const crowd = (kind: string, h: number) => h < 6 || h >= 23.5 ? 0 : TRADES[kind].best.some(([a, b]) => h >= a && h < b) ? 1.35 : .7
/** Rupees a minute now. here: does he stand behind the counter himself? */
export const rate = (f: Firm, h: number, here: boolean, /** What the weather makes of it (sky.ts). */ sky = 1) => level(f).rate * sky * TRADES[f.kind].go * crowd(f.kind, h) * Math.min(1, (f.staff + (here ? 1 : 0)) / level(f).staff)
/** What its people cost a minute, now. */
export const wages = (f: Firm, h: number) => crowd(f.kind, h) ? f.staff * WAGE : 0
/** `dt` seconds of business. What does not fit into the till is not sold. */
export function trade(f: Firm, dt: number, h: number, here: boolean, sky = 1): Firm { const n = Math.min(level(f).till - f.till, (rate(f, h, here, sky) - wages(f, h)) * dt / 60); return n > 0 ? { ...f, till: f.till + n, took: f.took + n, days: counted(f, n) } : f }
const counted = (f: Firm, n: number): Firm['days'] => { const last = f.days.at(-1); return last && last[0] === f.today ? [...f.days.slice(0, -1), [last[0], last[1] + n]] : [...f.days, [f.today, n] as [number, number]].slice(-7) }
/** What it took on a day of the city. */
export const tookOn = (f: Firm, day: number) => f.days.find(d => d[0] === day)?.[1] ?? 0
export const full = (f: Firm) => f.till >= level(f).till - 1
/** What somebody gives for it: half of what was put in, and what is in the till. */
export const value = (f: Firm) => Math.round((TRADES[f.kind].cost + LEVELS.slice(1, f.level + 1).reduce((s, q) => s + q.cost, 0)) / 2 + f.till)
/** And what of that is his: of the goods by what he put in, of the till as much as everybody. */
export const share = (f: Firm, id: string) => { const all = f.mates.reduce((s, m) => s + m.put, 0) || 1, own = f.mates.find(m => m.id === id)?.put ?? 0; return Math.round((value(f) - f.till) * own / all + f.till / f.mates.length) }
/** As it came from the server, or nothing. */
export function wholeFirm(raw: unknown): Firm | null { const f = raw as Firm | null; return f && typeof f === 'object' && Object.hasOwn(TRADES, f.kind) && LEVELS[f.level] && Array.isArray(f.mates) && [f.x, f.z, f.face, f.staff, f.till, f.took].every(n => Number.isFinite(n)) ? { ...f, today: Number(f.today) || 0, jobs: f.jobs !== false, crew: Array.isArray(f.crew) ? f.crew : [], days: Array.isArray(f.days) ? f.days.filter(d => Array.isArray(d) && d.every(Number.isFinite)) : [] } : null }
/** Of several the one that is meant: the one before which he stands, else the one he looked after last, else the first. */
export const meant = (all: Firm[], x: number, z: number, last = ''): Firm | null => all.find(f => Math.hypot(f.x - x, f.z - z) < 9) ?? all.find(f => f.id === last) ?? all[0] ?? null

/** A parcel to carry: what it brings by the way, and the seconds in which somebody who hurries is there. */
export type Parcel = { to: string; x: number; z: number; pay: number; until: number; all: number }
export const fee = (metres: number) => Math.round((80 + metres * .5) / 10) * 10, seconds = (metres: number) => Math.round(45 + metres / 2.4), TIP = .25
/** Handed over: in time with a tip, late with a half. */
export const handed = (p: Pick<Parcel, 'pay'>, late: boolean) => late ? Math.round(p.pay / 2) : Math.round(p.pay * (1 + TIP))
