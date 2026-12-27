import { useEffect, useMemo, useRef, useState } from 'react'
import { flyPlace } from '../camera/Rig'
import { go, halt, jumpTo, resume, rows, trip } from '../find/nav'
import { address, type Place } from '../find/search'
import { again, choose, closeFind, copy, current, directions, F, full, hashOf, nearestStation, openSearch, put, seeker, swap, theFinder, useFind, type Kind, type Plan } from '../find/state'
import { due } from '../find/rail'
import { far, long } from '../find/words'
import { now, useStore } from '../net'
import { Icon } from './ui'
import { enter } from './Inside'
import { roomNear } from '../scene/rooms'

const KINDS: Record<string, [icon: string, word: string]> = { station: ['train', 'Railway station'], area: ['pin', 'Part of the city'], road: ['way', 'Road'], building: ['home', 'Building'], flats: ['home', 'Apartment building'], office: ['home', 'Office'], shop: ['shop', 'Shop'], food: ['food', 'Food and drink'], school: ['school', 'School or college'], hospital: ['cross', 'Hospital or clinic'], temple: ['temple', 'Place of worship'], park: ['tree', 'Park or open ground'], hotel: ['bed', 'Hotel'], bank: ['bank', 'Bank'], mall: ['shop', 'Mall'], market: ['shop', 'Market'], hall: ['film', 'Hall or theatre'], sight: ['eye', 'Landmark'], post: ['home', 'Post office'], fire: ['shield', 'Fire station'], salon: ['shop', 'Salon'], garage: ['auto', 'Garage or showroom'], metro: ['train', 'Metro or monorail station'], festival: ['flag', 'Festival group: its pandal stands here in the season'], bus: ['bus', 'Bus stop or depot'], site: ['crane', 'Building site'], fuel: ['fuel', 'Petrol or CNG pump'], atm: ['bank', 'Cash machine'], cinema: ['film', 'Cinema'], police: ['shield', 'Police'], chemist: ['cross', 'Chemist'], gym: ['gym', 'Gym'], spot: ['pin', 'Point on the map'], other: ['pin', 'Place'] }
const icon = (k: string) => (KINDS[k] ?? KINDS.other)[0]
const STEP: Record<string, string> = { start: 'up', left: 'turnl', right: 'turnr', on: 'up', back: 'again', stairs: 'stairs', train: 'train', wait: 'clock', end: 'flag' }
const MODE: [Kind, string, string][] = [['train', 'train', 'Train'], ['ride', 'auto', 'Rickshaw or taxi'], ['walk', 'walk', 'On foot']]

