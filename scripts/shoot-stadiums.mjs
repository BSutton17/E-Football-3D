// D85: one shot of every home stadium from the dev cameras (?cam=wide: high over a corner; ?cam=stands:
// a lower-bowl seat at the 10). Usage: node scripts/shoot-stadiums.mjs <outDir> [cams] [teams]
//   cams  — comma list, default "wide,stands"; teams — comma list, default all 32.
// Serves client/dist itself (run `npm run build` first).
import { chromium } from 'playwright'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const ALL = 'ARI,ATL,BAL,BUF,CAR,CHI,CIN,CLE,DAL,DEN,DET,GB,HOU,IND,JAX,KC,LV,LAC,LAR,MIA,MIN,NE,NO,NYG,NYJ,PHI,PIT,SF,SEA,TB,TEN,WAS'
const [outDir = 'test-results/stadiums', cams = 'wide,stands', teams = ALL, extra = ''] = process.argv.slice(2)
mkdirSync(outDir, { recursive: true })
const PORT = 4181
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: 'client', shell: true, stdio: 'ignore', detached: true })
let browser
try {
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break } catch {}
    await new Promise((r) => setTimeout(r, 250))
  }
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}) })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  for (const team of teams.split(',')) {
    const away = team === 'KC' ? 'BUF' : 'KC'
    for (const cam of cams.split(',')) {
      await page.goto(`http://localhost:${PORT}/?start=game&home=${team}&away=${away}&cam=${cam}&dev=1${extra}`)
      await page.waitForFunction(() => !!window.__runner?.state, null, { timeout: 120000 })
      await page.waitForTimeout(2500)
      const path = join(outDir, `${team}-${cam}.png`)
      await page.screenshot({ path })
      console.log('saved', path)
    }
  }
} finally {
  await browser?.close()
  if (process.platform === 'win32' && server.pid) spawnSync('taskkill', ['/F', '/T', '/PID', String(server.pid)], { stdio: 'ignore' })
  else try { process.kill(-server.pid) } catch { server.kill() }
}
