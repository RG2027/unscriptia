import { create } from 'zustand'

// The accounts of the viewer's own character, as the server last told them (server/unscriptia/api/bank.py). Nothing is counted here but what one sees before a step: how large an instalment would be, and what a deposit brings.
export type Bank = { /** The day on which his card was made, or 0. */ card: number; score?: number; sav?: { n: number; acc: number } | null; cur?: { n: number } | null; /** Seconds of a month at the bank. */ month?: number; atm?: { day: number; free: number }
  fds?: { i: number; n: number; m: number; rate: number; left: number; now: number; end: number }[]; loan?: { n: number; left: number; emi: number; missed: number; late?: boolean; due: number } | null; most?: number; why?: string; book?: { d: number; k: 'sav' | 'cur'; n: number; t: string; b: number }[] }
export const useBank = create<{ b: Bank | null }>(() => ({ b: null }))
/** The same numbers as on the server. */
export const SAVINGS = .03, FIXED: Record<number, number> = { 3: .055, 6: .065, 12: .0725 }, LOAN = .12, KEEP = 5000, ONCE = 10000, FEE = 23
export const emi = (n: number, months: number) => { const r = LOAN / 12, q = (1 + r) ** months; return Math.ceil(n * r * q / (q - 1)) }
export const ripe = (n: number, months: number) => Math.round(n * (1 + FIXED[months] / 4) ** (months / 3))
/** A time as one says it: 40 minutes, 20 hours, 3 days. */
export function lasts(s: number) { const m = Math.ceil(s / 60), h = Math.round(s / 3600); return m < 90 ? `${Math.max(1, m)} ${m === 1 ? 'minute' : 'minutes'}` : h < 48 ? `${h} hours` : `${Math.round(h / 24)} days` }
export const percent = (r: number) => `${Math.round(r * 10000) / 100}%`
/** What one thinks of a score. */
export const rated = (n: number) => n >= 800 ? 'very good' : n >= 700 ? 'good' : n >= 600 ? 'fair' : 'poor'
