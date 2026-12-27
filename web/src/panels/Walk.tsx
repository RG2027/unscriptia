import { useEffect, useRef, useState } from 'react'
import { foot } from '../scene/foot'
import { phone, set, useStore } from '../net'
import { Icon } from './ui'

/** Down to the street, or up again. */
export const walk = (on: boolean) => set({ walk: on, ...(on ? { sel: null, follow: false, director: null, room: null, dialog: null } : {}) })
/** A stick for the left thumb: how far it is pushed says how fast one walks. */
function Stick() {
  const ring = useRef<HTMLDivElement>(null), knob = useRef<HTMLElement>(null), who = useRef<number | null>(null)
  const go = (x: number, y: number) => { const r = ring.current!.getBoundingClientRect(), R = r.width / 2; let a = (x - r.left - R) / R, b = (y - r.top - R) / R; const n = Math.max(1, Math.hypot(a, b)); a /= n; b /= n; foot.stick = Math.hypot(a, b) < .14 ? [0, 0] : [-a, -b]; knob.current!.style.transform = `translate(${a * R * .6}px, ${b * R * .6}px)` }
  const rest = () => { who.current = null; foot.stick = [0, 0]; if (knob.current) knob.current.style.transform = '' }; useEffect(() => rest, [])
  return <div className="stick" ref={ring} role="application" aria-label="Stick to walk with" onPointerDown={e => { if (who.current !== null) return; who.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); go(e.clientX, e.clientY) }} onPointerMove={e => { if (who.current === e.pointerId) go(e.clientX, e.clientY) }} onPointerUp={rest} onPointerCancel={rest}><i ref={knob} /></div>
}
/** What one sees while one walks: how it goes, what is in the way, and the way back up. */
export function Walk() {
  const { walk: on, room, aboard, sel } = useStore(), [why, setWhy] = useState('')
  useEffect(() => { if (!on) return; const i = setInterval(() => setWhy(foot.why && performance.now() - foot.whyAt < 3500 ? foot.why : ''), 300); return () => clearInterval(i) }, [on])
  if (!on || aboard) return room || aboard || sel ? null : <button className="icon afoot" aria-label="Walk here on your own feet" onClick={() => walk(true)}><Icon n="walk" /></button>
  return <>{phone && <Stick />}{!room && !sel && <div className="doorbar walking" role="status"><span className="what"><Icon n="walk" s={18} /><small>{why || (phone ? 'Drag to look around' : 'W A S D to walk, Shift to run, drag to look')}</small></span><button className="main" onClick={() => walk(false)}>Stop walking</button></div>}</>
}
