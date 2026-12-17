// D114: new motion plays. As the QB, call PLAY (default zipSnag) and shoot the pre-snap art (the blue
// motion arrow), then hike (which starts the motion) and shoot him moving.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const id = process.env.PLAY ?? 'zipSnag'
  await page.waitForFunction((id) => {
    const s = window.__runner?.state
    if (!s) return false
    if (s.phase === 'huddle' && s.awaitingCall === 'offense') window.__call('offense', id)
    const me = s.players[s.humanId]
    return s.phase === 'presnap' && !s.play?.special && me?.ai.tag === 'QB' && s.play?.motion
  }, id, { timeout: 240000, polling: 100 })
  await wait(1200)
  await shot(id + '-presnap')
  await page.keyboard.press('Enter')
  await wait(500)
  await shot(id + '-motion')
}
