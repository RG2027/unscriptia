import { useEffect, useRef, useState } from 'react'
import { foot, hop } from '../scene/foot'
import { get, phone, set, useStore } from '../net'
import { act, DEEDS, view } from '../scene/play'
import { Icon } from './ui'

/** Down to the street, or up again. */
export const walk = (on: boolean) => set({ walk: on, ...(on ? { sel: null, follow: false, director: null, room: null, dialog: null } : {}) })
/** A stick for the left thumb: how far it is pushed says how fast one walks. */
export function Stick({ name = 'Stick to walk with' }) {
  const ring = useRef<HTMLDivElement>(null), knob = useRef<HTMLElement>(null), who = useRef<number | null>(null)
  const go = (x: number, y: number) => { const r = ring.current!.getBoundingClientRect(), R = r.width / 2; let a = (x - r.left - R) / R, b = (y - r.top - R) / R; const n = Math.max(1, Math.hypot(a, b)); a /= n; b /= n; foot.stick = Math.hypot(a, b) < .14 ? [0, 0] : [-a, -b]; knob.current!.style.transform = `translate(${a * R * .6}px, ${b * R * .6}px)` }
  const rest = () => { who.current = null; foot.stick = [0, 0]; if (knob.current) knob.current.style.transform = '' }; useEffect(() => rest, [])
  return <div className="stick" ref={ring} role="application" aria-label={name} onPointerDown={e => { if (who.current !== null) return; who.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); go(e.clientX, e.clientY) }} onPointerMove={e => { if (who.current === e.pointerId) go(e.clientX, e.clientY) }} onPointerUp={rest} onPointerCancel={rest}><i ref={knob} /></div>
}
/** Into the city as one's own character. Whoever has none yet makes one first, and it needs a login to belong to. */
export const play = () => get().self ? walk(true) : set(get().me ? { dialog: 'self' } : { dialog: 'signin', then: 'play' })
/** What the character can do where he stands, and how he is looked at. On a phone everything lies under the right thumb. */
function Deeds({ room }: { room: boolean }) {
  const others = useStore(s => s.players) - 1, [open, setOpen] = useState(false), [now, setNow] = useState(''), [eyes, setEyes] = useState(!foot.back); useEffect(() => { const i = setInterval(() => { setNow(foot.act?.what ?? ''); setEyes(!foot.back) }, 200); return () => clearInterval(i) }, [])
  return <div className="deeds">
    {open && <div className="deedlist" role="group" aria-label="What to do">{DEEDS.map(d => <button key={d.id} aria-pressed={now === d.id} onClick={() => { act(d.id); setNow(foot.act?.what ?? ''); if (phone) setOpen(false) }}><Icon n={d.icon} s={22} /><span>{d.name}</span>{!phone && <kbd>{d.key}</kbd>}</button>)}</div>}
    <div className="deedrow"><button className="icon" aria-label="Who else plays here" title="Who else plays here" onClick={() => set({ dialog: 'players' })}><Icon n="people" />{others > 0 && <i className="count">{others}</i>}</button><button className="icon" aria-label="Change your character" title="Change your character" onClick={() => set({ dialog: 'self' })}><Icon n="shirt" /></button><button className="icon" aria-label={eyes ? 'See yourself from behind' : 'Look through your own eyes'} title={(eyes ? 'See yourself from behind' : 'Look through your own eyes') + (phone ? '' : ' (V)')} aria-pressed={eyes} onClick={() => { view(!foot.back); setEyes(!foot.back) }}><Icon n="eye" /></button><button className="icon" aria-label="What to do" title="What to do" aria-expanded={open} onClick={() => setOpen(!open)}><Icon n={DEEDS.find(d => d.id === now)?.icon ?? 'wave'} /></button>{phone && !room && <button className="icon hop" aria-label="Jump" onPointerDown={hop}><Icon n="hop" s={26} /></button>}</div>
  </div>
}
/** What one sees while one walks: how it goes, what is in the way, and the way back up. */
export function Walk() {
  const { walk: on, room, aboard, sel, self } = useStore(), [why, setWhy] = useState('')
  useEffect(() => { if (!on) return; const i = setInterval(() => setWhy(foot.why && performance.now() - foot.whyAt < 3500 ? foot.why : ''), 300); return () => clearInterval(i) }, [on])
  if (!on || aboard) return room || aboard || sel ? null : <button className="icon afoot" aria-label="Play in the city as your own character" onClick={play}><Icon n="walk" /></button>
  return <>{phone && <Stick />}{self && !(phone && sel) && <Deeds room={!!room} />}{!room && !sel && <div className="doorbar walking" role="status"><span className="what"><Icon n="walk" s={18} /><small>{why || (phone ? self ? 'Drag to look, pinch for distance' : 'Drag to look around' : `W A S D to walk, Shift to run, ${self ? 'Space to jump, ' : ''}drag to look`)}</small></span><button className="main" onClick={() => walk(false)}>Stop walking</button></div>}</>
}
