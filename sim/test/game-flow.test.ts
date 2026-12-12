// Game flow with a human: who calls plays (D13), the hike, downs, and the coach's fatigue subs.
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, submitCall, type GameState, type PlayerInput } from '../src/index'

function until(s: GameState, cond: () => boolean, inputs: (s: GameState) => Record<number, PlayerInput> = () => ({}), max = 60 * 60): number {
  let n = 0
  while (!cond() && n++ < max) step(s, inputs(s), DT)
  return n
}

describe('game flow', () => {
  it('a human QB calls the offense; the game waits for the call, then for his hike', () => {
    const s = newGame({ seed: 4, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
    until(s, () => s.phase === 'huddle')
    expect(s.awaitingCall).toBe('offense')
    // The game waits (a few seconds pass, still in the huddle).
    for (let i = 0; i < 120; i++) step(s, {}, DT)
    expect(s.phase).toBe('huddle')
    expect(submitCall(s, 'defense', 'cover3')).toBe(false) // not his call on offense
    expect(submitCall(s, 'offense', 'slantFlat', -1)).toBe(true)
    step(s, {}, DT)
    expect(s.phase).toBe('presnap')
    expect(s.play?.call.offense).toBe('slantFlat')
    expect(s.play?.call.mirror).toBe(-1)
    const qb = s.players[s.humanId]
    expect(qb.pos).toBe('QB')
    // No hike: still waiting after 3 s.
    for (let i = 0; i < 180; i++) step(s, { [qb.id]: neutralInput() }, DT)
    expect(s.phase).toBe('presnap')
    step(s, { [qb.id]: { ...neutralInput(), hike: true } }, DT)
    expect(s.phase).toBe('live')
  })

  it('a human receiver never gets the call: the coach calls and the ball is snapped automatically', () => {
    const s = newGame({ seed: 5, human: { team: 0, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
    until(s, () => s.phase === 'live' && s.play?.special === '')
    expect(s.phase).toBe('live')
    expect(s.players[s.humanId].pos).toBe('WR')
  })

  it('a human Mike linebacker calls the defense when his team is on defense', () => {
    const s = newGame({ seed: 6, human: { team: 1, offPos: 'WR', defPos: 'LB' }, quarterSeconds: 300 })
    until(s, () => s.phase === 'huddle')
    expect(s.awaitingCall).toBe('defense')
    expect(submitCall(s, 'defense', 'cover1')).toBe(true)
    step(s, {}, DT)
    expect(s.play?.call.defense).toBe('cover1')
    const me = s.players[s.humanId]
    expect(me.ai.tag).toBe('MIKE')
  })

  it('downs advance and a play always ends (a few plays with a passive human WR)', () => {
    const s = newGame({ seed: 7, human: { team: 0, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
    let plays = 0
    let lastSeq = 0
    // Snaps wait a few seconds for a human (D23) and a 4th down waits for his decision.
    for (let i = 0; i < 60 * 300 && plays < 6; i++) {
      const before = s.phase
      step(s, {}, DT)
      if (before === 'live' && s.phase !== 'live' && s.play?.special === '') plays++
      lastSeq = s.eventSeq
    }
    expect(plays).toBe(6)
    expect(lastSeq).toBeGreaterThan(6)
  })

  it('a gassed human is benched by the coach, and comes back once rested', () => {
    const s = newGame({ seed: 5, human: { team: 0, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
    until(s, () => s.phase === 'live' && s.play?.special === '')
    s.players[s.humanId].stamina = 10
    const me = s.humanId
    until(s, () => s.phase !== 'live')
    expect(s.humans[0]!.benchedOff).toBe(true)
    until(s, () => s.phase === 'presnap' && s.play?.special === '' && s.sit.possession === 0)
    expect(s.players[me].onField).toBe(false)
    expect(s.humanId).toBe(-1)
    // Rest on the sideline until he's back.
    until(s, () => !s.humans[0]!.benchedOff, () => ({}), 60 * 200)
    expect(s.players[me].stamina).toBeGreaterThanOrEqual(70)
  })
})
