// D124: the phone's BALL CAM. As a route-running WR, tap BALL CAM: the view locks onto the ball in the
// QB's hands, then follows the pass. Needs &dev=1.
export async function run(page, { name, shot, wait }) {
  if (name !== 'phone') return
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  const info = () => page.evaluate(() => {
    const s = window.__runner.state; const p = s.players.find((q) => q.human && q.onField); const b = s.ball
    const yawTo = Math.atan2(b.x - p.x, b.z - p.z); let d = yawTo - p.lookYaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI
    return { role: p.ai.role, phase: s.phase, ball: b.state, offBall: +d.toFixed(3) }
  })
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play?.special === '' }, null, { timeout: 90000 })
  for (let k = 0; k < 12; k++) {
    await page.waitForFunction(() => window.__runner.state.phase === 'live', null, { timeout: 60000 })
    await wait(150)
    if ((await info()).role === 'route') break
    await page.waitForFunction(() => window.__runner.state.phase !== 'live', null, { timeout: 60000 })
  }
  const lb = await page.locator('[data-touch=freeLook]').boundingBox()
  console.log('button', await page.locator('[data-touch=freeLook]').textContent())
  await touch('touchStart', [{ x: lb.x + lb.width / 2, y: lb.y + lb.height / 2, id: 9 }])
  await touch('touchEnd', [])
  await wait(120)
  console.log('after tap', JSON.stringify(await info()))
  await shot('ballcam')
  // Run forward with the stick while the cam stays on the ball.
  await touch('touchStart', [{ x: 150, y: 260, id: 1 }])
  await touch('touchMove', [{ x: 150, y: 200, id: 1 }])
  for (let i = 0; i < 8; i++) { if (i === 3) await shot('ballcam-run'); await wait(120); console.log('t', i, JSON.stringify(await info())) }
  await touch('touchEnd', [])
}
