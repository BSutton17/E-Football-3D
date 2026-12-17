// D91: the phone assist turns the view onto a pass in the air (so the catch counts as tracked), points the
// stick at the catch spot of a pass thrown to you (only then), follows a ball carrier on defense, and stands back when the player looks himself.
import { GRAVITY, looksAt, newGame, predictArrival, setupPlay, type GameState, type Player } from '@efb/sim'
import { beforeEach, describe, expect, it } from 'vitest'
import { assistView } from './assist'
import { input } from './InputManager'

function passTo(s: GameState, me: Player, lead: number, T = 1.2, intended = me.id): void {
  const qb = s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB')!
  const play = s.play!
  const tx = me.x
  const tz = me.z + play.dir * lead
  const b = s.ball
  b.state = 'air'
  b.carrier = -1
  b.thrower = qb.id
  b.intended = intended
  b.x = qb.x
  b.y = 2
  b.z = qb.z
  b.vx = (tx - qb.x) / T
  b.vz = (tz - qb.z) / T
  b.vy = (1.5 - 2 + 0.5 * GRAVITY * T * T) / T
}

function frames(s: GameState, n: number, me: Player) {
  for (let i = 0; i < n; i++) {
    assistView(s, 1 / 60)
    me.lookYaw = input.yaw
    me.lookPitch = input.pitch
  }
}

