import { work, type Job, type Made } from './forge.work'

self.onmessage = (e: MessageEvent<{ n: number; job: Job }>) => {
  let made: Made | null = null; try { made = work(e.data.job) } catch (x) { console.error(x) }
  const lists = new Set<ArrayBuffer>(); for (const f of made ? [made.body, made.solid, made.glow, made.leaf] : []) if (f) { for (const a of f.at) lists.add(a[1].buffer as ArrayBuffer); if (f.i) lists.add(f.i.buffer as ArrayBuffer) }
  ;(self as unknown as { postMessage(m: unknown, l: ArrayBuffer[]): void }).postMessage({ n: e.data.n, made }, [...lists])
}
export {}
