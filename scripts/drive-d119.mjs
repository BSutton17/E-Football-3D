// D119: a celebration. Waits for the first scrimmage dead ball, then (dev) makes the human's own player
// the hero of a touchdown celebration: shoots the pick panel, picks dance 2 with the keyboard, and shoots
// the third-person dance as teammates jog over and join. HERO=ai makes a computer teammate the hero
// (the human gets the Join button). DANCE=n forces a dance id to check its pose.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const ai = process.env.HERO === 'ai'
  const force = process.env.DANCE ? Number(process.env.DANCE) : -1
  await page.waitForFunction(({ ai, force }) => {
    const r = window.__runner
    const s = r?.state
    if (!s || !s.play || s.play.special || s.phase !== 'dead' || s.phaseT < 0.5) return false
    const me = s.players[s.humanId]
    if (!me || me.downT > 0) return false
    const hero = ai ? s.players.filter((p) => p.onField && !p.human && p.team === me.team && p.downT <= 0)
      .sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0] : me
    r.replay.pending = ''
    window.__celebrate(hero.id)
    s.celebration.choices = force >= 0 ? [force, 1, 2, 3] : [0, 1, 6, 15]
    if (ai) s.celebration.wait = 1.2
    return true
  }, { ai, force }, { timeout: 240000, polling: 16 })
  await wait(700)
  await shot('pick')
  console.log('AT', await page.evaluate(() => document.elementsFromPoint(100, (innerHeight * 0.8) | 0).map((e) => e.tagName + '.' + e.className).join(' > ')))
  if (!ai) {
    await page.keyboard.press(force >= 0 ? 'Digit1' : 'Digit2')
  }
  await wait(900)
  await shot('dance-1')
  if (ai) {
    await page.keyboard.press('KeyJ')
  }
  await wait(1600)
  await shot('dance-2')
  console.log('CEL', await page.evaluate(() => JSON.stringify(window.__runner.state.celebration)))
  await wait(1500)
  await shot('dance-3')
  await page.waitForFunction(() => !window.__runner.state.celebration, null, { timeout: 15000 })
  await wait(400)
  console.log('AFTER', await page.evaluate(() => JSON.stringify({ phase: window.__runner.state.phase, replaying: window.__runner.replaying })))
  await shot('after')
}
