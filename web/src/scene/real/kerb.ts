import { seeded } from '../luck'

// What stands between the road and the houses: worked out once for every tile, in the worker, from the map alone. So everybody sees the same stall at the same corner.
// A picture of the tile in dots of half a metre says what is there already: houses, roads, water, parks, and the ways and doors of the people who live here.
export const STUFF = { bikes: 0, car: 1, auto: 2, veg: 3, fruit: 4, snack: 5, chai: 6, chaat: 7, flowers: 8, cane: 9, paan: 10, news: 11, cobbler: 12, tailor: 13, covers: 14, cloth: 15, coconut: 16, bench: 17, bins: 18, box: 19, notice: 20, dog: 21, sleeper: 22, cat: 23, cow: 24, wall: 25, gate: 26, pots: 27, ring: 28, drums: 29, sit: 30, lean: 31, talk: 32 } as const
const HOUSE = 1, ROAD = 2, KEEP = 4, WATER = 8, GREEN = 16, USED = 32, N = 1000, K = STUFF
export type Way = { c: number; f: number; w: number; r: number[]; y: number[] | null; s: number[]; L: number; za: number; zb: number }
export type Around = { /** Middle of the tile in the world. */ X: number; Z: number; ways: Way[]; /** Outlines of all houses, one after the other: height, corners, box, corners. */ solid: number[]; waters: number[][]; greens: number[][]; /** x, z, r: landmarks, doors, benches, stalls of the people who live here. */ cut: number[]; keep: number[]; /** Middle of the nearest station, x, z. */ hub: number[]; points: number[][] }

