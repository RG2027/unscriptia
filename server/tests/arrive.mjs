// The train of the first page (web/src/arrive.ts) without a browser: python -m pytest runs it (test_arrive.py), with the stations of the server on its input.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
const web = path.resolve(import.meta.dirname, '../../web'), need = createRequire(web + '/package.json'), { build } = await import(pathToFileURL(need.resolve('rolldown')).href), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arrive-'))
let bad = 0; const ok = (name, yes, note = '') => { if (!yes) bad++; console.log(yes ? 'ok  ' : 'BAD ', name, note) }, { stops } = JSON.parse(fs.readFileSync(0, 'utf8')), rest = ms => new Promise(f => setTimeout(f, ms))

/** A page with nothing in it but the train. */
function page(search = '', kept = {}) {
  const all = {}, make = id => ({ id, textContent: '', attrs: {}, props: {}, there: true, classes: new Set(), classList: null, style: null, setAttribute(k, v) { this.attrs[k] = v }, removeAttribute(k) { delete this.attrs[k] }, remove() { this.there = false; delete all[this.id] }, querySelector: () => all.route })
  for (const id of ['arrive', 'arrive-much', 'arrive-where', 'arrive-time', 'route']) { const e = all[id] = make(id); e.classList = { add: (...c) => c.forEach(q => e.classes.add(q)), remove: (...c) => c.forEach(q => e.classes.delete(q)) }; e.style = { setProperty: (k, v) => { e.props[k] = v } } }
  Object.defineProperty(globalThis, 'document', { value: { getElementById: id => all[id] ?? null }, configurable: true }); Object.defineProperty(globalThis, 'location', { value: { search }, configurable: true })
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v } }, configurable: true })
  return { top: all.arrive, say: () => all['arrive-where']?.textContent, much: () => +all['arrive-much']?.textContent, time: () => all['arrive-time']?.textContent, kept, all }
}
let n = 0; const file = dir + '/a.mjs', fresh = () => import(pathToFileURL(file).href + '?' + ++n)
try {
  await build({ input: web + '/src/arrive.ts', output: { file, format: 'esm' }, logLevel: 'silent' })
  let p = page(), A = await fresh()
  ok('the stations are those of the line, in their order', JSON.stringify(A.STOPS) === JSON.stringify(stops), A.STOPS.length + ' stations')
  ok('it goes from the first to the last', A.next(0) === 'Marine Lines' && A.next(.5) === 'Andheri' || A.next(.5) === 'Jogeshwari' && A.next(1) === 'Virar', A.next(.5)); ok('every station comes once', new Set(Array.from({ length: 1001 }, (_, i) => A.next(i / 1000))).size === 28)
  ok('the sky goes by the hour', [0, 3, 5, 6, 7, 9, 13, 16.5, 17.5, 19, 20, 23.9].map(A.skyAt).join() === 'night,night,night,dawn,dawn,day,day,day,dusk,dusk,night,night')
  // Only what is really there moves the train, and never back.
  A.board(); ok('the first step is that the code runs', p.top.classes.has('on') && p.much() === 4, p.much() + ' %'); A.part('code', .5); const half = p.much(); A.part('code', .2); ok('it never goes back', p.much() === half && half > 4, half + ' %')
  A.part('streets', NaN); ok('a number that is none changes nothing', p.much() === half)
  let last = half, back = 0; for (const [k, v] of [['map', 1], ['code', 1], ['letters', 1], ['live', 1], ['streets', .4], ['streets', .1], ['streets', 1], ['paint', .5], ['paint', 1]]) { A.part(k, v); if (p.much() < last) back++; last = p.much() }
  ok('all parts together are the whole way', back === 0 && last === 100 && Math.abs(A.far() - 1) < 1e-9, last + ' %'); ok('it says so to a screen reader too', p.top.attrs['aria-valuenow'] === '100'); ok('it knows since when it stands still', A.still() < 1000)
  // The time of the city, now and on the next visit.
  A.clock(1440 * 7 + 21 * 60 + 5.5, 10); ok('it shows the day and the time of the city', p.time() === 'Monday 21:05' && p.top.classes.has('night'), p.time())
  const kept = { ...p.kept }; A.stuck(); ok('when the code does not come, it says so', p.top.classes.has('stuck')); A.leave(); ok('then the train leaves', p.top.classes.has('go') && !p.top.classes.has('stuck') && p.much() === 100 && p.say() === 'Virar' && !('role' in p.top.attrs)); A.leave(); A.part('page'); await rest(1400); ok('and nothing of it stays', !p.top.there); A.leave(); A.clock(1, 10); A.stuck()
  p = page('', kept); A = await fresh(); A.board(); ok('the next visit has the right sky from the start', p.top.classes.has('night') && /^Monday 21:0[5-9]$/.test(p.time()), p.time())
  p = page('', { clock: '{"no' }); A = await fresh(); A.board(); ok('a broken note does no harm', p.much() === 4)
  p = page('?loader=dawn', kept); A = await fresh(); A.board(); A.clock(12 * 60, 10); A.part('streets'); A.leave(); await rest(700); ok('?loader shows it slowly, under the sky that was asked for', p.top.classes.has('dawn') && !p.top.classes.has('go') && p.much() > 1 && p.much() < 12, p.much() + ' %')
  p = page(); A = await fresh(); A.skip(); ok('the admin page goes without it', !p.top.there); A.board(); A.part('page'); A.leave()

  // The picture itself: whole, light, and with nothing in it that has to come from elsewhere.
  const art = fs.readFileSync(web + '/arrive.html', 'utf8'), css = art.match(/<style>([\s\S]*?)<\/style>/)[1]
  const made = '<a class="signature" href="https://rg27.in" target="_blank" rel="noopener">Made by <b>RG27</b></a>', alone = art.replace(made, '') // the one address in it: a link for whoever presses it, nothing that the page loads
  // The style of the city comes while this page still stands. A name that both use would move things about here.
  const city = ['styles.css', 'light/light.css'].map(f => fs.readFileSync(web + '/src/' + f, 'utf8')).join('').replace(/\/\*[\s\S]*?\*\//g, ''), mine = new Set([...art.matchAll(/class="([^"]+)"/g)].flatMap(m => m[1].split(' '))), theirs = new Set([...city.matchAll(/([^{}]+)\{/g)].flatMap(m => m[1].split(',')).map(q => q.trim().split(/[\s>+~]/)[0].replace(/::?[\w-]+(\([^)]*\))?/g, '')))
  ok('the style of the city does not touch it', ![...mine].some(c => theirs.has('.' + c)), [...mine].filter(c => theirs.has('.' + c)).join())
  ok('it says who made it, and the link opens beside the city', art.split(made).length === 2 && art.split('rg27').length === 2); ok('it brings everything along', !/<script|<img|<link|@import|url\(|https?:|\son[a-z]+=/i.test(alone) && [...alone.matchAll(/(?:href|src)="([^"]*)"/g)].every(([, a]) => a === '' || a === '#nearby')); ok('it is light', art.length < 72000, art.length + ' letters')
  ok('every id is there once', ['arrive', 'arrive-much', 'arrive-where', 'arrive-time', 'nearby'].every(i => art.split(`id="${i}"`).length === 2)); const given = new Set([...css.matchAll(/--([a-z0-9]+):/g)].map(m => m[1])), used = new Set([...art.matchAll(/var\(--([a-z0-9]+)\)/g)].map(m => m[1]))
  ok('every colour has a value', [...used].every(k => given.has(k)), [...used].filter(k => !given.has(k)).join()); const sky = s => new Set([...css.match(new RegExp(`#arrive\\.${s} \\{([^}]*)\\}`))[1].matchAll(/--([a-z0-9]+):/g)].map(m => m[1])), base = ['s1', 's2', 'sun', 'f2', 'f', 'c', 'b', 'gr', 'r', 'l', 'w', 'e', 'n', 'sea', 't']
  ok('and one under every sky', ['day', 'dawn', 'night'].every(s => base.every(k => sky(s).has(k)))); ok('its rules touch nothing else of the page', css.split('}').map(q => q.split('{').at(-2) ?? '').every(q => /^\s*(@.*)?$/.test(q) || /^\s*(to|from|[\d%, ]+)\s*$/.test(q) || q.split(',').every(o => /#arrive/.test(o))))
  // What always moves is moved by the graphics chip alone, so it goes on while the page is busy.
  ok('it moves without the page', [...css.matchAll(/@keyframes [a-z-]+ \{((?:[^{}]*\{[^}]*\})*)/g)].length >= 5 && [...css.matchAll(/@keyframes (?!arrive-late)[a-z-]+ \{((?:[^{}]*\{[^}]*\})*)/g)].every(([, k]) => [...k.matchAll(/([a-z-]+):/g)].every(([, q]) => q === 'transform' || q === 'opacity')))
  ok('and stands still for whoever wants less motion', /prefers-reduced-motion: reduce/.test(css)); ok('a page whose code never comes says so by itself', /arrive-late 1s 25s forwards !important/.test(css) && /<a href="">Load the page again<\/a>/.test(art))
  const index = fs.readFileSync(web + '/index.html', 'utf8'); ok('the page has a place for it, before everything else', /<body>\s*<!--arrive-->/.test(index) && /<noscript>\s*<style>#arrive \{ display: none \}/.test(index))
  const dist = web + '/dist/index.html'; if (fs.existsSync(dist)) { const d = fs.readFileSync(dist, 'utf8'); if (d.includes('id="arrive"')) ok('the built page shows it before it waits for the style sheet', d.indexOf('id="arrive"') < d.indexOf('rel="stylesheet"') && d.indexOf('rel="stylesheet"') < d.indexOf('id="root"') && !d.includes('<!--arrive-->')) }
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
process.exit(bad ? 1 : 0)
