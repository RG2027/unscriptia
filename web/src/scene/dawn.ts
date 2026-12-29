import { during } from './dabba'

// The city before it wakes up: papers sorted on the pavement by the station, milk put down at the shops, and men who bring both, and bread, from door to door. All pure, in the hours of the city's clock.
//
// The paper is there every day, and so is the milk. Since July 2026 no loose milk may be sold in Maharashtra, so nobody pours it out of a can: it comes in sealed pouches.

/** Where the papers are sorted. For CSMT it is written down; the others are big stations where it is likely. */
export const PAPERS = [{ area: 'csmt', corr: 'C' }, { area: 'churchgate', corr: 'W' }, { area: 'dadar2', corr: 'W' }, { area: 'andheri', corr: 'W' }, { area: 'borivali2', corr: 'W' }, { area: 'ghatkopar', corr: 'C' }, { area: 'thane', corr: 'C' }] as const
/** They sort. */
export const SORT = [4.25, 6.25] as const
/** The milk is unloaded. */
export const MILK = [4.5, 6.2] as const
export type Load = 'paper' | 'milk' | 'bread'
const HOURS: Record<Load, readonly [number, number]> = { paper: [5.2, 7.6], milk: [5, 7.8], bread: [5.6, 8.2] }
/** What the man with the number n carries, and whether he is out at this hour. */
export const loadOf = (n: number): Load => (['paper', 'milk', 'paper', 'bread', 'milk'] as const)[n % 5]
export const rides = (n: number, hour: number) => during(hour, HOURS[loadOf(n)])
/** How much of it he still has: 1 when he sets out, 0 at the end of his hours. */
export const left = (n: number, hour: number) => { const [a, b] = HOURS[loadOf(n)]; return Math.min(1, Math.max(0, (b - hour) / (b - a))) }
/** How many piles lie on the ground and how many people sit at them, of ten: it grows as the papers arrive and is gone when the last one rides off. */
export const busy = (hour: number) => !during(hour, SORT) ? 0 : Math.min(1, (hour - SORT[0]) / .3, (SORT[1] - hour) / .5)
/** The man who carries crates from the tempo to the pavement: how far he is on his way (0 at the tempo, 1 at the pile), whether he goes back, and whether he has a crate. */
export function carry(t: number): { u: number; back: boolean; walks: boolean } { const s = ((t % 11) + 11) % 11; return s < 3 ? { u: s / 3, back: false, walks: true } : s < 5.5 ? { u: 1, back: false, walks: false } : s < 8.5 ? { u: 1 - (s - 5.5) / 3, back: true, walks: true } : { u: 0, back: true, walks: false } }
/** The ground where they sit now, for the stalls of the street (street.ts). */
export const ground: { now: [number, number][] } = { now: [] }
