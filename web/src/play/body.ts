// The body over the years: fitness, a fever now and then, slow ageing, and an insurance that pays the doctor. Only numbers and words, so that the tests read it too.
// Everything here counts the time that somebody plays, and nothing of it the time that he is away: whoever looks in once a week comes back exactly as old and as well as he left. Nobody dies of age.
import { rs } from '../rupees.ts'
import { note, type Life } from './life.ts'

/** How old everybody begins, seconds of play in a year, and from when on health no longer fills up quite as far. */
export const BEGINS = 22, YEAR = 7200, OLD = 60, REST_AT = 65
export const years = (l: Pick<Life, 'age'>) => BEGINS + Math.floor(l.age / YEAR)
/** How far health fills up at most: in full until sixty, then a little less each year, and never below 70. */
export const fullest = (l: Pick<Life, 'age'>) => Math.max(70, 100 - Math.max(0, years(l) - OLD))
/** A month of the insurance, how much of a hospital's bill it pays, and what a while in the gym costs and brings. */
export const COVER = 150, PAYS = .9, GYM = 50, TRAINS = 9, MONTH = 2400
/** How much longer somebody who is fit lasts: a tenth less tired at 100, a tenth more at 0. */
export const lasts = (l: Pick<Life, 'fit'>) => 1.1 - .2 * l.fit / 100
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n)), dice = (n: number) => { const s = Math.sin(n * 91.7 + 47.3) * 43758.5453; return s - Math.floor(s) }
/** How likely a fever is in ten minutes of play: seldom for who is fit, rested and has eaten, and a little oftener with the years. */
export const risk = (l: Pick<Life, 'fit' | 'food' | 'rest' | 'age' | 'soak'>) => clamp(.02 + (50 - l.fit) / 1500 + (l.food < 25 ? .05 : 0) + (l.rest < 20 ? .05 : 0) + Math.max(0, years(l) - OLD) / 600 + (l.soak > 60 ? .05 : 0), .005, .25)
/** What `dt` seconds do to a body. run: running keeps one fit, sitting around does not. */
export function grows(l: Life, dt: number, run: boolean): Life {
  if (l.over) return l; const before = l.age - dt, fit = clamp(l.fit + (run ? 1.6 : -.12) * dt / 60), most = fullest(l); let out: Life = { ...l, fit, health: Math.min(l.health, most) }
  if (years({ age: before }) < years(l)) out = note(out, `A year older: ${years(l)} now.${years(l) === REST_AT ? ' Old enough to rest, if you like.' : ''}`)
  if (!l.ill && Math.floor(before / 600) < Math.floor(l.age / 600) && l.age > 1800 && dice(Math.floor(l.age / 600)) < risk(l)) out = note({ ...out, ill: 2 }, 'A fever. A doctor helps, or two good nights at home.')
  if (l.cover && l.age >= l.cover) out = l.money >= COVER ? note({ ...out, cover: l.cover + MONTH, money: out.money - COVER }, 'The health insurance of a month.', -COVER) : note({ ...out, cover: 0 }, 'No money for the insurance, so it has ended.')
  return out
}
/** Takes an insurance, or ends it. It does not pay for a fever that one has already. */
export const insures = (l: Life): Life | null => l.cover ? note({ ...l, cover: 0 }, 'Ended the health insurance.') : l.ill || l.cold ? null : l.money < COVER ? null : note({ ...l, money: l.money - COVER, cover: l.age + MONTH }, 'Took a health insurance.', -COVER)
/** What the hospital asks of him after all. */
export const hospital = (l: Pick<Life, 'cover'>, bill: number) => l.cover ? Math.round(bill * (1 - PAYS)) : bill
/** A while in the gym. */
export const trains = (l: Life): Life | null => l.money < GYM || l.rest < 12 ? null : note({ ...l, money: l.money - GYM, fit: clamp(l.fit + TRAINS), rest: l.rest - 9, food: clamp(l.food - 5) }, 'Trained in the gym.', -GYM)
/** In a word, and what it does. */
export const shape = (fit: number) => fit >= 80 ? 'Very fit' : fit >= 55 ? 'Fit' : fit >= 30 ? 'So so' : 'Out of breath'
export const sheet = (l: Life) => [`${years(l)} years old. A year passes with every two hours that you play, and none while you are away.`, `${shape(l.fit)}. Running and the gym keep you going for longer.`, ...(l.ill ? ['You have a fever: you tire quickly. See a doctor, or sleep two nights at home.'] : []), ...(fullest(l) < 100 ? [`At your age health fills up to ${fullest(l)}.`] : []), l.cover ? `Insured: the doctor is free, and the hospital costs ${rs(hospital(l, 1200))} instead of ${rs(1200)}.` : `Not insured. For ${rs(COVER)} a month the doctor is free, and the hospital costs a tenth.`]
