import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api, areaAt, get, hour, loadMe, now, select, set, spotOf, toast, useStore, world, type Agent } from '../net'
import { hired } from '../scene/lift'
import { fare } from '../scene/road'
import { whereIs } from '../where'
import { call, greet, own, useFolk } from '../play/folk'
import { mine as self } from '../play/line'
import { find, playing } from '../play/now'
import { showCard } from './Card'
import { ago, Go, Icon, usd } from './ui'
import { clock, Cost, Flags, lasting, Log } from './Log'
import { Slide } from './slide'
import { calling, JOB } from './words'
import { rs } from '../rupees'

function useProfile(id: string) {
  const [p, setP] = useState<any>(null), mine = useStore(s => s.mine), me = useStore(s => s.me)
  const load = () => api('/agents/' + id).then(x => get().sel === id && setP(x)).catch(() => {})
  useEffect(() => { setP(null) }, [id]); useEffect(() => { const t = setTimeout(load, 120); return () => clearTimeout(t) }, [id, mine, me?.name])
  useEffect(() => { const t = setInterval(load, 9000); return () => clearInterval(t) }, [id])
  return [p, load] as const
}
/** Follows the agent's current act without asking the server. */
function useLive(id: string) { const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick(n => n + 1), 500); return () => clearInterval(t) }, []); return world.agents.get(id) }

function line(h: any) {
  const d = h.data, who = (i: string) => world.agents.get(i)?.name.split(' ')[0] ?? 'someone'
  switch (h.type) {
    case 'say': return <>Said to {d.to ? who(d.to) : 'a visitor'}: “{d.text}”</>
    case 'attempt': return d.ok ? <><b>Succeeded:</b> {d.name}</> : <><b>Tried and failed:</b> {d.name}. {d.reason}</>
    case 'thing_added': return <><b>Built</b> {d.thing.name}</>
    case 'money': return d.why ? <>{d.from === h.agent ? 'Paid' : 'Money moved'}: {rs(d.amount)}, {d.why}</> : null
    case 'ate': return <>Ate {d.item}</>
    case 'skill_added': return <><b>Invented a skill:</b> {d.skill.name}</>
    case 'meeting': return <><b>Announced:</b> {d.name || d.text}</>
    case 'guest': return <>Went to {d.name}</>
    case 'became': return <><b>Has slowly changed:</b> less {d.was}, more {d.now}</>
    case 'cert': return <><b>Finished a course:</b> {d.name}</>
    case 'flat': return d.flat ? <><b>Bought a flat</b></> : <>Sold the flat</>
    case 'land': return d.owner ? <><b>Bought land</b></> : null
    case 'bond': return d.kind ? <><b>{d.kind === 'rivals' ? 'Fell out' : d.kind === 'close' ? 'Grew very close' : 'Became friends'}</b> with {d.name}</> : <><b>{d.was === 'rivals' ? 'Made peace' : 'Drifted apart'}</b> with {d.name}</>
    case 'job': return <><b>New work:</b> {JOB[d.job]}</>
    case 'screen': return d.title && d.title !== d.was ? <><b>In the films now:</b> {d.title}</> : null
    case 'weighed': return <><b>Thought it over with AI,</b> {d.about}: {d.choice}{d.why && <>. “{d.why}”</>}</>
    case 'rank': return d.title ? <><b>Asked to lead:</b> {d.title}</> : <><b>No longer</b> {d.was}</>
    default: return null
  }
}

const at = { x: 0, z: 0, face: 0, walked: 0, speed: 0 }
/** What the meter of his rickshaw or taxi says now. It ticks with the way, as the panel is drawn anew twice a second. */
function Meter({ a }: { a: Agent }) { const kind = hired(a); if (kind === 'scooter') return null; whereIs(a, now(), at); return <span className="meter" title="Rupees on the meter: the rates of Mumbai since September 2026."><b>₹{fare(kind, at.walked, hour())}</b> {(at.walked / 1000).toFixed(1)} km</span> }

