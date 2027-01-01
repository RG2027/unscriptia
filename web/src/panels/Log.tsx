import { useCallback, useEffect, useRef, useState } from 'react'
import { api, get, now, toast, dayName } from '../net'
import { Go, Icon, usd } from './ui'
import { meanwhile, purse, table, tell, WHY, type Entry } from './logwords'
import { rs } from '../rupees'

/** What the server tells an owner, or the admin, about one agent. */
export type Card = {
  id: string; name: string; job: string; mood: string; look: any; doing: string; kind: string; since: number; next: string[]; thought: string; goal: string; place: string; area: string; money: number; debt: number; homeless: boolean
  needs: Record<string, number>; offences: number; ai: boolean | 'practice'; health?: number; task?: string; brain: boolean; stopped: boolean; hidden: boolean; why: string; calls: number; cost: number; today: number; born: number
}

/** The time of the city: 18:05. With the day when it is asked for. */
export function clock(t: number, day = false) { const l = get().layout, m = l ? Math.floor(l.startHour * 60 + t / l.minute) : 0, s = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; return day ? `day ${Math.floor(m / 1440) + 1}, ${s}` : s }
export const dayOf = (t: number) => { const l = get().layout; return l ? Math.floor((l.startHour * 60 + t / l.minute) / 1440) + 1 : 1 }
/** How long something has gone on, in the time of the city. */
export function lasting(since: number) { const l = get().layout, m = l ? Math.max(0, Math.floor((now() - since) / l.minute)) : 0; return m < 1 ? 'just started' : m < 60 ? `for ${m} min` : `for ${Math.floor(m / 60)} h ${m % 60} min` }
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
/** What stood behind a payment: the thought of that moment, or what the agent was doing, and what is left. Only what was written down then. */
function Behind({ d, left }: { d: any; left?: number }) {
  const did = meanwhile(d)
  return <>{d.thought && <span className="then">Thought at {clock(d.then)}: “{d.thought}”</span>}{d.goal && <span className="then">{d.thought ? 'Wanted' : `Wanted at ${clock(d.then)}`}: {d.goal}</span>}{did && <span className="then">At that time: {did}</span>}{left !== undefined && <span className="then">{rs(left)} after this</span>}</>
}
/** The log of one agent, newest first. It keeps up with the city, asks only for what is new, and loads older pages on request. `save`: the name for the file, for who may keep a copy of the whole log. */
export function Log({ path, head, seen, save }: { path: string; head?: boolean; seen?: (d: any) => void; save?: string }) {
  const [d, setD] = useState<any>(null), [rows, setRows] = useState<Entry[]>([]), [more, setMore] = useState<number | null>(null), [kind, setKind] = useState('all'), [err, setErr] = useState(''), [read, setRead] = useState(0), top = useRef(0), told = useRef(seen), money = kind === 'money', src = useRef(''); told.current = seen
  const ask = useCallback((q: Record<string, string | number>) => api(`${path}?${new URLSearchParams(Object.entries({ ...q, ...(money ? { only: 'money' } : {}) }).map(([k, v]) => [k, String(v)]))}`), [path, money])
  const fresh = useCallback(async () => {
    const mine = src.current, had = top.current
    try {
      const x = await ask({ after: had }); if (src.current !== mine || top.current !== had) return
      setErr(''); setD(x); told.current?.(x); const add = x.log as Entry[]; if (!add.length && had) return
      if (!had || add.length >= 60) { setRows(add); setMore(x.more) } else setRows(old => [...add, ...old]); top.current = add[0]?.seq ?? 0
    } catch (e) { setErr((e as Error).message) }
  }, [ask])
  useEffect(() => { src.current = path + money; top.current = 0; setD((x: any) => x?.agent && path.includes(x.agent.id) ? x : null); setRows([]); setMore(null); fresh(); const t = setInterval(() => { if (!document.hidden) fresh() }, 4000); return () => { clearInterval(t); src.current = '' } }, [fresh, path, money])
  /** Reads the log to its beginning, piece by piece and without haste, and writes the table on this computer. */
  const keep = async () => {
    const all: Entry[] = []; let x: any, before = 0, rupees = 0; setRead(1)
    try {
      do { x = await api(`${path}?size=400${before ? `&before=${before}` : ''}`); if (!before) rupees = x.agent.money; all.push(...x.log); before = x.more ?? 0; setRead(all.length || 1); if (before) await new Promise(r => setTimeout(r, 550)) } while (before)
      const a = document.createElement('a'), now_ = new Date(); a.href = URL.createObjectURL(new Blob([table(all, rupees, dayOf, clock)], { type: 'text/csv;charset=utf-8' })); a.download = `${(save ?? '').trim().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'agent'}-log-${now_.getFullYear()}-${String(now_.getMonth() + 1).padStart(2, '0')}-${String(now_.getDate()).padStart(2, '0')}.csv`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
      toast(`Saved ${all.length.toLocaleString('en')} entries. The file opens in Excel.`)
    } finally { setRead(0) }
  }
  if (!d) return <p className="hint">{err || 'Looking it up…'}</p>
  const list = rows.map(e => ({ e, w: tell(e) })).filter(x => x.w && (kind === 'all' || x.w.kind === kind)), left = money ? purse(rows, d.agent.money) : null; let day = 0
  return <div className="log">
    {head && <NowNext c={d.agent} />}<Cost c={d.agent} spending={d.spending} />
    {save !== undefined && <div className="keep"><Go className="soft" run={keep}>Export log</Go><small>{read ? `Reading the log: ${read.toLocaleString('en')} entries` : 'The whole log as a table for Excel (CSV)'}</small></div>}
    <div className="chips tight" role="group" aria-label="Show only">{KINDS.map(([k, n]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{n}</button>)}</div>
    {!list.length && <p className="hint">{!rows.length && !err ? 'Looking it up…' : money ? 'No money has changed hands yet.' : 'Nothing of this kind on this page.'}</p>}
    <ol>{list.map(({ e, w }) => { const n = dayOf(e.t), sep = n !== day; day = n; return <li key={e.seq} className={w!.kind + (w!.rupees ? w!.rupees > 0 ? ' in' : ' out' : '')}>{sep && <h4>{dayName(n)}, day {n}</h4>}<time title={new Date(e.ts * 1000).toLocaleString('en')}>{clock(e.t)}</time><div><p>{w!.head}</p>{w!.more?.map((m, i) => <span className="then" key={i}>{m}</span>)}{money && <Behind d={e.data} left={left?.get(e.seq)} />}</div></li> })}</ol>
    {more && rows.length > 0 && <Go className="soft wide" run={async () => { const at = src.current, x = await ask({ before: more }); if (src.current !== at) return; setRows(r => [...r, ...x.log]); setMore(x.more); if (!x.log.length) toast('That is the beginning of this life.') }}>Show older</Go>}
  </div>
}
export const Flags = ({ c }: { c: Pick<Card, 'stopped' | 'hidden' | 'homeless' | 'debt' | 'health'> & { why?: string } }) => <>{(c.health ?? 100) < 45 && <em className="flag bad" title="At zero this life is over">health {c.health}</em>}{c.stopped && <em className="flag bad">stopped</em>}{c.hidden && <em className="flag bad">hidden</em>}{c.homeless && <em className="flag bad">no room</em>}{c.debt > 0 && <em className="flag">owes {c.debt}</em>}{!!c.why && !c.stopped && <em className="flag" title={c.why}>AI resting</em>}</>
export const Face = ({ look }: { look: any }) => <span className="face small" style={{ background: look.topColor }}><span style={{ background: look.skin }} /><i style={{ background: look.hairColor }} /></span>
export { Icon }
