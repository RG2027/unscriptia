import { useFrame, useThree } from '@react-three/fiber'
import type { EffectComposer } from 'postprocessing'
import { useEffect, useRef, type RefObject } from 'react'
import { get, phone, rank, rankOf, set, split, useStore, type Rank } from '../net'
import { ASIDE, Beat, LIMIT } from './beat'
import { gate } from './gate'
import { state } from './real/tiles'

// Keeps the picture fluent. First it draws with fewer dots, which costs little to the eye, then with less detail; and it goes back up when there is room again.
/** The least and the most dots, by quality. */
const DOTS: Record<Rank, readonly [number, number]> = { max: [1.25, 2], high: [1, 1.5], medium: [1, 1.25], low: [.8, 1], ultra: [.6, .7] }
/** Where automatic quality goes. It never goes to the highest one: that is for whoever asks for it. */
export const DOWN: Record<Rank, Rank> = { max: 'high', high: 'medium', medium: 'low', low: 'ultra', ultra: 'ultra' }, UP: Record<Rank, Rank> = { ultra: 'low', low: 'medium', medium: 'high', high: 'high', max: 'max' }
/** What each quality leaves out before it gives way to the next one: how many of the dots stay, and how much of the costly effects goes. 1: a smaller mirror and coarser mist, 2: neither, and no contact shadows. */
const STEPS: Record<Rank, [number, 0 | 1 | 2][]> = { max: [[1, 0], [.85, 0], [.85, 1], [.7, 2]], ultra: [[1, 0], [.85, 0], [.7, 0]], high: [[1, 0], [1, 1], [1, 2], [.85, 2]], medium: [[1, 0], [.85, 0]], low: [[1, 0], [.85, 0], [.7, 0], [.55, 0]] }
/** The last frames, in milliseconds, for whoever measures. hold: the quality must not change now. */
export const pace = { frames: [] as number[], keep: false, hold: false, scale: 1, /** See STEPS. */ ease: 0 as 0 | 1 | 2, /** No limit to the pictures a second, for whoever measures. */ free: false, /** For a moment, to find out whether a better quality would do. */ probe: false, beat: new Beat() }

