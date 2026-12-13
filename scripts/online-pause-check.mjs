// D92: online pause and reconnect in two real browsers. Starts its own game server (port 3011) and preview
// (port 4182). A desktop host and a touch phone guest start a game; the guest pauses (both screens must
// stop), the host resumes (countdown, then play); the guest's connection drops (the computer plays for
// him and the host is told) and comes back (his seat is his again).
//
//   npm run build; node scripts/online-pause-check.mjs <outDir>
import { chromium } from 'playwright'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const outDir = process.argv[2] ?? 'C:/tmp/d92'
mkdirSync(outDir, { recursive: true })
const PORT = 4182
const SERVER = 3011
const server = spawn('npx', ['tsx', 'src/index.ts'], { cwd: 'server', shell: true, stdio: 'ignore', env: { ...process.env, PORT: String(SERVER) } })
const preview = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: 'client', shell: true, stdio: 'ignore' })
const url = `http://localhost:${PORT}/?start=online&dev=1&server=http://localhost:${SERVER}`
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
for (let i = 0; i < 120; i++) {
  try {
    if ((await fetch(`http://localhost:${PORT}/`)).ok && (await fetch(`http://localhost:${SERVER}/`)).ok) break
  } catch {}
  await wait(250)
}

const gl = process.env.GPU === '1' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
const browser = await chromium.launch({ args: gl })
let fails = 0
const check = (ok, what) => {
  console.log(ok ? 'OK  ' : 'FAIL', what)
  if (!ok) fails++
}
try {
  const host = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  const gctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  const guest = await gctx.newPage()
  for (const [n, p] of [['host', host], ['guest', guest]]) p.on('pageerror', (e) => console.log(n, 'PAGEERROR', String(e).slice(0, 300)))
  const shot = async (p, name) => {
    await p.screenshot({ path: join(outDir, name + '.png') })
    console.log('saved', name)
  }
  await host.goto(url)
  await guest.goto(url)
  await host.locator('.net-status.ok').waitFor({ timeout: 30000 })
  await guest.locator('.net-status.ok').waitFor({ timeout: 30000 })
  await host.locator('.net-field input').fill('Ann')
  await host.getByRole('button', { name: 'Create a room' }).click()
  await host.locator('.net-room').waitFor()
  const code = (await host.locator('.net-room').textContent()).trim()
  await guest.locator('.net-field input').fill('Bo')
  await guest.locator('.net-code').fill(code)
  await guest.getByRole('button', { name: 'Join' }).tap()
  await guest.locator('.net-room').waitFor()
  await host.getByRole('button', { name: 'Start game' }).click()
  for (const p of [host, guest]) await p.waitForFunction(() => !!window.__runner?.state, null, { timeout: 60000 })
  const st = (p) => p.evaluate(() => {
    const r = window.__runner
    const s = r.state
    return { tick: s.tick, phase: s.phase, pause: s.netPause ?? null, away: s.away ?? [], humanId: s.humanId, connected: r.connected, humans: s.humans.map((h) => h.seat) }
  })
  if (process.env.WATCH) {
    for (const p of [host, guest]) await p.evaluate(() => { window.__frames = 0; const f = () => { window.__frames++; requestAnimationFrame(f) }; requestAnimationFrame(f) })
    for (let i = 0; i < Number(process.env.WATCH); i++) {
      await wait(1000)
      const w = await Promise.all([host, guest].map((p) => p.evaluate(() => { const n = window.__frames; window.__frames = 0; const s = window.__runner.state; return `${n}fps ${s.phase} humans=${s.humans.map((h) => h.seat)} away=${(s.away ?? []).map((a) => a.seat)}` })))
      console.log(i, 'host', w[0], '| guest', w[1])
    }
  }
  await wait(4000)
  // 1. The phone guest pauses.
  await guest.locator('.tbtn.pause').first().tap({ timeout: 5000 }).catch(() => guest.locator('.tbtn.pause').first().tap())
  await host.waitForFunction(() => !!window.__runner.state.netPause, null, { timeout: 5000 }).catch(() => {})
  await wait(500)
  const a1 = [await st(host), await st(guest)]
  await wait(2000)
  const a2 = [await st(host), await st(guest)]
  console.log('paused', JSON.stringify(a2.map((x) => ({ tick: x.tick, pause: x.pause }))))
  check(!!a1[0].pause && !!a1[1].pause, 'both screens see the pause')
  check(a1[0].tick === a2[0].tick && a1[1].tick === a2[1].tick, `the game stands still for 2 s (ticks ${a1[0].tick} -> ${a2[0].tick})`)
  check(await host.getByRole('heading', { name: 'Paused by Bo' }).isVisible(), 'the host sees "Paused by Bo"')
  await shot(host, 'host-1-paused')
  await shot(guest, 'guest-1-paused')
  // 2. The host resumes: a countdown, then play.
  await guest.evaluate(() => { window.__sawCountdown = false; const id = setInterval(() => { if (document.querySelector('.net-resume')) { window.__sawCountdown = true; clearInterval(id) } }, 30) })
  await host.getByRole('button', { name: 'Resume' }).first().click()
  await wait(2500)
  check(await guest.evaluate(() => window.__sawCountdown), 'the guest saw the resume countdown')
  await shot(guest, 'guest-2-countdown')
  await wait(800)
  const b = [await st(host), await st(guest)]
  await wait(1000)
  const b2 = await st(host)
  check(!b[0].pause && !b[1].pause && b2.tick > b[0].tick, `play goes on after the countdown (ticks ${b[0].tick} -> ${b2.tick})`)
  check(!(await host.getByRole('heading', { name: /^Paused/ }).isVisible().catch(() => false)), 'the pause menu closed on the host')
  // 3. The guest's connection drops and stays down for a moment.
  await gctx.setOffline(true)
  await guest.evaluate(() => window.__runner.socket.io.engine.close())
  await host.waitForFunction(() => (window.__runner.state.away ?? []).length > 0, null, { timeout: 15000 }).catch(() => {})
  const c = [await st(host), await st(guest)]
  console.log('dropped', JSON.stringify(c.map((x) => ({ away: x.away, connected: x.connected, humans: x.humans }))))
  check(c[0].away.some((a) => a.name === 'Bo'), 'the host is told Bo is away (the computer plays for him)')
  check(!c[1].connected, 'the guest knows his connection is down')
  await wait(600)
  await shot(host, 'host-3-away')
  await shot(guest, 'guest-3-lost')
  // 4. Back online: he takes his seat back by himself.
  await gctx.setOffline(false)
  await guest.waitForFunction(() => window.__runner.connected, null, { timeout: 20000 }).catch(() => {})
  await host.waitForFunction(() => (window.__runner.state.away ?? []).length === 0, null, { timeout: 15000 }).catch(() => {})
  await wait(1500)
  const d = [await st(host), await st(guest)]
  await wait(1000)
  const d2 = await st(guest)
  console.log('back', JSON.stringify(d.map((x) => ({ away: x.away, connected: x.connected, humans: x.humans, tick: x.tick }))))
  check(d[0].away.length === 0 && d[0].humans.length === 2, 'the guest is back in the game (not away)')
  check(d2.tick > d[1].tick, `the guest's screen is live again (ticks ${d[1].tick} -> ${d2.tick})`)
  await shot(host, 'host-4-back')
  await shot(guest, 'guest-4-back')
} catch (e) {
  console.log('FAILED', String(e).slice(0, 600))
  fails++
} finally {
  console.log(fails ? `${fails} check(s) failed` : 'all checks passed')
  await browser.close()
  for (const p of [preview, server]) {
    p.kill()
    if (process.platform === 'win32' && p.pid) spawnSync('taskkill', ['/F', '/T', '/PID', String(p.pid)], { stdio: 'ignore' })
  }
  process.exit(0)
}
