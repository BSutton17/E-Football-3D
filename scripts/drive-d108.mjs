// D108: as the LB, force 3rd & 12 against the computer offense and shoot the moment the QB lets it go;
// logs where the target is relative to the sticks. Dev only (__recall / __call).
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  for (let i = 0; i < Number(process.env.N ?? 1); i++) {
    await page.waitForFunction(() => {
      const s = window.__runner?.state
      if (!s || s.phase !== 'huddle') return false
      s.sit.possession = 1
      Object.assign(s.sit, { down: 3, distance: 12, yardLine: 40 })
      window.__recall()
      return s.awaitingCall === 'defense'
    }, null, { timeout: 240000, polling: 100 })
    await page.evaluate(() => window.__call('defense', 'cover3'))
    await page.waitForFunction(() => { const s = window.__runner.state; return s.phase === 'live' && s.ball.state === 'air' && s.ball.forwardPass }, null, { timeout: 120000, polling: 16 })
    const t = await page.evaluate(() => {
      const s = window.__runner.state
      const p = s.play
      const qb = s.players[s.ball.thrower]
      const r = s.players[qb.ai.target]
      const fin = r.ai.route.length ? (r.ai.route[r.ai.route.length - 1].z - p.losZ) * p.dir : 0
      return JSON.stringify({ off: p.call.offense, down: s.sit.down, dist: s.sit.distance, target: r.pos, routeDepth: fin.toFixed(1), nowDepth: ((r.z - p.losZ) * p.dir).toFixed(1) })
    })
    console.log('THROW', t)
    await shot('third-and-12-throw-' + i)
    await page.waitForFunction(() => window.__runner.state.phase !== 'live', null, { timeout: 60000 })
  }
}
