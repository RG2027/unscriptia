import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, get, now, toast } from '../net'
import { Go, Icon, usd } from './ui'
import { JOB } from './words'

/** What the server tells an owner, or the admin, about one agent. */
export type Card = {
  id: string; name: string; job: string; mood: string; look: any; doing: string; kind: string; since: number; next: string[]; thought: string; goal: string; place: string; area: string; money: number; debt: number; homeless: boolean
  needs: Record<string, number>; offences: number; ai: boolean | 'practice'; health?: number; task?: string; brain: boolean; stopped: boolean; hidden: boolean; why: string; calls: number; cost: number; today: number; born: number
}
type Entry = { seq: number; t: number; ts: number; type: string; data: any }

/** The time of the city: 18:05. With the day when it is asked for. */
export function clock(t: number, day = false) { const l = get().layout, m = l ? Math.floor(l.startHour * 60 + t / l.minute) : 0, s = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; return day ? `day ${Math.floor(m / 1440) + 1}, ${s}` : s }
export const dayOf = (t: number) => { const l = get().layout; return l ? Math.floor((l.startHour * 60 + t / l.minute) / 1440) + 1 : 1 }
/** How long something has gone on, in the time of the city. */
export function lasting(since: number) { const l = get().layout, m = l ? Math.max(0, Math.floor((now() - since) / l.minute)) : 0; return m < 1 ? 'just started' : m < 60 ? `for ${m} min` : `for ${Math.floor(m / 60)} h ${m % 60} min` }
const WHY: Record<string, string> = { referee: 'judging something new', decide: 'deciding what to do', talk: 'talking', diary: 'writing the diary', plan: 'planning', command: 'answering you', test: 'testing' }

/** One line of the log: the kind decides the filter and the colour. */
function tell(e: Entry): { kind: 'did' | 'thought' | 'money' | 'law' | 'ai'; head: string; body?: ReactNode } | null {
  const d = e.data, next = (list: string[] | string | undefined) => { const n = Array.isArray(list) ? list : list ? [list] : []; return n.length ? <span className="then">Next: {n.join(', then ')}</span> : undefined }
  switch (e.type) {
    case 'walk': return { kind: 'did', head: (d.by === 'bus' ? 'By bus: ' : d.by === 'auto' || d.by === 'bike' ? 'By road: ' : d.by === 'ambulance' ? 'In an ambulance: ' : '') + (d.label || 'walking'), body: next(d.next) }
    case 'act': return d.label && d.kind !== 'stopped' ? { kind: 'did', head: d.label, body: next(d.next) } : null
    case 'mind': return { kind: 'thought', head: d.thought ? `“${d.thought}”` : 'Thought about what to do', body: <>{d.goal && <span className="then">Wants: {d.goal}</span>}{next(d.next)}</> }
    case 'say': return { kind: 'did', head: `Said to ${d.to}: “${d.text}”` }
    case 'money': return { kind: 'money', head: `${d.out ? 'Paid' : 'Got'} ${d.amount} coins: ${d.why}` }
    case 'ticket': return d.used ? null : { kind: 'money', head: d.fare ? `Bought a train ticket to ${d.name} for ${d.fare} coins` : `Has a pass to ${d.name}` }
    case 'offence': return { kind: 'law', head: `Caught by ${d.by}: ${d.text}`, body: <span className="then">Fine {d.fine} coins{d.jail ? `, ${Math.round(d.jail / 6) / 10} hours in the lock-up` : ''}</span> }
    case 'ate': return { kind: 'did', head: `Ate ${d.item}${d.free ? ' from the community kitchen' : ''}` }
    case 'debt': return { kind: 'money', head: d.amount > 0 ? `Owes ${d.amount} coins more: ${d.why}` : `Paid back ${-d.amount} coins of debt` }
    case 'room': return { kind: 'law', head: d.homeless ? 'Lost the room, because the rent was not paid' : 'Got the room back' }
    case 'model_reply': return { kind: 'ai', head: `AI call for ${WHY[d.why] ?? d.why ?? 'thinking'}: ${d.price_known === false ? 'price unknown' : usd(d.cost ?? 0)}`, body: d.model && <span className="then">{d.model}</span> }
    case 'job': return { kind: 'did', head: `New work: ${JOB[d.job] ?? d.job}` }
    case 'attempt': return { kind: 'did', head: d.ok ? `Managed to ${d.name}` : `Tried and failed: ${d.name}`, body: d.reason && <span className="then">{d.reason}</span> }
    case 'thing_added': return { kind: 'did', head: `Built ${d.name}` }
    case 'project': return d.project ? { kind: 'thought', head: `Saves ${d.project.coins} coins for ${d.project.name}` } : null
    case 'diary': return { kind: 'thought', head: d.text, body: d.plan && <span className="then">Tomorrow: {d.plan}</span> }
    case 'date': return { kind: 'thought', head: 'Agreed to meet somebody' }
    case 'health': return d.why ? { kind: 'law', head: `Health ${Math.round(d.value)} of 100: ${d.why.replace(/\.$/, '').toLowerCase()}` } : null
    case 'task': return { kind: 'thought', head: d.state === 'open' ? `New task from you: ${d.text}` : d.state === 'done' ? `Task done: ${d.text}` : d.state === 'failed' ? `Could not do: ${d.text}` : `Left the task: ${d.text}`, body: d.why && d.state === 'failed' ? <span className="then">{d.why}</span> : undefined }
    case 'cert': return { kind: 'did', head: `Finished the course ${d.name}` }
    case 'study': return d.study ? { kind: 'did', head: `Took lesson ${d.study.done} of a course` } : null
    case 'flat': return { kind: 'money', head: d.flat ? 'Owns a flat now' : 'Sold the flat' }
    case 'land': return d.owner ? { kind: 'money', head: 'Owns a piece of land now' } : null
    case 'family': return { kind: 'did', head: d.partner ? `Family: married to ${d.partner}${d.kids.length ? `, children ${d.kids.join(', ')}` : ''}` : 'Lives alone again' }
    case 'guest': return { kind: 'did', head: `Went to ${d.name}` }
    case 'stopped': return { kind: 'law', head: d.stopped ? 'Stopped by the people who run the city' : 'Free to go again' }
    case 'bond': return { kind: 'did', head: d.kind === 'rivals' ? `Fell out with ${d.to}` : d.kind === 'close' ? `Grew very close to ${d.to}` : d.kind ? `Became friends with ${d.to}` : `Drifted apart from ${d.to}` }
  }
  return null
}
const KINDS = [['all', 'All'], ['did', 'Doing'], ['thought', 'Thinking'], ['money', 'Money'], ['law', 'Rules'], ['ai', 'AI cost']] as const

