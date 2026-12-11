// D76: a human linebacker / DB clicks to fight through a block. Waits until he's engaged, shoots the FIGHT
// button (phone) / hint (desktop), clicks until he's off it, shoots again.
export async function run(page, { name, shot, wait }) {
  const phone = name !== 'desktop'
  // Start on defense: our team kicks off.
  await page.waitForFunction(() => !!window.__runner?.state, null, { timeout: 120000 })
  console.log('start:', await page.evaluate(() => { const s = window.__runner.state; const was = JSON.stringify(s.pending); if (s.pending?.kind === 'kickoff') s.pending.team = s.players[s.humanId]?.team ?? 0; return s.phase + ' ' + was }))
  // Speed through: pick a defense when asked, press Ready, until a blocker gets on us.
  let locked = false
  for (let n = 0; n < 2400; n++) {
    const st = await page.evaluate(() => {
      const s = window.__runner.state
      const me = s.players[s.humanId]
      if (s.phase === 'live' && me && me.team !== s.sit.possession && me.engaged >= 0) return 'engaged'
      // Runs up the middle at him: the center climbs to the linebacker on nearly every one.
      if (s.phase === 'huddle' && s.nextCall && me && me.team !== s.sit.possession) s.nextCall.offense = 'izSingle'
      return s.phase + ':' + s.awaitingCall
    })
    if (st === 'engaged') break
    if (st === 'huddle:defense') await page.locator('.pcard').first().click({ timeout: 2000 }).catch(() => {})
    else if (st.startsWith('presnap') || st.startsWith('dead')) {
      const ready = page.locator('.ready-btn')
      if (await ready.count()) await (phone ? ready.first().tap() : ready.first().click()).catch(() => {})
    }
    if (!phone && !locked && st.startsWith('live')) { await page.mouse.click(640, 360); locked = true }
    await wait(phone ? 60 : 60)
  }
  const who = await page.evaluate(() => { const s = window.__runner.state; const me = s.players[s.humanId]; const b = s.players[me.engaged]; return `${me.pos} #${me.num} blocked by ${b?.pos} #${b?.num}` })
  console.log(who)
  await shot('engaged')
  for (let i = 0; i < 8; i++) {
    const still = await page.evaluate(() => { const s = window.__runner.state; return s.phase === 'live' && s.players[s.humanId].engaged >= 0 })
    if (!still) break
    if (phone) await page.locator('.b-action').first().tap()
    else { await page.mouse.down(); await wait(40); await page.mouse.up() }
    await wait(120)
    console.log('click', i, await page.evaluate(() => { const s = window.__runner.state; const me = s.players[s.humanId]; return `rushCd ${me.rushCd.toFixed(2)} engaged ${me.engaged} locked ${!!document.pointerLockElement}` }))
    await wait(700)
  }
  console.log('after:', await page.evaluate(() => { const s = window.__runner.state; return `engaged ${s.players[s.humanId].engaged} msgs ` + s.events.filter((e) => e.kind === 'message' && e.a === s.humanId).map((e) => e.text).slice(-2).join(' | ') }))
  await shot('fought')
}
