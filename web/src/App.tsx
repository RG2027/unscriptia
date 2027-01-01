import { lazy, Suspense, useEffect, useState } from 'react'
import { start } from './camera/director'
import { leave, still } from './arrive'
import { aim, flyPlace } from './camera/Rig'
import { recordClip } from './clip'
import { begin, clockText, get, now, rewind, set, townMinutes, useStore, world } from './net'
import { Air } from './panels/Air'
import { AgentPanel } from './panels/AgentPanel'
import { Board } from './panels/Board'
import { Paper, PaperLine } from './panels/Paper'
import { About, LineMap, Rules, Stops } from './panels/City'
import { busy, useFind } from './find/state'
import { Find, Seek } from './panels/Find'
import { Events, WhatsOn } from './panels/Events'
import { Mine } from './panels/Mine'
import { Director } from './panels/Director'
import { AddAgent, Keys, openAdd, PeopleList, Settings, SignIn } from './panels/Dialogs'
import { Courses, LifeBar, LifeSheet } from './panels/Life'
import { CourtSheet, JailSheet } from './panels/Law'
import { ContestSheet, CricketSheet } from './panels/Contest'
import { EconomySheet } from './panels/Economy'
import { FamilySheet } from './panels/Family'
import { MayorSheet } from './panels/Fame'
import { SharesSheet } from './panels/Shares'
import { MissionSheet } from './panels/Mission'
import { PhoneSheet } from './panels/Phone'
import { HomeShop, VehicleShop, WearShop } from './panels/Shop'
import { ExamSheet } from './panels/Exam'
import { FirmSheet, Houses } from './panels/Firm'
import { Doorway, Places, visit } from './panels/Inside'
import { Replay } from './panels/Replay'
import { Story } from './panels/Story'
import { Play } from './panels/Play'
import { play, Walk, walk } from './panels/Walk'
import { BankSheet, MachineSheet } from './panels/Bank'
import { HireSheet } from './panels/Drive'
import { CardSheet } from './panels/Card'
import { FolkSheet } from './panels/Folk'
import { MateSheet, Players, useMeeting } from './panels/Mates'
import { Icon, Made } from './panels/ui'
import { Needs3d } from './panels/No3d'
import { Scene } from './scene/Scene'
import { setSound } from './sound'
import { openLight } from './view'

