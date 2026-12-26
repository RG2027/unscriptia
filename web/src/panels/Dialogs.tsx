import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { api, connect, get, loadMe, select, set, toast, useStore, world } from '../net'
import { Figure } from '../scene/character'
import { setSound } from '../sound'
import { Go, Icon, Sheet, usd } from './ui'

export function SignIn() {
  const [name, setName] = useState(''), [password, setPassword] = useState(''), [fresh, setFresh] = useState(true), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true)
    try { const r = await api(fresh ? '/signup' : '/login', 'POST', { name, password }); set({ me: r.user, dialog: fresh ? 'add' : null }); connect() } catch (x) { setErr((x as Error).message) }
    setBusy(false)
  }
  return <Sheet title={fresh ? 'Join the city' : 'Welcome back'}>
    <form className="form" onSubmit={go}>
      <p>Watching is free and needs no account. You need one to add an agent or speak to it.</p>
      <label>Name<input value={name} onChange={e => setName(e.target.value)} autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" title="Letters, numbers and _" required /></label>
      <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete={fresh ? 'new-password' : 'current-password'} minLength={10} maxLength={128} required /><small>{fresh && 'At least 10 characters. There is no email here, so a lost password cannot be reset.'}</small></label>
      {err && <p className="warn" role="alert">{err}</p>}
      <button className="main" disabled={busy}>{busy ? 'One moment…' : fresh ? 'Create account' : 'Sign in'}</button><button type="button" className="quiet" onClick={() => { setFresh(!fresh); setErr('') }}>{fresh ? 'I already have an account' : 'Create a new account'}</button>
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
  const [name, setName] = useState(''), [sentence, setSentence] = useState(''), [salt, setSalt] = useState(0), [who, setWho] = useState<any>(null), [conns, setConns] = useState<any[]>([]), [pick, setPick] = useState(''), [err, setErr] = useState('')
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
          <label>Mind<select value={pick} onChange={e => e.target.value === '+' ? set({ dialog: 'keys' }) : setPick(e.target.value)}><option value="">Free routines, no AI</option>{conns.map(c => <option key={c.id} value={c.id}>{c.label}{c.per_day != null ? `, about ${usd(c.per_day)} per real day` : ''}</option>)}<option value="+">Connect an AI first…</option></select><small>{pick ? 'The calls use your key and stop at your daily limits.' : 'You can connect an AI at any time.'}</small></label>
        </>}
        {err && <p className="warn" role="alert">{err}</p>}
        {who && <Go run={async () => { setErr(''); let r; try { r = await api('/agents', 'POST', { name, sentence, salt, dream: who.dream, backstory: who.backstory, connections: pick ? [pick] : [] }) } catch (x) { return setErr((x as Error).message) } await loadMe(); set({ dialog: null }); setTimeout(() => select(r.id), 500); toast(`${name.split(' ')[0]} is stepping out of their new home.`) }}>Open the door</Go>}
      </form>
    </div>
  </Sheet>
}
const EMPTY = { provider: 'openai', model: '', small_model: '', key: '', base_url: '', region: '', price_in: '', price_out: '' }
export function Keys() {
  const [list, setList] = useState<any[]>([]), [prov, setProv] = useState<any[]>([]), [f, setF] = useState<any>(EMPTY), [res, setRes] = useState<any>(null), [adding, setAdding] = useState(false), me = useStore(s => s.me)!, [lim, setLim] = useState(me.limits)
  const load = () => api('/connections').then(x => { setList(x); if (!x.length) setAdding(true) }); useEffect(() => { load().catch(() => {}); api('/providers').then(setProv); loadMe().catch(() => {}) }, [])
  const P = prov.find(x => x.id === f.provider), up = (k: string) => (e: any) => { setF({ ...f, [k]: e.target.value }); setRes(null) }, free = ['ollama', 'fake'].includes(f.provider), own = ['custom', 'azure'].includes(f.provider)
  const body = () => ({ ...f, model: f.model || P?.example, price_in: f.price_in === '' ? null : +f.price_in, price_out: f.price_out === '' ? null : +f.price_out })
  return <Sheet title="AI keys">
    <p>Each agent thinks with your own key. The city never pays for it, and nobody else can use it. Keys are encrypted on the server and never shown again.</p>
    {list.map(c => <div className="conn" key={c.id}><div><b>{c.label}</b><small>{c.hint && `Key ${c.hint} · `}{c.per_day == null ? 'Price unknown: only call and token limits apply' : `about ${usd(c.per_day)} per agent per real day`}</small></div><Go className="soft" run={async () => { const r = await api(`/connections/${c.id}/test`, 'POST', {}); toast(r.ok ? `It works: “${r.reply}” (${usd(r.cost)})` : r.error) }}>Test</Go><Go className="icon" run={async () => { if (confirm('Delete this key? Agents that use it go back to free routines.')) { await api('/connections/' + c.id, 'DELETE'); await load() } }}><Icon n="trash" s={18} /></Go></div>)}
    {!adding ? <button className="soft" onClick={() => setAdding(true)}><Icon n="plus" s={17} /> Add a key</button> :
      <form className="form card" onSubmit={e => e.preventDefault()} autoComplete="off">
        <label>Provider<select value={f.provider} onChange={e => { setF({ ...EMPTY, provider: e.target.value }); setRes(null) }}>{prov.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        {own && <label>Address<input value={f.base_url} onChange={up('base_url')} placeholder={f.provider === 'azure' ? 'https://name.openai.azure.com' : 'https://example.com/v1'} /></label>}
        {!free && <label>Key<input type="password" autoComplete="off" value={f.key} onChange={up('key')} placeholder={f.provider === 'bedrock' ? 'ACCESS_KEY_ID:SECRET' : 'Paste your key'} />{P?.keys && <small>Get one at {P.keys}</small>}</label>}
        {f.provider === 'bedrock' && <label>Region<input value={f.region} onChange={up('region')} placeholder="us-east-1" /></label>}
        <label>Model<input value={f.model} onChange={up('model')} placeholder={P?.example} /></label>
        {f.provider !== 'fake' && <details><summary>Cheaper model and prices</summary><label>Model for small choices<input value={f.small_model} onChange={up('small_model')} placeholder="Same as above" /></label><div className="pair"><label>$ per million tokens in<input type="number" min={0} step="any" value={f.price_in} onChange={up('price_in')} placeholder="automatic" /></label><label>$ per million out<input type="number" min={0} step="any" value={f.price_out} onChange={up('price_out')} placeholder="automatic" /></label></div></details>}
        {res && <p className={res.ok ? 'good-note' : 'warn'} role="status">{res.ok ? <>“{res.reply}”<br /><small>This test cost {usd(res.cost)}. {res.per_day == null ? 'The price of this model is unknown. Add it above to use a dollar limit.' : `One agent costs about ${usd(res.per_day)} per real day.`}</small></> : res.error}</p>}
        <div className="row"><Go className="soft" run={async () => setRes(await api('/connections/test', 'POST', body()))}>Test</Go><Go run={async () => { await api('/connections', 'POST', body()); setF(EMPTY); setRes(null); setAdding(false); await load(); toast('Saved. Choose it in the Setup tab of your agent.') }} disabled={!res?.ok}>Save</Go></div>
        <small className="hint">Test makes one very small call with your key. Save opens after a test that works.</small>
      </form>}
    <h3>Your limits for each real day</h3>
    <div className="pair three"><label>Calls<input type="number" value={lim.max_calls} min={0} max={5000} onChange={e => setLim({ ...lim, max_calls: +e.target.value })} /></label><label>Tokens<input type="number" value={lim.max_tokens} min={0} step={50000} onChange={e => setLim({ ...lim, max_tokens: +e.target.value })} /></label><label>Dollars<input type="number" value={lim.max_usd} min={0} max={50} step={.1} onChange={e => setLim({ ...lim, max_usd: +e.target.value })} /></label></div>
    <div className="row"><Go className="soft" run={async () => { const r = await api('/me/limits', 'PATCH', lim); set({ me: r.user }); toast('Limits saved.') }}>Save limits</Go><span className="hint">Used today: {me.used.calls} calls, {me.used.tokens.toLocaleString('en')} tokens, {usd(me.used.usd)}</span></div>
  </Sheet>
}
export function PeopleList() {
  useStore(s => s.people); const me = useStore(s => s.me), all = [...world.agents.values()].sort((a, b) => Number(me?.agents.includes(b.id)) - Number(me?.agents.includes(a.id)) || a.name.localeCompare(b.name))
  return <Sheet title={`${all.length} people in the city`}><p>These people are agents: they decide for themselves. The crowd, the cars and the trains around them are scenery.</p><ul className="list">{all.map(a => <li key={a.id}><button onClick={() => select(a.id)}><i style={{ background: a.look.topColor }} /><span><b>{a.name}{me?.agents.includes(a.id) && <em>yours</em>}</b><small>{a.act.label}</small></span></button></li>)}</ul></Sheet>
}
export function Settings() {
  const { quality, level, sound, me } = useStore()
  return <Sheet title="Settings">
    <h3>Picture quality</h3><div className="modes four">{(['auto', 'low', 'medium', 'high'] as const).map(q => <button key={q} aria-pressed={quality === q} onClick={() => { localStorage.setItem('quality', q); set({ quality: q, level: q === 'auto' ? level : q }) }}><b>{q[0].toUpperCase() + q.slice(1)}</b>{q === 'auto' && <small>now {level}</small>}</button>)}</div>
    <h3>Sound</h3><label className="pick"><input type="checkbox" checked={sound} onChange={e => { setSound(e.target.checked); set({ sound: e.target.checked }) }} /><span>Streets, trains, birds, water and rain</span></label>
    <h3>Moving around</h3><p className="keys"><b>Drag</b> to move, <b>right-drag</b> or <b>Shift + drag</b> to turn, <b>scroll</b> to zoom. <b>W A S D</b> to fly, <b>Q E</b> for down and up. On a phone: one finger moves, two fingers turn and zoom.</p>
    {me && <><h3>Account</h3><div className="row"><button className="soft" onClick={() => set({ dialog: 'keys' })}><Icon n="key" s={17} /> AI keys and limits</button>{me.admin && <button className="soft" onClick={() => set({ dialog: 'admin' })}><Icon n="shield" s={17} /> Admin</button>}<Go className="soft" run={async () => { await api('/logout', 'POST', {}); set({ me: null, dialog: null }) }}>Sign out</Go></div>
      <Go className="bad" run={async () => { if (confirm('Delete your account, your keys and your agents? This cannot be undone.')) { await api('/me', 'DELETE'); set({ me: null, dialog: null, sel: null }) } }}>Delete my account</Go></>}
  </Sheet>
}
export function Admin() {
  const [d, setD] = useState<any>(null), load = () => api('/admin').then(setD); useEffect(() => { load().catch(e => toast(e.message)) }, [])
  const act = (action: string, target = '') => async () => { if (['remove', 'ban', 'remove_thing'].includes(action) && !confirm('This cannot be undone. Continue?')) return; await api('/admin', 'POST', { action, target }); await load() }
  return <Sheet title="Admin" wide>{d && <>
    <div className="row"><Go className={d.paused ? 'main' : 'bad'} run={act(d.paused ? 'resume' : 'pause')}>{d.paused ? 'Resume the city' : 'Pause the city'}</Go><span className="hint">{d.viewers} watching, {d.users} accounts, {d.world.calls} AI calls today</span></div>
    <h3>Reports</h3>{d.reports.length ? d.reports.map((r: any) => <div className="conn" key={r.id}><div><b>{r.name}</b><small>“{r.reason}”</small>{r.lines.map((l: string, i: number) => <small key={i}>said: {l}</small>)}</div><Go className="soft" run={act('hide', r.agent)}>Hide</Go><Go className="bad" run={act('ban', r.agent)}>Ban owner</Go><Go className="soft" run={act('close_report', String(r.id))}>Done</Go></div>) : <p className="hint">No open reports.</p>}
    <h3>People</h3>{d.agents.map((a: any) => <div className="conn" key={a.id}><div><b>{a.name}</b><small>{a.hidden ? 'hidden' : a.resident ? 'resident' : 'visible'}</small></div><Go className="soft" run={act(a.hidden ? 'show' : 'hide', a.id)}>{a.hidden ? 'Show' : 'Hide'}</Go>{!a.resident && <Go className="bad" run={act('remove', a.id)}>Remove</Go>}</div>)}
    <h3>Things</h3>{d.things.map((x: any) => <div className="conn" key={x.id}><div><b>{x.name}</b><small>by {x.maker}</small></div><Go className="bad" run={act('remove_thing', x.id)}>Remove</Go></div>)}
  </>}</Sheet>
}
export const openAdd = () => set({ dialog: get().me ? 'add' : 'signin' })
