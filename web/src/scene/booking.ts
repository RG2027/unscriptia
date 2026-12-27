import { TICKETS } from './ticketdata'
import type { Room } from './rooms'
import { hallRoom } from './worship'

/** The booking halls of the stations, in the houses that the map calls stations or ticket offices. */
export const booking: Room[] = TICKETS.map(([at, name, x, z, face, h, ring]) => { const r = hallRoom(`${name} station, booking hall`, 'shop', ring, h, x, z, face); r.hall!.trade = 'p'; r.hall!.front = 2.55; r.id = r.base = 'in' + r.id; r.station = at; return r })
/** True where a booking hall stands, or right before its walls: no shop has its room or its board there. */
export function booked(x: number, z: number, wide = 1.2) {
  for (const r of booking) { if (Math.abs(r.cx - x) > r.r + 4 || Math.abs(r.cz - z) > r.r + 4) continue; const o = r.outline; let on = false
    for (let i = 0, j = o.length - 2; i < o.length; j = i, i += 2) { const dx = o[i] - o[j], dz = o[i + 1] - o[j + 1], t = Math.max(0, Math.min(1, ((x - o[j]) * dx + (z - o[j + 1]) * dz) / (dx * dx + dz * dz))); if (Math.hypot(x - o[j] - dx * t, z - o[j + 1] - dz * t) < wide) return true; if (o[i + 1] > z !== o[j + 1] > z && x < (o[j] - o[i]) * (z - o[i + 1]) / (o[j + 1] - o[i + 1]) + o[i]) on = !on }
    if (on) return true }
  return false
}
