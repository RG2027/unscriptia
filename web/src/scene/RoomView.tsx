import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import { aim, flight } from '../camera/Rig'
import { grab } from '../files'
import { get, set, toast, useStore, world } from '../net'
import { heard } from './heard'
import { behind, visits } from './doors'
import { stage } from './light'
import { lying, openUp, opened, shut } from './real/opened'
import { look } from './real/far'
import { lain, seen } from './People'
import { blocks } from './shown'
import { indoors, roomAt, roomOf, within, type Room } from './rooms'
import { VENUES } from './venues'
import type { WebGLRenderTarget } from 'three'
import type { Inside } from './inside/room'

// The door between the city and a room. The code and the plan of a room come when somebody looks in, and go when nobody does. As long as a room is open the city outside is neither drawn nor moved, so a room is lighter than any street.
type Code = { merge?: typeof import('./inside/hallshell').mergeHall; Inside: typeof Inside; uCut: { value: number }; plan: import('./inside/shell').Plan }
const code = (r: Room, v: string): Promise<Code> => r.hall ? Promise.all([import('./inside/room'), import('./inside/hallshell'), import('./inside/make')]).then(([m, s, h]) => ({ Inside: m.Inside, uCut: m.uCut, plan: h.make(r.hall!, r.floor), merge: s.mergeHall })) : Promise.all([import('./inside/room'), grab(`/inside/${v}/${r.id}.json`).then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json() })]).then(([m, plan]) => ({ Inside: m.Inside, uCut: m.uCut, plan }))
/** How high the walls stay when one looks from above: in a home as a doll's house, in a mall up to the boards over the shops. */
const CUT = { home: 1.32, mall: 2.95, hall: 1.9 }
export function Rooms() {
  const id = useStore(s => s.room), level = useStore(s => s.level), l = useStore(s => s.layout), { gl, camera, scene } = useThree(), [view, setView] = useState<{ o: Inside; cut: { value: number }; plan: Code['plan'] } | null>(null), beat = useRef(0), /** From another floor of the same building one goes on looking the same way. */ left = useRef<{ base: string; eye: boolean } | null>(null)
  useEffect(() => {
    const room = roomOf(id), v = l?.city?.inside; if (!room || !v) { if (id) set({ room: null }); return } let gone = false, o: Inside | null = null
    code(room, v).then(async q => {
      if (gone) return; if (q.plan.hall) room.look = [q.plan.hall.heart[0] + q.plan.x, q.plan.hall.heart[1] + q.plan.z]; if (q.plan.hall?.door) { const d = q.plan.hall.door; room.at = [d[0] + q.plan.x, d[1] + q.plan.z, d[2]] } const O = q.plan.hall?.civic === 'centre' ? q.plan.outline : null; if (O) { const xs = O.filter((_, i) => !(i % 2)), zs = O.filter((_, i) => i % 2), x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2; room.mid = [x + q.plan.x, z + q.plan.z, Math.max(...xs.map((v, i) => Math.hypot(v - x, zs[i] - z)))] } const e = q.plan.hall?.eye; room.eye = e ? [e[0] + q.plan.x, e[1] + q.plan.z, e[2]] : undefined; room.lie = lying(q.plan); const view_ = o = new q.Inside(room, q.plan, level, q.merge); const was = gl.getRenderTarget(); gl.setRenderTarget((stage.composer as { inputBuffer?: WebGLRenderTarget } | null)?.inputBuffer ?? null); const ready = gl.compileAsync(o.group, camera, scene); gl.setRenderTarget(was); await Promise.race([ready, new Promise(f => setTimeout(f, 2500))]); if (gone) return
      if (indoors.on !== room.id) { if (left.current && left.current.base === room.base && !get().follow) indoors.eye = left.current.eye; else if (indoors.shot?.id !== room.id) indoors.shot = { id: room.id, eye: room.kind === 'hall' && (!/school|college|home|hospital|office|hotel|civic/.test(room.hall!.what) || VENUES.includes(room.hall!.civic ?? '')) /* where there are many small rooms one sees more from above */ }; heard.movers.clear() } const p = q.plan; indoors.high = p.h; indoors.blocks = blocks(p as Parameters<typeof blocks>[0]); indoors.walls = p.walls.filter(w => w[4] < 1 && w[6] !== 5).map(w => [w[0] + p.x, w[1] + p.z, w[2] + p.x, w[3] + p.z]); indoors.bounds = [...indoors.walls, ...room.outline.flatMap((_, i, o) => i % 2 ? [] : [[o[i], o[i + 1], o[(i + 2) % o.length], o[(i + 3) % o.length]]])]; indoors.cells = p.hall?.cells?.map(c => [c[0], c[1], c[2] + p.x, c[3] + p.z, ...c.slice(4)]) ?? null; setView({ o, cut: q.uCut, plan: p }); indoors.on = room.id; openUp(room, p, CUT[room.kind]); left.current = null; indoors.host = room.hall ? (who, place, how) => visits(room, place) ? view_.host(who, how) : null : null
    }, () => { if (!gone) { set({ room: null }); toast('This place cannot be opened just now.') } })
    return () => { gone = true; if (opened.room === room.id) shut(); if (indoors.on === room.id && get().room !== room.id) { left.current = roomOf(get().room)?.base === room.base ? { base: room.base, eye: indoors.eye } : null; indoors.on = indoors.walls = indoors.bounds = indoors.blocks = indoors.host = null; indoors.eye = false; if (!get().follow && !get().room && !get().director && flight.to === null && !get().walk) indoors.shot = { id: room.id, eye: false, out: true } } setView(null); o?.dispose() }
  }, [id, level, l])
  useFrame((_, raw) => {
    const s = get(), dt = Math.min(raw, .1)
    // Whoever is followed through a door takes the viewer along, in and out again.
    if ((beat.current += dt) > .25) { beat.current = 0; if (s.director) { if (s.room) set({ room: null }) } else if (s.follow && s.sel) { const p = seen.get(s.sel), r = p ? roomAt(p.x, p.z, world.agents.get(s.sel)?.act.floor)?.id ?? behind(world.agents.get(s.sel)?.act) : s.room; if (r !== s.room) set({ room: r }) } }
    if (!view || indoors.on !== view.o.room.id) return; const { o, cut, plan } = view, C = camera.position, r = o.room, who = s.follow && s.sel ? seen.get(s.sel) : null, eye = C.y < plan.h - .12 && within(r.outline, C.x, C.z); let to = eye ? plan.h + .05 : CUT[r.kind]; opened.on = opened.room === r.id && !eye; o.apart(!opened.on)
    if (who && within(r.outline, who.x, who.z)) { // a wall between the camera and the one who is followed goes down as far as it has to
      const head = lain.get(s.sel!), ax = (head?.[0] ?? who.x) - plan.x, az = (head?.[1] ?? who.z) - plan.z, bx = C.x - plan.x, bz = C.z - plan.z, y0 = who.y + (head ? .15 : 1.1); for (const [px, pz, qx, qz, lo, , sort] of plan.walls) { if (lo > 1 || sort === 4 || sort === 8) continue; const ux = qx - px, uz = qz - pz, dx = bx - ax, dz = bz - az, den = dx * uz - dz * ux; if (Math.abs(den) < 1e-6) continue; const k = ((px - ax) * uz - (pz - az) * ux) / den, m = ((px - ax) * dz - (pz - az) * dx) / den; if (k > .02 && k < 1 && m > 0 && m < 1) to = Math.min(to, Math.max(.2, Math.min(CUT[r.kind], y0 + (C.y - y0) * k - .55))) }
    }
    if (cut.value > plan.h + .05) cut.value = plan.h + .05; cut.value += (to - cut.value) * Math.min(1, dt * 7); if (eye && to > plan.h && cut.value > plan.h - .06) cut.value = 99
    indoors.cut = cut.value; look(camera, aim, s.level); o.update(s.paused ? 0 : dt, camera, world.agents.values(), seen); heard.crowd = o.heads
  })
  return view && <primitive object={view.o.group} />
}

