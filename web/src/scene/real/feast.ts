import { world } from '../../net'

// What the server says about events and festivals. Small, so that the page knows it before the scenes (events.ts) are loaded.
export type Meeting = { id: string; text?: string; name?: string; kind?: string; at: number; until: number; x: number; z: number; guests?: string[] }
export type Fest = { id: string; name?: string; from: number; until: number } | null
/** The server's lists, which old servers do not send. */
export const told = () => world as unknown as { meetings?: Map<string, Meeting>; festival?: Fest }
export const festival = (t: number) => { const f = told().festival; return f && t > f.from - 300 && t < f.until ? f.id : '' }
