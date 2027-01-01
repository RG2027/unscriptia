import { useEffect, useState } from 'react'
import { areaAt, select, set, useStore, world } from '../net'
import { ASKS, bye, come, hire, HIRED, LEVEL, own, present, question, useFolk } from '../play/folk'
import { mine } from '../play/line'
import { useNow } from '../play/now'
import { rs } from '../rupees'
import { foot } from '../scene/foot'
import { Hearts } from './Life'
import { Icon, Sheet } from './ui'
import { calling } from './words'

const SUMS = [50, 200, 500, 2000]
/** A talk with one of the people of the city: what can be asked, and what the two can do together. */
export function FolkSheet() {
  const { who: id, said, ties, busy } = useFolk(), life = useNow(s => s.life), on = useNow(s => s.on === 'yes'), l = useStore(s => s.layout), [n, setN] = useState(0), a = world.agents.get(id); useEffect(() => { if (!a || !on) set({ dialog: null }) }, [!a, on]); if (!a) return null
  const first = a.name.split(' ')[0], know = ties[id] ?? 0, his = own(id), free = a.resident || his, along = a.act.kind === 'along' && a.act.with === mine.id, f = life.firm, near = !!f && Math.hypot(f.x - foot.x, f.z - foot.z) < 250, last = said.at(-1)
  const job = f && near && <button className="soft" disabled={busy || life.money < HIRED} onClick={() => void hire(id)}><Icon n="shop" s={17} /> Hire for {f.name}: {rs(HIRED)}</button>
  return <Sheet title={a.name}>
    <p className="known"><span>{calling(a)}{his ? ', yours' : ''}{l && !along && `, in ${areaAt(l, foot.x, foot.z).name}`}</span><Hearts n={know} /><small>{his && !know ? 'Your own' : LEVEL(know)}</small></p>
    <div className="talk" aria-live="polite">{last ? <>{last.ask && <p className="mine">{last.ask}</p>}<p><b>{first}</b>{last.text}</p></> : <p><b>{first}</b>…</p>}</div>
    <div className="row sumsof">{ASKS.map(([k, t]) => <button key={k} className="chip" disabled={busy} onClick={() => void question(id, k, t)}>{t}</button>)}</div>
    <h3>Together</h3>{along ? <div className="row"><button className="soft" disabled={busy} onClick={() => void bye(id)}><Icon n="walk" s={17} /> Go your own way</button>{job}</div>
      : !free ? <p>{first} was brought here by somebody else and goes along only with them. Talking, buying, helping and a gift are always welcome.</p>
      : <><div className="row"><button className="main" disabled={busy || !his && know < 3} onClick={() => void come(id)}><Icon n="walk" s={17} /> Come along</button>{job}</div>
        <p className="hint">{!his && know < 3 ? `${first} goes along with friends. Talk, buy at the same stall, help or bring a small gift on a few days of the city, and you are friends.` : `${first} walks beside you, rides with you and comes into shops, for about a quarter of an hour.`}{f && near ? ` Behind your counter ${first} sells for five minutes, and ${f.name} sells better.` : ''}</p></>}
    <h3>Give money</h3><div className="row sumsof">{SUMS.map(q => <button key={q} className="chip" aria-pressed={n === q} disabled={q > life.money} onClick={() => setN(n === q ? 0 : q)}>{rs(q)}</button>)}<button className="main" disabled={busy || !n || n > life.money} onClick={() => void present(id, n).then(() => setN(0))}>{n ? `Give ${rs(n)}` : 'Give'}</button></div>
    <button className="soft storylink" onClick={() => { set({ dialog: null }); select(id) }}><Icon n="book" s={18} /> All about {first}</button>
  </Sheet>
}
