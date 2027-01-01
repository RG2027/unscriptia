import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { BEARDS, BOTTOMS, chance, CLOTHS, EXTRAS, EYES, FORMS, HAIR, HAIRS, HATS, named, SHOES, SKINS, TALL, TOPS, WALKS, whole, WIDE, type Self } from '../me'
import { api, set, useStore } from '../net'
import { WORN, type Wear } from '../play/goods'
import { useGoods } from '../play/now'
import { Figure } from '../scene/character'
import '../scene/forge'
import { Icon, Sheet } from './ui'
import { walk } from './Walk'

/** The character on a small stage. While the next body is being made the one before stays: nobody vanishes between two shirts. */
export function Model({ who, calm }: { who: Self; calm: boolean }) {
  const root = useRef<THREE.Group>(null!), S = useRef({ on: null as Figure | null, next: null as Figure | null, who, t0: performance.now(), way: 0 })
  useEffect(() => { const s = S.current; s.next?.dispose(); s.next = new Figure(who.look, who.gait); s.who = who }, [who])
  useEffect(() => () => { S.current.on?.dispose(); S.current.next?.dispose() }, [])
  useFrame((_, raw) => {
    const s = S.current, dt = Math.min(raw, .1), t = performance.now() / 1000; if (s.next && !s.next.bare) { if (s.on) { root.current.remove(s.on.root); s.on.dispose() } s.on = s.next; s.next = null; root.current.add(s.on.root) }
    if (!s.on) return; const age = t - s.t0 / 1000, go = !calm && age > 2.5 && age % 11 > 6, k = 1 / Math.max(1, who.look.height); s.way += go ? dt * s.who.gait.speed : 0; root.current.rotation.y = calm ? .35 : Math.sin(t * .5) * .7; root.current.scale.setScalar((who.look.hat === 'none' ? .98 : .9) * k)
    s.on.update({ kind: go ? 'walk' : 'look', anim: !calm && !go && age < 2 ? 'wave' : null, speaking: false, mood: 'happy', walked: s.way, speed: go ? 1 : 0, t, dt, phase: s.who.gait.phase })
  })
  return <group ref={root} position-y={-.8} />
}
const Row = ({ name, children }: { name: string; children: ReactNode }) => <div className="pickrow" role="group" aria-label={name}><span>{name}</span><div>{children}</div></div>
/** Words to choose from, one of them pressed. */
const Words = ({ name, list, value, put }: { name: string; list: readonly (readonly [string, string])[]; value: string; put: (v: string) => void }) => <Row name={name}>{list.map(([k, n]) => <button type="button" key={k} className="chip" aria-pressed={value === k} onClick={() => put(k)}>{n}</button>)}</Row>
const Tones = ({ name, list, value, put }: { name: string; list: string[]; value: string; put: (v: string) => void }) => <Row name={name}>{list.map((k, i) => <button type="button" key={k} className="tone" style={{ background: k }} aria-label={`${name} ${i + 1} of ${list.length}`} aria-pressed={value === k} onClick={() => put(k)} />)}</Row>
/** A top, and what goes with it. */
/** What nobody carries over a suit. Whoever likes it can put it on again. */
const BAGS = new Set(['backpack', 'satchel', 'basket', 'apron'])
const topped = (v: string, extra = '') => ({ top: v, ...((v === 'suit' || v === 'sherwani') && BAGS.has(extra) && { extra: 'none' }), ...(v === 'saree' ? { bottom: 'skirt' } : v === 'suit' ? { topColor: '#2b2a30', accent: '#a33a4e', bottom: 'trousers', bottomColor: '#2b2a30', shoes: '#22232a' } : v === 'sherwani' ? { topColor: '#f3e8d2', accent: '#d2b48a', bottom: 'trousers', bottomColor: '#f3e8d2' } : {}) })
/** Somebody with one more thing on. */
export const dressed = (who: Self, part: string, v: string) => whole({ ...who, look: { ...who.look, ...(part === 'top' ? topped(v, who.look.extra) : { [part]: v }) } })
/** What of a list he may put on: fine things are only for whoever has bought them. */
const mine = <T extends readonly (readonly [string, string])[]>(part: string, list: T, own: Set<string>) => list.filter(([v]) => { const k = (Object.keys(WORN) as Wear[]).find(q => WORN[q][0] === part && WORN[q][1] === v); return !k || own.has(k) })
const Slide = ({ name, range, value, put }: { name: string; range: [number, number]; value: number; put: (v: number) => void }) => <label className="pickrow"><span>{name}</span><input type="range" min={range[0]} max={range[1]} step={.01} value={value} onChange={e => put(+e.target.value)} /></label>
const TABS = ['Body', 'Hair', 'Clothes', 'Extras'] as const
/** The viewer makes his own character, or changes it. His login has this one and no other; the server keeps it (server/unscriptia/api/lives.py). */
export function Play() {
  const old = useStore(s => s.self), on = useStore(s => s.walk), [who, setWho] = useState<Self>(() => old ?? chance()), [tab, setTab] = useState<typeof TABS[number]>('Body'), calm = useRef(matchMedia('(prefers-reduced-motion: reduce)').matches).current
  const goods = useGoods(s => s.g), own = new Set<string>(goods.map(q => q.k)), k = who.look, wear = (more: Record<string, unknown>) => setWho(w => whole({ ...w, name: w.name, look: { ...w.look, ...more } })!), one = (key: string) => (v: unknown) => wear({ [key]: v }), gait = (Object.keys(WALKS) as (keyof typeof WALKS)[]).find(q => WALKS[q][1].bounce === who.gait.bounce) ?? 'easy'
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), done = async () => { setErr(''); setBusy(true); try { set({ self: whole((await api<{ self: unknown }>('/play/self', 'PUT', { ...who, name: who.name.trim() })).self), dialog: null }); if (!on) walk(true) } catch (e) { setErr((e as Error).message); setBusy(false) } }, long = k.top === 'saree' || k.top === 'dress'
  return <Sheet title={old ? 'Your character' : 'Who are you in this city?'} wide>
    <form className="maker two mine" onSubmit={e => { e.preventDefault(); void done() }}>
      <div className="stage"><Canvas shadows camera={{ position: [0, .25, 4.1], fov: 34 }} dpr={[1, 1.75]} aria-label="Your character"><hemisphereLight args={['#e5eef0', '#b08c66', 1.5]} /><directionalLight position={[2.5, 4, 4]} intensity={2.6} color="#ffe6c0" castShadow /><Model who={who} calm={calm} /><mesh rotation-x={-Math.PI / 2} position-y={-.8} receiveShadow><circleGeometry args={[1.1, 40]} /><meshStandardMaterial color="#d9b98a" /></mesh></Canvas><button type="button" className="soft" onClick={() => setWho(w => chance(w.name))}><Icon n="dice" s={17} /> Surprise me</button></div>
      <div className="form">
        <label>Name<input value={who.name} maxLength={24} onChange={e => setWho({ ...who, name: named(e.target.value) })} placeholder="What people call you" autoComplete="nickname" required minLength={2} /></label>
        <div className="tabs" role="tablist" aria-label="Parts of your character">{TABS.map(t => <button type="button" role="tab" key={t} aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
        <div className="picks" role="tabpanel" aria-label={tab}>
          {tab === 'Body' && <><Words name="Shape" list={FORMS} value={k.form} put={v => wear({ form: v, ...(v === 'woman' ? { beard: 'none' } : {}) })} /><Tones name="Skin" list={SKINS} value={k.skin} put={one('skin')} /><Slide name="Height" range={TALL} value={k.height} put={one('height')} /><Slide name="Build" range={WIDE} value={k.build} put={one('build')} /><Tones name="Eyes" list={EYES} value={k.eyes} put={one('eyes')} /><Slide name="Nose" range={[.7, 1.45]} value={k.nose} put={one('nose')} />
            <Words name="Walk" list={Object.entries(WALKS).map(([q, v]) => [q, v[0]] as const)} value={gait} put={v => setWho(w => ({ ...w, gait: { ...WALKS[v as keyof typeof WALKS][1], phase: w.gait.phase } }))} /></>}
          {tab === 'Hair' && <><Words name="Style" list={HAIR} value={k.hair} put={one('hair')} /><Tones name="Colour" list={HAIRS} value={k.hairColor} put={one('hairColor')} />{k.form === 'man' && <Words name="Beard" list={BEARDS} value={k.beard} put={one('beard')} />}</>}
          {tab === 'Clothes' && <><Words name="Top" list={mine('top', TOPS, own)} value={k.top} put={v => wear(topped(v, k.extra))} /><Tones name="Top colour" list={CLOTHS} value={k.topColor} put={one('topColor')} /><Tones name="Trim" list={CLOTHS} value={k.accent} put={one('accent')} />{!long && <Words name="Below" list={BOTTOMS} value={k.bottom} put={one('bottom')} />}<Tones name={long ? 'Second colour' : 'Its colour'} list={CLOTHS} value={k.bottomColor} put={one('bottomColor')} /><Tones name="Shoes" list={SHOES} value={k.shoes} put={one('shoes')} /></>}
          {tab === 'Extras' && <><Words name="Hat" list={HATS} value={k.hat} put={one('hat')} />{k.hat !== 'none' && <Tones name="Hat colour" list={CLOTHS} value={k.hatColor} put={one('hatColor')} />}<Words name="Glasses" list={mine('glasses', [['', 'None'], ['1', 'Glasses'], ['shades', 'Sunglasses']], own)} value={k.glasses === 'shades' ? 'shades' : k.glasses ? '1' : ''} put={v => wear({ glasses: v === 'shades' ? v : !!v })} /><Words name="With you" list={mine('extra', EXTRAS, own)} value={k.extra} put={one('extra')} />{/scarf|backpack|bowtie/.test(k.extra) && <Tones name="Its colour" list={CLOTHS} value={k.extraColor} put={one('extraColor')} />}</>}
        </div>
        {err && <p className="warn" role="alert">{err}</p>}<button className="main" disabled={busy}>{busy ? 'One moment…' : on ? 'Done' : 'Step into the city'}</button>{!old && !on && <button type="button" className="quiet" onClick={() => walk(true)}>Only look around, without a character</button>}
        <small className="hint">Everybody in the city sees this name and these looks, so take no name that gives away who you are. It opens on every device on which you sign in.</small>
      </div>
    </form>
  </Sheet>
}
