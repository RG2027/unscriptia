import { addAfterEffect, addEffect } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { chip, get, rank, RANK_NAMES, set } from '../net'
import { gate } from '../scene/gate'
import { LIMIT } from '../scene/beat'
import { pace } from '../scene/Pace'
import { stands, state } from '../scene/real/tiles'

// The page at /?speed: flies through six places at the quality that is set and says how fluent they were. It needs nothing but the browser.
/** Station, camera from there, what it looks at, and how it is called in the list. */
const PLACES: [string, number[], string][] = [['andheri', [38, 17, 46, -6, 3, 0], 'station'], ['dadar2', [-65, 1.8, 87.9, -85.7, 1.9, 72.2], 'street'], ['csmt', [45, 60, 90, 0, 0, 20], 'above'], ['kurla', [38, 17, 46, -6, 3, 0], 'station'], ['churchgate', [-41.1, 1.8, -110.6, -41.6, 1.9, -84.6], 'street'], ['borivali2', [90, 60, 90, 0, 0, 20], 'above']]
type Row = { name: string; view: string; mid: number; low: number; jerk: number; work: number; chip: number; k: number; calls: number; wait: number }
const rest = (ms: number) => new Promise(r => setTimeout(r, ms)), at = (a: number[], q: number) => a[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0
/** How long the graphics chip itself works on one picture, in milliseconds, where the browser tells it (EXT_disjoint_timer_query_webgl2). One picture out of four is timed. */
export class ChipClock {
  private g: WebGL2RenderingContext | null = null; private x: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null; private on: WebGLQuery | null = null; private out: WebGLQuery[] = []; private n = 0; took: number[] = []
  begin(gl?: { getContext(): unknown }) { if (!this.g && gl) { this.g = gl.getContext() as WebGL2RenderingContext; this.x = this.g.getExtension('EXT_disjoint_timer_query_webgl2') } const g = this.g, x = this.x; if (!g || !x || this.on || this.n++ % 4 || this.out.length > 8) return; this.on = g.createQuery(); if (this.on) g.beginQuery(x.TIME_ELAPSED_EXT, this.on) }
  end() {
    const g = this.g, x = this.x; if (!g || !x) return; if (this.on) { g.endQuery(x.TIME_ELAPSED_EXT); this.out.push(this.on); this.on = null }
    const q = this.out[0]; if (q && g.getQueryParameter(q, g.QUERY_RESULT_AVAILABLE)) { this.out.shift(); if (!g.getParameter(x.GPU_DISJOINT_EXT)) this.took.push(g.getQueryParameter(q, g.QUERY_RESULT) / 1e6); g.deleteQuery(q) }
  }
}
type Town = { look: (...n: number[]) => void; gl: { getContext(): unknown; info: { autoReset: boolean; reset(): void; render: { calls: number; triangles: number }; memory: { geometries: number; textures: number } }; domElement: HTMLCanvasElement; getPixelRatio(): number } }

export function Speed() {
  const [rows, add] = useState<Row[]>([]), [now, say] = useState('Waiting for the city'), [done, end] = useState(false), [copied, copy] = useState(false), first = useRef(0)
  useEffect(() => {
    let gone = false, t0 = 0, work: number[] = []; const clock = new ChipClock(), town = () => (window as unknown as { town?: Town }).town, undo = [addEffect(() => { t0 = performance.now(); clock.begin(town()?.gl) }), addAfterEffect(() => { work.push(performance.now() - t0); clock.end() })]
    const run = async () => {
      while (!gone && !(get().ready && town())) await rest(200); first.current = Math.round(performance.now()); pace.hold = pace.free = true; let level: string = '', got: Row[] = []
      for (let i = 0; i < PLACES.length; i++) {
        // It measures the finished picture: never while shaders are still being built, and from the start again when the quality was changed.
        for (const t = performance.now(); !gone && performance.now() - t < 20000 && (gate.shut || gate.late || gate.seen < 60);) await rest(150); if (!i || level !== rank()) { level = rank(); i = 0; got = []; add(got); await rest(1500) }
        const [id, v, view] = PLACES[i], a = get().layout!.areas.find(q => q.id === id); if (gone || !a) continue; const x = a.x, z = a.platform.z, name = a.name; say(`Flying to ${name}`); window.dispatchEvent(new Event('wheel')); set({ follow: false, sel: null, director: null })
        const L = Math.hypot(v[0] - v[3], v[2] - v[5]), turn = Math.atan2(v[0] - v[3], v[2] - v[5]), go = (d: number) => view === 'street' ? town()!.look(x + v[0], v[1], z + v[2], x + v[0] - Math.sin(turn + d) * L, v[4], z + v[2] - Math.cos(turn + d) * L) : town()!.look(x + v[3] + Math.sin(turn + d) * L, v[1], z + v[5] + Math.cos(turn + d) * L, x + v[3], v[4], z + v[5])
        pace.frames = []; pace.keep = true; go(0); const from = performance.now(); let calm = 0; while (!gone && performance.now() - from < 15000 && calm < 6) { await rest(150); calm = stands(get().layout!, x, z) && !state.waiting && !gate.shut && !gate.late ? calm + 1 : 0 } const jerk = Math.max(0, ...pace.frames), wait = performance.now() - from
        say(`Measuring ${name}`); pace.frames = []; work = []; clock.took = []; const info = town()!.gl.info; info.autoReset = false; let n = 0, k = 0, calls = 0; const t1 = performance.now()
        await new Promise<void>(end => { const step = () => { const t = performance.now() - t1; k += info.render.triangles; calls += info.render.calls; info.reset(); n++; if (gone || t > 5000) return end(); go(t / 5000 * .9); requestAnimationFrame(step) }; info.reset(); requestAnimationFrame(step) }); info.autoReset = true
        const f = pace.frames.slice(2).sort((a, b) => a - b); pace.keep = false; if (gone || !f.length || level !== rank() || gate.shut) { if (!gone) i--; continue }
        add(got = [...got, { name, view, mid: 1000 / at(f, .5), low: 1000 / at(f, .98), jerk, work: at([...work].sort((a, b) => a - b), .5), chip: at([...clock.took].sort((a, b) => a - b), .5), k: k / n / 1000, calls: calls / n, wait: wait / 1000 }])
      }
      pace.hold = pace.free = false; if (!gone) { say('Done'); end(true) }
    }; run()
    return () => { gone = true; pace.hold = pace.free = pace.keep = false; undo.forEach(f => f()) }
  }, [])
  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory, g = (window as unknown as { town?: Town }).town?.gl, all = [...rows].sort((a, b) => a.mid - b.mid), n = (v: number) => Math.round(v)
  const facts = [`Chip: ${chip || 'not told'}`, `Quality: ${RANK_NAMES[rank()]}${get().quality === 'auto' ? ' (automatic)' : ''}, ${g ? `${g.domElement.width} x ${g.domElement.height}` : ''}, ${navigator.hardwareConcurrency ?? '?'} processor threads`, `Memory of the page: ${mem ? n(mem.usedJSHeapSize / 1e6) + ' MB' : 'not told by this browser'}`, `First view after ${(first.current / 1000).toFixed(1)} s`]
  /** What the city takes of the chip when one simply looks at it, with the limit of this quality. */
  const own = LIMIT[rank()], slowest = Math.max(0, ...rows.map(r => r.chip)), load = slowest ? Math.min(100, n(slowest * Math.min(own, 60) / 10)) : 0
  if (own !== Infinity) facts.push(`Measured without a limit. In the city it stops at about ${own} pictures a second`); if (load) facts.push(`Graphics chip busy at the heaviest place: about ${load}%`)
  const text = () => ['Unscriptia speed check', ...facts, ...rows.map(r => `${r.name} (${r.view}): ${n(r.mid)} frames/s, worst ${n(r.low)}; ${n(r.k)}k triangles, ${n(r.calls)} draws, script ${r.work.toFixed(1)} ms, chip ${r.chip ? r.chip.toFixed(1) + ' ms' : 'not told'}, loaded in ${r.wait.toFixed(1)} s, longest pause ${n(r.jerk)} ms`)].join('\n')
  const send = () => { const t = text(), ok = () => { copy(true); setTimeout(() => copy(false), 2000) }; navigator.clipboard?.writeText(t).then(ok, () => {}) ?? (() => { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); ok() })() }
  return <section className="speed" aria-label="Speed check">
    <h2>Speed check</h2><p>{done && all.length ? `Middle ${n(all[all.length >> 1].mid)} frames a second, worst ${n(Math.min(...all.map(r => r.low)))}.` : `${now} (${Math.min(rows.length + 1, PLACES.length)} of ${PLACES.length}). Leave this page in front.`}</p>
    <table><thead><tr><th>Place</th><th>Frames/s</th><th>Worst</th></tr></thead><tbody>{rows.map(r => <tr key={r.name}><td>{r.name}, {r.view}</td><td>{n(r.mid)}</td><td>{n(r.low)}</td></tr>)}</tbody></table>
    {done && <>{facts.map(q => <p key={q} className="fact">{q}</p>)}<button className="main" onClick={send}>{copied ? 'Copied' : 'Copy the result'}</button></>}
  </section>
}
