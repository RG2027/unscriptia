import { useEffect, useState } from 'react'
import { set, toast, useStore } from '../net'
import { mine } from '../play/line'
import { fame, playing } from '../play/now'
import { lasts, look, PERKS, useFame, type Perk } from '../play/fame'
import { Go, Icon, Sheet } from './ui'

/** In the paper: what there is to say about those who play. */
export function Known() {
  const f = useFame(s => s.f); useEffect(() => { void look() }, []); if (!f || !f.lines.length && !f.mayor) return null
  return <section><h4>Those who play</h4>{f.mayor && <p><b>{f.mayor.name}</b> is the mayor. {PERKS[f.mayor.perk][1]}</p>}{f.lines.slice(0, 7).map((q, i) => <p key={i}><b>{q.name}</b> {q.t}.</p>)}<p><button className="soft small" onClick={() => set({ dialog: 'mayor' })}>The mayor and the vote</button></p></section>
}
export function MayorSheet() {
  const { f, ends } = useFame(), on = useStore(s => playing(s)), [stands, setStands] = useState(false), [perk, setPerk] = useState<Perk>('rides'); useEffect(() => { on ? void fame({ do: 'look' }) : void look() }, [on]); if (!f) return <Sheet title="The mayor"><p>Counting…</p></Sheet>
  const mineToo = f.stand.some(q => q.id === mine.id), m = f.mayor
  return <Sheet title="The mayor"><p>Those who play elect one of themselves, once in a week of the city. One login has one vote.</p>
    {m ? <div className="mayor"><i><Icon n={PERKS[m.perk][2]} s={22} /></i><div><b>{m.id === mine.id ? 'You are the mayor' : m.name}</b><small>{PERKS[m.perk][0]}: {PERKS[m.perk][1]}</small></div></div> : <p className="hint">There is no mayor this week. It takes two votes at least.</p>}
    <h3>Who stands for the next week</h3><p className="hint">The votes are counted in {lasts(Math.max(0, ends - performance.now() / 1000))}. {f.voted ? `${f.voted} ${f.voted === 1 ? 'person has' : 'people have'} voted.` : 'Nobody has voted yet.'}</p>
    {f.stand.length ? <ul className="contacts">{f.stand.map(q => <li key={q.id}><span><b>{q.id === mine.id ? 'You' : q.name}</b><small>{PERKS[q.perk][0]}: {PERKS[q.perk][1]}</small></span>{on && <Go className={f.mine === q.id ? 'main small' : 'soft small'} run={async () => { if (f.mine !== q.id && await fame({ do: 'vote', to: q.id })) toast('Your vote is in the box. You can think again until it is counted.') }}>{f.mine === q.id ? 'Your vote' : 'Vote'}</Go>}</li>)}</ul> : <p>Nobody yet.</p>}
    {!on ? <p className="hint">Step into the city as yourself to vote or to stand.</p> : mineToo ? <button className="soft" onClick={() => void fame({ do: 'back' })}>Step back</button> : stands ? <><h3>What do you promise?</h3><div className="perks">{(Object.keys(PERKS) as Perk[]).map(k => <button key={k} className="chip" aria-pressed={perk === k} onClick={() => setPerk(k)}><Icon n={PERKS[k][2]} s={18} /><span><b>{PERKS[k][0]}</b><small>{PERKS[k][1]}</small></span></button>)}</div><div className="row"><Go run={async () => { if (await fame({ do: 'stand', perk })) { setStands(false); toast('You stand for mayor. Ask your friends for their vote.') } }}>Stand for it</Go><button className="soft" onClick={() => setStands(false)}>Rather not</button></div></> : <button className="main" onClick={() => setStands(true)}>Stand for mayor</button>}
    <p className="hint">The promise is all that a mayor can do: a small kindness for everybody, and after a week it ends. There are no parties here, and nobody and nothing of it is real.</p></Sheet>
}
