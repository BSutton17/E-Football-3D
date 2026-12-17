// D113: the QB claps on the snap and on a fake (hard) count, human or computer; the computer QB fakes
// the count now and then while a human defender is reading.
import { describe, expect, it } from 'vitest'
import { DT, GESTURE, neutralInput, newGame, step, submitCall, type GameState } from '../src/index'

function until(s: GameState, cond: () => boolean, max = 60 * 120): boolean {
  for (let n = 0; n < max; n++) {
    if (cond()) return true
    step(s, {}, DT)
  }
  return cond()
}
const qbOf = (s: GameState) => s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB')!

describe('QB clap (D113)', () => {
  it('the human QB claps on a hard count and on the snap', () => {
    const s = newGame({ seed: 4, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
    s.firstPossession = 0
    until(s, () => s.phase === 'huddle' && s.awaitingCall === 'offense' && s.sit.possession === 0)
    submitCall(s, 'offense', 'slantFlat', 1)
    until(s, () => s.phase === 'presnap')
    const qb = qbOf(s)
    step(s, { [qb.id]: { ...neutralInput(0), hardCount: true } }, DT)
    if (s.phase === 'presnap' && (s.play?.hardCounts ?? 0) > 0) {
      expect(qbOf(s).ai.gest).toBe(GESTURE.clap)
      // It fades.
      for (let i = 0; i < 60; i++) step(s, {}, DT)
      expect(qbOf(s).ai.gest).toBe(0)
    }
    while (s.phase === 'presnap') step(s, { [qb.id]: { ...neutralInput(0), hike: true } }, DT)
    expect(s.phase).toBe('live')
    expect(qbOf(s).ai.gest).toBe(GESTURE.clap)
  })

  it('the computer QB claps on the snap and sometimes fakes the count before it', () => {
    let plays = 0
    let fakes = 0
    let claps = 0
    for (let seed = 1; seed <= 12; seed++) {
      // The human defends first: the computer offense waits 6–14 s before the snap.
      const s = newGame({ seed, human: { team: 1, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
      s.firstPossession = 0
      for (let k = 0; k < 3; k++) {
        if (!until(s, () => s.phase === 'presnap' && s.play?.special === '' && s.sit.possession === 0)) break
        let faked = false
        while (s.phase === 'presnap') {
          step(s, {}, DT)
          if (s.phase === 'presnap' && (s.play?.hardCounts ?? 0) > 0 && qbOf(s).ai.gest === GESTURE.clap) faked = true
        }
        if (s.phase === 'live') {
          plays++
          if (qbOf(s).ai.gest === GESTURE.clap) claps++
          if (faked) fakes++
        }
        until(s, () => s.phase !== 'live')
      }
    }
    expect(plays).toBeGreaterThan(15)
    expect(claps).toBe(plays)
    // About a third of the plays (more on short yardage).
    expect(fakes / plays).toBeGreaterThan(0.1)
    expect(fakes / plays).toBeLessThan(0.6)
  })
})
