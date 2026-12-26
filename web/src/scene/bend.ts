// The server walks on a straight map. In the older part of the city the browser bends it: every area is a bay between two
// headlands, so Marine Drive is a real curve. Inland of the lane the city stays a straight grid. North of it lies the real
// map, which is drawn exactly as it is.
export const BAY = 160, DEEP = 9
/** Everything north of this x is on the real map. */
export const EDGE = -1050
const K = (Math.PI * 2) / BAY
/** The point of the map that lies at 0, 0 for the graphics chip. Virar is 65 km from the first station, and the chip only counts well close to zero. */
export const origin = { x: 0, z: 0 }
export const isReal = (x: number) => x < EDGE
/** How much of the curve reaches this row: all of it at the sea, none at Station Road. */
const share = (z: number) => Math.min(1, Math.max(0, (z + 26.6) / 27.6))
export const coast = (x: number) => DEEP * (1 - Math.cos(x * K))
/** Map to the drawn world. turn is added to the facing of anything that stands there. */
export function bend(x: number, z: number) { if (x < EDGE) return { x, z, turn: 0 }; const s = share(z); return { x, z: z + coast(x) * s, turn: -Math.atan(DEEP * K * Math.sin(x * K) * s) } }
export const bendZ = (x: number, z: number) => z + coast(x) * share(z)
/** The drawn world back to the straight map, in the older part. */
export function flat(x: number, z: number) { const c = coast(x); return z <= -26.6 ? z : z >= 1 + c ? z - c : (z - c * 26.6 / 27.6) / (1 + c / 27.6) }
