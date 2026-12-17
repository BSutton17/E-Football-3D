// D119: celebrations. After a touchdown or an interception the hero picks a dance (a human: 5 s, the
// computer: 1–3 s), teammates jog over (no teleporting) and join in, and the dead ball waits for it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CELEBRATE, CELEBRATIONS, DANCES, DT, danceOf, neutralInput, newGame, startCelebration, step, type GameState, type PlayerInput } from '../src/index'

function runUntil(s: GameState, c: () => boolean, inp: () => Record<number, PlayerInput> = () => ({}), max = 60 * 60 * 40) {
  for (let n = 0; n < max; n++) {
    if (c()) return true
    step(s, inp(), DT)
  }
  return c()
}

describe('celebrations switched off (D133)', () => {
  it('a touchdown starts no celebration while they are off', () => {
    expect(CELEBRATIONS.on).toBe(false)
    const s = newGame({ seed: 3, human: null, quarterSeconds: 900 })
    expect(runUntil(s, () => s.stats.tds[0] + s.stats.tds[1] > 0 || !!s.celebration)).toBe(true)
    for (let n = 0; n < 60 * 5; n++) step(s, {}, DT)
    expect(s.celebration).toBeFalsy()
  }, 120000)
})

describe('celebrations (D119)', () => {
  beforeAll(() => { CELEBRATIONS.on = true })
  afterAll(() => { CELEBRATIONS.on = false })
  it('a computer touchdown: a dance after 1–3 s, a crew jogs over, then the game goes on', () => {
    const s = newGame({ seed: 3, human: null, quarterSeconds: 900 })
    expect(runUntil(s, () => !!s.celebration)).toBe(true)
    const c = s.celebration!
    expect(c.choices).toHaveLength(4)
    expect(new Set(c.choices).size).toBe(4)
    for (const d of c.choices) expect(d).toBeLessThan(DANCES.length)
    const t0 = s.time
    expect(runUntil(s, () => s.celebration!.dance >= 0)).toBe(true)
    const waited = s.time - t0
    expect(waited).toBeGreaterThan(CELEBRATE.aiPickMin - 0.05)
    expect(waited).toBeLessThan(CELEBRATE.aiPickMax + 1.5) // + getting up, if he went down
    expect(c.choices).toContain(c.dance)
    expect(danceOf(s, c.star)).toBe(c.dance)
    expect(c.crew.length).toBeGreaterThanOrEqual(1)
    expect(c.crew.length).toBeLessThanOrEqual(CELEBRATE.crewMax)
    // They move there a step at a time.
    const prev = new Map(c.crew.map((m) => [m.id, { x: s.players[m.id].x, z: s.players[m.id].z }]))
    let maxStep = 0
    runUntil(s, () => !s.celebration || s.celebration.crew.every((m) => m.at >= 0) && s.celebration.t > 4, () => {
      for (const m of c.crew) {
        const p = s.players[m.id]
        const q = prev.get(m.id)!
        maxStep = Math.max(maxStep, Math.hypot(p.x - q.x, p.z - q.z))
        prev.set(m.id, { x: p.x, z: p.z })
      }
      return {}
    })
    expect(maxStep).toBeLessThan(0.2)
    expect(c.crew.some((m) => m.at > 0)).toBe(true) // someone joined after the start (he jogged over)
    expect(s.phase).toBe('dead')
    expect(runUntil(s, () => !s.celebration)).toBe(true)
    expect(c.t).toBeGreaterThanOrEqual(CELEBRATE.len - DT * 2)
    expect(runUntil(s, () => s.phase !== 'dead', undefined, 60 * 5)).toBe(true)
  }, 120000)

  it('a human hero picks one of his four with the dance input; none picked in 5 s: one at random', () => {
    const s = newGame({ seed: 5, human: { team: 0, offPos: 'WR', defPos: 'LB' }, quarterSeconds: 900 })
    runUntil(s, () => s.players.some((p) => p.human && p.onField))
    const me = s.players.find((p) => p.human && p.onField)!
    s.phase = 'dead'
    s.timer = 2.6
    startCelebration(s, me.id, 'td')
    const c = s.celebration!
    expect(c.wait).toBe(CELEBRATE.humanPick)
    step(s, { [me.id]: { ...neutralInput(), dance: 3 } }, DT)
    expect(c.dance).toBe(c.choices[2])

    const s2 = newGame({ seed: 5, human: { team: 0, offPos: 'WR', defPos: 'LB' }, quarterSeconds: 900 })
    runUntil(s2, () => s2.players.some((p) => p.human && p.onField))
    const me2 = s2.players.find((p) => p.human && p.onField)!
    s2.phase = 'dead'
    startCelebration(s2, me2.id, 'int')
    const t0 = s2.time
    runUntil(s2, () => s2.celebration!.dance >= 0)
    expect(s2.time - t0).toBeGreaterThan(CELEBRATE.humanPick - 0.05)
    expect(s2.celebration!.choices).toContain(s2.celebration!.dance)
    // The hero may skip it once it's going.
    runUntil(s2, () => s2.celebration!.t > CELEBRATE.skipAfter)
    step(s2, { [me2.id]: { ...neutralInput(), hike: true } }, DT)
    expect(s2.celebration).toBeNull()
  })

  it('a human can walk around during the celebration, and a human teammate can join in', () => {
    const s = newGame({ seed: 8, human: { team: 0, offPos: 'WR', defPos: 'LB' }, quarterSeconds: 900 })
    runUntil(s, () => s.players.some((p) => p.human && p.onField))
    const me = s.players.find((p) => p.human && p.onField)!
    const hero = s.players.find((p) => !p.human && p.onField && p.team === me.team)!
    s.phase = 'dead'
    startCelebration(s, hero.id, 'td')
    runUntil(s, () => s.celebration!.dance >= 0)
    const x0 = me.x
    const z0 = me.z
    for (let i = 0; i < 60; i++) step(s, { [me.id]: { ...neutralInput(), moveX: 1 } }, DT)
    expect(Math.hypot(me.x - x0, me.z - z0)).toBeGreaterThan(1)
    step(s, { [me.id]: { ...neutralInput(), dance: 1 } }, DT)
    const m = s.celebration!.crew.find((x) => x.id === me.id)
    expect(m).toBeTruthy()
    runUntil(s, () => !s.celebration || m!.at >= 0, () => ({ [me.id]: neutralInput() }), 60 * 5)
    expect(m!.at).toBeGreaterThanOrEqual(0)
  })
})
