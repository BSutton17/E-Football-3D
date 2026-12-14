// D104: force plays and shoot the pre-snap radar art: HB Motion Wheel (wheel blue the whole way), Smash
// (newly gets a red primary), and an E-Football-Two wheel play.
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  for (const id of (process.env.PLAYS ?? 'hbMotionWheel,smash,a_levels_out').split(',')) {
    await page.waitForFunction((id) => {
      const s = window.__runner?.state
      if (!s) return false
      if (s.phase === 'presnap' && s.play?.call.offense === id) return true
      if (s.phase !== 'live' && s.phase !== 'presnap' && s.nextCall && s.sit.possession === 0) s.nextCall.offense = id
      return false
    }, id, { timeout: 240000, polling: 30 })
    await wait(700)
    await shot(id)
    await page.waitForFunction(() => window.__runner?.state.phase !== 'presnap', null, { timeout: 120000 })
  }
}
