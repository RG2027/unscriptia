import { rs } from '../rupees.ts'
import { JOB } from './words'
/** The words of the log: what the page shows, and what it writes into a file. Nothing here draws anything. */
export type Entry = { seq: number; t: number; ts: number; type: string; data: any }
export type Kind = 'did' | 'thought' | 'money' | 'law' | 'ai'
export type Told = { kind: Kind; head: string; more?: string[]; /** Rupees that came (+) or went (-). */ rupees?: number }
export const usd = (n: number) => (n === 0 ? '$0' : n < .01 ? '$' + n.toFixed(4) : '$' + n.toFixed(2))
export const WHY: Record<string, string> = { referee: 'judging something new', decide: 'deciding what to do', talk: 'talking', diary: 'writing the diary', plan: 'planning', command: 'answering you', test: 'testing' }
const next = (list: string[] | string | undefined) => { const n = Array.isArray(list) ? list : list ? [list] : []; return n.length ? [`Next: ${n.join(', then ')}`] : [] }

/** What a payment was for: the work of the wages and where, the goods and the stall, the ticket and the way. */
export function paidFor(d: any): string {
  const at = d.at && !(d.work ?? '').toLowerCase().includes(d.at.toLowerCase()) ? ` at ${d.at}` : ''
  if (d.why === 'wages') return d.work ? `wages for ${d.work}${at}` : 'wages'
  if (d.why.startsWith('bought ')) return `${d.out ? d.why : `sold ${d.why.slice(7)}`}${at}`
  if (d.why.startsWith('tickets: ')) return `a ticket for ${d.why.slice(9)}`
  return d.why
}
/** One payment on its own: how much, from whom or to whom, and for what. */
const payment = (d: any) => d.why.startsWith('customers of ') && !d.out ? `Got ${rs(d.amount)} from ${d.why}` : `${d.out ? 'Paid' : 'Got'} ${rs(d.amount)} ${d.out ? 'to' : 'from'} ${d.who}: ${paidFor(d)}`

/** One line of the log: the kind decides the filter and the colour. */
export function tell(e: Entry): Told | null {
  const d = e.data
  switch (e.type) {
    case 'walk': return { kind: 'did', head: (d.by === 'bus' ? 'By bus: ' : d.by === 'auto' || d.by === 'cab' || d.by === 'bike' || d.by === 'car' ? 'By road: ' : d.by === 'ambulance' ? 'In an ambulance: ' : '') + (d.label || 'walking'), more: next(d.next) }
    case 'act': return d.label && d.kind !== 'stopped' ? { kind: 'did', head: d.label, more: next(d.next) } : null
    case 'mind': return { kind: 'thought', head: d.thought ? `“${d.thought}”` : 'Thought about what to do', more: [...(d.goal ? [`Wants: ${d.goal}`] : []), ...next(d.next)] }
    case 'say': return { kind: 'did', head: `Said to ${d.to}: “${d.text}”` }
    case 'money': return { kind: 'money', head: payment(d), rupees: d.out ? -d.amount : d.amount }
    case 'ticket': return null // the money for it is a line of their own, and a ticket on credit is a debt
    case 'offence': return { kind: 'law', head: `Caught by ${d.by}: ${d.text}`, more: [`Fine ${rs(d.fine)}${d.jail ? `, ${Math.round(d.jail / 6) / 10} hours in the lock-up` : ''}`] }
    case 'ate': return { kind: 'did', head: `Ate ${d.item}${d.free ? ' from the community kitchen' : ''}` }
    case 'debt': return d.amount > 0 ? { kind: 'money', head: `Owes ${rs(d.amount)} more: ${d.why}${d.to ? ` to ${d.to}` : ''}` } : null // what is paid back is a payment too
    case 'room': return { kind: 'law', head: d.homeless ? 'Lost the room, because the rent was not paid' : 'Got the room back' }
    case 'model_reply': return { kind: 'ai', head: `AI call for ${WHY[d.why] ?? d.why ?? 'thinking'}: ${d.price_known === false ? 'price unknown' : usd(d.cost ?? 0)}`, more: d.model ? [d.model] : [] }
    case 'job': return { kind: 'did', head: `New work: ${JOB[d.job] ?? d.job}` }
    case 'screen': return d.title && d.title !== d.was ? { kind: 'did', head: `In the films now: ${d.title}` } : null
    case 'weighed': return { kind: 'thought', head: `Thought it over with AI, ${d.about}: ${d.choice}`, more: d.why ? [d.why] : [] }
    case 'rank': return { kind: 'did', head: d.title ? `Is ${d.title} now` : `Is no longer ${d.was}` }
    case 'attempt': return { kind: 'did', head: d.ok ? `Managed to ${d.name}` : `Tried and failed: ${d.name}`, more: d.reason ? [d.reason] : [] }
    case 'thing_added': return { kind: 'did', head: `Built ${d.name}` }
    case 'project': return d.project ? { kind: 'thought', head: `Saves ${rs(d.project.coins)} for ${d.project.name}` } : null
    case 'diary': return { kind: 'thought', head: d.text, more: d.plan ? [`Tomorrow: ${d.plan}`] : [] }
    case 'date': return { kind: 'thought', head: 'Agreed to meet somebody' }
    case 'health': return d.why ? { kind: 'law', head: `Health ${Math.round(d.value)} of 100: ${d.why.replace(/\.$/, '').toLowerCase()}` } : null
    case 'task': return { kind: 'thought', head: d.state === 'open' ? `New task from you: ${d.text}` : d.state === 'done' ? `Task done: ${d.text}` : d.state === 'failed' ? `Could not do: ${d.text}` : `Left the task: ${d.text}`, more: d.why && d.state === 'failed' ? [d.why] : [] }
    case 'became': return { kind: 'did', head: `Has slowly changed: less ${d.was}, more ${d.now}` }
    case 'cert': return { kind: 'did', head: `Finished the course ${d.name}` }
    case 'study': return d.study ? { kind: 'did', head: `Took lesson ${d.study.done} of a course` } : null
    case 'flat': return { kind: 'did', head: d.flat ? 'Owns a flat now' : 'Sold the flat' }
    case 'land': return d.owner ? { kind: 'did', head: 'Owns a piece of land now' } : null
    case 'family': return { kind: 'did', head: d.partner ? `Family: married to ${d.partner}${d.kids.length ? `, children ${d.kids.join(', ')}` : ''}` : 'Lives alone again' }
    case 'guest': return { kind: 'did', head: `Went to ${d.name}` }
    case 'stopped': return { kind: 'law', head: d.stopped ? 'Stopped by the people who run the city' : 'Free to go again' }
    case 'bond': return { kind: 'did', head: d.kind === 'rivals' ? `Fell out with ${d.to}` : d.kind === 'close' ? `Grew very close to ${d.to}` : d.kind ? `Became friends with ${d.to}` : `Drifted apart from ${d.to}` }
  }
  return null
}
/** What somebody was doing when money changed hands, unless the line says so already. */
export function meanwhile(d: any): string {
  const did: string = d.did ?? '', low = did.toLowerCase(); if (!did) return ''
  return [d.work, d.who, d.at].some(w => w && low.includes(String(w).toLowerCase())) || d.why && low.includes(String(d.why).replace(/^(bought|a|an) /, '').toLowerCase()) ? '' : did
}
/** The rupees after each line, counted back from what the agent has now. It ends where the numbers no longer fit. */
export function purse(rows: Entry[], money: number): Map<number, number> {
  const out = new Map<number, number>(); let have = money
  for (const e of rows) { if (e.type !== 'money') continue; if (have < 0) break; out.set(e.seq, have); have += e.data.out ? e.data.amount : -e.data.amount } return out
}

