import { flyTo } from '../camera/Rig'
import { set, useStore, world, type Area } from '../net'
import { Icon, Sheet } from './ui'

/** The stop we are at, with the neighbours one tap away. The name opens the map of the line. */
export function Stops({ away }: { away: boolean }) {
  const l = useStore(s => s.layout), here = useStore(s => s.here); if (!l) return null
  const list = [...l.areas].sort((a, b) => b.x - a.x), i = list.findIndex(a => a.id === here), go = (n: number) => { const a = list[n]; if (a) flyTo(a.id, a.x) }
  return <nav className={'stops' + (away ? ' away' : '')} aria-label="Parts of the city"><button className="icon" aria-label="Previous station, to the south" disabled={i <= 0} onClick={() => go(i - 1)}><Icon n="left" /></button><button className="at" onClick={() => set({ dialog: 'line' })} aria-label={`${list[i]?.platform.name}. Open the map of the line`}><i />{list[i]?.platform.name}</button><button className="icon" aria-label="Next station, to the north" disabled={i >= list.length - 1} onClick={() => go(i + 1)}><Icon n="right" /></button></nav>
}
export function LineMap() {
  const l = useStore(s => s.layout), here = useStore(s => s.here); useStore(s => s.people); if (!l) return null
  const count = new Map<string, number>(); for (const a of world.agents.values()) { const n = l.areas.reduce((p, q) => (Math.hypot(q.x - a.act.x, (q.real ? q.platform.z : 0) - a.act.z) < Math.hypot(p.x - a.act.x, (p.real ? p.platform.z : 0) - a.act.z) ? q : p)); count.set(n.id, (count.get(n.id) ?? 0) + 1) }
  const col = (title: string, note: string, list: Area[]) => <section><h3>{title}</h3><p className="hint">{note}</p><ol className="route">{list.map(a => <li key={a.id}><button aria-current={a.id === here ? 'location' : undefined} onClick={() => { set({ dialog: null }); flyTo(a.id, a.x) }}><i /><b>{a.platform.name}</b>{!!count.get(a.id) && <small>{count.get(a.id)} {count.get(a.id) === 1 ? 'person' : 'people'}</small>}</button></li>)}</ol></section>
  const s = [...l.areas].sort((a, b) => a.x - b.x)
  return <Sheet title="Where to?" wide><div className="routes">{col('Virar to Andheri', 'The real map: every station, lane and building as it stands there.', s.filter(a => a.real))}{col('The old town by the sea', 'Drawn by hand. Trains go on from here to the suburbs.', s.filter(a => !a.real))}</div></Sheet>
}
export function Rules() {
  const l = useStore(s => s.layout)
  return <Sheet title="City rules"><p>Everyone who lives here follows the same rules, with or without an AI. The code of the city enforces them.</p><dl className="rules">{l?.rules.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Sheet>
}
export function About() {
  return <Sheet title="About the map"><p>From Andheri to Virar this is the real Mumbai: the stations, tracks, roads, lanes, buildings and bus routes come from open maps. The trains, buses and people move by a model, not by live data.</p>
    <ul className="mem"><li>Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>, under the Open Database License.</li><li>More building outlines: <a href="https://github.com/microsoft/GlobalMLBuildingFootprints" target="_blank" rel="noreferrer">Microsoft Global ML Building Footprints</a>, under the Open Database License.</li><li>Where the map does not say how tall a house is, its height is estimated.</li></ul></Sheet>
}
