import { create } from 'zustand'
import { api } from '../net'

// What the paper writes about those who play, and the mayor whom they elect (server/unscriptia/api/fame.py). What a mayor has promised holds for a week of the city.
export type Perk = 'rides' | 'school' | 'doctor' | 'points'
export const PERKS: Record<Perk, [name: string, does: string, icon: string]> = {
  rides: ['Free rides', 'Trains, the metro, buses and ferries cost nothing for those who play.', 'train'], school: ['Cheaper courses', 'Every lesson costs a quarter less.', 'school'],
  doctor: ['Doctor for a half', 'A doctor and medicine cost a half.', 'cross'], points: ['Double points', 'Teams get twice the points for what they win.', 'cup'],
}
export type Fame = { lines: { t: string; name: string; d: number }[]; mayor: { id: string; name: string; perk: Perk; n: number } | null; /** Seconds until the votes are counted. */ left: number; voted: number; stand: { id: string; name: string; perk: Perk }[]; /** For whom he has voted. */ mine?: string }
export const useFame = create<{ f: Fame | null; /** When the votes are counted, on the clock of this page. */ ends: number }>(() => ({ f: null, ends: 0 }))
const clock = () => performance.now() / 1000
export function renown(t: { fame?: Fame }) { if (t.fame?.lines && t.fame.stand) useFame.setState({ f: t.fame, ends: clock() + t.fame.left }) }
let asked = -1e9
/** The board, for everybody who looks. */
export async function look() { const t = performance.now(); if (t - asked < 5000) return; asked = t; try { const f = await api<Fame>('/fame'); renown({ fame: { ...f, mine: useFame.getState().f?.mine } }) } catch { /* the next time */ } }
/** Does the mayor's promise make this cheaper? After the week it no longer holds, also on a page that has not heard of it. */
export const holds = (p: Perk) => { const { f, ends } = useFame.getState(); return f?.mayor?.perk === p && clock() < ends }
export const lessonAt = (n: number) => holds('school') ? Math.round(n * .75) : n
export const doctorAt = (n: number) => holds('doctor') ? Math.round(n / 2) : n
export const RIDES = ['train', 'metro', 'bus', 'ferry']
export const lasts = (s: number) => s > 5400 ? `${Math.round(s / 3600)} hours` : s > 90 ? `${Math.round(s / 60)} minutes` : 'a minute'
