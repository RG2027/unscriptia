// The life of somebody's own character: the money in the pocket, hunger, sleep and health, and what becomes of them. Only numbers and words are here; nothing is drawn.
// The browser plays it, and the server keeps it for the login (play/keep.ts).
// A life goes on while one plays, and stands still while one is away: nobody starves because somebody had to go to work. A day of it lasts from one sleep to the next.
import { rs } from '../rupees.ts'
import { hospital, lasts } from './body.ts'
import { dear } from './prices.ts'
import { wholeFirm, type Firm } from './firm.ts'
import { whole as hired, type Hired } from './wheel.ts'

export type Line = { day: number; text: string; /** Rupees that came or went. */ n?: number }
export type Room = { x: number; z: number; area: string; name: string }
export type Bill = { k: 'rent' | 'power' | 'care'; n: number; /** By when it should be paid, in seconds of play. */ due: number; late: boolean }
/** What a room costs by the month (bills.ts): when the next bills come, units of power since the last ones, is the cooler on, and does the bank pay by itself? */
export type Home = { next: number; units: number; cooler: boolean; auto: boolean }
export type Life = {
  money: number; debt: number
  /** From 0 to 100: how full, how rested, how well. */
  food: number; rest: number; health: number
  /** Seconds of play, and how many of them there were at the last sleep. */
  age: number; woke: number; day: number
  /** The rented room, if there is one. */ room: Room | null; home: Home | null; /** Bills that are not paid yet. */ bills: Bill[]
  /** A business of his own (firm.ts). The server keeps it apart from the life. */ firm: Firm | null; /** All of them; the one above is the one at hand. */ firms: Firm[]
  /** The scooter, rickshaw or car that he drives (wheel.ts), and what is left in the tanks of his own that stand at home, by their number. */ ride: Hired | null; tanks: Record<string, number>
  /** All that was ever earned, shifts that were worked, and those in each trade. */
  earned: number; shifts: number; trades: Record<string, number>
  /** Courses: lessons that were taken, and what is finished. */ study: Record<string, number>; certs: string[]; /** Degrees of the university, trades for which an interview went well, and when he may try one again that did not (school.ts). */ degrees: string[]; hired: string[]; tried: Record<string, number>
  /** How wet he is, 0 to 100, and whether he has a cold (sky.ts). */ soak: number; cold: boolean
  /** The body (body.ts): how fit he is, 0 to 100; a fever, in nights that it still takes; and until when he is insured, in seconds of play, or 0. */ fit: number; ill: number; cover: number
  lines: Line[]; /** Warned already, so that it is said once. */ told: string
  /** The day of the last free plate. */ fed: number; /** Where he was last: there he is again on the next day, on whatever device. */ at: [number, number] | null; /** The last line of the server's book that is in here: money that passed between players, and the business. */ got: number; /** How it ended, when it has. */ over: string
}

export const START = 4000, BILL = 1200, DOCTOR = 300, FINE = 500, HOTEL = 1500, LESSON = 30, SHIFT = 45
/** Seconds of play until a full stomach is empty and somebody who has slept well can hardly stand. */
const HUNGRY = 2400, TIRED = 3600
/** What a shift takes out of somebody, and what a night gives back: in a bed of one's own, and on a bench. */
const WORK = { food: 9, rest: 15 }, BED = { rest: 100, health: 14 }, ROUGH = { rest: 62, health: -7 }, NIGHT_FOOD = 18
export const WEAK = 30, LINES = 60
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n))

export const born = (): Life => ({ money: START, debt: 0, food: 75, rest: 90, health: 100, age: 0, woke: 0, day: 1, room: null, home: null, bills: [], firm: null, firms: [], ride: null, tanks: {}, earned: 0, shifts: 0, trades: {}, study: {}, certs: [], degrees: [], hired: [], tried: {}, soak: 0, cold: false, fit: 50, ill: 0, cover: 0, lines: [{ day: 1, text: `Came to Mumbai with ${rs(START)}.` }], told: '', fed: 0, at: null, got: 0, over: '' })

