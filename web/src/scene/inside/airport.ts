import type { Order } from './hall'
import type { Plan } from './shell'
import { along, facing, middle, type Box, type Tint } from './wing'

// The hall of an airport where one hands over the bag: guards who look at the ticket behind the door, counters in rows with people before them, the board with the flights, the gates where bags and pockets are looked through, seats and a coffee. How the real halls are laid out we do not know: this is our own design, and no airline is named.
const STAFF = 2, FOLK = 3, GUARD = 14, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), T: Tint = { wall: '#e8e9e6', dado: '#c9cfd1', floor: '#dcdad2', floorF: 2 }
export function makeAirport(q: Order): Plan {
  const { X, Z, ring } = middle(q.ring), seed = Math.abs(Math.round(X * 7.3 + Z * 13.1)) + 1, H = clamp(q.h - .4, 3.4, 4.6), { s, main, turn } = facing(ring, along(ring), q.x - X, q.z - Z, q.face, H, seed), rnd = s.rnd, [bu] = s.from(q.x - X, q.z - Z)
  if (main[2] - main[0] > 60) { main[0] = clamp(bu - 30, main[0], main[2] - 60); main[2] = main[0] + 60 } if (main[3] - main[1] > 34) main[3] = main[1] + 34
  const [u0, v0, u1, v1] = main, W = u1 - u0, D = v1 - v0, dw = clamp(W * .1, 1.6, 4), door = clamp(bu, u0 + dw / 2 + .4, u1 - dw / 2 - .4), R: Box = [u0 + .15, v0 + .15, u1 - .15, v1 - .15]; s.tints = [T]; s.floor(main, 0)
  s.wall(u0, v0, u1, v0, 10, 0, [[door - u0, dw, 2.6]]); s.wall(u1, v0, u1, v1, 10, 0); s.wall(u0, v1, u1, v1, 10, 0); s.wall(u0, v0, u0, v1, 10, 0)
  const folk = (u: number, v: number, t: number, bag = .5) => { s.sit(u, v, t, 0, 0, .06 + rnd() * .85, FOLK); if (rnd() < bag) s.set('luggage', R, u + .55, v, t, .6, .3, Math.floor(rnd() * 99)) }
  s.keep.push([door - dw / 2, v0, door + dw / 2, v0 + 3.4], [u0, v0 + D * .44, u1, v0 + D * .44 + 1.7]) // the door, and the way across the hall
  for (const e of [-1, 1]) if (s.set('podium', R, door + e * (dw / 2 + .5), v0 + 2, 2, .6, .5, 0)) s.sit(door + e * (dw / 2 + .5), v0 + 2.7, 2, 0, 0, 0, GUARD)
  // --- the counters: a line of them with a gap now and then, and who waits before each ---
  const cv = v0 + D * .44 + Math.min(6.4, D * .3), cw = 1.9, n = Math.max(1, Math.floor((W - 5) / cw)), left = u0 + (W - n * cw) / 2; for (let i = 0; i < n; i++) { if (n > 6 && i % 6 === 5) continue; const u = left + (i + .5) * cw; if (!s.set('checkin', R, u, cv, 2, cw - .04, 1.5, seed + i)) continue; s.sit(u + cw * .16, cv + 1.05, 2, 0, 0, .02 + rnd() * .5, STAFF); const m = Math.min(4, Math.floor(rnd() * 5)); for (let j = 0; j < m; j++) folk(u + cw * .16 + (rnd() - .5) * .3, cv - 1.35 - j * 1.05, 0, .35) }
  s.sign('Check-in', door, cv - .3, 2, 2.95, 3.4)
  // --- behind them: the gates of the guards, in the middle of the back wall ---
  const gv = v1 - 2.6; if (gv - cv > 3.2) { const g = Math.max(1, Math.min(4, Math.floor(W / 11))); for (let i = 0; i < g; i++) { const u = u0 + W * (i + .5) / g; s.set('archgate', R, u - .5, gv, 2, .95, .5, i); s.set('xray', R, u + .85, gv, 2, .95, 2.3, i); s.sit(u - 1.5, gv - .2, 2, 0, 0, .02, GUARD); for (let j = 0; j < 3; j++) if (rnd() < .8) folk(u - .5 + (rnd() - .5) * .3, gv - 1.3 - j * .95, 0, 0) } s.sign('Security check', (u0 + u1) / 2, v1 - .16, 2, 3, 3.6) }
  // --- before them: the board, seats, a coffee, trolleys ---
  const sv = (v0 + 3 + v0 + D * .44) / 2; for (let u = u0 + 4; u < u1 - 3; u += 7.4) { if (Math.abs(u - door) < dw / 2 + 3) continue; for (const e of [-1, 1]) if (s.set('sitbench', R, u, sv + e * .55, e > 0 ? 0 : 2, 3.4, .5, 0)) for (let j = 0; j < 4; j++) if (rnd() < .6) s.sit(u - 1.2 + j * .8, sv + e * .6, e > 0 ? 0 : 2, 1, 0, .05 + rnd() * .9, FOLK); if (rnd() < .6) s.set('luggage', R, u + 2.2, sv, 1, .6, .3, Math.floor(u)) }
  for (const e of [-1, 1]) s.put('flights', door + e * Math.min(W * .24, 8), v0 + .2, 0, Math.min(5, W * .2), Math.min(1.7, H - 2.4)); if (s.lean('snackbar', R, 3, .8, seed, { on: [3, 1], before: 1.2 })) { const p = s.items[s.items.length - 1], [a, b] = s.from(p[1] as number, p[2] as number); folk(a + (a < (u0 + u1) / 2 ? 1.2 : -1.2), b, a < (u0 + u1) / 2 ? 3 : 1, .2) } s.lean('welcome', R, 2, .7, 0, { on: [1, 3], before: 1, low: true })
  for (let i = 0; i < 3; i++) s.lean('carts', R, .6, 2.6, i, { on: [0], before: .8, low: true }); for (let i = 0; i < 6; i++) s.lean('pots', R, .6, .3, seed + i, { before: .2, low: true })
  const mu = Math.max(1, Math.round(W / 4.4)), mv = Math.max(1, Math.round(D / 4.4)); for (let i = 0; i < mu; i++) for (let j = 0; j < mv; j++) s.put('panel', u0 + W * (i + .5) / mu, v0 + D * (j + .5) / mv, 0, 1.6, .16, Math.round(H * 100))
  s.sign(q.name, clamp(door, u0 + 3, u1 - 3), v0 + .17, 0, H - .75, Math.min(6, W - 1)); s.way(1.2, [door, v0 + 1.4], [door, v0 + D * .44 + .8]); s.way(1.3, [u0 + 1.6, v0 + D * .44 + .85], [u1 - 1.6, v0 + D * .44 + .85]); s.open(door, v0 + 1); if (!s.seats.length) folk(door, v0 + 1.6, 2)
  s.ring = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap(([u, v]) => s.to(u, v).map(n => Math.round(n * 1000) / 1000)); const plan = s.plan(q.name, X, Z, { what: 'civic', civic: q.civic, wall: T.wall, dado: T.dado, trim: '#8f979b', floor: T.floor, floorF: 2, ceil: '#f2f2ec', heart: s.to(door, v0 + D * .42) }); plan.hall!.door = [...s.to(door, v0), turn + Math.PI]; return plan
}
