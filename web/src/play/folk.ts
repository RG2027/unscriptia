import { create } from 'zustand'
import { get, set, toast, world, type Agent, type Thing } from '../net'
import { rs } from '../rupees'
import { foot } from '../scene/foot'
import { flatSeen, seen } from '../scene/People'
import { act } from '../scene/play'
import { shown } from '../scene/shown'
import { mine } from './line'

// The people of the city and the viewer's own character: who stands beside him, how well they know each other, and what they do together. What they say and do comes from the server (api/ties.py); nobody's AI is asked.
type Folk = { /** Who is beside him now, and with whom he talks. */ near: string; who: string; /** What was said last in this talk. */ said: { ask: string; text: string }[]; ties: Record<string, number>; busy: boolean }
export const useFolk = create<Folk>(() => ({ near: '', who: '', said: [], ties: {}, busy: false }))
/** What one can ask, in the words of the button. */
export const ASKS: [id: string, text: string][] = [['how', 'How are you?'], ['work', 'What do you do?'], ['news', 'What is new?'], ['eat', 'Where can I eat?'], ['friend', 'Who are your friends?'], ['dream', 'What do you dream of?']]
export const HIRED = 300
export const LEVEL = (n: number) => n >= 7 ? 'Close friends' : n >= 3 ? 'Friends' : n >= 1 ? 'You know each other' : 'You have not met yet'
/** How many hearts of five. */
export const hearts = (n: number) => Math.min(5, Math.ceil(n / 2))
const BUSY = new Set(['sleep', 'rough', 'hospital', 'jail', 'stopped', 'build', 'court', 'film'])
const open = (a: Agent) => !BUSY.has(a.act.kind) && !(a.act.kind === 'talk' && a.act.with) && !a.act.by && !a.act.ride && !a.stopped
/** Who goes along with him. */
export const company = () => mine.id ? [...world.agents.values()].filter(a => a.act.kind === 'along' && a.act.with === mine.id) : []
export const own = (id: string) => !!get().me?.agents.includes(id)
/** The nearest person within reach, and rather the one before his eyes than the one behind his back. */
export function nearest(): string {
  const s = get(), room = !!s.room; if (s.aboard) return ''; const x = room ? shown.x : foot.x, z = room ? shown.z : foot.z, turn = room ? shown.turn : foot.turn; if (room && shown.where !== 'room') return ''
  let best = '', b = room ? 3.4 : 3.8
  for (const a of world.agents.values()) { const v = seen.get(a.id), f = flatSeen.get(a.id); if (!v || !f || f.x > 9e5 || !open(a)) continue; const d = Math.hypot(v.x - x, v.z - z); if (d > b) continue; const off = Math.abs(Math.atan2(Math.sin(Math.atan2(v.x - x, v.z - z) - turn), Math.cos(Math.atan2(v.x - x, v.z - z) - turn))), e = d + off * .5 - (a.id === useFolk.getState().near ? .8 : 0) + (a.act.kind === 'along' ? 2 : 0); if (e < b) { b = e; best = a.id } }
  return best
}
/** A stall that one of the people has built, if he stands at it. */
export function stand(): Thing | null {
  const s = get(); if (s.room || s.aboard) return null; let best: Thing | null = null, b = 5
  for (const t of world.things.values()) { if (!t.item) continue; const d = Math.hypot(t.x - foot.x, t.z - foot.z); if (d < b) { b = d; best = t } } return best
}
/** What the server says to it. Set by play/now.ts, which hands over the life with every wish. */
export type Answer = { say?: string; text?: string; goal?: { name: string; x: number; z: number }; got?: { item: string; food: number } }
export const wire = { ask: null as ((more: object) => Promise<Answer | false>) | null }
async function wish(more: object): Promise<Answer | false> { if (useFolk.getState().busy || !wire.ask) return false; useFolk.setState({ busy: true }); try { return await wire.ask(more) } finally { useFolk.setState({ busy: false }) } }
const first = (id: string) => world.agents.get(id)?.name.split(' ')[0] ?? 'They'
const said = (ask: string, text?: string) => text && useFolk.setState(s => ({ said: [...s.said, { ask, text }].slice(-3) }))
/** Begins a talk: he greets, and is greeted. */
export function greet(id: string) { if (!id || !world.agents.has(id)) return; useFolk.setState({ who: id, said: [] }); set({ dialog: 'folk', sel: null, follow: false }); act('namaste'); void wish({ do: 'talk', who: id, say: 'hello' }).then(r => r ? said('', r.say) : get().dialog === 'folk' && set({ dialog: null })) }
export async function question(id: string, ask: string, text: string) { const r = await wish({ do: 'talk', who: id, say: ask }); if (r) { said(text, r.say); if (r.goal) toast(`An arrow shows the way to ${r.goal.name}.`) } }
export async function present(id: string, n: number) { const r = await wish({ do: 'give', who: id, n }); if (r) { said(`${rs(n)}, for you.`, r.say); act('namaste') } return !!r }
export async function hire(id: string) { const r = await wish({ do: 'hire', who: id }); if (r) { set({ dialog: null }); toast(`${first(id)} works at your stall now, and it sells better.`) } }
export async function come(id: string) { const r = await wish({ do: 'along', who: id }); if (r) { set({ dialog: null }); toast(`${first(id)} goes along with you, on foot and by train, for about a quarter of an hour.`) } }
export async function bye(id: string) { const r = await wish({ do: 'part', who: id }); if (r) { set({ dialog: null }); act('wave') } }
/** His own people come to him from wherever they are. */
export async function call(id: string) { const r = await wish({ do: 'call', who: id }); if (r && r.text) toast(r.text) }
export const trade = (t: Thing) => wish({ do: 'buy', who: t.id })
export const helped = (t: Thing) => wish({ do: 'help', who: t.id })
