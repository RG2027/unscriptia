import { create } from 'zustand'
import { api } from '../net'
import { counts, type Day, type Kind } from './prices'

// Prices, wages, tax and the city's purse, as the server tells them. They change once a day of the city.
export type Economy = { day: number; level: number; wage: number; price: Record<Kind, number>; days: Day[]; /** The city's purse, and what came in and went out this week. */ chest: number; got: number; gave: number; /** Seconds until the week of the tax is over. */ left: number; /** His own: takings and tax of this week, and why the city does not help him now. */ took?: number; paid?: number; no?: string }
export const useEconomy = create<{ e: Economy | null }>(() => ({ e: null }))
export function costs(t: { economy?: Economy }) { const e = t.economy; if (!e || !Array.isArray(e.days) || !e.price) return; counts(e); useEconomy.setState({ e }) }
let asked = -1e9
/** The board, for everybody who looks. */
export async function look() { const t = performance.now(); if (t - asked < 5000) return; asked = t; try { const e = await api<Economy>('/economy'), was = useEconomy.getState().e; costs({ economy: { ...e, took: was?.took, paid: was?.paid, no: was?.no } }) } catch { /* the next time */ } }
