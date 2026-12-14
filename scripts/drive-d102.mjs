// D102: play a game as a receiver, force a jet sweep, and shoot pre-snap and the run (3 in 4 it's you in
// jet motion). Logs who ran it.
export async function run(page, { name, shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  // Get the ball to our offense's huddle and swap in the jet sweep.
  // Between plays the next call is made; swap in the jet sweep until our offense lines up in it.
  await page.waitForFunction(() => {
    const s = window.__runner?.state
    if (!s) return false
    if (s.phase === 'presnap' && s.play?.call.offense === 'jetSweep') return true
    if (s.phase !== 'live' && s.phase !== 'presnap' && s.nextCall && s.sit.possession === 0) s.nextCall.offense = 'jetSweep'
    return false
  }, null, { timeout: 240000, polling: 30 })
  await wait(900)
  const who = await page.evaluate(() => {
    const s = window.__runner.state
    const m = s.players[s.play.motion.id]
    return { human: m.human, tag: m.ai.tag, call: s.play.call.offense }
  })
  console.log(name, JSON.stringify(who))
  await shot('presnap')
  await page.waitForFunction(() => window.__runner?.state.phase === 'live', null, { timeout: 60000 })
  await wait(700)
  await shot('live')
}
