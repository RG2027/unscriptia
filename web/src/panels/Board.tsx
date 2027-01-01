import { useEffect, useState } from 'react'
import { api, select, set, useStore } from '../net'
import { clock } from './Log'
import { Sheet } from './ui'

type Row = { id: string; name: string; n: number; unit: string }
type Run = { id: string; name: string; promise: string }
type Ward = { ward: string; name: string; people: number; member: { id: string; name: string; promise: string; kept: boolean; tally: { name: string; n: number }[]; of: number } | null; race: { runs: Run[]; voted: number } | null }
type Side = { id: string | null; name: string }
type Case = { id: string; what: string; one: Side; other: Side; court: string; at: number; law: Side; judge: Side; put_off: number; higher: boolean; over: { t: number; won: boolean; text: string } | null }
type Story = { id: string; kind: string; stage: 'lead' | 'going' | 'desk' | 'out'; head: string; text: string; by: Side | null; editor: Side | null; place: string; x: number; z: number; at: number; real: boolean }
type Saga = { id: string; title: string; who: Side[]; began: number; days: number; over: number | null; chapters: { t: number; text: string }[] }
type Press = { sagas: Saga[]; wire: number | null; paper: string; tv: string; now: Story[]; out: Story[]; edition: { day: number; heads: string[]; sold: number; left: number; stands: number } | null; staff: { id: string; name: string; job: string }[] }
type Film = { id: string; title: string; kind: string; stage: 'casting' | 'shooting' | 'cutting' | 'running' | 'done'; where: string; x: number; z: number; hue: number; director: Side; heard: number; seen: number; liked: number; verdict: string; days: number; cast: (Side & { role: string })[] }
type City = { films: Film[]; press: Press; courts: { waits: Case[]; done: Case[] }; leaders: Record<'richest' | 'famous' | 'liked' | 'fittest', Row[]>; wards: Ward[]; days: number; today: boolean }
const LISTS = [['richest', 'Richest', 'Coins, home, land, shop and car, without debts'], ['famous', 'Best known', 'Who is talked about, has friends, made things or holds a seat'], ['liked', 'Best liked', 'The good opinions that others have of them'], ['fittest', 'Fittest', 'Exercise pays off slowly']] as const
const Who = ({ id, name }: { id: string; name: string }) => <button className="name" onClick={() => select(id)}>{name}</button>

