import { useEffect, useState, type ReactNode } from 'react'
import { api, dayName, select, set, useStore, world } from '../net'
import { Dear } from './Economy'
import { Known } from './Fame'
import { clock } from './Log'
import { Icon, Sheet } from './ui'

type Go = (x: number, z: number) => void
type Front = { id: string; kind: string; head: string; text: string; by: [string | null, string] | null; place: string; x: number; z: number; at: number; who: string[]; real: boolean }
type Row = { text: string; who?: string[]; at?: number; x?: number; z?: number }
type Page = { day: number; t: number; front: Front[]; columns: { id: string; title: string; rows: Row[] }[]; sky: { text: string; real: boolean }; numbers: [number, string][]; sold: number; left: number; stands: number }
type Answer = { days: number[]; today: number; paper: Page | null }

/** The names of people who are still here become buttons that lead to them. */
export function parts(text: string, who: [string, string][]) {
  let out: (string | [string, string])[] = [text]
  for (const [id, name] of who) out = out.flatMap(p => { if (typeof p !== 'string') return [p]; const i = p.indexOf(name); return i < 0 ? [p] : [p.slice(0, i), [id, name] as [string, string], p.slice(i + name.length)] })
  return out.filter(p => p !== '')
}
const Text = ({ text, who }: { text: string; who?: string[] }): ReactNode => parts(text, (who ?? []).flatMap(id => { const a = world.agents.get(id); return a ? [[id, a.name] as [string, string]] : [] })).map((p, i) => typeof p === 'string' ? p : <button key={i} className="name" onClick={() => select(p[0])}>{p[1]}</button>)

/** The Lamplight: what happened in the city since yesterday and what is on today, printed once a day before dawn. */
export function Paper({ go }: { go: Go }) {
  const [d, setD] = useState<Answer | null>(null), [bad, setBad] = useState(false), [day, setDay] = useState<number | null>(null), out = useStore(s => s.paper)
  useEffect(() => { let on = true; api('/paper' + (day === null ? '' : `?day=${day}`)).then(x => on && (setD(x), setBad(false)), () => on && setBad(true)); return () => { on = false } }, [day, out?.day])
  const to = (x: number, z: number) => { set({ dialog: null }); go(x, z) }, p = d?.paper, [lead, ...rest] = p?.front ?? [], i = p ? d!.days.indexOf(p.day) : -1
  const Spot = ({ x, z, name }: { x?: number; z?: number; name: string }) => x === undefined || z === undefined ? null : <button className="quiet" title={`Go there: ${name}`} aria-label={`Go there: ${name}`} onClick={() => to(x, z)}><Icon n="pin" s={14} /></button>
  const Story = ({ s, big }: { s: Front; big?: boolean }) => <article className={big ? 'lead' : ''}><h3>{s.head}</h3><p><Text text={s.text} who={s.who} /></p><p className="from">{s.real && <b>Real Mumbai. </b>}{s.by && <>By <Text text={s.by[1]} who={s.by[0] ? [s.by[0]] : []} />, </>}{s.place}, {clock(s.at)} <Spot x={s.x} z={s.z} name={s.place} /></p></article>
  return <Sheet title="The morning paper" wide>
    {!p && <p className="hint">{bad ? 'The city does not answer just now.' : d ? 'The first paper with all its pages comes before dawn.' : 'Unfolding the paper…'}</p>}
    {p && <div className="lamp">
      <div className="mast"><span>{p.sky.real ? `Mumbai at print: ${p.sky.text}` : p.sky.text}</span><h2>The Lamplight</h2><span>Price ₹6</span></div>
      <p className="date"><button className="quiet" disabled={i >= d!.days.length - 1} aria-label="The paper of the day before" title="The paper of the day before" onClick={() => setDay(d!.days[i + 1])}><Icon n="left" s={16} /></button><b>{dayName(p.day)}, day {p.day} of the city</b><button className="quiet" disabled={i <= 0} aria-label="The next paper" title="The next paper" onClick={() => setDay(d!.days[i - 1])}><Icon n="right" s={16} /></button></p>
      {lead ? <Story s={lead} big /> : <article className="lead"><h3>A quiet night</h3><p>Nothing happened that belongs in a paper. The front page shows the sea.</p></article>}
      <div className="cols">{rest.map(s => <Story key={s.id} s={s} />)}
        {p.columns.map(c => <section key={c.id} className={c.id}><h4>{c.title}</h4>{c.rows.map((r, k) => <p key={k}>{r.at !== undefined && c.id !== 'results' && <time>{clock(r.at)}</time>} <Text text={r.text} who={r.who} /> {c.id !== 'results' && <Spot x={r.x} z={r.z} name={r.text} />}</p>)}</section>)}
        {i === 0 && <Dear />}{i === 0 && <Known />}<section><h4>The city in numbers</h4><p>{p.numbers.filter(n => n[0] > 0).map(([n, what], k) => <span key={what}>{k > 0 && ', '}<b>{n.toLocaleString('en-IN')}</b> {what}</span>)}.</p></section></div>
      <p className="hint">Printed once a day before dawn, from what really happened in this city. The paper, its people and the teams are made up.{p.stands > 0 && ` ${p.sold} sold so far, ${p.left} left at ${p.stands} stations.`}</p></div>}
  </Sheet>
}
/** One line in the news of the page: today's paper is out. */
export function PaperLine() {
  const p = useStore(s => s.paper)
  return p ? <li className="on"><button onClick={() => set({ dialog: 'paper' })}><Icon n="news" s={15} /> The Lamplight{p.head ? `: ${p.head}` : ' is out'}</button></li> : null
}
