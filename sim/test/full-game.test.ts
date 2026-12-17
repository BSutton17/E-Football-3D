// M4 acceptance: a whole game, computer vs computer, from the opening kickoff to the final whistle, with
// believable totals (both teams score, there are punts, field goals get tried).
import { describe, expect, it } from 'vitest'
import { DT, newGame, step, type GameState } from '../src/index'

function playGame(seed: number): { s: GameState; kicks: Record<string, number>; snaps: number } {
  const s = newGame({ seed, human: null, quarterSeconds: 300 })
  s.strict = true
  const kicks: Record<string, number> = {}
  let snaps = 0
  for (let i = 0; i < 60 * 60 * 90 && !s.over; i++) {
    const before = s.phase
    step(s, {}, DT)
    if (before === 'live' && s.phase !== 'live' && s.play) {
      if (s.play.special && s.play.special !== 'two') {
        const k = `${s.play.special}:${s.play.kickOutcome || s.play.result}`
        kicks[k] = (kicks[k] ?? 0) + 1
      } else snaps++
    }
  }
  return { s, kicks, snaps }
}

describe('a full game, computer vs computer', () => {
  const games = [1, 2, 3, 4, 5, 6].map((seed) => ({ seed, ...playGame(seed) }))

  it('every game reaches the final whistle', () => {
    for (const g of games) {
      if (process.env.LAB) {
        const st = g.s.stats
        console.log(
          `seed ${g.seed}: ${g.s.sit.score.join('-')} q${g.s.sit.quarter} snaps ${g.snaps}`,
          `pass ${st.passComp.join('/')}  passYds ${st.passYds.join('/')} rush ${st.rushYds.join('/')} on ${st.rushAtt.join('/')}`,
          `pen ${st.penalties.join("/")} FG ${st.fgMade.join('/')} of ${st.fgAtt.join('/')} punts ${st.punts.join('/')} 1st ${st.firstDowns.join('/')}`,
          JSON.stringify(g.kicks),
        )
      }
      expect(g.s.over).toBe(true)
      // 5-minute quarters with a runoff: roughly 80–200 snaps a game.
      expect(g.snaps).toBeGreaterThan(60)
      expect(g.snaps).toBeLessThan(220)
    }
  })

  it('both teams score in most games, and there are punts and field goal tries', () => {
    const bothScore = games.filter((g) => g.s.sit.score[0] > 0 && g.s.sit.score[1] > 0).length
    expect(bothScore).toBeGreaterThanOrEqual(4)
    const punts = games.reduce((a, g) => a + g.s.stats.punts[0] + g.s.stats.punts[1], 0)
    expect(punts).toBeGreaterThan(4)
    const withFg = games.filter((g) => g.s.stats.fgAtt[0] + g.s.stats.fgAtt[1] > 0).length
    expect(withFg).toBeGreaterThanOrEqual(3)
  })

  it('kickoffs are played: returns happen and the scores are made of real points', () => {
    const returns = games.reduce((a, g) => a + Object.entries(g.kicks).filter(([k]) => k.startsWith('kickoff:') && !k.endsWith('touchback')).reduce((x, [, v]) => x + v, 0), 0)
    expect(returns).toBeGreaterThan(5)
    for (const g of games) for (const sc of g.s.sit.score) expect(sc).toBeLessThan(80)
  })
})
