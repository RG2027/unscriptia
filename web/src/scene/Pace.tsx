import { useFrame, useThree } from '@react-three/fiber'
import type { EffectComposer } from 'postprocessing'
import { useEffect, useRef, type RefObject } from 'react'
import { get, set, useStore } from '../net'
import { state } from './real/tiles'

// Keeps the picture fluent. First it draws with fewer dots, which costs little to the eye, then with less detail; and it goes back up when there is room again.
/** The least and the most dots, by quality. */
const DOTS = { high: [1, 1.5], medium: [1, 1.25], low: [.8, 1] } as const
const DOWN = { high: 'medium', medium: 'low', low: 'low' } as const, UP = { low: 'medium', medium: 'high', high: 'high' } as const, SCALES = [1, .85, .7, .55]
/** The last frames, in milliseconds, for whoever measures. hold: the quality must not change now. */
export const pace = { frames: [] as number[], keep: false, hold: false, scale: 1 }

/** Dots of the picture per dot of the page. */
export const dots = (level: keyof typeof DOTS, scale: number) => Math.min(DOTS[level][1], Math.max(DOTS[level][0], devicePixelRatio)) * scale
/** `rescale` tells the canvas; only there the number of dots is set, or it would jump back whenever the page is drawn again. */
export function Pace({ composer, rescale }: { composer: RefObject<EffectComposer | null>; rescale: (n: number) => void }) {
  const level = useStore(s => s.level), quality = useStore(s => s.quality), size = useThree(s => s.size)
  const S = useRef({ step: 0, last: 0, sum: [] as number[], from: 0, slow: 0, good: 0, since: 0, ready: 0, /** When a better quality may be tried again: later after each time it was too much. */ again: 0, wait: 30000, rose: 0, /** How often it was slow at its lightest. */ poor: 0 }).current
  const apply = (n: number) => { S.step = n; pace.scale = SCALES[n]; rescale(SCALES[n]) }
  useEffect(() => { S.since = performance.now(); S.sum = []; S.slow = S.good = 0; apply(quality === 'auto' ? S.step : 0) }, [level, quality])
  useFrame(({ gl }) => {
    // The effects have pictures of their own, which do not follow a change of dots by themselves.
    const c = composer.current; if (c) { const b = c.inputBuffer, w = gl.domElement.width, h = gl.domElement.height; if (b.width !== w || b.height !== h) c.setSize(size.width, size.height, false) }
    const t = performance.now(), d = t - S.last; S.last = t; if (pace.keep) pace.frames.push(d); if (d > 2500 || document.hidden) { S.sum = []; S.from = t; return } // the page was away
    if (get().quality !== 'auto' || pace.hold || !get().ready) { S.ready = 0; return } if (!S.ready) { S.ready = t; S.from = t }
    // It judges only once the city stands: building it is slow on every machine.
    if (t - S.ready < 1200 || t - S.since < 1200) { S.sum = []; S.from = t; return }
    S.sum.push(d); if (t - S.from < 800) return
    const a = S.sum.sort((p, q) => p - q), mid = a[a.length >> 1], ms = Math.max(mid, a.reduce((p, q) => p + q, 0) / a.length * .8), busy = state.waiting > 0, now = get().level; S.sum = []; S.from = t
    if (ms > 45 || ms > 27 && !busy) { // below 37 frames a second
      S.good = 0; if (++S.slow < (ms > 40 ? 1 : 2)) return
      S.slow = 0; if (S.rose && t - S.rose < 20000) { S.wait = Math.min(S.wait * 10, 1.8e6); S.rose = 0 } S.again = t + S.wait
      const end = now === 'low' ? SCALES.length - 1 : 1; if (now !== 'low' && (ms > 40 || S.step >= end)) { S.step = ms > 60 ? 1 : 0; set({ level: ms > 70 ? 'low' : DOWN[now] }) } else if (S.step < end) apply(Math.min(end, S.step + (ms > 60 ? 2 : 1))); else if (ms > 60 && ++S.poor > 3 && !get().slow) set({ slow: true }) // nothing is left to leave out
      S.since = t
    } else { S.slow = 0; S.good = ms < 19 && !busy ? S.good + 1 : 0; if (ms < 40) S.poor = 0; if (S.good >= 6 && t > S.again) { S.good = 0; if (S.step) { apply(S.step - 1); S.since = t; S.rose = t } else if (now === 'low' || now === 'medium' && ms < 12) { S.rose = t; S.step = 1; set({ level: UP[now] }) } } }
  }); return null
}
