import { useEffect, useState } from 'react'
import { api, select, useStore } from '../net'
import { clock } from './Log'
import { Sheet } from './ui'

type Row = { id: string; name: string; n: number; unit: string }
type Run = { id: string; name: string; promise: string }
type Ward = { ward: string; name: string; people: number; member: { id: string; name: string; promise: string; kept: boolean; tally: { name: string; n: number }[]; of: number } | null; race: { runs: Run[]; voted: number } | null }
type Side = { id: string | null; name: string }
type Case = { id: string; what: string; one: Side; other: Side; court: string; at: number; law: Side; judge: Side; put_off: number; higher: boolean; over: { t: number; won: boolean; text: string } | null }
type City = { courts: { waits: Case[]; done: Case[] }; leaders: Record<'richest' | 'famous' | 'liked' | 'fittest', Row[]>; wards: Ward[]; days: number; today: boolean }
const LISTS = [['richest', 'Richest', 'Coins, home, land, shop and car, without debts'], ['famous', 'Best known', 'Who is talked about, has friends, made things or holds a seat'], ['liked', 'Best liked', 'The good opinions that others have of them'], ['fittest', 'Fittest', 'Exercise pays off slowly']] as const
const Who = ({ id, name }: { id: string; name: string }) => <button className="name" onClick={() => select(id)}>{name}</button>

/** The lists of the city, and its elections. */
export function Board() {
  const [d, setD] = useState<City | null>(null), [bad, setBad] = useState(false), [tab, setTab] = useState<'leaders' | 'wards' | 'courts'>('leaders'), [list, setList] = useState<typeof LISTS[number][0]>('richest'), me = useStore(s => s.me)
  useEffect(() => { let on = true; const load = () => api('/board').then(x => on && (setD(x), setBad(false)), () => on && setBad(true)); load(); const i = setInterval(() => !document.hidden && load(), 25000); return () => { on = false; clearInterval(i) } }, [])
  const info = LISTS.find(l => l[0] === list)!
  return <Sheet title="Leaders, elections and courts">
    <div className="modes three"><button aria-pressed={tab === 'leaders'} onClick={() => setTab('leaders')}><b>Leaders</b></button><button aria-pressed={tab === 'wards'} onClick={() => setTab('wards')}><b>Elections</b></button><button aria-pressed={tab === 'courts'} onClick={() => setTab('courts')}><b>Courts</b></button></div>
    {!d && <p className="hint">{bad ? 'The city does not answer just now.' : 'Counting…'}</p>}
    {d && tab === 'leaders' && <><div className="modes four">{LISTS.map(([k, name]) => <button key={k} aria-pressed={list === k} onClick={() => setList(k)}><b>{name}</b></button>)}</div><p className="hint">{info[2]}.</p>
      <ol className="ranks">{d.leaders[list].map((r, i) => <li key={r.id}><i>{i + 1}</i><Who {...r} />{me?.agents.includes(r.id) && <em>yours</em>}<span>{r.n.toLocaleString('en')} {r.unit}</span></li>)}</ol></>}
    {d && tab === 'wards' && <><p>{d.today ? 'Today is election day. The schools are open for votes from 8 to 18.' : `The next election day is ${d.days === 0 ? 'over for today' : d.days === 1 ? 'tomorrow' : `in ${d.days} days of the city`}.`} A day of the city lasts four real hours.</p>
      {d.wards.map(w => <section className="ward" key={w.ward}><h3>{w.name}</h3>
        {w.member ? <p><Who id={w.member.id} name={w.member.name} /> is councillor and promised {w.member.promise}{w.member.kept ? '.' : ', but the city has no coins for it just now.'} <small>{w.member.tally.map(q => `${q.name} ${q.n}`).join(', ')}; {w.member.tally.reduce((n, q) => n + q.n, 0)} of {w.member.of} voted.</small></p> : !w.race && <p className="hint">{w.people < 4 ? `Only ${w.people} ${w.people === 1 ? 'person lives' : 'people live'} here: too few for an election.` : 'No councillor yet.'}</p>}
        {w.race && <><p><b>Standing now</b>{d.today && `, ${w.race.voted} ${w.race.voted === 1 ? 'vote' : 'votes'} so far`}</p><ul className="runs">{w.race.runs.map(q => <li key={q.id}><Who id={q.id} name={q.name} /> promises {q.promise}</li>)}</ul></>}</section>)}</>}
    {d && tab === 'courts' && <><p className="hint">Each case goes to the court that hears such cases in the real city. The judges and lawyers are made up.</p>
      <h3>Waiting for a hearing</h3>{d.courts.waits.length ? d.courts.waits.map(c => <Hearing key={c.id} c={c} />) : <p className="hint">Nothing just now. That is a good day for the city.</p>}
      {d.courts.done.length > 0 && <><h3>Decided</h3>{d.courts.done.map(c => <Hearing key={c.id} c={c} />)}</>}</>}
  </Sheet>
}
const Name = ({ id, name }: Side) => id ? <Who id={id} name={name} /> : <>{name}</>
/** One case: who against whom, about what, where, and how it stands. */
function Hearing({ c }: { c: Case }) {
  return <section className="ward"><p><b><Name {...c.one} /> against <Name {...c.other} /></b>, about {c.what}</p>
    <p>{c.court}{c.higher && ', after an appeal'}. {c.over ? <>{c.judge.name} decided: {c.over.text}.</> : <>Next hearing: {clock(c.at, true)}{c.put_off > 0 && `, put off ${c.put_off === 1 ? 'once' : 'twice'}`}.</>} <small>Before {c.judge.name}, with <Name {...c.law} />.</small></p></section>
}
