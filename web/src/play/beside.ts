// Walking beside somebody: where a friend of the city is drawn while he goes along with a player. Every browser works it out for itself, a few steps behind that player and a little to the side, so that the server
// has nothing to say about it. Only numbers, so that the tests read it too.
export type Walk = { x: number; z: number; turn: number; speed: number; /** Metres that he has gone. */ gone: number; /** The way that the other one has taken, a crumb for each metre. */ pts: [number, number][]; on: boolean }
export const begin = (): Walk => ({ x: 0, z: 0, turn: 0, speed: 0, gone: 0, pts: [], on: false })
const turned = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
/** One step of `dt` seconds. host: where the player is and which way he looks. side: 1 to his left, -1 to his right, for the one who comes second. */
export function beside(w: Walk, host: { x: number; z: number; turn: number; speed: number }, side: number, dt: number): Walk {
  const d = Math.hypot(host.x - w.x, host.z - w.z), place = (back: number) => [host.x - Math.sin(host.turn) * back + Math.cos(host.turn) * side * .85, host.z - Math.cos(host.turn) * back - Math.sin(host.turn) * side * .85] as const
  if (!w.on || d > 30) { const [x, z] = place(.9); Object.assign(w, { x, z, turn: host.turn, speed: 0, on: true }); w.pts.length = 0; return w }
  const last = w.pts.at(-1); if (!last || Math.hypot(last[0] - host.x, last[1] - host.z) > 1) { w.pts.push([host.x, host.z]); if (w.pts.length > 60) w.pts.shift() }
  for (let i = w.pts.length - 1; i >= 0; i--) if (Math.hypot(w.pts[i][0] - w.x, w.pts[i][1] - w.z) < .9) { w.pts.splice(0, i + 1); break }
  const close = d < 2.6, [tx, tz] = close ? place(.15) : w.pts[0] ?? [host.x, host.z], far = Math.hypot(tx - w.x, tz - w.z), goes = close ? far > (w.speed ? .18 : .7) : true
  const want = !goes ? 0 : close ? Math.min(Math.max(host.speed, .9), far * 2.4) : Math.min(7.5, Math.max(host.speed, 1.2) + (d - 2.2) * .8); w.speed += (want - w.speed) * Math.min(1, dt * 7); if (!goes && w.speed < .06) w.speed = 0
  if (w.speed) { const a = Math.atan2(tx - w.x, tz - w.z), m = Math.min(far, w.speed * dt); w.x += Math.sin(a) * m; w.z += Math.cos(a) * m; w.gone += m; if (far > .25) w.turn = turned(w.turn, a, Math.min(1, dt * 9)) }
  else w.turn = turned(w.turn, Math.atan2(host.x - w.x, host.z - w.z), Math.min(1, dt * 3)) // standing, he looks at whom he is with
  return w
}
/** A place for him in a vehicle: the free one that is nearest to the player, or none. taken: where others are already. */
export function placeFor<P extends { x: number; z: number; id: string }>(places: P[], host: { x: number; z: number }, taken: { x: number; z: number }[]): P | null {
  let best: P | null = null, b = 1e9; for (const q of places) { const d = Math.hypot(q.x - host.x, q.z - host.z); if (q.id === 'captain' || d < .4 || d >= b || taken.some(t => Math.hypot(t.x - q.x, t.z - q.z) < .4)) continue; b = d; best = q } return best
}
