// D106: force 4th & 1 for a human QB, then 1st & goal at the 1 against him on defense (MLB); shoot the
// calls offered each time. Dev only: it rewrites the situation in the huddle and calls again (__recall).
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  const force = async (side, sit) => {
    await page.waitForFunction(({ side, sit }) => {
      const s = window.__runner?.state
      if (!s || s.phase !== 'huddle') return false
      if (sit.possession !== undefined && s.sit.possession !== sit.possession) {
        // Hand the ball over in the huddle: the next setup reads possession.
        s.sit.possession = sit.possession
      }
      Object.assign(s.sit, sit)
      window.__recall()
      return s.awaitingCall === side
    }, { side, sit }, { timeout: 240000, polling: 100 })
  }
  const log = (tag) => page.evaluate(() => { const s = window.__runner.state; return JSON.stringify({ sit: [s.sit.down, s.sit.distance, s.sit.yardLine, s.sit.possession], offers: s.offers }) }).then((t) => console.log(tag, t))
  await force('offense', { down: 4, distance: 1, yardLine: 55 })
  await wait(900)
  await log('OFF')
  await shot('fourth-and-1-offense')
  await force('defense', { down: 1, distance: 1, yardLine: 99, possession: 1 })
  await wait(900)
  await log('DEF')
  await shot('goal-defense')
}
