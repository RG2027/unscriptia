import { useEffect, useRef, useState } from 'react'
import { areaAt, get, set, toast, useStore, world, type Look } from '../net'
import { cardNo, stripes } from '../play/card'
import { mine } from '../play/line'
import { bank, useNow } from '../play/now'
import { useBank } from '../play/purse'
import { portrait } from '../scene/portrait'
import { Go, Icon, Sheet } from './ui'
import { calling } from './words'

export type Holder = { id: string; name: string; look: Look; gait: Record<string, number>; /** What stands under the name. */ rows: [string, string][]; kind: string }
const W = 1012, H = 638
const photos = new Map<string, HTMLCanvasElement>()
/** Draws the card: a design of our own, with the islands and the sea of the city. */
function draw(g: CanvasRenderingContext2D, q: Holder, photo: HTMLCanvasElement | null) {
  const sans = '"Figtree Variable", system-ui, sans-serif', serif = '"Young Serif", Georgia, serif', no = cardNo(q.id); g.clearRect(0, 0, W, H); g.save(); g.beginPath(); g.roundRect(0, 0, W, H, 40); g.clip()
  const sky = g.createLinearGradient(0, 0, W, H); sky.addColorStop(0, '#fff3d9'); sky.addColorStop(.55, '#fbe3bd'); sky.addColorStop(1, '#f4c9a0'); g.fillStyle = sky; g.fillRect(0, 0, W, H)
  g.fillStyle = 'rgba(230, 120, 60, .16)'; g.beginPath(); g.arc(815, 395, 150, 0, 7); g.fill(); g.fillStyle = 'rgba(230, 120, 60, .13)'; g.beginPath(); g.arc(815, 395, 104, 0, 7); g.fill()
  // houses of no town in particular, and seven islands in the waves before them
  g.fillStyle = 'rgba(47, 127, 122, .16)'; let n = 7; for (let x = 380; x < W; ) { n = (n * 73 + 41) % 97; const w = 26 + n % 34, h = 46 + n * 1.35; g.fillRect(x, 520 - h, w, h); if (n % 5 === 0) { g.beginPath(); g.arc(x + w / 2, 520 - h, w / 2, Math.PI, 0); g.fill() } x += w + 5 }
  for (const [y, a, c] of [[502, 9, '#8fc2bd'], [530, 11, '#4f9d97'], [560, 9, '#2f7f7a']] as const) { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, y + Math.sin(x / 47 + y) * a); g.lineTo(W, H); g.fill() }
  g.fillStyle = '#1f5f5b'; for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(420 + i * 84, 541 + (i * 37 % 19), 20 + i * 13 % 14, 5, 0, 0, 7); g.fill() }
  g.fillStyle = '#2f7f7a'; g.fillRect(0, 0, W, 96); g.fillStyle = '#e6a32e'; g.fillRect(0, 96, W, 7); g.fillStyle = '#fffaf0'; g.font = `400 48px ${serif}`; g.textBaseline = 'middle'; g.fillText('Unscriptia', 40, 50); g.font = `650 25px ${sans}`; g.textAlign = 'right'; g.fillText('City card', W - 40, 40); g.font = `500 19px ${sans}`; g.fillStyle = 'rgba(255, 250, 240, .85)'; g.fillText(q.kind, W - 40, 68); g.textAlign = 'left'
  g.save(); g.shadowColor = 'rgba(43, 30, 30, .3)'; g.shadowBlur = 18; g.shadowOffsetY = 5; g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(40, 134, 264, 328, 20); g.fill(); g.restore(); g.save(); g.beginPath(); g.roundRect(49, 143, 246, 310, 13); g.clip(); if (photo) g.drawImage(photo, 49, 143, 246, 310); else { g.fillStyle = '#a9cfcb'; g.fillRect(49, 143, 246, 310); g.fillStyle = q.look.topColor; g.beginPath(); g.ellipse(172, 470, 104, 120, 0, 0, 7); g.fill(); g.fillStyle = q.look.hairColor; g.beginPath(); g.arc(172, 268, 66, 0, 7); g.fill(); g.fillStyle = q.look.skin; g.beginPath(); g.ellipse(172, 284, 52, 62, 0, 0, 7); g.fill() } g.restore()
  g.fillStyle = '#2b2f45'; let size = 50; do g.font = `400 ${size}px ${serif}`; while (g.measureText(q.name).width > 630 && --size > 24); g.fillText(q.name, 342, 166)
  let y = 222; for (const [k, v] of q.rows.slice(0, 4)) { g.font = `500 19px ${sans}`; g.fillStyle = '#6a6a78'; g.fillText(k, 342, y); g.fillStyle = '#2b2f45'; let s = 26; do g.font = `650 ${s}px ${sans}`; while (g.measureText(v).width > 440 && --s > 15); g.fillText(v, 510, y); y += 42 }
  g.fillStyle = '#2b2f45'; g.font = `750 56px ${sans}`; let x = 342; for (const c of no) { g.fillText(c, x, 424); x += g.measureText(c).width + 5 }
  x = 40; g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(32, 560, 330, 52, 9); g.fill(); g.fillStyle = '#2b2f45'; stripes(no).forEach((w, i) => { if (i % 2 === 0) g.fillRect(x + 6, 568, w * 3.1, 36); x += w * 3.1 })
  g.fillStyle = '#fffaf0'; g.font = `600 21px ${sans}`; g.textAlign = 'right'; g.fillText('A card of a game. Not an identity document.', W - 36, 590); g.textAlign = 'left'; g.restore()
}
/** The card of somebody, with his photograph as soon as it is taken. */
export function CityCard({ who, save }: { who: Holder; save?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), look = JSON.stringify(who.look), key = who.id + look, [, ready] = useState(0)
  useEffect(() => { let gone = false; if (!photos.has(key)) void portrait(who.look, who.gait).then(c => { if (c) { photos.set(key, c); if (photos.size > 12) photos.delete(photos.keys().next().value!) } if (!gone) ready(n => n + 1) }); return () => { gone = true } }, [key])
  useEffect(() => { const c = ref.current; if (c) { draw(c.getContext('2d')!, who, photos.get(key) ?? null); void document.fonts?.ready.then(() => c.isConnected && draw(c.getContext('2d')!, who, photos.get(key) ?? null)) } })
  const out = () => ref.current!.toBlob(async b => { if (!b) return; const f = new File([b], 'unscriptia-city-card.png', { type: 'image/png' }); try { if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer: coarse)').matches) return await navigator.share({ files: [f] }) } catch (e) { if ((e as Error).name === 'AbortError') return } const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f.name; a.click(); window.setTimeout(() => URL.revokeObjectURL(a.href), 9000) }, 'image/png')
  return <><canvas ref={ref} width={W} height={H} className="citycard" role="img" aria-label={`City card of ${who.name}, number ${cardNo(who.id)}. A card of a game.`} />{save && <div className="row"><button className="soft" onClick={out}><Icon n="badge" s={17} /> Save the picture</button><button className="soft" onClick={() => void navigator.clipboard?.writeText(cardNo(who.id)).then(() => toast('The number is copied.'), () => toast(cardNo(who.id)))}>Copy the number</button></div>}</>
}
/** The viewer's own, as he is now. */
export function useHolder(): Holder | null {
  const self = useStore(s => s.self), l = useStore(s => s.layout), life = useNow(s => s.life), day = useBank(s => s.b?.card ?? 0); if (!self || !mine.id) return null
  const at = life.room?.area || (life.at && l ? areaAt(l, ...life.at).name : ''), trade = Object.entries(life.trades).sort((a, b) => b[1] - a[1])[0]?.[0]
  return { id: mine.id, name: self.name, look: self.look, gait: self.gait, kind: 'Plays here', rows: [[life.room ? 'Lives in' : 'Seen in', at || 'the city'], ['Works as', life.firm ? life.firms.length > 1 ? `owner of ${life.firms.length} businesses` : `owner of ${life.firm.name}` : trade ?? 'looking for work'], ['Card of', day ? `day ${day} of the city` : 'today']] }
}
/** The card of one of the people. */
export function holderOf(id: string): Holder | null { const a = world.agents.get(id), l = get().layout; return a && l ? { id, name: a.name, look: a.look, gait: a.gait, kind: a.resident ? 'Lives here' : 'Agent of the city', rows: [['Lives in', a.homeless ? 'no room just now' : areaAt(l, ...(l.homes?.[a.home] ? [l.homes[a.home].x, l.homes[a.home].z] as [number, number] : [a.act.x, a.act.z] as [number, number])).name], ['Works as', calling(a)], ['Card of', `day ${Math.max(1, Math.floor((l.startHour * 60 + a.born / l.minute) / 1440) + 1)} of the city`]] } : null }
export const useCard = { who: '' }
export function CardSheet() {
  const me = useHolder(), b = useBank(s => s.b), other = useCard.who ? holderOf(useCard.who) : null, who = other ?? me; useEffect(() => () => { useCard.who = '' }, []); if (!who) return null
  return <Sheet title={other ? `The card of ${who.name.split(' ')[0]}` : 'Your city card'}>
    {other || b?.card ? <CityCard who={who} save={!other} /> : <><p>Everybody in Unscriptia has a card of their own: your face, your name and a number that nobody else has. The bank asks for it, and it costs nothing.</p><CityCard who={who} /><Go run={async () => { if (await bank({ do: 'card' })) toast('Your city card is ready.') }}><Icon n="badge" s={17} /> Make my card</Go></>}
    <p className="hint">{other ? 'Everybody in the city has one, with a number that exists only once.' : 'There is one for each login, and it stays the same for good. It belongs to this game and is no document: nobody here ever asks you for a real one.'}</p>
  </Sheet>
}
export const showCard = (id = '') => { useCard.who = id; set({ dialog: 'card', sel: id ? null : get().sel }) }