/** Doing now, thinking, and what comes next: three short lines that answer the first question. */
export function NowNext({ c }: { c: Card }) {
  return <dl className="nownext"><dt>Now</dt><dd><b>{c.doing}</b><small>{lasting(c.since)}, {c.place === 'on the street' || c.place.startsWith('at ') || c.place.startsWith('on ') ? c.place : 'at ' + c.place}, {c.area}</small></dd>
    {(c.thought || c.goal) && <><dt>Thinks</dt><dd>{c.thought ? `“${c.thought}”` : c.goal}</dd></>}<dt>Next</dt><dd>{c.next.length ? c.next.join(', then ') : c.stopped ? 'Nothing: stopped' : 'Decides in a moment'}</dd></dl>
}
export function Cost({ c, spending }: { c: Card; spending: { why: string; calls: number; usd: number }[] }) {
  return <div className="cost"><p><b>{usd(c.cost)}</b> of {'the AI key'} used in total</p><small>{usd(c.today)} today, {c.calls} AI {c.calls === 1 ? 'call' : 'calls'}{!c.brain && c.calls === 0 ? '. Free routines cost nothing' : ''}</small>
    {spending.length > 0 && <ul>{spending.map(s => <li key={s.why}><span>{WHY[s.why] ?? s.why ?? 'thinking'}</span><span>{s.calls} {s.calls === 1 ? 'call' : 'calls'}</span><b>{usd(s.usd)}</b></li>)}</ul>}</div>
}
/** The log of one agent, newest first. It keeps up with the city and loads older pages on request. */
export function Log({ path, head, seen }: { path: string; head?: boolean; seen?: (d: any) => void }) {
  const [d, setD] = useState<any>(null), [rows, setRows] = useState<Entry[]>([]), [more, setMore] = useState<number | null>(null), [kind, setKind] = useState('all'), [err, setErr] = useState(''), paged = useRef(false), told = useRef(seen); told.current = seen
  const fresh = useCallback(async () => {
    try {
      const x = await api(path); setErr(''); setD(x); told.current?.(x)
      setRows(old => { const top = old[0]?.seq ?? 0, add = (x.log as Entry[]).filter(e => e.seq > top); return !top || add.length === x.log.length ? (paged.current = false, x.log) : [...add, ...old] }); if (!paged.current) setMore(x.more)
    } catch (e) { setErr((e as Error).message) }
  }, [path])
  useEffect(() => { setD(null); setRows([]); setMore(null); paged.current = false; fresh(); const t = setInterval(() => { if (!document.hidden) fresh() }, 4000); return () => clearInterval(t) }, [fresh])
  if (!d) return <p className="hint">{err || 'Looking it up…'}</p>
  const list = rows.map(e => ({ e, w: tell(e) })).filter(x => x.w && (kind === 'all' || x.w.kind === kind)); let day = 0
  return <div className="log">
    {head && <NowNext c={d.agent} />}<Cost c={d.agent} spending={d.spending} />
    <div className="chips tight" role="group" aria-label="Show only">{KINDS.map(([k, n]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{n}</button>)}</div>
    {!list.length && <p className="hint">Nothing of this kind on this page.</p>}
    <ol>{list.map(({ e, w }) => { const n = dayOf(e.t), sep = n !== day; day = n; return <li key={e.seq} className={w!.kind}>{sep && <h4>Day {n}</h4>}<time title={new Date(e.ts * 1000).toLocaleString('en')}>{clock(e.t)}</time><div><p>{w!.head}</p>{w!.body}</div></li> })}</ol>
    {more && rows.length > 0 && <Go className="soft wide" run={async () => { const x = await api(`${path}?before=${more}`); paged.current = true; setRows(r => [...r, ...x.log]); setMore(x.more); if (!x.log.length) toast('That is the beginning of this life.') }}>Show older</Go>}
  </div>
}
export const Flags = ({ c }: { c: Pick<Card, 'stopped' | 'hidden' | 'homeless' | 'debt' | 'health'> & { why?: string } }) => <>{(c.health ?? 100) < 45 && <em className="flag bad" title="At zero this life is over">health {c.health}</em>}{c.stopped && <em className="flag bad">stopped</em>}{c.hidden && <em className="flag bad">hidden</em>}{c.homeless && <em className="flag bad">no room</em>}{c.debt > 0 && <em className="flag">owes {c.debt}</em>}{!!c.why && !c.stopped && <em className="flag" title={c.why}>AI resting</em>}</>
export const Face = ({ look }: { look: any }) => <span className="face small" style={{ background: look.topColor }}><span style={{ background: look.skin }} /><i style={{ background: look.hairColor }} /></span>
export { Icon }