/** The news of the city, its lists, its elections and its courts. */
export function Board() {
  const [d, setD] = useState<City | null>(null), [bad, setBad] = useState(false), [tab, setTab] = useState<'news' | 'films' | 'leaders' | 'wards' | 'courts'>('news'), [list, setList] = useState<typeof LISTS[number][0]>('richest'), me = useStore(s => s.me)
  useEffect(() => { let on = true; const load = () => api('/board').then(x => on && (setD(x), setBad(false)), () => on && setBad(true)); load(); const i = setInterval(() => !document.hidden && load(), 25000); return () => { on = false; clearInterval(i) } }, [])
  const info = LISTS.find(l => l[0] === list)!
  return <Sheet title="News, films, leaders, elections and courts">
    <div className="modes five"><button aria-pressed={tab === 'news'} onClick={() => setTab('news')}><b>News</b></button><button aria-pressed={tab === 'films'} onClick={() => setTab('films')}><b>Films</b></button><button aria-pressed={tab === 'leaders'} onClick={() => setTab('leaders')}><b>Leaders</b></button><button aria-pressed={tab === 'wards'} onClick={() => setTab('wards')}><b>Elections</b></button><button aria-pressed={tab === 'courts'} onClick={() => setTab('courts')}><b>Courts</b></button></div>
    {!d && <p className="hint">{bad ? 'The city does not answer just now.' : 'Counting…'}</p>}
    {d && tab === 'news' && <News p={d.press} />}
    {d && tab === 'films' && <Films list={d.films} />}
    {d && tab === 'leaders' && <><div className="modes four">{LISTS.map(([k, name]) => <button key={k} aria-pressed={list === k} onClick={() => setList(k)}><b>{name}</b></button>)}</div><p className="hint">{info[2]}.</p>
      <ol className="ranks">{d.leaders[list].map((r, i) => <li key={r.id}><i>{i + 1}</i><Who {...r} />{me?.agents.includes(r.id) && <em>yours</em>}<span>{r.n.toLocaleString('en')} {r.unit}</span></li>)}</ol></>}
    {d && tab === 'wards' && <><p>{d.today ? 'Today is election day. The schools are open for votes from 8 to 18.' : `The next election day is ${d.days === 0 ? 'over for today' : d.days === 1 ? 'tomorrow' : `in ${d.days} days of the city`}.`} A day of the city lasts four real hours.</p>
      {d.wards.map(w => <section className="ward" key={w.ward}><h3>{w.name}</h3>
        {w.member ? <p><Who id={w.member.id} name={w.member.name} /> is councillor and promised {w.member.promise}{w.member.kept ? '.' : ', but the city has no money for it just now.'} <small>{w.member.tally.map(q => `${q.name} ${q.n}`).join(', ')}; {w.member.tally.reduce((n, q) => n + q.n, 0)} of {w.member.of} voted.</small></p> : !w.race && <p className="hint">{w.people < 4 ? `Only ${w.people} ${w.people === 1 ? 'person lives' : 'people live'} here: too few for an election.` : 'No councillor yet.'}</p>}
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
const STAGE = { lead: 'waits for a reporter', going: 'is being looked into', desk: 'lies on the editor\u2019s desk', out: '' }
/** What the made-up paper and its television wrote about what really happened in this city, and how it comes to people. */
function News({ p }: { p: Press }) {
  const works = (job: string) => p.staff.filter(s => s.job === job), names = (job: string) => works(job).map((s, i) => <span key={s.id}>{i > 0 && ' and '}<Who {...s} /></span>)
  return <><p className="hint">{p.paper} and {p.tv} are made up, and so is everybody who works there. They write only about what really happened in this city.{p.wire !== null && <> What is marked “real Mumbai” follows what the news say about Mumbai today, found through the <a href="https://www.gdeltproject.org/" target="_blank" rel="noreferrer">GDELT Project</a>; names and people are never taken over.</>}</p>
    {p.edition && <section className="ward"><h3>This morning{'\u2019'}s paper</h3>{p.edition.heads.length ? <ul className="runs">{p.edition.heads.map(h => <li key={h}>{h}</li>)}</ul> : <p>A quiet day. The front page shows the sea.</p>}
      <p><small>{p.edition.sold} sold, {p.edition.left} left at {p.edition.stands} stations.</small></p><button className="soft" onClick={() => set({ dialog: 'paper' })}>Read the whole paper</button></section>}
    {p.sagas.length > 0 && <><h3>Stories that go on</h3><p className="hint">What becomes of a few people, day by day. Nobody knows how it ends, not even the city.</p>{p.sagas.map(q => <section className="ward" key={q.id}><p><b>{q.title}</b> <small>{q.over ? 'told to the end' : `day ${q.days}`}</small></p>
      <p>{q.chapters[0].text}</p><p><small>{q.who.map((w, i) => <span key={i}>{i > 0 && ', '}<Name {...w} /></span>)}</small></p>
      {q.chapters.length > 1 && <details><summary>From the beginning</summary><ol className="tale">{[...q.chapters].reverse().map(c => <li key={c.t}>{c.text}</li>)}</ol></details>}</section>)}</>}
    {p.now.length > 0 && <><h3>In work</h3><ul className="runs">{p.now.map(s => <li key={s.id}>{s.head}: {STAGE[s.stage]}{s.by && s.stage === 'going' && <>, by <Name {...s.by} /></>}.</li>)}</ul></>}
    <h3>Stories</h3>{p.out.length ? p.out.map(s => <section className="ward" key={s.id}><p><b>{s.head}</b></p><p>{s.text}</p>
      <p><small>{s.real && <b>Real Mumbai. </b>}{clock(s.at, true)}, {s.place}. {s.by && <>By <Name {...s.by} /></>}{s.editor && <>, checked by <Name {...s.editor} /></>}.</small></p></section>) : <p className="hint">Nothing yet. The first story is on its way as soon as something happens.</p>}
    {works('reporter').length > 0 && <p className="hint">Reporters: {names('reporter')}.{works('editor').length > 0 && <> Editor: {names('editor')}.</>}{works('paper seller').length > 0 && <> Paper seller: {names('paper seller')}.</>}</p>}</>
}
const NOW: Record<Film['stage'], (f: Film) => string> = {
  casting: f => `Looking for actors. ${f.heard} came to the audition so far.`, shooting: f => `Shooting at ${f.where}, day ${f.days + 1}.`, cutting: () => 'The pictures are being cut.',
  running: f => `In the cinemas. ${f.seen} saw it, ${f.liked} liked it.`, done: f => f.verdict === 'was never made' ? 'Nobody came to the audition, so it was never made.' : `Is over: ${f.verdict}. ${f.seen} saw it, ${f.liked} liked it.` }
/** The films that the people of the city make themselves, each with a drawn poster. */
function Films({ list }: { list: Film[] }) {
  return <><p className="hint">The people of the city make these films themselves: auditions, shooting at real places, and then the cinema. The titles, the stories and the stars are made up. The acting schools stand where they stand in the real city.</p>
    {list.length ? list.map(f => <section className="film" key={f.id}><div className="poster" style={{ '--h': f.hue } as React.CSSProperties} aria-hidden="true"><b>{f.title}</b><small>{f.cast[0]?.name ?? 'Who will it be?'}</small></div>
      <div><h3>{f.title}</h3><p>{f.kind[0].toUpperCase() + f.kind.slice(1)} by <Name {...f.director} />. {NOW[f.stage](f)}</p>{f.cast.length > 0 && <p><small>{f.cast.map((c, i) => <span key={i}>{i > 0 && ', '}<Name id={c.id} name={c.name} /> ({c.role})</span>)}</small></p>}</div></section>)
      : <p className="hint">No film yet. The city is looking for somebody who wants to direct one.</p>}</>
}
