import { heard } from '../scene/heard'
import { meter } from '../sound/meter'
import { MapControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useRef } from 'react'
import * as THREE from 'three'
import { scenes, skip, stop } from './director'
import { get, now, set, type Agent, townMinutes, useStore, world } from '../net'
import { origin, bend, flat, isReal } from '../scene/bend'
import { seen, whereIs } from '../scene/People'
import { inside, lines, onTrain, PLAT, stationBlocks } from '../scene/rails'
import { roofAt, sight, stands } from '../scene/real/tiles'
import { leafMat, solidMat } from '../scene/geo'
import { boxesNear } from '../scene/Town'

/** On the real map: is the camera above the roof or the footbridge that somebody stands under? */
function roofed(from: THREE.Vector3, to: THREE.Vector3) {
  const s = lines?.stations.find(q => Math.abs(q.x - to.x) < 300); if (!s || to.y > 6 || from.y < PLAT + 4.1) return false
  return s.plats.some(p => inside(p, to.x, to.z)) && Math.abs(to.x - s.x) < s.half + 6
}
/** True if a building or a footbridge or a station roof stands between the camera and the person. Tested on the straight map. */
function hidden(from: THREE.Vector3, to: THREE.Vector3) {
  const l = get().layout; if (!l) return false
  if (isReal(to.x)) return roofed(from, to) || sight(to.x, to.y, to.z, from.x, from.y, from.z) < from.distanceTo(to) - .3
  const boxes = [...boxesNear(l, to.x), ...l.homes.filter(h => Math.abs(h.x - to.x) < 60).map(h => [h.x, h.z, 2.1, 2.3, 7.4]), ...[...world.things.values()].filter(t => ['shop', 'gallery', 'school', 'workshop'].includes(t.kind)).map(t => [t.x, t.z, 2.7, 2.2, 4.4])]
  for (let i = 1; i < 26; i++) { const k = i / 25, x = to.x + (from.x - to.x) * k, y = to.y + (from.y - to.y) * k, z = flat(x, to.z + (from.z - to.z) * k); if (stationBlocks(x - Math.round(x / 160) * 160, y, z) || boxes.some(b => y < b[4] && Math.abs(x - b[0]) < b[2] && Math.abs(z - b[1]) < b[3])) return true }
  return false
}
/** The triangles of the city around a person, gathered once per shot, so that a ray only has to look at a few thousand of them. */
const nearby = { at: new THREE.Vector3(1e9, 0, 0), when: 0, tris: [] as number[] }, ray = new THREE.Ray(), ta = new THREE.Vector3(), tb = new THREE.Vector3(), tc = new THREE.Vector3(), hit = new THREE.Vector3(), ball = new THREE.Sphere()
function gather(scene: THREE.Scene, at: THREE.Vector3) {
  const R = 12, out = nearby.tris; out.length = 0; nearby.at.copy(at); nearby.when = performance.now()
  const t0 = performance.now(); scene.traverseVisible(o => {
    const m = o as THREE.Mesh; if (!m.isMesh || (m as any).isInstancedMesh || (m.material !== solidMat && m.material !== leafMat)) return
    const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); if (ball.copy(g.boundingSphere!).applyMatrix4(m.matrixWorld).distanceToPoint(at) > R) return
    const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, w = m.matrixWorld
    for (let i = 0; i < n; i += 3) {
      ta.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(w); tb.fromBufferAttribute(p, ix ? ix.getX(i + 1) : i + 1).applyMatrix4(w); tc.fromBufferAttribute(p, ix ? ix.getX(i + 2) : i + 2).applyMatrix4(w)
      if (Math.min(ta.x, tb.x, tc.x) < at.x + R && Math.max(ta.x, tb.x, tc.x) > at.x - R && Math.min(ta.z, tb.z, tc.z) < at.z + R && Math.max(ta.z, tb.z, tc.z) > at.z - R && Math.min(ta.y, tb.y, tc.y) < at.y + 6) out.push(ta.x, ta.y, ta.z, tb.x, tb.y, tb.z, tc.x, tc.y, tc.z)
    }
  }); performance.measure('gather', { start: t0, end: performance.now() })
}
/** The free distance from a person towards the camera, measured on the real shapes. */
function free(scene: THREE.Scene, to: THREE.Vector3, from: THREE.Vector3, sel: string | null, thin = true, near = false) {
  if (!near && !isReal(to.x) && (nearby.at.distanceTo(to) > 3 || performance.now() - nearby.when > 5000)) gather(scene, to)
  const real = isReal(to.x), far = from.distanceTo(to), q = nearby.tris; let open = real ? Math.min(far, sight(to.x, to.y, to.z, from.x, from.y, from.z)) : far; const wx = (from.z - to.z) / far * .24, wz = (to.x - from.x) / far * .24
  // Three rays, left, middle and right, so that a lamp post is noticed too.
  if (!real) for (const s of thin ? [0, -1, 1] : [0]) { ray.origin.set(to.x + wx * s, to.y, to.z + wz * s); ray.direction.subVectors(from, ray.origin).normalize()
  for (let i = 0; i < q.length; i += 9) if (ray.intersectTriangle(ta.fromArray(q, i), tb.fromArray(q, i + 3), tc.fromArray(q, i + 6), false, hit)) { const d = hit.distanceTo(to); if (d > .55 && d < open) open = d } }
  // Other people block the view too, except the one they talk with.
  const mate = sel ? world.agents.get(sel)?.act.with : null, dx = (from.x - to.x) / far, dz = (from.z - to.z) / far
  if (thin) seen.forEach((p, id) => { if (id === sel || id === mate) return; const x = p.x - to.x, z = p.z - to.z, k = x * dx + z * dz; if (k > .9 && k < far + .4 && Math.abs(x * dz - z * dx) < .55 && Math.abs(p.y + .9 - to.y) < 2) open = Math.min(open, k - .4) })
  return open
}
const soon = { x: 0, z: 0, face: 0, walked: 0, speed: 0 }, there = new THREE.Vector3(), eye = new THREE.Vector3()
/** Where somebody on foot will be in two seconds is known already: will a wall be in the way by then? */
function blockedSoon(scene: THREE.Scene, a: Agent | undefined, who: { x: number; z: number }, T: THREE.Vector3, from: THREE.Vector3) {
  if (!a?.act.path || a.act.ride) return false
  whereIs(a, now() + 2.2, soon); const b = bend(soon.x, soon.z), x = b.x - who.x, z = b.z - who.z; if (Math.hypot(x, z) > 5) return false; there.set(T.x + x, T.y, T.z + z); eye.set(from.x + x, from.y, from.z + z)
  return hidden(eye, there) || free(scene, there, eye, a.id, false, true) < eye.distanceTo(there) - .3
}
/** A flight to another part of the city, started from the train line map. */
export const flight = { to: null as number | null, z: 0, view: [] as number[], k: 0, time: 1, from: new THREE.Vector3(), cam: new THREE.Vector3(), best: null as number[] | null, late: 0 }
/** Where a flight ends, seen from the middle of the area: target, then camera. */
const VIEWS: Record<string, number[]> = { colaba: [6, 5, 26, 44, 17, 100], juhu: [-6, 3, 12, 30, 17, 74], borivali: [13, 5, 12, 38, 17, 76] }
export function flyTo(id: string, x: number) { const a = get().layout!.areas.find(q => q.id === id)!; set({ follow: false, sel: null, director: null }); flight.to = x; flight.z = a.real ? a.platform.z : 0; flight.view = a.real ? [...REALVIEW] : VIEWS[id] ?? [-4, 4, 8, 26, 19, 62]; flight.k = -1; flight.best = null; flight.late = 0 }
/** A real station: over the tracks, with the footbridge, both sides of the line and the trains in view. */
const REALVIEW = [40, 2, 0, 152, 46, 74]
/** Turns and raises a view of a real place until no house hides it. The more of the railway is in sight, the better. */
function clearView(x: number, z: number, w: number[]) {
  let best = w, most = -1
  for (const up of [1, 1.5, 2.1]) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const cx = w[0] + (w[3] - w[0]) * sx, cz = w[2] + (w[5] - w[2]) * sz, cy = w[4] * up, X = x + cx, Z = z + cz
    if (roofAt(X, Z) > cy - 5) continue
    let n = 0; for (const [a, b] of [[0, 0], [-60, 0], [60, 0], [-25, 0], [25, 0], [0, 14], [0, -14]]) { const tx = x + w[0] + a, tz = z + w[2] + b; if (sight(X, cy, Z, tx, 5, tz) > Math.hypot(X - tx, cy - 5, Z - tz) - 1) n += a || b ? 1 : 2 }
    n -= (up - 1) * 1.5; if (n > most + .01) { most = n; best = [w[0], w[1], w[2], cx, cy, cz] }
  }
  return best
}
/** A cut: the camera is at once somewhere else. The picture fades for a moment. */
const cut = () => set(s => ({ cuts: s.cuts + 1 }))
/** The point on the ground the camera looks at. Shadows and rain follow it. */
export const aim = new THREE.Vector3(8, 3, 8)
/** How far the camera is from that point. Sounds get quieter with it. */
export const lens = { far: 60 }
const UP = new THREE.Vector3(0, 1, 0), keys = new Set<string>(), v = new THREE.Vector3(), side = new THREE.Vector3()

