import { useEffect, useState } from 'react'
import { api, select, set, small, useStore, world } from '../net'
import { openAdd } from './Dialogs'
import { clock, Face, Flags, lasting, type Card } from './Log'
import { Go, Icon, usd } from './ui'
import { rs } from '../rupees'

/** Somebody of mine who died: when, why, and what led to it. */
function Gone({ g, done }: { g: any; done: () => void }) {
  const [open, setOpen] = useState(false), who = g.name.split(' ')[0]
  return <article className="gone"><button className="go" aria-expanded={open} onClick={() => setOpen(!open)}><Face look={g.look} /><span className="t"><b>{g.name}<em className="flag bad">died</em></b><span className="d">{g.why}</span><small>Day {g.day}, after {g.days} {g.days === 1 ? 'day' : 'days'} in the city. {open ? '' : 'Read why'}</small></span></button>
    {open && <div className="why"><p>{who} had {rs(g.money)}{g.debt ? `, owed ${rs(g.debt)}` : ''}{g.homeless ? ', had lost the room' : ''}, and the stomach was {g.fed < 15 ? 'empty' : g.fed < 45 ? 'half empty' : 'full'}. A life ends when health reaches zero.</p>
      {g.faints.length > 0 && <ul className="mem">{g.faints.map((h: any, i: number) => <li key={i}>{clock(h.t, true)}: {h.why} Health {Math.round(h.left)}</li>)}</ul>}
      {g.past.length > 0 && <><h4>What {who} remembered</h4><ul className="mem">{g.past.map((m: any, i: number) => <li key={i}>{m.text}</li>)}</ul></>}
      <p className="hint">Your place is free again. Someone new starts with ₹4,000 and six safe days.</p>
      <Go className="soft" run={async () => { await api('/gone/' + g.id, 'DELETE'); done() }}>Put this page away</Go></div>}</article>
}
/** The tab in the corner: all my own people, what each does now, what comes next, and what it cost. */
export function Mine() {
  const me = useStore(s => s.me), open = useStore(s => s.mineOpen), sel = useStore(s => s.sel), n = me?.agents.length ?? 0, [d, setD] = useState<{ agents: Card[]; gone: any[]; room: number; cost: number } | null>(null), [, tick] = useState(0)
  useEffect(() => { if (!open || !me) return; let on = true; const load = () => { if (!document.hidden) api('/mine').then(x => on && setD(x)).catch(() => {}) }; load(); const a = setInterval(load, 4000), b = setInterval(() => tick(x => x + 1), 1000); return () => { on = false; clearInterval(a); clearInterval(b) } }, [open, me?.name, n])
  if (!me) return null
  return <section className={'minetab' + (open ? ' open' : '')} aria-label="My people">
    <button className="tab" aria-expanded={open} onClick={() => set({ mineOpen: !open, ...(!open && small() ? { sel: null, follow: false } : {}) })}><span className="dots" aria-hidden>{me.agents.slice(0, 3).map(id => <i key={id} style={{ background: world.agents.get(id)?.look.topColor }} />)}</span>My people<b>{n}</b><Icon n={open ? 'up' : 'down'} s={16} /></button>
    {open && <div className="cards">
      {!d && <p className="hint">Looking for them…</p>}{d && !d.agents.length && <p className="hint">You have nobody here yet. Bring someone to the city and see what they do.</p>}
      {d?.agents.map(c => <article key={c.id} aria-current={sel === c.id || undefined}>
        <button className="go" onClick={() => select(c.id)} title={`Go to ${c.name}`}><Face look={c.look} /><span className="t"><b>{c.name}<Flags c={c} /></b><span className="d">{world.agents.get(c.id)?.act.label ?? c.doing}</span><small>{c.area}, {lasting(world.agents.get(c.id)?.act.t0 ?? c.since)}</small>{c.task ? <small className="n">Your task: {c.task}</small> : c.next[0] && <small className="n">Next: {c.next[0]}</small>}</span></button>
        <div className="m"><span title="Rupees in the purse">{rs(c.money)}</span><span title="Real dollars of your AI key, in total">{usd(c.cost)}</span><button onClick={() => { select(c.id); set({ tab: 'log' }) }}><Icon n="list" s={15} /> Log</button></div>
      </article>)}
      {d?.gone?.map(g => <Gone key={g.id} g={g} done={() => setD({ ...d, gone: d.gone.filter(x => x.id !== g.id) })} />)}
      {d && <footer>{d.agents.length > 0 && <small>AI key used by all of them: <b>{usd(d.cost)}</b></small>}{d.agents.length < d.room && <button className="soft" onClick={openAdd}><Icon n="plus" s={16} /> Bring someone</button>}</footer>}
    </div>}
  </section>
}