/** The button that opens the search. On a computer it looks like a field, and the key / does the same. */
export function Seek() {
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key !== '/' || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '')) return; e.preventDefault(); openSearch() }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [])
  return <button className="seek" aria-label="Search for a place or an address" aria-keyshortcuts="/" onClick={() => openSearch()}><Icon n="search" /><span>Search a place or an address</span><kbd>/</kbd></button>
}
function Search() {
  const { end, ready, error } = useFind(), [q, setQ] = useState(''), [on, setOn] = useState(0), field = useRef<HTMLInputElement>(null), here = useMemo(seeker, []), past = useMemo(again, [])
  useEffect(() => { field.current?.focus({ preventScroll: true }) }, [end])
  // The keyboard of a phone lies over the page: the list ends above it.
  useEffect(() => { const v = window.visualViewport, root = document.documentElement; if (!v) return; const f = () => root.style.setProperty('--kb', Math.max(0, Math.round(innerHeight - v.height - v.offsetTop)) + 'px'); f(); v.addEventListener('resize', f); v.addEventListener('scroll', f); return () => { v.removeEventListener('resize', f); v.removeEventListener('scroll', f); root.style.removeProperty('--kb') } }, [])
  const list = useMemo(() => q.trim() && ready ? theFinder()!.search(q, here.x, here.z, 20) : [], [q, ready]), exact = !list.length || theFinder()!.exact, show = q.trim() ? list : past; useEffect(() => setOn(0), [q])
  const key = (e: React.KeyboardEvent) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = Math.max(0, Math.min(show.length - 1, on + (e.key === 'ArrowDown' ? 1 : -1))); setOn(n); document.getElementById('hit' + n)?.scrollIntoView({ block: 'nearest' }) } else if (e.key === 'Enter' && show[on]) { e.preventDefault(); choose(show[on]) } }
  return <>
    <header className="seekbar"><button className="x" aria-label="Close the search" onClick={closeFind}><Icon n="back" /></button>
      <input ref={field} type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={120} value={q} placeholder={end === 'from' ? 'Where do you start?' : end === 'to' ? 'Where do you want to go?' : 'Building, shop, road, station or PIN'} role="combobox" aria-expanded={!!show.length} aria-controls="hits" aria-activedescendant={show.length ? 'hit' + on : undefined} aria-label="Search for a place or an address" onChange={e => setQ(e.target.value)} onKeyDown={key} /></header>
    <div className="body">
      {!q.trim() && <div className="chips sorts" aria-label="Kinds of places near here">{([['food', 'Food'], ['hospital', 'Hospital'], ['atm', 'ATM'], ['chemist', 'Chemist'], ['fuel', 'Petrol pump'], ['mall', 'Mall'], ['cinema', 'Cinema'], ['police', 'Police'], ['school', 'School'], ['park', 'Park'], ['temple', 'Temple'], ['hotel', 'Hotel']] as const).map(([k, name]) => <button key={k} onClick={() => { setQ(name); field.current?.focus() }}><Icon n={icon(k)} s={16} />{name}</button>)}</div>}
      {end === 'from' && !q.trim() && <button className="hit" onClick={() => directions(null, F().to)}><Icon n="eye" /><span><b>My view</b><small>Where you look at the city now</small></span></button>}
      {!q.trim() && !!past.length && <h3>Looked up before</h3>}
      {q.trim() && !exact && <p className="hint">The map has no “{q.trim()}”. These come closest:</p>}
      <ul className="hits" id="hits" role="listbox" aria-label="Places">{show.map((p, i) => <li key={i} id={'hit' + i} role="option" aria-selected={i === on}><button className={'hit' + (i === on && q.trim() ? ' on' : '')} tabIndex={-1} onClick={() => choose(p)}><Icon n={icon(p.kind)} /><span><b>{p.name}</b><small>{p.also && <i>Also {p.also.split(' / ')[0]}. </i>}{address(p) || KINDS[p.kind]?.[1]}</small></span><em>{far(Math.hypot(p.x - here.x, p.z - here.z))}</em></button></li>)}</ul>
      {error ? <p className="warn" role="alert">{error} <button className="quiet" onClick={() => openSearch(end)}>Try again</button></p> : !ready ? <p className="hint">Opening the address book…</p> : q.trim() && !list.length ? <p className="hint">Nothing found for “{q.trim()}”. Try a shorter name, a station or a road.</p> : !q.trim() && !past.length && <p className="hint">Try “Infiniti Mall”, “S V Road Malad”, “petrol pump near Andheri station” or “400064”.</p>}
    </div>
  </>
}
function Card({ p }: { p: Place }) {
  useFind(s => s.ready); const s = nearestStation(p), a = address(p), spot = p.kind === 'spot', room = p.kind === 'road' || p.kind === 'area' ? null : roomNear(p.x, p.z, 12)
  return <>
    <header><span className="sort"><Icon n={icon(p.kind)} /></span><div className="who"><h2>{p.name}</h2><p>{KINDS[p.kind]?.[1] ?? 'Place'}</p></div><button className="x" aria-label="Close" onClick={closeFind}><Icon n="close" /></button></header>
    <div className="body">
      <address>{a || 'Mumbai'}</address>
      {p.also && <p className="hint tightly">Also called {p.also.split(' / ').join(', ')}.</p>}
      {spot && <p className="hint tightly">The map has no name for this house, so this is what stands closest.</p>}
      {s && p.kind !== 'station' && <p className="stn"><Icon n="train" s={18} /> {s.name} Station, about {s.walk < 5400 ? `${long(s.walk)} on foot` : `${far(s.far)} away`}</p>}
      <div className="acts2">{room && <button className="main" onClick={() => enter(room)}><Icon n="door" s={18} /> Look inside</button>}<button className="main" onClick={() => directions(null, p)}><Icon n="way" s={18} /> Directions</button><button className="soft" onClick={() => flyPlace(p.x, p.z, true)}><Icon n="target" s={18} /> Go there</button><button className="soft" onClick={() => copy(full(p), 'Address copied.')}><Icon n="copy" s={18} /> Copy address</button><button className="soft" onClick={() => copy(location.origin + location.pathname + hashOf(p), 'Link to this place copied.')}><Icon n="link" s={18} /> Share link</button></div>
    </div>
  </>
}
/** Every step of the way. On the way the present one is marked, and a press jumps to another. */
function Steps({ p, at }: { p: Plan; at?: number }) {
  let n = -1; const [, tick] = useState(0); useEffect(() => { const i = setInterval(() => tick(q => q + 1), 5000); return () => clearInterval(i) }, []); const next = p.legs.findIndex(l => l.ride)
  return <ol className="legs">{p.legs.map((l, i) => <li key={i} style={{ '--c': l.color } as React.CSSProperties} className={l.mode}>
    <h3><Icon n={l.mode === 'ride' ? 'auto' : l.mode} s={18} /><span>{l.title}<small>{l.sub}</small>{i === next && l.ride && at === undefined && <small className="next">Next one in {long(due(l.ride.train, l.ride.a, now()))}</small>}</span></h3>
    <ol>{l.steps.map((s, k) => { n++; const me = n; return <li key={k}><button aria-current={at === me ? 'step' : undefined} disabled={at === undefined} onClick={() => jumpTo(me)}><Icon n={STEP[s.icon]} s={16} /><span>{s.text}</span><small>{s.sub}</small></button></li> })}</ol>
    {l.stops && l.stops.length > 2 && <details><summary>{l.stops.length - 1} stops</summary><p>{l.stops.join(', ')}</p></details>}
  </li>)}</ol>
}
function Ways() {
  const { from, to, plans, mode, error } = useFind(), p = current(), state = plans[mode]
  const end = (k: 'from' | 'to', q: Place | null) => <button className="end" onClick={() => openSearch(k)}><i className={k} /><span><small>{k === 'from' ? 'From' : 'To'}</small><b>{q ? q.name : k === 'from' ? 'Choose a start' : 'Choose a place'}</b></span></button>
  return <>
    <header><button className="x" aria-label="Back to the place" onClick={() => to ? put({ open: 'place', place: to, plans: {} }) : closeFind()}><Icon n="back" /></button><div className="who"><h2>Directions</h2></div><button className="x" aria-label="Close" onClick={closeFind}><Icon n="close" /></button></header>
    <div className="ends"><div>{end('from', from)}{end('to', to)}</div><button className="icon" aria-label="Swap start and goal" title="Swap start and goal" disabled={!from || !to} onClick={swap}><Icon n="swap" /></button></div>
    <div className="by" role="tablist" aria-label="How to go">{MODE.map(([k, i, name]) => { const q = plans[k]; return <button key={k} role="tab" aria-selected={mode === k} aria-label={name} title={name} onClick={() => put({ mode: k })}><Icon n={i} s={19} /><b>{q === 'busy' ? '…' : typeof q === 'object' ? long(q.time) : '–'}</b></button> })}</div>
    <div className="body" aria-live="polite">{error ? <p className="warn" role="alert">{error}</p> : !from || !to ? <p className="hint">Choose where to start and where to go.</p> : p ? <>
      <div className="total"><p><b>{long(p.time)}</b><span>{far(p.length)}{p.fare ? `, ${p.fare} ${p.fare === 1 ? 'coin' : 'coins'}` : ', free'}</span></p><button className="main" onClick={go}><Icon n="play" s={17} /> Go</button></div><Steps p={p} /></> : state === 'busy' || !state ? <p className="hint">Looking for the best way…</p> : <p className="hint">{state as string}</p>}</div>
  </>
}
function Going() {
  const { paused, fast, step, left, time } = useFind(), [all, setAll] = useState(false), p = trip.plan; if (!p) return null; const list = rows(p), s = list[step] ?? list[0], after = list[step + 1]
  return <section className="replay going" aria-label="On the way">
    {all && <div className="all"><Steps p={p} at={step} /></div>}
    <div className="now"><span className="big"><Icon n={STEP[s.icon]} s={26} /></span><p aria-live="polite"><b>{s.text}</b><small>{after ? `Then: ${after.text}` : 'Then you are there'}</small></p></div>
    <div><button className="icon" aria-label={paused ? 'Go on' : 'Pause'} title={paused ? 'Go on' : 'Pause'} onClick={() => paused ? resume() : put({ paused: true })}><Icon n={paused ? 'play' : 'pause'} /></button><button className="icon" aria-label="Next step" title="Next step" disabled={!after} onClick={() => jumpTo(step + 1)}><Icon n="next" /></button><button className="icon speed" aria-label={`Speed ${fast} times. Change it`} title="Speed" onClick={() => put({ fast: fast === 1 ? 2 : fast === 2 ? 4 : 1 })}>{fast}×</button>
      <button className="icon" aria-label="All steps" title="All steps" aria-expanded={all} onClick={() => setAll(!all)}><Icon n="list" /></button><span className="left">{long(time)}<small>{far(left)}</small></span><button className="main" onClick={halt}>Stop</button></div>
  </section>
}
export function Find() {
  const open = useFind(s => s.open), place = useFind(s => s.place), quiet = useStore(s => !!s.dialog || !!s.story)
  useEffect(() => { if (!open || quiet) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (F().open === 'go') halt(); else closeFind() } else if (e.key === ' ' && F().open === 'go' && !/BUTTON|INPUT/.test(document.activeElement?.tagName ?? '')) { e.preventDefault(); if (F().paused) resume(); else put({ paused: true }) } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [open, quiet])
  if (!open) return null; if (open === 'go') return <Going />
  return <aside className={'panel finder ' + open} aria-label={open === 'search' ? 'Search' : open === 'place' ? 'Address' : 'Directions'}>{open === 'search' ? <Search /> : open === 'place' ? place && <Card p={place} /> : <Ways />}</aside>
}
