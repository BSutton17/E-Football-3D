// D91: phone assists. With only two thumbs, a phone player can't steer, look up at a pass and press
// CATCH all at once the way a mouse and keyboard can, and a catch made without looking at the ball keeps
// only 0.4 of its "eyes" factor (looking gives 1.0, catch.ts). So on touch controls (Settings: "Phone assists"):
//   • Look assist: with the ball in the air, the view turns to the ball (so you're tracking it, and auto
//     hands make the catch); on defense, once someone other than the QB in the pocket has the ball, the
//     view turns to the ball carrier (push forward to pursue).
//   • Catch-spot steering: once a pass is thrown to you (you're its intended receiver), forward on the
//     stick runs to where it comes down (the view still follows the ball). Never before the throw, and
//     never for a pass to someone else: until then you run where you please (user, 2026-12-12).
//   • Carrier steering: with the ball in your hands, pushing the stick sideways also turns the view
//     (one thumb runs and steers).
//   • Route steering (D112): the same before the catch, for a receiver or back on a route (not the QB,
//     not on defense), so one thumb runs the route and turns to look for the ball.
// D112: catch-spot steering takes the stick pushed in any direction, not only forward.
// D95 (the user): no look assist on kicks; instead a returner's stick runs him under the kick. Each
// assist has its own setting (assistLook, assistCatchSpot, assistSteer) under "Phone assists".
// Whenever the player drags the view himself, the assist stands back for a moment. It only moves the
// camera and the stick's heading, the same input a player could give himself, so it works online too.
import { predictArrival, type GameState } from '@efb/sim'
import { input } from './InputManager'

/** How fast the view turns to what it's assisting toward (1/s, exponential). */
const BALL_RATE = 7
const CARRIER_RATE = 3.5
/** Carrier steering: how fast a full-sideways stick turns the view (rad/s). */
const STEER_RATE = 1.5
/** After the player drags the view, the assist waits this long (ms). */
const HANDS_OFF_MS = 700
/** Catch-spot steering only for a player this close to where the ball comes down (yd). */
const CATCH_SPOT_RANGE = 16
const PITCH_LIMIT = 1.2

function wrap(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2
  while (a < -Math.PI) a += Math.PI * 2
  return a
}

function turnToward(x: number, y: number, z: number, from: { x: number; y: number; z: number }, rate: number, dt: number): void {
  const dx = x - from.x
  const dz = z - from.z
  const yaw = Math.atan2(dx, dz)
  const pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, Math.atan2(y - (from.y + 1.9), Math.hypot(dx, dz) || 1)))
  const k = 1 - Math.exp(-rate * dt)
  input.yaw += wrap(yaw - input.yaw) * k
  input.pitch += (pitch - input.pitch) * k
}

/** Is this play a kick (punt, kickoff, onside)? Field goals and tries aren't returned. */
function isKick(s: GameState): boolean {
  const sp = s.play?.special
  return sp === 'punt' || sp === 'kickoff' || sp === 'onside'
}

/** D124: the ball cam turns this fast (1/s): it's on the ball within a tenth of a second. */
const BALL_CAM_RATE = 30

/** Run once a frame (CameraRig) before the view is drawn. */
export function assistView(s: GameState, dt: number): void {
  input.assistMoveYaw = null
  input.assistNote = ''
  // D124, the user: on a phone, BALL CAM (the free-look button) keeps the view on the ball, in the
  // QB's hands or in the air, at once and the whole time. The stick still runs relative to the heading
  // you had when you turned it on. It wins over the other look assists and over dragging the view.
  const cam = input.ballCam && input.freeLookOn && s.phase === 'live' && s.humanId >= 0
  if (cam) {
    const me = s.players[s.humanId]
    const b = s.ball
    if (me?.onField) turnToward(b.x, b.y, b.z, me, BALL_CAM_RATE, dt)
  }
  if (!input.assist || !input.enabled || s.phase !== 'live' || s.humanId < 0) return
  const me = s.players[s.humanId]
  if (!me || !me.onField) return
  const ball = s.ball
  const handsOff = performance.now() - input.lastManualLook < HANDS_OFF_MS
  const hasBall = ball.state === 'held' && ball.carrier === me.id

  if (ball.state === 'air') {
    // A kick (D95): no look assist (the returner keeps his own view), but the returner's stick runs him
    // to where it comes down. A pass: catch-spot steering only when it's thrown to me.
    const kick = isKick(s)
    const mine = kick ? me.ai.tag === 'RET' : ball.intended === me.id && ball.thrower !== me.id
    const arr = mine && input.assistCatchSpot ? predictArrival(ball) : null
    if (arr && (kick || Math.hypot(arr.x - me.x, arr.z - me.z) < CATCH_SPOT_RANGE)) {
      input.assistMoveYaw = Math.atan2(arr.x - me.x, arr.z - me.z)
      input.assistNote = kick ? 'Kick in the air: push the stick to get under it' : 'Ball in the air: push the stick to run under it'
    }
    if (!cam && !kick && input.assistLook && !handsOff) turnToward(ball.x, ball.y, ball.z, me, BALL_RATE, dt)
    return
  }
  if (hasBall) {
    // A QB in the pocket aims for himself; a runner steers with the stick.
    const play = s.play
    const inPocket = me.ai.tag === 'QB' && !!play && !play.passThrown && (me.z - play.losZ) * play.dir <= 0
    if (input.assistSteer && !inPocket && Math.abs(input.stickX) > 0.2 && !handsOff) {
      input.yaw -= input.stickX * STEER_RATE * dt
      input.pitch += (-0.08 - input.pitch) * (1 - Math.exp(-3 * dt))
    }
    return
  }
  // Before the catch (D112): a route runner steers the view with the stick, as a carrier does.
  if (!cam && input.assistSteerRoute && !isKick(s) && me.team === s.sit.possession && me.ai.tag !== 'QB' && ball.state === 'held' && Math.abs(input.stickX) > 0.2 && !handsOff) {
    input.yaw -= input.stickX * STEER_RATE * dt
    return
  }
  // On defense: follow the ball carrier once he's a runner (not the QB in the pocket).
  if (!cam && input.assistLook && !isKick(s) && ball.state === 'held' && me.team !== s.sit.possession && !handsOff) {
    const c = s.players[ball.carrier]
    const play = s.play
    if (!c || !play) return
    const inPocket = c.ai.tag === 'QB' && (c.z - play.losZ) * play.dir <= 0.5
    if (inPocket || Math.hypot(c.x - me.x, c.z - me.z) > 45) return
    turnToward(c.x, c.y + 1, c.z, me, CARRIER_RATE, dt)
    input.assistNote = 'Push forward to chase the ball carrier'
  }
}
