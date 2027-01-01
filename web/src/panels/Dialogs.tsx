import { choose, lang, LANGS } from '../lingo'
import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { api, connect, get, loadMe, select, set, signed, toast, useStore, world, RANK_NAMES, rankOf, RANKS, split, type Rank } from '../net'
import { Figure } from '../scene/character'
import '../scene/forge'
import { setSound } from '../sound'
import { Go, Icon, Sheet, usd } from './ui'
import { openLight } from '../view'
import { leave } from '../play/now'
import { walk } from './Walk'

export function SignIn() {
  const [name, setName] = useState(''), [password, setPassword] = useState(''), [fresh, setFresh] = useState(true), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true)
    try { const r = await api(fresh ? '/signup' : '/login', 'POST', { name, password }); signed(r); connect(); if (play) { if (get().self) walk(true); else set({ dialog: 'self' }) } else set({ dialog: fresh ? 'add' : null }) } catch (x) { setErr((x as Error).message) }
    setBusy(false)
  }
  const play = useStore(s => s.then) === 'play'; useEffect(() => () => set({ then: '' }), [])
  return <Sheet title={fresh ? 'Join the city' : 'Welcome back'}>
    <form className="form" onSubmit={go}>
      <p>{play ? 'Your character belongs to your account: it opens on every phone and computer, and everybody in the city can see it. One account has one character of its own.' : 'Watching is free and needs no account. You need one to play a character of your own, to add an agent or to speak to it.'}</p>
      <label>Name<input value={name} onChange={e => setName(e.target.value)} autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" title="Letters, numbers and _" required /></label>
      <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete={fresh ? 'new-password' : 'current-password'} minLength={10} maxLength={128} required /><small>{fresh && 'At least 10 characters. There is no email here, so a lost password cannot be reset.'}</small></label>
      {err && <p className="warn" role="alert">{err}</p>}
      <button className="main" disabled={busy}>{busy ? 'One moment…' : fresh ? 'Create account' : 'Sign in'}</button><button type="button" className="quiet" onClick={() => { setFresh(!fresh); setErr('') }}>{fresh ? 'I already have an account' : 'Create a new account'}</button>{play && <button type="button" className="quiet" onClick={() => walk(true)}>Only look around on foot, without a character</button>}
    </form>
  </Sheet>
}
export function Turn({ who }: { who: any }) {
  const fig = useMemo(() => new Figure(who.look, who.gait), [who]), ref = useRef<THREE.Group>(null!), t0 = useRef(performance.now())
  useEffect(() => { t0.current = performance.now(); return () => fig.dispose() }, [fig])
  useFrame((_, dt) => { const t = performance.now() / 1000, age = (performance.now() - t0.current) / 1000; ref.current.rotation.y = Math.sin(t * .55) * .65; const walk = age > 3 && age % 9 > 4.5; fig.update({ kind: walk ? 'walk' : 'look', anim: !walk && age < 1.8 ? 'cheer' : null, speaking: false, mood: 'happy', walked: t * who.gait.speed, speed: walk ? 1 : 0, t, dt: Math.min(dt, .1), phase: who.gait.phase }) })
  return <group ref={ref} position-y={-.76} scale={who.look.height > 1.04 || who.look.hat !== 'none' ? .88 : .96}><primitive object={fig.root} /></group>
}
export function AddAgent() {
  const [name, setName] = useState(''), [sentence, setSentence] = useState(''), [salt, setSalt] = useState(0), [who, setWho] = useState<any>(null), [conns, setConns] = useState<any[]>([]), [pick, setPick] = useState(''), [area, setArea] = useState(''), l = useStore(s => s.layout), [err, setErr] = useState('')
  const me = useStore(s => s.me)!
  useEffect(() => { api('/connections').then(c => { setConns(c); setPick(c[0]?.id ?? '') }).catch(() => {}) }, [])
  const make = async (s: number) => { setErr(''); try { setWho(await api('/agents/preview', 'POST', { name, sentence, salt: s })); setSalt(s) } catch (x) { setErr((x as Error).message) } }
  if (me.agents.length >= me.room) return <Sheet title="Bring someone to Mumbai"><p>You already have {me.room} agents. Send one away to make room for another.</p></Sheet>
  return <Sheet title="Bring someone to Mumbai" wide={!!who}>
    <div className={who ? 'maker two' : 'maker'}>
      {who && <div className="stage"><Canvas shadows camera={{ position: [0, .3, 4.1], fov: 34 }} dpr={[1, 1.75]}><hemisphereLight args={['#e5eef0', '#b08c66', 1.5]} /><directionalLight position={[2.5, 4, 4]} intensity={2.6} color="#ffe6c0" castShadow /><Turn who={who} /><mesh rotation-x={-Math.PI / 2} position-y={-.76} receiveShadow><circleGeometry args={[1.1, 40]} /><meshStandardMaterial color="#d9b98a" /></mesh></Canvas><button className="soft" onClick={() => make((salt + 1) % 1000)}><Icon n="dice" s={17} /> Another look</button></div>}
      <form className="form" onSubmit={e => { e.preventDefault(); make(0) }}>
        <label>Name<input value={name} maxLength={40} minLength={2} required onChange={e => { setName(e.target.value); setWho(null) }} placeholder="Meher Dastur" /></label>
        <label>Who are they, in one sentence?<textarea value={sentence} maxLength={240} minLength={8} required rows={3} onChange={e => { setSentence(e.target.value); setWho(null) }} placeholder="A retired train driver with a big moustache who secretly writes poems." /><small>Mention age, trade, clothes or temper. Everyone in the city can read this.</small></label>
        {!who && <button className="main">Meet them</button>}
        {who && <>
          <label>Dream<input value={who.dream} maxLength={140} onChange={e => setWho({ ...who, dream: e.target.value })} /></label>
          <label>Backstory<textarea rows={2} value={who.backstory} maxLength={300} onChange={e => setWho({ ...who, backstory: e.target.value })} /></label>
          <label>Home<select value={area} onChange={e => setArea(e.target.value)}><option value="">Anywhere with a free room</option>{[...(l?.areas ?? [])].sort((a, b) => b.x - a.x).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          <label>Mind<select value={pick} onChange={e => e.target.value === '+' ? set({ dialog: 'keys' }) : setPick(e.target.value)}><option value="">Free routines, no AI</option>{conns.map(c => <option key={c.id} value={c.id}>{c.label}{c.per_day != null ? `, about ${usd(c.per_day)} per real day` : ''}</option>)}<option value="+">Connect an AI first…</option></select><small>{pick ? 'The calls use your key and stop at your daily limits.' : 'You can connect an AI at any time.'}</small></label>
        </>}
        {err && <p className="warn" role="alert">{err}</p>}
        {who && <Go run={async () => { setErr(''); let r; try { r = await api('/agents', 'POST', { name, sentence, salt, dream: who.dream, backstory: who.backstory, area, connections: pick ? [pick] : [] }) } catch (x) { return setErr((x as Error).message) } await loadMe(); set({ dialog: null }); setTimeout(() => select(r.id), 500); toast(`${name.split(' ')[0]} is stepping out of their new home.`) }}>Open the door</Go>}
      </form>
    </div>
  </Sheet>
}
const EMPTY = { provider: 'openai', model: '', small_model: '', key: '', base_url: '', region: '', price_in: '', price_out: '' }
/** The model of a key: several of the provider in a list, and any other one typed by its name. A provider without a list is typed only. */
function Models({ value, typed, put, list, example, same }: { value: string; typed: boolean; put: (model: string, typed: boolean) => void; list: { id: string; note: string }[]; example?: string; same?: boolean }) {
  if (!list.length) return <input value={value} onChange={e => put(e.target.value, false)} placeholder={same ? 'Same as above' : example} />
  return <><select value={typed ? '*' : value || (same ? '' : example)} onChange={e => e.target.value === '*' ? put('', true) : put(e.target.value, false)}>{same && <option value="">Same as above</option>}{list.map(m => <option key={m.id} value={m.id}>{m.id} ({m.note})</option>)}<option value="*">Another model…</option></select>
    {typed && <input autoFocus aria-label="Name of the model" value={value} onChange={e => put(e.target.value, true)} placeholder="The name as your provider writes it" autoCapitalize="none" spellCheck={false} />}</>
}
export function Keys() {
  const [list, setList] = useState<any[]>([]), [prov, setProv] = useState<any[]>([]), [f, setF] = useState<any>(EMPTY), [res, setRes] = useState<any>(null), [adding, setAdding] = useState(false), me = useStore(s => s.me)!, [lim, setLim] = useState(me.limits)
  const load = () => api('/connections').then(x => { setList(x); if (!x.length) setAdding(true) }); useEffect(() => { load().catch(() => {}); api('/providers').then(setProv); loadMe().catch(() => {}) }, [])
  const P = prov.find(x => x.id === f.provider), up = (k: string) => (e: any) => { setF({ ...f, [k]: e.target.value }); setRes(null) }, free = ['ollama', 'fake'].includes(f.provider), own = ['custom', 'azure'].includes(f.provider)
  const body = () => ({ ...f, typed: undefined, typed2: undefined, model: f.model.trim() || P?.example, small_model: f.small_model.trim(), price_in: f.price_in === '' ? null : +f.price_in, price_out: f.price_out === '' ? null : +f.price_out })
  return <Sheet title="AI keys">
    <p>Each agent thinks with your own key. The city never pays for it, and nobody else can use it. Keys are encrypted on the server and never shown again.</p>
    {list.map(c => <div className="conn" key={c.id}><div><b>{c.label}</b><small>{c.hint && `Key ${c.hint} · `}{c.per_day == null ? 'Price unknown: only call and token limits apply' : `about ${usd(c.per_day)} per agent per real day`}</small></div><Go className="soft" run={async () => { const r = await api(`/connections/${c.id}/test`, 'POST', {}); toast(r.ok ? `It works: “${r.reply}” (${usd(r.cost)})` : r.error) }}>Test</Go><Go className="icon" run={async () => { if (confirm('Delete this key? Agents that use it go back to free routines.')) { await api('/connections/' + c.id, 'DELETE'); await load() } }}><Icon n="trash" s={18} /></Go></div>)}
    {!adding ? <button className="soft" onClick={() => setAdding(true)}><Icon n="plus" s={17} /> Add a key</button> :
      <form className="form card" onSubmit={e => e.preventDefault()} autoComplete="off">
        <label>Provider<select value={f.provider} onChange={e => { setF({ ...EMPTY, provider: e.target.value }); setRes(null) }}>{prov.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        {own && <label>Address<input value={f.base_url} onChange={up('base_url')} placeholder={f.provider === 'azure' ? 'https://name.openai.azure.com' : 'https://example.com/v1'} /></label>}
        {!free && <label>Key<input type="password" autoComplete="off" value={f.key} onChange={up('key')} placeholder={f.provider === 'bedrock' ? 'ACCESS_KEY_ID:SECRET' : 'Paste your key'} />{P?.keys && <small>Get one at {P.keys}</small>}</label>}
        {f.provider === 'bedrock' && <label>Region<input value={f.region} onChange={up('region')} placeholder="us-east-1" /></label>}
        <label>Model<Models value={f.model} typed={!!f.typed} put={(model, typed) => { setF({ ...f, model, typed }); setRes(null) }} list={P?.models ?? []} example={P?.example} /></label>
        {f.provider !== 'fake' && <details><summary>Cheaper model and prices</summary><label>Model for small choices<Models same value={f.small_model} typed={!!f.typed2} put={(small_model, typed2) => { setF({ ...f, small_model, typed2 }); setRes(null) }} list={P?.models ?? []} /></label><div className="pair"><label>$ per million tokens in<input type="number" min={0} step="any" value={f.price_in} onChange={up('price_in')} placeholder="automatic" /></label><label>$ per million out<input type="number" min={0} step="any" value={f.price_out} onChange={up('price_out')} placeholder="automatic" /></label></div></details>}
        {res && <p className={res.ok ? 'good-note' : 'warn'} role="status">{res.ok ? <>“{res.reply}”<br /><small>This test cost {usd(res.cost)}. {res.per_day == null ? 'The price of this model is unknown. Add it above to use a dollar limit.' : `One agent costs about ${usd(res.per_day)} per real day.`}</small></> : res.error}</p>}
        <div className="row"><Go className="soft" disabled={f.typed && !f.model.trim()} run={async () => setRes(await api('/connections/test', 'POST', body()))}>Test</Go><Go run={async () => { await api('/connections', 'POST', body()); setF(EMPTY); setRes(null); setAdding(false); await load(); toast('Saved. Choose it in the Setup tab of your agent.') }} disabled={!res?.ok}>Save</Go></div>
        <small className="hint">Test makes one very small call with your key. Save opens after a test that works.</small>
      </form>}
    <h3>Your limits for each real day</h3>
    <div className="pair three"><label>Calls<input type="number" value={lim.max_calls} min={0} max={5000} onChange={e => setLim({ ...lim, max_calls: +e.target.value })} /></label><label>Tokens<input type="number" value={lim.max_tokens} min={0} step={50000} onChange={e => setLim({ ...lim, max_tokens: +e.target.value })} /></label><label>Dollars<input type="number" value={lim.max_usd} min={0} max={50} step={.1} onChange={e => setLim({ ...lim, max_usd: +e.target.value })} /></label></div>
    <div className="row"><Go className="soft" run={async () => { const r = await api('/me/limits', 'PATCH', lim); set({ me: r.user }); toast('Limits saved.') }}>Save limits</Go><span className="hint">Used today: {me.used.calls} calls, {me.used.tokens.toLocaleString('en')} tokens, {usd(me.used.usd)}</span></div>
  </Sheet>
}
export function PeopleList() {
  useStore(s => s.people); const me = useStore(s => s.me), all = [...world.agents.values()].sort((a, b) => Number(me?.agents.includes(b.id)) - Number(me?.agents.includes(a.id)) || a.name.localeCompare(b.name))
  return <Sheet title={`${all.length} people in the city`}><p>These people are agents: they decide for themselves. The crowd, the cars and the trains around them are scenery.</p><div className="row"><button className="soft" onClick={() => set({ dialog: 'board' })}><Icon n="cup" s={17} /> Leaders, elections and courts</button></div><ul className="list">{all.map(a => <li key={a.id}><button onClick={() => select(a.id)}><i style={{ background: a.look.topColor }} /><span><b>{a.name}{me?.agents.includes(a.id) && <em>yours</em>}</b><small>{a.act.label}</small></span></button></li>)}</ul></Sheet>
}
const SAYS: Record<Rank, string> = { ultra: 'for a weak or busy PC', low: 'light', medium: 'glow, more people', high: 'soft shadows, mirrors', max: 'only for a strong PC' }
export function Settings() {
  const { quality, level, trim, sound, me, self } = useStore(), [talk, setTalk] = useState(lang)
  return <Sheet title="Settings">
    <h3>Picture quality</h3><div className="modes six">{(['auto', ...RANKS] as const).map(q => <button key={q} aria-pressed={quality === q} onClick={() => { localStorage.setItem('quality', q); set(q === 'auto' ? { quality: q, trim: Math.min(0, trim) as 0 | -1 } : { quality: q, ...split(q) }) }}><b>{q === 'auto' ? 'Auto' : RANK_NAMES[q]}</b><small>{q === 'auto' ? `now ${RANK_NAMES[rankOf({ level, trim })].toLowerCase()}` : SAYS[q]}</small></button>)}</div>
    <div className="row"><button className="soft" onClick={openLight}><Icon n="pin" s={17} /> Light version without 3D</button></div>
    <h3>Sound</h3><label className="pick"><input type="checkbox" checked={sound} onChange={e => { setSound(e.target.checked); set({ sound: e.target.checked }) }} /><span>Engines, horns, trains, station announcements, people, animals and weather, heard from where they are</span></label>
    <h3>What the people speak</h3><div className="modes three">{LANGS.map(([k, name]) => <button key={k} lang={k} aria-pressed={talk === k} onClick={() => { setTalk(k); void choose(k) }}><b>{name}</b></button>)}</div><p className="hint">For what they say in the street. People with an AI of their own speak as their AI writes.</p>
    <h3>The city</h3><div className="row"><button className="soft" onClick={() => set({ dialog: 'paper' })}><Icon n="news" s={17} /> The morning paper</button><button className="soft" onClick={() => set({ dialog: 'inside' })}><Icon n="door" s={17} /> Places you can step into</button><button className="soft" onClick={() => set({ dialog: 'rules' })}><Icon n="rules" s={17} /> City rules</button><button className="soft" onClick={() => set({ dialog: 'about' })}><Icon n="eye" s={17} /> About the map</button></div>
    <h3>Your character</h3><div className="row"><button className="soft" onClick={() => set(me ? { dialog: 'self' } : { dialog: 'signin', then: 'play' })}><Icon n="shirt" s={17} /> {self ? `Change ${self.name || 'your character'}` : 'Make your character'}</button></div>
    <h3>Moving around</h3><p className="keys"><b>Drag</b> to move, <b>right-drag</b> or <b>Shift + drag</b> to turn, <b>scroll</b> to zoom. <b>W A S D</b> to fly, <b>Q E</b> for down and up. On a phone: one finger moves, two fingers turn and zoom. The walking figure sets you down on the street as your own character: then <b>W A S D</b> walks, <b>Shift</b> runs, <b>Space</b> jumps, <b>V</b> changes between seeing yourself and looking through your own eyes, <b>1</b> to <b>6</b> wave, greet, dance, cheer, sit down and take out the phone, and doors open when you walk against them.</p>
    {me && <><h3>Account</h3><div className="row"><button className="soft" onClick={() => set({ dialog: 'keys' })}><Icon n="key" s={17} /> AI keys and limits</button><Go className="soft" run={async () => { if (get().walk) walk(false); await leave(); await api('/logout', 'POST', {}); signed({ user: null }); set({ dialog: null }); connect() }}>Sign out</Go></div>
      <Go className="bad" run={async () => { if (confirm('Delete your account, your character, your keys and your agents? This cannot be undone.')) { if (get().walk) walk(false); await api('/me', 'DELETE'); signed({ user: null }); set({ dialog: null, sel: null }); connect() } }}>Delete my account</Go></>}
  </Sheet>
}
export const openAdd = () => set({ dialog: get().me ? 'add' : 'signin' })
