import * as THREE from 'three'
import type { Layout, Line } from '../../net'
import { into, out, type Pose, type Ride } from '../aboard'
import { glowMat, Parts, uNight } from '../geo'
import { bulb, rod } from '../vehicles'
import { emu, emuMat, People } from '../real/moving'
import { inTrain, leg } from '../real/busy'
import { festival } from '../real/feast'
import { cabOf, IN, kindOf, news, platformSide, runIn, seedOf, spotsIn, whoIs, type Spot } from '../ride'
import { LINE } from '../tracks'

// A coach of a local train from inside: the shell that all trains have, and in it what only a passenger sees. Benches, racks with bags, handles that swing, fans, notices, the map of the line, the lamp board with the next station, and people who get on and off. Our own design after the coaches that run in Mumbai.
const F = IN.floor, R = IN.roof, X = IN.x, STEEL = '#c3c4c0', BAR = '#e2e0d6'
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1)
/** Rails under the ceiling with their handles: x, z. */
export function handles(coach: number) { const cab = cabOf(coach), out: [number, number][] = []; for (const s of [-1, 1]) for (let i = 0; i < 33; i++) { const z = -9.6 + i * .6; if (cab && z * cab > 7.8 || kindOf(coach) === 'A' && Math.abs(z - IN.wall) < .25) continue; out.push([s * .46, z]) } for (const d of IN.doors) for (const x of [-1.1, -.8, .8, 1.1]) for (const e of [-1, 1]) if (!(cab && (d + e * .72) * cab > 7.8) && !(kindOf(coach) === 'A' && Math.abs(d + e * .72 - IN.wall) < .35)) out.push([x, d + e * .72]); return out }
const FANS = [-8.4, -5.2, -1.75, 1.75, 5.2, 8.4]
function fittings(k: Parts, coach: number) {
  const cab = cabOf(coach), first = kindOf(coach) === 'A', open = (z: number) => !cab || z * cab < 7.9, H = 10.1
  const bench = (x: number, z: number, wide: number, look: 1 | -1, soft: boolean) => { // a seat, a back that leans, their frame. look: which way one sits
    const c = soft ? '#7a2f3a' : '#2f7a86', d = soft ? '#8d3a46' : '#3b8a95', y = F + .44; k.box(wide, soft ? .11 : .05, .42, c, [x, y + (soft ? .02 : 0), z + look * .23], undefined, soft ? .04 : .02); k.box(wide, soft ? .6 : .56, soft ? .09 : .045, d, [x, y + .36, z + look * .045], [-look * .12, 0, 0], soft ? .035 : .02)
    if (!soft) for (let i = 0; i < 5; i++) k.slab(wide - .06, .012, .012, '#24626c', [x, y + .14 + i * .1, z + look * (.075 - i * .012)]); else for (const e of [-1, 0, 1]) k.slab(.012, .54, .012, '#5f222c', [x + e * wide * .25, y + .36, z + look * .092], [-look * .12, 0, 0])
    for (const e of [-1, 1]) { k.slab(.035, .44, .035, STEEL, [x + e * (wide / 2 - .05), F + .22, z + look * .34]); k.slab(.035, .03, .4, STEEL, [x + e * (wide / 2 - .05), F + .4, z + look * .2]) }
  }
  for (const m of IN.bays) for (const e of [-1, 1]) for (const s of [-1, 1]) if (open(m + e * 1.6)) { const soft = first && m > 0, z = m + e * 1.2, x = s * (.52 + .49); bench(x, z, .98, 1, soft); bench(x, z, .98, -1, soft)
    // a bar to hold on to at the passage, up to the rack
    rod(k, [s * .5, F, z], [s * .5, R - .02, z], .017, .017, BAR, 7); k.box(.05, .1, .5, STEEL, [s * .52, F + 1.06, z], undefined, .02) }
  for (const e of [-1, 1]) if (e !== cab) for (const s of [-1, 1]) bench(s * 1.01, e * 9.99, .98, -e as 1, first && e > 0)
  // racks over the benches, with what people have put there
  for (const m of IN.bays) for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) rod(k, [s * (1.0 + i * .115), F + 1.98, m - 2.45], [s * (1.0 + i * .115), F + 1.98, m + 2.45], .009, .009, BAR, 4); rod(k, [s * .99, F + 2.05, m - 2.45], [s * .99, F + 2.05, m + 2.45], .013, .013, BAR, 6); for (const z of [-2.45, -.82, .82, 2.45]) { k.slab(.5, .022, .025, STEEL, [s * 1.26, F + 1.965, m + z]); k.slab(.022, .32, .025, STEEL, [s * 1.0, F + 2.12, m + z]) }
    for (let i = 0; i < 4; i++) { const z = m - 1.9 + i * 1.2 + k.rand(-.2, .2), c = k.pick(['#33506b', '#7a3a30', '#26282e', '#8a6a4a', '#4f6b3a', '#b5533c', '#5b2f63']), t = k.rand(); if (t > .72) continue; if (t < .3) { k.box(.34, .3, .46, c, [s * 1.26, F + 2.14, z], [0, k.rand(-.2, .2), 0], .09); k.box(.06, .15, .28, '#17181c', [s * 1.095, F + 2.1, z], undefined, .028); for (const e of [-1, 1]) k.slab(.36, .012, .03, '#17181c', [s * 1.26, F + 2.292, z + e * .12]) } else if (t < .52) { k.box(.38, .2, .56, c, [s * 1.25, F + 2.09, z], undefined, .08); k.add(new THREE.TorusGeometry(.1, .012, 4, 8, Math.PI), '#1b1c20', { p: [s * 1.25, F + 2.18, z] }) } else { k.cyl(.1, .1, .3, '#b9bbb6', [s * 1.24, F + 2.14, z], undefined, 10); k.cyl(.104, .104, .02, '#8b8d8a', [s * 1.24, F + 2.16, z], undefined, 10); k.add(new THREE.TorusGeometry(.07, .008, 4, 8, Math.PI), '#8b8d8a', { p: [s * 1.24, F + 2.29, z] }) } } }
  // rails for the handles, held by the ceiling
  const from = cab < 0 ? -7.9 : -H + .15, to = cab > 0 ? 7.9 : H - .15; for (const s of [-1, 1]) { rod(k, [s * .46, R - .3, from], [s * .46, R - .3, to], .017, .017, BAR, 6); for (let z = from + .4; z < to; z += 1.72) rod(k, [s * .46, R - .3, z], [s * .46, R - .02, z], .012, .012, STEEL, 5) }
  for (const d of IN.doors) for (const e of [-1, 1]) if (open(d + e * .72) && !(first && Math.abs(d + e * .72 - IN.wall) < .3)) rod(k, [-X + .04, R - .3, d + e * .72], [X - .04, R - .3, d + e * .72], .015, .015, BAR, 6)
  // the vestibule: bars at both sides of each door, a pole in the middle, the edge of the floor in yellow
  for (const d of IN.doors) { if (!open(d)) continue; rod(k, [0, F, d], [0, R, d], .021, .021, BAR, 8); k.cyl(.045, .05, .03, STEEL, [0, F + .015, d], undefined, 10); for (const s of [-1, 1]) { k.slab(.13, .012, 1.44, '#e0b23a', [s * (X - .06), F + .006, d]); for (let i = 0; i < 9; i++) k.slab(.13, .014, .02, '#3a3c42', [s * (X - .06), F + .007, d - .64 + i * .16]); for (const e of [-1, 1]) { rod(k, [s * (X - .1), F + .75, d + e * .86], [s * (X - .1), F + 1.75, d + e * .86], .015, .015, BAR, 6); for (const y of [.75, 1.75]) rod(k, [s * (X - .1), F + y, d + e * .86], [s * X, F + y, d + e * .86], .012, .012, STEEL, 5) } } }
  // the floor: a lighter path with studs
  k.slab(.9, .008, to - from, '#7f827f', [0, F + .002, (from + to) / 2]); for (let i = 0; i < Math.floor((to - from) / .3); i++) for (const x of [-.3, -.1, .1, .3]) k.slab(.03, .006, .1, '#959894', [x, F + .008, from + .15 + i * .3 + (Math.abs(x) < .2 ? .15 : 0)])
  // ceiling: panels with their joints, air vents, cages of the fans
  for (let z = -8.6; z < 8.7; z += 1.72) if (open(z)) k.slab(X * 2 - .1, .006, .018, '#b9b7ab', [0, R - .043, z]); for (const s of [-1, 1]) k.slab(.02, .008, to - from, '#b9b7ab', [s * .95, R - .043, (from + to) / 2])
  for (const z of FANS) if (open(z)) { for (const q of [.21, .15, .085]) k.add(new THREE.TorusGeometry(q, .0055, 4, 18), '#b9bbb6', { p: [0, R - .235, z], r: [Math.PI / 2, 0, 0] }); for (let i = 0; i < 6; i++) k.slab(.42, .007, .007, '#b9bbb6', [0, R - .235, z], [0, i * Math.PI / 6, 0]); k.add(new THREE.TorusGeometry(.21, .007, 4, 18), '#b9bbb6', { p: [0, R - .09, z], r: [Math.PI / 2, 0, 0] }); for (let i = 0; i < 6; i++) k.slab(.007, .15, .007, '#b9bbb6', [Math.cos(i * 1.047) * .21, R - .16, z + Math.sin(i * 1.047) * .21]); k.cyl(.05, .06, .12, '#5a5c60', [0, R - .11, z], undefined, 10) }
  // tubes along both sides of the passage
  for (const z of [-6.9, -3.45, 0, 3.45, 6.9]) for (const s of [-1, 1]) if (open(z + 1)) { k.box(.13, .04, 1.36, '#d8d6ca', [s * .72, R - .06, z], undefined, .015); k.slab(.075, .035, 1.24, '#fff4d8', [s * .72, R - .088, z], undefined, 'glow'); bulb(k) }
  // the chain that stops the train, its red handle
  for (const m of IN.bays) for (const s of [-1, 1]) { k.box(.05, .1, .34, '#d8d6ca', [s * (X - .02), F + 2.24, m], undefined, .01); k.box(.03, .035, .2, '#c8322a', [s * (X - .055), F + 2.19, m], undefined, .012) }
  if (first) { // the wall before the first class: steel below, a grille above, closed
    const z = IN.wall; k.slab(X * 2, .98, .045, '#cfcdc0', [0, F + .49, z]); k.slab(X * 2, .05, .06, STEEL, [0, F + 1, z]); for (let i = 0; i < 25; i++) rod(k, [-X + .06 + i * .124, F + 1, z], [-X + .06 + i * .124, R - .06, z], .007, .007, STEEL, 4); for (const y of [1.55, 2.1]) k.slab(X * 2, .025, .03, STEEL, [0, F + y, z]); k.slab(X * 2, .1, .05, '#cfcdc0', [0, R - .07, z])
  }
}
/** Words that every passenger knows, and three advertisements for shops that do not exist. */
const NOTICES: [string, string, string, string][] = [['#f4f0e4', '#b01f24', 'DO NOT LEAN OUT', 'of a running train'], ['#f4f0e4', '#17407a', 'PULL CHAIN', 'only in danger. Penalty for misuse'], ['#1f5f46', '#ffffff', 'KEEP YOUR COACH CLEAN', 'It is your train'], ['#f3c62f', '#7a1616', 'Vidyuto Coaching', '8th to 12th . Science . First week free'], ['#14407c', '#ffffff', 'NO SMOKING', 'No spitting'], ['#c2185b', '#ffffff', 'Hirvani Sarees', 'Wedding collection, near the station'], ['#f4f0e4', '#5b2f63', 'SEATS FOR SENIOR CITIZENS', 'Please offer yours'], ['#0e7282', '#ffffff', 'Zorvi Medical', 'Open 24 hours . Home delivery']]
const CELL = [512, 128] as const
/** Somebody of the crowd in the coach: at his place, or on the way in or out. */
type Guest = { id: number; from: number; /** 1 comes in, -1 goes out, 0 stays. */ way: 1 | -1 | 0; at: number; x: number; z: number; face: number; steps: number }
export class Coach {
  group = new THREE.Group(); heads = 0; full = 0
  private dead: (() => void)[] = []; private straps: THREE.InstancedMesh; private bars: [number, number][]; private blades: THREE.InstancedMesh; private led: { g: CanvasRenderingContext2D; map: THREE.CanvasTexture; text: string }; private lit: THREE.MeshStandardMaterial[] = []
  private people: People; private base = new THREE.Vector3(1e9, 0, 0); private spots: Spot[]; private first: number[]; private seats: (Guest | null)[]; private going: (Guest & { spot: Spot; side: number })[] = []; private leg = -1; private seed: number; private pull = 0; private was = 0; private side = 0; private most: number
  private line: Line; private k: number
  constructor(private l: Layout, ride: Ride, level: 'low' | 'medium' | 'high') {
    const [id, run] = runIn(ride.seat), coach = ride.seat.part, cab = cabOf(coach), line = this.line = l.trains.lines.find(q => q.id === id)!; this.k = run; this.seed = seedOf(line, run, coach); this.group.name = 'coach'; this.group.rotation.order = 'YXZ'
    const shell = emu(cab, kindOf(coach) === 'B', cab < 0 ? 'LOCAL 12' : '', true); fittings(shell, coach)
    for (const [kind, mat] of [['solid', emuMat], ['glow', glowMat]] as const) { const g = shell.merged(kind); if (!g) continue; const o = new THREE.Mesh(g, mat); o.castShadow = kind === 'solid'; o.receiveShadow = true; o.frustumCulled = false; this.group.add(o); this.dead.push(() => g.dispose()) }
    // handles: a strap and a ring that hang from the rails
    const s = new Parts(3); s.slab(.028, .2, .006, '#4a4c50', [0, -.1, 0]); s.box(.05, .035, .05, '#5a5c60', [0, 0, 0], undefined, .01); const tri: [number, number][] = [[0, -.19], [-.085, -.335], [.085, -.335]]; tri.forEach((p, i) => { const q = tri[(i + 1) % 3]; rod(s, [0, p[1], p[0]], [0, q[1], q[0]], .0105, .0105, '#f0ede2', 5) }); const strap = s.merged('solid')!
    this.bars = handles(coach); this.straps = new THREE.InstancedMesh(strap, emuMat, this.bars.length); this.straps.frustumCulled = false; this.group.add(this.straps); this.dead.push(() => { strap.dispose(); this.straps.dispose() })
    const f = new Parts(4); for (let i = 0; i < 3; i++) f.slab(.17, .006, .07, '#8b8f92', [Math.cos(i * 2.094) * .1, 0, Math.sin(i * 2.094) * .1], [.3, -i * 2.094, 0]); f.cyl(.03, .03, .03, '#5a5c60', [0, 0, 0], undefined, 8); const fan = f.merged('solid')!, fans = FANS.filter(z => !cab || z * cab < 7.9); this.blades = new THREE.InstancedMesh(fan, emuMat, fans.length); this.blades.userData.z = fans; this.blades.frustumCulled = false; this.group.add(this.blades); this.dead.push(() => { fan.dispose(); this.blades.dispose() })
    this.signs(coach, line, level === 'low' ? .5 : 1)
    this.led = this.board(coach, level === 'low' ? .5 : 1)
    this.spots = spotsIn(coach); this.seats = this.spots.map(() => null); this.first = this.spots.map((_, i) => i).sort((a, b) => this.spots[a].much - this.spots[b].much); this.most = { high: 130, medium: 84, low: 42 }[level]; this.people = new People(this.most + 20, this.base); this.dead.push(() => this.people.dispose())
  }
  /** What has to be drawn beside the coach: the people stand on the map, not in the frame of the coach. */
  get crowd() { return this.people.group }
  private quad(w: number, h: number, u: [number, number, number, number], x: number, y: number, z: number, turn: number, to: THREE.BufferGeometry[]) { const g = new THREE.PlaneGeometry(w, h), a = g.attributes.uv; for (let i = 0; i < 4; i++) a.setXY(i, u[0] + a.getX(i) * u[2], u[1] + a.getY(i) * u[3]); g.applyMatrix4(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, turn, 0)), ONE)); to.push(g) }
  private join(list: THREE.BufferGeometry[]) { const g = new THREE.BufferGeometry(), n = list.length, p = new Float32Array(n * 12), m = new Float32Array(n * 12), u = new Float32Array(n * 8), idx: number[] = []; list.forEach((q, i) => { p.set(q.attributes.position.array, i * 12); m.set(q.attributes.normal.array, i * 12); u.set(q.attributes.uv.array, i * 8); idx.push(...[...q.index!.array].map(v => v + i * 4)); q.dispose() }); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setIndex(idx); return g }
  private show(g: THREE.BufferGeometry, map: THREE.Texture, glow: number) { const mat = new THREE.MeshStandardMaterial({ map, roughness: .7, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: glow }), o = new THREE.Mesh(g, mat); o.frustumCulled = false; this.group.add(o); this.dead.push(() => { g.dispose(); mat.dispose(); map.dispose() }); return mat }
  /** Notices between the windows and at the ends, and over each door the map of the line with every stop of this train. */
  private signs(coach: number, line: Line, fine: number) {
    const [W, H] = CELL, cv = document.createElement('canvas'), rows = 5; cv.width = W * 2 * fine; cv.height = H * rows * fine; const g = cv.getContext('2d')!; g.scale(fine, fine); g.textAlign = 'center'; g.textBaseline = 'middle'
    const fit = (t: string, font: (s: number) => string, s: number, room: number) => { do g.font = font(s--); while (s > 8 && g.measureText(t).width > room) }
    NOTICES.forEach(([bg, ink, a, b], i) => { const x = i % 2 * W, y = (i >> 1) * H; g.fillStyle = bg; g.fillRect(x, y, W, H); g.strokeStyle = ink; g.lineWidth = 5; g.strokeRect(x + 7, y + 7, W - 14, H - 14); g.fillStyle = ink; fit(a, s => `800 ${s}px "Figtree Variable", Arial, sans-serif`, 50, W - 50); g.fillText(a, x + W / 2, y + 50); fit(b, s => `600 ${s}px "Figtree Variable", Arial, sans-serif`, 26, W - 60); g.fillText(b, x + W / 2, y + 95) })
    const S = line.stops, L = LINE[line.corr ?? 'W'], y0 = H * 4; g.fillStyle = '#f7f4ea'; g.fillRect(0, y0, W * 2, H); g.fillStyle = L.color; g.fillRect(0, y0, W * 2, 20); g.fillStyle = '#fff'; g.font = '800 15px "Figtree Variable", Arial, sans-serif'; g.fillText(`${L.board}   ${line.name.toUpperCase()}`, W, y0 + 11); g.fillRect(0, 0, 0, 0); g.fillStyle = L.color; g.fillRect(34, y0 + 96, W * 2 - 68, 7)
    S.forEach((q, i) => { const x = 34 + (W * 2 - 68) * i / Math.max(1, S.length - 1), n = this.l.areas.find(a => a.id === q[0])?.platform.name ?? q[0]; g.fillStyle = '#fff'; g.strokeStyle = L.color; g.lineWidth = 4; g.beginPath(); g.arc(x, y0 + 99.5, 7, 0, 7); g.fill(); g.stroke(); g.save(); g.translate(x - 2, y0 + 86); g.rotate(-Math.PI / 5); g.textAlign = 'left'; g.fillStyle = '#26282e'; g.font = `700 ${S.length > 20 ? 13 : 15}px "Figtree Variable", Arial, sans-serif`; g.fillText(n, 0, 0); g.restore() })
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const quads: THREE.BufferGeometry[] = [], cab = cabOf(coach), cell = (i: number): [number, number, number, number] => [i % 2 / 2, 1 - ((i >> 1) + 1) / rows, .5, 1 / rows]; let n = coach
    for (const s of [-1, 1]) { const turn = -s * Math.PI / 2; for (const d of IN.doors) if (!cab || d * cab < 7) this.quad(1.86, .232, [0, 0, 1, 1 / rows], s * (X - .012), R - .2, d, turn, quads); for (const m of IN.bays) for (const e of [-1, 1]) this.quad(.62, .155, cell(n++ % 8), s * (X - .034), F + 1.02, m + e * 2.36, turn, quads); for (const m of IN.bays) this.quad(.9, .225, cell((n += 3) % 8), s * (X - .012), R - .22, m, turn, quads) }
    for (const e of [-1, 1]) for (const s of [-1, 1]) this.quad(.8, .2, cell(n++ % 8), s * 1.0, F + 1.62, e === cab ? e * 8.1 : e * 10.02, e > 0 ? Math.PI : 0, quads)
    if (kindOf(coach) === 'A') { this.quad(.9, .225, cell(6), 0, F + .72, IN.wall - .03, Math.PI, quads); this.quad(.9, .225, cell(1), 0, F + .72, IN.wall + .03, 0, quads) }
    this.lit.push(this.show(this.join(quads), map, .1))
  }
  /** Lamp boards across the passage: the next station in amber letters. */
  private board(coach: number, fine: number) {
    const cv = document.createElement('canvas'); cv.width = 640 * fine; cv.height = 80 * fine; const g = cv.getContext('2d')!; g.scale(fine, fine); const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; const quads: THREE.BufferGeometry[] = [], box = new Parts(6), cab = cabOf(coach)
    for (const z of [-5.95, -.95, 5.95]) if (!cab || z * cab < 7) { box.box(1.34, .2, .07, '#26282e', [0, R - .16, z], undefined, .015); for (const e of [-1, 1]) this.quad(1.28, .16, [0, 0, 1, 1], 0, R - .16, z + e * .037, e > 0 ? 0 : Math.PI, quads) }
    const b = box.merged('solid')!, o = new THREE.Mesh(b, emuMat); o.frustumCulled = false; this.group.add(o); this.dead.push(() => b.dispose()); this.show(this.join(quads), map, 1.1); return { g, map, text: '' }
  }
  private write(text: string) { const q = this.led; if (q.text === text) return; q.text = text; const g = q.g; g.fillStyle = '#0d0c0b'; g.fillRect(0, 0, 640, 80); g.fillStyle = '#ffa52e'; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = 54; do g.font = `800 ${s--}px "Figtree Variable", Arial, sans-serif`; while (s > 16 && g.measureText(text).width > 612); g.fillText(text, 320, 43); g.fillStyle = 'rgba(13,12,11,.5)'; for (let x = 0; x < 640; x += 5) g.fillRect(x, 0, 1.4, 80); for (let y = 0; y < 80; y += 5) g.fillRect(0, y, 640, 1.4); q.map.needsUpdate = true }
  /** Who is where: worked out anew at each stop. Those who get off walk to the door, then others come in. */
  private change(leg: number, much: number, t: number, fresh: boolean) {
    let n = 0; const mine = this.spots.map((q, i) => whoIs(q, i, this.seed, leg, much)), side = this.side || 1; for (const i of this.first) if (mine[i] >= 0 && n++ >= this.most) mine[i] = -1 // a weak machine draws fewer: those who came first
    this.spots.forEach((q, i) => { const old = this.seats[i], id = mine[i], doorway = Math.abs(q.x) > .7 && Math.abs(q.z - q.door) < .7; if (old?.id === id) return; const wait = doorway ? 0 : .8 + (i * .61803 % 1) * 5; if (old && !fresh) this.going.push({ ...old, way: -1, at: t + wait, spot: q, side }); this.seats[i] = id < 0 ? null : { id, from: i, way: fresh ? 0 : 1, at: fresh ? t : t + 6.5 + (i * .7548 % 1) * 8 + (doorway ? 3 : 0), x: q.x, z: q.z, face: q.face, steps: i } })
  }
  /** Somebody between his place and the platform. k: 0 at his place, 1 out on the platform. */
  private walk(q: Spot, side: number, k: number): [number, number, number, number] {
    const inner = Math.abs(q.x) > .5 && Math.abs(q.z - q.door) > .75, pts: [number, number][] = [[q.x, q.z], ...(inner ? [[Math.sign(q.x) * .22, q.z] as [number, number]] : []), [q.x * .2 + side * .25, q.door + (q.z > q.door ? .3 : -.3) * (inner ? 1 : .6)], [side * 1.5, q.door], [side * 2.5, q.door + (q.z > q.door ? .8 : -.8)]]
    let L = 0; const s = pts.map((p, i) => L += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), d = Math.max(0, Math.min(1, k)) * L; let i = 1; while (i < pts.length - 1 && s[i] < d) i++; const a = pts[i - 1], b = pts[i], u = (d - s[i - 1]) / (s[i] - s[i - 1] || 1); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, Math.atan2(b[0] - a[0], b[1] - a[1]), L]
  }
  update(t: number, dt: number, at: Pose, cam: THREE.Camera, agents: { x: number; z: number }[]) {
    const { l, line, k } = this; this.group.position.set(at.x, at.y, at.z); this.group.rotation.set(at.pitch, at.turn, at.roll, 'YXZ')
    const acc = dt > 0 ? (at.moving - this.was) / dt : 0; this.was = at.moving; if (Math.abs(acc) < 3) this.pull += (acc - this.pull) * Math.min(1, dt * 3); const s = Math.min(1, at.moving / 17)
    this.bars.forEach(([x, z], i) => { const a = i * 1.7, w = at.roll * 5 + s * (.07 * Math.sin(t * 3.1 + a) + .03 * Math.sin(t * 5.3 + a * 2)), f = this.pull * .11 + s * .06 * Math.sin(t * 2.7 + a * 1.3); this.straps.setMatrixAt(i, M.compose(P.set(x, R - .3, z), Q.setFromEuler(E.set(f, 0, w)), ONE)) }); this.straps.instanceMatrix.needsUpdate = true
    ;(this.blades.userData.z as number[]).forEach((z, i) => this.blades.setMatrixAt(i, M.compose(P.set(0, R - .17, z), Q.setFromEuler(E.set(0, t * 17 + i, 0)), ONE))); this.blades.instanceMatrix.needsUpdate = true; for (const m of this.lit) m.emissiveIntensity = .08 + uNight.value * .5
    const n = news(l, line, k, t), beat = Math.floor(t / 3.5) % 3; this.write(n.stands ? beat === 1 ? line.name.toUpperCase() : n.name.toUpperCase() : beat === 2 ? line.name.toUpperCase() : beat ? n.name.toUpperCase() : 'NEXT STATION')
    if (n.stands) { if (!this.side) this.side = platformSide(at) } else if (at.moving > 6) this.side = 0
    // People change while the train stands, half a second after it has stopped. Whoever looks in later finds them in their places.
    const g = leg(l, line, k, t), step = n.stands && n.leg > 0 ? n.leg : g.i, many = .12 + .88 * inTrain(l, line, Math.min(step, line.stops.length - 2), g.h, festival(t) !== '' ? 0 : g.day); if (step !== this.leg) { const fresh = this.leg < 0; if (fresh || !n.stands || n.left < 23.5) { this.leg = step; this.change(step, n.last ? 0 : many, t, fresh) } }
    if (Math.hypot(at.x - this.base.x, at.z - this.base.z) > 300) { this.base.set(Math.round(at.x / 100) * 100, 0, Math.round(at.z / 100) * 100); this.people.group.position.copy(this.base) } const C = this.people; C.begin(cam); let heads = 0; const eye = into(at, cam.position.x, cam.position.z), here = agents.map(a => into(at, a.x, a.z)).filter(a => Math.abs(a[0]) < 2 && Math.abs(a[1]) < 10.4)
    const put = (x: number, z: number, face: number, id: number, phase: number, walk: number, look: number) => { if (Math.hypot(x - eye[0], z - eye[1]) < (look === 1 ? .5 : .74) || here.some(a => Math.hypot(a[0] - x, a[1] - z) < .42)) return; const [X_, Z_] = out(at, x, z); C.put(X_, at.y + F - z * Math.sin(at.pitch), Z_, at.turn + face, id, phase, walk, look); heads++ }
    this.spots.forEach((q, i) => { const p = this.seats[i]; if (!p) return; const luck = Math.abs(Math.sin(p.id * 1.37 + i)) % 1, a = q.look === 1 ? 0 : (luck - .5) * .14, b = q.look === 1 ? 0 : (luck * 13 % 1 - .5) * .16
      if (p.way === 1) { if (t < p.at) return; const d = 1 - (t - p.at) * 1.15 / this.walk(q, this.side || 1, 0)[3]; if (d > 0) { const w = this.walk(q, this.side || 1, d); return put(w[0], w[1], w[2] + Math.PI, p.id, t * 6 + i, 1, 0) } p.way = 0 }
      put(q.x + a, q.z + b, q.face + (q.look === 1 ? 0 : (luck - .5) * .9) + s * .02 * Math.sin(t * 1.9 + i), p.id, luck * 6 + t * .4, 0, q.look === 3 && luck < .35 ? 0 : q.look) })
    this.going = this.going.filter(p => { if (t < p.at) { put(p.x, p.z, p.face, p.id, 0, 0, p.spot.look); return true } const d = (t - p.at) * 1.15 / this.walk(p.spot, p.side, 0)[3]; if (d >= 1) return false; const w = this.walk(p.spot, p.side, d); put(w[0], w[1], w[2], p.id, t * 6 + p.from, 1, 0); return true })
    C.end(); this.heads = heads; this.full = many
  }
  dispose() { this.dead.forEach(f => f()) }
}
