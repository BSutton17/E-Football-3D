// What a player looks like (run 2 rig): built from simple shapes, one InstancedMesh per body part, so
// all 22 players cost 13 draw calls. Two-segment limbs (knees, elbows), a pelvis and a torso that leans on
// its own, so real stances are possible: 3-point and 4-point linemen, a center over the ball, a QB under
// center or in the gun, receivers in a 2-point stagger, backs with hands on thighs, linebackers and DBs
// in a ready crouch. Live: a running gait, backpedal, blocking, catching, carrying, throwing, dives, falls.
// Before the snap the defenders' gestures (point, make the call, clap, flinch) come from the sim
// (ai.gest). Builds follow position heights and weights (docs/research/NUMBERS.md).
//
// Units are yards. Angles: a limb's angle is measured from straight down, + = forward.
// This is the ONE component to replace if real models are swapped in later (VISION.md).
import { spinAngle, type GameState, type Player, type Pos } from '@efb/sim'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { GameRunner } from '../game/runner'
import { TEAM_COLORS } from './teamColors'

const MAX = 72

// Segment lengths for a 6'2" player (2.06 yd); scaled per player by height.
const THIGH = 0.46
const SHIN = 0.46
const FOOT_H = 0.07
const TORSO = 0.62
const UPPER = 0.3
const FORE = 0.28
const HIP_W = 0.13
const SHOULDER_W = 0.38

const SKIN = ['#8d5524', '#c68642', '#e0ac69', '#5c3a1e', '#a86b3c', '#f1c27d']

interface Part {
  geo: THREE.BufferGeometry
  per: number
  color: (team: 0 | 1, p: Player) => string
}

/**
 * A limb with real shape: rounded at both joints, thick at the top, a bulge (thigh, calf, forearm) and
 * thin at the far joint. Pivot at the top joint, hanging down −y; the next joint is at y = −len.
 */
function limbGeo(r1: number, rMid: number, r2: number, len: number, midAt = 0.35) {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2)
    pts.push(new THREE.Vector2(r2 * Math.sin(a), -len - r2 * 0.75 * Math.cos(a)))
  }
  pts.push(new THREE.Vector2(rMid, -len * midAt))
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2)
    pts.push(new THREE.Vector2(r1 * Math.cos(a), r1 * 0.75 * Math.sin(a)))
  }
  return new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(20), 14)
}

/** A body section from a (radius, height) profile, squashed front to back (ellipse). */
function trunkGeo(profile: [number, number][], depth: number, y = 0) {
  // A spline through the profile, so the body has no creases at the profile points.
  const pts = new THREE.SplineCurve(profile.map(([rr, yy]) => new THREE.Vector2(rr, yy))).getPoints(22)
  const g = new THREE.LatheGeometry(pts, 22)
  g.scale(1, 1, depth)
  g.translate(0, y, 0)
  return g
}

function ellipsoid(rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, ws = 12, hs = 8) {
  const g = new THREE.SphereGeometry(1, ws, hs)
  g.scale(rx, ry, rz)
  g.translate(x, y, z)
  return g
}

/** Shoulder pads: a rounded yoke across the top of the chest with big caps over each shoulder. */
function padsGeo() {
  const yoke = new THREE.CapsuleGeometry(0.12, 0.46, 4, 12)
  yoke.rotateZ(Math.PI / 2)
  yoke.scale(1, 0.85, 1.75)
  const capL = ellipsoid(0.15, 0.12, 0.19, 0.29, 0.01, 0)
  const capR = ellipsoid(0.15, 0.12, 0.19, -0.29, 0.01, 0)
  return mergeGeometries([yoke, capL, capR])!
}

/** Facemask: two bars wrapping the front of the helmet and one down the middle. */
function maskGeo() {
  const ARC = Math.PI * 0.7
  const bar = (y: number, rr: number) => {
    const g = new THREE.TorusGeometry(rr, 0.013, 4, 12, ARC)
    g.rotateX(Math.PI / 2) // lie flat, arc in the XZ plane
    g.rotateY(-(Math.PI / 2 - ARC / 2)) // centred on the front (+z)
    g.translate(0, y, 0.01)
    return g
  }
  const mid = new THREE.CylinderGeometry(0.012, 0.012, 0.09, 4)
  mid.translate(0, -0.065, 0.205)
  return mergeGeometries([bar(-0.03, 0.2), bar(-0.1, 0.185), mid])!
}

