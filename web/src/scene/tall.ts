/** How many floors a school of this height has. Apart from the plans, so that the city can say it without loading them. */
export const floorsIn = (h: number) => Math.max(1, Math.min(8, Math.round(h / 3.6)))
/** How many floors a house with homes has. */
export const storeys = (h: number) => Math.max(1, Math.round((h - .5) / 3.05))
/** Of a high house one can choose among eight floors: which one the k-th of them is, counted from the ground. */
export const nth = (h: number, k: number) => { const n = storeys(h); return n <= 8 ? Math.min(k, n - 1) : [0, 1, 2, 3, Math.round(n * .35), Math.round(n * .55), Math.round(n * .78), n - 1][Math.max(0, Math.min(7, k))] }
