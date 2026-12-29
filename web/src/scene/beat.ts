import type { Rank } from '../net'

// How many pictures a second are drawn. A screen with 120 or 144 pictures a second would keep the graphics chip at work without a pause, and everything else on the computer would have to wait for it. So all but the strongest quality stop at about 60, the lightest at about 30, and a window that is not in front takes less.
export const LIMIT: Record<Rank, number> = { ultra: 30, low: 60, medium: 60, high: 60, max: Infinity }
/** The limit while another window or program is in front. */
export const ASIDE: Record<Rank, number> = { ultra: 15, low: 20, medium: 30, high: 30, max: 30 }
/** Every how many pictures of the screen one is drawn, so that they come evenly. rate: pictures of the screen in a second. */
export const every = (rate: number, limit: number) => limit === Infinity ? 1 : Math.max(1, Math.floor(rate / limit + .4))

export class Beat {
  /** Milliseconds between two pictures that are drawn, as they are meant to come. 0: as fast as the screen goes. */
  gap = 0; private gaps: number[] = []; private was = 0; private drawn = -1e9; /** Milliseconds between two pictures of the screen. */ screen = 1000 / 60
  /** Called for each picture of the screen: is this one drawn? */
  due(t: number, limit: number) {
    const d = t - this.was; this.was = t; if (d > 1 && d < 60) { this.gaps.push(d); if (this.gaps.length >= 40) { this.screen = Math.min(20, this.gaps.sort((a, b) => a - b)[8]); this.gaps = [] } } // the quickest ones, and never slower than 50 a second: a chip that is late does not make the screen slow
    if (limit === Infinity) { this.gap = 0; this.drawn = t; return true } const n = every(1000 / this.screen, limit); this.gap = n * this.screen; if (t - this.drawn < (n - .5) * this.screen) return false; this.drawn = t; return true
  }
}
