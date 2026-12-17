// D82: several humans in one game (online). Each seat drives its own players; two human receivers line
// up at X and Z; humans across from each other are man to man when the call is man (D86); the computer QB favors that
// matchup; Ready waits for every human; both teams' callers call.
import { describe, expect, it } from 'vitest'
import { DT, HUMAN_EDGE, awaits, callingSide, humanEdge, newGame, neutralInput, step, submitCall, type GameState, type PlayerInput } from '../src/index'

function game(): GameState {
  return newGame({
    seed: 11,
    quarterSeconds: 300,
    teams: ['BUF', 'KC'],
    humans: [
      { seat: 0, name: 'Ann', team: 0, offPos: 'WR', defPos: 'CB' },
      { seat: 1, name: 'Bo', team: 0, offPos: 'WR', defPos: 'S' },
      { seat: 2, name: 'Cy', team: 1, offPos: 'QB', defPos: 'CB' },
      { seat: 3, name: 'Di', team: 1, offPos: 'RB', defPos: 'LB' },
    ],
  })
}

/** Neutral inputs for every human on the field (plus `extra` for some), keyed by player id. */
function inputsFor(s: GameState, extra: (id: number) => Partial<PlayerInput> = () => ({})) {
  const out: Record<number, PlayerInput> = {}
  for (const h of s.humans) if (h.pid >= 0) out[h.pid] = { ...neutralInput(s.players[h.pid].lookYaw), ...extra(h.pid) }
  return out
}

function until(s: GameState, done: () => boolean, inp: () => Record<number, PlayerInput> = () => inputsFor(s), max = 60 * 120) {
  for (let i = 0; i < max && !done(); i++) step(s, inp(), DT)
  return done()
}

