import { create } from 'zustand'
import { get, set, toast } from '../net'
import { rs } from '../rupees'

// The phone of the viewer's own character: whom he can reach, what was paid and who called. The server keeps it and does every step (server/unscriptia/api/phone.py). All words of a call are written here beforehand: nobody types and nobody is heard.
export const PAY = 'Chhutta Pay'
export type Contact = { id: string; name: string; on: boolean }
export type Logged = { d: number; k: 'paid' | 'in' | 'out'; who: string; n: number; t: string }
export type Phone = { contacts: Contact[]; log: Logged[]; /** Rupees that can still go out today. */ left: number }
export type Ring = { id: string; name: string; say: string; x?: number; z?: number; from: number }
export const usePhone = create<{ p: Phone | null; /** Somebody rings. */ ring: Ring | null; /** Somebody asks for his number. */ ask: { id: string; name: string } | null; /** He rings somebody, and what came of it. */ out: { id: string; name: string; say: string; answer: string } | null; fresh: number }>(() => ({ p: null, ring: null, ask: null, out: null, fresh: 0 }))
/** What one says, and what it asks of the other. */
export const SAYS: Record<string, string> = { come: 'Come over to me, will you?', where: 'Where are you just now?', work: 'I have work for you. Interested?', ride: 'Let us go for a ride.', thanks: 'Thank you for everything.', bye: 'I have to go now. Bye!' }
export const ANSWERS: Record<string, string> = { coming: 'I am on my way.', later: 'Not now. Later.', here: 'I am here, I show you where.', yes: 'Yes, gladly.', no: 'Not today, sorry.', welcome: 'Always!' }
/** Which answers fit. */
export const FITS: Record<string, string[]> = { come: ['coming', 'later'], where: ['here', 'later'], work: ['yes', 'no'], ride: ['yes', 'coming', 'later'], thanks: ['welcome'], bye: ['welcome'] }
export type Told = Partial<Phone> & { ask?: { id: string; name: string }; call?: Omit<Ring, 'from'>; answer?: { id: string; name: string; say: string; x?: number; z?: number }; say?: string }
/** What the server says of the phone. goal: an arrow to a place. */
export function hears(t: Told, goal: (name: string, x: number, z: number) => void) {
  const { contacts, log, left } = t; if (contacts && log && left !== undefined) usePhone.setState({ p: { contacts, log, left } })
  if (t.ask) usePhone.setState({ ask: t.ask }); if (t.say) toast(t.say)
  if (t.call && SAYS[t.call.say]) { const ring = { ...t.call, from: performance.now() }; usePhone.setState(s => ({ ring, fresh: s.fresh + 1 })); window.setTimeout(() => usePhone.getState().ring === ring && usePhone.setState({ ring: null }), 24000) }
  if (t.answer && ANSWERS[t.answer.say]) { const a = t.answer, o = usePhone.getState().out; if (o?.id === a.id) usePhone.setState({ out: { ...o, answer: a.say } }); if (o?.id !== a.id || get().dialog !== 'phone') toast(`${a.name}: "${ANSWERS[a.say]}"`); if (a.x !== undefined && a.z !== undefined) { goal(a.name, a.x, a.z); set({ dialog: null }) } }
}
/** A line of the list, in words. */
export const worded = (q: Logged) => q.k === 'paid' ? q.n < 0 ? `Paid ${rs(-q.n)}` : `Got ${rs(q.n)}` : `${q.k === 'in' ? 'Called you' : 'You called'}: "${SAYS[q.t] ?? ''}"`
