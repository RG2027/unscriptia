// What somebody can do where he stands: eat, work, learn, sleep, see a doctor. Only words and numbers, so that the tests read it too. What the city sells and whom it needs stands in errands.json (tools/city/errands.py).
import { RENT } from './bills.ts'
import { dark, DOCTOR, HOTEL, START, unfit, wage, type Life } from './life.ts'
import { rs } from '../rupees.ts'
import { crowd, full as brim, TRADES, wageAt } from './firm.ts'
import { rank, RANKS, type House } from './houses.ts'
import { extra, mustTalk, waits } from './school.ts'

/** The bank of the city. It exists nowhere else. */
export const BANK = 'Seven Islands Bank'
export type Row = [id: string, x: number, z: number, good: number, price: number, ...jobs: number[]]
export type Data = { jobs: [name: string, course: string, needed: number, does: string][]; goods: [string, number][]; courses: Record<string, [name: string, school: string, lessons: number, price: number]>; wage: [number, number, number]; menu: Record<string, [number, number][]>; places: Row[] }
export type Post = { trade: string; course: string; needed: boolean; does: string }
export type Offer = { id: string; kind: 'eat' | 'plate' | 'work' | 'doctor' | 'sleep' | 'rent' | 'learn' | 'firm' | 'parcel' | 'mate' | 'folk' | 'trade' | 'help' | 'bank' | 'atm' | 'hire' | 'drive' | 'fuel' | 'guest' | 'job' | 'house' | 'talk' | 'goods'; icon: string; text: string; /** What it costs or brings. */ n?: number; /** Why it does not go now. */ no?: string; food?: [what: string, filling: number]; post?: Post; bed?: 'room' | 'own' | 'hotel' | 'bench'; at?: string }
/** Where he is: what the city has within reach, the room he stands in (the letter of its trade, or the word for what it is), and what there is to lie on. */
export type Here = { rows: { row: Row; name: string }[]; kind: string; name: string; hour: number; bench: boolean; home: string; own: boolean; /** Is it a home that he has bought, and what would it cost if not? */ mine?: boolean; price?: number; /** Metres to his own business, in the street. */ firm?: number; /** Has he a parcel already? */ carries?: boolean; /** Is there room for one in the street before him? */ free?: boolean; /** Another player beside him. */ mate?: string
  /** The business of another player before which he stands: how large it is, and how often he has worked there. */ job?: { id: string; kind: string; name: string; level: number; n: number; open: boolean }; /** A great house of the city (houses.ts). */ house?: House
  /** At the counter of the bank, or at a cash machine. */ counter?: boolean; machine?: boolean
  /** One of the people of the city beside him: what he is called, whether the two know each other, and whether he goes along already. */ folk?: { name: string; known: boolean; with: boolean }; /** The stall of one of them: what it sells. */ stall?: { name: string; item: string; price: number; stock: number; food: number } }

