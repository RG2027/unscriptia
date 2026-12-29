import { useEffect, useMemo, useRef, useState } from 'react'
import { SIGHTS } from '../camera/director'
import { areaAt, begin, clockText, live, select, set, spotOf, townMinutes, useStore, world, type Area, type Layout } from '../net'
import { About } from '../panels/About'
import { Air } from '../panels/Air'
import { AgentPanel } from '../panels/AgentPanel'
import { Board } from '../panels/Board'
import { Paper, PaperLine } from '../panels/Paper'
import { Events, WhatsOn } from '../panels/Events'
import { SWITCH_ON } from '../panels/No3d'
import { Icon, Sheet } from '../panels/ui'
import { LINE } from '../scene/tracks'
import { open3d, works } from '../view'
import { dark, FlatMap, stats, view } from './map'
import { state as tiles } from './tiles'
import './light.css'

// The light version: the same living city as a flat map, for devices that cannot draw it in 3D. Nothing here may load three.js.
function Clock({ night }: { night: (on: boolean) => void }) {
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => { tick(n => n + 1); night(dark() > .5) }, 1000); night(dark() > .5); return () => clearInterval(t) }, [])
  const c = clockText(townMinutes())
  return <span title={`Day ${c.day} of the city`}>{c.name}, {c.time}<em className="nth"> · Day {c.day}</em><Air /></span>
}
function News() {
  const news = useStore(s => s.news).slice(-3)
  return <ol className="news" aria-label="City news"><PaperLine /><WhatsOn />{news.map((n, i) => <li key={n.t + n.text} style={{ opacity: [.6, .8, 1][i + 3 - news.length] }}><button disabled={!n.agent || !world.agents.has(n.agent)} title="Go to this person" onClick={() => select(n.agent!)}>{n.text}</button></li>)}</ol>
}
function People() {
  const l = useStore(s => s.layout), me = useStore(s => s.me), [word, setWord] = useState(''), [, tick] = useState(0); useStore(s => s.people); useEffect(() => { const t = setInterval(() => tick(n => n + 1), 2000); return () => clearInterval(t) }, [])
  const mine = (id: string) => !!me?.agents.includes(id), all = [...world.agents.values()], list = all.filter(a => a.name.toLowerCase().includes(word.trim().toLowerCase())).sort((a, b) => Number(mine(b.id)) - Number(mine(a.id)) || Number(a.act.kind === 'sleep') - Number(b.act.kind === 'sleep') || a.name.localeCompare(b.name))
  return <Sheet title={`${all.length} people in the city`}><p>They decide for themselves what to do. Tap somebody to go there.</p><input className="pickname" value={word} onChange={e => setWord(e.target.value)} placeholder="Find a name" aria-label="Find a name" /><div className="row"><button className="soft" onClick={() => set({ dialog: 'board' })}><Icon n="cup" s={17} /> Leaders, elections and courts</button></div>
    <ul className="list">{list.map(a => <li key={a.id}><button onClick={() => select(a.id)}><i style={{ background: a.look.topColor }} /><span><b>{a.name}{mine(a.id) && <em>yours</em>}</b><small>{a.act.label}{l && `, ${areaAt(l, ...spotOf(a)).name}`}</small></span></button></li>)}</ul></Sheet>
}
/** The stations of every railway line, from the south to the north. */
function rows(l: Layout) {
  const by = new Map<string, Map<string, number>>(); for (const t of l.trains.lines) { const m = by.get(t.corr ?? 'W') ?? new Map<string, number>(); by.set(t.corr ?? 'W', m); for (const s of t.stops) m.set(s[0], s[1]) }
  return [...by].map(([corr, m]) => ({ corr, stops: [...m].sort((a, b) => b[1] - a[1]).map(q => l.areas.find(a => a.id === q[0])).filter((a): a is Area => !!a) }))
}
function Stations({ go }: { go: (x: number, z: number) => void }) {
  const l = useStore(s => s.layout), [word, setWord] = useState(''), all = useMemo(() => l ? rows(l) : [], [l]); if (!l) return null
  const fits = (n: string) => n.toLowerCase().includes(word.trim().toLowerCase()), name = (a: Area) => a.platform.name.replace(/ Station$/, ''), to = (x: number, z: number) => { set({ dialog: null }); go(x, z) }, sights = Object.values(SIGHTS).flat().filter(q => fits(q[0]))
  return <Sheet title="Where to?" wide><input className="pickname" value={word} onChange={e => setWord(e.target.value)} placeholder="Find a station" aria-label="Find a station" />
    {all.map(r => ({ ...r, stops: r.stops.filter(a => fits(name(a))) })).filter(r => r.stops.length).map(r => <section key={r.corr} className="metro" style={{ '--line': LINE[r.corr]?.color } as React.CSSProperties}><h3>{LINE[r.corr]?.name ?? r.corr}</h3><p>{r.stops.map(a => <button key={a.id} onClick={() => to(a.x, a.platform.z)}>{name(a)}</button>)}</p></section>)}
    {!!sights.length && <section className="metro"><h3>Famous places</h3><p>{sights.map(([n, x, z]) => <button key={n} onClick={() => to(x, z)}>{n}</button>)}</p></section>}
  </Sheet>
}
/** What only the 3D city has. life: the address of a life story that was asked for. */
function Only3d({ life }: { life: string }) {
  return <Sheet title={life ? 'A life story' : 'In the 3D city'}><p>{life ? 'Life stories open in the 3D version.' : 'Signing in, bringing somebody to Mumbai and changing settings need the 3D version.'}</p><p className="row only"><button className="main" onClick={() => { if (life) history.replaceState(null, '', location.pathname + location.search + life); open3d() }}>Open the 3D city</button><button className="soft" onClick={() => set({ dialog: null })}>Stay on the map</button></p></Sheet>
}
const eye = (): [number, number] => [view.x, view.z]
/** What went on so far, for ?speed and for tests. */
export const seen = { stats, tiles, view, map: null as FlatMap | null }