/** A point of the map, or nothing. */
export const spot = (v: unknown): [number, number] | null => Array.isArray(v) && v.length === 2 && v.every(n => typeof n === 'number' && Math.abs(n) < 1e5) ? [v[0], v[1]] : null
/** A life as it was kept, or nothing if it makes no sense. What was kept may be old, cut off or changed by hand. */
export function whole(raw: unknown): Life | null {
  if (!raw || typeof raw !== 'object') return null; const r = raw as Record<string, unknown>, b = born()
  const num = (k: keyof Life, lo: number, hi: number) => { const v = r[k]; return typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : b[k] as number }, str = (v: unknown, most: number) => typeof v === 'string' ? v.slice(0, most) : ''
  const counts = (v: unknown, hi: number) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v as object : {}).filter(([k, n]) => k.length < 30 && typeof n === 'number' && n > 0 && Number.isFinite(n)).slice(0, 60).map(([k, n]) => [k, Math.min(hi, Math.round(n as number))]))
  const words = (v: unknown) => Array.isArray(v) ? [...new Set((v as unknown[]).filter((c): c is string => typeof c === 'string' && c.length < 30))].slice(0, 30) : []
  const q = r.room as Room | null, room = q && typeof q === 'object' && Number.isFinite(q.x) && Number.isFinite(q.z) ? { x: q.x, z: q.z, area: str(q.area, 40), name: str(q.name, 80) } : null
  const h = r.home as Home | null, age = num('age', 0, 1e9), home = h && typeof h === 'object' && Number.isFinite(h.next) && Number.isFinite(h.units) ? { next: clamp(h.next, 0, age + 2400), units: clamp(h.units, 0, 5000), cooler: h.cooler === true, auto: h.auto === true } : null
  const bills = Array.isArray(r.bills) ? (r.bills as Bill[]).filter(q => q && (q.k === 'rent' || q.k === 'power' || q.k === 'care') && Number.isFinite(q.n) && q.n > 0 && Number.isFinite(q.due)).slice(-12).map(q => ({ k: q.k, n: Math.min(1e5, Math.round(q.n)), due: q.due, late: q.late === true })) : []
  const lines = Array.isArray(r.lines) ? (r.lines as Line[]).filter(l => l && typeof l.text === 'string' && Number.isFinite(l.day)).slice(-LINES).map(l => ({ day: Math.round(l.day), text: l.text.slice(0, 160), ...(Number.isFinite(l.n) && { n: Math.round(l.n!) }) })) : b.lines
  return { money: Math.round(num('money', 0, 1e10)), debt: Math.round(num('debt', 0, 1e7)), food: num('food', 0, 100), rest: num('rest', 0, 100), health: num('health', 0, 100), age, woke: num('woke', 0, 1e9), day: Math.round(num('day', 1, 1e6)), room, home, bills, firm: wholeFirm(r.firm), firms: [], ride: hired(r.ride), tanks: Object.fromEntries(Object.entries(r.tanks && typeof r.tanks === 'object' ? r.tanks as object : {}).filter(([k, n]) => /^\d{1,6}$/.test(k) && typeof n === 'number' && n >= 0 && n <= 100).slice(0, 12)) as Record<string, number>, earned: Math.round(num('earned', 0, 1e12)), shifts: Math.round(num('shifts', 0, 1e7)),
    trades: counts(r.trades, 1e6), study: counts(r.study, 50), certs: words(r.certs), degrees: words(r.degrees), hired: words(r.hired), tried: counts(r.tried, 1e9), soak: num('soak', 0, 100), cold: r.cold === true, fit: num('fit', 0, 100), ill: Math.round(num('ill', 0, 2)), cover: num('cover', 0, age + 2400), lines, told: str(r.told, 40), fed: Math.round(num('fed', 0, 1e6)), at: spot(r.at), got: Math.round(num('got', 0, 1e9)), over: str(r.over, 160) }
}

export const note = (l: Life, text: string, n?: number): Life => ({ ...l, lines: [...l.lines, { day: l.day, text, ...(n !== undefined && { n }) }].slice(-LINES) })
/** Money that comes in. What is owed goes off first, a half of it at a time: nobody works a day for nothing. */
export function earn(l: Life, n: number, text: string): Life {
  const back = Math.min(l.debt, Math.floor(n / 2)), out = note({ ...l, money: l.money + n - back, debt: l.debt - back, earned: l.earned + n }, text, n)
  return back ? note(out, l.debt === back ? 'Paid off everything that was owed.' : 'Paid back a part of the debts.', -back) : out
}
/** Money that goes out, if it is there. */
export const pay = (l: Life, n: number, text: string): Life | null => n > l.money ? null : note({ ...l, money: l.money - n }, text, -n)
/** Money that has to be paid: what is missing is owed. */
export const owe = (l: Life, n: number, text: string): Life => { const now = Math.min(n, l.money); return note({ ...l, money: l.money - now, debt: l.debt + n - now }, n > now ? `${text} ${rs(n - now)} of it is owed.` : text, -now) }