/** Who is wanted behind a board that the map knows only by its trade: what one is called, the course that pays better, whether one cannot do without it, and what one does. */
const shop: Post = { trade: 'shop assistant', course: 'accounts', needed: false, does: 'serving customers' }, p = (trade: string, course: string, does: string, needed = false): Post => ({ trade, course, needed, does })
const cook = p('cook', 'cooking', 'cooking and serving'), waiter = p('waiter', 'service', 'serving the tables'), clerk = p('clerk', 'accounts', 'working through the files'), nurse = p('nurse', 'nursing', 'helping patients', true), sweeper = p('sweeper', 'service', 'sweeping'), teacher = p('teacher', 'teaching', 'teaching a class', true)
export const POSTS: Record<string, Post[]> = {
  r: [waiter, cook], q: [waiter, cook], c: [waiter], b: [waiter], k: [p('sweet maker', 'cooking', 'making sweets')], z: [p('hotel keeper', 'service', 'looking after guests')], f: [shop], h: [shop], j: [shop], e: [shop], w: [shop], g: [shop], u: [shop], o: [shop], y: [shop], m: [shop], t: [shop],
  s: [p('barber', 'service', 'cutting hair')], d: [nurse, sweeper], l: [p('washerman', 'service', 'washing and ironing')], x: [p('trainer', 'service', 'showing how it is done')], v: [p('mechanic', 'driving', 'repairing a scooter')], n: [clerk], a: [clerk, p('programmer', 'computers', 'fixing a program', true)], p: [p('ticket clerk', 'accounts', 'selling tickets')],
  hospital: [sweeper, nurse, p('doctor', 'medicine', 'seeing patients', true)], school: [sweeper, teacher], college: [sweeper, teacher], office: [clerk, p('programmer', 'computers', 'fixing a program', true)], hotel: [p('hotel keeper', 'service', 'looking after guests')], mall: [shop, sweeper], library: [p('student', 'accounts', 'helping in the library')], works: [p('worker', 'woodwork', 'working at the machines')],
}
const CARD: Record<string, string> = { hotel: 'z', mall: 'q', cinema: 'q' }
/** What a shift brings: more with the course, and most where nobody can do without one. */
export const pays = (d: Data, l: Life, j: Post) => extra(l, j.trade) + wage(l, j.trade, j.course, [d.wage[0], j.needed ? Math.max(d.wage[1], 150 * (d.courses[j.course]?.[2] ?? 3)) : d.wage[1], d.wage[2]])
const a = (s: string) => (/^[aeiou]/.test(s) ? 'an ' : 'a ') + s, NONE = /^(chole|noodles|falooda|fish curry|fried rice|dum biryani|momos|naan|mithai|litti|undhiyu|farsan|haleem|nankhatai|khari|sarson|thukpa|vindaloo|shrikhand|dal |karimeen|fresh pav|bhel|fruit|bread|chai|coffee|tea|juice|poha|soup|fish|idli|jalebi|lassi|rogan|smoked|coconut|cold|masala chai|ginger|irani|cutting|platform|nimbu|sugarcane|kokum|pepper|mirchi|tawa|berry|sitaphal|ice cream|schezwan)/
const DRINK = /chai$|tea$|coffee$|juice$|lassi$|water$|latte$|cappuccino|mocha|espresso|sherbet$|paani$/
/** With "a" where one counts it. */
export const some = (s: string) => NONE.test(s) ? s : a(s)
export function offers(d: Data, l: Life, h: Here): Offer[] {
  const out: Offer[] = [], shut = h.kind || h.hour >= 6 || h.hour < 1 ? '' : 'They open at 6:00.', eats = new Set<string>(), full = l.food > 92 ? 'You are full.' : ''
  const eat = (g: number, n: number, at: string, own = false) => { const [what, filling] = d.goods[g] ?? []; if (!what || eats.has(what)) return; eats.add(what); out.push({ id: 'eat ' + what, kind: 'eat', icon: 'food', text: own ? `Cook ${what}` : `${DRINK.test(what) ? 'Drink' : 'Eat'} ${some(what)}`, n: -n, food: [what, filling!], at, no: shut || full || (n > l.money ? 'Not enough money.' : '') }) }
  for (const { row, name } of h.rows) if (row[3] >= 0) eat(row[3], row[4], name)
  for (const [g, n] of d.menu[CARD[h.kind] ?? h.kind] ?? []) eat(g, n, h.kind === 'home' ? '' : h.name, h.kind === 'home')
  if (l.money < 60 && l.fed !== l.day && l.food < 60 && (/^(temple|jain|gurudwara|church|mosque|vihar)$/.test(h.kind) || h.rows.some(q => /_temple$/.test(q.row[0])))) out.push({ id: 'plate', kind: 'plate', icon: 'food', text: 'Take a free plate', at: h.rows[0]?.name ?? h.name })
  if (h.kind === 'd' || h.kind === 'hospital' || h.rows.some(q => /_clinic$/.test(q.row[0]))) if (l.health < 90) out.push({ id: 'doctor', kind: 'doctor', icon: 'cross', text: 'See the doctor', n: -DOCTOR, no: l.money < DOCTOR ? 'Not enough money.' : '' })
  if (h.mine) out.push({ id: 'sleep', kind: 'sleep', bed: 'own', icon: 'bed', text: 'Sleep at home', at: dark(l) ? 'No power: the bill is not paid' : 'Your own four walls', no: l.rest > 80 ? 'Not tired yet.' : '' })
  else if (h.own) out.push({ id: 'sleep', kind: 'sleep', bed: 'room', icon: 'bed', text: 'Sleep at home', at: dark(l) ? 'No power: the bill is not paid' : '', no: l.rest > 80 ? 'Not tired yet.' : '' })
  else if (h.home) out.push({ id: 'rent', kind: 'rent', icon: 'home', text: l.room ? 'Move in here' : 'Rent a room here', n: -RENT, at: `a month, in ${h.home}`, no: l.bills.length ? 'Pay the bills of your room first.' : l.money < RENT ? 'Not enough money for the first rent.' : '' })
  if (h.home && !h.mine && h.price) out.push({ id: 'buy', kind: 'goods', icon: 'home', text: 'Buy a home in this house', n: -h.price, at: h.home })
  if ('fjoy'.includes(h.kind) && h.kind.length === 1) out.push({ id: h.kind === 'y' ? 'vehicles' : 'wear', kind: 'goods', icon: h.kind === 'y' ? 'car' : 'shirt', text: h.kind === 'y' ? 'Look at the vehicles' : 'Look at the fine things', at: h.name, no: shut })
  if (h.kind === 'hotel' || h.kind === 'z') out.push({ id: 'hotel', kind: 'sleep', bed: 'hotel', icon: 'bed', text: 'Take a room for the night', n: -HOTEL, no: l.rest > 80 ? 'Not tired yet.' : l.money < HOTEL ? 'Not enough money.' : '' })
  if (h.bench && l.rest < 55) out.push({ id: 'bench', kind: 'sleep', bed: 'bench', icon: 'bed', text: 'Sleep on the bench' })
  const jobs = new Map<string, [Post, string]>(); for (const { row, name } of h.rows) for (const k of row.slice(5) as number[]) { const [trade, course, needed, does] = d.jobs[k]; if (!jobs.has(trade)) jobs.set(trade, [{ trade, course, needed: !!needed, does }, name]) } for (const j of POSTS[h.kind] ?? []) if (!jobs.has(j.trade)) jobs.set(j.trade, [j, h.name])
  /** Work that not everybody can do begins with an interview. */
  const talk = (j: Post, n: number, at: string) => { const left = waits(l, 'talk ' + j.trade); out.push({ id: 'talk ' + j.trade, kind: 'talk', icon: 'people', text: `Interview as ${a(j.trade)}`, n, post: j, at, no: shut || (left ? `Come again in ${left > 90 ? `${Math.ceil(left / 60)} minutes` : `${left} seconds`}.` : '') }) }
  for (const [j, at] of [...jobs.values()].sort(([x], [y]) => Number(y.needed && l.certs.includes(y.course)) - Number(x.needed && l.certs.includes(x.course)) || Number(x.needed) - Number(y.needed) || pays(d, l, y) - pays(d, l, x) || (l.trades[y.trade] ?? 0) - (l.trades[x.trade] ?? 0)))
    if (l.certs.includes(j.course) && mustTalk(l, j.trade, j.needed)) talk(j, pays(d, l, j), at)
    else out.push({ id: 'work ' + j.trade, kind: 'work', icon: 'work', text: `Work as ${a(j.trade)}`, n: pays(d, l, j), post: j, at, no: shut || (j.needed && !l.certs.includes(j.course) ? `Needs a course first: ${d.courses[j.course]?.[0] ?? j.course}.` : unfit(l)) })
  const level = h.kind === 'college' ? 'college' : h.kind === 'school' || h.rows.some(q => /_school$/.test(q.row[0])) ? 'school' : ''; if (level) out.push({ id: 'learn', kind: 'learn', icon: 'school', text: 'Take a course' })
  if (l.firm && h.firm !== undefined && h.firm < 9) {
    const n = Math.floor(l.firm.till); if (n >= 20) out.push({ id: 'till', kind: 'firm', icon: 'rupee', text: 'Take the takings', n, at: l.firm.name }); out.push({ id: 'serve', kind: 'firm', icon: 'shop', text: 'Serve your customers', at: brim(l.firm) ? 'The till is full' : l.firm.name, no: unfit(l).replace('to work', 'to stand there') }); out.push({ id: 'office', kind: 'firm', icon: 'work', text: 'Look after the business' })
  } else if (!h.kind && h.free && l.money >= Math.min(...Object.values(TRADES).map(t => t.cost))) out.push({ id: 'open', kind: 'firm', icon: 'shop', text: l.firms.length ? 'Open another business here' : 'Open a business here' })
  if (h.job) { const j = h.job; if (j.open) out.push({ id: 'job', kind: 'job', icon: 'work', text: `Work at ${j.name}`, n: wageAt(j.level, j.n), at: j.n >= 15 ? 'The wage of an old hand' : 'In somebody else\'s business', no: crowd(j.kind, h.hour) ? unfit(l) : 'It opens again at six.' }) }
  if (h.house) { const q = rank(l), r = RANKS[q.at], job: Post = { trade: r.trade, course: r.course, needed: q.at > 0, does: r.does }, n = r.pay + extra(l, r.trade); if (mustTalk(l, r.trade, q.at > 0)) { talk(job, n, h.house.name); const b = RANKS[q.at - 1]; out.push({ id: 'work ' + b.trade, kind: 'work', icon: 'work', text: `Work as ${a(b.trade)}`, n: b.pay + extra(l, b.trade), post: { trade: b.trade, course: b.course, needed: false, does: b.does }, at: h.house.name, no: shut || unfit(l) }) } else out.push({ id: 'work ' + r.trade, kind: 'work', icon: 'work', text: `Work as ${a(r.trade)}`, n, post: job, at: h.house.name, no: shut || unfit(l) }); out.push({ id: 'house', kind: 'house', icon: 'city', text: h.house.name, at: 'Who owns it, and how one rises here' }) }
  if (!h.kind && !h.carries && h.rows.some(q => q.row[3] >= 0 || q.row.length > 5)) out.push({ id: 'parcel', kind: 'parcel', icon: 'swap', text: 'Carry a parcel', at: 'Paid by the distance, in time a tip', no: shut || unfit(l) })
  if (h.mate) out.push({ id: 'mate', kind: 'mate', icon: 'people', text: h.mate, at: 'Go together, give money, share a business' })
  if (h.folk) out.push({ id: 'folk', kind: 'folk', icon: 'people', text: `${h.folk.with ? 'Speak with' : 'Talk to'} ${h.folk.name.split(' ')[0]}`, at: h.folk.with ? 'Goes along with you' : h.folk.known ? 'You know each other' : '' })
  if (h.stall) { const q = h.stall; out.push({ id: 'trade', kind: 'trade', icon: q.food ? 'food' : 'shop', text: `Buy ${some(q.item)}`, n: -q.price, at: q.name, no: q.stock < 1 ? 'Sold out.' : q.food && full ? full : q.price > l.money ? 'Not enough money.' : '' }); out.push({ id: 'help', kind: 'help', icon: 'work', text: `Work at ${q.name}`, n: pays(d, l, shop), post: shop, at: q.name, no: unfit(l) }) }
  if (h.counter) out.push({ id: 'bank', kind: 'bank', icon: 'bank', text: 'Go to the bank counter', at: BANK, no: h.hour < 9 || h.hour >= 18 ? 'Open from 9:00 to 18:00.' : '' }); if (h.machine) out.push({ id: 'atm', kind: 'atm', icon: 'rupee', text: 'Use the cash machine', at: BANK })
  const ranked = h.house ? 'work ' + RANKS[rank(l).at].trade : '', need = (o: Offer) => o.no ? 5 : o.kind === 'bank' ? 1.7 : o.kind === 'atm' ? h.kind === 'i' ? 1 : 2.9 : o.kind === 'folk' ? h.folk!.with ? 4 : 1.2 : o.kind === 'trade' ? h.stall!.food ? l.food < 45 ? .5 : 1.9 : 2.2 : o.kind === 'help' ? 1.95 : o.kind === 'mate' ? .8 : o.kind === 'plate' ? 0 : o.kind === 'doctor' ? l.health < 50 ? 0 : 3.5 : o.kind === 'eat' ? l.food < 45 ? .5 : 3 : o.kind === 'sleep' ? l.rest < 30 ? .7 : 3 : o.kind === 'rent' ? l.room ? 4.5 : 2.5 : o.kind === 'learn' ? 2.6 : o.id === 'till' ? 1 : o.id === 'serve' ? 1.5 : o.id === 'office' ? 1.6 : o.id === 'open' ? l.firms.length ? 4.2 : 2.3 : o.kind === 'parcel' ? 2.4 : o.kind === 'job' ? 1.8 : o.kind === 'talk' ? 1.55 : o.kind === 'house' ? 1.75 : o.id === ranked ? 1.6 : 2
  let posts = 0; return out.map((o, i) => [need(o) + (o.kind === 'work' && o.id !== ranked && !o.no && ++posts > 2 ? .9 : 0), i, o] as const).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(q => q[2])
}
/** The nearest place of the city for a need, from a point. */
export function nearest(d: Data, x: number, z: number, want: 'food' | 'work' | 'doctor' | 'school' | 'plate' | 'bank'): Row | null {
  let best: Row | null = null, far = 1e12; for (const r of d.places) { if (!(want === 'food' ? r[3] >= 0 : want === 'plate' ? /_temple$/.test(r[0]) : want === 'doctor' ? /_clinic$/.test(r[0]) : want === 'school' ? /_school$/.test(r[0]) : want === 'bank' ? /_office$/.test(r[0]) : r.slice(5).some(k => !d.jobs[k as number][2]))) continue; const q = (r[1] - x) ** 2 + (r[2] - z) ** 2; if (q < far) { far = q; best = r } } return best
}
/** Somewhere to carry a parcel to: a place a few streets away. dice: a number from 0 to 1. */
export function goal(d: Data, x: number, z: number, dice: number): Row | null { const far = (r: Row) => Math.hypot(r[1] - x, r[2] - z), near = d.places.filter(r => far(r) > 180 && far(r) < 900); return near.length ? near[Math.floor(dice * near.length * .9999)] : null }
/** The fare of a ride at its end, by what was ridden and how many metres of it. Trains and the metro go by slabs. */
export function ticket(kind: string, metres: number, meter: (cab: 'auto' | 'taxi', metres: number) => number): number {
  const km = metres / 1000, slab = (t: number[][], k: number) => t.find(q => k <= q[0])![1]
  return metres < 30 ? 0 : kind === 'train' ? slab([[10, 5], [35, 10], [65, 15], [90, 20], [115, 25], [1e9, 30]], km) : kind === 'metro' ? slab([[3, 10], [12, 20], [18, 30], [24, 40], [30, 50], [36, 60], [1e9, 70]], km) : kind === 'bus' ? slab([[5, 10], [10, 15], [20, 20], [1e9, 30]], km)
    : kind === 'auto' || kind === 'taxi' ? meter(kind, metres) : kind === 'scooter' ? Math.round(15 + Math.max(0, km - 1.5) * 10.27) : kind === 'ferry' ? 30 : 0
}
/** A line for somebody who begins. */
export const HELLO = `You have ${rs(START)}. Eat, sleep, find work: whoever does not gets weak.`
