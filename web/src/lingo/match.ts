/** What the people say in another language. `text` is lines.txt; `k` is 1 for Hindi and 2 for Marathi. The answer finds a line again by its words and fills in the names; what it does not know, such as the words of an AI, stays as it is. */
export function tongue(text: string, k: 1 | 2) {
  const plain = new Map<string, string>(), open: { re: RegExp; keys: string[]; to: string }[] = [], parts: Record<string, Map<string, string>> = { dream: new Map(), why: new Map(), time: new Map() }
  const safe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), rows = text.split('\n').filter(s => s && s[0] !== '#').map(s => s.split(' | ')).filter(q => { const part = /^(dream|why|time): (.+)$/.exec(q[0]); if (part) parts[part[1]].set(part[2], q[k]); return !part })
  const hole = (key: string) => key === 'why' || key === 'time' ? `(${[...parts[key].keys()].map(safe).join('|')})` : '(.+?)'
  for (const q of rows) {
    const keys = [...q[0].matchAll(/\{(\w+)\}/g)].map(m => m[1]); if (!keys.length) { plain.set(q[0], q[k]); continue }
    open.push({ keys, to: q[k], re: new RegExp('^' + q[0].split(/(\{\w+\})/).map(s => s[0] === '{' ? hole(s.slice(1, -1)) : safe(s)).join('') + '$') })
  }
  const known = new Map<string, string>()
  return (said: string) => {
    let to = plain.get(said) ?? known.get(said); if (to) return to; to = said
    look: for (const o of open) {
      const m = o.re.exec(said); if (!m) continue; const v: Record<string, string> = {}
      for (let i = 0; i < o.keys.length; i++) { const key = o.keys[i], w = parts[key] ? parts[key].get(m[i + 1]) : m[i + 1]; if (!w || v[key] && v[key] !== w) continue look; v[key] = w }
      to = o.to.replace(/\{(\w+)\}/g, (_, key: string) => v[key] ?? ''); break
    }
    if (known.size > 400) known.clear(); known.set(said, to); return to
  }
}
