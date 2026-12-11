// Phone: as a route-running WR, hold the move stick with one finger and drag the look side with another;
// the view should turn (free look) while the run keeps the snap heading. Needs &dev=1.
export async function run(page, { name, shot, wait }) {
  if (name !== 'phone') return
  const cdp = await page.context().newCDPSession(page)
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
  const me = () => page.evaluate(() => { const s = window.__runner.state; const p = s.players.find((q) => q.human && q.onField); return { yaw: +p.lookYaw.toFixed(3), x: +p.x.toFixed(2), z: +p.z.toFixed(2), role: p.ai.role, phase: s.phase } })
  await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'presnap' && s.play?.special === '' }, null, { timeout: 90000 })
  for (let k = 0; k < 12; k++) {
    await page.waitForFunction(() => window.__runner.state.phase === 'live', null, { timeout: 60000 })
    await wait(150)
    if ((await me()).role === 'route') break
    await page.waitForFunction(() => window.__runner.state.phase !== 'live', null, { timeout: 60000 })
  }
  await wait(150)
  const a = { ...(await me()), sprintOn: await page.evaluate(() => document.querySelector('[data-touch=sprint]')?.classList.contains('on')) }
  // Free look on (the LOOK toggle, D44), when asked.
  if (process.env.FREELOOK === '1') {
    const lb = await page.locator('[data-touch=freeLook]').boundingBox()
    if (lb) {
      await touch('touchStart', [{ x: lb.x + lb.width / 2, y: lb.y + lb.height / 2, id: 9 }])
      await touch('touchEnd', [])
      await wait(100)
    }
    console.log('LOOK button', !!lb, await page.evaluate(() => document.querySelector('[data-touch=freeLook]')?.classList.contains('on')))
  }
  // Finger 1 on the stick (forward), finger 2 drags right on the look side.
  await touch('touchStart', [{ x: 150, y: 260, id: 1 }])
  await touch('touchMove', [{ x: 150, y: 200, id: 1 }])
  await touch('touchStart', [{ x: 150, y: 200, id: 1 }, { x: 560, y: 150, id: 2 }])
  for (let i = 1; i <= 10; i++) {
    await touch('touchMove', [{ x: 150, y: 200, id: 1 }, { x: 560 + i * 12, y: 150, id: 2 }])
    await wait(30)
  }
  await wait(300)
  const b = await me()
  await shot('wr-looked')
  await touch('touchEnd', [])
  console.log('TOUCHLOOK before', JSON.stringify(a), 'after', JSON.stringify(b))
  // Thumb on SPRINT, sliding: still sprinting, and the view turns.
  const bb = await page.locator('[data-touch=sprint]').boundingBox()
  if (!bb || (await me()).phase !== 'live') return console.log('TOUCHLOOK no sprint button / play over')
  const sx = bb.x + bb.width / 2, sy = bb.y + bb.height / 2
  await touch('touchStart', [{ x: 150, y: 200, id: 1 }, { x: sx, y: sy, id: 3 }])
  await wait(100)
  for (let i = 1; i <= 10; i++) {
    await touch('touchMove', [{ x: 150, y: 200, id: 1 }, { x: sx - i * 10, y: sy, id: 3 }])
    await wait(30)
  }
  const c = await page.evaluate(() => { const s = window.__runner.state; const p = s.players.find((q) => q.human && q.onField); return { yaw: +p.lookYaw.toFixed(3), sprinting: p.sprinting, on: document.querySelector('[data-touch=sprint]')?.classList.contains('on'), phase: s.phase } })
  const sprintDown = await page.evaluate(() => document.querySelector('[data-touch=sprint]') !== null)
  await shot('wr-sprintlook')
  await touch('touchEnd', [])
  console.log('SPRINTLOOK', JSON.stringify(c), sprintDown)
}
