// First-person camera: eye height by position, a small head bob, a wider field of view at a sprint,
// dropped low when the player is on the ground. Third person (behind + above) is a setting/toggle.
import { CREATOR_SIZE, EYE_HEIGHT, crowdPressure } from '@efb/sim'
import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import type { GameRunner } from '../game/runner'
import { input } from '../input/InputManager'
import { assistView } from '../input/assist'
import { getSettings } from '../settings'

const tmp = { x: 0, y: 0, z: 0 }
const TOP_VIEW = new URLSearchParams(location.search).get('cam') === 'top'
// Dev: ?cam=side watches the line of scrimmage from just off the field (to check stances and animation).
const SIDE_VIEW = new URLSearchParams(location.search).get('cam') === 'side'
// Dev: ?cam=wide (high over a corner, like an aerial photo) and ?cam=stands (a lower-bowl seat at the
// 10) to check stadiums against photos (D53); ?cam=follow tracks the ball from the side (D57).
const WIDE_VIEW = new URLSearchParams(location.search).get('cam')
const GAP_X = 18 // a few rows up the sideline stands
const REPLAY_FOV = 48
const CELEBRATE_FOV = 50
const look = new THREE.Vector3()

export function CameraRig({ runner }: { runner: GameRunner }) {
  const camera = useThree((st) => st.camera) as THREE.PerspectiveCamera
  const bob = useRef(0)
  const fov = useRef(getSettings().fov)
  const shake = useRef(0)
  const rumble = useRef(0)
  const downSince = useRef(-1)
  /** The first frame of a replay cuts straight to the TV camera (no glide from the player's eyes). */
  const replayCut = useRef(true)

  useFrame((_, dt) => {
    const s = runner.state
    assistView(s, Math.min(dt, 0.1))
    const idx = s.players.findIndex((p) => p.id === s.humanId)
    const yaw = input.yaw
    const pitch = input.pitch
    camera.rotation.order = 'YXZ'
    if (TOP_VIEW) {
      // Dev: look straight down at the whole field (?cam=top) to check the markings.
      camera.position.set(26.67, 128, 60)
      camera.rotation.set(-Math.PI / 2, 0, 0)
      return
    }
    if (WIDE_VIEW === 'wide') {
      camera.position.set(-95, 85, -60)
      camera.lookAt(26.67, 0, 60)
      return
    }
    if (WIDE_VIEW === 'stands') {
      camera.position.set(-GAP_X, 4.2, 22)
      camera.lookAt(40, 6, 60)
      return
    }
    if (WIDE_VIEW === 'end') {
      // Dev: high in the south end looking down the field at the north end (D90).
      camera.position.set(26.67, 26, -22)
      camera.lookAt(26.67, 6, 105)
      return
    }
    if (WIDE_VIEW === 'up') {
      // Dev: from the lower bowl at the 50, looking up across at the roof and a hung board (D90).
      camera.position.set(-GAP_X, 4.2, 60)
      camera.lookAt(40, 30, 60)
      return
    }
    if (WIDE_VIEW === 'follow' && s.play) {
      // Dev: follow the ball from the side, through the whistle (to check tackles and falls, D57).
      const bp = runner.ballPos(tmp)
      camera.position.set(bp.x - 6, 2.2, bp.z - s.play.dir * 2)
      look.set(bp.x, 0.6, bp.z)
      camera.lookAt(look)
      return
    }
    if (SIDE_VIEW && s.play) {
      const z = s.phase === 'live' ? runner.ballPos(tmp).z : s.play.losZ
      camera.position.set(s.sit.ballX - 7.5, 1.5, z + s.play.dir * 0.5)
      look.set(s.sit.ballX, 0.7, z)
      camera.lookAt(look)
      return
    }
    if (runner.replaying && s.play) {
      // Instant replay (D118): a TV camera up the sideline, a little behind the ball, following it.
      // A tighter lens than the first-person view, like a broadcast.
      if (Math.abs(camera.fov - REPLAY_FOV) > 0.05) {
        camera.fov = REPLAY_FOV
        camera.updateProjectionMatrix()
      }
      const dir = s.play.dir
      const bp = runner.ballPos(tmp)
      const cx = -14 // the press-box side
      const cz = bp.z - dir * 9
      const k = replayCut.current ? 1 : Math.min(1, dt * 3)
      replayCut.current = false
      camera.position.x += (cx - camera.position.x) * k
      camera.position.y += (9 - camera.position.y) * k
      camera.position.z += (cz - camera.position.z) * k
      look.set(bp.x * 0.7 + 26.67 * 0.3, 0.8, bp.z + dir * 2)
      camera.lookAt(look)
      return
    }
    const cel = s.celebration
    if (cel && cel.dance >= 0 && s.players[cel.star]) {
      // A celebration (D119): everyone watches the hero from a camera circling him slowly, in front.
      if (Math.abs(camera.fov - CELEBRATE_FOV) > 0.05) {
        camera.fov = CELEBRATE_FOV
        camera.updateProjectionMatrix()
      }
      const star = s.players[cel.star]
      const sp = runner.playerPos(cel.star, tmp)
      const a = star.yaw + 0.55 - cel.t * 0.22
      const cx = sp.x + Math.sin(a) * 5.6
      const cz = sp.z + Math.cos(a) * 5.6
      const k = replayCut.current ? 1 : Math.min(1, dt * 4)
      replayCut.current = false
      camera.position.x += (cx - camera.position.x) * k
      camera.position.y += (2.3 - camera.position.y) * k
      camera.position.z += (cz - camera.position.z) * k
      look.set(sp.x, 0.95, sp.z)
      camera.lookAt(look)
      return
    }
    if (!replayCut.current) {
      // Just out of a replay or a celebration: back to the player's own lens.
      camera.fov = fov.current
      camera.updateProjectionMatrix()
    }
    replayCut.current = true
    if (idx < 0) {
      // Watching (on the sideline, or between screens): a TV camera behind the offense, high up.
      if (s.mode !== 'game') return
      if (!s.play) {
        // Before the first snap: a wide shot of the field from behind the kicking-off spot.
        camera.position.set(26.67, 14, 10)
        look.set(26.67, 0, 45)
        camera.lookAt(look)
        return
      }
      const dir = s.play.dir
      const bp = runner.ballPos(tmp)
      const tx = bp.x
      const tz = s.phase === 'live' ? bp.z : s.play.losZ
      const cx = tx * 0.6 + 26.67 * 0.4
      const cz = tz - dir * 17
      camera.position.x += (cx - camera.position.x) * Math.min(1, dt * 2.5)
      camera.position.y += (13 - camera.position.y) * Math.min(1, dt * 2.5)
      camera.position.z += (cz - camera.position.z) * Math.min(1, dt * 2.5)
      look.set(tx, 0, tz + dir * 6)
      camera.lookAt(look)
      return
    }
    const p = s.players[idx]
    const pos = runner.playerPos(idx, tmp)
    const speed = Math.hypot(p.vx, p.vz)
    const settings = getSettings()

    // Head bob grows with speed; none in the air or on the ground.
    const grounded = p.y <= 0.001 && p.downT <= 0
    bob.current += dt * (4 + speed * 1.15)
    // Gentle (D62: easier on the eyes): enough to feel the stride, not enough to wobble the view.
    const amp = grounded ? Math.min(1, speed / 9) * 0.022 : 0
    const bobY = Math.abs(Math.sin(bob.current)) * amp * 2 - amp
    const bobX = Math.sin(bob.current) * amp * 0.6

    let eye = EYE_HEIGHT[p.pos] + (p.heightIn ? (p.heightIn - (CREATOR_SIZE[p.pos]?.h ?? 74)) / 36 * 0.9 : 0)
    // Going down (D57): the eyes follow the head as the body topples (the same timing as the body in
    // Players.tsx: a 0.5 s fall, the last 0.6 s getting up), forward or onto the back.
    let headX = 0
    let headZ = 0
    if (p.downT > 0) {
      if (downSince.current < 0) downSince.current = performance.now() / 1000
      const age = performance.now() / 1000 - downSince.current
      const r = Math.min(1, p.downT / 0.6)
      const over = Math.min(Math.min(1, age / 0.5) ** 2, r * r * (3 - 2 * r))
      const th = over * (Math.PI / 2 - 0.15)
      const reach = eye * Math.sin(th) * (p.fall >= 0 ? 1 : -1)
      headX = Math.sin(p.yaw) * reach
      headZ = Math.cos(p.yaw) * reach
      eye = Math.max(0.4, eye * Math.cos(th))
    } else {
      downSince.current = -1
      if (p.move === 'dive') eye = 0.9
      else if (p.engaged >= 0) eye -= 0.25
    }

    // Wider view at a sprint for a sense of speed (VISION.md "Camera and feel").
    const target = settings.fov + (p.sprinting ? Math.min(5, speed * 0.55) : 0)
    fov.current += (target - fov.current) * Math.min(1, dt * 4)
    if (Math.abs(camera.fov - fov.current) > 0.05) {
      camera.fov = fov.current
      camera.updateProjectionMatrix()
    }

    // Camera shake on a big hit (set by the scene through runner events).
    shake.current = Math.max(0, shake.current - dt * 2.5)
    const sh = shake.current * shake.current * 0.12
    let shx = (Math.random() - 0.5) * sh
    let shy = (Math.random() - 0.5) * sh
    // A road crowd on a big down (D25): the visiting offense's view trembles before the snap. Not in a
    // blowout (crowdPressure is 0 then), never for the home team, never once the ball is snapped.
    const crowd = s.phase === 'presnap' && p.team === s.sit.possession && p.team === 1 ? crowdPressure(s) : 0
    rumble.current += (crowd - rumble.current) * Math.min(1, dt * 1.5)
    let rp = 0
    if (rumble.current > 0.01) {
      const t = performance.now() / 1000
      const a = rumble.current * 0.022
      shx += (Math.sin(t * 23.1) + Math.sin(t * 37.7) * 0.6) * a
      shy += (Math.sin(t * 29.3 + 1.3) + Math.sin(t * 41.9) * 0.5) * a
      rp = Math.sin(t * 19.7 + 0.7) * rumble.current * 0.006
    }

    const fx = Math.sin(yaw)
    const fz = Math.cos(yaw)
    // Sit slightly forward of the head so the player's own helmet never clips the view.
    camera.position.set(pos.x + headX + fx * 0.12 + -fz * bobX + shx, pos.y + eye + bobY + shy, pos.z + headZ + fz * 0.12 + fx * bobX)
    camera.rotation.set(pitch + rp, yaw + Math.PI, 0)
  })

  // Expose shake to others via a window-free singleton.
  cameraShake.trigger = (amount: number) => {
    shake.current = Math.max(shake.current, amount)
  }
  return null
}

export const cameraShake = { trigger: (_amount: number) => {} }
