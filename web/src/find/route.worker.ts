import { Graph, type Bridge, type Mode } from './graph'

// Finds the way along the streets, away from the page. The tiles it fetches are the same that the city is drawn from, so the browser often has them already.
export type Ask = { id: number; base: string; has: string; bridges: Bridge[]; from: [number, number]; to: [number, number]; mode: Mode }
let graph: Graph | null = null, base = '';
self.onmessage = async (e: MessageEvent<Ask>) => {
  const { id, from, to, mode } = e.data
  try {
    if (!graph || base !== e.data.base || graph.loaded > 900) { const has = new Set(e.data.has.split(' ')); base = e.data.base; graph = new Graph(async k => { if (!has.has(k)) return null; const r = await fetch(`${e.data.base}/${k}.bin`); if (!r.ok) throw new Error('A part of the map did not load. Try again.'); return r.arrayBuffer() }, e.data.bridges) }
    ;(self as unknown as Worker).postMessage({ id, way: await graph.route(from, to, mode) })
  } catch (x) { (self as unknown as Worker).postMessage({ id, error: (x as Error).message }) }
}
