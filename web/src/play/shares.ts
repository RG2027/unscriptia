import { create } from 'zustand'
import { api } from '../net'
import { HOUSES } from './houses'

// The share market. The server alone knows the prices and takes each step (server/unscriptia/api/shares.py).
export type Price = { /** What a share costs now. */ p: number; /** What the house has taken today. */ took: number; /** Of each day before: the last price, and the takings. */ d: [number, number][]; /** The most that one may hold. */ most: number }
export type Market = { houses: Record<string, Price>; told: { h: string; t: string; up: boolean; d: number }[]; fee: number; few: number; gift: number }
export type Held = Record<string, { n: number; cost: number }>
export const useShares = create<{ m: Market | null; own: Held }>(() => ({ m: null, own: {} }))
const good = (m: Market | undefined): m is Market => !!m?.houses && HOUSES.every(q => m.houses[q.id]?.p > 0)
/** What the server says. */
export function prices(t: { market?: Market & { own?: Held }; shares?: Held }) { if (t.shares) useShares.setState({ own: t.shares }); if (good(t.market)) useShares.setState({ m: t.market, ...(t.market.own && { own: t.market.own }) }) }
let asked = -1e9
/** The board, for everybody who looks. */
export async function look(fresh = false) { const t = performance.now(); if (t - asked < (fresh ? 4000 : 240000)) return; asked = t; try { const m = await api<Market>('/market'); if (good(m)) useShares.setState({ m }) } catch { /* the next time */ } }
export const fee = (m: Market, n: number) => Math.max(m.few, Math.ceil(n * m.fee))
export const held = (m: Market | null, own: Held) => m ? Object.entries(own).reduce((n, [k, q]) => n + q.n * (m.houses[k]?.p ?? 0), 0) : Object.values(own).reduce((n, q) => n + q.cost, 0)
/** How much a price has moved since a day, as 0.03 for three in a hundred. */
export const moved = (q: Price, days = 1) => { const was = q.d.at(-days)?.[0]; return was ? q.p / was - 1 : 0 }
export const pct = (v: number) => `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v * 100).toFixed(1)}%`