/** A stripe over the top of the helmet, front to back. */
function stripeGeo() {
  const g = new THREE.TorusGeometry(0.182, 0.022, 4, 18, Math.PI * 0.85)
  g.rotateY(Math.PI / 2)
  g.rotateX(-Math.PI * 0.05)
  return g
}

const PARTS: Record<string, Part> = {
  // Hips: rounded, a bit wider than deep.
  pelvis: { geo: trunkGeo([[0, -0.13], [0.15, -0.11], [0.21, -0.02], [0.2, 0.08], [0.17, 0.13], [0, 0.14]], 0.72, 0.02), per: 1, color: (t) => TEAM_COLORS[t].pants },
  // Torso: a V from the waist up to the chest (the jersey over the pads).
  torso: { geo: trunkGeo([[0, -0.02], [0.19, 0], [0.2, 0.12], [0.235, 0.3], [0.25, 0.44], [0.2, 0.54], [0, 0.56]], 0.66), per: 1, color: (t) => TEAM_COLORS[t].jersey },
  pads: { geo: padsGeo(), per: 1, color: (t) => TEAM_COLORS[t].jersey },
  helmet: { geo: ellipsoid(0.175, 0.17, 0.19, 0, 0, 0.005, 16, 12), per: 1, color: (t) => TEAM_COLORS[t].helmet },
  stripe: { geo: stripeGeo(), per: 1, color: (t) => TEAM_COLORS[t].trim },
  mask: { geo: maskGeo(), per: 1, color: () => '#c4c4c4' },
  thigh: { geo: limbGeo(0.115, 0.112, 0.082, THIGH, 0.3), per: 2, color: (t) => TEAM_COLORS[t].pants },
  shin: { geo: limbGeo(0.078, 0.084, 0.052, SHIN, 0.3), per: 2, color: (t) => TEAM_COLORS[t].trim === '#ffffff' ? TEAM_COLORS[t].jersey : '#f0f0f0' },
  shoe: { geo: ellipsoid(0.068, 0.048, 0.15, 0, -0.005, 0.05, 10, 6), per: 2, color: () => '#161616' },
  upper: { geo: limbGeo(0.088, 0.078, 0.062, UPPER, 0.3), per: 2, color: (t) => TEAM_COLORS[t].jersey },
  fore: { geo: limbGeo(0.06, 0.062, 0.045, FORE, 0.3), per: 2, color: (_t, p) => SKIN[(p.id * 7 + p.num) % SKIN.length] },
  glove: { geo: ellipsoid(0.055, 0.07, 0.04, 0, -0.02, 0.01, 8, 6), per: 2, color: (t) => (t === 0 ? '#e8e8e8' : '#222222') },
}

// Typical heights (inches) by position; weight comes from the sim's MASS (lb).
const HEIGHT_IN: Record<Pos, number> = { QB: 75, RB: 71, FB: 72, WR: 73, TE: 77, C: 76, G: 77, T: 78, DE: 76, DT: 75, LB: 74, CB: 72, S: 72, K: 73, P: 74 }
const MASS: Record<Pos, number> = { QB: 220, RB: 215, FB: 245, WR: 200, TE: 250, C: 305, G: 315, T: 315, DE: 265, DT: 305, LB: 240, CB: 195, S: 205, K: 195, P: 210 }

// ── Poses ────────────────────────────────────────────────────────────────────────────────────────
// H hip height; lean torso pitch; aL/aR thigh angles; kL/kR knee bends; arm angles are WORLD angles from
// straight down (+ forward), ab = out to the side, el = elbow bend. bp/lift: whole-body pitch (dives,
// lying down). plant: 1 = solve knees so both feet stay on the ground for height H.
// twist: shoulders turned against the hips (running); roll: leaning into a cut; head: head yaw.
const F = { H: 0, lean: 1, aL: 2, kL: 3, aR: 4, kR: 5, tL: 6, abL: 7, elL: 8, tR: 9, abR: 10, elR: 11, bp: 12, lift: 13, head: 14, twist: 15, roll: 16 } as const
const N = 17

const cur = new Float32Array(MAX * N)
const tgt = new Float32Array(N)
const gait = new Float32Array(MAX)
const seen = new Uint8Array(MAX)
const follow = new Float32Array(MAX) // throw follow-through timer
const lastYaw = new Float32Array(MAX)

