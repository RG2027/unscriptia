// Uses the site like a new visitor: signs up, makes a character, connects a free mind, gives an order.
import { createRequire } from 'node:module'
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('playwright-core')
const [url, out, user, name, sentence, phone, model = 'demo'] = process.argv.slice(2)
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'] })
const c = await b.newContext(phone === '1' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 810 } }), p = await c.newPage(), errors = []
p.on('console', m => m.type() === 'error' && errors.push(m.text().slice(0, 200))); p.on('pageerror', e => errors.push(String(e).slice(0, 300))); p.on('dialog', d => d.accept())
process.on('uncaughtException', async e => { console.log('STOPPED', String(e.message).split('\n')[0], await p.evaluate(() => { const s = town.get(); return JSON.stringify({ status: s.status, dialog: s.dialog, sel: s.sel, me: s.me?.agents, has: town.world.agents.has(s.sel), toast: s.toast }) }), errors); await p.screenshot({ path: `${out}/${user}_stopped.png` }); process.exit(1) })
const shot = n => p.screenshot({ path: `${out}/${user}_${n}.png` }), t0 = Date.now()
await p.goto(url); await p.waitForFunction(() => window.town?.get().status === 'live')
await p.getByRole('button', { name: 'Bring someone to Mumbai' }).click(); await p.getByLabel('Name').fill(user); await p.getByLabel('Password').fill('a long password ' + user); await shot('1_join'); await p.getByRole('button', { name: 'Create account' }).click(); await p.getByLabel(/Who are they/).waitFor()
await p.getByLabel('Name').fill(name); const t1 = Date.now(); await p.getByLabel(/Who are they/).fill(sentence); await p.getByRole('button', { name: 'Meet them' }).click(); await p.getByRole('button', { name: 'Another look' }).waitFor(); await p.waitForTimeout(2400); await shot('2_meet')
await p.getByRole('button', { name: 'Open the door' }).click(); await p.evaluate(() => { const t0 = performance.now(), i = setInterval(() => { const a = town.world.agents.get(town.get().sel); if (a?.say && a.act.kind === 'talk') { window.talked = Math.round((performance.now() - t0) / 1000); clearInterval(i) } }, 300) }); await p.getByRole('tab', { name: 'Setup' }).waitFor(); console.log('character made in', Date.now() - t1, 'ms')
await p.getByRole('tab', { name: 'Setup' }).click(); await p.getByRole('button', { name: 'Connect an AI' }).click()
if (model === 'demo') await p.getByLabel('Provider').selectOption('fake'); else { await p.getByLabel('Provider').selectOption('ollama'); await p.getByLabel('Model', { exact: true }).fill(model) }
await p.getByRole('button', { name: 'Test', exact: true }).last().click(); await p.locator('.good-note, .form .warn').waitFor({ timeout: 100000 }); await shot('3_keys'); console.log(await p.locator('.good-note, .form .warn').innerText())
await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.getByRole('button', { name: 'Add a key' }).waitFor(); await p.getByLabel('Close').last().click()
await p.locator('.pick input').first().check(); await p.waitForTimeout(500); await shot('4_setup')
await p.getByRole('tab', { name: 'Talk' }).click(); await p.getByPlaceholder(/Say something/).fill('Make a friend, then tell them about your dream'); await p.getByLabel('Send').click()
await p.locator('.chat .agent:not(.wait)').first().waitFor({ timeout: 100000 }); await p.waitForTimeout(1500); await shot('5_reply'); console.log('reply:', await p.locator('.chat .agent').first().innerText())
await p.waitForFunction(() => window.talked, null, { timeout: 90000 }).catch(() => errors.push('no talk seen')); await p.waitForTimeout(1300); await shot('6_talk')
console.log('first talk after s', await p.evaluate(() => window.talked ?? 'none')); await p.getByRole('tab', { name: 'Mind' }).click(); await p.waitForTimeout(500); await shot('7_mind')
console.log(user, 'total s', Math.round((Date.now() - t0) / 1000), errors.length ? errors : 'no errors'); await b.close()
