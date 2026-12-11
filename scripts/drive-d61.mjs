// D61: the jam at the line. After a pass snap, put the human corner face to face with a receiver (the
// hint shows), then hold the receiver up (the hand-fight pose).
export async function run(page, { shot, wait }) {
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)))
  for (let n = 0; n < 12; n++) {
    await page.waitForFunction(() => { const s = window.__runner?.state; return s && s.phase === 'live' && !s.play.special && s.time - s.play.snapT > 0.05 }, null, { timeout: 240000 })
    const ok = await page.evaluate(() => {
      const s = window.__runner.state
      if (s.play.isRun || s.sit.possession === s.players[s.humanId].team) return false
      window.__runner.paused = true
      const me = s.players[s.humanId]
      const wr = s.players.filter((p) => p.onField && p.team === s.sit.possession && p.pos === 'WR').sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]
      const d = s.play.dir
      wr.z = s.play.losZ + d * 1.2
      me.x = wr.x + 0.1
      me.z = wr.z + d * 1.1
      me.yaw = me.lookYaw = Math.atan2(wr.x - me.x, wr.z - me.z)
      wr.yaw = Math.atan2(me.x - wr.x, me.z - wr.z)
      me.vx = me.vz = wr.vx = wr.vz = 0
      window.__wr = wr.id
      return true
    })
    if (!ok) {
      await page.waitForFunction(() => window.__runner.state.phase !== 'live', null, { timeout: 60000 })
      continue
    }
    await wait(400)
    await shot('a-jam-hint')
    await page.evaluate(() => { const s = window.__runner.state; const wr = s.players[window.__wr]; wr.jamT = 5; wr.jamFoe = s.humanId; s.players[s.humanId].jamCd = 0.95 })
    await wait(300)
    await shot('b-jammed')
    break
  }
}
