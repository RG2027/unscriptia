import { create } from 'zustand'
import { toast } from '../net'

// A family among those who play (server/unscriptia/api/family.py): who belongs to it, a common purse if all want one, children who grow up while one plays, and who is to inherit.
export type Child = { id: string; name: string; age: number; /** What has been done with it in this year. */ did: string[]; good: number; /** What it has become. */ trade: string }
export type Kin = { mates: { id: string; name: string; on: boolean }[]; heir: string; /** The city day on which it began. */ since?: number; /** Rupees in the common purse, if all have agreed to one. */ purse?: number | null; yes?: boolean; /** How many have agreed. */ said?: number; /** What he has put into it himself. */ mine?: number; kids?: Child[]; /** Homes of the others, where he can sleep too. */ homes?: { x: number; z: number; at: string; who: string }[] }
export const useFamily = create<{ f: Kin; /** Who asks him to be a family. */ ask: string }>(() => ({ f: { mates: [], heir: '' }, ask: '' }))
export function kin(t: { family?: Kin & { ask?: string; say?: string } }) { const f = t.family; if (!f?.mates) return; useFamily.setState(s => ({ f, ask: f.ask ?? s.ask })); if (f.say) toast(f.say) }
export const GROWN = 18, YEAR = 400
/** Is there a family, if only with a child? */
export const has = (f: Kin) => f.since !== undefined
export const CARE: Record<string, [name: string, icon: string, done: string]> = { school: [`Pay the school year`, 'school', 'at school'], read: ['Read together', 'book', 'read to'], park: ['Go to the park', 'tree', 'in the park'] }
/** Is this the home of somebody of his family? */
export const ours = (x: number, z: number) => useFamily.getState().f.homes?.find(h => Math.hypot(h.x - x, h.z - z) < 4) ?? null