function setStand() {
  tgt.fill(0)
  tgt[F.H] = 0.99
  tgt[F.lean] = 0.06
  tgt[F.tL] = tgt[F.tR] = 0.08
  tgt[F.abL] = tgt[F.abR] = 0.1
  tgt[F.elL] = tgt[F.elR] = 0.25
}

/** Knee bend that puts the foot on the ground for hip height h and thigh angle a. */
function solveKnee(h: number, a: number): number {
  const v = (h - FOOT_H - THIGH * Math.cos(a)) / SHIN
  const b = -Math.acos(Math.max(-1, Math.min(1, v))) // shin angle, going back from the knee
  return Math.max(0, a - b)
}

function legHeight(a: number, k: number): number {
  return THIGH * Math.cos(a) + SHIN * Math.cos(a - k) + FOOT_H
}

function stance(h: number, lean: number, aL: number, aR: number) {
  tgt[F.H] = h
  tgt[F.lean] = lean
  tgt[F.aL] = aL
  tgt[F.aR] = aR
  tgt[F.kL] = solveKnee(h, aL)
  tgt[F.kR] = solveKnee(h, aR)
}
function arms(tL: number, elL: number, tR: number, elR: number, abL = 0.1, abR = 0.1) {
  tgt[F.tL] = tL
  tgt[F.elL] = elL
  tgt[F.tR] = tR
  tgt[F.elR] = elR
  tgt[F.abL] = abL
  tgt[F.abR] = abR
}

/** Before the snap: real stances by position and alignment. */
function presnapPose(s: GameState, p: Player, t: number) {
  const tag = p.ai.tag
  const onOff = p.team === s.sit.possession
  const moving = Math.hypot(p.vx, p.vz) > 0.4
  if (onOff) {
    if (tag === 'OL2') {
      // Center: both hands on the ball.
      stance(0.64, 1.25, 0.85, 0.85)
      arms(0.35, 0.15, 0.35, 0.15, 0.05, 0.05)
    } else if (tag.startsWith('OL') || (p.pos === 'TE' && Math.abs(p.x - s.sit.ballX) < 8)) {
      // Three-point: right hand down, right foot back.
      stance(0.62, 1.3, 1.0, 0.6)
      arms(0.7, 0.9, 0.3, 0.05, 0.15, 0.08)
    } else if (tag === 'QB') {
      const under = (p.z - (s.play?.losZ ?? p.z)) * (s.play?.dir ?? 1) > -2
      if (under) {
        stance(0.82, 0.55, 0.3, 0.2)
        arms(1.15, 0.7, 1.15, 0.7, -0.05, -0.05)
      } else {
        stance(0.95, 0.18, 0.15, -0.05)
        arms(0.95, 1.4, 0.95, 1.4, -0.05, -0.05)
      }
    } else if (p.pos === 'RB' || p.pos === 'FB') {
      // Hands on thighs.
      stance(0.84, 0.72, 0.2, 0.2)
      arms(0.6, 0.15, 0.6, 0.15, 0.12, 0.12)
    } else {
      // Receivers: a two-point stagger, outside foot up.
      stance(0.9, 0.42, 0.42, -0.32)
      arms(0.45, 1.15, 0.2, 1.3)
    }
    return
  }
  // Defense.
  if (p.pos === 'DT') {
    // Four-point.
    stance(0.6, 1.38, 0.95, 0.75)
    arms(0.3, 0.05, 0.3, 0.05, 0.1, 0.1)
  } else if (p.pos === 'DE') {
    // Three-point, outside hand down (a stand-up end when he's walking around).
    if (moving) stance(0.88, 0.45, 0.3, -0.1)
    else stance(0.62, 1.3, 1.0, 0.6)
    if (moving) arms(0.5, 1.2, 0.5, 1.2)
    else arms(0.7, 0.9, 0.3, 0.05, 0.15, 0.08)
  } else if (p.pos === 'LB') {
    stance(0.84, 0.5, 0.28, -0.05)
    arms(0.7, 1.25, 0.7, 1.25)
  } else {
    // Corners and safeties: weight forward, ready to pedal.
    stance(0.88, 0.42, 0.35, -0.3)
    arms(0.3, 1.1, 0.3, 1.1)
  }
  // Gestures (sim ai.gest): point, make the call, clap, flinch.
  const g = p.ai.gest
  if (g === 1) {
    tgt[F.tR] = 1.5
    tgt[F.abR] = 0.55
    tgt[F.elR] = 0.05
  } else if (g === 2) {
    const w = Math.sin(t * 9 + p.id) * 0.25
    arms(2.7 + w, 0.4, 2.7 - w, 0.4, 0.3, 0.3)
  } else if (g === 3) {
    const c = 0.25 + Math.sin(t * 16 + p.id) * 0.2
    arms(1.25, 1.0, 1.25, 1.0, -c, -c)
  } else if (g === 4) {
    tgt[F.lean] += 0.35
    tgt[F.H] -= 0.05
  }
}

