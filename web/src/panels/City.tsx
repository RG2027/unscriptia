import { useEffect, useMemo, useRef } from 'react'
import { SIGHTS } from '../camera/director'
import { flyPlace, flyTo } from '../camera/Rig'
import { areaAt, set, spotOf, useStore, world, type Area, type Layout } from '../net'
import { metroLineOf, type Halt } from '../scene/metros'
import { LINE, metroHalts } from '../scene/rails'
import { Icon, Sheet } from './ui'

type Row = { corr: string; ids: string[] }
/** Every railway line with its areas, from the south to the north. */
function railways(l: Layout): Row[] {
  const by = new Map<string, Map<string, number>>(); for (const t of l.trains.lines) { const m = by.get(t.corr ?? 'W') ?? new Map<string, number>(); by.set(t.corr ?? 'W', m); for (const s of t.stops) m.set(s[0], s[1]) }
  return [...by].map(([corr, m]) => ({ corr, ids: [...m].sort((a, b) => b[1] - a[1]).map(q => q[0]).filter(id => l.areas.some(a => a.id === id)) }))
}
/** How far up the plan each area stands: along every line one step after the other, and areas where one changes trains side by side. */
function steps(rows: Row[], changes: [string, string, number][]) {
  let same = new Map<string, string>(), out = new Map<string, number>(); const root = (m: Map<string, string>, a: string): string => { const p = m.get(a); return p && p !== a ? root(m, p) : a }
  const lay = (m: Map<string, string>) => { const at = new Map<string, number>(); for (let n = 0; n < 120; n++) { let still = true; for (const r of rows) r.ids.forEach((id, i) => { const k = root(m, id), want = i ? at.get(root(m, r.ids[i - 1]))! + 1 : 0; if ((at.get(k) ?? -1) < want) { at.set(k, want); still = false } }); if (still) return at } return null }
  const line = (id: string) => rows.filter(r => r.ids.includes(id)).map(r => r.corr); out = lay(same)!
  for (const [a, b] of changes) { if (a === b || !line(a).length || !line(b).length || line(a).some(c => line(b).includes(c))) continue; const m = new Map(same).set(root(same, a), root(same, b)), at = lay(m); if (at) { same = m; out = at } }
  return { at: (id: string) => out.get(root(same, id)) ?? 0, pair: (a: string, b: string) => root(same, a) === root(same, b) }
}
/** The line one travels on with the arrows. At a station of two lines it stays the one before. */
let ridden = 'W'
/** The stop we are at, with the neighbours on its line one tap away. The name opens the map of the lines. */
export function Stops({ away }: { away: boolean }) {
  const l = useStore(s => s.layout), here = useStore(s => s.here), rows = useMemo(() => l ? railways(l) : [], [l]); if (!l) return null
  const on = rows.filter(r => r.ids.includes(here)), row = on.find(r => r.corr === ridden) ?? on[0]; if (row) ridden = row.corr
  const i = row ? row.ids.indexOf(here) : -1, area = l.areas.find(a => a.id === here), go = (n: number) => { const a = l.areas.find(q => q.id === row?.ids[n]); if (a) flyTo(a.id) }, name = area?.platform.name.replace(/ Station$/, '')
  return <nav className={'stops' + (away ? ' away' : '')} aria-label="Stations"><button className="icon" aria-label="Previous station, towards the city" disabled={i <= 0} onClick={() => go(i - 1)}><Icon n="left" /></button><button className="at" onClick={() => set({ dialog: 'line' })} aria-label={`${name}, ${row ? LINE[row.corr]?.name : ''}. Open the map of the lines`}><i style={{ borderColor: LINE[row?.corr ?? 'W']?.color }} />{name}</button><button className="icon" aria-label="Next station, away from the city" disabled={i < 0 || i >= row!.ids.length - 1} onClick={() => go(i + 1)}><Icon n="right" /></button></nav>
}
const TALL = 42, HEAD = 62
export function LineMap() {
  const l = useStore(s => s.layout), here = useStore(s => s.here), spot = useRef<HTMLButtonElement>(null); useStore(s => s.people)
  const map = useMemo(() => { if (!l) return null; const rows = railways(l).filter(r => r.ids.length), st = steps(rows, l.trains.changes ?? []); return { rows, st, top: Math.max(...rows.flatMap(r => r.ids.map(st.at))) } }, [l])
  useEffect(() => { spot.current?.scrollIntoView({ block: 'center' }) }, []); if (!l || !map) return null
  const count = new Map<string, number>(); for (const a of world.agents.values()) { const n = areaAt(l, ...spotOf(a)); count.set(n.id, (count.get(n.id) ?? 0) + 1) }
  const { rows, st, top } = map, W = 100 / rows.length, y = (id: string) => HEAD + (top - st.at(id)) * TALL + TALL / 2, area = (id: string) => l.areas.find(a => a.id === id)!, name = (id: string) => area(id).platform.name.replace(/ Station$/, ''), go = (a: Area, corr: string) => { ridden = corr; set({ dialog: null }); flyTo(a.id) }
  // Two dots side by side with a bar between them: here one changes from one line to the other.
  const bars = rows.flatMap((r, i) => rows.slice(i + 1).flatMap((q, k) => r.ids.flatMap(a => q.ids.filter(b => a === b || st.pair(a, b)).map(b => ({ a, b, i, j: i + 1 + k })))))
  const metro = new Map<string, Halt[]>(); for (const h of metroHalts) metro.set(h.line, [...(metro.get(h.line) ?? []), h])
  return <Sheet title="Where to?" wide>
    <p className="hint">The railway as it runs today. Tap a station to go there. A bar joins stations where you change trains.</p>
    <div className={'net n' + rows.length} style={{ height: HEAD + (top + 1) * TALL }}>
      {bars.map(b => <span key={b.i + b.a + b.j + b.b} className="bar" style={{ top: y(b.a) - 3, left: `calc(${b.i * W}% + 13px)`, width: `${(b.j - b.i) * W}%` }} />)}
      {rows.map((r, i) => <section key={r.corr} aria-label={LINE[r.corr]?.name} style={{ left: `${i * W}%`, width: `${W}%`, '--line': LINE[r.corr]?.color } as React.CSSProperties}>
        <h3>{LINE[r.corr]?.name.replace(/ line$/, '')}<small>{name(r.ids[r.ids.length - 1])} to {name(r.ids[0])}</small></h3><span className="rail" style={{ top: y(r.ids[r.ids.length - 1]), height: y(r.ids[0]) - y(r.ids[r.ids.length - 1]) }} />
        {[...r.ids].reverse().map(id => { const n = count.get(id) ?? 0, me = id === here, x = bars.some(b => (b.i === i && b.a === id) || (b.j === i && b.b === id)); return <button key={id} ref={me ? spot : undefined} className={x ? 'swap' : undefined} style={{ top: y(id) - TALL / 2, height: TALL }} aria-current={me ? 'location' : undefined} aria-label={`${name(id)}, ${LINE[r.corr]?.name}${n ? `, ${n} ${n === 1 ? 'person' : 'people'}` : ''}`} onClick={() => go(area(id), r.corr)}><i /><b>{name(id)}</b>{!!n && <small>{n}</small>}</button> })}
      </section>)}
    </div>
    {[...metro].filter(q => q[1].length > 1).map(([id, all]) => <section key={id} className="metro" style={{ '--line': metroLineOf(id).color } as React.CSSProperties}><h3>{metroLineOf(id).name}<small>{all[0].name} to {all[all.length - 1].name}</small></h3><p>{all.map(h => <button key={h.id} onClick={() => { set({ dialog: null }); flyPlace(h.x, h.z) }}>{h.name}</button>)}</p></section>)}
    <section className="metro"><h3>Famous places<small>Each at its true position</small></h3><p>{Object.values(SIGHTS).flat().map(([n, x, z]) => <button key={n} onClick={() => { set({ dialog: null }); flyPlace(x, z) }}>{n}</button>)}</p></section>
  </Sheet>
}
export function Rules() {
  const l = useStore(s => s.layout)
  return <Sheet title="City rules"><p>Everyone who lives here follows the same rules, with or without an AI. The code of the city enforces them.</p><dl className="rules">{l?.rules.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Sheet>
}
export function About() {
  return <Sheet title="About the map"><p>This is the real Mumbai, from Colaba to Virar, Asangaon and Panvel: the stations, tracks, roads, lanes, buildings and bus routes come from open maps. The trains, buses and people move by a model, not by live data.</p>
    <ul className="mem"><li>Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>, under the Open Database License.</li><li>More building outlines: <a href="https://github.com/microsoft/GlobalMLBuildingFootprints" target="_blank" rel="noreferrer">Microsoft Global ML Building Footprints</a> and <a href="https://sites.research.google/open-buildings/" target="_blank" rel="noreferrer">Google Open Buildings</a>, under the Open Database License.</li><li>Shops and offices: <a href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps Foundation</a>.</li><li>Where the map does not say how tall a house is, its height is estimated.</li></ul></Sheet>
}
