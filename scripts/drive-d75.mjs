// D75: a human receiver calls for the ball. Waits for one of our pass plays from scrimmage, runs down the
// field, shoots the CALL button (phone) / hint (desktop), then clicks or taps it and shoots the answer.
export async function run(page, { name, shot, wait }) {
  const phone = name !== 'desktop'
  await page.waitForFunction(() => {
    const s = window.__runner?.state
    if (!s || s.phase !== 'presnap' || !s.play || s.play.special) return false
    const me = s.players[s.humanId]
    return me && me.team === s.sit.possession && s.play.receivers.includes(me.id)
  }, null, { timeout: 300000 })
  // Lock the mouse on desktop (the click to play), before the snap.
  if (!phone) await page.mouse.click(640, 360)
  await page.waitForFunction(() => { const s = window.__runner.state; return s.phase === 'live' && s.time - s.play.snapT > 0.9 }, null, { timeout: 60000 })
  await page.keyboard.down('KeyW')
  await wait(200)
  const info = await page.evaluate(() => {
    const s = window.__runner.state
    const me = s.players[s.humanId]
    return `${me.pos} #${me.num} role ${me.ai.role} call ${s.play.call.offense} thrown ${s.play.passThrown} locked ${!!document.pointerLockElement}`
  })
  console.log(info)
  await shot('before-call')
  if (phone) await page.locator('.b-action').first().tap()
  else {
    await page.mouse.down()
    await wait(40)
    await page.mouse.up()
  }
  await wait(250)
  const msg = await page.evaluate(() => {
    const s = window.__runner.state
    return s.events.filter((e) => e.kind === 'message' && e.a === s.humanId).map((e) => e.text).slice(-2).join(' | ') + ` · called ${JSON.stringify(s.play?.called ?? null)}`
  })
  console.log('messages:', msg)
  await shot('called')
  await wait(900)
  await page.keyboard.up('KeyW')
  console.log('thrown to me:', await page.evaluate(() => { const s = window.__runner.state; return `${s.play?.passThrown} intended ${s.ball.intended} me ${s.humanId}` }))
  await shot('after')
}