describe('phone assists', () => {
  let s: GameState
  let me: Player
  beforeEach(() => {
    s = newGame({ seed: 3, teams: ['KC', 'BUF'] })
    s.nextCall = { offense: 'flood', defense: 'cover3', mirror: 1 }
    setupPlay(s)
    s.phase = 'live'
    me = s.players.find((p) => p.onField && p.team === s.sit.possession && p.pos === 'WR')!
    s.humanId = me.id
    input.enabled = true
    input.assist = true
    input.assistLook = input.assistCatchSpot = input.assistSteer = true
    input.lastManualLook = -1e9
    // Looking straight downfield, away from the QB behind him.
    input.yaw = s.play!.dir === 1 ? 0 : Math.PI
    input.pitch = 0
  })

  it('turns a receiver to the ball in the air and steers him to the catch spot', () => {
    passTo(s, me, 3)
    expect(looksAt(me, s.ball.x, s.ball.y, s.ball.z, 0.55)).toBe(false)
    frames(s, 30, me)
    expect(looksAt(me, s.ball.x, s.ball.y, s.ball.z, 0.55)).toBe(true)
    const arr = predictArrival(s.ball)!
    expect(input.assistMoveYaw).not.toBeNull()
    expect(Math.abs(input.assistMoveYaw! - Math.atan2(arr.x - me.x, arr.z - me.z))).toBeLessThan(1e-6)
  })

  it('never steers a player the pass is not thrown to (he runs where he pleases)', () => {
    const other = s.players.find((p) => p.onField && p.team === me.team && p.pos === 'WR' && p !== me)!
    passTo(s, me, 3, 1.2, other.id)
    frames(s, 30, me)
    expect(input.assistMoveYaw).toBeNull()
    // Nothing in the air: no steering either.
    s.ball.state = 'held'
    s.ball.carrier = s.players.find((p) => p.onField && p.team === me.team && p.ai.tag === 'QB')!.id
    frames(s, 5, me)
    expect(input.assistMoveYaw).toBeNull()
  })

  it('stands back while the player drags the view', () => {
    passTo(s, me, 3)
    const yaw = input.yaw
    input.look(0, 0.0001)
    frames(s, 10, me)
    expect(input.yaw).toBe(yaw)
  })

  it('does nothing with the setting off', () => {
    input.assist = false
    passTo(s, me, 3)
    const yaw = input.yaw
    frames(s, 30, me)
    expect(input.yaw).toBe(yaw)
    expect(input.assistMoveYaw).toBeNull()
  })

  it('follows the ball carrier on defense', () => {
    const d = s.players.find((p) => p.onField && p.team !== s.sit.possession && p.pos === 'LB')!
    s.humanId = d.id
    const rb = s.players.find((p) => p.onField && p.team === s.sit.possession && p.pos === 'RB')!
    s.ball.state = 'held'
    s.ball.carrier = rb.id
    rb.z = s.play!.losZ + s.play!.dir * 3
    rb.x = d.x + 12
    input.yaw = Math.atan2(-(rb.x - d.x), -(rb.z - d.z)) // looking away
    frames(s, 90, d)
    expect(looksAt(d, rb.x, rb.y + 1, rb.z, 0.9)).toBe(true)
  })

  // D95: no look assist on kicks; the returner's stick runs him under the kick (from any distance).
  it('on a punt: the returner keeps his own view, forward runs him under it', () => {
    s.play!.special = 'punt'
    me.ai.tag = 'RET'
    passTo(s, me, 30, 3, -1)
    const yaw = input.yaw
    frames(s, 30, me)
    expect(input.yaw).toBe(yaw)
    const arr = predictArrival(s.ball)!
    expect(input.assistMoveYaw).not.toBeNull()
    expect(Math.abs(input.assistMoveYaw! - Math.atan2(arr.x - me.x, arr.z - me.z))).toBeLessThan(1e-6)
    // Nobody else is steered: the kicking team's player keeps his stick.
    const d = s.players.find((p) => p.onField && p.team !== me.team && p.pos === 'LB')!
    s.humanId = d.id
    frames(s, 5, d)
    expect(input.assistMoveYaw).toBeNull()
  })

  it('each assist turns off on its own', () => {
    input.assistLook = false
    passTo(s, me, 3)
    const yaw = input.yaw
    frames(s, 30, me)
    expect(input.yaw).toBe(yaw)
    expect(input.assistMoveYaw).not.toBeNull()
    input.assistLook = true
    input.assistCatchSpot = false
    frames(s, 30, me)
    expect(input.yaw).not.toBe(yaw)
    expect(input.assistMoveYaw).toBeNull()
  })

  // D112: catch-spot steering takes the stick in any direction.
  it('with a pass thrown to him, a sideways or backward stick also runs him to the catch spot', () => {
    passTo(s, me, 3)
    frames(s, 2, me)
    const to = input.assistMoveYaw!
    for (const [sx, sy] of [[1, 0], [-0.7, 0], [0, -1]]) {
      input.stickX = sx
      input.stickY = sy
      const inp = input.sample()
      const push = Math.hypot(sx, sy)
      expect(Math.hypot(inp.moveX, inp.moveZ)).toBeCloseTo(push, 5)
      expect(Math.abs(Math.atan2(inp.moveX, inp.moveZ) - to)).toBeLessThan(1e-6)
    }
    input.stickX = input.stickY = 0
  })

  // D112: before the catch a route runner steers the view with the stick (its own setting).
  it('before the catch, a sideways stick turns a route runner\'s view; off, it does not', () => {
    const qb = s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB')!
    s.ball.state = 'held'
    s.ball.carrier = qb.id
    input.assistSteerRoute = true
    input.stickX = 1
    const yaw = input.yaw
    frames(s, 30, me)
    expect(input.yaw).toBeLessThan(yaw - 0.5)
    input.assistSteerRoute = false
    const yaw2 = input.yaw
    frames(s, 30, me)
    expect(input.yaw).toBe(yaw2)
    input.stickX = 0
    input.assistSteerRoute = true
  })

  // D124: the phone's ball cam locks onto the ball at once, in the QB's hands, even with the assists off
  // and the player dragging the view.
  it('ball cam: snaps the view to the ball in the QB\'s hands within a few frames, whatever else is on', () => {
    input.assist = false
    input.lastManualLook = performance.now()
    input.ballCam = true
    input.freeLookOn = true
    try {
      const qb = s.players.find((p) => p.onField && p.team === s.sit.possession && p.ai.tag === 'QB')!
      s.ball.state = 'held'
      s.ball.carrier = qb.id
      s.ball.x = qb.x
      s.ball.y = 1.3
      s.ball.z = qb.z
      expect(looksAt(me, s.ball.x, s.ball.y, s.ball.z, 0.55)).toBe(false)
      frames(s, 6, me)
      expect(looksAt(me, s.ball.x, s.ball.y, s.ball.z, 0.55)).toBe(true)
      // Then thrown: it stays on the ball in the air.
      passTo(s, me, 3)
      for (let i = 0; i < 40; i++) {
        s.ball.x += s.ball.vx / 60
        s.ball.z += s.ball.vz / 60
        s.ball.y += s.ball.vy / 60
        s.ball.vy -= GRAVITY / 60
        frames(s, 1, me)
        expect(looksAt(me, s.ball.x, s.ball.y, s.ball.z, 0.55)).toBe(true)
      }
    } finally {
      input.ballCam = false
      input.freeLookOn = false
    }
  })
})