export function AgentPanel({ id }: { id: string }) {
  const [p, load] = useProfile(id), a = useLive(id), me = useStore(s => s.me), follow = useStore(s => s.follow), want = useStore(s => s.tab), l = useStore(s => s.layout), [tab, setTab] = useState('life'), plays = useStore(s => playing(s)), near = useFolk(s => s.near), calls = useFolk(s => s.busy)
  const mine = !!p?.private
  useEffect(() => { setTab(want || (get().me?.agents.includes(id) ? 'talk' : 'life')) }, [id, want])
  // One piece scrolls: what somebody does now, the tabs, which stay in sight, and what stands below them. A chat opens at its newest message, everything else at its beginning.
  const body = useRef<HTMLDivElement>(null), bar = useRef<HTMLElement>(null), talks = tab === 'talk' && mine, said = talks ? p.private.inbox.length + (p.private.waiting ? .5 : 0) : 0, here = !!a
  useLayoutEffect(() => { const b = body.current; if (b) b.scrollTop = 0 }, [id])
  useLayoutEffect(() => { const b = body.current, n = bar.current; if (!b || !n || talks && said) return; if (b.scrollTop > n.offsetTop) b.scrollTop = n.offsetTop }, [tab, talks])
  const chat = useRef('')
  useLayoutEffect(() => { const b = body.current, key = said ? id : ''; if (!b || !said) { chat.current = ''; return } const own = p.private.inbox.at(-1)?.who === 'owner'; if (chat.current !== key || own || b.scrollHeight - b.scrollTop - b.clientHeight < 260) b.scrollTop = b.scrollHeight; chat.current = key }, [said, id, here]) // whoever reads further up is left alone
  if (!a) return null
  // What comes next is known the moment somebody is chosen: the steps travel with what the agent does now. The server adds the plans behind them.
  const next: string[] = p?.next?.length && p.id === id ? [...new Set([...(a.act.next ?? []), ...p.next])].filter(x => !a.act.label.toLowerCase().includes(x.toLowerCase())).slice(0, 3) : (a.act.next ?? []).filter(x => !a.act.label.toLowerCase().includes(x.toLowerCase())), where = l && areaAt(l, ...spotOf(a)).name
  const tabs = mine ? [['talk', 'Talk'], ['log', 'Log'], ['mind', 'Mind'], ['life', 'Life'], ['setup', 'Setup']] : [['life', 'Life'], ['past', 'History']]
  return (
    <Slide label={a.name} close={() => select(null)} open={id + want}>
      <header>
        <div className="face" style={{ background: a.look.topColor }}><span style={{ background: a.look.skin }} /><i style={{ background: a.look.hairColor }} /></div>
        <div className="who"><h2>{a.name}</h2><p><span className="job">{calling(a)}</span><span className="act">{a.act.label}</span></p></div>
        <button className={'icon' + (follow ? ' on' : '')} title="Follow with the camera" aria-label="Follow with the camera" aria-pressed={follow} onClick={() => set({ follow: !follow })}><Icon n="target" /></button>
        <button className="icon" aria-label="Close" onClick={() => select(null)}><Icon n="close" /></button>
      </header>
      <div className="body all" ref={body}>
      <div className="top"><dl className="nownext"><dt>Now</dt><dd><b>{a.act.label}</b><small>{lasting(a.act.t0)}, {where}</small>{(a.act.by === 'auto' || a.act.by === 'cab') && <Meter a={a} />}</dd>
        {mine && p.private.thought && <><dt>Thinks</dt><dd className="clip" title={p.private.thought}>“{p.private.thought}”</dd></>}
        <dt>Feels</dt><dd>{a.mood}{a.why && <small className="why">{a.why}</small>}</dd>
        <dt>Next</dt><dd>{a.stopped ? 'Nothing: stopped by the people who run the city' : next.length ? next.join(', then ') : 'Decides in a moment'}</dd></dl>
        <p className="tags"><em className="slim">{calling(a)}</em><em className={a.ai ? 'ai' : ''}>{a.ai === 'practice' ? 'Practice mind' : a.ai ? 'AI mind' : 'Free routines'}</em>{mine && <em title="Real dollars of your AI key that this agent has used">{usd(p.private.cost)} used</em>}<Flags c={{ stopped: !!a.stopped, hidden: !!p?.private?.hidden, homeless: !!a.homeless, debt: p?.private?.debt ?? 0, health: p?.private?.health }} /></p></div>
      {plays && <div className="row beside">{a.act.kind === 'along' && a.act.with === self.id || near === id ? <button className="soft" onClick={() => greet(id)}><Icon n="people" s={17} /> Talk to {a.name.split(' ')[0]}</button> : <button className="soft" onClick={() => find(id)}><Icon n="way" s={17} /> Show me the way</button>}{own(id) && a.act.kind !== 'along' && <button className="soft" disabled={calls} onClick={() => void call(id)}><Icon n="wave" s={17} /> Call {a.name.split(' ')[0]} to you</button>}</div>}
      <nav role="tablist" ref={bar}>{tabs.map(([k, n]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{n}</button>)}</nav>
      <div className="tabbed">
        {tab === 'life' && <Life a={a} p={p} mine={mine} />}
        {tab === 'past' && <Past p={p} id={id} />}
        {tab === 'talk' && mine && <Talk p={p} id={id} load={load} />}
        {tab === 'log' && mine && <Log path={`/agents/${id}/log`} save={a.name} />}
        {tab === 'mind' && mine && <Mind p={p} />}
        {tab === 'setup' && mine && <Setup p={p} id={id} load={load} />}
        {!mine && tab === 'life' && <p className="hint">{a.resident ? 'Lives here by free routines, written in code.' : me ? 'Private thoughts are visible only to the owner.' : 'Private thoughts are visible only to the owner. Sign in to add an agent of your own.'}</p>}
        {!mine && <footer><Report id={id} /></footer>}
      </div>
      </div>
      {talks && <Tell name={p.name} id={id} load={load} />}
    </Slide>
  )
}
function Life({ a, p, mine }: any) {
  const v = p?.life
  return <>
    <p className="sentence">{a.sentence}</p>
    <dl><dt>Dream</dt><dd>To {a.dream.replace(/^to /i, '')}</dd><dt>Past</dt><dd>{a.backstory}</dd><dt>Nature</dt><dd>{a.traits.join(', ')}</dd>
      {v && <><dt>Family</dt><dd>{v.partner ? <>Married to <button className="name" onClick={() => select(v.partner.id)}>{v.partner.name}</button></> : 'Single'}{v.kids.length > 0 && <>, {v.kids.length === 1 ? 'one child' : v.kids.length + ' children'}: {v.kids.map((k: any) => `${k.name}, ${k.age}`).join('; ')}</>}</dd>
        <dt>Home</dt><dd>{a.homeless ? 'Lost the room, sleeps at the station' : v.flat ? `Owns a flat in ${v.flat}` : 'Rents a room'}{v.land.length > 0 && `, owns land in ${[...new Set(v.land)].join(' and ')}`}</dd>
        {v.car && <><dt>Car</dt><dd>A car of their own, {v.car.fares} {v.car.fares === 1 ? 'guest' : 'guests'} driven</dd></>}{v.loan && <><dt>Bank loan</dt><dd>For {v.loan.what}: {rs(v.loan.left)} of {rs(v.loan.total)} left, {rs(v.loan.rate)} every night{v.loan.missed > 0 && `, ${v.loan.missed} missed`}</dd></>}
        {(v.certs.length > 0 || v.studying) && <><dt>Learned</dt><dd>{v.certs.join(', ')}{v.studying && `${v.certs.length ? '. ' : ''}Now: ${v.studying}`}</dd></>}</>}
      {!!p?.made?.length && <><dt>Made</dt><dd>{p.made.map((x: any) => <span key={x.id} className="made"><i style={{ background: x.color }} />{x.name}{x.level > 1 && <small> {x.level > 2 ? 'big' : 'grown'} business</small>}{x.item && <small> sells {x.item} for {rs(x.price)}, {x.stock} left</small>}</span>)}</dd></>}
      {!!p?.skillNames?.length && <><dt>Skills</dt><dd>{p.skillNames.join(', ')}</dd></>}</dl>
    {p?.case && <p className="case"><b>{p.case.role === 'judge' ? 'Judge in' : p.case.role === 'lawyer' ? 'Lawyer in' : 'In court:'}</b> {p.case.title}, about {p.case.what}. {p.case.court}, {clock(p.case.at, true)}.</p>}
    {p?.heart && <Heart h={p.heart} name={a.name.split(' ')[0]} />}{p?.inner && <Inner n={p.inner} name={a.name.split(' ')[0]} />}{p?.body && <Body b={p.body} name={a.name.split(' ')[0]} />}
    <button className="soft storylink" onClick={() => showCard(a.id)}><Icon n="badge" s={18} /> City card</button>
    <button className="soft storylink" onClick={() => { location.hash = '/life/' + a.id }}><Icon n="book" s={18} /> Read {a.name.split(' ')[0]}’s life story</button>
    {!!p?.bonds?.length && <><h3>People</h3><ul className="folk">{p.bonds.map((b: any) => <li key={b.id}><button className="name" onClick={() => select(b.id)}>{b.name}</button><em className={b.kind}>{b.kind === 'close' ? 'closest friend' : b.kind === 'friends' ? 'friend' : 'rival'}</em></li>)}</ul></>}
    {!!p?.record?.length && <><h3>Police record</h3><ul className="mem">{[...p.record].reverse().slice(0, 6).map((r: any, i: number) => <li key={i}>{r.text ?? r.what}, {clock(r.t, true)}</li>)}</ul></>}
    {mine && <><h3>History</h3><Past p={p} id={a.id} /></>}
  </>
}
const PATIENCE = (n: number) => n > 75 ? 'thinks a lot of them' : n > 45 ? 'is content' : n > 25 ? 'is losing patience' : 'has nearly had enough'
const hourly = (h: number) => `${Math.floor(h)}:${h % 1 ? '30' : '00'}`
/** How the body is: fit or not, under stress or not, ill or not, and what somebody does every day. */
function Body({ b, name }: { b: { fit: number; stress: number; short: number; ill: string; seen: boolean; habits: string[] }; name: string }) {
  return <section className="heart" aria-label={`The body and habits of ${name}`}><h3>Body and habits</h3>
    <ul><li><b>fitness</b><meter min={0} max={100} value={b.fit} aria-label={`fitness, ${b.fit} of 100`} /><small>{b.fit > 70 ? 'in very good shape' : b.fit > 40 ? 'in fair shape' : 'soon out of breath'}</small></li>
      <li><b>stress</b><meter min={0} max={100} value={b.stress} aria-label={`stress, ${b.stress} of 100`} /><small>{b.stress > 60 ? 'close to too much' : b.stress > 30 ? 'some' : 'little'}</small></li></ul>
    {b.ill && <p>Has {b.ill}{b.seen ? ', and medicine from a doctor' : ''}.</p>}{b.short > 1 && <p>Has slept badly for {b.short} nights.</p>}
    {b.habits.length > 0 && <p>Every day, more or less: {b.habits.join('; ')}.</p>}</section>
}
/** What somebody feels now and why, what they carry with them, and how the boss sees them. */
function Heart({ h, name }: { h: { feels: { name: string; much: number; why: string }[]; carries: string[]; boss: number | null; chief: string; begins: number }; name: string }) {
  return <section className="heart" aria-label={`What ${name} feels`}><h3>In the heart</h3>
    {h.feels.length ? <ul>{h.feels.map(f => <li key={f.name}><b>{f.name}</b><meter min={0} max={100} value={f.much} aria-label={`${f.name}, ${f.much} of 100`} />{f.why && <small>{f.why}</small>}</li>)}</ul> : <p className="hint">Quiet and even, just now.</p>}
    {h.carries.length > 0 && <p>Still carries: {h.carries.join('; ')}.</p>}
    {h.boss !== null && <p>{h.chief === 'teacher' ? 'Class' : 'Work'} begins at {hourly(h.begins)}. The {h.chief} {PATIENCE(h.boss)}.</p>}</section>
}
type Learnt = { learnt: string[]; aim: string | null; fears: string[]; was: { was: string; now: string } | null; wish: { name: string; cost: number; saved: number } | null; doubts: string[] }
/** What they made of their days: understood about themselves, afraid of, saving for. */
function Inner({ n, name }: { n: Learnt; name: string }) {
  if (!n.learnt.length && !n.aim && !n.fears.length && !n.was && !n.wish && !n.doubts.length) return null
  return <section className="heart" aria-label={`What ${name} makes of it`}><h3>Looking back</h3>
    {n.aim && <p>Last evening's plan: {n.aim}.</p>}
    {n.learnt.length > 0 && <ul>{n.learnt.map(x => <li key={x}>“{x}”</li>)}</ul>}
    {n.was && <p>Has slowly changed: less {n.was.was}, more {n.was.now}.</p>}
    {n.fears.length > 0 && <p>Afraid of {n.fears.join(' and ')}.</p>}{n.doubts.length > 0 && <p>Does not quite trust {n.doubts.join(', ')} at the moment.</p>}
    {n.wish && <p>Saves for {n.wish.name}: {rs(n.wish.saved)} of {rs(n.wish.cost)}.</p>}</section>
}
function Past({ p, id }: any) {
  if (!p) return <p className="hint">Looking it up…</p>
  const rows = p.history.map((h: any) => [h, line({ ...h, agent: id })]).filter((x: any) => x[1])
  return rows.length ? <ol className="past">{rows.map(([h, l]: any) => <li key={h.seq} className={h.type}>{l}<time>{ago(now() - h.t)}</time></li>)}</ol> : <p className="hint">Nothing worth telling yet.</p>
}
/** Sends words to somebody of mine. True when they arrived. */
const tell = async (id: string, text: string, load: () => void) => { try { await api(`/agents/${id}/tell`, 'POST', { text }); load(); return true } catch (e) { toast((e as Error).message); return false } }
function Talk({ p, id, load }: any) {
  const q = p.private, first = p.name.split(' ')[0]
  return <div className="talk">
    <Tasks list={q.tasks} />
    <div className="chat" aria-live="polite">
      {!q.inbox.length && <p className="hint">Tell {first} what to do, or leave {first} alone. {first} goes after a task until it is done, and tells you. Join steps with “then”.</p>}
      {q.inbox.map((m: any, i: number) => <p key={i} className={m.who}>{m.text}</p>)}
      {q.waiting && <p className="agent wait">…</p>}
    </div>
    {!q.inbox.length && <div className="chips">{(q.mind.connections.length ? ['Make a friend', 'Open a dosa stall', 'Learn computers'] : ['Make a friend', 'Earn 1500 rupees, then open a tea stall', 'Go to a party']).map(c => <button key={c} onClick={() => tell(id, c, load)}>{c}</button>)}</div>}
  </div>
}
/** The line to write in. It stays at the foot of the panel, however far the chat is scrolled. */
function Tell({ name, id, load }: { name: string; id: string; load: () => void }) {
  const [text, setText] = useState(''), first = name.split(' ')[0]; useEffect(() => setText(''), [id])
  return <form className="tell" onSubmit={async e => { e.preventDefault(); const t = text; if (!t.trim()) return; setText(''); if (!await tell(id, t, load)) setText(t) }}><input value={text} maxLength={280} enterKeyHint="send" autoComplete="off" onChange={e => setText(e.target.value)} placeholder={`Say something to ${first}`} aria-label={`Say something to ${first}`} /><button className="main" aria-label="Send"><Icon n="send" /></button></form>
}
const STATE: Record<string, string> = { open: 'Working on it', done: 'Done', failed: 'Could not do it', dropped: 'Left' }
/** What the owner asked for: every step, how far it is, and why something failed. */
function Tasks({ list }: { list: any[] }) {
  const [all, setAll] = useState(false); if (!list?.length) return null
  const open = list.filter(k => k.state === 'open'), shown = all ? list : open.length ? open : list.slice(0, 1)
  return <section className="tasks" aria-label="Tasks">{shown.map(k => <article key={k.id} className={k.state}>
    <h3>{k.text}<em>{k.state === 'open' && !k.now ? 'Waits' : STATE[k.state]}</em></h3>
    <ol>{k.steps.map((s: string, i: number) => <li key={i} className={k.state === 'done' || i < k.at ? 'ok' : i === k.at && k.state === 'open' ? 'at' : ''}>{s}{i === k.at && k.state === 'open' && k.got && <small> {k.got}</small>}</li>)}</ol>
    {k.why && k.state !== 'done' && <p>{k.state === 'open' ? 'Last try: ' : ''}{k.why}</p>}</article>)}
    {list.length > shown.length || all ? <button className="quiet" onClick={() => setAll(!all)}>{all ? 'Show less' : 'Earlier tasks'}</button> : null}</section>
}
function Mind({ p }: any) {
  const q = p.private
  return <>
    {q.mind.connections.length > 0 && <blockquote>{q.thought || 'No thoughts yet.'}</blockquote>}
    <dl><dt>Wants</dt><dd>{q.goal || 'Nothing in particular'}</dd><dt>Purse</dt><dd>{rs(q.money)}{Object.entries(q.items).map(([k, v]) => `, ${v} ${k}`)}</dd></dl>
    {q.health < 45 && <p className="warn">{p.name.split(' ')[0]} is not well: {q.health} of 100. {now() < q.safe ? 'The city looks after newcomers, so nobody dies yet. ' : 'At zero this life is over. '}Food, a shift of work and a night at home help.</p>}
    <div className="needs"><label title="Falls after fainting from hunger and nights on a bench. At zero a life is over.">health<meter min={0} max={100} low={45} high={70} optimum={100} value={q.health} /></label>{Object.entries(q.needs as Record<string, number>).map(([k, v]) => <label key={k}>{k}<meter min={0} max={100} low={30} high={60} optimum={100} value={v} /></label>)}</div>
    {(q.promise || q.project || q.plan) && <><h3>Plans</h3><ul className="mem">{q.promise && <li>Meets {q.promise.name} at {q.promise.place}, {clock(q.promise.at, true)}</li>}{q.project && <li>Saves {rs(q.project.coins)} for {q.project.name}</li>}{q.plan && <li>{q.plan}</li>}</ul></>}
    {q.hurts.length > 0 && q.health < 100 && <><h3>What cost health</h3><ul className="mem">{[...q.hurts].reverse().map((h: any, i: number) => <li key={i}>{h.why} {clock(h.t, true)}, {Math.round(h.left)} left</li>)}</ul></>}
    <h3>People</h3>{q.people.length ? <ul className="folk">{q.people.map((o: any) => <li key={o.id}><b>{o.name}</b><span className={o.score > 0 ? 'good' : o.score < 0 ? 'ill' : ''}>{o.score > 0 ? '+' : ''}{o.score}</span>{o.note && <small>{o.note}</small>}</li>)}</ul> : <p className="hint">They have not met anyone yet.</p>}
    {q.diary.length > 0 && <><h3>Diary</h3><ul className="mem">{[...q.diary].reverse().map((d: any) => <li key={d.day}><b>Day {d.day}.</b> {d.text}</li>)}</ul></>}
    <h3>Memories</h3>{q.memories.length ? <ul className="mem">{q.memories.map((m: string, i: number) => <li key={i}>{m}</li>)}</ul> : <p className="hint">Nothing yet.</p>}
  </>
}
function Setup({ p, id, load }: any) {
  const q = p.private, [conns, setConns] = useState<any[]>([]), [calls, setCalls] = useState(q.mind.max_calls), [money, setMoney] = useState(q.mind.max_usd), local = get().layout?.local, dialog = useStore(s => s.dialog)
  useEffect(() => { api('/connections').then(setConns).catch(() => {}) }, [dialog])
  const change = async (b: object) => { await api('/agents/' + id, 'PATCH', b); await load() }, [order, setOrder] = useState<string[]>(q.mind.connections)
  const reorder = (next: string[]) => { const old = order; setOrder(next); change({ connections: next }).catch(e => { setOrder(old); toast(e.message) }) }
  const move = (c: string, on: boolean) => reorder(on ? [...order, c] : order.filter(x => x !== c))
  return <>
    <h3>How much freedom</h3>
    <div className="modes">{[['free', 'Free', 'Lives its own life'], ['guided', 'Guided', 'Takes your goal, chooses how'], ['direct', 'Direct', 'Follows your commands']].map(([k, n, t]) => <button key={k} aria-pressed={q.mode === k} onClick={() => change({ mode: k }).catch(e => toast(e.message))}><b>{n}</b><small>{t}</small></button>)}</div>
    <h3>AI mind</h3>
    {q.stopped && <p className="warn">{q.stopped} Free routines continue. AI returns at midnight UTC, or when you raise the limit.</p>}{q.error && !q.stopped && <p className="warn">Last call: {q.error}</p>}
    {conns.map(c => { const n = order.indexOf(c.id); return <label className="pick" key={c.id}><input type="checkbox" checked={n >= 0} onChange={e => move(c.id, e.target.checked)} /><span>{c.label}<small>{n === 0 ? 'Used first' : n > 0 ? `Fallback ${n}` : 'Not used'}{c.per_day != null && ` · about ${usd(c.per_day)} per real day`}</small></span>{n > 0 && <button type="button" className="icon" aria-label="Use this one earlier" onClick={() => { const o = [...order]; [o[n - 1], o[n]] = [o[n], o[n - 1]]; reorder(o) }}><Icon n="up" s={16} /></button>}</label> })}
    <button className="soft" onClick={() => set({ dialog: 'keys' })}><Icon n="key" s={17} /> {conns.length ? 'Manage AI keys' : 'Connect an AI'}</button>
    <h3>Limits for each real day</h3>
    <div className="pair"><label>Calls<input type="number" min={0} max={5000} value={calls} onChange={e => setCalls(+e.target.value)} /></label><label>Dollars<input type="number" min={0} max={50} step={.05} value={money} onChange={e => setMoney(+e.target.value)} /></label></div>
    <Go className="soft" run={async () => { await change({ max_calls: Math.round(calls), max_usd: money }); toast('Limits saved.') }}>Save limits</Go>
    <Cost c={{ cost: q.cost, today: q.used.usd, calls: q.calls, brain: q.mind.connections.length > 0 } as any} spending={q.spending} />{local && <p className="hint">The practice model is free.</p>}
    <Go className="bad" run={async () => { if (!confirm(`Send ${p.name} away? Their private memories are erased and this cannot be undone.`)) return; await api('/agents/' + id, 'DELETE'); select(null); await loadMe() }}>Send {p.name.split(' ')[0]} away</Go>
  </>
}
function Report({ id }: { id: string }) {
  const [open, setOpen] = useState(false), [why, setWhy] = useState('')
  useEffect(() => { setOpen(false); setWhy('') }, [id])
  return open ? <form onSubmit={async e => { e.preventDefault(); try { await api('/report', 'POST', { agent: id, reason: why }); setOpen(false); toast('Thank you. An admin will look at it.') } catch (x) { toast((x as Error).message) } }}><input autoFocus value={why} minLength={3} maxLength={300} onChange={e => setWhy(e.target.value)} placeholder="What is wrong?" aria-label="What is wrong?" /><button className="soft">Send</button></form> : <button className="quiet" onClick={() => setOpen(true)}><Icon n="flag" s={15} /> Report</button>
}
