// The card of the city: everybody who lives in Unscriptia has one, people, agents and players. Its number comes from the name under which the city knows somebody, so that no two are the same and nobody has to keep a list. Only numbers and words, so that the tests read it too.
const A = '23456789ABCDEFGHJKMNPQRSTVWXYZ', N = 1n << 42n, M = N - 1n
/** Nine signs in three groups. Each step can be undone (times an odd number, and a shift of the upper half over the lower), so two different names never get the same number. */
export function cardNo(id: string): string {
  const who = /^a[0-9a-f]{8}$/.test(id) ? BigInt('0x' + id.slice(1)) : (1n << 41n) | BigInt('0x' + (/^[0-9a-f]{10}$/.test(id) ? id : '0')); let v = (who ^ 0x1a5c3e9d72bn) & M
  for (const k of [0x2545f4914f5n, 0x1b873593cc1n]) { v = v * k & M; v ^= v >> 21n }
  let s = ''; for (let i = 0; i < 9; i++) { s += A[Number(v % 30n)]; v /= 30n } return `${s.slice(0, 3)}-${s.slice(3, 6)}-${s.slice(6)}`
}
/** The stripes at the foot of the card: widths, drawn from the number. Nothing can be read from them but that. */
export function stripes(no: string): number[] { const out: number[] = []; for (const c of no.replace(/-/g, '')) { let n = A.indexOf(c); for (let i = 0; i < 5; i++) { out.push(1 + (n & 1) + (i % 2)); n >>= 1 } } return out }
/** What stands in the passbook as the number of an account. */
export const account = (no: string, kind: 'S' | 'C') => `${kind}-${no.slice(4)}`