const NAME: Record<Kind, string> = { did: 'Doing', thought: 'Thinking', money: 'Money', law: 'Rules', ai: 'AI cost' }
const HEAD = ['Day', 'City time', 'Real date and time', 'Kind', 'What happened', 'Rupees in', 'Rupees out', 'Rupees after', 'From or to', 'What for', 'Thought at that time', 'Wanted at that time', 'City time of the thought', 'Was doing', 'More', 'AI dollars']
/** One cell. Text that a table would take for a formula gets a mark in front, so that it stays text: names and thoughts are written by people and by AI. */
export const cell = (v: string | number | null | undefined) => typeof v === 'number' ? String(v) : `"${(/^[\s\u0000-\u001f\u200b\ufeff]*[=+\-@\uff1d\uff0b\uff0d\uff20]|^[\t\r\n]/.test(v ?? '') ? "'" : '') + (v ?? '').replace(/"/g, '""')}"`
/** The whole log as a table for Excel, the beginning first. The mark at the start tells Excel that Hindi and Marathi are in it. */
export function table(rows: Entry[], money: number, day: (t: number) => number, time: (t: number) => string): string {
  const left = purse(rows, money), out: string[] = []
  for (const e of rows) {
    const w = tell(e), d = e.data; if (!w) continue; const pays = e.type === 'money', at = new Date(e.ts * 1000), two = (n: number) => String(n).padStart(2, '0')
    out.push([day(e.t), time(e.t), `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}:${two(at.getMinutes())}:${two(at.getSeconds())}`, NAME[w.kind], w.head, pays && !d.out ? d.amount : '', pays && d.out ? d.amount : '', left.get(e.seq) ?? '', pays ? d.who : '', pays ? paidFor(d) : '',
      w.kind === 'money' ? d.thought : '', w.kind === 'money' ? d.goal : '', w.kind === 'money' && d.then !== undefined ? time(d.then) : '', w.kind === 'money' ? d.did : '', (w.more ?? []).join('. '), e.type === 'model_reply' && d.price_known !== false ? d.cost ?? 0 : ''].map(cell).join(','))
  }
  return '\ufeff' + [HEAD.map(cell).join(','), ...out.reverse()].join('\r\n') + '\r\n'
}