/** Gives [kind, x, z, turn, luck, room] for everything, and adds trees to points[0] and points[1]. room: free metres behind the kerb. */
export function kerb({ X, Z, ways, solid, waters, greens, cut, keep, hub, points }: Around) {
  const map = new Uint8Array(N * N), out: number[] = [], cell = (v: number) => Math.floor((v + 250) * 2)
  const fill = (r: number[], bit: number) => { // rows of dots inside an outline
    let lo = 1e9, hi = -1e9; for (let i = 1; i < r.length; i += 2) { lo = Math.min(lo, r[i]); hi = Math.max(hi, r[i]) }
    for (let j = Math.max(0, cell(lo)); j <= Math.min(N - 1, cell(hi)); j++) { const z = (j + .5) / 2 - 250, xs: number[] = []; for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) if (r[i + 1] > z !== r[k + 1] > z) xs.push((r[k] - r[i]) * (z - r[i + 1]) / (r[k + 1] - r[i + 1]) + r[i]); xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.max(0, cell(xs[i])), e = Math.min(N - 1, cell(xs[i + 1])); x <= e; x++) map[j * N + x] |= bit }
  }
  const disc = (x: number, z: number, r: number, bit: number) => { for (let j = Math.max(0, cell(z - r)); j <= Math.min(N - 1, cell(z + r)); j++) for (let i = Math.max(0, cell(x - r)); i <= Math.min(N - 1, cell(x + r)); i++) if (Math.hypot((i + .5) / 2 - 250 - x, (j + .5) / 2 - 250 - z) <= r + .2) map[j * N + i] |= bit }
  const line = (ax: number, az: number, bx: number, bz: number, r: number, bit: number) => { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / Math.max(.6, r * .7))); for (let i = 0; i <= n; i++) disc(ax + (bx - ax) * i / n, az + (bz - az) * i / n, r, bit) }
  let houses = 0; for (let i = 0; i < solid.length;) { const n = solid[i + 1], r = solid.slice(i + 6, i + 6 + n * 2); fill(r, HOUSE); houses++; i += 6 + n * 2 } if (!houses && ways.length < 4) return out
  for (const r of waters) fill(r, WATER); for (const r of greens) fill(r, GREEN); for (let i = 0; i < cut.length; i += 3) disc(cut[i], cut[i + 1], Math.min(cut[i + 2] + 2, 400), KEEP)
  const walked = ways.filter(q => !q.y); for (const q of walked) for (let i = 2; i < q.r.length; i += 2) line(q.r[i - 2], q.r[i - 1], q.r[i], q.r[i + 1], q.c > 5 ? Math.max(1.2, q.w) : q.w, ROAD)
  for (const q of ways) if (q.y) for (let i = 1; i < q.y.length; i++) if (Math.min(q.y[i - 1], q.y[i]) < 4.6) { const n = Math.ceil(Math.hypot(q.r[i * 2] - q.r[i * 2 - 2], q.r[i * 2 + 1] - q.r[i * 2 - 1])) || 1; for (let k = 0; k <= n; k++) { const t = k / n; if (q.y[i - 1] + (q.y[i] - q.y[i - 1]) * t < 4.6) disc(q.r[i * 2 - 2] + (q.r[i * 2] - q.r[i * 2 - 2]) * t, q.r[i * 2 - 1] + (q.r[i * 2 + 1] - q.r[i * 2 - 1]) * t, q.w, ROAD) } } // the low end of a ramp is a road too
  for (let i = 0; i < keep.length; i += 3) { // a door, and the straight way from it to the road
    const x = keep[i], z = keep[i + 1], r = keep[i + 2]; disc(x, z, r, KEEP); let best = 1e9, px = x, pz = z; for (const q of walked) for (let k = 2; k < q.r.length; k += 2) { const ax = q.r[k - 2], az = q.r[k - 1], bx = q.r[k] - ax, bz = q.r[k + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1))), d = Math.hypot(ax + bx * t - x, az + bz * t - z); if (d < best) { best = d; px = ax + bx * t; pz = az + bz * t } } if (best < 40) line(x, z, px, pz, 1.1, KEEP)
  }
  // Between tight houses the map leaves a street narrower than what drives there: trees and lamps move back to the wall.
  const tight = walked.filter(q => q.c < 6 && q.w < (q.c > 4 ? 2.3 : 2.9)); for (const p of points.slice(0, 3)) if (p) for (let i = 0; i < p.length; i += 3) for (const q of tight) { const least = q.c > 4 ? 2.5 : 3.1; for (let k = 2; k < q.r.length; k += 2) {
    const ax = q.r[k - 2], az = q.r[k - 1], bx = q.r[k] - ax, bz = q.r[k + 1] - az, t = ((p[i] - ax) * bx + (p[i + 1] - az) * bz) / (bx * bx + bz * bz || 1); if (t < 0 || t > 1) continue; const dx = p[i] - ax - bx * t, dz = p[i + 1] - az - bz * t, d = Math.hypot(dx, dz); if (d >= least || d < .05) continue
    let to = least; while (to > d && map[cell(ax + bx * t + dx / d * to < -249 ? -249 : Math.min(249, ax + bx * t + dx / d * to)) + N * cell(Math.max(-249, Math.min(249, az + bz * t + dz / d * to)))] & (HOUSE | WATER)) to -= .25; to = Math.max(d, to); p[i] = ax + bx * t + dx / d * to; p[i + 1] = az + bz * t + dz / d * to } }
  points.forEach((p, k) => { if (p) for (let i = 0; i < p.length; i += 3) disc(p[i], p[i + 1], k === 4 ? 4 : k < 2 ? 1.6 : .9, USED) })
  const at = (x: number, z: number) => { const i = cell(x), j = cell(z); return i < 4 || j < 4 || i > N - 5 || j > N - 5 ? HOUSE : map[j * N + i] }
  /** Is a box of w by d metres free here? nx, nz: out of the road. */
  const free = (x: number, z: number, nx: number, nz: number, w: number, d: number, no = 255) => { for (let a = -w / 2; a <= w / 2 + .01; a += Math.min(.5, w / 2)) for (let b = -d / 2; b <= d / 2 + .01; b += Math.min(.5, d / 2)) if (at(x + nz * a + nx * b, z - nx * a + nz * b) & no) return false; return true }
  const claim = (x: number, z: number, nx: number, nz: number, w: number, d: number) => { for (let a = -w / 2; a <= w / 2 + .01; a += .45) for (let b = -d / 2; b <= d / 2 + .01; b += .45) { const i = cell(x + nz * a + nx * b), j = cell(z - nx * a + nz * b); if (i >= 0 && j >= 0 && i < N && j < N) map[j * N + i] |= USED } }
  /** No tree within eight metres: crowns that lie in each other cost much and hide the street. */
  const apart = (x: number, z: number) => { for (const k of [0, 1]) { const p = points[k]; for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i] - x) < 8 && Math.hypot(p[i] - x, p[i + 1] - z) < 8) return false } return true }
  const town = Math.min(1, houses / 90), near = hub.length ? Math.hypot(hub[0], hub[1]) : 1e9
  for (const q of ways.slice().sort((a, b) => a.c - b.c)) {
    if (q.y || q.c > 6 || q.L < 9 || (q.c > 5 && town < .8)) continue; const w = Math.max(q.w, q.c > 5 ? 1.3 : q.c > 4 ? 2.3 : 2.9), lane = q.c > 5; const rnd = seeded(Math.abs(Math.round((q.r[0] + X) * 7 + (q.r[1] + Z) * 13)) % 99991 + 1), foot = q.w >= 3.5, big = q.c < 2
    for (const side of [1, -1]) {
      let d = 3 + rnd() * 4, i = 1, wall = 0, look = 0; while (d < q.L - 3) {
        while (i < q.s.length - 1 && q.s[i] < d) i++; const S = q.s[i] - q.s[i - 1] || 1, k = (d - q.s[i - 1]) / S, ux = (q.r[i * 2] - q.r[i * 2 - 2]) / S, uz = (q.r[i * 2 + 1] - q.r[i * 2 - 1]) / S, x = q.r[i * 2 - 2] + ux * k * S, z = q.r[i * 2 - 1] + uz * k * S, nx = uz * side, nz = -ux * side, face = Math.atan2(-nx, -nz)
        const p = (off: number): [number, number] => [x + nx * (w + off), z + nz * (w + off)]; let room = 0; for (; room < 9; room += .5) { const [a, b] = p(room + .35); if (at(a, b) & (HOUSE | ROAD | KEEP | WATER)) break } const lawn = !!(at(p(1.5)[0], p(1.5)[1]) & GREEN), luck = rnd(), sort = rnd(), busy = (near < 260 ? 1.5 : near < 700 ? 1 : .62) * town
        /** Puts something down if there is room, and says so. */
        const put = (kind: number, off: number, wide: number, deep: number, turn = 0, luck = rnd(), more = .5) => { const [a, b] = p(off); if (!free(a, b, nx, nz, wide, deep)) return false; claim(a, b, nx, nz, wide + more, deep + .3); out.push(kind, a, b, face + turn, luck, room); return true }
        const tree = (off: number) => { const [a, b] = p(off), v = Math.floor(rnd() * 255); if (!free(a, b, nx, nz, 1, 1) || !apart(a, b)) return false; claim(a, b, nx, nz, 1.6, 1.6); points[rnd() < .14 ? 1 : 0].push(a, b, v); return true }
        if (room < .9) { d += 1.8; continue }
        if (lane) { // between huts and behind houses: water drums, pots, somebody on the doorstep
          if (luck < .1) put(K.drums, .45, 1.3, .5); else if (luck < .2) put(K.pots, .35, 1.6, .35); else if (luck < .28) put(K.sit, .45, .7, .5); else if (luck < .32) put(K.lean, .4, .6, .4); else if (luck < .37) put(K.cat, .4, .5, .4, sort * 6); else if (luck < .42) put(K.sleeper, .6, .9, .5, sort * 6); else if (luck < .47 && room > 1.6) put(K.talk, 1, 1.2, 1.2, sort * 6); else if (luck < .52 && room > 2) put(K.paan, .75, 1.5, 1.1); d += 2.5 + rnd() * 5; continue
        }
        if (lawn) { if (luck < .16) put(rnd() < .6 ? K.bench : K.bins, 1, 1.7, .8); else if (luck < .3) tree(1.4 + rnd()); d += 5 + rnd() * 9; continue }
        // Open land behind the road: a compound wall in front of it, with trees that look over it and a gate now and then.
        if (room > 5.5 && !big && wall <= 0 && luck < .24 && q.L - d > 14) { wall = 4 + Math.floor(rnd() * 7); look = rnd() }
        if (wall > 0 && room > 3.4 && town > .15) {
          const off = foot ? 2.5 : 2.1, gate = wall === 3; if (put(gate ? K.gate : K.wall, off, 2.4, .4, 0, look, -.3)) { if (!gate && rnd() < .42 && room > 6) tree(off + 2.4 + rnd() * 1.4); if (!gate) { const r = rnd(); if (r < .14) put(K.sit, off - .75, .8, .6); else if (r < .24) put(K.bins, off - .8, 1.2, .7); else if (r < .3) put(K.box, off - .8, 1.2, .6); else if (r < .42) put(K.pots, off - .6, 1.8, .4); else if (r < .5) put(rnd() < .5 ? K.sleeper : K.dog, off - 1, 1, 1, rnd() * 6) } }
          wall--; d += 3; continue
        }
        wall = 0; if (big) { if (luck < .5) tree(1.2 + rnd() * .6); else if (luck < .56) put(K.box, .8, 1.2, .6); d += 7 + rnd() * 8; continue }
        if (room < 2.2) { // a strip along the wall of a house
          const r = luck / Math.max(.25, town); if (r < .1) put(K.box, room - .45, 1.1, .5); else if (r < .2) put(K.pots, room - .3, 1.7, .4); else if (r < .27) put(K.bins, room - .45, 1.1, .6); else if (r < .33) put(K.drums, room - .4, 1.3, .6); else if (r < .39) put(K.notice, room - .2, 1.6, .3); else if (r < .47) put(K.sit, room - .4, .8, .6); else if (r < .53) put(K.lean, room - .3, .7, .5); else if (r < .57 && room > 1.2) put(K.cobbler, room - .7, 1.5, 1); else if (r < .62) put(K.sleeper, .7, .9, .5, rnd() * 6); else if (r < .66) put(K.cat, room - .3, .5, .5, rnd() * 6)
          d += 2 + rnd() * 5; continue
        }
        const stall = .23 * busy, deep = room > 3.3 ? 1.75 : 1.05
        const corner = d < 8 || d > q.L - 8 // nobody parks at a corner: long vehicles swing round it
        if (!corner && luck < .32 * (.3 + town)) { // a row of motorbikes, their noses to the road
          const many = 2 + Math.floor(rnd() * 7), lean = (rnd() - .5) * .3; const back = 1.3 + Math.max(0, 1.7 - w); for (let n = 0; n < many && d < q.L - 8; n++, d += .78) { const a = q.r[i * 2 - 2] + ux * (d - q.s[i - 1]) + nx * (w + back), b = q.r[i * 2 - 1] + uz * (d - q.s[i - 1]) + nz * (w + back); if (d > q.s[i] || !free(a, b, nx, nz, .6, 2)) break; claim(a, b, nx, nz, .6, 2); out.push(K.bikes, a, b, face + lean + (rnd() - .5) * .16 + (rnd() < .06 ? Math.PI : 0), rnd(), room) } d += 1.5 + rnd() * 4; continue
        }
        if (luck < .34 + stall) { // somebody sells something
          const S: [number, number, number][] = [[K.veg, 2.2, .17], [K.fruit, 2.2, .1], [K.snack, 2, .13], [K.chai, 1.9, .13], [K.chaat, 1.7, .07], [K.flowers, 1.8, .06], [K.cane, 1.9, .05], [K.paan, 1.6, .08], [K.news, 1.8, .04], [K.cobbler, 1.5, .03], [K.tailor, 1.7, .03], [K.covers, 1.6, .04], [K.cloth, 2.3, .05], [K.coconut, 2.1, .02]]; let v = sort, s = S[0]; for (const o of S) { s = o; if ((v -= o[2]) < 0) break }
          put(s[0], deep, s[1], 1.3); d += s[1] + .6 + rnd() * 2.5; if (rnd() < .5 * busy) d -= 1; continue
        }
        const r = (luck - .34 - stall) / Math.max(.05, .66 - stall)
        if (r < .22) { if (!corner && put(K.car, 1.25, 4.4, 1.8, Math.PI / 2 + (rnd() < .15 ? Math.PI : 0))) d += 5; else d += 2 } else if (r < .3 && town > .4) { if (!corner && put(K.auto, 1, 2.9, 1.5, Math.PI / 2)) d += 3.2; else d += 2 }
        else if (r < .48) { if (tree(foot ? 1.1 : 1.5) && room > 4 && rnd() < .3) { const [a, b] = p(foot ? 1.1 : 1.5); out.push(K.ring, a, b, face, rnd(), room) } d += 4 + rnd() * 5 }
        else if (r < .55) { put(K.bench, 1.1, 1.8, .7); d += 4 + rnd() * 3 } else if (r < .64) { put(K.bins, .8, 1.2, .7); d += 4 } else if (r < .68) { put(K.box, .8, 1.2, .6); d += 4 } else if (r < .74) { put(K.talk, 1.2, 1.4, 1.4, rnd() * 6); d += 4 } else if (r < .79) { put(K.dog, 1.1, 1, 1, rnd() * 6); d += 3 } else if (r < .81) { put(K.cow, 1.5, 1, 2.2, rnd() < .5 ? 1.2 : -1.4); d += 4 } else d += 3 + rnd() * 8
      }
    }
  }
  return out
}
