import { now, select, set, useStore, world } from '../net'
import { clock } from './Log'
import { Icon, Sheet } from './ui'

const KIND: Record<string, string> = { gathering: 'Gathering', cricket: 'Gully cricket', tournament: 'Tournament', party: 'Party', wedding: 'Wedding', festival: 'Festival', fair: 'Fair', match: 'Match' }
/** One line above the news: what is on in the city today. */
export function WhatsOn() {
  useStore(s => s.events); const n = [...world.meetings.values()].filter(m => m.until > now()).length, f = world.festival && now() < world.festival.until ? world.festival : null
  return n || f ? <li className="on"><button onClick={() => set({ dialog: 'events' })}><Icon n="flag" s={15} /> {f ? `${f.name} today` : 'What is on'}{n ? `, ${n} ${n === 1 ? 'event' : 'events'}` : ''}</button></li> : null
}
/** Everything that is on: when, where, what it costs, and who is there. */
export function Events({ go }: { go: (x: number, z: number) => void }) {
  useStore(s => s.events); const l = useStore(s => s.layout), t = now(), list = [...world.meetings.values()].filter(m => m.until > t).sort((a, b) => a.at - b.at)
  return <Sheet title="What is on">
    <p className="hint">{world.festival && t < world.festival.until ? `Today the city celebrates ${world.festival.name}. ` : ''}People who live here go by themselves when they are near, free and able to pay. A day of the city lasts four hours, so its festivals come round faster than ours. Those with a fixed date also come on their real day.</p>
    {!list.length && <p>Nothing is planned right now. The next morning in the city brings new events.</p>}
    <ul className="events">{list.map(m => { const on = t >= m.at, host = m.by ? world.agents.get(m.by) : null, here = m.guests.map(g => world.agents.get(g)).filter(a => !!a); return <li key={m.id}>
      <b>{m.name || m.text}</b><em className={on ? 'now' : ''}>{on ? 'On now' : `Starts ${clock(m.at)}`}</em>
      <span>{KIND[m.kind] ?? 'Event'} at {m.where ?? l?.places[m.place]?.name}, until {clock(m.until)}. {m.price ? `Entry ${m.price} coins.` : 'Free.'}</span>
      {(host || here.length > 0) && <span>{host && <>Host: <button className="name" onClick={() => select(host.id)}>{host.name}</button>. </>}{here.length > 0 && <>{here.length} of the people who live here came: {here.slice(0, 4).map(a => a.name.split(' ')[0]).join(', ')}{here.length > 4 ? ' and others' : ''}.</>}</span>}
      <button className="soft" onClick={() => { set({ dialog: null }); go(m.x, m.z) }}><Icon n="pin" s={16} /> Show me</button></li> })}</ul>
  </Sheet>
}