/** A phone holds two or three dots where a computer has one, and shows every step at the edge of a roof when it gets only one. Its screen is small: with half as many dots again it still draws fewer than a computer. How many a whole picture may have there, and how many at most for one point of the page. */
const FINE: Record<Rank, readonly [number, number]> = { max: [2.2e6, 2.5], ultra: [.45e6, 1.1], high: [1.6e6, 2], medium: [1.15e6, 1.75], low: [.8e6, 1.5] }
/** Dots of the picture per dot of the page. */
export const dots = (level: Rank, scale: number) => { const top = phone ? Math.max(DOTS[level][1], Math.min(FINE[level][1], Math.sqrt(FINE[level][0] / (innerWidth * innerHeight)))) : DOTS[level][1]; return Math.min(top, Math.max(DOTS[level][0], devicePixelRatio)) * scale }
export function Pace({ composer }: { composer: RefObject<EffectComposer | null> }) {
  const level = useStore(rankOf), quality = useStore(s => s.quality), size = useThree(s => s.size), advance = useThree(s => s.advance)
  const S = useRef({ step: 0, last: 0, sum: [] as number[], from: 0, slow: 0, good: 0, since: 0, ready: 0, /** When a better quality may be tried again: later after each time it was too much. */ again: 0, /** Since when the limit is off for a try. */ probe: 0, wait: 30000, rose: 0, /** How often it was slow at its lightest. */ poor: 0 }).current
  const apply = (n: number) => { const l = STEPS[rank()]; S.step = Math.min(n, l.length - 1); [pace.scale, pace.ease] = l[S.step] }
  useEffect(() => { S.since = performance.now(); S.sum = []; S.slow = S.good = 0; apply(quality === 'auto' ? S.step : 0) }, [level, quality])
  // The canvas draws when it is told to, and this tells it (beat.ts).
  useEffect(() => { let id = 0, was = 0, run = 0; const go = (t: number) => { id = requestAnimationFrame(go); const r = rank(); if (!pace.beat.due(t, pace.free || pace.probe || get().recording ? Infinity : document.hasFocus() ? LIMIT[r] : ASIDE[r])) return; run += Math.min(1000, was ? t - was : 16) / 1000; was = t; advance(run, true) }; id = requestAnimationFrame(go); return () => cancelAnimationFrame(id) }, [advance])
  useFrame(({ gl }) => {
    // The effects have pictures of their own, which do not follow a change of dots by themselves.
    const c = composer.current; if (c) { const b = c.inputBuffer, w = gl.domElement.width, h = gl.domElement.height; if (b.width !== w || b.height !== h) c.setSize(size.width, size.height, false) }
    const t = performance.now(), d = t - S.last; S.last = t; if (pace.keep) pace.frames.push(d); if (d > 2500 || document.hidden) { S.sum = []; S.from = t; return } // the page was away
    const hand = get().quality !== 'auto' // whoever has chosen a quality keeps it. If the computer cannot follow, it gets fewer dots, or on high fewer of the costly effects
    if (pace.hold || !get().ready || gate.shut) { S.ready = 0; return } if (!S.ready) { S.ready = t; S.from = t }
    // It judges only once the city stands: building it is slow on every machine.
    if (t - S.ready < 1200 || t - S.since < 1200) { S.sum = []; S.from = t; return }
    S.sum.push(d); if (t - S.from < 800) return
    const a = S.sum.sort((p, q) => p - q), mid = a[a.length >> 1], ms = Math.max(mid, a.reduce((p, q) => p + q, 0) / a.length * .8), busy = state.waiting > 0, now = rank(), gap = pace.probe ? 0 : pace.beat.gap, late = now === 'low' || now === 'ultra' ? Math.max(20, gap * 1.2) /* the light ones keep up with their limit, so that the chip has time left for the rest of the computer */ : Math.max(27, gap * 1.3); S.sum = []; S.from = t; if (!document.hasFocus() && !pace.probe) { S.slow = S.good = 0; return }
    if (pace.probe) { pace.probe = false; if (ms < 12) { S.rose = t; S.step = STEPS[UP[now]].length - 1; set(split(UP[now])) } else { S.again = t + S.wait; S.wait = Math.min(S.wait * 3, 1.8e6) } return }
    if (ms > late + 18 || ms > late && !busy) { // below 37 frames a second, or well below what is meant to come
      S.good = 0; if (++S.slow < (ms > late + 13 ? 1 : 2)) return
      S.slow = 0; if (S.rose && t - S.rose < 20000) { S.wait = Math.min(S.wait * 10, 1.8e6); S.rose = 0 } S.again = t + S.wait
      const end = hand && now === 'high' ? 2 : STEPS[now].length - 1; if (!hand && now !== 'ultra' && (now === 'low' ? S.step >= end && ms > 30 : ms > (now === 'high' && S.step < 2 ? 55 : 40) || S.step >= end)) { S.step = ms > 60 && now !== 'low' ? 1 : 0; set(split(ms > 70 && now !== 'low' ? 'low' : DOWN[now])) } else if (S.step < end) apply(Math.min(end, S.step + (ms > (now === 'high' ? 40 : late * 2) ? 2 : 1))); else if ((!hand || now === 'ultra') && ms > 60 && ++S.poor > 3 && !get().slow) set({ slow: true }) // nothing is left to leave out
      S.since = t
    } else { S.slow = 0; S.good = ms < Math.max(19, gap * 1.12) && !busy ? S.good + 1 : 0; if (ms < 40) S.poor = 0; if (S.good >= 6 && t > S.again) { S.good = 0; if (S.step) { apply(S.step - 1); S.since = t; S.rose = t } else if (!hand && (now === 'ultra' || now === 'low')) { S.rose = t; S.step = STEPS[UP[now]].length - 1; set(split(UP[now])) } else if (!hand && now === 'medium') { if (pace.beat.screen < 12) pace.probe = true } } }
  }); return null
}
