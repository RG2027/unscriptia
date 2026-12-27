import { spoken } from '../lingo'
import { useEffect, useState } from 'react'
import { recordClip } from '../clip'
import { hold, live, now, seek, set, toast, useStore, world, type Tape } from '../net'
import { told } from './Story'
import { Icon } from './ui'

function title(r: Tape) {
  const a = world.agents.get(r.who), own = r.events.filter(e => e.agent === r.who && Math.abs(e.t - r.at) < 3), said = own.find(e => e.type === 'say')
  const fact = a && own.filter(e => e.type !== 'say').map(e => told(e, a.name)).find(Boolean)
  return fact ? fact[0] : a && said ? `${a.name.split(' ')[0]}: “${spoken(said.data.text)}”` : a ? `A moment with ${a.name}` : 'The city, a moment ago'
}
/** The bar under a moment of the past: play, move through it, save it as a clip, share its link, or go back. */
export function Replay({ r }: { r: Tape }) {
  const still = useStore(s => s.still), recording = useStore(s => s.recording), [t, tick] = useState(r.start)
  useEffect(() => { const i = setInterval(() => tick(now()), 100); return () => clearInterval(i) }, [])
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') live(); if (e.key === ' ' && !/BUTTON|INPUT/.test(document.activeElement?.tagName ?? '')) { e.preventDefault(); hold(!world.paused) } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [])
  const clip = () => { const from = Math.max(r.start, r.at - 9); set({ still: false }); seek(from); recordClip(Math.max(4, Math.min(16, r.end - from))) }
  const share = async () => { try { await navigator.clipboard.writeText(location.href); toast('Link to this moment copied.') } catch { toast(location.href) } }
  return <section className="replay" aria-label="A moment of the past">
    <p><b>Replay</b> {title(r)}</p>
    <div>
      <button className="icon" aria-label={still ? 'Play' : 'Pause'} title={still ? 'Play' : 'Pause'} onClick={() => hold(!still)}><Icon n={still ? t >= r.end - .1 ? 'again' : 'play' : 'pause'} /></button>
      <input type="range" aria-label="Move through this moment" min={r.start} max={r.end} step={.1} value={Math.min(r.end, Math.max(r.start, t))} disabled={recording} onChange={e => { seek(+e.target.value); tick(+e.target.value) }} />
      <button className={'icon' + (recording ? ' rec' : '')} aria-label="Save as a clip" title="Save as a clip" disabled={recording} onClick={clip}><Icon n="clip" /></button>
      <button className="icon" aria-label="Copy a link to this moment" title="Copy a link to this moment" onClick={share}><Icon n="link" /></button>
      <button className="main" onClick={live}>Back to live</button>
    </div>
  </section>
}