export function Light() {
  const canvas = useRef<HTMLCanvasElement>(null), [map, setMap] = useState<FlatMap | null>(null), [no3d, setNo3d] = useState(() => !works()), [night, setNight] = useState(false), [life, setLife] = useState(''), begun = useRef(false)
  const { status, layout, sel, dialog, story, replay, viewers, paused, toast } = useStore(); useStore(s => s.people)
  useEffect(() => { begin(); const m = new FlatMap(canvas.current!); seen.map = m; setMap(m); return () => m.close() }, [])
  const fly = (x: number, z: number) => { select(null); map?.go(x, z, Math.max(view.s, 1.2)) }
  const ready = !!layout && status !== 'loading'
  useEffect(() => { if (map && ready && status === 'live' && !begun.current) { begun.current = true; map.start(); if (sel) map.meet(sel) } }, [map, ready, status])
  useEffect(() => { if (map && sel && begun.current) map.meet(sel) }, [map, sel])
  useEffect(() => { if (story) { setLife('#/life/' + story); location.hash = ''; set({ dialog: 'settings' }) } }, [story]); useEffect(() => { if (!dialog) setLife('') }, [dialog])
  return <div className={'flat' + (night ? ' night' : '')}>
    <div className="ground"><canvas ref={canvas} tabIndex={0} role="application" aria-label="Map of Mumbai with everybody in it. Arrow keys move it, plus and minus zoom. The button People in the city lists everybody." /></div>
    <div className="hud">
      <div className={sel ? 'brand hush' : 'brand'}><h1>Unscriptia</h1><p>{status === 'live' && <><Clock night={setNight} /><span className="watch" title="Watching now"><Icon n="eye" s={14} /> {viewers}</span></>}</p></div>
      <div className="tools"><button className="icon" aria-label="People in the city" title="People in the city" onClick={() => set({ dialog: 'people' })}><Icon n="people" /></button><button className="icon" aria-label="The morning paper" title="The morning paper" onClick={() => set({ dialog: 'paper' })}><Icon n="news" /></button><button className="soft sign" onClick={() => set({ dialog: 'line' })}>Where to?</button></div>
      <News />
      <div className={'zoom' + (sel ? ' away' : '')}><button aria-label="Closer" title="Closer" onClick={() => map?.step(1.8)}><Icon n="plus" /></button><button aria-label="Farther" title="Farther" onClick={() => map?.step(1 / 1.8)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M5 12h14" /></svg></button><button aria-label="Show the whole city" title="Show the whole city" onClick={() => map?.whole()}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" /></svg></button></div>
      <div className={'dock' + (sel ? ' away' : '')}><button className="main" onClick={open3d}>Open the 3D city</button><button className="soft show" onClick={() => set({ dialog: 'add' })}>Bring someone</button></div>
      <button className="credit" onClick={() => set({ dialog: 'about' })}>© OpenStreetMap contributors</button>
      {paused && <p className="banner">The city is paused by an admin.</p>}{status === 'lost' && <p className="banner">Lost the city for a moment. Reconnecting…</p>}{status === 'full' && <p className="banner">The city is full of visitors. Trying again soon…</p>}
      {replay ? <p className="banner past">This is a moment of the past.<button onClick={live}>Back to now</button></p> : no3d && <div className="banner why" role="status"><p>This browser cannot show 3D, so here is the flat map.<details><summary>How to switch 3D on</summary>{SWITCH_ON}</details></p><button className="icon" aria-label="Close" onClick={() => setNo3d(false)}><Icon n="close" s={17} /></button></div>}
    </div>
    <div className={'loading' + (ready ? ' gone' : '')}><h1>Unscriptia</h1><p>A living Mumbai where nobody writes the script.</p></div>
    <Events go={fly} at={eye} />{sel && <AgentPanel id={sel} />}
    {dialog === 'people' ? <People /> : dialog === 'line' ? <Stations go={(x, z) => map?.go(x, z, Math.max(view.s, .62))} /> : dialog === 'about' ? <About /> : dialog === 'board' ? <Board /> : dialog === 'paper' ? <Paper go={fly} /> : dialog && <Only3d life={life} />}
    <div className={'toast' + (toast ? ' on' : '')} role="status">{toast}</div>
  </div>
}
