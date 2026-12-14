// Screenshots the built game at desktop (1280x720), phone landscape (844x390, touch) and phone
// portrait (390x844, touch) with the swiftshader flags, so WebGL renders in headless Chromium.
//
// Usage: node scripts/shoot.mjs <outDir> [query] [waitMs] [--script=path.mjs]
//   query   — appended to the URL, e.g. "?dev=1&autostart=qb"
//   --script — a module exporting `async function run(page, { name, shot })` that drives the page
//              and calls shot(label) as many times as it wants. Without it, one shot per size.
// The script serves client/dist itself (run `npm run build` first) and stops the server after.
import { chromium, webkit } from 'playwright'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=')))
const [outDir = 'test-results', query = '', waitMs = '2500'] = args.filter((a) => !a.startsWith('--'))
mkdirSync(outDir, { recursive: true })

const PORT = 4179
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], {
  cwd: 'client',
  shell: true,
  stdio: 'ignore',
})
const url = `http://localhost:${PORT}/${query}`

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://localhost:${PORT}/`)
      if (r.ok) return
    } catch {}
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error('preview server did not start')
}

const sizes = (flags.sizes ?? 'desktop,phone,portrait').split(',')
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1'
const contexts = {
  desktop: { viewport: { width: 1280, height: 720 } },
  phone: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  portrait: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  // A phone with the browser's bars showing (less height than the screen).
  short: { viewport: { width: 760, height: 320 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  // A small phone (iPhone SE-class) sideways with Safari's bars showing.
  se: { viewport: { width: 667, height: 300 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  // iPhone Duo (D100, D101), sideways: unfolded is the real inner screen (2000 × 1407 px, measured from a
  // real Duo's screenshot, assumed 3×: 667 × 469 pt) with Safari's bars taking some height; folded is a
  // guessed small squarish outer screen (its real size is unknown). The iPhone user agent and the screen
  // size let the game's own detection find it (no ?duo= override needed).
  duo: { viewport: { width: 667, height: 440 }, screen: { width: 469, height: 667 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3, userAgent: IPHONE_UA },
  duofold: { viewport: { width: 483, height: 300 }, screen: { width: 333, height: 483 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3, userAgent: IPHONE_UA },
}

let browser
try {
  await waitForServer()
  // GPU=1 uses the real graphics card (much faster when the machine is busy); default is swiftshader.
  const gl = process.env.GPU === '1' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  // BROWSER=webkit renders the way an iPhone's Safari does (layout quirks differ from Chromium).
  browser = process.env.BROWSER === 'webkit' ? await webkit.launch() : await chromium.launch({ args: gl, ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) })
  const driver = flags.script ? await import(pathToFileURL(resolve(flags.script)).href) : null
  for (const name of sizes) {
    const ctx = await browser.newContext(contexts[name])
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
    // Touch sizes stay phones: Playwright's mouse would otherwise read as a real mouse (D54).
    const touchUrl = contexts[name].hasTouch && !/[?&]touch=/.test(url) ? url + (url.includes('?') ? '&' : '?') + 'touch=1' : url
    await page.goto(touchUrl)
    const shot = async (label) => {
      const path = join(outDir, `${name}${label ? '-' + label : ''}.png`)
      await page.screenshot({ path })
      console.log('saved', path)
    }
    if (driver) await driver.run(page, { name, shot, wait: (ms) => page.waitForTimeout(ms) })
    else {
      await page.waitForTimeout(Number(waitMs))
      await shot('')
    }
    if (errors.length) console.log(`[${name}] page errors:\n  ` + errors.join('\n  '))
    await ctx.close()
  }
} finally {
  await browser?.close()
  server.kill()
  // On Windows the shell wrapper doesn't pass the kill on to vite: stop the whole tree, and wait for it
  // (a leftover preview holds vite's lock and the next run's preview never starts).
  if (process.platform === 'win32' && server.pid) spawnSync('taskkill', ['/F', '/T', '/PID', String(server.pid)], { stdio: 'ignore' })
}
