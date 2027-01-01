// What a home costs: the rent and the power, once a month. A month is forty minutes of play, as with the instalments of a loan, and it does not pass while one is away: nobody comes back to a pile of bills. Only numbers and words.
import { rs } from '../rupees.ts'
import { dark, note, pay, type Bill, type Life } from './life.ts'

/** Seconds of play in a month, and how long there is to pay a bill; the rent; rupees for a unit of power, and units of a month without doing anything and of the cooler. */
export const MONTH = 2400, TIME = 600, RENT = 1500, UNIT = 7.5, IDLE = 30, COOLER = 70
/** What a late bill costs more, and how many late rents a landlord puts up with. */
export const LATE = .05, PATIENCE = 3
export const power = (units: number) => Math.round(units * UNIT / 5) * 5
const begins = (l: Life) => ({ next: l.age + MONTH, units: 0, cooler: false, auto: l.home?.auto ?? false })
/** He moves in: the first month is paid at the door. Not while bills of the old room are open. */
export const moves = (l: Life, room: NonNullable<Life['room']>): Life | null => { const out = l.bills.length ? null : pay(l, RENT, `The first rent for a room${room.area && ` in ${room.area}`}.`); return out && { ...out, room, home: begins(l) } }
/** He gives the room up. What has been used by then is paid first. */
export function leaves(l: Life): Life | null {
  if (!l.room || l.bills.length) return null; const n = power(l.home?.units ?? 0), out = n ? pay(l, n, 'The last power bill.') : l; return out && note({ ...out, room: null, home: null }, 'Gave up the room.')
}
/** Time has passed: bills come, bills get late, and a landlord loses his patience. */
export function month(l: Life): Life {
  if (l.room && !l.home) l = { ...l, home: begins(l) } // whoever rented by the night before goes on by the month
  const h = l.home; if (l.room && h && l.age >= h.next) {
    const units = Math.round(IDLE + h.units + (h.cooler && !dark(l) ? COOLER : 0)), due = l.age + TIME
    l = note({ ...l, home: { ...h, next: l.age + MONTH, units: 0 }, bills: [...l.bills, { k: 'rent', n: RENT, due, late: false }, { k: 'power', n: power(units), due, late: false }] }, `The bills of the month: rent ${rs(RENT)}, and ${rs(power(units))} for ${units} units of power.`)
  }
  if (l.bills.some(b => !b.late && l.age > b.due)) l = note({ ...l, bills: l.bills.map((b): Bill => b.late || l.age <= b.due ? b : { ...b, late: true, n: Math.round(b.n * (1 + LATE)) }) }, 'A bill was not paid in time. It is a little more now.')
  if (l.room && l.bills.filter(b => b.k === 'rent' && b.late).length >= PATIENCE) { const n = owed(l); l = note({ ...l, room: null, home: null, bills: [], debt: l.debt + n }, `Three rents were not paid, and the room has gone to somebody else. ${rs(n)} is still owed: a half of what you earn pays it back.`) }
  return l
}
export const owed = (l: Pick<Life, 'bills'>) => l.bills.reduce((n, b) => n + b.n, 0)
/** Pays one of them out of the pocket, or writes down that the bank has paid it. */
export function settles(l: Life, i: number, bank = false): Life | null {
  const b = l.bills[i]; if (!b) return null; const text = b.k === 'rent' ? 'The rent of a month.' : 'The power bill.', out = bank ? note(l, `${text} ${rs(b.n)} from the savings account.`) : pay(l, b.n, text); return out && { ...out, bills: l.bills.filter((_, j) => j !== i) }
}
/** Seconds of play as one says them. */
export const until = (s: number) => s <= 0 ? 'late' : s < 90 ? 'in a minute' : `in ${Math.ceil(s / 60)} minutes`