/** Running gait (also walk and backpedal): writes legs, arms and lean from speed and stride phase. */
function gaitPose(p: Player, ph: number, speed: number, back: boolean) {
  const u = Math.min(1, speed / 9)
  const A = 0.18 + 0.55 * u
  const s1 = Math.sin(ph)
  const s2 = Math.sin(ph + Math.PI)
  tgt[F.aL] = A * s1 * (back ? 0.6 : 1)
  tgt[F.aR] = A * s2 * (back ? 0.6 : 1)
  const kb = 0.25 + 1.25 * u
  tgt[F.kL] = 0.12 + kb * Math.max(0, Math.sin(ph + 1.3))
  tgt[F.kR] = 0.12 + kb * Math.max(0, Math.sin(ph + Math.PI + 1.3))
  tgt[F.H] = 0 // derived from the legs
  tgt[F.lean] = back ? 0.38 : 0.06 + 0.24 * u + (p.sprinting ? 0.06 : 0)
  const armA = 0.25 + 0.75 * u
  tgt[F.tL] = 0.25 - armA * s1
  tgt[F.tR] = 0.25 - armA * s2
  tgt[F.elL] = tgt[F.elR] = 0.5 + 1.0 * u
  tgt[F.abL] = tgt[F.abR] = 0.12
  // The shoulders turn against the hips with the arm swing.
  tgt[F.twist] = (back ? 0.08 : 0.2) * u * s1
}

