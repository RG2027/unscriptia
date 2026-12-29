import type { Edge } from './real/tiles'

// Streets where nothing drives for a while: water stands in them, or the fire engine does. Written by Woes (woes.tsx), read by the traffic. No page here.
export const shut = { list: [] as { x: number; z: number; r: number }[], /** Changes with the list. */ key: '', /** The lane that a procession walks through (real/rites.ts). */ more: [] as { x: number; z: number; r: number }[] }
/** Does this piece of road lie in such a place? ox, oz: the middle of its tile. */
export const closed = (e: Pick<Edge, 'p'>, ox: number, oz: number) => shut.list.length + shut.more.length > 0 && [...shut.list, ...shut.more].some(s => { const p = e.p, n = p.length / 2; for (let i = 0; i < n; i++) { const x = p[i * 2], z = p[i * 2 + 1], j = Math.min(n - 1, i + 1), dx = p[j * 2] - x, dz = p[j * 2 + 1] - z, L = dx * dx + dz * dz, k = L ? Math.max(0, Math.min(1, ((s.x - ox - x) * dx + (s.z - oz - z) * dz) / L)) : 0; if (Math.hypot(ox + x + dx * k - s.x, oz + z + dz * k - s.z) < s.r) return true } return false })
/** How far something that lasts from `at` to `until` has come, 0 to 1 and back to 0: water rises quickly and runs off slowly. */
export function swell(t: number, at: number, until: number, up = .14, down = .22) { const L = Math.max(1, until - at), soft = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }; return soft((t - at) / (L * up)) * soft((until - t) / (L * down)) }
