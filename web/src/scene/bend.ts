// The server walks on a straight map. The browser bends it: every area is a bay between two headlands,
// so Marine Drive is a real curve. Inland of the lane the city stays a straight grid.
export const BAY = 160, DEEP = 9
const K = (Math.PI * 2) / BAY
/** How much of the curve reaches this row: all of it at the sea, none at Station Road. */
const share = (z: number) => Math.min(1, Math.max(0, (z + 26.6) / 27.6))
export const coast = (x: number) => DEEP * (1 - Math.cos(x * K))
/** Straight map to the drawn world. turn is added to the facing of anything that stands there. */
export function bend(x: number, z: number) { const s = share(z); return { x, z: z + coast(x) * s, turn: -Math.atan(DEEP * K * Math.sin(x * K) * s) } }
export const bendZ = (x: number, z: number) => z + coast(x) * share(z)
/** The drawn world back to the straight map. */
export function flat(x: number, z: number) { const c = coast(x); return z <= -26.6 ? z : z >= 1 + c ? z - c : (z - c * 26.6 / 27.6) / (1 + c / 27.6) }
