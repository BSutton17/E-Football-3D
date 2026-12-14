// The online screens only (D105): the start screen and the room, for a desktop host (1280x720) and a touch
// phone guest (844x390). Needs the game server (npm run server) and a fresh build.
//   node scripts/lobby-shots.mjs <outDir>
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const outDir = process.argv[2] ?? 'lobby-shots'
mkdirSync(outDir, { recursive: true })
const PORT = 4181
const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: 'client', shell: true, stdio: 'ignore' })
const url = `http://localhost:${PORT}/?start=online`
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
for (let i = 0; i < 80; i++) {
  try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break } catch {}
  await wait(250)
}
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) })
try {
  const desk = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  const phone = await (await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage()
  // SWAP=1: the phone hosts (to see the host's pickers on a small screen).
  const [host, guest] = process.env.SWAP ? [phone, desk] : [desk, phone]
  const shot = async (p, name) => { await p.screenshot({ path: join(outDir, name + '.png') }); console.log('saved', name) }
  for (const p of [host, guest]) p.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  await host.goto(url)
  await guest.goto(url)
  await host.locator('.net-status.ok').waitFor({ timeout: 20000 })
  await guest.locator('.net-status.ok').waitFor({ timeout: 20000 })
  await host.locator('.net-field input').fill('Ann')
  await guest.locator('.net-field input').fill('Bo')
  await wait(400)
  await shot(host, 'host-1-start')
  await shot(guest, 'guest-1-start')
  await host.getByRole('button', { name: /Create/ }).click()
  await host.locator('.net-room').waitFor()
  const code = (await host.locator('.net-room').textContent()).trim()
  await guest.locator('.net-code').fill(code)
  await guest.getByRole('button', { name: /^Join/ }).first().click()
  await guest.locator('.net-room').waitFor()
  await host.locator('.net-pos').nth(0).getByRole('button', { name: 'QB' }).click()
  await host.locator('.net-pos').nth(1).getByRole('button', { name: 'LB' }).click()
  await guest.locator('.net-pos').nth(0).getByRole('button', { name: 'WR' }).click()
  await guest.locator('.net-pos').nth(1).getByRole('button', { name: 'CB' }).click()
  await wait(900)
  await shot(host, 'host-2-lobby')
  await shot(guest, 'guest-2-lobby')
  if (process.env.SCROLL) {
    await guest.evaluate(() => document.querySelector('.menu-card')?.scrollTo(0, 9999))
    await wait(300)
    await shot(guest, 'guest-3-lobby-bottom')
  }
} catch (e) {
  console.log('FAILED', String(e).slice(0, 600))
} finally {
  await browser.close()
  preview.kill()
  process.exit(0)
}
