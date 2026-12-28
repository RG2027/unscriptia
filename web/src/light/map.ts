import { SIGHTS } from '../camera/director'
import { get, hour, now, select, set, small, world, type Agent } from '../net'
import { cover } from '../panels/slide'
import { METRO_LINE, metroLineOf, piece, shuttles, type Shuttle } from '../scene/metros'
import { COACH, corridors, frameOf, LINE, lines, loadLines, LONG, metroHalts, trainsNear } from '../scene/rails'
import { whereIs, type Spot } from '../where'
import outline from './outline.json'
import { DAY, NIGHT, SIZE, state as tiles, visible, waiting, wake } from './tiles'

// The flat map: one canvas, north up and west left. World x grows to the south, z to the west.
// It draws ten times a second at most, and only when something moved. What stands still (land, roads, houses, rails, names) is kept as one picture.
const GAP = 100, EDGE = 110, FONT = '"Figtree Variable", system-ui, sans-serif'
/** The middle of the picture, and how many pixels a metre has. */
export const view = { x: -20400, z: -1500, s: .4 }
export const stats = { frames: 0, bases: 0, ms: 0, total: 0, slowest: 0 }

/** 0 by day, 1 at night: as in scene/weather.ts, which needs three.js. */
export const dark = (h = hour()) => { const soft = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }; return h > 12 ? soft((h - 17.6) / 2) : 1 - soft((h - 5.4) / 1.6) }
const unpack = (p: Path2D, d: number[], close: boolean) => { let x = 0, z = 0; for (let i = 0; i < d.length; i += 2) { x += d[i] * 10; z += d[i + 1] * 10; if (i) p.lineTo(x, z); else p.moveTo(x, z) } if (close) p.closePath() }
const lay = (all: number[][], close: boolean) => { const p = new Path2D(); for (const d of all) unpack(p, d, close); return p }
let far: { water: Path2D; wood: Path2D; roads: Path2D[] } | null = null

type Box = { x: number; y: number; w: number; h: number }
type Seen = { a: Agent; x: number; y: number; asleep: boolean }
/** How long words stay up, as over the heads in the 3D city. */
const holds = (text: string) => 1.8 + Math.min(6.5, text.length * .055)
const names = new Map<string, number>(), said = new WeakMap<object, { rows: string[]; w: number }>()

