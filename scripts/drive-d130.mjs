// D130: the call screen with the coach's reason and the drive so far, then the book by formation.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const presnapPlay = async () => {
    await page.waitForFunction(() => {
      const s = window.__runner?.state
      if (!s) return false
      if (s.phase === 'huddle' && s.awaitingCall === 'offense') window.__call('offense', s.nextCall?.offense ?? 'izSingle')
      return s.phase === 'presnap' && !s.play?.special && s.players[s.humanId]?.ai.tag === 'QB'
    }, null, { timeout: 240000, polling: 100 })
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => window.__runner.state.phase !== 'presnap' && window.__runner.state.phase !== 'live', null, { timeout: 90000 })
  }
  await presnapPlay()
  await presnapPlay()
  await page.waitForFunction(() => window.__runner.state.phase === 'huddle' && window.__runner.state.awaitingCall === 'offense', null, { timeout: 120000 })
  await wait(500)
  console.log('LOG', JSON.stringify(await page.evaluate(() => window.__runner.state.callLog)))
  await shot('call')
  await page.getByText(/^All plays/).click()
  await wait(300)
  await page.selectOption('.pc-form-pick', { index: 3 })
  await wait(500)
  await shot('browse')
}
