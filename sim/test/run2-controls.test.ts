// Run 2 (D23): the defense's snap timing and Ready countdown, presnap movement, click-to-throw with the
// power bar, contact tackles, and the human's 4th-down and penalty decisions.
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, submitCall, submitDecision, type GameState, type PlayerInput } from '../src/index'

function until(s: GameState, cond: () => boolean, inp: () => Record<number, PlayerInput> = () => ({}), max = 60 * 120): boolean {
  for (let n = 0; n < max; n++) {
    if (cond()) return true
    step(s, inp(), DT)
  }
  return cond()
}

/** A game where the human defends first, stopped at the first scrimmage presnap. */
function defensePresnap(seed: number): GameState {
  const s = newGame({ seed, human: { team: 1, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
  s.firstPossession = 0
  until(s, () => s.phase === 'presnap' && s.play?.special === '' && s.sit.possession === 0)
  return s
}

describe('run 2 controls and decisions', () => {
  it('with a human on defense the computer waits 6–14 s to snap; Ready snaps it at once (no countdown)', () => {
    for (const seed of [1, 2, 3]) {
      const s = defensePresnap(seed)
      expect(s.timer).toBeGreaterThanOrEqual(5.9)
      expect(s.timer).toBeLessThanOrEqual(14.1)
      const me = s.players[s.humanId]
      step(s, { [me.id]: { ...neutralInput(me.lookYaw), hike: true } }, DT)
      expect(s.readyCountdown).toBe(true)
      let n = 0
      // (D96: on a motion play, Ready starts the motion at once and the snap comes when it's done.)
      while (s.phase === 'presnap' && !(s.play?.motion && s.play.motion.t >= 0) && n++ < 400) step(s, { [me.id]: neutralInput(me.lookYaw) }, DT)
      expect(n / 60).toBeLessThan(0.5)
    }
  })

  it('a human defender can move before the snap but not into the neutral zone', () => {
    const s = defensePresnap(4)
    const me = s.players[s.humanId]
    const x0 = me.x
    const losZ = s.play!.losZ
    const dir = s.play!.dir
    // Sideways, then straight at the line for 4 s.
    until(s, () => false, () => ({ [me.id]: { ...neutralInput(me.lookYaw), moveX: 1 } }), 60)
    expect(Math.abs(me.x - x0)).toBeGreaterThan(1)
    for (let i = 0; i < 240 && s.phase === 'presnap'; i++) step(s, { [me.id]: { ...neutralInput(me.lookYaw), moveZ: -dir } }, DT)
    expect((me.z - losZ) * dir).toBeGreaterThan(0.5)
  })

  it('a human defender can sprint before the snap (D67), and it costs stamina', () => {
    const s = defensePresnap(4)
    const me = s.players[s.humanId]
    const dir = s.play!.dir
    // Back away from the line: walking tops out near 3.2 yd/s, a sprint goes well past it.
    let walk = 0
    for (let i = 0; i < 60 && s.phase === 'presnap'; i++) {
      step(s, { [me.id]: { ...neutralInput(me.lookYaw), moveZ: dir } }, DT)
      walk = Math.max(walk, Math.hypot(me.vx, me.vz))
    }
    expect(walk).toBeLessThan(3.4)
    const st0 = me.stamina
    let run = 0
    for (let i = 0; i < 90 && s.phase === 'presnap'; i++) {
      step(s, { [me.id]: { ...neutralInput(me.lookYaw), moveZ: dir, sprint: true } }, DT)
      run = Math.max(run, Math.hypot(me.vx, me.vz))
    }
    expect(run).toBeGreaterThan(5.5)
    expect(me.stamina).toBeLessThan(st0)
  })

  it('a human QB throws with a click, harder with more power on the bar', () => {
    const speeds: number[] = []
    for (const power of [0.3, 1]) {
      const s = newGame({ seed: 8, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
      s.firstPossession = 0
      until(s, () => s.phase === 'huddle' && s.awaitingCall === 'offense')
      expect(submitCall(s, 'offense', 'fourVerts')).toBe(true)
      until(s, () => s.phase === 'presnap')
      const qb = s.players[s.humanId]
      step(s, { [qb.id]: { ...neutralInput(qb.lookYaw), hike: true } }, DT)
      until(s, () => s.ball.state === 'held' && s.ball.carrier === qb.id, () => ({ [qb.id]: neutralInput(qb.lookYaw) }), 120)
      for (let i = 0; i < 40; i++) step(s, { [qb.id]: { ...neutralInput(qb.lookYaw), power } }, DT)
      step(s, { [qb.id]: { ...neutralInput(qb.lookYaw), lookPitch: 0.3, power, click: true } }, DT)
      expect(s.ball.state).toBe('air')
      speeds.push(Math.hypot(s.ball.vx, s.ball.vy, s.ball.vz))
    }
    expect(speeds[1]).toBeGreaterThan(speeds[0] * 1.5)
  })

  it('the human decides 4th down: the game waits, and his answer is used', () => {
    const s = newGame({ seed: 9, human: { team: 0, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
    s.firstPossession = 0
    until(s, () => s.phase === 'dead' && s.sit.possession === 0 && s.pending === null)
    s.sit.down = 4
    s.sit.distance = 6
    s.sit.yardLine = 30
    until(s, () => s.decision !== null, () => ({}), 60 * 10)
    expect(s.decision?.kind).toBe('fourth')
    const clock = s.sit.clock
    for (let i = 0; i < 300; i++) step(s, {}, DT)
    expect(s.decision).not.toBeNull()
    expect(s.sit.clock).toBe(clock)
    expect(submitDecision(s, 'punt')).toBe(true)
    expect(s.play?.special).toBe('punt')
  })

  it('when nobody answers, the coach decides after the timer', () => {
    const s = newGame({ seed: 10, human: { team: 0, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
    s.firstPossession = 0
    until(s, () => s.phase === 'dead' && s.sit.possession === 0 && s.pending === null)
    s.sit.down = 4
    s.sit.distance = 12
    s.sit.yardLine = 20
    until(s, () => s.decision !== null, () => ({}), 60 * 10)
    until(s, () => s.decision === null, () => ({}), 60 * 25)
    expect(s.play?.special).toBe('punt')
  })
})

describe('special teams (D23)', () => {
  it('the return team blocks on kickoffs (blocks happen once the ball is kicked)', () => {
    let blocks = 0
    for (const seed of [1, 2, 3]) {
      const s = newGame({ seed, human: null, quarterSeconds: 300 })
      // The opening kickoff.
      for (let i = 0; i < 60 * 20 && !(s.phase === 'dead' && s.play?.special === 'kickoff' && s.play.result); i++) {
        step(s, {}, DT)
        if (s.phase === 'live' && s.play?.special === 'kickoff' && s.play.kickT >= 0) {
          for (const p of s.players) if (p.onField && p.engaged >= 0 && p.team !== s.sit.possession) blocks++
        }
      }
    }
    expect(blocks).toBeGreaterThan(30)
  })

  it('the human is the returner when receiving and a gunner / cover man when kicking', () => {
    const s = newGame({ seed: 12, human: { team: 0, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
    until(s, () => s.phase === 'presnap' && s.play?.special === 'kickoff')
    const me = s.players[s.humanId]
    expect(me).toBeDefined()
    expect(me.human).toBe(true)
    const receiving = s.humans[0]!.team !== s.sit.possession
    expect(me.ai.tag).toBe(receiving ? 'RET' : 'COV3')
  })

  it('a returner who stands still never leaves a kickoff lying there: every opening kickoff ends', () => {
    for (const seed of [3, 5, 7, 9, 11]) {
      for (const offPos of ['QB', 'WR'] as const) {
        const s = newGame({ seed, human: { team: 0, offPos, defPos: 'LB' }, quarterSeconds: 300 })
        until(s, () => s.phase === 'live' && s.play?.special === 'kickoff')
        const ended = until(s, () => s.phase !== 'live', () => ({}), 60 * 25)
        expect(ended, `seed ${seed} ${offPos}`).toBe(true)
      }
    }
  })
})

describe('human timeout (D32)', () => {
  it('between plays it stops the clock and gives back the runoff; during a play it waits for the whistle', async () => {
    const { newGame, step, callTimeout, DT } = await import('../src/index')
    const s = newGame({ seed: 8, human: { team: 0, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 600 })
    // Play until the first scrimmage play ends with the clock running.
    let guard = 0
    while (!(s.phase === 'dead' && s.lastRunoff > 0) && guard++ < 60 * 600) step(s, {}, DT)
    expect(s.lastRunoff).toBeGreaterThan(0)
    const clock = s.sit.clock
    const runoff = s.lastRunoff
    const team = s.humans[0]!.team
    const before = s.timeouts[team]
    expect(callTimeout(s, team)).toBe(true)
    expect(s.timeouts[team]).toBe(before - 1)
    expect(s.sit.clock).toBeCloseTo(clock + runoff, 5)
    expect(s.clockRuns).toBe(false)
    // During a live play: queued, then taken at the whistle.
    guard = 0
    while (!(s.phase === 'live' && s.play?.special === '') && guard++ < 60 * 600) step(s, {}, DT)
    expect(callTimeout(s, team)).toBe(true)
    expect(s.queuedTimeout).toBe(team)
    guard = 0
    while (s.phase === 'live' && guard++ < 60 * 60) step(s, {}, DT)
    expect(s.queuedTimeout).toBe(-1)
    expect(s.lastRunoff).toBe(0)
  })
})
