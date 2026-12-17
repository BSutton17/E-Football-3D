// D130: the defensive call screen (as the Mike): the coach's reason and the other team's drive so far.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const t0 = Date.now()
  while (Date.now() - t0 < 500000) {
    const st = await page.evaluate(() => {
      const s = window.__runner?.state
      if (!s) return 'wait'
      const mine = s.humans[0]?.team
      if (s.phase === 'huddle' && s.awaitingCall === 'offense') window.__call('offense', s.nextCall?.offense ?? 'izSingle')
      const log = s.callLog ?? []
      const n = log.filter((e) => e.team !== mine).length
      const last = log[log.length - 1]
      if (s.phase === 'huddle' && s.awaitingCall === 'defense') {
        if (n >= 2 && last && last.team !== mine && !last.ends) return 'done'
        window.__call('defense', s.nextCall?.defense)
      }
      if (s.phase === 'presnap' && s.sit.possession === mine && s.players[s.humanId]?.ai.tag === 'QB') return 'hike'
      return 'wait'
    })
    if (st === 'done') break
    if (st === 'hike') await page.keyboard.press('Enter')
    await wait(200)
  }
  await wait(500)
  await shot('def-call')
}
