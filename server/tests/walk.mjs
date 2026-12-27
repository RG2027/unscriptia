// Walking on one's own feet, without a page: every station of the city, up its stairs, over the footbridge and down to each platform, and what stands in the way in a street. python -m pytest runs it.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { gunzipSync } from 'node:zlib'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(web, '.walk-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }
const l = JSON.parse(fs.readFileSync(0, 'utf8')), S = web + '/src/scene/'
try {
  // The houses, the water and the paint come from the page: here they are what the test says.
  const all = 'virtual:all', W = globalThis.WALK = { houses: [], wet: () => false, deck: () => 0, road: () => false }, says = [[/\/src\/net\.ts$/, 'export const now = () => 0, get = () => ({}), set = () => {}, world = { agents: new Map() }'], [/real\/tiles\.ts$/, `const W = globalThis.WALK; export const housesAt = (x, z, r, f) => W.houses.forEach(h => f(h, 0, 0)), wetAt = (x, z) => W.wet(x, z), deckAt = (x, z, was) => W.deck(x, z, was), roadAt = (x, z) => W.road(x, z)`], [/real\/materials\.ts$/, `export const ${['houseMat', 'landMat', 'pathMat', 'roadMat', 'stoneMat', 'waterMat'].map(n => n + ' = {}').join(', ')}`], [/scene\/geo\.ts$/, 'export const leafMat = {}'], [/scene\/light\.ts$/, 'export const stage = { city: null }'], [/real\/landmarks\.ts$/, 'export const rise = () => 0'], [/scene\/rooms\.ts$/, 'export const byDoor = {}, rooms = () => []']]
  const stub = { name: 'stub', resolveId: q => q === all ? all : null, load: q => q === all ? `${['foot', 'rails', 'timetable'].map(n => `export * from ${JSON.stringify(S + n + '.ts')}`).join('\n')}\nexport { stage } from ${JSON.stringify(S + 'light.ts')}` : says.find(([r]) => r.test(q))?.[1] ?? null }
  await build({ input: all, external: ['three'], output: { file: dir + '/t.mjs', format: 'esm' }, plugins: [stub], logLevel: 'silent' }); const T = await import(pathToFileURL(dir + '/t.mjs').href), THREE = await import(pathToFileURL(need.resolve('three').replace('three.cjs', 'three.module.js')).href)
  const raw = fs.readFileSync(`${web}/public/city/${l.city.v}/lines.json`); T.useLines(JSON.parse(raw[0] === 31 ? gunzipSync(raw) : raw)); T.unpack(l); const F = T.foot
  const to = (x, z, max = 2400) => { let i = 0, still = 0; for (; i < max && Math.hypot(x - F.x, z - F.z) > .35; i++) { F.yaw = Math.atan2(x - F.x, z - F.z); const a = F.x, b = F.z; T.stride(1 / 30, 1, 0, true); still = Math.hypot(F.x - a, F.z - b) < .01 ? still + 1 : 0; if (still > 20) break } return Math.hypot(x - F.x, z - F.z) }

  // --- every station: from the street over the stairs to all of its platforms and out on the other side ---
  let done = 0, stairs = 0, short = 0; const lost = []
  for (const s of T.lines.stations) {
    const f = T.frameOf(s), b = s.bridge, X = b.x + .1, [lo, hi] = [Math.min(...b.z), Math.max(...b.z)], go = (x, z) => to(...f.out(x, z)), at = f.out(b.x - T.STAIR - 1.6, b.z[0])
    Object.assign(F, { on: true, x: at[0], z: at[1], y: 0, eye: 1.6, speed: 0 }); const fail = w => lost.push(`${s.name}: ${w} at ${f.in(F.x, F.z).map(v => v.toFixed(1))} height ${F.y.toFixed(2)} ${JSON.stringify(b)}`)
    if (go(X, b.z[0]) > .5 || Math.abs(F.y - T.DECK - f.y) > .1) { fail('not up the first stairs'); continue }
    let good = true; for (const z of b.feet) { stairs++; if (go(X, z) > .5 || go(b.x - T.STAIR - .2, z) > .5 || Math.abs(F.y - T.PLAT - f.y) > .1 && F.y > .01 + f.y) { fail('not down to a platform'); good = false; break } if (F.y < .5 + f.y) short++; if (go(X, z) > .5 || Math.abs(F.y - T.DECK - f.y) > .1) { fail('not up again'); good = false; break } } if (!good) continue
    if (go(X, b.z[1]) > .5 || go(b.x - T.STAIR - 1.6, b.z[1]) > .6 || F.y > .1) { fail('not out on the other side'); continue } done++; void lo; void hi
  }
  ok('every station: up from the street, down to each platform, out on the other side', !lost.length && done > 80 && short < 6, `${done} stations, ${stairs} stairs to platforms, ${short} of them end beside one. ${lost.slice(0, 6).join(' | ')}`)
  // From a platform nobody gets down to the rails, wherever he tries.
  let fell = 0, tried = 0; for (const s of T.lines.stations) { const f = T.frameOf(s); if (f.y) continue; for (const p of s.plats) for (const k of [.2, .5, .8]) { const xs = p.map(q => q[0]), x = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * k, cut = []; for (let i = 0; i < p.length; i++) { const [a, c] = p[i], [d, e] = p[(i + 1) % p.length]; if (a > x !== d > x) cut.push(c + (e - c) * (x - a) / (d - a)) } if (cut.length < 2) continue; cut.sort((a, b) => a - b); const mid = (cut[0] + cut[1]) / 2, [X, Z] = f.out(x, mid)
    for (const way of [-9, 9]) { Object.assign(F, { on: true, x: X, z: Z, y: T.PLAT, eye: 2.5, speed: 0 }); if (T.onRails(X, Z) >= 0) continue; tried++; to(...f.out(x, mid + way), 150); if (F.y < .5 && T.onRails(F.x, F.z, 1.4) >= 0) fell++ } } }
  ok('nobody gets from a platform onto the rails', !fell && tried > 500, `${tried} tries, ${fell} times down`)

  // --- a street: houses, a corner, water, a bridge over the road, and things that stand about ---
  const box = (x0, z0, x1, z1, h = 9) => ({ h, r: new Float32Array([x0, z0, x1, z0, x1, z1, x0, z1]) }), start = (x, z) => Object.assign(F, { on: true, x, z, y: 0, eye: 1.6, speed: 0, why: '' }), FAR = 4e5 // far from every track
  W.houses = [box(FAR, 0, FAR + 10, 10), box(FAR + 12, 0, FAR + 22, 10)]
  start(FAR + 5, -4); ok('a wall stops him, a hand away from it', to(FAR + 5, 5) > 4.5 && F.z < -.2 && F.z > -.45, F.z.toFixed(2))
  start(FAR + 5, -1); F.yaw = Math.atan2(1, .6); for (let i = 0; i < 60; i++) T.stride(1 / 30, 1, 0, false); ok('along a wall he goes on instead of standing still', F.x > FAR + 7.5 && F.z < -.2, `${(F.x - FAR).toFixed(1)}, ${F.z.toFixed(2)}`)
  start(FAR + 11, -3); ok('he fits through a lane of two metres', to(FAR + 11, 13) < .4)
  { let in_ = 0; start(FAR + 11, -3); for (let i = 0; i < 4000; i++) { if (i % 17 === 0) F.yaw = (i * 2.39996) % 6.283; T.stride(1 / 12, 1, 0, true); if (W.houses.some(({ r }) => F.x > r[0] && F.x < r[2] && F.z > r[1] && F.z < r[5])) in_++ } ok('after four thousand steps in all directions, in jerks, he was never in a house', !in_, `${in_}`) }
  W.houses = []; { F.folk = new Map([['a', { x: FAR, y: 0, z: 5 }], ['b', { x: FAR + .3, y: 0, z: 9 }], ['c', { x: FAR, y: 4, z: 12 }]]); let close = 9; start(FAR, 0); for (let i = 0; i < 400 && Math.hypot(F.x - FAR, F.z - 15) > .35; i++) { F.yaw = Math.atan2(FAR - F.x, 15 - F.z); T.stride(1 / 30, 1, 0, true); for (const p of F.folk.values()) if (!p.y) close = Math.min(close, Math.hypot(p.x - F.x, p.z - F.z)) } ok('he walks round the people in his way', Math.hypot(F.x - FAR, F.z - 15) < .4 && close > .4, `${close.toFixed(2)} m from them`); F.folk = null }
  W.houses = []; W.wet = x => x > FAR + 6; start(FAR, 0); to(FAR + 12, 0); ok('he stops at the water, and is told why', F.x < FAR + 6 && /water/.test(F.why), (F.x - FAR).toFixed(1)); W.wet = () => false
  W.deck = (x, z, was) => { const h = Math.max(0, Math.min(6, (x - FAR) * .06)); return Math.abs(z) < 4 && (was < 0 || h < 1.3 || Math.abs(h - was) < 1.3) ? h : 0 }
  start(FAR - 5, 0); to(FAR + 110, 0); ok('he goes up a bridge with the road', Math.abs(F.y - 6) < .05, F.y.toFixed(2)); to(FAR + 110, 9); ok('and does not fall off its side', F.y > 5.9 && Math.abs(F.z) < 4.1, F.z.toFixed(1)); start(FAR + 110, -9); to(FAR + 110, 9); ok('below it he walks through', F.y === 0 && F.z > 8.5); W.deck = () => 0
  const city = T.stage.city = new THREE.Group(), put = (g, x, y, z, turn = 0, many = false) => { const o = many ? new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), 3) : new THREE.Mesh(g, new THREE.MeshBasicMaterial()); if (many) for (let i = 0; i < 3; i++) o.setMatrixAt(i, new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(1.5, 1.5, 1.5)).setPosition(x + i * 8, y, z)); else { o.position.set(x, y, z); o.rotation.y = turn } const G = new THREE.Group(); G.add(o); city.add(G); return o }; city.position.set(-FAR, 0, 700) // for the graphics chip the city lies near zero
  put(new THREE.BoxGeometry(2, 2, 2), FAR, 1, 20, .6); put(new THREE.CylinderGeometry(.2, .2, 3, 8), FAR, 1.5, 40, 0, true); for (let i = 0; i < 12; i++) put(new THREE.BoxGeometry(3, .2, .4), FAR, .1 + i * .2, 60 + i * .4); put(new THREE.BoxGeometry(6, .2, 6), FAR, 2.4, 67.5); put(new THREE.BoxGeometry(6, .3, 6), FAR, 2.9, 90); city.updateMatrixWorld(true)
  start(FAR, 15); for (let i = 0; i < 9; i++) T.stride(1 / 30, 0, 0, false); to(FAR, 25, 200); const side = Math.max(Math.abs(F.x - FAR), Math.abs(F.z - 20)); ok('a thing that stands about, turned any way, stops him or he goes round it', Math.hypot(F.x - FAR, F.z - 20) > 1.2, side.toFixed(2))
  start(FAR + 8, 36); for (let i = 0; i < 9; i++) T.stride(1 / 30, 0, 0, false); { let least = 9; for (let i = 0; i < 120; i++) { F.yaw = Math.atan2(FAR + 8.05 - F.x, 44 - F.z); T.stride(1 / 30, 1, 0, false); least = Math.min(least, Math.hypot(F.x - FAR - 8, F.z - 40)) } ok('he does not walk through a post, one of many of the same kind', least > .5, least.toFixed(2)) }
  start(FAR, 57); for (let i = 0; i < 9; i++) T.stride(1 / 30, 0, 0, false); to(FAR, 67, 400); ok('he climbs steps that nobody told him about', Math.abs(F.y - 2.5) < .06, `${F.y.toFixed(2)} at ${F.z.toFixed(2)}`); to(FAR, 80, 200); ok('and does not jump from the top', F.y > 2.4 && F.z < 71)
  start(FAR, 84); for (let i = 0; i < 9; i++) T.stride(1 / 30, 0, 0, false); to(FAR, 96, 300); ok('he goes below a roof', F.z > 95 && F.y === 0, `${F.z.toFixed(1)} ${F.y}`)
  // where he comes down: never in a house, in the water or on the rails
  W.houses = [box(FAR - 9, 200, FAR + 9, 218)]; W.wet = (x, z) => z > 222; ok('from above he comes down beside a house', T.land(FAR, 209, 0) && (Math.abs(F.x - FAR) > 9.5 || F.z < 199.5 || F.z > 218.5) && F.z < 222.1, `${(F.x - FAR).toFixed(1)}, ${F.z.toFixed(1)}`); W.wet = () => true; ok('and not at all on open water', !T.land(FAR, 400, 0))
  W.wet = () => false; W.houses = []; let wrong = 0; for (const s of T.lines.stations) { const f = T.frameOf(s), [X, Z] = f.out(f.cx, 0); T.land(X, Z, 0); if (T.onRails(F.x, F.z) >= 0 && F.y < .5 && !f.y) wrong++ } ok('at no station does he come down on the rails', !wrong, `${wrong}`)
  const rows = []; { T.stage.city = null; const t0 = performance.now(); start(...T.frameOf(T.lines.stations[5]).out(0, 0)); for (let i = 0; i < 2000; i++) { F.yaw = i; T.stride(1 / 60, 1, 0, true) } rows.push((performance.now() - t0) / 2000) } ok('a step costs little', rows[0] < 2, `${rows[0].toFixed(3)} ms`)
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
process.exit(bad ? 1 : 0)
