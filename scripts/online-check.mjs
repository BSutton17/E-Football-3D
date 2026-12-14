// D82: online play end to end in two real browsers. Needs the game server running (npm run server) and
// a fresh build (npm run build). A desktop host (1280x720) creates a room; a touch phone guest (844x390)
// joins it; each picks positions; the host starts; both play into the first plays. Screenshots of both
// at each step, and a log of what each browser sees.
//
//   node scripts/online-check.mjs <outDir>
import { chromium } from 'playwright'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const outDir = process.argv[2] ?? 'C:/tmp/d82'
mkdirSync(outDir, { recursive: true })
const PORT = 4180
const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: 'client', shell: true, stdio: 'ignore' })
const url = `http://localhost:${PORT}/?start=online&dev=1`
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

for (let i = 0; i < 80; i++) {
  try {
    if ((await fetch(`http://localhost:${PORT}/`)).ok) break
  } catch {}
  await wait(250)
}

const gl = process.env.GPU === '1' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const browser = await chromium.launch({ args: gl, ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) })
try {
  const host = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  const guest = await (await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage()
  // Keep-awake (Heroku eco): each browser pings /ping when it goes online.
  const pings = { host: 0, guest: 0 }
  host.on("request", (r) => { if (r.url().includes("/ping")) pings.host++ })
  guest.on("request", (r) => { if (r.url().includes("/ping")) pings.guest++ })
  for (const [n, p] of [['host', host], ['guest', guest]]) {
    p.on('pageerror', (e) => console.log(n, 'PAGEERROR', String(e).slice(0, 300)))
    p.on('console', (m) => m.type() === 'error' && console.log(n, 'console', m.text().slice(0, 200)))
  }
  const shot = async (p, name) => {
    await p.screenshot({ path: join(outDir, name + '.png') })
    console.log('saved', name)
  }
  await host.goto(url)
  await guest.goto(url)
  await host.locator('.net-status.ok').waitFor({ timeout: 20000 })
  await guest.locator('.net-status.ok').waitFor({ timeout: 20000 })
  await host.locator('.net-field input').fill('Ann')
  await shot(host, 'host-1-start')
  await host.getByRole('button', { name: 'Create a room' }).click()
  await host.locator('.net-room').waitFor()
  const code = (await host.locator('.net-room').textContent()).trim()
  console.log('room', code)
  await guest.locator('.net-field input').fill('Bo')
  await guest.locator('.net-code').fill(code)
  await guest.getByRole('button', { name: 'Join' }).tap()
  await guest.locator('.net-room').waitFor()
  // Host: QB / LB on the home team. Guest (away): WR / CB.
  await host.locator('.net-pos').nth(0).getByRole('button', { name: 'QB' }).click()
  await host.locator('.net-pos').nth(1).getByRole('button', { name: 'LB' }).click()
  await guest.locator('.net-pos').nth(0).getByRole('button', { name: 'WR' }).tap()
  await guest.locator('.net-pos').nth(1).getByRole('button', { name: 'CB' }).tap()
  await host.locator('.net-qm select').selectOption('2')
  await wait(600)
  await shot(host, 'host-2-lobby')
  await shot(guest, 'guest-2-lobby')
  console.log('host sees', (await host.locator('.net-seats').allTextContents()).join(' | '))
  await host.getByRole('button', { name: 'Start game' }).click()
  for (const p of [host, guest]) await p.waitForFunction(() => !!window.__runner?.state, null, { timeout: 30000 })
  await wait(2500)
  await shot(host, 'host-3-game')
  await shot(guest, 'guest-3-game')
  const view = (p) =>
    p.evaluate(() => {
      const r = window.__runner
      const s = r.state
      const me = s.players[s.humanId]
      return { online: r.online, seat: r.seat, phase: s.phase, q: s.sit.quarter, clock: Math.round(s.sit.clock), humanId: s.humanId, me: me ? `${me.pos} ${me.ai.tag} team ${me.team} x${me.x.toFixed(1)} z${me.z.toFixed(1)}` : null, humans: s.humans.map((h) => `${h.seat}:${h.name}:${h.pid}`).join(','), calling: s.awaitingCall, score: s.sit.score }
    })
  console.log('host view', JSON.stringify(await view(host)))
  console.log('guest view', JSON.stringify(await view(guest)))
  // Play: pick calls when asked, press Ready, run forward. Log what both see a few times.
  const t0 = Date.now()
  let shots = 0
  const logged = {}
  let lastPhase = { host: '', guest: '' }
  while (Date.now() - t0 < 70000) {
    for (const [n, p, touch] of [['host', host, false], ['guest', guest, true]]) {
      const st = await view(p)
      if (st.phase !== lastPhase[n]) {
        console.log(n, (Date.now() - t0) / 1000 | 0, 's', JSON.stringify(st))
        lastPhase[n] = st.phase
      }
      const cards = await p.locator('.pcard').count()
      if (st.calling && !logged[n + st.calling]) {
        logged[n + st.calling] = 1
        console.log(n, 'calling', st.calling, 'cards', cards, 'callingSide', await p.evaluate(() => document.querySelector('.playcall, .pc-three') ? 'ui' : 'no ui'))
        await shot(p, `${n}-huddle`)
      }
      if (cards > 0) await (touch ? p.locator('.pcard').first().tap({ timeout: 3000 }) : p.locator('.pcard').first().click({ timeout: 3000 })).catch((e) => console.log(n, 'card click failed', String(e).slice(0, 400)))
      if (st.phase === 'presnap' && (await p.locator('.ready-btn').count()) && !logged[n + 'rb']) {
        logged[n + 'rb'] = 1
        console.log(n, 'ready probe', await p.evaluate(async () => {
          const a = document.querySelector('.ready-btn'); const r1 = a.getBoundingClientRect()
          await new Promise((r) => setTimeout(r, 120))
          const b = document.querySelector('.ready-btn'); const r2 = b.getBoundingClientRect()
          const top = document.elementFromPoint(r2.x + r2.width / 2, r2.y + r2.height / 2)
          return JSON.stringify({ same: a === b, conn: a.isConnected, r1: [r1.x, r1.y, r1.width], r2: [r2.x, r2.y, r2.width], top: top?.className, vis: getComputedStyle(b).visibility, op: getComputedStyle(b.parentElement).opacity })
        }))
        await shot(p, `${n}-ready`)
      }
      if (st.phase === 'presnap' && (await p.locator('.ready-btn').count())) await (touch ? p.locator('.ready-btn').first().tap({ timeout: 3000 }) : p.locator('.ready-btn').first().click({ timeout: 3000 })).catch((e) => console.log(n, 'ready failed', String(e).slice(0, 300)))
      if (st.phase === 'presnap' && !touch && st.me?.startsWith('QB')) await p.keyboard.press('Enter').catch(() => {})
      if (st.phase === 'live' && shots < 2) {
        await shot(p, `${n}-4-live-${shots}`)
        if (n === 'guest') shots++
      }
    }
    await host.keyboard.down('KeyW')
    await wait(150)
    await host.keyboard.up('KeyW')
  }
  console.log('keep-awake pings', JSON.stringify(pings))
  await shot(host, 'host-5-later')
  await shot(guest, 'guest-5-later')
  console.log('host view', JSON.stringify(await view(host)))
  console.log('guest view', JSON.stringify(await view(guest)))
} catch (e) {
  console.log('FAILED', String(e).slice(0, 600))
} finally {
  await browser.close()
  preview.kill()
  // On Windows the shell wrapper doesn't pass the kill on to vite: stop the whole tree.
  if (process.platform === 'win32' && preview.pid) spawnSync('taskkill', ['/F', '/T', '/PID', String(preview.pid)], { stdio: 'ignore' })
  process.exit(0)
}
