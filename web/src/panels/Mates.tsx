import { useEffect, useState } from 'react'
import { api, areaAt, get, set, toast, useStore } from '../net'
import { FIRMS, MATES } from '../play/firm'
import { mine } from '../play/line'
import { useLaw } from '../play/law'
import { useMission } from '../play/mission'
import { useContest } from '../play/contest'
import { has as together_, useFamily } from '../play/family'
import { contest, dial, family, firm, give, law, playing, quest, useNow } from '../play/now'
import { usePhone } from '../play/phone'
import { others } from '../play/others'
import { along, doing, leave, visit } from '../play/together'
import { rs } from '../rupees'
import { foot } from '../scene/foot'
import { act } from '../scene/play'
import { aim } from '../camera/Rig'
import { Icon, Sheet } from './ui'
import { play } from './Walk'

/** Somebody has sent this visitor a link: whom he comes to. Only at unscriptia.com/?meet=… */
export const meet = { id: /[?&]meet=([0-9a-f]{10})\b/.exec(location.search)?.[1] ?? '' }
const link = () => `${location.origin}/?meet=${mine.id}`
async function invite() {
  const url = link(), text = 'Come and play with me in Unscriptia, the city of Mumbai in 3D:'
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) return await navigator.share({ title: 'Unscriptia', text, url }); await navigator.clipboard.writeText(url); toast('The link is copied. Send it to your friend: it leads right to you.') } catch (e) { if ((e as Error).name !== 'AbortError') toast(url) }
}
type Here = { id: string; name: string; x: number; z: number; place: string }
/** Everybody who plays now, the nearest first, and the link that brings a friend here. */
export function Players() {
  const [all, setAll] = useState<Here[] | null>(null), [who, setWho] = useState<{ name: string; on: boolean } | null>(null), on = useStore(s => playing(s)), self = useStore(s => s.self), l = useStore(s => s.layout), mate = useNow(s => s.along), ready = useNow(s => s.on === 'yes')
  useEffect(() => {
    let gone = false; const look = () => api<{ players: Here[] }>('/players').then(r => { if (!gone) { setAll(r.players); const q = meet.id && r.players.find(p => p.id === meet.id); if (q) setWho({ name: q.name, on: true }) } }, e => { if (!gone) { setAll([]); toast((e as Error).message) } }); void look(); const i = setInterval(look, 8000)
    if (meet.id) void api<{ players: Here[]; name?: string }>('/players?id=' + meet.id).then(r => { if (!gone) setWho(r.players[0] ? { name: r.players[0].name, on: true } : r.name ? { name: r.name, on: false } : null) }, () => {}); return () => { gone = true; clearInterval(i) }
  }, [])
  const x = on ? foot.x : aim.x, z = on ? foot.z : aim.z, list = (all ?? []).filter(p => p.id !== mine.id).map(p => ({ ...p, far: Math.hypot(p.x - x, p.z - z) })).sort((a, b) => Number(b.id === meet.id) - Number(a.id === meet.id) || a.far - b.far)
  return <Sheet title={list.length ? `${list.length} ${list.length === 1 ? 'person plays' : 'people play'} here now` : 'Who plays here'}>
    {who && !on && <p className="asked still"><b>{who.name}</b> {who.on ? 'waits for you in the city.' : 'has invited you, and is not in the city just now.'} {self ? 'Step into the city and go to them.' : 'Make a character of your own and go to them.'}</p>}
    {on ? <><p>Send a friend your link. Whoever opens it and makes a character comes right to where you are.</p><div className="row"><button className="main" disabled={!ready} onClick={() => void invite()}><Icon n="link" s={17} /> Invite a friend</button></div></> : <div className="row"><button className="main" onClick={play}><Icon n="walk" s={17} /> {self ? 'Step into the city' : 'Make your character'}</button></div>}
    {all === null ? <p>One moment…</p> : list.length ? <ul className="list mates">{list.map(p => <li key={p.id}><button disabled={!on || !ready} onClick={() => void visit(p.id)}><Icon n="people" /><span><b>{p.name}</b><small>{doing(p.place)}{l && `, ${areaAt(l, p.x, p.z).name}`} · {p.far < 950 ? `${Math.max(10, Math.round(p.far / 10) * 10)} m` : `${(p.far / 1000).toFixed(1)} km`}{on && ' · Go there'}</small></span></button>{on && <button className="soft small" disabled={!ready} aria-pressed={mate === p.id} onClick={() => mate === p.id ? (leave(), useNow.setState({ along: '' })) : void visit(p.id, true)}>{mate === p.id ? 'Together' : 'Go along'}</button>}</li>)}</ul> : <p>{on ? 'Nobody else plays just now. With a friend it is more fun: walk together, take the same train, and run a business side by side.' : 'Nobody plays just now.'}</p>}
    <p className="hint">Others see your name, your looks, where you are and what you do. Nobody can write to you here.</p></Sheet>
}
const SUMS = [50, 200, 500, 2000, 10000]
/** Another player beside him: what the two can do together. */
/** A hand in the pocket of somebody else: a few rupees, and the police if it is noticed or reported. */
function Pocket({ id, name }: { id: string; name: string }) {
  const { calm, wanted, case: c } = useLaw(), [sure, setSure] = useState(false), first = name.split(' ')[0]; if (calm || wanted || c) return null
  return <><h3>A hand in the pocket</h3>{sure ? <div className="sure"><small>At most {rs(400)}, and often nothing. {first} can call the police, has the money back at once, and you come before the judge: a fine, or some minutes in jail.</small><button className="soft small" onClick={() => { set({ dialog: null }); void law({ do: 'steal', to: id }) }}>Try it</button><button className="soft small" onClick={() => setSure(false)}>Better not</button></div> : <button className="soft" onClick={() => setSure(true)}>Reach into {first}'s pocket</button>}</>
}
/** A mission in hand can be done together. */
function Invite({ id, name }: { id: string; name: string }) {
  const m = useMission(s => s.on); if (!m || m.kind === 'lost' || m.crew.length > 3 || m.crew.some(c => c.id === id)) return null; const ask = async () => { if (await quest({ do: 'ask', to: id })) { set({ dialog: null }); toast(`${name} has been asked to come along.`) } }
  return <p className="row"><button className="main" onClick={() => void ask()}><Icon n="flag" s={17} /> Ask {name.split(' ')[0]} along: {m.title}</button></p>
}
/** To be a family here, if both want it. */
function Kinship({ id, name }: { id: string; name: string }) {
  const f = useFamily(s => s.f), first = name.split(' ')[0]; if (f.mates.some(m => m.id === id)) return <p className="hint">{first} is of your family.</p>; if (f.mates.length > 2) return null
  return <div className="row"><button className="soft" onClick={() => void family({ do: 'ask', to: id }).then(ok => { if (ok) { set({ dialog: null }); toast(`${name} has been asked.`) } })}><Icon n="home" s={17} /> {together_(f) ? `Take ${first} into the family` : `Be a family with ${first}`}</button></div>
}
/** Into the same team, or an over of lane cricket against each other. */
function Rival({ id, name }: { id: string; name: string }) {
  const { team, game } = useContest(), first = name.split(' ')[0], go = async (what: 'mate' | 'match') => { if (await contest({ do: what, to: id })) { set({ dialog: null }); toast(`${name} has been asked.`) } }
  return <div className="row">{!game && <button className="soft" onClick={() => void go('match')}><Icon n="bat" s={17} /> Cricket with {first}</button>}{team && team.mates.length < 8 && !team.mates.some(m => m.id === id) && <button className="soft" onClick={() => void go('mate')}><Icon n="people" s={17} /> Take {first} into {team.name}</button>}</div>
}
export function MateSheet() {
  const id = useNow(s => s.mate), life = useNow(s => s.life), walks = useNow(s => s.along), [n, setN] = useState(''), o = others.get(id), has = usePhone(s => !!s.p?.contacts.some(c => c.id === id)), [busy, setBusy] = useState(false); useEffect(() => { if (!o) set({ dialog: null }) }, [!o]); if (!o) return null
  const name = o.who.name, sum = Math.floor(Number(n)), f = life.firm, hand = async () => { setBusy(true); await give(id, name, sum); setBusy(false); setN('') }, with_ = f?.mates.some(m => m.id === id), asks = f?.boss && !with_ && o.firms.length < FIRMS && f.mates.length < MATES
  return <Sheet title={name}>
    <div className="row wants"><button className={walks === id ? 'main' : 'soft'} onClick={() => { if (walks === id) { leave(); useNow.setState({ along: '' }); set({ dialog: null }) } else along(id) }}><Icon n="walk" s={17} /> {walks === id ? 'Go your own way' : `Go along with ${name.split(' ')[0]}`}</button><button className="soft" onClick={() => { set({ dialog: null }); act('wave') }}><Icon n="wave" s={17} /> Wave</button><button className="soft" onClick={() => { set({ dialog: null }); act('namaste') }}><Icon n="namaste" s={17} /> Namaste</button></div>
    <Invite id={id} name={name} /><Rival id={id} name={name} /><Kinship id={id} name={name} /><p className="hint">Whoever goes along walks behind by themselves, through the same doors and into the same train, bus or rickshaw. In a rickshaw only the one who hired it pays.</p>
    <div className="row"><button className="soft" disabled={has} onClick={() => void dial({ do: 'swap', to: id }).then(ok => { if (ok) { set({ dialog: null }); toast(`${name} has been asked for the number.`) } })}><Icon n="phone" s={17} /> {has ? 'In your phone' : 'Swap numbers'}</button><p className="hint">{has ? 'You can call and pay each other from anywhere.' : 'Then you can call and pay each other from anywhere.'}</p></div>
    <h3>Give money</h3><div className="row sumsof">{SUMS.filter(q => q <= Math.max(200, life.money)).map(q => <button key={q} className="chip" aria-pressed={sum === q} disabled={q > life.money} onClick={() => setN(String(q))}>{rs(q)}</button>)}<input type="number" inputMode="numeric" min={1} max={life.money} step={1} value={n} placeholder="Or another sum" aria-label="Rupees to give" onChange={e => setN(e.target.value)} /></div>
    <div className="row"><button className="main" disabled={busy || !(sum >= 1) || sum > life.money} onClick={() => void hand()}>{sum >= 1 ? `Give ${rs(sum)}` : 'Give'}</button><p className="hint">You have {rs(life.money)}. What you have earned yourself you can give away. It is money of this city only.</p></div>
    <h3>Business</h3>{asks ? <><p>Run {f.name} together: both can serve, empty the till and let it grow, and the takings are shared equally.</p><button className="main" onClick={() => void firm.share(id, name)}><Icon n="shop" s={17} /> Ask {name.split(' ')[0]} to join</button></> : <p>{f && with_ ? `You run ${f.name} together.` : o.firm ? `${name} runs ${o.firm.name}.` : !f ? 'When one of you has a business, you can run it together.' : f.boss ? `${f.name} has four owners already.` : `Only who opened ${f.name} can take somebody in.`}</p>}
    <Pocket id={id} name={name} />
  </Sheet>
}
/** Whoever comes by a friend's link is told of it once the city stands. */
export function useMeeting(open: boolean) { const on = useNow(s => s.on === 'yes'); useEffect(() => { if (open && meet.id) set({ dialog: 'players' }) }, [open]); useEffect(() => { if (on && meet.id) { const id = meet.id; meet.id = ''; window.setTimeout(() => get().walk && void visit(id), 1200) } }, [on]) }
