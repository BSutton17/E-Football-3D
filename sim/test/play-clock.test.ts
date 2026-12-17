// D129: the play clock. 40 s from the whistle (25 after an administrative stoppage, starting at the
// line-up); the human QB's delay of game at 0; the call screen closes in time to snap; the computer QB
// snaps within it.
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, submitCall, PLAY_CLOCK, type GameState } from '../src/index'

function until(s: GameState, c: () => boolean, inp: () => Record<number, ReturnType<typeof neutralInput>> = () => ({}), max = 60 * 120) {
  for (let n = 0; n < max; n++) {
    if (c()) return true
    step(s, inp(), DT)
  }
  return c()
}

describe('play clock (D129)', () => {
  it('runs from 40 after an ordinary play and bounds the call screen', () => {
    let seen = 0
    for (const seed of [1, 2, 3, 4]) {
      const s = newGame({ seed, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 900 })
      s.firstPossession = 0
      for (let play = 0; play < 5; play++) {
        if (!until(s, () => s.phase === 'huddle' && s.awaitingCall === 'offense' && s.sit.possession === 0)) break
        if (s.pcRun) {
          // The call has to be in with about 18 left on the play clock.
          expect(s.sit.playClock).toBeLessThanOrEqual(PLAY_CLOCK.full)
          expect(s.timer).toBeLessThanOrEqual(Math.max(PLAY_CLOCK.callMin, s.sit.playClock - PLAY_CLOCK.coachCalls) + 1e-6)
          seen++
        }
        submitCall(s, 'offense', 'izSingle', 1)
        until(s, () => s.phase === 'presnap')
        expect(s.pcRun).toBe(true)
        step(s, { [s.humanId]: { ...neutralInput(0), hike: true } }, DT)
        until(s, () => s.phase !== 'live' && s.phase !== 'presnap', () => ({ [s.humanId]: neutralInput(0) }))
      }
    }
    expect(seen).toBeGreaterThan(3)
  }, 120000)

  it('a human QB who never snaps gets delay of game when it hits 0, then the snap comes on its own', () => {
    const s = newGame({ seed: 7, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 900 })
    s.firstPossession = 0
    expect(until(s, () => s.phase === 'huddle' && s.awaitingCall === 'offense' && s.sit.possession === 0)).toBe(true)
    submitCall(s, 'offense', 'izSingle', 1)
    until(s, () => s.phase === 'presnap')
    const yl = s.sit.yardLine
    let flagged = false
    const ok = until(s, () => {
      flagged ||= s.events.some((e) => e.kind === 'penalty' && /Delay of game/i.test(e.text))
      return s.phase === 'live'
    }, () => ({ [s.humanId]: neutralInput(0) }), 60 * 90)
    expect(ok).toBe(true)
    expect(flagged).toBe(true)
    expect(s.sit.yardLine).toBe(yl - 5)
  }, 60000)

  it('the computer offense snaps before the play clock runs out, with a human on defense', () => {
    let snaps = 0
    for (const seed of [11, 12, 13]) {
      const s = newGame({ seed, human: { team: 1, offPos: 'QB', defPos: 'CB' }, quarterSeconds: 900 })
      let last = 99
      for (let n = 0; n < 60 * 400 && snaps < 12; n++) {
        if (s.phase === 'huddle' && s.awaitingCall === 'defense') submitCall(s, 'defense', s.offers.defense[0], 1)
        if (s.phase === 'huddle' && s.awaitingCall === 'offense') submitCall(s, 'offense', 'izSingle', 1)
        const was = s.phase
        const pc = s.sit.playClock
        const comp = s.sit.possession === 0 && !s.play?.special
        step(s, { [s.humanId]: neutralInput(0) }, DT)
        if (was === 'presnap' && s.phase === 'live' && comp) {
          last = pc
          expect(last).toBeGreaterThan(0)
          snaps++
        }
        // The human's own offense: snap right away.
        if (s.phase === 'presnap' && s.sit.possession === 1) step(s, { [s.humanId]: { ...neutralInput(0), hike: true } }, DT)
      }
    }
    expect(snaps).toBeGreaterThan(3)
  }, 120000)
})
