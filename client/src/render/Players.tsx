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
import { CELEBRATE, FIELD, JAM, PLAY_BY_ID, SNAP_CLAP, danceOf, spinAngle, type DownLook, type GameState, type Player, type Pos } from '@efb/sim'

const FIELD_W = FIELD.WIDTH
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { GameRunner } from '../game/runner'
import { TEAM_COLORS } from './teamColors'

// Room for both full rosters (D99: 53 a team). Only players on the field take instances.
const MAX = 112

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

/** D84: a sleeve stripe, a band around the upper arm just above the elbow (over the sleeve). */
function sleeveBandGeo() {
  // The upper arm's radius there is about 0.071 at the top of the band and 0.068 at the bottom.
  const g = new THREE.CylinderGeometry(0.0754, 0.0722, 0.045, 14, 1, true)
  g.translate(0, -0.2, 0)
  return g
}

/** D84: the stripe down each side of the pants: two narrow strips on the thigh's surface (outer and inner). */
function pantsStripeGeo() {
  // The thigh profile from limbGeo(0.115, 0.112, 0.082, THIGH, 0.3), a hair outside it.
  const r = (y: number) => (y > -0.138 ? 0.115 + ((0.112 - 0.115) * -y) / 0.138 : 0.112 + ((0.082 - 0.112) * (-y - 0.138)) / (THIGH - 0.138))
  const pts: THREE.Vector2[] = []
  for (let k = 0; k <= 8; k++) {
    const y = -0.43 + (k / 8) * 0.41
    pts.push(new THREE.Vector2(r(y) * 1.025, y))
  }
  const w = 0.2
  return mergeGeometries([
    new THREE.LatheGeometry(pts, 2, Math.PI / 2 - w / 2, w),
    new THREE.LatheGeometry(pts, 2, (3 * Math.PI) / 2 - w / 2, w),
  ])!
}

