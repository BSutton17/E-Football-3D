// With a human receiver the coach leans to the pass and never calls a third straight run outside the
// red zone (user request, D59).
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, submitDecision, PLAY_BY_ID } from '../src/index'

describe('play calling with a human receiver', () => {
  it('no three runs in a row outside the red zone, and more passes than the plain coach', { timeout: 240000 }, () => {
    let runs = 0
    let total = 0
    for (const seed of [1, 2]) {
      const s = newGame({ seed, human: { team: 0, offPos: 'WR', defPos: 'CB' }, teams: ['PHI', 'DAL'], quarterSeconds: 240 })
      let streak = 0
      let lastPlay: unknown = null
      for (let i = 0; i < 60 * 60 * 60 && s.phase !== 'over'; i++) {
        if (s.decision) submitDecision(s, s.decision.options[0]!.id)
        const me = s.players[s.humanId]
        step(s, me ? { [me.id]: neutralInput(me.lookYaw) } : {}, DT)
        const play = s.play
        // A kneel-down is the clock plan running out a half, not a play call (D97).
        if (s.phase === 'live' && play && play !== lastPlay && !play.special && s.sit.possession === 0 && play.call.offense !== 'kneel') {
          lastPlay = play
          const run = PLAY_BY_ID[play.call.offense]?.kind === 'run'
          total++
          if (run) runs++
          streak = run ? streak + 1 : 0
          if (s.sit.yardLine < 80) expect(streak, `3rd straight run at the ${s.sit.yardLine}`).toBeLessThan(3)
          else streak = Math.min(streak, 2)
        }
      }
    }
    expect(total).toBeGreaterThan(30)
    expect(runs / total).toBeLessThan(0.45)
  })
})
