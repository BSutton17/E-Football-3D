import { describe, expect, it } from 'vitest'
import { flyBall, freeAimVelocity, BALL } from '../src'

/** Yards the ball carries from the release height until it's down to catching height. */
function carry(power: number, deg: number, tp = 85): number {
  const v = freeAimVelocity(tp, power, 0, (deg * Math.PI) / 180)
  const b: any = { x: 0, y: BALL.RELEASE_HEIGHT, z: 0, ...v }
  let t = 0
  while (b.y > 1.0 && t < 8) {
    flyBall(b, 1 / 120)
    t += 1 / 120
  }
  return b.z
}

describe('free-aim throw (D36, D42: twice the distance)', () => {
  it('80 power, looking straight ahead: about 19 yards', () => {
    expect(carry(0.8, 0)).toBeGreaterThan(17)
    expect(carry(0.8, 0)).toBeLessThan(21)
  })
  it('100 power looking straight ahead: about 50 yards', () => {
    expect(carry(1, 0)).toBeGreaterThan(45)
    expect(carry(1, 0)).toBeLessThan(56)
  })
  it('100 power looking down at a receiver 20 yd away still gets there', () => {
    expect(carry(1, -5)).toBeGreaterThan(18)
  })
  it('more power and a higher look always throw farther; deep balls are possible', () => {
    for (const deg of [-10, 0, 10, 25]) expect(carry(1, deg)).toBeGreaterThan(carry(0.8, deg))
    for (const p of [0.5, 0.8, 1]) expect(carry(p, 10)).toBeGreaterThan(carry(p, 0))
    expect(carry(1, 25)).toBeGreaterThan(80)
  })
})