const PARTS: Record<string, Part> = {
  // Hips: rounded, a bit wider than deep.
  pelvis: { geo: trunkGeo([[0, -0.13], [0.15, -0.11], [0.21, -0.02], [0.2, 0.08], [0.17, 0.13], [0, 0.14]], 0.72, 0.02), per: 1, color: (t) => TEAM_COLORS[t].pants },
  // Torso: a V from the waist up to the chest (the jersey over the pads).
  torso: { geo: trunkGeo([[0, -0.02], [0.19, 0], [0.2, 0.12], [0.235, 0.3], [0.25, 0.44], [0.2, 0.54], [0, 0.56]], 0.66), per: 1, color: (t) => TEAM_COLORS[t].jersey },
  pads: { geo: padsGeo(), per: 1, color: (t) => TEAM_COLORS[t].jersey },
  helmet: { geo: ellipsoid(0.175, 0.17, 0.19, 0, 0, 0.005, 16, 12), per: 1, color: (t) => TEAM_COLORS[t].helmet },
  mask: { geo: maskGeo(), per: 1, color: (t) => TEAM_COLORS[t].mask },
  thigh: { geo: limbGeo(0.115, 0.112, 0.082, THIGH, 0.3), per: 2, color: (t) => TEAM_COLORS[t].pants },
  stripe: { geo: pantsStripeGeo(), per: 2, color: (t) => TEAM_COLORS[t].stripe },
  shin: { geo: limbGeo(0.078, 0.084, 0.052, SHIN, 0.3), per: 2, color: (t) => TEAM_COLORS[t].socks },
  shoe: { geo: ellipsoid(0.068, 0.048, 0.15, 0, -0.005, 0.05, 10, 6), per: 2, color: () => '#161616' },
  upper: { geo: limbGeo(0.088, 0.078, 0.062, UPPER, 0.3), per: 2, color: (t) => TEAM_COLORS[t].jersey },
  band: { geo: sleeveBandGeo(), per: 2, color: (t) => TEAM_COLORS[t].sleeve },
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
// spread: legs out to the sides (a wide base).
// knees: 1 = hands resting on the thighs just above the knees (solved from the legs as drawn, D60).
const F = { H: 0, lean: 1, aL: 2, kL: 3, aR: 4, kR: 5, tL: 6, abL: 7, elL: 8, tR: 9, abR: 10, elR: 11, bp: 12, lift: 13, head: 14, twist: 15, roll: 16, spread: 17, knees: 18 } as const
const N = 19

const cur = new Float32Array(MAX * N)
const tgt = new Float32Array(N)
const gait = new Float32Array(MAX)
const seen = new Uint8Array(MAX)
const follow = new Float32Array(MAX) // throw follow-through timer
const handT = new Float32Array(MAX) // the QB's reach held a moment after the handoff
/**
 * Where the ball sits when this player carries it (x, y, z, valid): the crook of his right arm, from the
 * pose as drawn, so the ball goes down with him in a tackle instead of floating off on its own (D60).
 */
export const BALL_ANCHOR = new Float32Array(MAX * 4)
const anchorV = new THREE.Vector3()
const lastYaw = new Float32Array(MAX)

function setStand() {
  tgt.fill(0)
  tgt[F.H] = 0.99
  tgt[F.lean] = 0.06
  tgt[F.tL] = tgt[F.tR] = 0.08
  tgt[F.abL] = tgt[F.abR] = 0.1
  tgt[F.elL] = tgt[F.elR] = 0.25
  tgt[F.spread] = 0.05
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

/** A per-player constant in [0, 1): his habits stay the same all game (D41). */
function trait(p: Player, k: number): number {
  const h = Math.sin(p.id * 127.1 + p.num * 311.7 + k * 74.7) * 43758.5453
  return h - Math.floor(h)
}

function swapT(a: number, b: number) {
  const v = tgt[a]
  tgt[a] = tgt[b]
  tgt[b] = v
}
/** The same stance with the other foot (and hand) forward. */
function mirrorPose() {
  swapT(F.aL, F.aR)
  swapT(F.kL, F.kR)
  swapT(F.tL, F.tR)
  swapT(F.abL, F.abR)
  swapT(F.elL, F.elR)
}

/** Head (and, with `arm`, the arm on that side) toward a point on the field. */
function lookAt(p: Player, x: number, z: number, arm: boolean) {
  const to = Math.atan2(x - p.x, z - p.z) - p.yaw
  const a = Math.max(-1.2, Math.min(1.2, Math.atan2(Math.sin(to), Math.cos(to))))
  tgt[F.head] = a
  if (!arm) return
  // + is to his left (see the rig's sides): point with that hand.
  if (a >= 0) {
    tgt[F.tL] = 1.5
    tgt[F.abL] = Math.min(1.1, 0.15 + a)
    tgt[F.elL] = 0.05
  } else {
    tgt[F.tR] = 1.5
    tgt[F.abR] = Math.min(1.1, 0.15 - a)
    tgt[F.elR] = 0.05
  }
}

/**
 * Before the snap (D41, docs/research/PRESNAP-BODY-LANGUAGE.md): real stances by position, alignment and
 * situation, each player with his own habits (stance choice, depth, width, which foot is back). The
 * offense runs a short routine before it's set (receivers check with the official, the QB and center
 * point out the Mike), then holds still. The defense keeps living until it gets set.
 * psT: seconds since this presnap began; until: seconds to a computer snap (Infinity for a human QB).
 */
function presnapPose(s: GameState, p: Player, t: number, psT: number, until: number) {
  const tag = p.ai.tag
  const onOff = p.team === s.sit.possession
  const moving = Math.hypot(p.vx, p.vz) > 0.4
  const play = s.play
  const dir = play?.dir ?? 1
  const losZ = play?.losZ ?? p.z
  const ballX = s.sit.ballX
  // His left is +x facing +z; the offense faces dir, the defense faces −dir.
  const leftSign = onOff ? dir : -dir
  const outsideIsLeft = (p.x - ballX) * leftSign > 0
  const depth = Math.abs(p.z - losZ)
  const breathe = Math.sin(t * 1.7 + p.id) * 0.012
  tgt[F.spread] = 0.06 + (trait(p, 4) - 0.5) * 0.05
  const mike = s.players.find((q) => q.onField && q.team !== s.sit.possession && q.ai.tag === 'MIKE')
  if (onOff) {
    // D66: everyone but the QB gets down on his own, 1–3 s after the presnap starts, and stays in his
    // stance until the snap however long the wait. Before that: the walk-up routine (linemen talk and
    // point, receivers check with the official, backs stand behind the QB).
    // The QB is the one who keeps living while a computer snap waits on a human defense (6–14 s): he
    // surveys, points and signals, and gets set in the last couple of seconds.
    const isQb = tag === 'QB'
    const set = isQb ? (until === Infinity ? psT > 1.5 + trait(p, 1) * 0.9 : until < 2.0 + trait(p, 1) * 0.7) : psT > 1 + trait(p, 1) * 2
    const loose = isQb && !set && until !== Infinity && until > 2.0
    // Each man's own talk cycle: look at a neighbour, point at a defender, eyes front.
    const cyc = (t * (0.22 + trait(p, 8) * 0.12) + trait(p, 9)) % 1
    const defs = s.players.filter((q) => q.onField && q.team !== s.sit.possession && (q.pos === 'LB' || q.pos === 'S'))
    const pointAt = defs.length ? defs[Math.floor(trait(p, 10) * defs.length) % defs.length] : mike
    const kind = play ? PLAY_BY_ID[play.call.offense]?.kind : undefined
    const longPass = s.sit.distance >= 15 || (s.sit.down >= 3 && s.sit.distance >= 7)
    if (tag === 'OL2') {
      if (!set && (psT < 1.3 || cyc < 0.3) && trait(p, 5) < 0.6 && mike) {
        // The center makes the Mike point before he takes the ball.
        stance(0.86, 0.5, 0.25, 0.05)
        arms(0.5, 0.3, 0.5, 0.3)
        lookAt(p, mike.x, mike.z, true)
      } else if (!set) {
        // Over the ball, hands on his knees, talking to the guards.
        stance(0.84, 0.62, 0.2, 0.08)
        tgt[F.knees] = 1
        tgt[F.head] = cyc < 0.65 ? (trait(p, 11) < 0.5 ? 0.8 : -0.8) : 0
      } else {
        stance(0.64, 1.25, 0.85, 0.85)
        arms(0.35, 0.15, 0.35, 0.15, 0.05, 0.05)
      }
      tgt[F.spread] = 0.13
    } else if (tag.startsWith('OL') || (p.pos === 'TE' && Math.abs(p.x - ballX) < 8)) {
      const tackle = tag === 'OL0' || tag === 'OL4'
      const twoPoint = p.pos !== 'TE' && longPass && (tackle || trait(p, 2) < 0.3)
      if (!set) {
        // Walked up: hands on the knees until he gets down. Meanwhile linemen talk: a look down the
        // line to the next man, now and then a point at a linebacker (who's got whom).
        stance(0.84, 0.62, 0.2, 0.08)
        tgt[F.knees] = 1
        if (cyc < 0.3) tgt[F.head] = (p.x - ballX) * leftSign > 0 ? -0.85 : 0.85
        else if (cyc < 0.42 && pointAt && trait(p, 12) < 0.7) {
          lookAt(p, pointAt.x, pointAt.z, true)
          tgt[F.knees] = 0.5
        } else tgt[F.head] = 0.15 * Math.sin(t * 0.6 + p.id)
      } else if (twoPoint) {
        // Obvious pass: a 2-point, sitting back, hands loaded.
        stance(0.82, 0.5, 0.42, 0.0)
        arms(1.0, 1.35, 1.0, 1.35, -0.05, -0.05)
      } else {
        // Three-point: hand down on the side of the back foot.
        stance(0.62 + (trait(p, 6) - 0.5) * 0.05, 1.3, 1.0, 0.6)
        arms(0.7, 0.9, 0.3, 0.05, 0.15, 0.08)
        // A tell, now and then: a less aware lineman leans on his hand before a run.
        if (kind === 'run' && p.r.awareness < 72) {
          tgt[F.lean] += 0.08
          tgt[F.H] -= 0.015
        }
      }
      // The outside foot back (mirrored for the left side of the line).
      if (outsideIsLeft) mirrorPose()
      tgt[F.spread] = 0.13 + (trait(p, 4) - 0.5) * 0.05
    } else if (tag === 'QB') {
      const under = (p.z - losZ) * dir > -2
      if (loose) {
        // Waiting on the snap count: standing tall, surveying the defense, pointing out the Mike or a
        // blitzer, signalling a receiver, a clap to set it.
        stance(0.97, 0.1, 0.12, -0.05)
        arms(0.25, 0.6, 0.25, 0.6)
        if (cyc < 0.35) tgt[F.head] = Math.sin(t * 0.9 + p.id) * 1.0
        else if (cyc < 0.5 && pointAt) lookAt(p, pointAt.x, pointAt.z, true)
        else if (cyc < 0.62) {
          // A signal to the outside: arm out to one side, head with it.
          const sgn = trait(p, 13) < 0.5 ? 1 : -1
          tgt[F.head] = sgn * 1.0
          if (sgn > 0) arms(1.5, 0.1, 0.25, 0.6, 1.2, 0.1)
          else arms(0.25, 0.6, 1.5, 0.1, 0.1, 1.2)
        } else if (cyc < 0.68) {
          const c = 0.25 + Math.sin(t * 16) * 0.2
          arms(1.25, 1.0, 1.25, 1.0, -c, -c)
        } else tgt[F.head] = Math.sin(t * 0.5 + p.id) * 0.4
      } else if (under) {
        stance(0.82, 0.55, 0.3, 0.2)
        arms(1.15, 0.7, 1.15, 0.7, -0.05, -0.05)
      } else {
        // In the gun: hands out, low, ready for the snap.
        stance(0.95, 0.2, 0.15, -0.05)
        arms(0.7, 0.9, 0.7, 0.9, -0.05, -0.05)
      }
      // Point out the Mike, then eyes to both safeties until the snap.
      if (psT < 1.2 && mike) lookAt(p, mike.x, mike.z, !under)
      else if (!set && !loose) tgt[F.head] = Math.sin(t * 1.1 + p.id) * 0.55
    } else if (set && p.pos === 'FB' && depth > 4 && Math.abs(p.x - ballX) < 1.5) {
      // An I-formation fullback: a 3-point "down" stance.
      stance(0.66, 1.2, 0.9, 0.6)
      arms(0.6, 0.8, 0.3, 0.05, 0.12, 0.08)
    } else if (p.pos === 'RB' || p.pos === 'FB') {
      if (!set) {
        // Standing behind the QB while he makes the calls, looking the defense over.
        stance(0.97, 0.12, 0.1, -0.05)
        arms(0.2, 0.4, 0.2, 0.4)
      } else if (trait(p, 2) < 0.65) {
        // Hands on the knees.
        stance(0.84, 0.72, 0.2, 0.2)
        tgt[F.knees] = 1
      } else {
        stance(0.92, 0.32, 0.2, 0.05)
        arms(0.35, 0.55, 0.35, 0.55)
      }
      if (!set) tgt[F.head] = Math.sin(t * 0.8 + p.id * 2) * 0.4
      else tgt[F.head] = 0.12 * Math.sin(t * 0.5 + p.id)
    } else {
      // Receivers: check with the official first (on the line: point to the sideline; off it: an arm
      // back), then sink into a 2-point stagger.
      if (!set) {
        stance(0.97, 0.12, 0.1, -0.05)
        arms(0.2, 0.3, 0.2, 0.3)
        const sideX = p.x < FIELD_W / 2 ? -5 : FIELD_W + 5
        lookAt(p, sideX, losZ - dir * 4, depth < 0.8)
        if (depth >= 0.8 && psT < 1.6) {
          tgt[F.tR] = -0.6
          tgt[F.elR] = 0.1
        }
      } else {
        // The 2-point stagger: arms hang relaxed, a little bend, hands by the thighs (not up).
        stance(0.88 + (trait(p, 6) - 0.5) * 0.06, 0.42 + (trait(p, 7) - 0.5) * 0.12, 0.42, -0.32)
        arms(0.3, 0.55, 0.15, 0.5)
        // Most put the inside foot up; some the outside.
        const upLeft = trait(p, 2) < 0.65 ? !outsideIsLeft : outsideIsLeft
        if (!upLeft) mirrorPose()
        // Eyes in, on the ball, with the odd glance downfield.
        tgt[F.head] = 0.12 * Math.sin(t * 0.5 + p.id) - 0.2
      }
    }
    tgt[F.lean] += breathe
    return
  }
  // Defense: set once a computer snap is close; until then, alive.
  const set = until < 1.3
  const habit = trait(p, 9)
  const idleOn = !set && !p.ai.gest && Math.sin(t * 0.45 + p.id * 1.3) > 0.25
  if (p.pos === 'DT') {
    if (trait(p, 2) < 0.6) {
      // Four-point.
      stance(0.6, 1.38, 0.95, 0.75)
      arms(0.3, 0.05, 0.3, 0.05, 0.1, 0.1)
    } else {
      stance(0.62, 1.32, 1.0, 0.6)
      arms(0.7, 0.9, 0.3, 0.05, 0.15, 0.08)
      if (trait(p, 3) < 0.5) mirrorPose()
    }
    tgt[F.spread] = 0.14
  } else if (p.pos === 'DE') {
    // A personal habit: mostly a 3-point, some stand up, a few use a sprinter's stance (PFF).
    const style = trait(p, 2)
    if (moving || (style >= 0.55 && style < 0.9)) {
      stance(0.86, 0.5, 0.4, -0.1)
      arms(0.6, 0.9, 0.6, 0.9)
      if (outsideIsLeft) mirrorPose() // inside foot up
    } else if (style < 0.55) {
      // Three-point, outside hand down, outside foot back.
      stance(0.62, 1.3, 1.0, 0.6)
      arms(0.7, 0.9, 0.3, 0.05, 0.15, 0.08)
      if (outsideIsLeft) mirrorPose()
    } else {
      // Sprinter: hips high, both hands down, weight forward.
      stance(0.6, 1.45, 1.1, 0.4)
      arms(0.25, 0.05, 0.25, 0.05, 0.06, 0.06)
      if (outsideIsLeft) mirrorPose()
    }
  } else if (p.pos === 'LB') {
    if (trait(p, 2) < 0.5) {
      stance(0.82, 0.62, 0.22, 0.0)
      tgt[F.knees] = 1
    } else {
      // Ready, arms loose and low (not held up by the face).
      stance(0.84, 0.5, 0.28, -0.05)
      arms(0.4, 0.6, 0.4, 0.6)
    }
    if (!set) tgt[F.head] = Math.sin(t * 0.7 + p.id) * 0.35
    if (idleOn && habit < 0.3) tgt[F.H] += Math.abs(Math.sin(t * 5 + p.id)) * 0.02
  } else if ((tag === 'CB_L' || tag === 'CB_R' || tag === 'NB') && depth < 3) {
    // Press: feet even under the armpits, hips bent, hands at the waist ready to punch, eyes on his.
    stance(0.83, 0.55, 0.18, 0.12)
    arms(0.75, 1.0, 0.75, 1.0, -0.1, -0.1)
    tgt[F.spread] = 0.05
  } else if (tag === 'CB_L' || tag === 'CB_R' || tag === 'NB') {
    // Off: staggered, inside foot back, nose over toes.
    stance(0.88 + (trait(p, 6) - 0.5) * 0.05, 0.42, 0.35, -0.3)
    arms(0.25, 0.6, 0.25, 0.6)
    if (!outsideIsLeft) mirrorPose()
  } else {
    // Safeties: taller at depth; feet buzzing as the snap comes.
    stance(0.94, 0.25, 0.22, -0.12)
    arms(0.15, 0.5, 0.15, 0.5)
    if (until < 0.7) {
      const b = Math.sin(t * 15 + p.id) * 0.08
      tgt[F.aL] += b
      tgt[F.aR] -= b
    }
  }
  // Between calls, the back seven fidget in their own way: bouncing on the toes, hands on the hips.
  if (idleOn && (p.pos === 'CB' || p.pos === 'S')) {
    if (habit < 0.4) tgt[F.H] += Math.abs(Math.sin(t * 6 + p.id)) * 0.025
    else if (habit < 0.6) arms(0.1, 1.9, 0.1, 1.9, 0.6, 0.6)
  }
  tgt[F.lean] += breathe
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
  tgt[F.spread] = 0.03
  // The shoulders turn against the hips with the arm swing.
  tgt[F.twist] = (back ? 0.08 : 0.2) * u * s1
}

function livePose(s: GameState, p: Player, i: number, t: number, dt: number) {
  if (handT[i] > 0) handT[i] -= dt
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
  // The handoff (or the fake): the QB reaches the ball out into the back's belly with both hands, and the
  // back makes a pocket for it, inside arm up, outside arm low. The QB holds the reach a beat after.
  const play = s.play
  const kind = play ? PLAY_BY_ID[play.call.offense]?.kind : undefined
  if (play && (kind === 'run' || kind === 'pa') && !play.passThrown && s.time - play.snapT < 1.3) {
    // The back: the ball carrier on a run, the tailback taking the fake on play action (D73).
    const back = s.players.find((q) => q.onField && q.team === p.team && q.ai.tag !== 'QB' && (q.ai.role === 'runner' || (kind === 'pa' && q.pos === 'RB')))
    const qb = p.ai.tag === 'QB' ? p : null
    if (back && qb) {
      const d = Math.hypot(back.x - p.x, back.z - p.z)
      const reach = !play.handedOff || handT[i] > 0
      if (d < 2.6 && reach && (carrying || handT[i] > 0)) {
        const to = Math.atan2(back.x - p.x, back.z - p.z) - p.yaw
        const a = Math.atan2(Math.sin(to), Math.cos(to))
        tgt[F.twist] = Math.max(-0.9, Math.min(0.9, a * 0.7))
        tgt[F.head] = Math.max(-1.2, Math.min(1.2, a))
        const ext = Math.max(0, 1 - Math.max(0, d - 0.9) / 1.7)
        arms(0.95 + ext * 0.5, 1.5 - ext * 1.1, 0.95 + ext * 0.5, 1.5 - ext * 1.1, -0.12, -0.12)
        tgt[F.lean] = 0.2
        if (!play.handedOff) handT[i] = 0.3
        return
      }
    } else if (!qb && (p.ai.role === 'runner' || (kind === 'pa' && p.pos === 'RB')) && !play.handedOff) {
      const q = s.players.find((x) => x.onField && x.team === p.team && x.ai.tag === 'QB')
      if (q && Math.hypot(q.x - p.x, q.z - p.z) < 3) {
        // The pocket: top arm across the chest, bottom arm across the belly.
        arms(1.1, 1.9, 0.55, 1.6, -0.1, -0.1)
      }
    }
  }
  if (carrying) {
    if (p.ai.tag === 'QB' && !s.play?.scramble && p.ai.role === 'qb') {
      // Ball at the chest, both hands, eyes downfield. On the drop he stays tall and backpedals on
      // quick, short steps; set in the pocket he bounces lightly on his toes.
      tgt[F.tL] = tgt[F.tR] = 0.95
      tgt[F.elL] = tgt[F.elR] = 1.55
      tgt[F.abL] = tgt[F.abR] = -0.12
      tgt[F.twist] = 0
      if (back) tgt[F.lean] = 0.1
      else if (speed < 0.6) {
        const hop = Math.max(0, Math.sin(t * 9 + p.id))
        tgt[F.kL] = 0.3 + hop * 0.15
        tgt[F.kR] = 0.3 + (0.15 - hop * 0.15)
        tgt[F.lean] = 0.12
      }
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
    // Shoulders load away from the target, then rotate through; the front (left) foot steps at it.
    tgt[F.twist] = -0.45 + u * 0.75
    tgt[F.aL] = 0.15 + u * 0.3
    tgt[F.aR] = -0.15 - u * 0.15
    tgt[F.kL] = 0.25
    tgt[F.kR] = 0.35
  }
  if (b.state === 'air' && b.thrower === p.id && b.airT < 0.15) follow[i] = 0.35
  if (follow[i] > 0) {
    follow[i] -= dt
    tgt[F.tR] = 0.7
    tgt[F.elR] = 0.25
    tgt[F.abR] = -0.45
    tgt[F.lean] = 0.32
    tgt[F.twist] = 0.35
    tgt[F.aL] = 0.45
    tgt[F.aR] = -0.35
  }
  if (p.move === 'stiff') {
    tgt[F.tL] = 1.55
    tgt[F.elL] = 0
    tgt[F.abL] = 0.05
  }
  // Hand fighting at the line (D61): the man held up swipes at the hands on him; the one who just
  // punched has his arms out.
  if (p.jamT > 0) {
    const w = Math.sin(t * 11 + p.id)
    arms(1.5 + w * 0.3, 0.9 - w * 0.4, 1.5 - w * 0.3, 0.9 + w * 0.4, -0.15, -0.15)
    tgt[F.lean] += 0.25
  } else if (p.jamCd > JAM.cd - 0.25) {
    arms(1.55, 0.08, 1.55, 0.08, -0.12, -0.12)
    tgt[F.lean] += 0.3
  }
  if (p.handsUp) arms(2.55, 0.3, 2.55, 0.3, 0.15, 0.15)
  if (p.y > 0.05 || p.move === 'jump') {
    tgt[F.kL] = 1.0
    tgt[F.kR] = 0.6
    tgt[F.aL] = 0.6
    tgt[F.aR] = 0.2
  }
  // Special teams (D60): the hold, and the kick itself.
  const sp = s.play?.special
  if (s.play && (sp === 'fg' || sp === 'xp') && p.ai.tag === 'HOLD' && (s.play.kickT < 0 || s.time - s.play.snapT - s.play.kickT < 0.7)) holdPose()
  if (s.play && (p.ai.tag === 'K' || p.ai.tag === 'P') && sp && sp !== 'two') {
    const since = s.play.kickT >= 0 ? s.time - s.play.snapT - s.play.kickT : -1
    if (since >= 0 && since < 0.7) kickPose(since)
    else if (since < 0 && sp !== 'punt' && Math.hypot(s.ball.x - p.x, s.ball.z - p.z) < 0.9 && speed > 1) kickPose(-0.08)
  }
  if (p.move === 'dive' || p.move === 'tackle') {
    tgt[F.bp] = 1.2
    arms(2.8, 0.15, 2.8, 0.15, 0.1, 0.1)
    tgt[F.aL] = tgt[F.aR] = -0.1
    tgt[F.kL] = tgt[F.kR] = 0.2
  }
  if (p.move === 'stumble') tgt[F.lean] += 0.4
  // The QB's clap that sent the snap (D113): one quick clap, hands meeting in front.
  if (p.ai.gest === 3 && p.ai.tag === 'QB' && s.play && s.play.snapT >= 0) {
    const u = (s.time - s.play.snapT) / SNAP_CLAP
    if (u >= 0 && u < 1) {
      const c = 0.3 - 0.45 * Math.sin(u * Math.PI)
      arms(1.3, 0.95, 1.3, 0.95, c, c)
    }
  }
}

// ---------------------------------------------------------------------------------------------------
// Celebration dances (D119), one per id in the sim's DANCES. Built from the same pose targets as
// everything else: t is seconds into the dance, len its length. Beats are at 2 per second (120 bpm).
const BEAT = Math.PI * 2 // one cycle a second; most moves run at 2 cycles (w2)
const tri = (x: number) => (2 / Math.PI) * Math.asin(Math.sin(x)) // a triangle wave, −1..1
const sq = (x: number, k = 4) => Math.tanh(Math.sin(x) * k) // a soft square wave
/** One leg up (thigh a, knee k), the other planted: H is derived from the legs. */
function legs(aL: number, kL: number, aR: number, kR: number) {
  tgt[F.H] = 0
  tgt[F.aL] = aL
  tgt[F.kL] = kL
  tgt[F.aR] = aR
  tgt[F.kR] = kR
}
function dancePose(d: number, t: number, len: number) {
  setStand()
  const w = t * BEAT * 2 // two cycles a second
  const s1 = Math.sin(w)
  const c1 = Math.cos(w)
  const bar = Math.floor(t / 2) // two-second bars
  switch (d) {
    case 0: {
      // Floss: straight arms swing from side to side, one in front of the hips and one behind,
      // switching each swing, the hips swinging the other way.
      const side = sq(w * 0.5, 3)
      const fb = sq(w, 3)
      arms(0.45 * fb, 0.05, -0.45 * fb, 0.05, 0.15 + 0.8 * side, 0.15 - 0.8 * side)
      tgt[F.roll] = -0.16 * side
      tgt[F.twist] = 0.25 * fb
      stance(0.95, 0.05, 0.08, 0.08)
      tgt[F.spread] = 0.08
      break
    }
    case 1: {
      // Griddy: skipping on the heels, knees high, arms pumping; then the goggles over the eyes.
      const up = Math.max(0, s1)
      const dn = Math.max(0, -s1)
      legs(0.15 + up * 0.75, 0.2 + up * 1.2, 0.15 + dn * 0.75, 0.2 + dn * 1.2)
      tgt[F.lean] = -0.08
      if (bar % 2 === 1) arms(2.35, 2.35, 2.35, 2.35, 0.55, 0.55)
      else arms(0.5 + s1 * 0.9, 1.3, 0.5 - s1 * 0.9, 1.3, 0.25, 0.25)
      tgt[F.lift] = Math.abs(s1) * 0.06
      break
    }
    case 2: {
      // Billy Bounce: bouncing knees, arms bent in front swinging side to side together, a little step.
      const b = Math.abs(Math.sin(w))
      stance(0.97 - b * 0.08, 0.12, 0.05 + s1 * 0.12, 0.05 - s1 * 0.12)
      arms(1.0, 1.3, 1.0, 1.3, 0.1 + c1 * 0.45, 0.1 - c1 * 0.45)
      tgt[F.twist] = c1 * 0.25
      tgt[F.head] = c1 * 0.2
      break
    }
    case 3: {
      // Take the L: an L on the forehead, hopping from foot to foot, the free leg swinging out.
      const k = sq(w * 0.5, 2)
      const kickL = Math.max(0, k)
      const kickR = Math.max(0, -k)
      legs(0.1 + kickL * 0.35, 0.15 + kickL * 0.2, 0.1 + kickR * 0.35, 0.15 + kickR * 0.2)
      tgt[F.spread] = 0.12 + 0.18 * Math.abs(k)
      arms(2.5, 2.4, 0.2 + kickR * 0.4, 0.3, 0.35, 0.35)
      tgt[F.lift] = Math.abs(Math.sin(w)) * 0.07
      tgt[F.lean] = -0.1
      tgt[F.roll] = k * 0.1
      break
    }
    case 4: {
      // Smooth Moves: step-touch side to side, hands rolling in front of the chest, head with them.
      const st = Math.sin(w * 0.5)
      stance(0.92, 0.1, 0.1 + st * 0.15, 0.1 - st * 0.15)
      tgt[F.spread] = 0.08 + Math.abs(st) * 0.1
      arms(1.3 + s1 * 0.35, 1.2 - s1 * 0.4, 1.3 - s1 * 0.35, 1.2 + s1 * 0.4, -0.1 + st * 0.35, -0.1 - st * 0.35)
      tgt[F.head] = st * 0.35
      tgt[F.roll] = st * 0.08
      break
    }
    case 5: {
      // Orange Justice: legs kick out in turn, the arms swing down to that side, leaning back.
      const k = Math.sin(w * 0.5)
      const kL = Math.max(0, k)
      const kR = Math.max(0, -k)
      legs(0.05 + kL * 0.6, 0.15 + (1 - kL) * 0.2, 0.05 + kR * 0.6, 0.15 + (1 - kR) * 0.2)
      tgt[F.spread] = 0.12 + Math.abs(k) * 0.15
      arms(0.55, 0.4, 0.55, 0.4, 0.2 - k * 0.55, 0.2 + k * 0.55)
      tgt[F.lean] = -0.15 + Math.abs(k) * 0.12
      tgt[F.twist] = -k * 0.35
      tgt[F.roll] = k * 0.12
      break
    }
    case 6: {
      // Twist: low and twisting, the hips one way and the shoulders the other, sinking and rising.
      const sink = 0.5 - 0.5 * Math.cos(t * Math.PI * 0.5)
      stance(0.93 - sink * 0.2, 0.15 + sink * 0.15, 0.15, 0.15)
      tgt[F.spread] = 0.1
      tgt[F.twist] = s1 * 0.7
      arms(1.0, 1.6, 1.0, 1.6, 0.35 - s1 * 0.3, 0.35 + s1 * 0.3)
      break
    }
    case 7: {
      // Groove Jam: forearms rolling over each other in front, bobbing, a step each way.
      const st = Math.sin(w * 0.5)
      const b = Math.abs(s1)
      stance(0.96 - b * 0.07, 0.15, 0.08 + st * 0.12, 0.08 - st * 0.12)
      arms(1.35 + s1 * 0.25, 1.6 + c1 * 0.4, 1.35 - s1 * 0.25, 1.6 - c1 * 0.4, -0.25, -0.25)
      tgt[F.head] = st * 0.15
      tgt[F.roll] = st * 0.06
      break
    }
    case 8: {
      // Best Mates: hop to each side, one arm pumping up and down, the other on the hip.
      const k = sq(w * 0.5, 3)
      const hop = Math.abs(Math.sin(w))
      legs(0.1, 0.25 + hop * 0.2, 0.1, 0.25 + hop * 0.2)
      tgt[F.spread] = 0.05 + Math.max(0, k) * 0.25
      tgt[F.lift] = hop * 0.1
      tgt[F.roll] = k * 0.15
      arms(0.1, 1.9, 1.8 + s1 * 1.0, 0.3, 0.6, 0.35)
      break
    }
    case 9: {
      // Fresh: the arms swinging side to side across the body, hips going the other way, a step each way.
      const k = Math.sin(w * 0.5)
      stance(0.95, 0.05, 0.08 + k * 0.1, 0.08 - k * 0.1)
      arms(0.8 + Math.abs(k) * 0.3, 1.1, 0.8 + Math.abs(k) * 0.3, 1.1, 0.05 + k * 0.7, 0.05 - k * 0.7)
      tgt[F.twist] = k * 0.4
      tgt[F.roll] = -k * 0.1
      tgt[F.head] = k * 0.3
      break
    }
    case 10: {
      // The Worm: down on the turf, a wave rolling through the body, and up again at the end.
      const down = Math.min(1, t / 0.6) * Math.min(1, Math.max(0, (len - t) / 0.7))
      const wave = Math.sin(t * Math.PI * 3)
      tgt[F.bp] = down * (1.42 + wave * 0.1)
      tgt[F.lift] = down * (0.12 + Math.max(0, wave) * 0.16)
      tgt[F.lean] = down * (-0.2 + wave * 0.25)
      legs(0, 0.05 + down * Math.max(0, -wave) * 0.5, 0, 0.05 + down * Math.max(0, -wave) * 0.5)
      arms(0.6 + down * 0.3, 1.6 - down * 0.4, 0.6 + down * 0.3, 1.6 - down * 0.4, 0.3, 0.3)
      break
    }
    case 11: {
      // Savage: sitting low, hands on the knees, a shimmy, then the hands swiping across.
      const k = Math.sin(w)
      stance(0.8 + Math.abs(k) * 0.04, 0.45, 0.25, 0.25)
      tgt[F.spread] = 0.16
      tgt[F.roll] = k * 0.1
      if (bar % 2 === 0) tgt[F.knees] = 1
      else arms(1.2, 0.4, 1.2, 0.4, 0.1 + k * 0.6, 0.1 - k * 0.6)
      break
    }
    case 12: {
      // Sneeze: winding up (head back, hands to the face) ... then the sneeze, folding forward.
      const u = (t % 2.2) / 2.2
      if (u < 0.55) {
        const a = u / 0.55
        stance(0.98, -0.05 - a * 0.25, 0.05, 0.05)
        arms(1.8 + a * 0.5, 2.1, 0.3, 0.3, -0.05, 0.1)
      } else if (u < 0.65) {
        stance(0.9, 0.75, 0.15, 0.05)
        arms(1.4, 0.4, 1.4, 0.4, -0.1, -0.1)
        tgt[F.lift] = 0.04
      } else {
        stance(0.96, 0.2, 0.08, 0.08)
        arms(2.0, 2.3, 0.2, 0.3, -0.2, 0.1) // a wipe of the nose
      }
      break
    }
    case 13: {
      // Out West: thumbs in the belt, a heel-toe step and a little hop, side to side.
      const k = Math.sin(w * 0.5)
      const kL = Math.max(0, k)
      const kR = Math.max(0, -k)
      legs(0.05 + kL * 0.45, 0.15 + kL * 0.05, 0.05 + kR * 0.45, 0.15 + kR * 0.05)
      tgt[F.lift] = Math.abs(s1) * 0.05
      arms(0.15, 1.7, 0.15, 1.7, 0.45, 0.45)
      tgt[F.lean] = -0.05
      tgt[F.twist] = k * 0.2
      break
    }
    case 14: {
      // Jabba Switchway: jump the feet apart and together, the arms crossing low then flung wide.
      const k = sq(w, 3)
      const open = 0.5 + 0.5 * k
      legs(0.08, 0.25, 0.08, 0.25)
      tgt[F.spread] = 0.03 + open * 0.28
      tgt[F.lift] = Math.abs(Math.sin(w)) * 0.06
      arms(0.6, 0.15, 0.6, 0.15, -0.45 + open * 1.2, -0.45 + open * 1.2)
      tgt[F.lean] = 0.1
      break
    }
    case 15: {
      // Hype: running in place, bent over, fists pumping; a fist thrown up every other bar.
      const up = Math.max(0, s1)
      const dn = Math.max(0, -s1)
      legs(0.25 + up * 0.35, 0.4 + up * 0.6, 0.25 + dn * 0.35, 0.4 + dn * 0.6)
      tgt[F.lean] = 0.35
      if (bar % 2 === 1 && Math.sin(w * 0.25) > 0) arms(0.6, 1.5, 3.0, 0.15, 0.2, 0.2)
      else arms(0.7 + s1 * 0.5, 1.6, 0.7 - s1 * 0.5, 1.6, 0.15, 0.15)
      tgt[F.head] = Math.sin(w * 0.5) * 0.15
      break
    }
    case 16: {
      // Stay Afloat: treading water, arms going round like a swimmer, bobbing.
      const a = t * BEAT * 0.9
      stance(0.95 - Math.abs(Math.sin(a)) * 0.06, 0.2, 0.1, 0.1)
      arms(Math.PI / 2 + Math.sin(a) * 1.3, 0.25, Math.PI / 2 - Math.sin(a) * 1.3, 0.25, 0.3 + Math.cos(a) * 0.2, 0.3 - Math.cos(a) * 0.2)
      tgt[F.twist] = Math.sin(a) * 0.3
      break
    }
    default: {
      // Scenario: arms swinging low and the hips with them, then both arms up and pointing.
      const k = Math.sin(w * 0.5)
      stance(0.92 - Math.abs(s1) * 0.05, 0.15, 0.1 + k * 0.1, 0.1 - k * 0.1)
      if (bar % 2 === 1 && (t % 2) > 1.2) arms(2.7, 0.1, 2.7, 0.1, 0.4, 0.4)
      else arms(0.3 + tri(w * 0.5) * 0.7, 0.4, 0.3 - tri(w * 0.5) * 0.7, 0.4, 0.15, 0.15)
      tgt[F.roll] = k * 0.1
      tgt[F.twist] = -k * 0.25
      break
    }
  }
}
/** The arm fields, kept while the legs walk (a dancer who moves keeps dancing from the waist up). */
const ARM_F = [F.tL, F.abL, F.elL, F.tR, F.abR, F.elR, F.head] as const
const armKeep = new Float32Array(ARM_F.length)
function dance(p: Player, i: number, d: number, t: number, len: number, dt: number) {
  dancePose(d, t, len)
  const speed = Math.hypot(p.vx, p.vz)
  if (speed > 1.0 && d !== 10) {
    for (let j = 0; j < ARM_F.length; j++) armKeep[j] = tgt[ARM_F[j]]
    gait[i] += dt * Math.PI * 2 * (0.9 + speed * 0.17)
    gaitPose(p, gait[i], speed, false)
    for (let j = 0; j < ARM_F.length; j++) tgt[ARM_F[j]] = armKeep[j]
  }
}

/** The holder on a field goal: down on his right knee, left foot forward, a finger on the ball (D60). */
function holdPose() {
  tgt[F.H] = 0
  tgt[F.aL] = 1.45
  tgt[F.kL] = 1.55
  tgt[F.aR] = 0.15
  tgt[F.kR] = 1.75
  tgt[F.lean] = 0.45
  arms(1.0, 0.4, 0.7, 0.2, 0.1, -0.15)
}

/** A kicker's or punter's leg through the ball: `u` seconds since contact (≤ 0: the plant). */
function kickPose(u: number) {
  tgt[F.H] = 0
  const through = Math.max(0, Math.min(1, (u + 0.08) / 0.16))
  const settle = Math.max(0, Math.min(1, (u - 0.3) / 0.3))
  tgt[F.aR] = (-0.7 + 2.5 * through) * (1 - settle) + 0.1 * settle
  tgt[F.kR] = (1.2 - 1.1 * through) * (1 - settle) + 0.2 * settle
  tgt[F.aL] = -0.05
  tgt[F.kL] = 0.25
  tgt[F.lean] = -0.15 * through * (1 - settle)
  // Arms out for balance; the left one swings across.
  arms(1.2, 0.2, 0.6, 0.3, 1.0, 0.9)
}

// ── Going down and getting up (D57) ─────────────────────────────────────────────────────────────────
/** Clock time each player went down (−1: on his feet). */
const downAt = new Float32Array(MAX).fill(-1)
/** Seconds from upright to flat on the turf (a topple, speeding up like a fall), by how he was
 *  tackled (D80): legs taken out pitch him over fastest, a big hit next; a spin takes longest. */
const FALL_T: Record<DownLook, number> = { fall: 0.5, big: 0.36, side: 0.45, spin: 0.62, trip: 0.32, held: 0.55 }
/** The last seconds of the down time, spent getting up (a push up through a kneel). */
const RISE_T = 0.6
/** Extra yaw while down: a spin tackle turns him as he falls (D80). */
const downTurn = new Float32Array(MAX)

/** Stood up in a gang tackle (D80), before the pile takes him down: the runner leans back with both
 *  arms round the ball; tacklers drive in with their arms wrapped. `u` 0…1 through the hold. */
function heldUpPose(carrier: boolean, u: number) {
  const w = Math.sin(u * Math.PI * 3) * 0.08
  if (carrier) {
    arms(1.0, 1.6, 1.1, 1.5, -0.05, -0.05)
    tgt[F.lean] = -0.1 - 0.15 * u + w
    tgt[F.aL] = 0.35
    tgt[F.kL] = 0.5
    tgt[F.aR] = -0.25
    tgt[F.kR] = 0.25
  } else {
    arms(1.45, 0.9, 1.45, 0.9, 0.35, 0.35)
    tgt[F.lean] = 0.55 + w
    tgt[F.aL] = -0.35
    tgt[F.kL] = 0.6
    tgt[F.aR] = 0.45
    tgt[F.kR] = 0.7
  }
  tgt[F.bp] = 0
  tgt[F.lift] = 0
  tgt[F.roll] = 0
}

/** The pose of a player on the ground, `age` seconds after he went down. Sets bp/lift/roll for
 *  drawing, and his extra turn in `downTurn[i]`. */
function downPose(p: Player, age: number, i: number, carrier: boolean) {
  const look: DownLook = p.downLook ?? 'fall'
  const delay = p.downDelay || 0
  downTurn[i] = 0
  if (age < delay && p.downT >= RISE_T) {
    heldUpPose(carrier, age / Math.max(0.01, delay))
    return
  }
  age -= delay
  const fwd = p.fall >= 0
  const flat = fwd ? Math.PI / 2 - 0.12 : -(Math.PI / 2 - 0.22)
  const fallU = Math.min(1, age / FALL_T[look])
  const riseU = Math.min(1, p.downT / RISE_T)
  const ease = riseU * riseU * (3 - 2 * riseU)
  // How far over he is: 0 standing … 1 flat. Falling: gravity, slow then fast. Rising: eased.
  const over = Math.min(fallU * fallU, ease)
  tgt[F.bp] = flat * over
  tgt[F.lift] = (fwd ? 0.18 : 0.2) * over
  tgt[F.roll] = 0
  const side = p.downSide || 1
  if (look === 'side') {
    // Hit from the side at speed: he goes over sideways, away from the man who hit him, and ends up
    // half on his side.
    tgt[F.roll] = side * 1.15 * over
    tgt[F.bp] = flat * over * 0.45
    tgt[F.lift] = 0.22 * over
  } else if (look === 'spin') {
    // Twisted round by the hit as he goes down, then flat.
    const turn = 1 - (1 - fallU) * (1 - fallU)
    downTurn[i] = -side * 1.9 * turn * ease
    tgt[F.roll] = side * 0.5 * over * (1 - fallU * 0.6)
  } else if (look === 'big') {
    // Knocked back: the feet come off the ground first.
    tgt[F.lift] = (0.2 + 0.25 * Math.sin(Math.PI * fallU)) * over
  } else if (look === 'trip') {
    // Legs taken out: he pitches forward over the tackler.
    tgt[F.lift] = (0.18 + 0.2 * Math.sin(Math.PI * fallU)) * over
  }
  if (p.downT < RISE_T) {
    // Getting up: knees under him, hands pushing off the turf, chest up last.
    tgt[F.kL] = tgt[F.kR] = 1.7 * ease
    tgt[F.aL] = tgt[F.aR] = 1.3 * ease
    arms(0.4 + 0.9 * ease, 0.3, 0.4 + 0.9 * ease, 0.3, 0.2, 0.2)
    tgt[F.lean] = 0.5 * ease
  } else if (fallU < 1) {
    // On the way down: arms out to break the fall (forward), or flung back and wide (backward).
    if (look === 'big') arms(0.6, 0.6, 0.6, 0.6, 1.3, 1.3)
    else if (look === 'trip') arms(2.6, 0.1, 2.6, 0.1, 0.2, 0.2)
    else if (look === 'side' || look === 'spin') arms(side > 0 ? 0.9 : 2.0, 0.4, side > 0 ? 2.0 : 0.9, 0.4, side > 0 ? 0.3 : 1.2, side > 0 ? 1.2 : 0.3)
    else if (fwd) arms(2.2, 0.3, 2.2, 0.3, 0.25, 0.25)
    else arms(1.1, 0.5, 1.1, 0.5, 0.9, 0.9)
    tgt[F.kL] = look === 'trip' ? 0.1 : look === 'big' ? 0.9 : 0.5
    tgt[F.kR] = look === 'trip' ? 0.2 : look === 'big' ? 0.7 : 0.3
    tgt[F.lean] = look === 'big' ? -0.3 : fwd ? 0.25 : -0.15
  } else if (fwd) {
    // Face down: one arm under him, legs trailing.
    arms(2.6, 0.4, 1.0, 0.6, 0.4, 0.3)
    tgt[F.aL] = 0.1
    tgt[F.aR] = 0.4
    tgt[F.kL] = 0.2
    tgt[F.kR] = 0.9
    tgt[F.lean] = 0
  } else {
    // On his back: knees up, arms out.
    arms(1.4, 0.3, 0.9, 0.6, 0.9, 0.7)
    tgt[F.aL] = 0.7
    tgt[F.aR] = 0.35
    tgt[F.kL] = 1.3
    tgt[F.kR] = 0.6
    tgt[F.lean] = 0
  }
}

/**
 * Hands on the knees: solve one arm (shoulder → elbow → glove) so the glove rests on the top of the
 * thigh just above the knee, for the hips, lean and legs as drawn. Returns [world angle, abduction,
 * elbow] in the rig's conventions (side 1 = his left).
 */
const ikOut = [0, 0, 0]
function kneeArm(side: number, H: number, lean: number, a: number, spread: number, sw: number): number[] {
  // Target: 85% down the thigh, on top of it, in the root frame (y up, z forward).
  const tx = side * (HIP_W * sw + THIGH * 0.85 * Math.sin(spread))
  const ty = H - 0.02 - 0.85 * THIGH * Math.cos(a) + 0.07
  const tz = 0.85 * THIGH * Math.sin(a) + 0.05
  // Shoulder.
  const L = TORSO - 0.1
  const sx = side * SHOULDER_W * sw
  const sy = H + L * Math.cos(lean)
  const sz = L * Math.sin(lean)
  // Into the chest's frame (undo the lean about x).
  const vx = tx - sx
  const wy = ty - sy
  const wz = tz - sz
  const cy = wy * Math.cos(lean) + wz * Math.sin(lean)
  const cz = -wy * Math.sin(lean) + wz * Math.cos(lean)
  // Abduction tilts the arm's plane toward the target; then a 2-bone solve in that plane.
  const gam = Math.atan2(vx, -cy)
  const Y = -Math.hypot(vx, cy)
  const Z = cz
  const U = UPPER
  const Fl = FORE + 0.02
  const d = Math.min(U + Fl - 0.001, Math.max(0.05, Math.hypot(Y, Z)))
  const cosE = (U * U + Fl * Fl - d * d) / (2 * U * Fl)
  const el = Math.PI - Math.acos(Math.max(-1, Math.min(1, cosE)))
  const phi = Math.atan2(Z, -Y)
  const th = phi - Math.atan2(Fl * Math.sin(el), U + Fl * Math.cos(el))
  ikOut[0] = th - lean
  ikOut[1] = gam * side
  ikOut[2] = el
  return ikOut
}

// ── Jersey numbers (D60) ─────────────────────────────────────────────────────────────────────────────
// One instanced quad per digit, front and back of every jersey (one more draw call for all 22). The
// digits come from a 10-cell atlas; each instance picks its cell with a `digit` attribute.
const NUM_PER = 4
function digitAtlas(): THREE.CanvasTexture {
  const W = 96
  const Hh = 128
  const cv = document.createElement('canvas')
  cv.width = W * 10
  cv.height = Hh
  const g = cv.getContext('2d')!
  g.fillStyle = '#ffffff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `900 ${Hh * 0.92}px "Arial Black", "Arial Narrow", Impact, sans-serif`
  for (let d = 0; d < 10; d++) {
    g.save()
    // Block numbers: tall and a little narrow, like the real ones.
    g.translate(W * d + W / 2, Hh / 2 + 4)
    g.scale(0.82, 1)
    g.fillText(String(d), 0, 0)
    g.restore()
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
function numberMaterial(): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ map: digitAtlas(), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'attribute float digit;\n' +
      sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv.x = (vMapUv.x + digit) / 10.0;\n#endif')
  }
  return mat
}
/** The torso's front surface (z) at height ~0.32 and across-offset x, before the build scale. */
const TORSO_R = 0.237
const TORSO_D = 0.66
function torsoZ(x: number): number {
  return TORSO_D * Math.sqrt(Math.max(0.0001, TORSO_R * TORSO_R - x * x))
}
function torsoTilt(x: number): number {
  return Math.atan((TORSO_D * x) / Math.sqrt(Math.max(0.0001, TORSO_R * TORSO_R - x * x)))
}

/**
 * A soft round shadow under each player (D62): grounds the bodies on the grass for one draw call. A flat
 * disc (radius 0.5, facing up) whose darkness fades out to the rim through per-vertex alpha.
 */
function shadowGeo(): THREE.BufferGeometry {
  const rings: [number, number][] = [[0, 0.42], [0.25, 0.36], [0.4, 0.22], [0.5, 0]]
  const seg = 24
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  pos.push(0, 0, 0)
  col.push(0, 0, 0, rings[0][1])
  for (let r = 1; r < rings.length; r++) {
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2
      pos.push(Math.cos(a) * rings[r][0], 0, Math.sin(a) * rings[r][0])
      col.push(0, 0, 0, rings[r][1])
    }
  }
  for (let k = 0; k < seg; k++) idx.push(0, 1 + ((k + 1) % seg), 1 + k)
  for (let r = 1; r < rings.length - 1; r++) {
    const a0 = 1 + (r - 1) * seg
    const b0 = 1 + r * seg
    for (let k = 0; k < seg; k++) {
      const k1 = (k + 1) % seg
      idx.push(a0 + k, a0 + k1, b0 + k, a0 + k1, b0 + k1, b0 + k)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4))
  g.setIndex(idx)
  return g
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

/** Shiny parts (D120): Phong highlights from the sun; everything else is Lambert (matte, cheaper). */
const SHEEN: Record<string, THREE.MeshPhongMaterialParameters> = {
  helmet: { shininess: 90, specular: new THREE.Color('#8a8a8a') },
  mask: { shininess: 50, specular: new THREE.Color('#9a9a9a') },
  pelvis: { shininess: 14, specular: new THREE.Color('#2a2a2a') },
  thigh: { shininess: 14, specular: new THREE.Color('#2a2a2a') },
  shoe: { shininess: 30, specular: new THREE.Color('#3a3a3a') },
}

export function Players({ runner, hideId }: { runner: GameRunner; hideId: number }) {
  const refs = useRef<Record<string, THREE.InstancedMesh | null>>({})
  const numsRef = useRef<THREE.InstancedMesh | null>(null)
  const shadowRef = useRef<THREE.InstancedMesh | null>(null)
  const shadow = useMemo(
    () => ({
      geo: shadowGeo(),
      mat: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    }),
    [],
  )
  const num = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1)
    const digit = new THREE.InstancedBufferAttribute(new Float32Array(MAX * NUM_PER), 1)
    geo.setAttribute('digit', digit)
    return { geo, digit, mat: numberMaterial() }
  }, [])
  const gl = useThree((st) => st.gl)
  useEffect(() => {
    // With real shadows (D120) the blob under each player is only a soft contact shade.
    shadow.mat.opacity = gl.shadowMap.enabled ? 0.5 : 1
  }, [gl, shadow])
  const colorsApplied = useRef('')
  const clock = useRef(0)
  const psKey = useRef(-1)
  const psStart = useRef(0)
  const mats = useMemo(() => {
    const out: Record<string, THREE.Material> = {}
    // Graphics pass (D120): painted helmets shine, face masks have a metal glint, pants a satin sheen;
    // jerseys, skin and socks stay matte.
    for (const k of Object.keys(PARTS)) out[k] = SHEEN[k] ? new THREE.MeshPhongMaterial(SHEEN[k]) : new THREE.MeshLambertMaterial()
    return out
  }, [])

  useFrame((_, dtRaw) => {
    const dt = Math.min(0.05, dtRaw)
    clock.current += dt
    const now = clock.current
    const s = runner.state
    const ps = s.players
    // In a replay (D118) everyone is seen, the human's own player too.
    // So is everyone while the camera watches a celebration (D119).
    const hidden = runner.replaying || (s.celebration?.dance ?? -1) >= 0 ? -1 : hideId
    const key = ps.map((p) => p.team + (p.onField ? 'y' : 'n')).join('') + hidden
    const recolor = key !== colorsApplied.current
    colorsApplied.current = key
    const c = new THREE.Color()
    const counters: Record<string, number> = {}
    for (const k of Object.keys(PARTS)) counters[k] = 0
    let numN = 0
    const nums = numsRef.current
    let shN = 0
    const shadows = shadowRef.current
    const presnap = (s.phase === 'presnap' || s.phase === 'huddle') && !!s.play && !s.play.special
    // How long this presnap has run, and how long until a computer snap (a human QB snaps when he likes).
    if (s.phase === 'presnap' && s.play && psKey.current !== s.play.noise) {
      psKey.current = s.play.noise
      psStart.current = now
    }
    const psT = now - psStart.current
    const offQb = ps.find((q) => q.onField && q.team === s.sit.possession && q.ai.tag === 'QB')
    const until = offQb?.human ? Infinity : s.timer
    const k = 1 - Math.exp(-dt * 14)

    for (let i = 0; i < ps.length && i < MAX; i++) {
      const p = ps[i]
      const show = p.onField && p.id !== hidden
      const pos = runner.playerPos(i, tmpPos)
      // Target pose.
      setStand()
      if (s.phase === 'live') livePose(s, p, i, now, dt)
      else if (presnap && s.phase === 'presnap' && Math.hypot(p.vx, p.vz) < 1.2) presnapPose(s, p, now, psT, until)
      else {
        const sp = Math.hypot(p.vx, p.vz)
        gait[i] += dt * Math.PI * 2 * (0.9 + sp * 0.17)
        if (sp > 0.25) gaitPose(p, gait[i], sp, false)
        else if ((s.phase === 'dead' || s.phase === 'huddle') && p.downT <= 0) {
          // Standing between plays (D68): hands on the hips, hands on the knees for a breather, or loose.
          const h = trait(p, 15)
          if (h < 0.35) arms(0.1, 1.9, 0.1, 1.9, 0.6, 0.6)
          else if (h < 0.5) {
            stance(0.84, 0.62, 0.2, 0.08)
            tgt[F.knees] = 1
          } else arms(0.2, 0.35, 0.2, 0.35)
          tgt[F.lean] += Math.sin(now * 1.7 + p.id) * 0.015
        }
        // The holder kneels at his spot before the snap.
        if (s.phase === 'presnap' && p.ai.tag === 'HOLD' && (s.play?.special === 'fg' || s.play?.special === 'xp')) holdPose()
        if (s.phase === 'presnap' && p.ai.gest && p.team !== s.sit.possession) {
          // Walking and talking.
          if (p.ai.gest === 1) {
            tgt[F.tR] = 1.5
            tgt[F.abR] = 0.55
            tgt[F.elR] = 0.05
          } else if (p.ai.gest === 2) arms(2.6, 0.4, 2.6, 0.4, 0.3, 0.3)
        }
      }
      // Celebrating (D119): the hero and the teammates who've joined him dance.
      const dn = danceOf(s, p.id)
      if (dn >= 0 && p.downT <= 0) dance(p, i, dn, s.celebration!.t, CELEBRATE.len, dt)
      // Down on the turf (tackled, dove, stumbled), in any phase: the whistle mustn't stand him up.
      if (p.downT > 0) {
        if (downAt[i] < 0) downAt[i] = now
        downPose(p, now - downAt[i], i, s.ball.carrier === p.id)
      } else {
        downAt[i] = -1
        downTurn[i] = 0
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
      // The fall itself is timed (downPose), not smoothed: smoothing would turn a topple into a slump.
      if (p.downT > 0) {
        cur[o + F.bp] = tgt[F.bp]
        cur[o + F.lift] = tgt[F.lift]
        cur[o + F.roll] = tgt[F.roll]
      }
      if (!show) {
        hideAll(i)
        continue
      }
      if (shadows) {
        // Round under his feet; long and along his body when he's on the ground; fading as he leaves it.
        const down = p.downT > 0 ? Math.min(1, Math.abs(cur[o + F.bp]) / 1.2) : 0
        const air = Math.max(0.35, 1 - pos.y * 0.6)
        const along = 1.05 + down * 1.3
        m.makeRotationY(p.yaw)
        m.setPosition(pos.x + Math.sin(p.yaw) * down * 0.6 * p.fall, 0.015, pos.z + Math.cos(p.yaw) * down * 0.6 * p.fall)
        m.multiply(sc.makeScale(1.05 * air, 1, along * air))
        shadows.setMatrixAt(shN++, m)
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
      root.multiply(r.makeRotationY(yawDraw + spinAngle(p) + downTurn[i]))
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
      // Numbers, front and back, following the curve of the jersey.
      if (nums) {
        const str = String(p.num ?? 0)
        for (const backSide of [false, true]) {
          const h = backSide ? 0.25 : 0.19
          const w = h * 0.62
          const y = backSide ? 0.31 : 0.3
          for (let k2 = 0; k2 < str.length && numN < MAX * NUM_PER; k2++) {
            const read = (k2 - (str.length - 1) / 2) * w * 0.92
            const x = backSide ? -read : read
            const z = torsoZ(x) + 0.012
            const tilt = torsoTilt(x)
            m.copy(chest).multiply(sc.makeScale(sw, 1, sw)).multiply(t.makeTranslation(x, y, backSide ? -z : z))
            m.multiply(r.makeRotationY(backSide ? Math.PI - tilt : tilt)).multiply(limb.makeScale(w, h, 1))
            nums.setMatrixAt(numN, m)
            num.digit.setX(numN, +str[k2])
            if (recolor) {
              c.set(TEAM_COLORS[p.team].numbers)
              nums.setColorAt(numN, c)
            }
            numN++
          }
        }
      }
      const head = () => m.copy(chest).multiply(t.makeTranslation(0, TORSO + 0.2, 0.03)).multiply(r.makeRotationX(neck)).multiply(r.makeRotationY(headYaw))
      place('helmet', i, p, recolor, c, head)
      place('mask', i, p, recolor, c, head)
      // Legs (side −1 = the player's right, at −x when he faces +z).
      for (const side of [1, -1]) {
        const a = side === 1 ? aL : aR
        const kn = side === 1 ? kL : kR
        limb.copy(hip).multiply(t.makeTranslation(side * HIP_W * sw, -0.02, 0)).multiply(r.makeRotationZ(side * cur[o + F.spread])).multiply(r.makeRotationX(-a))
        place('thigh', i, p, recolor, c, () => m.copy(limb).multiply(sc.makeScale(sw, 1, sw)))
        place('stripe', i, p, recolor, c, () => m.copy(limb).multiply(sc.makeScale(sw, 1, sw)))
        limb.multiply(t.makeTranslation(0, -THIGH, 0)).multiply(r.makeRotationX(kn))
        place('shin', i, p, recolor, c, () => m.copy(limb))
        limb.multiply(t.makeTranslation(0, -SHIN, 0)).multiply(r.makeRotationX(a - kn))
        place('shoe', i, p, recolor, c, () => m.copy(limb).multiply(t.makeTranslation(0, -0.03, 0)))
      }
      // Arms: world angle → shoulder angle in the leaned torso's frame.
      const kw = cur[o + F.knees]
      for (const side of [1, -1]) {
        let tw = cur[o + (side === 1 ? F.tL : F.tR)]
        let ab = cur[o + (side === 1 ? F.abL : F.abR)]
        let el = cur[o + (side === 1 ? F.elL : F.elR)]
        if (kw > 0.01) {
          const ik = kneeArm(side, H, lean, side === 1 ? aL : aR, cur[o + F.spread], sw)
          tw += (ik[0] - tw) * kw
          ab += (ik[1] - ab) * kw
          el += (ik[2] - el) * kw
        }
        const th = tw + lean
        limb.copy(chest).multiply(t.makeTranslation(side * SHOULDER_W * sw, TORSO - 0.1, 0))
        limb.multiply(r.makeRotationZ(side * ab)).multiply(r.makeRotationX(-th))
        place('upper', i, p, recolor, c, () => m.copy(limb))
        place('band', i, p, recolor, c, () => m.copy(limb))
        limb.multiply(t.makeTranslation(0, -UPPER, 0)).multiply(r.makeRotationX(-el))
        place('fore', i, p, recolor, c, () => m.copy(limb))
        place('glove', i, p, recolor, c, () => m.copy(limb).multiply(t.makeTranslation(0, -FORE - 0.02, 0)))
        if (side === -1) {
          // The tuck: in the crook of the right arm, against the ribs.
          anchorV.set(0, -FORE * 0.45, 0.06).applyMatrix4(limb)
          BALL_ANCHOR[i * 4] = anchorV.x
          BALL_ANCHOR[i * 4 + 1] = anchorV.y
          BALL_ANCHOR[i * 4 + 2] = anchorV.z
          BALL_ANCHOR[i * 4 + 3] = 1
        }
      }
    }
    if (shadows) {
      for (let j = shN; j < shadows.count; j++) shadows.setMatrixAt(j, HIDDEN)
      shadows.instanceMatrix.needsUpdate = true
    }
    if (nums) {
      for (let j = numN; j < nums.count; j++) nums.setMatrixAt(j, HIDDEN)
      nums.instanceMatrix.needsUpdate = true
      num.digit.needsUpdate = true
      if (recolor && nums.instanceColor) nums.instanceColor.needsUpdate = true
    }
    for (const key2 of Object.keys(PARTS)) {
      const mesh = refs.current[key2]
      if (!mesh) continue
      // Draw only the instances used this frame (D99: the bench takes none).
      mesh.count = counters[key2]
      mesh.instanceMatrix.needsUpdate = true
      if (recolor && mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }

    function hideAll(_i: number) {
      // Off the field: no instances at all (D99); the used ones are packed and the count cut to them.
      BALL_ANCHOR[_i * 4 + 3] = 0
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
  }, -1) // before the ball (it reads BALL_ANCHOR from this frame)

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
          castShadow
        />
      ))}
      <instancedMesh ref={shadowRef} args={[shadow.geo, shadow.mat, MAX]} frustumCulled={false} renderOrder={1} />
      <instancedMesh
        ref={(el) => {
          numsRef.current = el
          if (el && !el.instanceColor) el.setColorAt(0, new THREE.Color('#ffffff'))
        }}
        args={[num.geo, num.mat, MAX * NUM_PER]}
        frustumCulled={false}
      />
    </group>
  )
}