function livePose(s: GameState, p: Player, i: number, t: number, dt: number) {
  const speed = Math.hypot(p.vx, p.vz)
  const fx = Math.sin(p.yaw)
  const fz = Math.cos(p.yaw)
  const back = speed > 0.8 && (p.vx * fx + p.vz * fz) < -0.4 * speed
  gait[i] += dt * Math.PI * 2 * (0.9 + speed * 0.17)
  if (speed > 0.25) gaitPose(p, gait[i], speed, back)
  else setStand()
  const b = s.ball
  const carrying = b.state === 'held' && b.carrier === p.id
  if (p.engaged >= 0) {
    // Blocking / taking on a block: low, wide, hands inside, feet chopping. A run blocker drives (more
    // lean, faster feet); a pass protector sits and absorbs; a rusher works his hands.
    const driving = p.ai.role === 'runBlock'
    const rushing = p.team !== s.sit.possession
    const f = driving ? 13 : 9
    const ch = Math.sin(t * f + p.id)
    tgt[F.aL] = 0.45 + ch * 0.16
    tgt[F.aR] = -0.1 - ch * 0.16
    tgt[F.kL] = 0.95 + Math.max(0, ch) * 0.35
    tgt[F.kR] = 0.55 + Math.max(0, -ch) * 0.35
    tgt[F.H] = 0
    tgt[F.lean] = driving ? 0.78 : rushing ? 0.66 : 0.48
    const punch = Math.max(0, Math.sin(t * (rushing ? 7 : 5) + p.id * 1.7)) * 0.4
    if (rushing && Math.sin(t * 1.7 + p.id) > 0.55) {
      // Swim / rip: one arm over the top.
      arms(1.35, 0.5, 2.6, 0.35, -0.05, 0.2)
    } else arms(1.4, 0.6 - punch, 1.4, 0.6 - punch, -0.08, -0.08)
  } else if (p.ai.role === 'passPro' && speed < 3.5 && s.phase === 'live') {
    // Pass set: sit in the chair, hands loaded at the chest, short kick-slide steps.
    const ch = speed > 0.4 ? Math.sin(t * 8 + p.id) * 0.12 : 0
    tgt[F.aL] = 0.3 + ch
    tgt[F.aR] = 0.05 - ch
    tgt[F.kL] = 0.95
    tgt[F.kR] = 0.85
    tgt[F.lean] = 0.34
    arms(1.05, 1.25, 1.05, 1.25, -0.1, -0.1)
  }
  if (carrying) {
    if (p.ai.tag === 'QB' && !s.play?.scramble && p.ai.role === 'qb') {
      // Ball at the chest, both hands, eyes downfield.
      tgt[F.tL] = tgt[F.tR] = 0.95
      tgt[F.elL] = tgt[F.elR] = 1.55
      tgt[F.abL] = tgt[F.abR] = -0.12
    } else {
      // Tucked high and tight under the right arm.
      tgt[F.tR] = 0.35
      tgt[F.elR] = 2.1
      tgt[F.abR] = -0.05
    }
  }
  if (p.move === 'throw') {
    // Wind up: the ball goes back by the ear, the off hand points at the target.
    const u = Math.min(1, p.moveT / 0.38)
    tgt[F.tR] = -0.3 + u * 2.6
    tgt[F.elR] = 1.7 - u * 1.3
    tgt[F.abR] = 1.15 - u * 0.6
    tgt[F.tL] = 1.35
    tgt[F.elL] = 0.3
    tgt[F.lean] = 0.05 + u * 0.25
  }
  if (b.state === 'air' && b.thrower === p.id && b.airT < 0.15) follow[i] = 0.35
  if (follow[i] > 0) {
    follow[i] -= dt
    tgt[F.tR] = 0.7
    tgt[F.elR] = 0.25
    tgt[F.abR] = -0.45
    tgt[F.lean] = 0.32
  }
  if (p.move === 'stiff') {
    tgt[F.tL] = 1.55
    tgt[F.elL] = 0
    tgt[F.abL] = 0.05
  }
  if (p.handsUp) arms(2.55, 0.3, 2.55, 0.3, 0.15, 0.15)
  if (p.y > 0.05 || p.move === 'jump') {
    tgt[F.kL] = 1.0
    tgt[F.kR] = 0.6
    tgt[F.aL] = 0.6
    tgt[F.aR] = 0.2
  }
  if (p.move === 'dive' || p.move === 'tackle') {
    tgt[F.bp] = 1.2
    arms(2.8, 0.15, 2.8, 0.15, 0.1, 0.1)
    tgt[F.aL] = tgt[F.aR] = -0.1
    tgt[F.kL] = tgt[F.kR] = 0.2
  }
  if (p.move === 'stumble') tgt[F.lean] += 0.4
  if (p.downT > 0) {
    tgt[F.bp] = Math.PI / 2 - 0.12
    tgt[F.lift] = 0.18
    arms(2.6, 0.4, 1.0, 0.6, 0.4, 0.3)
    tgt[F.aL] = 0.1
    tgt[F.aR] = 0.4
    tgt[F.kL] = 0.2
    tgt[F.kR] = 0.9
    tgt[F.lean] = 0
  }
}

const tmpPos = { x: 0, y: 0, z: 0 }
const root = new THREE.Matrix4()
const hip = new THREE.Matrix4()
const chest = new THREE.Matrix4()
const limb = new THREE.Matrix4()
const m = new THREE.Matrix4()
const r = new THREE.Matrix4()
const t = new THREE.Matrix4()
const sc = new THREE.Matrix4()
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)

