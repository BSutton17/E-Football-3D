import { describe, expect, it } from 'vitest'
import { DT } from '../src/constants'
import { makePlayer } from '../src/factory'
import { hypot2 } from '../src/math'
import { JOG_FRACTION, locomote, integrate, startJuke, startSpin, tickMoves, tickStamina } from '../src/physics/locomotion'
import { topSpeed } from '../src/ratings'
import type { Player } from '../src/types'

function runner(speed: number, accel = 80, agility = 80): Player {
  const p = makePlayer(0, 0, 'O', 'WR', 1)
  p.r.speed = speed
  p.r.acceleration = accel
  p.r.agility = agility
  p.x = 26
  p.z = 20
  return p
}

/** Sprint straight up the field for `secs`; returns time to cover 10 and 40 yards and the final speed. */
function sprint(p: Player, secs: number) {
  let t = 0
  let t10 = -1
  let t40 = -1
  const z0 = p.z
  while (t < secs) {
    tickMoves(p, DT)
    p.sprinting = true
    locomote(p, 0, 99, true, DT)
    integrate(p, DT, true)
    tickStamina(p, DT)
    t += DT
    if (t10 < 0 && p.z - z0 >= 10) t10 = t
    if (t40 < 0 && p.z - z0 >= 40) t40 = t
  }
  return { t10, t40, speed: hypot2(p.vx, p.vz) }
}

describe('locomotion', () => {
  it('reaches the top speed its rating gives (within 3%)', () => {
    for (const rating of [40, 70, 99]) {
      const p = runner(rating)
      const { speed } = sprint(p, 5)
      expect(speed).toBeGreaterThan(topSpeed(rating) * 0.97)
      expect(speed).toBeLessThanOrEqual(topSpeed(rating) + 1e-6)
    }
  })

  it('a 99-speed player never exceeds 9.5 yd/s', () => {
    const p = runner(99, 99)
    expect(sprint(p, 6).speed).toBeLessThanOrEqual(9.5 + 1e-9)
  })

  it('10-yard split and 40 time are in a sensible range', () => {
    const fast = sprint(runner(95, 95), 6)
    expect(fast.t10).toBeGreaterThan(1.4)
    expect(fast.t10).toBeLessThan(1.9)
    expect(fast.t40).toBeGreaterThan(4.2)
    expect(fast.t40).toBeLessThan(5.2)
    const lineman = sprint(runner(55, 40), 8)
    expect(lineman.t10).toBeGreaterThan(fast.t10)
    expect(lineman.t40).toBeGreaterThan(5.4)
  })

  it('jogging is slower than sprinting', () => {
    const p = runner(90)
    for (let i = 0; i < 300; i++) {
      locomote(p, 0, 99, false, DT)
      integrate(p, DT, true)
    }
    expect(hypot2(p.vx, p.vz)).toBeCloseTo(topSpeed(90) * JOG_FRACTION, 1)
  })

  it('a hard cut at full speed costs speed; a gentle curve does not', () => {
    const a = runner(90)
    sprint(a, 4)
    const before = hypot2(a.vx, a.vz)
    // 90° cut: desired direction is +x.
    for (let i = 0; i < 6; i++) locomote(a, 99, 0, true, DT)
    expect(hypot2(a.vx, a.vz)).toBeLessThan(before * 0.85)

    const b = runner(90)
    sprint(b, 4)
    const yaw = 0.17 // 10°
    for (let i = 0; i < 6; i++) locomote(b, Math.sin(yaw) * 99, Math.cos(yaw) * 99, true, DT)
    expect(hypot2(b.vx, b.vz)).toBeGreaterThan(before * 0.97)
  })

  it('stamina drains while sprinting and recovers otherwise', () => {
    const p = runner(90)
    p.r.stamina = 70
    sprint(p, 5)
    const tired = p.stamina
    expect(tired).toBeLessThan(90)
    expect(tired).toBeGreaterThan(60)
    for (let i = 0; i < 300; i++) {
      p.sprinting = false
      locomote(p, 0, 0, false, DT)
      integrate(p, DT, true)
      tickStamina(p, DT)
    }
    expect(p.stamina).toBeGreaterThan(tired + 3)
  })

  it('better stamina rating drains slower', () => {
    const a = runner(90)
    a.r.stamina = 30
    const b = runner(90)
    b.r.stamina = 95
    sprint(a, 5)
    sprint(b, 5)
    expect(b.stamina).toBeGreaterThan(a.stamina)
  })

  it('a juke moves the runner sideways; better agility jukes farther', () => {
    const lat = (agility: number) => {
      const p = runner(90, 90, agility)
      sprint(p, 3)
      const x0 = p.x
      expect(startJuke(p, 1)).toBe(true)
      for (let i = 0; i < 20; i++) {
        tickMoves(p, DT)
        locomote(p, 0, 99, true, DT)
        integrate(p, DT, true)
      }
      return Math.abs(p.x - x0)
    }
    expect(lat(40)).toBeGreaterThan(0.4)
    expect(lat(95)).toBeGreaterThan(lat(40))
  })

  it('a spin keeps most of the speed and has a cooldown', () => {
    const p = runner(90, 90, 90)
    sprint(p, 3)
    const v0 = hypot2(p.vx, p.vz)
    expect(startSpin(p, -1)).toBe(true)
    expect(hypot2(p.vx, p.vz)).toBeGreaterThan(v0 * 0.7)
    expect(startSpin(p, -1)).toBe(false)
  })
})
