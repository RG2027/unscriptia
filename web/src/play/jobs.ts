import { create } from 'zustand'
import { api } from '../net'
import { foot } from '../scene/foot'
import { TRADES } from './firm'
import { HOUSES, type House } from './houses'
import { mine } from './line'

// Work in other people's companies: the businesses of the other players, also of those who are away, and the great houses of the city. The list of the businesses comes from the server when somebody begins to play, and then every five minutes.
export type Board = { id: string; kind: string; name: string; level: number; x: number; z: number; face: number; area: string; /** Do they take people on? */ jobs: boolean; /** Who opened it. */ who: string; mates: string[] }
export const useJobs = create<{ list: Board[]; /** Shifts that he has worked in each. */ shifts: Record<string, number> }>(() => ({ list: [], shifts: {} }))
const num = (...v: unknown[]) => v.every(n => typeof n === 'number' && Number.isFinite(n))
/** Was the sheet of his businesses asked for to open one more? */
export const opening = { on: false }
let asked = -1e9, going = false
export async function boards(fresh = false) {
  if (going || !mine.key || performance.now() - asked < (fresh ? 20000 : 300000)) return; going = true; asked = performance.now()
  try { const r = await api<{ firms: Board[] }>('/play/firms'); useJobs.setState({ list: r.firms.filter(b => b && Object.hasOwn(TRADES, b.kind) && num(b.x, b.z, b.face, b.level)) }) } catch { /* the next time */ } going = false
}
/** The business of somebody else before which he stands. */
export function boardHere(): Board | null { let best: Board | null = null, far = 9; for (const b of useJobs.getState().list) { if (b.mates.includes(mine.id)) continue; const d = Math.hypot(b.x - foot.x, b.z - foot.z); if (d < far) { far = d; best = b } } return best }
/** The great house whose door is here. */
export const houseAt = (ids: string[]): House | null => HOUSES.find(q => ids.includes(q.at)) ?? null