export class FlatMap {
  private g: CanvasRenderingContext2D; private base = document.createElement('canvas'); private b = this.base.getContext('2d', { alpha: false })!
  private W = 0; private H = 0; private dpr = 1; private timer = 0; private key = ''; private look = ''; private drawn = { ...view }; private at = { ...view }
  private aim: { x: number; z: number; s: number } | null = null; private fresh = false; private seen: Seen[] = []; private stops: (Box & { go: () => void })[] = []; private fingers = new Map<number, { x: number; y: number }>(); private moved = 0; private off: (() => void)[] = []
  private shuttles: Shuttle[] | null = null
  /** Stations in the order in which their names get room: where the most trains stop comes first. */
  private rank: { id: string; name: string; x: number; z: number; color: string; big: boolean }[] = []; private spots = new Map<string, Spot>(); private tint = -1; private size: ResizeObserver
  private cv: HTMLCanvasElement
  constructor(cv: HTMLCanvasElement) {
    this.cv = cv; this.g = cv.getContext('2d', { alpha: false })!; far ??= { water: lay(outline.water, true), wood: lay(outline.wood, true), roads: outline.roads.map(r => lay(r, false)) }
    const on = <K extends string>(t: EventTarget, k: K, f: (e: any) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f, o); this.off.push(() => t.removeEventListener(k, f, o)) }
    on(cv, 'pointerdown', e => { if (e.button) return; cv.setPointerCapture?.(e.pointerId); if (!this.fingers.size) this.moved = 0; this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }) })
    on(cv, 'pointermove', e => this.drag(e)); on(cv, 'pointerup', e => { if (this.fingers.delete(e.pointerId) && !this.fingers.size && this.moved < 8) this.tap(e.clientX, e.clientY, e.pointerType === 'mouse' ? 15 : 26) }); on(cv, 'pointercancel', e => { this.fingers.delete(e.pointerId); this.moved = 99 })
    on(cv, 'wheel', e => { e.preventDefault(); this.aim = null; this.zoom(Math.exp(-Math.max(-160, Math.min(160, e.deltaY * (e.deltaMode ? 30 : 1))) * (e.ctrlKey ? .008 : .0022)), e.clientX, e.clientY) }, { passive: false })
    on(window, 'keydown', e => this.press(e)); on(document, 'visibilitychange', () => this.run()); on(window, 'resize', () => this.fit())
    this.size = new ResizeObserver(() => this.fit()); this.size.observe(cv); this.fit(); this.run()
  }
  close() { clearInterval(this.timer); this.off.forEach(f => f()); this.size.disconnect() }
  /** The clock of the map stands while nobody sees the page. */
  private run() { clearInterval(this.timer); if (!document.hidden) { this.timer = window.setInterval(() => this.tick(), GAP); wake() } }
  private fit() {
    const W = this.cv.clientWidth, H = this.cv.clientHeight; if (!W || !H) return; const dpr = Math.max(1, Math.min(2, devicePixelRatio || 1, Math.sqrt(2.6e6 / W / H))); if (W === this.W && H === this.H && dpr === this.dpr) return
    this.W = W; this.H = H; this.dpr = dpr; this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr); this.base.width = Math.round((W + 2 * EDGE) * dpr); this.base.height = Math.round((H + 2 * EDGE) * dpr); this.look = this.key = ''
  }

  // --- moving around ---
  /** The part of the world that has a map: north, south, east, west. */
  private land() { const c = get().layout?.city; return c && { n: Math.min(c.x0, c.x1), s: Math.max(c.x0, c.x1), e: Math.min(c.z0, c.z1), w: Math.max(c.z0, c.z1) } }
  private least() { const c = this.land(); return c ? Math.min(this.W / (c.w - c.e), this.H / (c.s - c.n)) * .94 : .01 }
  private hold() { const c = this.land(); view.s = Math.max(this.least(), Math.min(6, view.s)); if (c) { view.x = Math.max(c.n, Math.min(c.s, view.x)); view.z = Math.max(c.e, Math.min(c.w, view.z)) } }
  /** Between two drawings the finished picture is only pushed along, which costs nothing. */
  private push() { this.hold(); const d = this.drawn, k = view.s / d.s; this.cv.style.transform = `translate(${(view.z - d.z) * view.s}px, ${(d.x - view.x) * view.s}px) scale(${k})` }
  private pan(dx: number, dy: number) { this.aim = null; if (get().follow) set({ follow: false }); view.z += dx / view.s; view.x -= dy / view.s; this.push() }
  /** Zooms, and what is under this point of the screen stays there. */
  private zoom(by: number, px = this.W / 2, py = this.H / 2) { const z = view.z - (px - this.W / 2) / view.s, x = view.x + (py - this.H / 2) / view.s; view.s *= by; this.hold(); if (!get().follow) { view.z = z + (px - this.W / 2) / view.s; view.x = x - (py - this.H / 2) / view.s } this.push() }
  private drag(e: PointerEvent) {
    const f = this.fingers.get(e.pointerId); if (!f) { this.cv.style.cursor = e.pointerType === 'mouse' && this.who(e.clientX, e.clientY, 15).length ? 'pointer' : ''; return }
    const all = [...this.fingers.values()], old = { ...f }, dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; this.moved += Math.hypot(dx, dy)
    if (all.length === 1) { if (this.moved >= 8) this.pan(dx, dy) }
    else { const o = all.find(q => q !== f)!, before = Math.hypot(old.x - o.x, old.y - o.y), after = Math.hypot(f.x - o.x, f.y - o.y); this.moved = 99; this.pan(dx / 2, dy / 2); if (before > 10 && after > 10) this.zoom(after / before, (f.x + o.x) / 2, (f.y + o.y) / 2) }
  }
  private press(e: KeyboardEvent) {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName ?? '') || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === 'Escape') { const s = get(); if (s.dialog) set({ dialog: null }); else if (s.sel) select(null); return } if (get().dialog) return
    const way = ({ ArrowLeft: [90, 0], ArrowRight: [-90, 0], ArrowUp: [0, 90], ArrowDown: [0, -90] } as Record<string, [number, number]>)[e.key]; if (way && !(e.target as HTMLElement).closest?.('.panel')) { e.preventDefault(); this.pan(...way) } else if (e.key === '+' || e.key === '=') this.step(1.7); else if (e.key === '-') this.step(1 / 1.7)
  }
  /** The + and - buttons. */
  step(by: number) { const t = this.aim ?? view; this.aim = { x: t.x, z: t.z, s: Math.max(this.least(), Math.min(6, t.s * by)) } }
  /** Shows a place. Far away it cuts, close by it glides. */
  go(x: number, z: number, s = view.s) { set({ follow: false }); this.aim = { x, z, s }; if (Math.hypot(x - view.x, z - view.z) * Math.min(view.s, s) > 2500) { Object.assign(view, this.aim); this.aim = null } }
  whole() { const c = this.land(); if (c) { set({ follow: false }); this.aim = { x: (c.n + c.s) / 2, z: (c.e + c.w) / 2, s: this.least() } } }
  /** Where the visitor starts: around the station that has the most people awake close by. */
  start() {
    const l = get().layout; if (!l) return; const up = [...world.agents.values()].filter(a => a.act.kind !== 'sleep').map(a => whereIs(a, now(), this.spot(a.id))); let best = l.areas[0], most = -1
    for (const a of l.areas) { const n = up.filter(p => Math.hypot(p.x - a.x, p.z - a.platform.z) < 1300).length; if (n > most) { most = n; best = a } } Object.assign(view, { x: best.x, z: best.platform.z, s: small() ? .42 : .62 })
  }
  /** Goes to somebody who was just chosen, close enough to see them. */
  meet(id: string) { const a = world.agents.get(id); if (!a) return; const p = whereIs(a, now(), this.spot(id)), s = Math.max(view.s, 1.5); if (Math.hypot(p.x - view.x, p.z - view.z) * view.s > 1500) { view.s = s; Object.assign(view, this.middle(p)); this.aim = null } else this.aim = { ...this.middle(p, s), s } }
  /** The panel covers a part of the picture: the chosen person stands in the middle of the rest. */
  private middle(p: { x: number; z: number }, s = view.s) { return { x: p.x + Math.min(cover.up, this.H * .6) / 2 / s, z: p.z - cover.right / 2 / s } }
  private spot(id: string) { let p = this.spots.get(id); if (!p) this.spots.set(id, p = { x: 0, z: 0, face: 0, walked: 0, speed: 0 }); return p }
  private who(px: number, py: number, r: number) { return this.seen.map(p => ({ p, d: Math.hypot(p.x - px, p.y - py) })).filter(q => q.d < r).sort((a, b) => a.d - b.d).map(q => q.p.a.id) }
  private tap(px: number, py: number, r: number) {
    const ids = this.who(px, py, r), sel = get().sel; if (ids.length) return select(ids[(ids.indexOf(sel ?? '') + 1) % ids.length]) // a second tap takes the next one of a group
    const s = this.stops.find(q => px > q.x - 6 && px < q.x + q.w + 6 && py > q.y - 6 && py < q.y + q.h + 6); if (s) return s.go(); if (sel) select(null)
  }

  // --- drawing ---
  private tick() {
    const l = get().layout; if (!l || document.hidden || !this.W) return
    if (!lines && !this.fresh) { this.fresh = true; loadLines(l).then(() => { this.look = '' }).catch(() => setTimeout(() => { this.fresh = false }, 5000)) }
    if (!this.rank.length) this.order()
    const t0 = performance.now(), t = now(), { sel, follow } = get()
    if (this.aim) { const a = this.aim, k = .42; view.s *= (a.s / view.s) ** k; view.x += (a.x - view.x) * k; view.z += (a.z - view.z) * k; if (Math.abs(a.s / view.s - 1) < .01 && Math.hypot(a.x - view.x, a.z - view.z) * view.s < 1) { Object.assign(view, a); this.aim = null } this.hold() }
    const chosen = sel ? world.agents.get(sel) : undefined; if (chosen && follow && !this.fingers.size) { const m = this.middle(whereIs(chosen, t, this.spot(chosen.id))); if (this.aim) Object.assign(this.aim, this.middle(this.spot(chosen.id), this.aim.s)); else { const far = Math.hypot(m.x - view.x, m.z - view.z) * view.s, k = far > 2 && far < 900 ? .45 : 1; view.x += (m.x - view.x) * k; view.z += (m.z - view.z) * k } this.hold() }
    // Everybody in the picture. Whether anything moved is told by their places on the screen.
    const { W, H } = this, s = view.s, seen: Seen[] = []; let key = `${view.x.toFixed(1)} ${view.z.toFixed(1)} ${s.toFixed(5)} ${sel} `
    for (const a of world.agents.values()) { const asleep = a.act.kind === 'sleep'; if (asleep && s < .5 && a.id !== sel) continue; const p = whereIs(a, t, this.spot(a.id)), x = W / 2 - (p.z - view.z) * s, y = H / 2 + (p.x - view.x) * s; if (x < -60 || y < -60 || x > W + 60 || y > H + 60) continue; seen.push({ a, x, y, asleep }); const age = a.say ? t - a.say.at : 99; key += a.id.slice(0, 5) + Math.round(x * 2) + ',' + Math.round(y * 2) + (a.say && age > -1 && age < holds(a.say.text) ? 's' : '') + ' ' }
    const trains = s > .03 && lines ? trainsNear(l, t, view.x, view.z, Math.hypot(W, H) / 2 / s + 200) : []; for (const q of trains) key += Math.round(q.x * s * 2) + ',' + Math.round(q.z * s * 2) + ' '
    for (const m of world.meetings.values()) if (t > m.at - 600 && t < m.until) key += m.id
    this.seen = seen; const moved = this.ground(); if (!moved && key === this.key) return
    this.key = key; const g = this.g, d = this.dpr; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(this.base, Math.round((-EDGE + (view.z - this.at.z) * s) * d), Math.round((-EDGE + (this.at.x - view.x) * s) * d)); g.setTransform(d, 0, 0, d, 0, 0)
    this.rail(trains); this.pins(t); this.people(t); this.cv.style.transform = ''; Object.assign(this.drawn, view)
    const ms = performance.now() - t0; stats.frames++; stats.ms = ms; stats.total += ms; stats.slowest = Math.max(stats.slowest, ms)
  }
  private order() {
    const l = get().layout!, n = new Map<string, number>(); for (const t of l.trains.lines) t.stops.forEach((s, i) => n.set(s[0], (n.get(s[0]) ?? 0) + (i && i < t.stops.length - 1 ? 1 : 2.5)))
    this.rank = l.areas.map(a => ({ id: a.id, name: a.platform.name.replace(/ Station$/, ''), x: a.x, z: a.platform.z, color: LINE[a.corr ?? 'W']?.color ?? '#7a4f94', big: false })).sort((a, b) => (n.get(b.id) ?? 0) - (n.get(a.id) ?? 0)); this.rank.forEach((q, i) => { q.big = i < 22 })
  }
  /** Draws what stands still, a little bigger than the screen, so that small moves need no new drawing. True if it is new. */
  private ground() {
    const { W, H } = this, s = view.s, d = this.dpr, k = Math.round(dark() * 10) / 10, night = k > .5, w = W / 2 + EDGE, h = H / 2 + EDGE, c = this.at, l = get().layout!, calm = !this.aim
    const far_ = Math.max(Math.abs(view.x - c.x), Math.abs(view.z - c.z)) * s > EDGE - 4, area = visible(l, view.x - H / 2 / s, view.x + H / 2 / s, view.z - W / 2 / s, view.z + W / 2 / s, EDGE / s, s * d, night, calm)
    const look = `${s} ${k} ${tiles.version} ${area.near} ${area.list.length} ${W} ${H}`; if (look === this.look && !far_) return false
    this.look = look; this.tint = k; Object.assign(c, view); stats.bases++
    const g = this.b, C = night ? NIGHT : DAY, X = (z: number) => w - (z - c.z) * s, Y = (x: number) => h + (x - c.x) * s
    if (!area.all) { // the whole city in a few big shapes, where the fine map is not there or not yet
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = C.land; g.fillRect(0, 0, this.base.width, this.base.height); g.setTransform(0, s * d, -s * d, 0, (w + c.z * s) * d, (h - c.x * s) * d)
      g.fillStyle = C.ground[2]; g.fill(far!.wood, 'evenodd'); g.fillStyle = C.ground[0]; g.fill(far!.water, 'evenodd'); g.lineJoin = g.lineCap = 'round'
      for (const c of [1, 0]) { g.strokeStyle = night ? C.roads[c] : ['#f0b75a', '#f3d18a'][c]; g.globalAlpha = s < .03 ? .75 : 1; g.lineWidth = Math.max(c ? 9 : 14, (c ? .8 : 1.3) / s); g.stroke(far!.roads[c]); g.globalAlpha = 1 }
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = true
    // Whole pixels, so that no line shows between two tiles.
    for (const t of area.list) { const x0 = Math.round(X(t.z + SIZE) * d), x1 = Math.round(X(t.z) * d), y0 = Math.round(Y(t.x) * d), y1 = Math.round(Y(t.x + SIZE) * d); g.drawImage(t.cv!, x0, y0, x1 - x0, y1 - y0) }
    if (k > 0 && k < 1) { g.fillStyle = night ? `rgba(255, 176, 120, ${(1 - k) * .3})` : `rgba(58, 44, 104, ${k * .75})`; g.fillRect(0, 0, this.base.width, this.base.height) }
    g.setTransform(d, 0, 0, d, 0, 0); this.still(g, X, Y, night); return true
  }
  /** Rails, metro, stations and names. */
  private still(g: CanvasRenderingContext2D, X: (z: number) => number, Y: (x: number) => number, night: boolean) {
    const s = view.s, w = this.W + 2 * EDGE, h = this.H + 2 * EDGE, out = (x: number, z: number, m = 60) => { const a = X(z), b = Y(x); return a < -m || b < -m || a > w + m || b > h + m }, taken: Box[] = [], paper = night ? 'rgba(27, 31, 54, .92)' : 'rgba(255, 252, 244, .95)', ink = night ? '#f3ead6' : '#2b2f45'; this.stops = []
    g.lineJoin = g.lineCap = 'round'
    /** Only the pieces of a line that are in the picture. */
    const trace = (p: [number, number, number?][], by = 1) => { let on = false; g.beginPath(); for (let i = 0; i < p.length; i += by) { const hid = out(p[i][0], p[i][1], 40 + 200 * s) && (i + by >= p.length || out(p[i + by][0], p[i + by][1], 40 + 200 * s)); if (hid) { if (on) g.lineTo(X(p[i][1]), Y(p[i][0])); on = false } else if (on) g.lineTo(X(p[i][1]), Y(p[i][0])); else { g.moveTo(X(p[i][1]), Y(p[i][0])); on = true } } }
    if (lines) {
      if (s > .35) { g.strokeStyle = night ? '#59577a' : '#b9ab98'; g.lineWidth = Math.max(1, 1.6 * s); g.beginPath(); for (const q of lines.sidings) if (!out(q[0][0], q[0][1]) || !out(q[q.length - 1][0], q[q.length - 1][1])) q.forEach((p, i) => i ? g.lineTo(X(p[1]), Y(p[0])) : g.moveTo(X(p[1]), Y(p[0]))); g.stroke() }
      if (s > .02) for (const [i, p] of lines.metro.entries()) { trace(p, 1); g.strokeStyle = paper; g.lineWidth = Math.max(2.6, Math.min(12, 9 * s)) + 1.6; g.stroke(); g.lineWidth = Math.max(1.6, Math.min(9, 7 * s)); const on = (this.shuttles ??= shuttles(metroHalts)).filter(q => q.way === i); g.strokeStyle = metroLineOf(on[0]?.line ?? '').color; g.stroke(); for (const q of on.slice(1)) { trace(piece(p, q.at[0], q.at[q.at.length - 1]), 1); g.strokeStyle = metroLineOf(q.line).color; g.stroke() } } // two lines may share a viaduct
      if (s > .02) for (const id in METRO_LINE) { const p = metroHalts.filter(q => q.line === id && q.way < 0).map(q => [q.x, q.z] as [number, number]); if (p.length > 1) { trace(p); g.setLineDash([6, 5]); g.strokeStyle = METRO_LINE[id].color; g.lineWidth = Math.max(1.6, Math.min(5, 5 * s)); g.stroke(); g.setLineDash([]) } }
      if (s > .3) for (const st of lines.stations) if (!out(st.x, st.z ?? st.plats[0][0][1], 400 * s + 60)) { const f = frameOf(st); g.fillStyle = night ? '#6b6690' : '#d8cdbf'; g.strokeStyle = night ? '#8a84ae' : '#b5a68f'; g.lineWidth = 1; for (const p of st.plats) { g.beginPath(); p.forEach((q, i) => { const [x, z] = f.out(q[0], q[1]); if (i) g.lineTo(X(z), Y(x)); else g.moveTo(X(z), Y(x)) }); g.closePath(); g.fill(); g.stroke() } }
      for (const r of corridors.values()) {
        const color = LINE[r.id]?.color ?? '#7a4f94'; if (s < .5) { trace(r.p, Math.max(1, Math.round(4 / 25 / s))); g.strokeStyle = paper; g.lineWidth = s < .03 ? 3.6 : 6.5; g.stroke(); g.strokeStyle = color; g.lineWidth = s < .03 ? 2.2 : 3.8; g.stroke(); continue }
        for (let t = 0; t < r.n; t++) { g.beginPath(); let on = false; for (let i = 0; i < r.p.length; i++) { if (out(r.p[i][0], r.p[i][1], 60 + 60 * s)) { on = false; continue } const v = r.v0 - i * r.step; if (r.twin(v, t)) { on = false; continue } const q = r.at(v, t); if (on) g.lineTo(X(q.z), Y(q.x)); else { g.moveTo(X(q.z), Y(q.x)); on = true } } g.strokeStyle = night ? '#15182c' : 'rgba(120, 100, 84, .35)'; g.lineWidth = Math.min(16, 3.2 * s) + 1; g.stroke(); g.strokeStyle = color; g.lineWidth = Math.max(1.3, Math.min(4, 1.1 * s)); g.stroke() }
      }
    }
    const free = (b: Box, m = 3) => !taken.some(q => b.x < q.x + q.w + m && b.x + b.w > q.x - m && b.y < q.y + q.h + m && b.y + b.h > q.y - m)
    /** Writes a name beside a point, where there is room for it and where the edge of the screen does not cut it. */
    const write = (text: string, x: number, y: number, size: number, weight: number, color: string, gap: number) => {
      g.font = `${weight} ${size}px ${FONT}`; const wide = g.measureText(text).width; let box: Box | null = null
      for (const [bx, by] of [[x + gap, y - size * .62], [x - gap - wide, y - size * .62], [x - wide / 2, y + gap - 1], [x - wide / 2, y - gap - size * 1.2]]) { const b = { x: bx, y: by, w: wide, h: size * 1.24 }; if ((x < EDGE || x > w - EDGE || bx > EDGE + 3 && bx + wide < w - EDGE - 3) && free(b)) { box = b; break } } if (!box) return null
      taken.push(box); g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round'; g.strokeStyle = paper; g.lineWidth = 3.6; g.strokeText(text, box.x, box.y + box.h / 2); g.fillStyle = color; g.fillText(text, box.x, box.y + box.h / 2); return box
    }
    // First every dot, then the names, so that no name lies on a station.
    const here = this.rank.filter(q => !out(q.x, q.z, 20)), r = s < .02 ? 2.6 : s < .06 ? 3.6 : s < .3 ? 5 : 7
    for (const q of here) { const x = X(q.z), y = Y(q.x), e = q.big ? r * 1.25 : r; g.beginPath(); g.arc(x, y, e, 0, 6.2832); g.fillStyle = '#fffaf0'; g.fill(); g.strokeStyle = q.color; g.lineWidth = Math.max(1.5, e * .45); g.stroke(); if (s > .012) taken.push({ x: x - e, y: y - e, w: e * 2, h: e * 2 }) }
    for (const q of here) { const x = X(q.z), y = Y(q.x), z = s < .02 ? 11 : s < .08 ? 12 : 14, b = write(q.name, x, y, q.big ? z + 1.5 : z, q.big ? 700 : 600, ink, r + 5 + (s > .3 ? Math.min(36, s * 24) : 0)); if (b) this.stops.push({ ...b, x: b.x - EDGE, y: b.y - EDGE, go: () => this.go(q.x, q.z, Math.max(view.s, .62)) }) }
    if (s > .045) for (const [name, x, z] of Object.values(SIGHTS).flat()) if (!out(x, z)) { const a = X(z), b = Y(x); g.save(); g.translate(a, b); g.rotate(.7854); g.fillStyle = '#fffaf0'; g.fillRect(-5.500, -5.500, 11, 11); g.fillStyle = '#2f7f7a'; g.fillRect(-3.500, -3.500, 7, 7); g.restore(); write(name, a, b, 12.5, 600, night ? '#9fd8cf' : '#1f625e', 9) }
    if (s > .07) for (const q of metroHalts) if (!out(q.x, q.z)) { const x = X(q.z), y = Y(q.x); g.beginPath(); g.arc(x, y, s < .2 ? 2.6 : 4, 0, 6.2832); g.fillStyle = '#fffaf0'; g.fill(); g.strokeStyle = metroLineOf(q.line).color; g.lineWidth = 1.8; g.stroke(); if (s > .16) write(q.name, x, y, 11.5, 550, night ? '#c9c3d8' : '#5a5d72', 7) }
    // The names lie in the kept picture. The taps come from the screen, so they move along with it.
  }
  private rail(trains: ReturnType<typeof trainsNear>) {
    const g = this.g, s = view.s, { W, H } = this, night = this.tint > .5, long = LONG * COACH / 2; g.lineCap = 'butt'; g.lineJoin = 'round'
    for (const q of trains) {
      const x = W / 2 - (q.z - view.z) * s, y = H / 2 + (q.x - view.x) * s, m = long * s + 10; if (x < -m || y < -m || x > W + m || y > H + m) continue
      const half = Math.max(long, 8 / s), n = s > .3 ? 6 : 1; g.beginPath(); for (let i = -n; i <= n; i++) { const p = q.on.at(q.on.go(q.v, half * i / n), q.line.track), a = W / 2 - (p.z - view.z) * s, b = H / 2 + (p.x - view.x) * s; if (i > -n) g.lineTo(a, b); else g.moveTo(a, b) }
      const w = Math.max(5, Math.min(16, 3.4 * s)); g.strokeStyle = night ? '#0f1226' : '#fffaf0'; g.lineWidth = w + 2; g.stroke(); g.strokeStyle = LINE[q.on.id]?.color ?? '#7a4f94'; g.lineWidth = w; g.stroke(); if (s > .5) { g.strokeStyle = night ? '#ffd98a' : 'rgba(255, 250, 240, .85)'; g.lineWidth = w * .3; g.stroke() }
    }
  }
  /** A small flag where something is on, with its name when there is room. */
  private pins(t: number) {
    const g = this.g, s = view.s, { W, H } = this, night = this.tint > .5; if (s < .03) return
    for (const m of world.meetings.values()) {
      if (t < m.at - 600 || t > m.until) continue; const x = W / 2 - (m.z - view.z) * s, y = H / 2 + (m.x - view.x) * s - (s > .5 ? 10 : 0); if (x < -160 || y < -30 || x > W + 40 || y > H + 40) continue
      g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 20); g.strokeStyle = night ? '#fff3d6' : '#2b2f45'; g.lineWidth = 2; g.stroke(); g.beginPath(); g.moveTo(x, y - 21); g.lineTo(x + 14, y - 16.500); g.lineTo(x, y - 11); g.closePath(); g.fillStyle = t < m.at ? '#e6a32e' : '#c8472f'; g.fill()
      if (s > .2) { g.font = `650 12.5px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = 'round'; g.strokeStyle = night ? 'rgba(27, 31, 54, .92)' : 'rgba(255, 252, 244, .95)'; g.lineWidth = 3.4; g.strokeText(m.name || m.text, x + 18, y - 16); g.fillStyle = night ? '#ffc4a8' : '#8c2f1f'; g.fillText(m.name || m.text, x + 18, y - 16) }
    }
  }
  private people(t: number) {
    const g = this.g, s = view.s, sel = get().sel, night = this.tint > .5, { W, H } = this, paper = night ? 'rgba(27, 31, 54, .92)' : 'rgba(255, 252, 244, .95)', ink = night ? '#fff6e2' : '#2b2f45', boxes: Box[] = [], big = s >= 1.2, r = s < .05 ? 4 : s < .3 ? 5 : big ? 8 : 6.5
    const all = this.seen.sort((a, b) => Number(a.a.id === sel) - Number(b.a.id === sel) || a.y - b.y)
    for (const { a, x, y, asleep } of all) {
      if (a.id === sel) { g.beginPath(); g.arc(x, y, r + 6, 0, 6.2832); g.fillStyle = 'rgba(230, 163, 46, .35)'; g.fill(); g.strokeStyle = '#e6a32e'; g.lineWidth = 2.5; g.stroke() }
      g.globalAlpha = asleep ? .55 : 1; g.beginPath(); g.arc(x, y, r + 1.8, 0, 6.2832); g.fillStyle = night ? '#fff3d6' : '#fffaf0'; g.fill(); g.lineWidth = 1; g.strokeStyle = 'rgba(43, 47, 69, .5)'; g.stroke(); g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fillStyle = a.look.topColor; g.fill()
      if (big) { g.beginPath(); g.arc(x, y - 1, r * .56, 0, 6.2832); g.fillStyle = a.look.skin; g.fill(); g.beginPath(); g.arc(x, y - 1, r * .58, Math.PI, 0); g.fillStyle = a.look.hairColor; g.fill() } g.globalAlpha = 1
    }
    g.textBaseline = 'middle'; g.textAlign = 'left'
    // Words first, then names where there is still room. The chosen person always keeps the name.
    const clash = (b: Box) => boxes.some(q => b.x < q.x + q.w && b.x + b.w > q.x && b.y < q.y + q.h && b.y + b.h > q.y), talks: (() => void)[] = []
    for (const { a, x, y } of [...all].reverse()) {
      const say = a.say, age = say ? t - say.at : 99; if (!say || age < -1 || age > holds(say.text)) continue
      if (s < .3 && a.id !== sel) { talks.push(() => { g.beginPath(); g.roundRect(x + 4, y - 18, 20, 13, 6); g.fillStyle = '#fffaf0'; g.fill(); g.fillStyle = '#2f7f7a'; for (let i = 0; i < 3; i++) g.fillRect(x + 8.500 + i * 4.5, y - 12.500, 2.4, 2.4) }); continue }
      let m = said.get(say); if (!m) { g.font = `600 13px ${FONT}`; const rows: string[] = []; let row = ''; for (const w of say.text.split(' ')) { if (row && g.measureText(row + ' ' + w).width > 214) { rows.push(row); row = w } else row = row ? row + ' ' + w : w } rows.push(row); if (rows.length > 5) { rows.length = 5; rows[4] += '…' } g.font = `700 12px ${FONT}`; const n = g.measureText(a.name).width; g.font = `600 13px ${FONT}`; said.set(say, m = { rows, w: Math.max(n, ...rows.map(q => g.measureText(q).width)) + 22 }) }
      const q = m, h = q.rows.length * 17 + 32, b = { x: Math.max(6, Math.min(W - q.w - 6, x - q.w / 2)), y: y - r - 12 - h, w: q.w, h }; if (b.y < 4) b.y = Math.min(H - h - 4, y + r + 12); if (clash(b) && a.id !== sel) continue; boxes.push(b)
      talks.push(() => { const up = b.y < y; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 12); const tx = Math.max(b.x + 16, Math.min(b.x + b.w - 16, x)), ty = up ? b.y + b.h : b.y, k = up ? 1 : -1; g.moveTo(tx - 7, ty - k); g.lineTo(tx, ty + 8 * k); g.lineTo(tx + 7, ty - k); g.closePath(); g.fillStyle = '#fffaf0'; g.fill(); g.strokeStyle = 'rgba(43, 47, 69, .22)'; g.lineWidth = 1; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 12); g.stroke(); g.fillStyle = '#2f7f7a'; g.font = `700 12px ${FONT}`; g.fillText(a.name, b.x + 11, b.y + 15); g.fillStyle = '#2b2f45'; g.font = `600 13px ${FONT}`; q.rows.forEach((e, i) => g.fillText(e, b.x + 11, b.y + 33 + i * 17)) })
    }
    if (s > .9 || sel) { g.font = `650 12.5px ${FONT}`; g.lineJoin = 'round'; for (const { a, x, y, asleep } of [...all].reverse()) { if (a.id !== sel && s <= .9) continue; let w = names.get(a.id); if (w === undefined) names.set(a.id, w = g.measureText(a.name).width); const b = { x: x - w / 2, y: y + r + 4, w, h: 16 }; if (clash(b) && a.id !== sel) continue; boxes.push(b); g.globalAlpha = asleep ? .7 : 1; g.strokeStyle = paper; g.lineWidth = 3.4; g.strokeText(a.name, b.x, b.y + 8); g.fillStyle = ink; g.fillText(a.name, b.x, b.y + 8); g.globalAlpha = 1 } }
    talks.reverse().forEach(f => f())
  }
  /** For tests: nothing is on its way and everything asked for is painted. */
  get calm() { return !!lines && !waiting() && !this.aim }
}
