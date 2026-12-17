// D129: the play clock on the scorebug. As the QB: run one play, then shoot the call screen (the play
// clock running from 40) and the pre-snap with the clock under 5 (red).
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const presnap = () => page.waitForFunction(() => {
    const s = window.__runner?.state
    if (!s) return false
    if (s.phase === 'huddle' && s.awaitingCall === 'offense' && s.timer < 20) window.__call('offense', 'izSingle')
    return s.phase === 'presnap' && !s.play?.special && s.players[s.humanId]?.ai.tag === 'QB'
  }, null, { timeout: 240000, polling: 100 })
  await presnap()
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.__runner.state.phase === 'huddle' && window.__runner.state.awaitingCall === 'offense', null, { timeout: 90000 })
  await wait(400)
  console.log('PC', JSON.stringify(await page.evaluate(() => ({ pc: window.__runner.state.sit.playClock, run: window.__runner.state.pcRun, timer: window.__runner.state.timer }))))
  await shot('call')
  await presnap()
  await page.waitForFunction(() => window.__runner.state.sit.playClock < 4.5 || window.__runner.state.phase !== 'presnap', null, { timeout: 60000 })
  console.log('PC2', JSON.stringify(await page.evaluate(() => ({ pc: window.__runner.state.sit.playClock, phase: window.__runner.state.phase }))))
  await shot('red')
}
