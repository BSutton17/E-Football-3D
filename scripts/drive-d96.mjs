// D96: pre-snap motion. As the QB: All plays → Motion, call PLAY (default Jet Flat), then the pre-snap
// (blue motion arrow), one hike (the motion runs), and the auto snap. Needs ?start=game&dev=1&off=QB.
export async function run(page, { name, shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const want = process.env.PLAY ?? 'Jet Flat'
  await page.waitForSelector('.pcard', { timeout: 120000 })
  await page.locator('.pc-foot .btn', { hasText: 'All plays' }).click()
  await page.locator('.pc-tools .tab', { hasText: 'Motion' }).click()
  await wait(400)
  await shot('browse')
  await page.locator('.pcard', { hasText: want }).first().click()
  await page.waitForFunction(() => { const s = window.__runner.state; return s.phase === 'presnap' && !!s.play?.motion }, null, { timeout: 60000 })
  await wait(1500)
  await shot('presnap')
  if (process.env.TURN) {
    // Turn the view toward the man in motion to see the blue arrow on the grass (dev: window.__input).
    await page.evaluate(() => { const s = window.__runner.state; const me = s.players[s.humanId]; const z = s.players[s.play.motion.id]; const e = s.play.motion.pts.at(-1); window.__input.yaw = Math.atan2((z.x + e.x) / 2 - me.x, (z.z + e.z) / 2 - me.z); window.__input.pitch = -0.35 })
    await wait(800)
    await shot('look')
  }
  const t0 = Date.now()
  if (name === 'desktop') await page.keyboard.press('Enter')
  else await page.locator('.b-hike').tap()
  await page.waitForFunction(() => window.__runner.state.play?.motion?.t > 0.6, null, { timeout: 10000, polling: 30 })
  await shot('motion')
  console.log('motion', await page.evaluate(() => { const s = window.__runner.state; const m = s.play.motion; return { phase: s.phase, t: m.t.toFixed(2), btn: document.querySelector('.b-hike')?.textContent ?? '' } }))
  await page.waitForFunction(() => window.__runner.state.phase === 'live', null, { timeout: 10000, polling: 30 })
  console.log('snapped after', ((Date.now() - t0) / 1000).toFixed(1), 's')
  await wait(500)
  await shot('snap')
  // D97: on a jet sweep, the handoff to the man in motion, then the run.
  if (await page.evaluate(() => window.__runner.state.play?.isRun)) {
    await page.waitForFunction(() => window.__runner.state.play?.handedOff, null, { timeout: 8000, polling: 30 }).catch(() => {})
    console.log('handoff', await page.evaluate(() => { const s = window.__runner.state; const c = s.players[s.play.carrier]; return { tag: c?.ai.tag, motion: c?.id === s.play.motion?.id } }))
    await wait(700)
    await shot('run')
  }
}
