import { useEffect, useState } from 'react'
import { api, select, useStore } from '../net'
import { Sheet } from './ui'

type Row = { id: string; name: string; n: number; unit: string }
type Run = { id: string; name: string; promise: string }
type Ward = { ward: string; name: string; people: number; member: { id: string; name: string; promise: string; kept: boolean; tally: { name: string; n: number }[]; of: number } | null; race: { runs: Run[]; voted: number } | null }
type City = { leaders: Record<'richest' | 'famous' | 'liked' | 'fittest', Row[]>; wards: Ward[]; days: number; today: boolean }
const LISTS = [['richest', 'Richest', 'Coins, home, land, shop and car, without debts'], ['famous', 'Best known', 'Who is talked about, has friends, made things or holds a seat'], ['liked', 'Best liked', 'The good opinions that others have of them'], ['fittest', 'Fittest', 'Exercise pays off slowly']] as const
const Who = ({ id, name }: { id: string; name: string }) => <button className="name" onClick={() => select(id)}>{name}</button>

/** The lists of the city, and its elections. */
export function Board() {
  const [d, setD] = useState<City | null>(null), [bad, setBad] = useState(false), [tab, setTab] = useState<'leaders' | 'wards'>('leaders'), [list, setList] = useState<typeof LISTS[number][0]>('richest'), me = useStore(s => s.me)
  useEffect(() => { let on = true; const load = () => api('/board').then(x => on && (setD(x), setBad(false)), () => on && setBad(true)); load(); const i = setInterval(() => !document.hidden && load(), 25000); return () => { on = false; clearInterval(i) } }, [])
  const info = LISTS.find(l => l[0] === list)!
  return <Sheet title="Leaders and elections">
    <div className="modes two"><button aria-pressed={tab === 'leaders'} onClick={() => setTab('leaders')}><b>Leaders</b></button><button aria-pressed={tab === 'wards'} onClick={() => setTab('wards')}><b>Elections</b></button></div>
    {!d && <p className="hint">{bad ? 'The city does not answer just now.' : 'Counting…'}</p>}
    {d && tab === 'leaders' && <><div className="modes four">{LISTS.map(([k, name]) => <button key={k} aria-pressed={list === k} onClick={() => setList(k)}><b>{name}</b></button>)}</div><p className="hint">{info[2]}.</p>
      <ol className="ranks">{d.leaders[list].map((r, i) => <li key={r.id}><i>{i + 1}</i><Who {...r} />{me?.agents.includes(r.id) && <em>yours</em>}<span>{r.n.toLocaleString('en')} {r.unit}</span></li>)}</ol></>}
    {d && tab === 'wards' && <><p>{d.today ? 'Today is election day. The schools are open for votes from 8 to 18.' : `The next election day is ${d.days === 0 ? 'over for today' : d.days === 1 ? 'tomorrow' : `in ${d.days} days of the city`}.`} A day of the city lasts four real hours.</p>
      {d.wards.map(w => <section className="ward" key={w.ward}><h3>{w.name}</h3>
        {w.member ? <p><Who id={w.member.id} name={w.member.name} /> is councillor and promised {w.member.promise}{w.member.kept ? '.' : ', but the city has no coins for it just now.'} <small>{w.member.tally.map(q => `${q.name} ${q.n}`).join(', ')}; {w.member.tally.reduce((n, q) => n + q.n, 0)} of {w.member.of} voted.</small></p> : !w.race && <p className="hint">{w.people < 4 ? `Only ${w.people} ${w.people === 1 ? 'person lives' : 'people live'} here: too few for an election.` : 'No councillor yet.'}</p>}
        {w.race && <><p><b>Standing now</b>{d.today && `, ${w.race.voted} ${w.race.voted === 1 ? 'vote' : 'votes'} so far`}</p><ul className="runs">{w.race.runs.map(q => <li key={q.id}><Who id={q.id} name={q.name} /> promises {q.promise}</li>)}</ul></>}</section>)}</>}
  </Sheet>
}
