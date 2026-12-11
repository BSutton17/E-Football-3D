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
  const v = maxSpeed(p, p.sprinting)
  if (input.spin !== 0) startSpin(p, input.spin)
  else if (input.juke !== 0) startJuke(p, input.juke)
  if (input.stiffArm) startStiffArm(p)
  if (input.dive) startDive(p, m > 0.1 ? Math.atan2(mx, mz) : p.lookYaw)
  else if (input.jump) startJump(p)
  // Shift is held for a hard stop too (sprint + back = dig in), not only while there's room to sprint.
  locomote(p, mx * v, mz * v, input.sprint, dt, true)
  // The body turns toward where the player looks (you can backpedal or shuffle while facing forward).
  faceToward(p, p.lookYaw, dt)
}