export function Rig() {
  const controls = useRef<any>(null), { camera, size, gl, scene, events } = useThree(), touched = useRef(false), held = useRef(false), intro = useRef(0), shift = useRef([0, 0]), wanted = useRef(0), talk = useRef(0), ride = useRef({ t0: 0, end: 0 }), shot = useRef(0), test = useRef({ at: 0, bad: 0, n: 0, cuts: 0 }), swing = useRef({ at: 0, by: 0, wall: 0 }), sel = useStore(s => s.sel), follow = useStore(s => s.follow)
  // A small handle for tests and screenshots: town.look(camera x, y, z, target x, y, z)
  useEffect(() => { Object.assign(window, { town: { fly: flyTo, heard, meter, lines: () => lines, origin, world, get, set, seen, gl, scene, camera, time: (h: number) => { const l = get().layout!, m = townMinutes() % 1440; world.offset += ((h * 60 - m + 1440) % 1440) * l.minute }, look: (...n: number[]) => { touched.current = true; wanted.current = 0; set({ follow: false }); camera.position.set(n[0], n[1], n[2]); controls.current.target.set(n[3], n[4], n[5]) } } }) }, [])
  useEffect(() => {
    camera.position.set(40, 34, 78); controls.current?.target.set(8, 3, 8)
    const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '')
    const down = (e: KeyboardEvent) => { if (typing() || e.ctrlKey || e.metaKey) return; keys.add(e.key.toLowerCase()); if (/^(w|a|s|d|q|e|arrow)/.test(e.key.toLowerCase())) { touched.current = true; flight.to = null; stop(); if (!/^(q|e)$/.test(e.key)) set({ follow: false }) } if (e.key === 'Escape') set({ sel: null, dialog: null, follow: false }) }
    const up = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase()), blur = () => keys.clear()
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur)
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur) }
  }, [])
  useEffect(() => { ride.current.t0 = 0; if (sel) { touched.current = true; flight.to = null; wanted.current = get().director ? 0 : innerWidth > 760 ? 6.8 : 8.6; swing.current.at = 0 } }, [sel])
  // The controls disconnect and connect again whenever this function changes. In the middle of a drag they would then miss the release of the button and ignore the mouse from then on, so it must stay the same function for good.
  const steer = useCallback(() => { touched.current = true; flight.to = null; wanted.current = 0; stop() }, [])
  // What the controls do not do themselves: let go of somebody when the view is dragged away, and never keep a button held that was released elsewhere.
  useEffect(() => {
    const el: HTMLElement = events.connected ?? gl.domElement, down = new Map<number, { x: number; y: number; move: boolean }>()
    const press = (e: PointerEvent) => { down.set(e.pointerId, { x: e.clientX, y: e.clientY, move: e.pointerType === 'touch' ? down.size === 0 : e.button === 0 && !(e.ctrlKey || e.metaKey || e.shiftKey) }); if (down.size > 1) down.forEach(p => (p.move = false)) }
    const drop = () => { const ids = [...down.keys()]; down.clear(); held.current = false; ids.forEach(pointerId => el.dispatchEvent(new PointerEvent('pointercancel', { pointerId }))) }
    const drag = (e: PointerEvent) => {
      const p = down.get(e.pointerId); if (!p) return
      if (e.pointerType === 'mouse' && !e.buttons) return drop()
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return
      held.current = true; if (p.move && get().follow) set({ follow: false })
    }
    const release = (e: PointerEvent) => { down.delete(e.pointerId); if (!down.size) held.current = false }
    el.addEventListener('pointerdown', press); addEventListener('pointermove', drag); addEventListener('pointerup', release); addEventListener('pointercancel', release); addEventListener('blur', drop)
    return () => { el.removeEventListener('pointerdown', press); removeEventListener('pointermove', drag); removeEventListener('pointerup', release); removeEventListener('pointercancel', release); removeEventListener('blur', drop) }
  }, [events.connected, gl]) // the same element that the controls listen to
  useFrame((_, raw) => {
    const c = controls.current; if (!c) return
    const dt = Math.min(raw, .1), T = c.target as THREE.Vector3
    if (flight.to !== null) {
      touched.current = true; wanted.current = 0; if (flight.k < 0) {
        // To another part of the line it is too far to fly: cut to a place close by, and fly the last bit.
        if (Math.abs(flight.to - T.x) > 1400 || isReal(flight.to) !== isReal(T.x)) { cut(); const w = flight.view, s = isReal(flight.to) ? 260 : 60; T.set(flight.to + w[0] + s * .3, w[1], flight.z + w[2]); camera.position.set(flight.to + w[3] + s, w[4] + s * .4, flight.z + w[5] + s * .3) }
        flight.k = 0; flight.from.copy(T); flight.cam.copy(camera.position); flight.time = matchMedia('(prefers-reduced-motion: reduce)').matches ? .01 : 1.8 + Math.min(5, Math.abs(flight.to - T.x) / 190) }
      flight.k = Math.min(1, flight.k + dt / flight.time); const q = flight.k, e = q * q * q * (q * (q * 6 - 15) + 10), up = Math.sin(q * Math.PI) * Math.min(26, Math.abs(flight.to - flight.from.x) * .1)
      const w = flight.view
      // The houses there have to stand before it is known which side is open. Then the end of the flight moves over to the best view.
      if (isReal(flight.to)) {
        flight.late += dt; if (!flight.best && (flight.late > 6 || stands(get().layout!, flight.to + REALVIEW[3], flight.z + REALVIEW[5]) && stands(get().layout!, flight.to, flight.z))) flight.best = clearView(flight.to, flight.z, REALVIEW)
        if (flight.best) for (let i = 0; i < 6; i++) w[i] += (flight.best[i] - w[i]) * (1 - Math.exp(-dt * 2.6))
      }
      const there = !isReal(flight.to) || (!!flight.best && Math.abs(flight.best[3] - w[3]) + Math.abs(flight.best[4] - w[4]) + Math.abs(flight.best[5] - w[5]) < .6)
      T.lerpVectors(flight.from, v.set(flight.to + w[0], w[1], flight.z + w[2]), e); camera.position.lerpVectors(flight.cam, v.set(flight.to + w[3], w[4], flight.z + w[5]), e); camera.position.y += up; if (q >= 1 && there) flight.to = null
    } else if (!touched.current) {
      // Opening shot: come in from the sea, with the whole curve of the bay and the station behind it, then drift slowly along the promenade.
      if (get().ready) intro.current += dt; const k = 1 - Math.pow(1 - Math.min(1, intro.current / 8), 3), a = .5 - k * .82 + Math.max(0, intro.current - 8) * .006
      T.set(14 - 24 * k, 9 - 5.5 * k, -20 + 32 * k); const d = 128 - 82 * k; camera.position.set(T.x + Math.sin(a) * d, T.y + d * (.42 - .2 * k), T.z + Math.cos(a) * d * .9)
    } else {
      const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0), r = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0), u = (keys.has('e') ? 1 : 0) - (keys.has('q') ? 1 : 0)
      camera.getWorldDirection(v); v.y = 0; v.normalize(); side.set(-v.z, 0, v.x); const speed = camera.position.distanceTo(T) * .85 * dt
      if (f || r) { v.multiplyScalar(f * speed).addScaledVector(side, r * speed); T.add(v); camera.position.add(v) }
      if (u) camera.position.y = THREE.MathUtils.clamp(camera.position.y + u * speed, 1, isReal(T.x) ? 320 : 110)
      const who = follow && sel ? seen.get(sel) : null, D = get().director
      if (!D) shot.current = 0
      else if (!D.who) { // a view over the city, turning slowly
        if (shot.current !== D.n) { shot.current = D.n; const a = get().layout!.areas.find(q => q.id === D.area), x = a?.x ?? 0, z = a?.real ? a.platform.z : 0, raw = scenes(D.area, a?.real)[D.view], w = a?.real ? clearView(x, z, raw) : raw; T.set(x + w[0], w[1], z + w[2]); camera.position.set(x + w[3], w[4], z + w[5]); if (a?.real) for (let i = 0; i < 12 && roofAt(camera.position.x, camera.position.z) > camera.position.y - 2; i++) camera.position.y += 5 }
        side.copy(camera.position).sub(T).applyAxisAngle(UP, dt * (D.n % 2 ? .022 : -.022)); camera.position.copy(T).add(side)
      }
      if (who) {
        const a = world.agents.get(sel!), k = 1 - Math.exp(-dt * 4.5); const mate = a?.act.kind === 'talk' && a.act.with ? seen.get(a.act.with) : null; v.set(who.x, who.y + (a?.act.pose === 'sit' ? 1 : 1.25), who.z); if (mate) { v.x += (mate.x - who.x) / 2; v.z += (mate.z - who.z) / 2 }
        // Somebody in another part of the city: go there at once, not in a dash over all the roofs.
        if (!D && !get().replay && T.distanceTo(v) > 260) { cut(); T.copy(v); const f = (a?.act.face ?? 0) + .8; camera.position.set(v.x + Math.sin(f) * 9, v.y + 3, v.z + Math.cos(f) * 9) }
        // A replay and every shot of the Director start with a cut, not with a dash through the whole city.
        if (D ? shot.current !== D.n : get().replay && T.distanceTo(v) > 30) {
          T.copy(v); nearby.when = 0; const face = (a?.act.face ?? 0) + bend(a?.act.x ?? 0, a?.act.z ?? 0).turn
          // Somebody who builds is seen over the shoulder, with the new thing in front of them. Everyone else is seen from the front.
          const builds = D ? a?.act.kind === 'build' : get().replay!.events.some(e => e.type === 'thing_added' && e.agent === sel), line = mate ? Math.atan2(mate.x - who.x, mate.z - who.z) - face : 0, far = D ? (size.width < 760 ? 8.4 : mate ? 6 : 4.8 + (D.n % 3) * 1.1) : 6.4, high = D ? .7 + (D.n % 4) * .5 : 2
          if (D) { shot.current = D.n; ride.current.t0 = 0; if (mate) talk.current = a!.act.t0 }
          let best = 0
          for (const q of mate ? [line + 1.57, line - 1.57, line + 1.1, line - 1.1, line + 2, line - 2, 0] : builds ? [2.3, -2.3, 1.8, -1.8, Math.PI, .9, -.9] : [.95, -.95, 1.5, -1.5, .3, 2.2, -2.2, Math.PI]) { camera.position.set(v.x + Math.sin(face + q) * far, v.y + high, v.z + Math.cos(face + q) * far); if (!D) { if (!hidden(camera.position, T)) break; continue }
            const open = hidden(camera.position, T) ? .5 : free(scene, T, camera.position, sel); if (open > best) { best = open; side.copy(camera.position) } if (open >= far - .2) break }
          // No side is free: come closer, in front of whatever is in the way.
          if (D) { side.sub(T); camera.position.copy(T).addScaledVector(side.normalize(), Math.max(1.9, best - .4)); const q = test.current; test.current = { at: performance.now() + 350, bad: 0, n: D.n, cuts: q.n === D.n ? q.cuts + 1 : 0 } }
        }
        // The area may still be loading at the cut, and people walk behind things. Then the Director cuts again.
        if (D && performance.now() > test.current.at) { const early = performance.now() - D.since < 1300, q = test.current, far = camera.position.distanceTo(T); q.at = performance.now() + (early ? 300 : 700); if (early) nearby.when = 0; q.bad = hidden(camera.position, T) || free(scene, T, camera.position, sel) < far - .3 || (!early && blockedSoon(scene, a, who, T, camera.position)) ? q.bad + 1 : 0; if (q.bad > (early ? 0 : 1)) { if (q.cuts > 5) skip(); else shot.current = 0 } }
        const fast = a?.act.ride ? T.distanceTo(v) < 3 ? 1 : Math.max(k, 1 - Math.exp(-dt * 14)) : k // a train is too quick for a soft follow
        v.sub(T).multiplyScalar(fast); T.add(v); camera.position.add(v)
        // A building in the way: walk around the person to the nearest open side instead of looking through walls.
        const W = swing.current, clock = performance.now() / 1000
        // On a train: travel beside the open door, a little ahead, and look back at the face. Close to the coach: the posts and the other track are only a metre away. Afterwards, back to the usual distance.
        const r = a?.act.ride ? onTrain(get().layout!, a.act, now()) : null, R = ride.current
        if (r) { W.by = 0; W.at = clock + .3; if (R.t0 !== a!.act.t0) { R.t0 = a!.act.t0; R.end = clock + 2.6; wanted.current = 0 } if (clock < R.end) { const n = size.width < 760 ? 6.4 : 5, sn = Math.sin(r.face), cs = Math.cos(r.face), g = Math.sign(cs) * r.way * n; if (isReal(r.x)) v.set(cs * g + sn * 1.9, .6, cs * 1.9 - sn * g); else v.set(r.way * n, .6, .75); side.copy(camera.position).sub(T).lerp(v, 1 - Math.exp(-dt * 3.2)); camera.position.copy(T).add(side) } }
        else if (R.t0) { R.t0 = 0; wanted.current = innerWidth > 760 ? 6.8 : 8.6 }
        if (held.current) { W.by = 0; W.at = clock + 5 } // whoever turns the view by hand keeps it for a while
        if (clock > W.at) {
          W.at = clock + .3; W.by = 0; side.copy(camera.position).sub(T)
          // Two people talking are seen from the side, with both faces in view.
          const ask = mate && talk.current !== a!.act.t0; if (ask) { talk.current = a!.act.t0; if (size.width < 760 && side.length() < 9) wanted.current = 9.6; const line = Math.atan2(mate.x - who.x, mate.z - who.z), here = Math.atan2(side.x, side.z); let best = 9; for (const s of [1, -1]) { let q = line + s * Math.PI / 2 - here; q = Math.atan2(Math.sin(q), Math.cos(q)); v.copy(side).applyAxisAngle(UP, q).add(T); if (Math.abs(q) < Math.abs(best) && !hidden(v, T)) best = q } if (best < 9) W.by = best }
          // Walls that are in no list are found on the real shapes, twice in a row, so that a post that passes by does not turn the camera.
          const wall = !D && side.length() < 14 && free(scene, T, camera.position, sel, false) < side.length() - .4; W.wall = wall ? W.wall + 1 : 0; const shut = (p: THREE.Vector3) => hidden(p, T) || (W.wall > 1 && free(scene, T, p, sel, false) < side.length() - .4)
          if (!W.by && shut(camera.position)) for (let i = 1; i <= 9 && !W.by; i++) for (const s of [1, -1]) { v.copy(side).applyAxisAngle(UP, s * i * .35).add(T); if (!shut(v)) { W.by = s * i * .35 + s * .15; break } }
        }
        else if (D && !r) W.by += dt * (D.n % 2 ? .03 : -.03) // a slow turn keeps the picture alive
        if (Math.abs(W.by) > .01) { const q = W.by * (1 - Math.exp(-dt * 3)); W.by -= q; side.copy(camera.position).sub(T).applyAxisAngle(UP, q); camera.position.copy(T).add(side) }
        if (wanted.current) { side.copy(camera.position).sub(T); const d = side.length(), n = THREE.MathUtils.lerp(d, wanted.current, 1 - Math.exp(-dt * 3)); side.multiplyScalar(n / d); if (side.y > n * .5) side.y = THREE.MathUtils.lerp(side.y, n * .3, dt * 2); camera.position.copy(T).add(side); if (Math.abs(d - wanted.current) < .15) wanted.current = 0 }
      }
    }
    const l = get().layout, real = isReal(T.x), old = (l?.areas ?? []).filter(q => !q.real).map(q => q.x), C = l?.city, x = real && C ? THREE.MathUtils.clamp(T.x, C.x1 + 60, C.x0 - 60) : THREE.MathUtils.clamp(T.x, Math.min(0, ...old) - 76, Math.max(0, ...old) + 76), z = real && C ? THREE.MathUtils.clamp(T.z, C.z0 + 60, C.z1 - 60) : THREE.MathUtils.clamp(T.z, -104, 62); camera.position.x += x - T.x; camera.position.z += z - T.z; T.x = x; T.z = z; T.y = THREE.MathUtils.clamp(T.y, -1, real ? 30 : 12); c.maxDistance = real ? 460 : 135;
    // Under the roof of a platform the camera stays below it, and it never ends up inside a house.
    const P = camera.position; if (real) { if (follow && sel && T.y < 6 && roofed(P, T)) P.y += (PLAT + 3.9 - P.y) * Math.min(1, dt * 5); const top = (!follow || !sel) && P.y < 70 ? roofAt(P.x, P.z) : 0; if (top > P.y - 1.5) P.y += (top + 2 - P.y) * Math.min(1, dt * 6) } if (camera.position.y < .5) camera.position.y = .5
    c.update(); aim.copy(T); lens.far = camera.position.distanceTo(T)
    const eyes = camera as THREE.PerspectiveCamera, close = real ? THREE.MathUtils.clamp(lens.far * .02, .3, 4) : .3, deep = real ? 2200 : 900; if (Math.abs(eyes.near - close) > .04 * close || eyes.far !== deep) { eyes.near = close; eyes.far = deep; eyes.updateProjectionMatrix() }
    // Keep the chosen person in the free part of the screen, beside or above the panel.
    const wide = size.width > 760, open = !!get().sel && !get().replay && !get().director, tx = open && wide ? 190 : 0, ty = open && !wide ? size.height * .2 : 0, s = shift.current, k = Math.min(1, dt * 5); s[0] += (tx - s[0]) * k; s[1] += (ty - s[1]) * k
    const cam = camera as THREE.PerspectiveCamera; if (Math.abs(s[0]) + Math.abs(s[1]) > .5) cam.setViewOffset(size.width, size.height, s[0], s[1], size.width, size.height); else if (cam.view?.enabled) cam.clearViewOffset()
  })
  return <MapControls ref={controls} makeDefault enableDamping dampingFactor={.09} minDistance={2.2} maxDistance={135} maxPolarAngle={1.53} zoomSpeed={.9} rotateSpeed={.6} onStart={steer} />
}