export function Players({ runner, hideId }: { runner: GameRunner; hideId: number }) {
  const refs = useRef<Record<string, THREE.InstancedMesh | null>>({})
  const colorsApplied = useRef('')
  const clock = useRef(0)
  const mats = useMemo(() => {
    const out: Record<string, THREE.Material> = {}
    for (const k of Object.keys(PARTS)) out[k] = new THREE.MeshLambertMaterial()
    return out
  }, [])

  useFrame((_, dtRaw) => {
    const dt = Math.min(0.05, dtRaw)
    clock.current += dt
    const now = clock.current
    const s = runner.state
    const ps = s.players
    const key = ps.map((p) => p.team + (p.onField ? 'y' : 'n')).join('') + hideId
    const recolor = key !== colorsApplied.current
    colorsApplied.current = key
    const c = new THREE.Color()
    const counters: Record<string, number> = {}
    for (const k of Object.keys(PARTS)) counters[k] = 0
    const presnap = (s.phase === 'presnap' || s.phase === 'huddle') && !!s.play && !s.play.special
    const k = 1 - Math.exp(-dt * 14)

    for (let i = 0; i < ps.length && i < MAX; i++) {
      const p = ps[i]
      const show = p.onField && p.id !== hideId
      const pos = runner.playerPos(i, tmpPos)
      // Target pose.
      setStand()
      if (s.phase === 'live') livePose(s, p, i, now, dt)
      else if (presnap && s.phase === 'presnap' && Math.hypot(p.vx, p.vz) < 1.2) presnapPose(s, p, now)
      else {
        const sp = Math.hypot(p.vx, p.vz)
        gait[i] += dt * Math.PI * 2 * (0.9 + sp * 0.17)
        if (sp > 0.25) gaitPose(p, gait[i], sp, false)
        if (s.phase === 'presnap' && p.ai.gest && p.team !== s.sit.possession) {
          // Walking and talking.
          if (p.ai.gest === 1) {
            tgt[F.tR] = 1.5
            tgt[F.abR] = 0.55
            tgt[F.elR] = 0.05
          } else if (p.ai.gest === 2) arms(2.6, 0.4, 2.6, 0.4, 0.3, 0.3)
        }
      }
      // Leaning into a cut: from how fast the facing turns at speed.
      const spd = Math.hypot(p.vx, p.vz)
      let dyaw = p.yaw - lastYaw[i]
      dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw))
      lastYaw[i] = p.yaw
      if (s.phase === 'live' && dt > 0 && p.downT <= 0) tgt[F.roll] = Math.max(-0.3, Math.min(0.3, (-dyaw / dt) * spd * 0.012))
      // Eyes on the ball while it's in the air (head only).
      if (s.ball.state === 'air' && p.id !== s.ball.thrower) {
        const to = Math.atan2(s.ball.x - p.x, s.ball.z - p.z) - p.yaw
        tgt[F.head] = Math.max(-1, Math.min(1, Math.atan2(Math.sin(to), Math.cos(to))))
      }
      // Smooth toward it (first sight: snap).
      const o = i * N
      if (!seen[i]) {
        for (let f = 0; f < N; f++) cur[o + f] = tgt[f]
        seen[i] = 1
      } else for (let f = 0; f < N; f++) cur[o + f] += (tgt[f] - cur[o + f]) * k
      if (!show) {
        hideAll(i)
        continue
      }
      const aL = cur[o + F.aL]
      const aR = cur[o + F.aR]
      let kL = cur[o + F.kL]
      let kR = cur[o + F.kR]
      // Planted stances carry a hip height: solve the knees so both feet stay on the grass.
      let H = cur[o + F.H]
      if (tgt[F.H] > 0) {
        kL = solveKnee(H, aL)
        kR = solveKnee(H, aR)
      }
      H = Math.max(legHeight(aL, kL), legHeight(aR, kR))
      const lean = cur[o + F.lean]
      const twist = cur[o + F.twist]

      // Build: root (position, facing, whole-body pitch) → hips → torso → limbs.
      const hIn = p.heightIn || HEIGHT_IN[p.pos] + (((p.id * 37) % 5) - 2) * 0.5
      const sy = hIn / 74
      const sw = Math.max(0.88, Math.min(1.25, Math.sqrt((p.mass || MASS[p.pos]) / 235)))
      root.makeTranslation(pos.x, pos.y + cur[o + F.lift], pos.z)
      // Engaged in a block: square up to the man you're fighting.
      const foe = p.engaged >= 0 ? s.players[p.engaged] : undefined
      const yawDraw = foe ? Math.atan2(foe.x - p.x, foe.z - p.z) : p.yaw
      root.multiply(r.makeRotationY(yawDraw + spinAngle(p)))
      root.multiply(r.makeRotationZ(cur[o + F.roll]))
      root.multiply(r.makeRotationX(cur[o + F.bp]))
      root.multiply(sc.makeScale(sy, sy, sy))
      hip.copy(root).multiply(t.makeTranslation(0, H, 0)).multiply(r.makeRotationY(-twist * 0.5))
      place('pelvis', i, p, recolor, c, () => m.copy(hip).multiply(sc.makeScale(sw, 1, sw)))
      chest.copy(hip).multiply(r.makeRotationX(lean)).multiply(r.makeRotationY(twist * 1.5))
      place('torso', i, p, recolor, c, () => m.copy(chest).multiply(t.makeTranslation(0, 0.02, 0)).multiply(sc.makeScale(sw, 1, sw)))
      place('pads', i, p, recolor, c, () => m.copy(chest).multiply(t.makeTranslation(0, TORSO - 0.06, -0.01)).multiply(sc.makeScale(sw, 1, sw)))
      // The head looks ahead even when the back is flat.
      const neck = -lean * 0.75
      const headYaw = cur[o + F.head] - twist
      const head = () => m.copy(chest).multiply(t.makeTranslation(0, TORSO + 0.2, 0.03)).multiply(r.makeRotationX(neck)).multiply(r.makeRotationY(headYaw))
      place('helmet', i, p, recolor, c, head)
      place('stripe', i, p, recolor, c, head)
      place('mask', i, p, recolor, c, head)
      // Legs (side −1 = the player's right, at −x when he faces +z).
      for (const side of [1, -1]) {
        const a = side === 1 ? aL : aR
        const kn = side === 1 ? kL : kR
        limb.copy(hip).multiply(t.makeTranslation(side * HIP_W * sw, -0.02, 0)).multiply(r.makeRotationX(-a))
        place('thigh', i, p, recolor, c, () => m.copy(limb).multiply(sc.makeScale(sw, 1, sw)))
        limb.multiply(t.makeTranslation(0, -THIGH, 0)).multiply(r.makeRotationX(kn))
        place('shin', i, p, recolor, c, () => m.copy(limb))
        limb.multiply(t.makeTranslation(0, -SHIN, 0)).multiply(r.makeRotationX(a - kn))
        place('shoe', i, p, recolor, c, () => m.copy(limb).multiply(t.makeTranslation(0, -0.03, 0)))
      }
      // Arms: world angle → shoulder angle in the leaned torso's frame.
      for (const side of [1, -1]) {
        const th = cur[o + (side === 1 ? F.tL : F.tR)] + lean
        const ab = cur[o + (side === 1 ? F.abL : F.abR)]
        const el = cur[o + (side === 1 ? F.elL : F.elR)]
        limb.copy(chest).multiply(t.makeTranslation(side * SHOULDER_W * sw, TORSO - 0.1, 0))
        limb.multiply(r.makeRotationZ(side * ab)).multiply(r.makeRotationX(-th))
        place('upper', i, p, recolor, c, () => m.copy(limb))
        limb.multiply(t.makeTranslation(0, -UPPER, 0)).multiply(r.makeRotationX(-el))
        place('fore', i, p, recolor, c, () => m.copy(limb))
        place('glove', i, p, recolor, c, () => m.copy(limb).multiply(t.makeTranslation(0, -FORE - 0.02, 0)))
      }
    }
    for (const key2 of Object.keys(PARTS)) {
      const mesh = refs.current[key2]
      if (!mesh) continue
      for (let j = counters[key2]; j < mesh.count; j++) mesh.setMatrixAt(j, HIDDEN)
      mesh.instanceMatrix.needsUpdate = true
      if (recolor && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }

    function hideAll(_i: number) {
      for (const [k2, part] of Object.entries(PARTS)) {
        const mesh = refs.current[k2]
        for (let n = 0; n < part.per; n++) {
          const j = counters[k2]++
          mesh?.setMatrixAt(j, HIDDEN)
        }
      }
    }

    function place(k2: string, _i: number, p: Player, rc: boolean, col: THREE.Color, build: () => void) {
      const mesh = refs.current[k2]
      if (!mesh) return
      const j = counters[k2]++
      build()
      mesh.setMatrixAt(j, m)
      if (rc) {
        col.set(PARTS[k2].color(p.team, p))
        mesh.setColorAt(j, col)
      }
    }
  })

  return (
    <group>
      {Object.entries(PARTS).map(([k, part]) => (
        <instancedMesh
          key={k}
          ref={(el) => {
            refs.current[k] = el
            if (el && !el.instanceColor) el.setColorAt(0, new THREE.Color('#ffffff'))
          }}
          args={[part.geo, mats[k], MAX * part.per]}
          frustumCulled={false}
        />
      ))}
    </group>
  )
}
