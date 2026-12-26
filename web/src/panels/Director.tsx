import { useEffect, useState } from 'react'
import { skip, stop, type Shot } from '../camera/director'
import { set, useStore, world } from '../net'
import { setSound } from '../sound'
import { Icon } from './ui'
import { calling } from './words'

/** The bar of the Director: who or what is on screen, the next shot, and the way out. */
export function Director({ d }: { d: Shot }) {
  const sound = useStore(s => s.sound), l = useStore(s => s.layout), [, tick] = useState(0), a = d.who ? world.agents.get(d.who) : null
  useEffect(() => { const i = setInterval(() => tick(n => n + 1), 500); return () => clearInterval(i) }, [])
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') stop(); if (e.key === ' ' && !/BUTTON|INPUT/.test(document.activeElement?.tagName ?? '')) { e.preventDefault(); skip() } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [])
  return <section className="replay director" aria-label="The Director shows the city">
    <p>{a ? <>{a.name}<small>{calling(a)}, {a.act.label}</small></> : <>{l?.areas.find(x => x.id === d.area)?.platform.name}<small>Mumbai, right now</small></>}</p>
    <div>
      {a && <button className="soft" onClick={() => stop(true)}>Meet {a.name.split(' ')[0]}</button>}
      <span />
      <button className="icon" aria-label={sound ? 'Turn sound off' : 'Turn sound on'} title="Sound" aria-pressed={sound} onClick={() => { setSound(!sound); set({ sound: !sound }) }}><Icon n={sound ? 'sound' : 'mute'} /></button>
      <button className="icon" aria-label="Next" title="Next" onClick={skip}><Icon n="next" /></button>
      <button className="main" onClick={() => stop()}>Stop the tour</button>
    </div>
  </section>
}
