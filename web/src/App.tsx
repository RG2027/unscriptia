import { useEffect, useState } from 'react'
import { start } from './camera/director'
import { flyTo } from './camera/Rig'
import { recordClip } from './clip'
import { begin, get, now, rewind, select, set, townMinutes, useStore, world } from './net'
import { AgentPanel } from './panels/AgentPanel'
import { Director } from './panels/Director'
import { AddAgent, Admin, Keys, openAdd, PeopleList, Settings, SignIn } from './panels/Dialogs'
import { Replay } from './panels/Replay'
import { Story } from './panels/Story'
import { Icon } from './panels/ui'
import { Scene } from './scene/Scene'
import { setSound } from './sound'

function Clock() {
  const [, tick] = useState(0), weather = useStore(s => s.weather); useEffect(() => { const t = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(t) }, [])
  const m = Math.floor(townMinutes())
  return <span>Day {Math.floor(m / 1440) + 1}, {String(Math.floor(m / 60) % 24).padStart(2, '0')}:{String(m % 60).padStart(2, '0')}<i> · {weather === 'clear' ? 'clear sky' : weather === 'rain' ? 'raining' : 'cloudy'}</i></span>
}
function News() {
  const news = useStore(s => s.news).slice(-3)
  return <ol className="news" aria-label="City news">{news.map((n, i) => <li key={n.t + n.text} style={{ opacity: [.5, .75, 1][i + 3 - news.length] }}><button disabled={!n.agent || !world.agents.has(n.agent)} title="Watch this moment" onClick={() => rewind(n.agent, n.t)}>{n.text}</button></li>)}</ol>
}
/** The stations of the line, from south to north. Choosing one flies the camera there. */
function Line({ away }: { away: boolean }) {
  const l = useStore(s => s.layout), here = useStore(s => s.here); if (!l) return null
  return <nav className={'line' + (away ? ' away' : '')} aria-label="Parts of the city">{[...l.areas].sort((a, b) => b.x - a.x).map(a => <button key={a.id} aria-current={a.id === here ? 'location' : undefined} onClick={() => flyTo(a.id, a.x)}><i />{a.platform.name}</button>)}</nav>
}
export function App() {
  const [late, setLate] = useState(false); useEffect(() => { const i = setTimeout(() => setLate(true), 12000); return () => clearTimeout(i) }, []) // never hide a city that has trouble with one street
  const { ready, status, story, sel, dialog, replay, director, me, viewers, paused, toast, sound, recording } = useStore(); useStore(s => s.people)
  useEffect(() => { begin() }, [])
  // Nobody has touched anything for a while: the Director takes over, like a window on the city.
  useEffect(() => {
    let last = performance.now(); const touch = () => { last = performance.now() }, on = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']; on.forEach(e => addEventListener(e, touch, { passive: true }))
    const i = setInterval(() => { const s = get(); if (s.sel || s.dialog || s.story || s.replay || s.recording || s.status !== 'live' || document.hidden) touch(); else if (performance.now() - last > 90000) { touch(); start() } }, 3000)
    return () => { clearInterval(i); on.forEach(e => removeEventListener(e, touch)) }
  }, [])
  return <>
    <div className="world"><Scene /></div>
    <div className="hud">
      <div className={sel && !replay && !director ? 'brand hush' : 'brand'}><h1>Unscriptia</h1><p>{status === 'live' && <><Clock /><span className="watch"><Icon n="eye" s={14} /> {viewers}</span></>}</p></div>
      {!replay && !director && <><div className="tools">
        {me && <button className="icon" aria-label="Let the Director show you the city" title="Let the Director show you the city" onClick={start}><Icon n="film" /></button>}
        <button className="icon" aria-label="Watch the last seconds again" title="Watch the last seconds again" onClick={() => rewind(sel ?? undefined, now() - 14)}><Icon n="again" /></button>
        <button className="icon" aria-label="People in the city" title="People in the city" onClick={() => set({ dialog: 'people' })}><Icon n="people" /></button>
        <button className="icon" aria-label={sound ? 'Turn sound off' : 'Turn sound on'} title="Sound" aria-pressed={sound} onClick={() => { setSound(!sound); set({ sound: !sound }) }}><Icon n={sound ? 'sound' : 'mute'} /></button>
        <button className={'icon' + (recording ? ' rec' : '')} aria-label="Record a 10 second clip" title="Record a 10 second clip" onClick={() => recordClip()}><Icon n="clip" /></button>
        <button className="icon" aria-label="Settings" title="Settings" onClick={() => set({ dialog: 'settings' })}><Icon n="gear" /></button>
        {!me && <button className="soft sign" onClick={() => set({ dialog: 'signin' })}>Sign in</button>}
      </div>
      <News /><Line away={!!sel} />
      <div className={'dock' + (sel ? ' away' : '')}>
        {me?.agents.map(id => { const a = world.agents.get(id); return a && <button key={id} className="mine" aria-pressed={sel === id} onClick={() => select(id)}><i style={{ background: a.look.topColor }} />{a.name.split(' ')[0]}</button> })}
        {(!me || me.agents.length < me.room) && <button className="main" onClick={openAdd}><Icon n="plus" s={18} /> Bring someone to Mumbai</button>}
        {!me && <button className="soft show" onClick={start}>Show me around</button>}
      </div></>}
      {paused && <p className="banner">The city is paused by an admin.</p>}
      {status === 'lost' && <p className="banner">Lost the city for a moment. Reconnecting…</p>}{status === 'full' && <p className="banner">The city is full of visitors. Trying again soon…</p>}
    </div>
    <div className={'loading' + (ready || late || status === 'lost' || status === 'full' ? ' gone' : '')}><h1>Unscriptia</h1><p>A living Mumbai where nobody writes the script.</p></div>
    {sel && !replay && !director && <AgentPanel id={sel} />}{director && !replay && <><Director d={director} /><div className="cut long" key={'shot' + director.n} /></>}{replay && <Replay r={replay} key={replay.at + replay.who} />}{replay && <div className="cut" key={'cut' + replay.at} />}
    {dialog === 'signin' && <SignIn />}{dialog === 'add' && me && <AddAgent />}{dialog === 'keys' && me && <Keys />}{dialog === 'people' && <PeopleList />}{dialog === 'settings' && <Settings />}{dialog === 'admin' && me?.admin && <Admin />}
    {story && <Story id={story} />}
    <div className={'toast' + (toast ? ' on' : '')} role="status">{toast}</div>
  </>
}
