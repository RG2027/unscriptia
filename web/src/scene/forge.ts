import * as THREE from 'three'
import { maker } from './character'
import type { Flat, Job, Made } from './forge.work'
import { mason } from './real/landmarks'

// People and landmarks are made of thousands of small parts. Putting one together takes 10 to 100 milliseconds, so a worker does it and the picture goes on.
let worker: Worker | null = null, n = 0, alive = false, own = false
const line = new Map<number, { job: Job; done: (m: Made | null) => void }>()
/** Where no worker answers, the page makes them itself, one after the other. */
async function alone() {
  if (own) return; own = true; worker?.terminate(); worker = null
  while (line.size) { const [k, q] = line.entries().next().value!; line.delete(k); let m: Made | null = null; try { m = (await import('./forge.work')).work(q.job) } catch (e) { console.error(e) } q.done(m); await new Promise(f => setTimeout(f, 60)) } own = false
}
function forge(job: Job): Promise<Made | null> {
  return new Promise(done => {
    line.set(++n, { job, done })
    if (!worker && !own && !alive) try { worker = new Worker(new URL('./forge.worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = e => { alive = true; const q = line.get(e.data.n); line.delete(e.data.n); q?.done(e.data.made) }; worker.onerror = () => { alive = true; void alone() }; setTimeout(() => { if (!alive) { alive = true; void alone() } }, 6000) } catch { alive = true }
    if (worker) worker.postMessage({ n, job }); else void alone()
  })
}
function shape(f: Flat) { const g = new THREE.BufferGeometry(); for (const [k, a, s, one] of f.at) g.setAttribute(k, new THREE.BufferAttribute(a, s, one)); if (f.i) g.setIndex(new THREE.BufferAttribute(f.i, 1)); return g }
maker.body = (look, q) => forge({ look, q }).then(m => m?.body ? shape(m.body) : null)
mason.make = j => forge(j).then(m => m && { signs: m.signs ?? [], woods: m.woods ?? [], parts: { solid: m.solid && shape(m.solid), glow: m.glow && shape(m.glow), leaf: m.leaf && shape(m.leaf) } })
