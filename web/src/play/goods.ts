// What somebody owns: vehicles, homes and fine things to wear. The server keeps it and does every step (server/unscriptia/api/goods.py); here are the same prices, and words for them.
import type { Own } from './wheel.ts'

export type Vehicle = 'scooter' | 'auto' | 'car' | 'vayu' | 'mahal'
export type Wear = 'shades' | 'watch' | 'chain' | 'suit' | 'sherwani'
export type Good = { /** Its number among his things. */ i: number; k: Vehicle | Wear | 'home'; /** What it cost, and what one gets for it today. */ n: number; back: number; /** The day of the city. */ d: number; tone?: number; x?: number; z?: number; at?: string }
export const VEHICLES: Record<Vehicle, number> = { scooter: 18000, auto: 45000, car: 120000, vayu: 1200000, mahal: 1600000 }
export const WEAR: Record<Wear, number> = { shades: 900, watch: 12000, chain: 35000, suit: 6000, sherwani: 9000 }
export const HOME = 250000, SHARE = { home: .9, vehicle: .6, wear: .4 }, MOST = { home: 3, vehicle: 5, wear: 5 }
/** Which part of a look each of them is. */
export const WORN: Record<Wear, [part: string, value: string]> = { shades: ['glasses', 'shades'], watch: ['extra', 'watch'], chain: ['extra', 'chain'], suit: ['top', 'suit'], sherwani: ['top', 'sherwani'] }
export const NAMES: Record<Vehicle | Wear | 'home', string> = { scooter: 'Scooter', auto: 'Rickshaw', car: 'Car', vayu: 'Rajhans Vayu', mahal: 'Rajhans Mahal', shades: 'Sunglasses', watch: 'Gold watch', chain: 'Gold chain', suit: 'Suit', sherwani: 'Sherwani', home: 'A home' }
export const TELLS: Record<Vehicle | Wear, string> = { scooter: 'Yours for good, and through everywhere', auto: 'Earns with every passenger', car: 'Four seats and a dry roof', vayu: 'Long, low and quick, for two', mahal: 'The big quiet one, with gold along its side', shades: 'Against the sun of May', watch: 'It shows the time of Mumbai, and more', chain: 'It is heavy, and everybody sees it', suit: 'With a white shirt and a tie', sherwani: 'For weddings, and for the day after a good deal' }
/** How a vehicle drives, and where its paints begin in the list of its kind (wheel.ts): what others see is only the number of a paint. */
export const DRIVES: Record<Vehicle, { kind: Own; from: number }> = { scooter: { kind: 'scooter', from: 0 }, auto: { kind: 'auto', from: 0 }, car: { kind: 'car', from: 0 }, vayu: { kind: 'car', from: 4 }, mahal: { kind: 'car', from: 8 } }
export const sort = (k: string): 'vehicle' | 'wear' | 'home' | null => Object.hasOwn(VEHICLES, k) ? 'vehicle' : Object.hasOwn(WEAR, k) ? 'wear' : k === 'home' ? 'home' : null
/** Homes cost most at the southern tip, and less with every kilometre from it. */
export const rate = (x: number, z: number) => .45 + 3.2 * Math.exp(-Math.hypot(x + 7000, z) / 14000)
export const tenth = (n: number) => Math.round(n * 10) / 10
export const price = (k: string, x = 0, z = 0) => VEHICLES[k as Vehicle] ?? WEAR[k as Wear] ?? Math.floor(HOME * rate(tenth(x), tenth(z)) / 5000 + .5) * 5000
export const worth = (g: Good[]) => g.reduce((n, q) => n + q.back, 0)
/** Is the house at this spot his own? */
export const isHome = (g: Good[], x: number, z: number, far = 4) => g.find(q => q.k === 'home' && Math.hypot(q.x! - x, q.z! - z) < far)
/** What came from the server: only things that make sense. */
export const whole = (v: unknown): Good[] => Array.isArray(v) ? (v as Good[]).filter(q => q && Number.isInteger(q.i) && sort(q.k) && Number.isFinite(q.n) && Number.isFinite(q.back) && (q.k !== 'home' || Number.isFinite(q.x) && Number.isFinite(q.z))).slice(0, 20) : []