const eye = (): [number, number] => [aim.x, aim.z]
/** Only at unscriptia.com/?speed */
const Speed = /[?&]speed\b/.test(location.search) ? lazy(() => import('./panels/Speed').then(o => ({ default: o.Speed }))) : null
function Clock() {
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(t) }, [])
  const c = clockText(townMinutes())
  return <span title={`Day ${c.day} of the city`}>{c.name}, {c.time}<em className="nth"> · Day {c.day}</em><Air /></span>
}
function News() {
  const news = useStore(s => s.news).slice(-3)
  return <ol className="news" aria-label="City news"><PaperLine /><WhatsOn />{news.map((n, i) => <li key={n.t + n.text} style={{ opacity: [.5, .75, 1][i + 3 - news.length] }}><button disabled={!n.agent || !world.agents.has(n.agent)} title="Watch this moment" onClick={() => rewind(n.agent, n.t)}>{n.text}</button></li>)}</ol>
}
export function App() { return <Needs3d><City /></Needs3d> }
function City() {
  const [late, setLate] = useState(false); useEffect(() => { const t0 = performance.now(), i = setInterval(() => { const t = performance.now() - t0; if (t > 12000 && still() > 5000 || t > 45000) setLate(true) }, 1000); return () => clearInterval(i) }, []) // never hide a city that has trouble with one street, but let a slow line bring what it is bringing
  const cuts = useStore(s => s.cuts), { ready, status, story, sel, dialog, replay, director, me, viewers, paused, toast, sound, recording, slow, room, aboard, walk: afoot, follow } = useStore(); useStore(s => s.people); const find = useFind(s => s.open)
  useEffect(() => { begin() }, [])
  const open = ready || late || status === 'lost' || status === 'full'; useEffect(() => { if (open) leave() }, [open]); useMeeting(ready)
  // Nobody has touched anything for a while: the Director takes over, like a window on the city.
  useEffect(() => {
    let last = performance.now(); const touch = () => { last = performance.now() }, on = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']; on.forEach(e => addEventListener(e, touch, { passive: true }))
    const i = setInterval(() => { const s = get(); if (busy() || s.sel || s.dialog || s.story || s.replay || s.recording || s.aboard || s.walk || s.status !== 'live' || document.hidden) touch(); else if (performance.now() - last > 90000) { touch(); start() } }, 3000)
    return () => { clearInterval(i); on.forEach(e => removeEventListener(e, touch)) }
  }, [])
  return <>
    <div className="world"><Scene /></div>
    <div className={'hud' + (find && !sel && !replay && !director ? ' finding ' + find : '')}>
      <div className={sel && !replay && !director ? 'brand hush' : 'brand'}><h1>Unscriptia</h1><p>{status === 'live' && <><Clock /><span className="watch"><Icon n="eye" s={14} /> {viewers}</span></>}</p></div>
      {!replay && !director && <><div className="tools">
        {me && <button className="icon" aria-label="Let the Director show you the city" title="Let the Director show you the city" onClick={start}><Icon n="film" /></button>}
        <button className="icon" aria-label="Watch the last seconds again" title="Watch the last seconds again" onClick={() => rewind(sel ?? undefined, now() - 14)}><Icon n="again" /></button>
        <button className="icon" aria-label="People in the city" title="People in the city" onClick={() => set({ dialog: 'people' })}><Icon n="people" /></button>
        <button className="icon roomy" aria-label="News, leaders, elections and courts" title="News, leaders, elections and courts" onClick={() => set({ dialog: 'board' })}><Icon n="cup" /></button>
        <button className="icon roomy" aria-label="The morning paper" title="The morning paper" onClick={() => set({ dialog: 'paper' })}><Icon n="news" /></button>
        <button className="icon roomy" aria-label="Places you can step into" title="Places you can step into" onClick={() => set({ dialog: 'inside' })}><Icon n="door" /></button>
        <button className="icon roomy" aria-label={afoot ? 'Stop walking' : 'Play in the city as your own character'} title={afoot ? 'Stop walking' : 'Play in the city as your own character'} aria-pressed={afoot} onClick={() => afoot ? walk(false) : play()}><Icon n="walk" /></button>
        <button className="icon" aria-label={sound ? 'Turn sound off' : 'Turn sound on'} title="Sound" aria-pressed={sound} onClick={() => { setSound(!sound); set({ sound: !sound }) }}><Icon n={sound ? 'sound' : 'mute'} /></button>
        <button className={'icon' + (recording ? ' rec' : '')} aria-label="Record a 10 second clip" title="Record a 10 second clip" onClick={() => recordClip()}><Icon n="clip" /></button>
        <button className="icon" aria-label="Settings" title="Settings" onClick={() => set({ dialog: 'settings' })}><Icon n="gear" /></button>
        {!me && <button className="soft sign" onClick={() => set({ dialog: 'signin' })}>Sign in</button>}
      </div>
      <Seek /><Mine /><News /><Stops away={!!sel} /><button className="credit" onClick={() => set({ dialog: 'about' })}>© OpenStreetMap contributors</button><Made />
      {sel && !follow && !room && !aboard && <button className="main again" onClick={() => set({ follow: true })}><Icon n="target" s={18} /> Follow {world.agents.get(sel)?.name.split(' ')[0]}</button>}
      <Doorway /><Walk /><LifeBar />{!room && !aboard && !afoot && <div className={'dock' + (sel ? ' away' : '')}>
        {(!me || me.agents.length < me.room) && <button className="main" onClick={openAdd}><Icon n="plus" s={18} /> Bring someone to Mumbai</button>}
        {!me && <button className="soft show" onClick={start}>Show me around</button>}
        <button className="soft show roomy" onClick={play}><Icon n="walk" s={18} /> Play in the city</button>
      </div>}</>}
      {paused && <p className="banner">The city is paused by an admin.</p>}
      {slow && !paused && <p className="banner ask" role="status">This device draws the 3D city slowly. <button className="main" onClick={openLight}>Open the light version</button> <button className="soft" onClick={() => set({ slow: false })}>Stay here</button></p>}
      {status === 'lost' && <p className="banner">Lost the city for a moment. Reconnecting…</p>}{status === 'full' && <p className="banner">The city is full of visitors. Trying again soon…</p>}
    </div>
    {!replay && !director && <Events seat={visit} go={flyPlace} at={eye} />}{sel && !replay && !director && <AgentPanel id={sel} />}{!sel && !replay && !director && <Find />}{director && !replay && <><Director d={director} /><div className="cut long" key={'shot' + director.n} /></>}{replay && <Replay r={replay} key={replay.at + replay.who} />}{cuts > 0 && !director && !replay && <div className="cut" key={'go' + cuts} />}{replay && <div className="cut" key={'cut' + replay.at} />}
    {dialog === 'signin' && <SignIn />}{dialog === 'add' && me && <AddAgent />}{dialog === 'keys' && me && <Keys />}{dialog === 'self' && <Play />}{dialog === 'life' && <LifeSheet />}{dialog === 'learn' && <Courses />}{dialog === 'firm' && <FirmSheet />}{dialog === 'houses' && <Houses />}{dialog === 'vehicles' && <VehicleShop />}{dialog === 'wear' && <WearShop />}{dialog === 'buy' && <HomeShop />}{dialog === 'phone' && <PhoneSheet />}{dialog === 'mission' && <MissionSheet />}{dialog === 'court' && <CourtSheet />}{dialog === 'jail' && <JailSheet />}{dialog === 'contest' && <ContestSheet />}{dialog === 'cricket' && <CricketSheet />}{dialog === 'shares' && <SharesSheet />}{dialog === 'mayor' && <MayorSheet />}{dialog === 'family' && <FamilySheet />}{dialog === 'prices' && <EconomySheet />}{dialog === 'exam' && <ExamSheet />}{dialog === 'players' && <Players />}{dialog === 'mate' && <MateSheet />}{dialog === 'folk' && <FolkSheet />}{dialog === 'card' && <CardSheet />}{dialog === 'bank' && <BankSheet />}{dialog === 'atm' && <MachineSheet />}{dialog === 'hire' && <HireSheet />}{dialog === 'people' && <PeopleList />}{dialog === 'settings' && <Settings />}{dialog === 'line' && <LineMap />}{dialog === 'rules' && <Rules />}{dialog === 'about' && <About />}{dialog === 'inside' && <Places />}{dialog === 'board' && <Board />}{dialog === 'paper' && <Paper go={flyPlace} />}
    {story && <Story id={story} />}{Speed && <Suspense><Speed /></Suspense>}
    <div className={'toast' + (toast ? ' on' : '')} role="status">{toast}</div>
  </>
}
