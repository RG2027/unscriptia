import { DATA } from './pumpdata'

// The petrol pumps of the map, read by the builder (pump.ts), by the landmarks and by the people who stand there. No three.js here.
/** x, z: the middle of the roof in the world. turn: where the front looks. w, d: the roof along the front and in depth. front: free metres from the roof to the road. side: free metres beside it. own: the office that we build, x, z, width and depth from the middle; null where a house of the map stands behind. cut: circles x, z, r without the plain house that was the roof. */
export type Pump = { x: number; z: number; turn: number; w: number; d: number; front: number; side: number; b: string; name: string; own: [number, number, number, number] | null; cut: [number, number, number][] }
export const PUMPS: Pump[] = DATA.map(q => ({ x: q[0], z: q[1], turn: q[2], w: q[3], d: q[4], front: q[5], side: q[6], b: q[7], name: q[8], own: q[9], cut: q[10] }))
/** The islands under the roof, along the road: their middle and their length. */
export function isles(q: Pick<Pump, 'w' | 'd'>) {
  const rows = q.d > 24 ? 3 : q.d > 13.5 ? 2 : 1, n = Math.max(1, Math.min(6, Math.floor((q.w - 1.5) / 7.5))), step = q.w / n, long = Math.min(4.4, step - 2.6, q.w - 2)
  return long < 1.8 ? [] : Array.from({ length: rows * n }, (_, i) => ({ x: (i % n - (n - 1) / 2) * step, z: (Math.floor(i / n) - (rows - 1) / 2) * (q.d / rows), long }))
}
