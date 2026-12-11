// D46/D50 controls: braking modes, backpedal / shuffle speed, free look turning the hips, click to block.
import { describe, expect, it } from 'vitest'
import { DT } from '../src/constants'
import { makePlayer } from '../src/factory'
import { hypot2 } from '../src/math'
import { applyHumanMovement, facingSpeedMult } from '../src/human'
import { integrate, locomote } from '../src/physics/locomotion'
import { topSpeed } from '../src/ratings'
import { neutralInput, type Player } from '../src/types'

function player(): Player {
  const p = makePlayer(0, 0, 'D', 'CB', 1)
  p.r.speed = 90
  p.r.acceleration = 85
  p.r.agility = 85
  p.x = 26
  p.z = 40
  p.human = true
  return p
}

/** Run with a fixed input for `secs`; returns the top speed reached. */
function run(p: Player, secs: number, inp: ReturnType<typeof neutralInput>): number {
  let top = 0
  for (let t = 0; t < secs; t += DT) {
    applyHumanMovement(p, inp, DT)
    integrate(p, DT, true)
    top = Math.max(top, hypot2(p.vx, p.vz))
  }
  return top
}

describe('D50: backpedal, shuffle and free look', () => {
  it('the speed limit falls off from forward to side to back', () => {
    expect(facingSpeedMult(0, 0)).toBe(1)
    expect(facingSpeedMult(0, 0.5)).toBe(1) // a slight angle is a normal run
    expect(facingSpeedMult(0, Math.PI / 2)).toBeCloseTo(0.7, 5)
    expect(facingSpeedMult(0, Math.PI)).toBeCloseTo(0.62, 5)
  })

  it('a backpedal (looking upfield, moving back) tops out well under a forward sprint', () => {
    const fwd = player()
    const back = player()
    const a = { ...neutralInput(0), moveZ: 1, sprint: true }
    const b = { ...neutralInput(0), moveZ: -1, sprint: true }
    const vf = run(fwd, 3, a)
    const vb = run(back, 3, b)
    expect(vf).toBeGreaterThan(topSpeed(90) * 0.95)
    expect(vb).toBeLessThan(topSpeed(90) * 0.66)
    expect(Math.cos(back.yaw)).toBeGreaterThan(0.9) // still facing upfield
  })

  it('with free look on, the hips come around and he runs full speed while still looking back', () => {
    const p = player()
    const inp = { ...neutralInput(0), moveZ: -1, sprint: true, freeLook: true }
    const v = run(p, 3, inp)
    expect(v).toBeGreaterThan(topSpeed(90) * 0.95)
    expect(Math.cos(p.yaw)).toBeLessThan(-0.9) // body turned to the run
    expect(p.lookYaw).toBe(0) // eyes where he looks
  })
})

describe('D46: deceleration', () => {
  function stopFrom(inp: ReturnType<typeof neutralInput>): { t: number; d: number; stamina: number } {
    const p = player()
    run(p, 3, { ...neutralInput(0), moveZ: 1, sprint: true })
    p.stamina = 100
    const z0 = p.z
    let t = 0
    while (hypot2(p.vx, p.vz) > 0.3 && p.vz > 0 && t < 5) {
      applyHumanMovement(p, inp, DT)
      integrate(p, DT, true)
      t += DT
    }
    return { t, d: p.z - z0, stamina: p.stamina }
  }
  it('letting go coasts, S brakes, Shift+S stops hardest and costs stamina', () => {
    const coast = stopFrom(neutralInput(0))
    const brake = stopFrom({ ...neutralInput(0), moveZ: -1 })
    const hard = stopFrom({ ...neutralInput(0), moveZ: -1, sprint: true })
    expect(coast.t).toBeGreaterThan(1.3)
    expect(brake.t).toBeLessThan(coast.t * 0.75)
    expect(hard.t).toBeLessThan(brake.t * 0.8)
    expect(hard.d).toBeLessThan(brake.d)
    expect(hard.stamina).toBeLessThan(99)
    expect(brake.stamina).toBe(100)
  })
  it('a computer player still brakes rather than coasting', () => {
    const p = player()
    p.human = false
    p.vz = 9
    let t = 0
    while (p.vz > 0.3 && t < 5) {
      locomote(p, 0, 0, false, DT)
      integrate(p, DT, true)
      t += DT
    }
    expect(t).toBeLessThan(1.4)
  })
})

describe('D50: a human blocks when he clicks', () => {
  it('a human lineman does not engage by walking into a man, but does when he clicks', async () => {
    const { newGame, step, submitDecision, startBlocks } = await import('../src/index')
    const s = newGame({ seed: 5, human: { team: 0, offPos: 'G', defPos: 'DT' }, teams: ['PHI', 'DAL'], quarterSeconds: 300 })
    let found = false
    for (let i = 0; i < 60 * 60 * 20 && !found; i++) {
      if (s.decision) submitDecision(s, s.decision.options[0]!.id)
      step(s, {}, DT)
      const me = s.humanId >= 0 ? s.players[s.humanId] : null
      if (s.phase === 'live' && s.play && !s.play.special && me && me.onField && me.team === s.sit.possession && me.engaged < 0) found = true
    }
    expect(found).toBe(true)
    const me = s.players[s.humanId]
    const d = s.players.find((q) => q.onField && q.team !== me.team && q.engaged < 0)!
    for (const q of s.players) if (q.id !== me.id) q.x = -50 // clear the area
    d.x = me.x + Math.sin(me.yaw) * 1.2
    d.z = me.z + Math.cos(me.yaw) * 1.2
    d.y = 0
    d.downT = d.shedT = 0
    me.blockT = 0
    startBlocks(s)
    expect(me.engaged).toBe(-1)
    me.blockT = 0.4
    startBlocks(s)
    expect(me.engaged).toBe(d.id)
  })
})

describe('interceptions', () => {
  it('an interception not returned for a score is a first down for the other team, never a kickoff', async () => {
    const { newGame, step, submitDecision } = await import('../src/index')
    let seen = 0
    for (const seed of [2, 7, 11, 13]) {
      const s = newGame({ seed, human: null, quarterSeconds: 300 })
      for (let i = 0; i < 60 * 60 * 60 && !s.over; i++) {
        if (s.decision) submitDecision(s, s.decision.options[0]!.id)
        const was = s.phase === 'live' && !!s.play?.turnover && !s.play.special
        const poss = s.sit.possession
        const clockLeft = s.sit.clock > 15
        step(s, {}, DT)
        if (was && s.phase !== 'live' && s.play!.result !== 'td' && clockLeft && !s.play!.flags.length) {
          seen++
          expect(s.pending).toBeNull()
          expect(s.sit.possession).toBe(1 - poss)
          expect(s.sit.down).toBe(1)
          expect(Number.isInteger(s.sit.yardLine)).toBe(true)
        }
      }
    }
    expect(seen).toBeGreaterThan(0)
  }, 300000)
})
