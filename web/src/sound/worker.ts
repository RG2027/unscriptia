import { SOUNDS } from './synth'

// Computes the sounds, one after the other, and hands them to the page.
onmessage = (e: MessageEvent<number>) => { for (const [name, make] of Object.entries(SOUNDS)) { const data = make(e.data); (postMessage as (m: unknown, t: Transferable[]) => void)({ name, data }, data.map(d => d.buffer)) } }
