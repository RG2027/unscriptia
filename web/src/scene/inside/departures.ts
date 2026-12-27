import * as THREE from 'three'
import { get, now } from '../../net'
import { platforms } from '../heard'
import { frameOf, LINE, lines, nextTrains } from '../rails'
import type { Plan } from './shell'

// The board in the booking hall of a station: the trains that really come next, from the same timetable by which they run outside.
type Row = [time: string, to: string, kind: string, plat: string]
const W = 1024, H = 276
/** The next trains of a station, the first one first. */
export function rowsOf(key: string, n: number): Row[] {
  const l = get().layout, s = lines?.stations.find(q => frameOf(q).key === key); if (!l || !s) return []; const f = frameOf(s), t = now(), all: { at: number; row: Row }[] = [], seen = new Set<string>()
  f.tracks.forEach((q, i) => { for (const x of nextTrains(l, f.area, q, 2)) { const k = x.line.id + x.at; if (seen.has(k)) continue; seen.add(k); const last = x.line.stops[x.line.stops.length - 1][0], m = Math.floor(l.startHour * 60 + x.at / l.minute) % 1440, name = l.areas.find(a => a.id === last)?.name ?? last; if (last === f.area) continue; all.push({ at: x.at, row: [`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, name, /fast/i.test(x.line.name) ? 'Fast' : 'Slow', x.at - t < 6 ? 'now' : String(platforms.get(q.key) ?? i + 1)] }) } })
  return all.sort((a, b) => a.at - b.at).slice(0, n).map(q => q.row)
}
export class Departures {
  group = new THREE.Group(); private g: CanvasRenderingContext2D; private t: THREE.CanvasTexture; private mat: THREE.Material; private geo: THREE.PlaneGeometry; private was = ''; private when = 0
  constructor(private key: string, private name: string, item: Plan['items'][number]) {
    const [, x, z, turn, w, d, n] = item, c = document.createElement('canvas'); c.width = W; c.height = H; this.g = c.getContext('2d')!; this.t = new THREE.CanvasTexture(c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4; this.group.name = 'trains'; this.mat = new THREE.MeshBasicMaterial({ map: this.t, toneMapped: false, color: '#dcdcdc' }); this.geo = new THREE.PlaneGeometry(w - .08, d - .08)
    for (const q of [0, Math.PI]) { const o = new THREE.Mesh(this.geo, this.mat); o.position.set(x + Math.sin(turn + q) * .085, n / 100 + d / 2, z + Math.cos(turn + q) * .085); o.rotation.y = turn + q; this.group.add(o) } this.update(true)
  }
  update(at = false) {
    const t = performance.now(); if (!at && t - this.when < 1000) return; this.when = t; const rows = rowsOf(this.key, 4), key = JSON.stringify(rows); if (key === this.was) return; this.was = key
    const g = this.g, say = (s: string, x: number, y: number, c: string, size: number, side: CanvasTextAlign = 'left', most = 400) => { g.font = `700 ${size}px "Figtree Variable", sans-serif`; g.fillStyle = c; g.textAlign = side; g.fillText(s, x, y, most) }; g.fillStyle = '#0d0f10'; g.fillRect(0, 0, W, H); g.fillStyle = LINE[this.key[0]]?.color ?? '#1f3f66'; g.fillRect(0, 0, W, 44); g.textBaseline = 'middle'
    say(this.name.toUpperCase(), 24, 23, '#ffffff', 27); say('TIME', 640, 23, '#ffe9bf', 20); say('TRAIN', 760, 23, '#ffe9bf', 20); say('PLATFORM', 1000, 23, '#ffe9bf', 20, 'right')
    rows.forEach(([a, b, c, p], i) => { const y = 74 + i * 54, tone = i ? '#ff9d2e' : '#ffc24a'; say(b, 24, y, tone, 38, 'left', 590); say(a, 640, y, tone, 36); say(c, 760, y, c === 'Fast' ? '#ff6a4a' : tone, 36); say(p === 'now' ? 'NOW' : p, 1000, y, p === 'now' ? '#7dff9a' : tone, 38, 'right') }); if (!rows.length) say('The next train comes later', 24, 128, '#ff9d2e', 36); this.t.needsUpdate = true
  }
  dispose() { this.t.dispose(); this.mat.dispose(); this.geo.dispose() }
}
/** The board of this plan, if it has one: `station` is the key of the station, and the name of the hall begins with that of the station. */
export function departures(plan: Plan, station: string | undefined, name: string) { const q = station ? plan.items.find(i => i[0] === 'trains') : undefined; return q ? new Departures(station!, name.split(' station')[0], q) : null }