describe('several humans', () => {
  it('each seat gets its own players; two human receivers are WR1 and WR2', () => {
    const s = game()
    expect(s.humans.map((h) => h.seat)).toEqual([0, 1, 2, 3])
    const mine = (seat: number) => s.players.filter((p) => p.human && p.seat === seat)
    for (const seat of [0, 1, 2, 3]) expect(mine(seat)).toHaveLength(2)
    const ids = s.players.filter((p) => p.human).map((p) => p.id)
    expect(new Set(ids).size).toBe(8)
    // Only one caller per team per side: the QB calls team 1's offense, the first LB its defense.
    expect(s.humans.find((h) => h.seat === 2)!.callsOffense).toBe(true)
    expect(s.humans.find((h) => h.seat === 3)!.callsDefense).toBe(true)
    // Team 0 receives the opening kickoff, then is on offense: both human WRs line up at X and Z.
    expect(until(s, () => s.phase === 'presnap' && s.play?.special === '' && s.sit.possession === 0)).toBe(true)
    const a = s.players[s.humans[0].pid]
    const b = s.players[s.humans[1].pid]
    // WR1 and WR2 of whatever the formation is: the first two receiver spots it has (X and Z in most,
    // X and the slot in a bunch, D109 found one).
    const order = ['X', 'Z', 'SL', 'S3']
    const spots = s.players.filter((p) => p.onField && p.team === 0 && order.includes(p.ai.tag)).map((p) => p.ai.tag).sort((x, y) => order.indexOf(x) - order.indexOf(y))
    expect([a.ai.tag, b.ai.tag].sort()).toEqual(spots.slice(0, 2).sort())
  })

  // D86: only when the call has him in man; a zone call keeps him in his zone.
  for (const [call, man] of [['cover1', true], ['cover3', false]] as const) {
    it(`a human corner on a ${call} call is ${man ? 'in man on the human receiver' : 'left in his zone'}`, () => {
      const s = game()
      let checked = 0
      for (let i = 0; i < 60 * 60 * 6 && checked < 6; i++) {
        if (s.phase === 'huddle' && s.nextCall) s.nextCall.defense = call
        const was = s.phase
        step(s, inputsFor(s, () => ({ hike: s.phase === 'presnap' })), DT)
        if (was === 'huddle' && s.phase === 'presnap' && s.play?.special === '' && s.play.call.defense === call) {
          const def = s.players.filter((p) => p.human && p.onField && p.team !== s.sit.possession && p.pos === 'CB')
          const off = s.players.filter((p) => p.human && p.onField && p.team === s.sit.possession && p.pos === 'WR')
          if (!def.length || !off.length) continue
          for (const d of def) {
            if (man) {
              expect(d.ai.role).toBe('man')
              expect(off.map((o) => o.id)).toContain(d.ai.target)
              expect(humanEdge(s, s.players[d.ai.target])).toBe(HUMAN_EDGE.headToHead)
            } else {
              expect(d.ai.role).not.toBe('man')
              // No head-to-head bonus on a zone call (a human defender nearby still draws the QB, D94).
              for (const o of off) expect(humanEdge(s, o)).toBeLessThan(HUMAN_EDGE.headToHead)
            }
          }
          checked++
        }
      }
      expect(checked).toBeGreaterThan(0)
    })
  }

  it('Ready starts the snap countdown only once every human on the field has pressed it', () => {
    const s = game()
    // Team 0 on offense with two human WRs (no human QB on that offense): both must press.
    expect(until(s, () => s.phase === 'presnap' && s.play?.special === '' && s.sit.possession === 0)).toBe(true)
    const onField = s.players.filter((p) => p.human && p.onField)
    expect(onField.length).toBeGreaterThan(1)
    const first = onField[0].id
    step(s, inputsFor(s, (id) => ({ hike: id === first })), DT)
    expect(s.readyCountdown).toBe(false)
    step(s, inputsFor(s, () => ({ hike: true })), DT)
    expect(s.readyCountdown).toBe(true)
  })

  it('with a calling human on each team, both calls are awaited and each seat calls its own side', () => {
    const s = game()
    // Team 1 has the QB (seat 2) and the LB (seat 3). The first huddle with team 1 on offense: seat 2
    // calls the offense; team 0 has no LB human, so the coach calls its defense.
    expect(until(s, () => s.phase === 'huddle' && s.sit.possession === 1 && !!s.awaitingCall, () => inputsFor(s, () => ({ hike: s.phase === 'presnap' })), 60 * 60 * 10)).toBe(true)
    expect(s.awaitingCall).toBe('offense')
    expect(callingSide(s, 2)).toBe('offense')
    expect(callingSide(s, 3)).toBe('')
    expect(callingSide(s, 0)).toBe('')
    expect(submitCall(s, 'offense', s.offers.offense[0])).toBe(true)
    expect(awaits(s, 'offense')).toBe(false)
  })

  it('both teams with a caller: offense and defense both wait, and one call leaves the other open', () => {
    const s = newGame({
      seed: 3,
      quarterSeconds: 300,
      humans: [
        { seat: 0, team: 0, offPos: 'QB', defPos: 'LB' },
        { seat: 1, team: 1, offPos: 'QB', defPos: 'LB' },
      ],
    })
    expect(until(s, () => s.phase === 'huddle' && !!s.awaitingCall, () => inputsFor(s, () => ({ hike: s.phase === 'presnap' })), 60 * 60)).toBe(true)
    expect(s.awaitingCall).toBe('both')
    const off = s.sit.possession === 0 ? 0 : 1
    expect(callingSide(s, off)).toBe('offense')
    expect(callingSide(s, 1 - off)).toBe('defense')
    expect(submitCall(s, 'defense', s.offers.defense[0])).toBe(true)
    expect(s.awaitingCall).toBe('offense')
    expect(submitCall(s, 'offense', s.offers.offense[0])).toBe(true)
    expect(s.awaitingCall).toBe('')
  })

  it('a four-human game plays on without errors', () => {
    const s = game()
    s.strict = true
    let plays = 0
    for (let i = 0; i < 60 * 60 * 8; i++) {
      const was = s.phase
      step(s, inputsFor(s, () => ({ hike: s.phase === 'presnap', moveZ: 0.5 })), DT)
      if (was === 'live' && s.phase !== 'live') plays++
    }
    expect(plays).toBeGreaterThan(10)
  })
})