/** What `dt` seconds do. Hunger and tiredness grow; whoever is empty gets weak, and whoever eats and sleeps gets well again. run: running makes hungry and tired sooner. ease: sitting on a bench. */
export function live(l: Life, dt: number, run = false, ease = false): Life {
  if (l.over) return l; const more = run ? 1.8 : 1, food = clamp(l.food - 100 / HUNGRY * dt * more), rest = clamp(l.rest - 100 / TIRED * dt * (ease ? -2.5 : (more + (l.ill ? .8 : 0)) * lasts(l)))
  const harm = (food <= 0 ? 4.2 : food < 12 ? .8 : 0) + (rest <= 0 ? 2.4 : 0), heal = !harm && food > 35 && rest > 25 ? 1.3 : 0
  return { ...l, food, rest, health: clamp(l.health + (heal - harm) * dt / 60), age: l.age + dt }
}
/** What to tell somebody now, if anything: each thing once, until it is over. */
export function warning(l: Life): [key: string, text: string] {
  return l.health <= 0 ? ['end', ''] : l.health < 15 ? ['dying', 'You can hardly stand. Eat, sleep or see a doctor now, or this life ends.'] : l.food <= 0 ? ['empty', 'Nothing in the stomach. Your health is going down: eat something.'] : l.rest <= 0 ? ['tired', 'You are falling asleep on your feet. Your health is going down: sleep.']
    : l.health < WEAK ? ['weak', 'You are weak: no running and no jumping until you have eaten and slept.'] : l.food < 20 ? ['hungry', 'You are hungry. Look for a stall or a place to eat.'] : l.rest < 15 ? ['sleepy', 'You are very tired. Go home and sleep, or lie down on a bench.'] : ['', '']
}
export const weak = (l: Life) => l.health < WEAK || l.food <= 0 || l.rest <= 0

