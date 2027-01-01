// How dear things are today, as the server counts it once a day of the city (server/unscriptia/api/economy.py). 1 is the usual. Only numbers and words, so that the tests read it too.
export type Kind = 'food' | 'fuel' | 'rooms'
export const today = { level: 1, wage: 1, food: 1, fuel: 1, rooms: 1 }
const fits = (n: unknown) => typeof n === 'number' && n > .8 && n < 1.4 ? n : 1
/** What the server says, or the usual where it says nothing sensible. */
export function counts(q: { level?: unknown; wage?: unknown; price?: Partial<Record<Kind, unknown>> }) { Object.assign(today, { level: fits(q.level), wage: fits(q.wage), food: fits(q.price?.food), fuel: fits(q.price?.fuel), rooms: fits(q.price?.rooms) }) }
/** A price of today. What costs something costs a rupee at least. */
export const dear = (n: number, k: Kind) => n <= 0 ? n : Math.max(1, Math.round(n * today[k]))
/** A wage of today. */
export const earns = (n: number) => Math.round(n * today.wage)
/** The tax on takings: what goes beyond so much in a week, and the part of it that the city keeps. */
export const TAX: [number, number][] = [[2500000, .2], [500000, .12], [50000, .05]]
export function tax(had: number, n: number) { let out = 0, top = had + n; for (const [least, part] of TAX) if (top > least) { out += (top - Math.max(least, had)) * part; top = Math.max(least, had) } return Math.floor(out) }
/** "3% more", "1% less" or "as always". */
export const change = (now: number, then = 1) => { const n = Math.round((now / then - 1) * 100); return n > 0 ? `${n}% more` : n < 0 ? `${-n}% less` : 'the same' }
/** The day some days ago: [day, level, wage, food, fuel, rooms]. */
export type Day = [number, number, number, number, number, number]
/** What the paper says about it. */
export function says(days: Day[]): string {
  const now = days.at(-1), then = days.at(-8) ?? days[0]; if (!now || !then || now === then) return 'Prices are as always.'
  const all = ([['Food', 3], ['Petrol and CNG', 4], ['Rooms', 5]] as const).map(([name, k]) => [name, Math.round((now[k] / then[k] - 1) * 100)] as const).filter(q => q[1]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
  const w = Math.round((now[2] / then[2] - 1) * 100), list = all.map(([name, n]) => `${name.toLowerCase().replace('cng', 'CNG')} ${Math.abs(n)}% ${n > 0 ? 'dearer' : 'cheaper'}`)
  const text = [...list, ...(w ? [`wages ${Math.abs(w)}% ${w > 0 ? 'higher' : 'lower'}`] : [])]; return text.length ? `Against a week ago: ${text.length > 1 ? `${text.slice(0, -1).join(', ')} and ${text.at(-1)}` : text[0]}.` : 'Prices have hardly moved in a week.'
}
