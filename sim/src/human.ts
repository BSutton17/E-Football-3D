// Applies a human's PlayerInput to his player: movement and ball-carrier/athletic moves. The same
// physical limits as the computer players apply (locomotion.ts). Ball actions (throwing, catching,
// tackling) are handled by the play systems that read the same input.
import { clamp, hypot2, turnToward } from './math'
import {
  faceToward, locomote, maxSpeed, startDive, startJuke, startJump, startSpin, startStiffArm,
} from './physics/locomotion'
import type { Player, PlayerInput } from './types'

export function applyHumanMovement(p: Player, input: PlayerInput, dt: number, frozen = false): void {
  p.lookYaw = input.lookYaw
  p.lookPitch = clamp(input.lookPitch, -1.45, 1.45)
  if (frozen) {
    locomote(p, 0, 0, false, dt, true)
    p.sprinting = false
    p.yaw = turnToward(p.yaw, p.lookYaw, 10 * dt)
    return
  }
  let mx = input.moveX
  let mz = input.moveZ
  const m = hypot2(mx, mz)
  if (m > 1) {
    mx /= m
    mz /= m
  }
  p.sprinting = input.sprint && m > 0.1
  // Running forward is fastest; a shuffle or a backpedal is slower (D50). With free look on, the hips
  // turn to where he's running (the eyes stay where you look), so to run full speed in coverage you
  // backpedal, then open your hips and look back.
  const moveYaw = Math.atan2(mx, mz)
  const v = maxSpeed(p, p.sprinting) * (m > 0.1 ? facingSpeedMult(p.yaw, moveYaw) : 1)
  if (input.spin !== 0) startSpin(p, input.spin)
  else if (input.juke !== 0) startJuke(p, input.juke)
  if (input.stiffArm) startStiffArm(p)
  if (input.dive) startDive(p, m > 0.1 ? Math.atan2(mx, mz) : p.lookYaw)
  else if (input.jump) startJump(p)
  // Shift is held for a hard stop too (sprint + back = dig in), not only while there's room to sprint.
  locomote(p, mx * v, mz * v, input.sprint, dt, true)
  // The body turns toward where the player looks (you can backpedal or shuffle while facing forward),
  // or, with free look on, toward where he's running.
  faceToward(p, input.freeLook && m > 0.1 ? moveYaw : p.lookYaw, dt)
}

/**
 * Speed limit from the angle between the body's facing and the run direction (D50). Up to ~45° off is
 * a normal run; side-on (a shuffle / crossover) is 70%; straight back (a backpedal) 62%. Defensive
 * backs' backpedal is usually put at 60–70% of their sprint.
 */
export const DIRECTION_SPEED = { side: 0.7, back: 0.62, freeCos: 0.7 }
export function facingSpeedMult(bodyYaw: number, moveYaw: number): number {
  const c = Math.cos(moveYaw - bodyYaw)
  if (c >= DIRECTION_SPEED.freeCos) return 1
  if (c >= 0) return DIRECTION_SPEED.side + (1 - DIRECTION_SPEED.side) * (c / DIRECTION_SPEED.freeCos)
  return DIRECTION_SPEED.side + (DIRECTION_SPEED.back - DIRECTION_SPEED.side) * -c
}