/** Something to eat. filling: as the city counts it, from 1 to 70. */
export function eat(l: Life, what: string, price: number, filling: number, where: string): Life | null {
  const out = pay(l, price, `Had ${what}${where ? ` at ${where}` : ''}.`); return out && { ...out, food: clamp(out.food + filling), told: '' }
}
/** Something eaten that is paid for already. */
export const fed = (l: Life, filling: number): Life => ({ ...l, food: clamp(l.food + filling), told: '' })
/** Temples and gurudwaras feed whoever has nothing, once a day. */
export const plate = (l: Life, where: string): Life => note({ ...l, food: clamp(l.food + 45), fed: l.day, told: '' }, `A free plate of food${where ? ` at ${where}` : ''}.`)
/** A shift of a trade: the wage by what somebody has learned and how long they have done it. */
export function wage(l: Life, trade: string, course: string, pays: [number, number, number]) { const n = l.trades[trade] ?? 0; return (course && l.certs.includes(course) ? pays[1] : pays[0]) + pays[2] * (n >= 40 ? 2 : n >= 15 ? 1 : 0) }
/** Too empty or too tired for a shift, or nothing. */
/** What a shift takes out of somebody, when the wage comes from the server. */
export const tired = (l: Life, trade: string): Life => ({ ...l, food: clamp(l.food - WORK.food), rest: clamp(l.rest - WORK.rest), shifts: l.shifts + 1, trades: { ...l.trades, [trade]: (l.trades[trade] ?? 0) + 1 } })
export const unfit = (l: Life) => l.rest < WORK.rest ? 'Too tired to work. Sleep first.' : l.food < WORK.food ? 'Too hungry to work. Eat first.' : l.health < 15 ? 'Too ill to work.' : ''
export function work(l: Life, trade: string, n: number, where: string): Life {
  const out = earn({ ...l, food: clamp(l.food - WORK.food), rest: clamp(l.rest - WORK.rest), shifts: l.shifts + 1, trades: { ...l.trades, [trade]: (l.trades[trade] ?? 0) + 1 } }, n, `Worked a shift as a ${trade}${where ? ` at ${where}` : ''}.`), k = out.trades[trade]
  return k === 15 || k === 40 ? note(out, `A better wage: ${k} shifts as a ${trade} and nobody complained.`) : out
}
/** Units of power that a night at home takes. */
export const NIGHT = 8
/** Is the light out? So it is while a late bill for power is not paid: one sleeps in the heat then, and not so well. */
export const dark = (l: Pick<Life, 'bills'>) => l.bills.some(b => b.k === 'power' && b.late)
/** A night. At home it costs only power, in a hotel it is paid first; without the money the door stays shut, and there is always a bench. */
export function sleep(l: Life, bed: 'room' | 'own' | 'hotel' | 'bench'): Life | null {
  if (bed === 'room' && !l.room) return null; const at = bed === 'room' || bed === 'own', paid = bed === 'hotel' ? pay(l, dear(HOTEL, 'rooms'), 'A night in a hotel.') : l; if (!paid) return null; const hot = at && dark(l), cool = at && !hot && l.home?.cooler, g = bed === 'bench' ? ROUGH : hot ? { rest: 82, health: 4 } : cool ? { rest: 100, health: 22 } : bed === 'own' ? { rest: 100, health: 18 } : BED
  const out = { ...paid, ...(at && l.home && !hot && { home: { ...l.home, units: l.home.units + NIGHT } }), food: clamp(paid.food - NIGHT_FOOD), rest: clamp(Math.max(paid.rest, g.rest)), health: clamp(paid.health + (paid.food > NIGHT_FOOD || g.health < 0 ? g.health : 0), 1), day: paid.day + 1, woke: paid.age, told: '', soak: 0, cold: paid.cold && bed === 'bench', ill: bed === 'bench' ? paid.ill : Math.max(0, paid.ill - 1) }
  return note(out, bed === 'bench' ? 'Slept on a bench. The back says so.' : bed === 'hotel' ? 'Slept well in a hotel.' : hot ? 'Slept at home in the heat: there is no power until the bill is paid.' : bed === 'own' ? 'Slept well, at home within one\'s own walls.' : 'Slept well at home.')
}
/** One lesson of a course. The last one brings the paper. */
export function learn(l: Life, id: string, name: string, lessons: number, price: number): Life | null {
  if (l.certs.includes(id)) return null; const out = pay(l, price, `A lesson of ${name.toLowerCase()}.`); if (!out) return null; const n = (l.study[id] ?? 0) + 1, next = { ...out, study: { ...out.study, [id]: n }, rest: clamp(out.rest - 6), food: clamp(out.food - 3) }
  return n >= lessons ? note({ ...next, certs: [...next.certs, id] }, `Finished the course ${name}.`) : next
}
export const doctor = (l: Life, n = DOCTOR): Life | null => { const out = l.cover ? note(l, 'A doctor and medicine, paid by the insurance.') : pay(l, n, 'A doctor and medicine.'); return out && { ...out, ill: 0, health: clamp(Math.max(out.health + 35, 45)), told: '', soak: 0, cold: false } }
/** Health is gone. Whoever can pay the hospital wakes up there; whoever has nothing, and nobody to lend it, is gone. */
export function collapse(l: Life): Life {
  const why = l.food <= 0 ? 'hunger' : l.rest <= 0 ? 'exhaustion' : 'weakness'
  const bill = hospital(l, BILL)
  if (l.money >= bill) return note({ ...l, money: l.money - bill, health: 42, food: Math.max(l.food, 45), rest: Math.max(l.rest, 55), day: l.day + 1, woke: l.age, told: '', soak: 0, cold: false }, `Collapsed from ${why} and woke up in hospital. The bill was ${rs(bill)}.`, -bill)
  return note({ ...l, health: 0, over: `${l.day} ${l.day === 1 ? 'day' : 'days'} in Mumbai. It ended with ${why}, and with ${rs(l.money)} in the pocket.` }, `Died of ${why}.`)
}
/** Rupees of a life, in a word: what there is less what is owed. */
export const worth = (l: Life) => l.money - l.debt

/** A line of the server's book. e: it counts as earned. */
export type Booked = { i: number; n: number; text: string; e?: 1 }
/** Writes what the server has booked into the life, each line once, however often it is heard of. Nobody is asked whether he can pay: the server has looked. */
export function hears(l: Life, news: Booked[]): Life {
  for (const q of news) if (q.i > l.got) { l = q.n < 0 ? owe(l, -q.n, q.text) : note({ ...l, money: l.money + q.n, earned: l.earned + (q.e ? q.n : 0) }, q.text, q.n || undefined); l = { ...l, got: q.i } } return l
}
