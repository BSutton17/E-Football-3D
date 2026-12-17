// D127: a full skeleton for the players, made for the dances (and ready for anything else that needs
// more than the gameplay rig's 19 channels). A pose says where the hands and feet GO, not how the
// joints bend: two-bone IK finds the elbows and knees, so a planted foot stays planted while the hips
// bounce, and a hand on the forehead stays on the forehead while the body sways. Poses come from
// keyframe clips (dances.ts) through Catmull-Rom curves, and a spring per channel lays a little
// physics on top: the hands and the head lag and overshoot, the hips settle, nothing ever pops.
//
// Frames: the BODY frame stands on the grass under the player, x to his left, y up, z ahead (unscaled
// yards; the renderer scales by his height). Hands are given in the CHEST frame and feet in the body
// frame, with x measured OUTWARD from the middle for each side, so a left and a right pose mirror by
// swapping the two sides. Angles are radians.
import * as THREE from 'three'

// Segment lengths (the same as the gameplay rig in Players.tsx).
export const SK = {
  THIGH: 0.46,
  SHIN: 0.46,
  FOOT_H: 0.07,
  TORSO: 0.62,
  UPPER: 0.3,
  FORE: 0.28,
  HIP_W: 0.13,
  SHOULDER_W: 0.38,
} as const

/** The pose channels. */
export const C = {
  /** Pelvis position in the body frame (H = its height over the grass). */
  px: 0, pz: 1, H: 2,
  /** The whole body turning about the pelvis: flips, the worm, spins. */
  bPitch: 3, bRoll: 4, bYaw: 5,
  /** The pelvis. */
  pPitch: 6, pRoll: 7, pYaw: 8,
  /** The chest on the spine (from the pelvis). */
  cPitch: 9, cRoll: 10, cYaw: 11,
  /** The head on the neck (pitch + = nodding down; the neck keeps the eyes level by itself). */
  hPitch: 12, hRoll: 13, hYaw: 14,
  /** Hands (wrists) in the chest frame, x outward; e = where the elbow points (0 back, π/2 out, π forward). */
  lhx: 15, lhy: 16, lhz: 17, le: 18,
  rhx: 19, rhy: 20, rhz: 21, re: 22,
  /** Ankles in the body frame (y over the planted height), x outward; k = knee out (+) or in (−);
   * a = toe turned out; p = toe down (+) or up (−). */
  lfx: 23, lfy: 24, lfz: 25, lk: 26, lfa: 27, lfp: 28,
  rfx: 29, rfy: 30, rfz: 31, rk: 32, rfa: 33, rfp: 34,
  /** D128: where each elbow (chest frame) and knee (body frame) points, as a direction (x outward). When
   * set (not zero) it overrides the angles above: tracked motion knows exactly where the joints went. */
  lpx: 35, lpy: 36, lpz: 37, rpx: 38, rpy: 39, rpz: 40,
  lqx: 41, lqy: 42, lqz: 43, rqx: 44, rqy: 45, rqz: 46,
  /** D131: the pelvis as a quaternion (x, y, z, w). When set (not zero) it overrides the pelvis angles:
   * tracked motion lies flat and turns upside down (the Worm), where angles lock up and spin. */
  qx: 47, qy: 48, qz: 49, qw: 50,
} as const
export const NC = 51

/** Channels that are whole-turn angles (a flip ends at −2π, the same as 0). */
const WRAP = [C.bPitch, C.bRoll, C.bYaw]
/** Channels that mirror by changing sign (left ↔ right). */
const NEG = [C.px, C.bRoll, C.bYaw, C.pRoll, C.pYaw, C.cRoll, C.cYaw, C.hRoll, C.hYaw]

/** Standing at ease. */
export const STAND = (() => {
  const p = new Float32Array(NC)
  p[C.H] = 0.97
  p[C.cPitch] = 0.05
  p[C.lhx] = p[C.rhx] = 0.43
  p[C.lhy] = p[C.rhy] = -0.02
  p[C.lhz] = p[C.rhz] = 0.05
  p[C.le] = p[C.re] = 0.25
  p[C.lfx] = p[C.rfx] = 0.15
  p[C.lk] = p[C.rk] = 0.12
  p[C.lfa] = p[C.rfa] = 0.15
  return p
})()

export function mirror(src: Float32Array, out = new Float32Array(NC)): Float32Array {
  out.set(src)
  for (let k = 0; k < 4; k++) {
    out[C.lhx + k] = src[C.rhx + k]
    out[C.rhx + k] = src[C.lhx + k]
  }
  for (let k = 0; k < 6; k++) {
    out[C.lfx + k] = src[C.rfx + k]
    out[C.rfx + k] = src[C.lfx + k]
  }
  for (let k = 0; k < 3; k++) {
    out[C.lpx + k] = src[C.rpx + k]
    out[C.rpx + k] = src[C.lpx + k]
    out[C.lqx + k] = src[C.rqx + k]
    out[C.rqx + k] = src[C.lqx + k]
  }
  for (const c of NEG) out[c] = -src[c]
  // A reflection left ↔ right keeps a turn about x (pitch) and reverses the turns about y and z.
  out[C.qy] = -src[C.qy]
  out[C.qz] = -src[C.qz]
  return out
}

/** b moved by whole turns to sit nearest a (so a blend from −2π to 0 doesn't spin back round). */
export function nearAngle(a: number, b: number): number {
  return b - Math.round((b - a) / (Math.PI * 2)) * Math.PI * 2
}

export function blendPose(a: Float32Array, b: Float32Array, w: number, out: Float32Array): Float32Array {
  for (let c = 0; c < NC; c++) out[c] = a[c] + (b[c] - a[c]) * w
  for (const c of WRAP) out[c] = a[c] + (nearAngle(a[c], b[c]) - a[c]) * w
  // The pelvis quaternion: q and −q are the same turn, so blend toward the nearer one.
  if (a[C.qx] * b[C.qx] + a[C.qy] * b[C.qy] + a[C.qz] * b[C.qz] + a[C.qw] * b[C.qw] < 0)
    for (let c = C.qx; c <= C.qw; c++) out[c] = a[c] + (-b[c] - a[c]) * w
  return out
}

// ---------------------------------------------------------------------------------------------------
// Springs: the physics on top of the keyframes.

/** Stiffness (rad/s) and damping ratio per channel: the hands and the head a little loose and bouncy,
 * the feet stiff (a planted foot mustn't slide), the hips in between. */
const OMEGA = new Float32Array(NC)
const ZETA = new Float32Array(NC)
for (let c = 0; c < NC; c++) {
  let w = 26
  let z = 0.9
  if (c >= C.lfx) [w, z] = [40, 1]
  else if (c >= C.lhx) [w, z] = [20, 0.62]
  else if (c >= C.hPitch) [w, z] = [15, 0.5]
  else if (c >= C.cPitch) [w, z] = [22, 0.75]
  OMEGA[c] = w
  ZETA[c] = z
}

export class PoseSprings {
  pos: Float32Array
  vel: Float32Array
  live: Uint8Array
  constructor(readonly n: number) {
    this.pos = new Float32Array(n * NC)
    this.vel = new Float32Array(n * NC)
    this.live = new Uint8Array(n)
  }
  /** Jump straight to a pose (the first frame), at rest. */
  set(i: number, p: Float32Array) {
    this.pos.set(p, i * NC)
    this.vel.fill(0, i * NC, i * NC + NC)
    this.live[i] = 1
  }
  /** tight: near-exact following (tracked motion already has its own follow-through). */
  step(i: number, target: Float32Array, dt: number, tight = false) {
    const o = i * NC
    const pos = this.pos
    const vel = this.vel
    for (const c of WRAP) pos[o + c] = nearAngle(target[c], pos[o + c])
    // Small steps: stiff springs on a slow frame would blow up.
    const n = Math.max(1, Math.ceil(dt / (1 / 120)))
    const h = dt / n
    for (let s = 0; s < n; s++) {
      for (let c = 0; c < NC; c++) {
        const w = tight ? 55 : OMEGA[c]
        const a = w * w * (target[c] - pos[o + c]) - 2 * (tight ? 1 : ZETA[c]) * w * vel[o + c]
        vel[o + c] += a * h
        pos[o + c] += vel[o + c] * h
      }
    }
  }
  view(i: number): Float32Array {
    return this.pos.subarray(i * NC, i * NC + NC)
  }
}

/**
 * Feet on the ground: a planted foot that the legs can't reach from where the hips are means the hips
 * come down (never that the foot floats or the leg stretches). Off when the body is turned over.
 */
export function groundContact(p: Float32Array, sw: number) {
  if (Math.abs(nearAngle(0, p[C.bPitch])) > 0.3 || Math.abs(nearAngle(0, p[C.bRoll])) > 0.3) return
  const reach = (SK.THIGH + SK.SHIN) * 0.995
  for (const side of [1, -1]) {
    const f = side === 1 ? C.lfx : C.rfx
    if (p[f + 1] > 0.03) continue
    p[f + 1] = Math.max(0, p[f + 1])
    // The hip joint, roughly (the pelvis's own tilt is small next to this).
    const hx = side * SK.HIP_W * sw + p[C.px]
    const dx = side * p[f] - hx
    const dz = p[f + 2] - p[C.pz]
    const flat = dx * dx + dz * dz
    if (flat >= reach * reach) continue
    const top = SK.FOOT_H + p[f + 1] + Math.sqrt(reach * reach - flat) + 0.02
    if (p[C.H] > top) p[C.H] = top
  }
}

// ---------------------------------------------------------------------------------------------------
// From a pose to the matrices of every body part.

export interface Rig {
  /** The body frame turned for flips (about the pelvis): everything below hangs off it. */
  body: THREE.Matrix4
  hip: THREE.Matrix4
  chest: THREE.Matrix4
  head: THREE.Matrix4
  /** [left, right]; each limb segment's pivot is at its top joint and it hangs down its −y. */
  thigh: [THREE.Matrix4, THREE.Matrix4]
  shin: [THREE.Matrix4, THREE.Matrix4]
  foot: [THREE.Matrix4, THREE.Matrix4]
  upper: [THREE.Matrix4, THREE.Matrix4]
  fore: [THREE.Matrix4, THREE.Matrix4]
}
const m4 = () => new THREE.Matrix4()
export function newRig(): Rig {
  return { body: m4(), hip: m4(), chest: m4(), head: m4(), thigh: [m4(), m4()], shin: [m4(), m4()], foot: [m4(), m4()], upper: [m4(), m4()], fore: [m4(), m4()] }
}

const vS = new THREE.Vector3()
const vT = new THREE.Vector3()
const vP = new THREE.Vector3()
const vM = new THREE.Vector3()
const vE = new THREE.Vector3()
const vU = new THREE.Vector3()
const vV = new THREE.Vector3()
const ax = new THREE.Vector3()
const ay = new THREE.Vector3()
const az = new THREE.Vector3()
const ra = new THREE.Matrix4()
const rb = new THREE.Matrix4()
const rp = new THREE.Matrix4()
const eu = new THREE.Euler()

/**
 * Two-bone IK: from the root joint S toward the target T with segments a and b, bending toward the
 * pole direction P. Writes the middle joint to M and the reached end to E (T itself, if in reach).
 */
export function twoBone(S: THREE.Vector3, T: THREE.Vector3, a: number, b: number, P: THREE.Vector3, M: THREE.Vector3, E: THREE.Vector3) {
  vU.subVectors(T, S)
  let d = vU.length()
  if (d < 1e-6) vU.set(0, -1, 0)
  else vU.divideScalar(d)
  d = Math.max(Math.abs(a - b) + 1e-3, Math.min(a + b - 1e-4, d))
  // The bend's direction: the pole, square to the line from S to T.
  vV.copy(P).addScaledVector(vU, -P.dot(vU))
  if (vV.lengthSq() < 1e-8) vV.set(0, 0, 1).addScaledVector(vU, -vU.z)
  vV.normalize()
  const cosA = Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)))
  const sinA = Math.sqrt(1 - cosA * cosA)
  M.copy(S).addScaledVector(vU, a * cosA).addScaledVector(vV, a * sinA)
  E.subVectors(S, M).addScaledVector(vU, d).normalize() // M → end, along the second bone
  E.multiplyScalar(b).add(M)
}

/** A segment's matrix: pivot at `from`, hanging (−y) toward `to`, its +z toward `front`. */
function segment(out: THREE.Matrix4, from: THREE.Vector3, to: THREE.Vector3, front: THREE.Vector3) {
  ay.subVectors(from, to).normalize()
  az.copy(front).addScaledVector(ay, -front.dot(ay))
  if (az.lengthSq() < 1e-8) az.set(1, 0, 0).cross(ay)
  az.normalize()
  ax.crossVectors(ay, az)
  out.makeBasis(ax, ay, az).setPosition(from)
}

const pq = new THREE.Quaternion()
/** The pelvis's turn: its quaternion when the pose has one (tracked dances, D131), else its angles. */
function pelvisRot(out: THREE.Matrix4, p: Float32Array) {
  const l2 = p[C.qx] * p[C.qx] + p[C.qy] * p[C.qy] + p[C.qz] * p[C.qz] + p[C.qw] * p[C.qw]
  if (l2 > 0.04) return out.makeRotationFromQuaternion(pq.set(p[C.qx], p[C.qy], p[C.qz], p[C.qw]).normalize())
  return rot(out, p[C.pPitch], p[C.pYaw], p[C.pRoll], 'YXZ')
}

function rot(out: THREE.Matrix4, x: number, y: number, z: number, order: THREE.EulerOrder) {
  return out.makeRotationFromEuler(eu.set(x, y, z, order))
}

/**
 * The matrices of every part for pose p, in the frame `world` (the player's spot, facing and height
 * scale). sw is his width (heavier men are wider at the hips and shoulders).
 */
export function buildRig(p: Float32Array, sw: number, world: THREE.Matrix4, out: Rig): Rig {
  const H = p[C.H]
  const px = p[C.px]
  const pz = p[C.pz]
  // Body: turned about the pelvis.
  out.body.copy(world).multiply(ra.makeTranslation(px, H, pz)).multiply(rot(rb, p[C.bPitch], p[C.bYaw], p[C.bRoll], 'YXZ')).multiply(ra.makeTranslation(-px, -H, -pz))
  // Pelvis (in the body frame first: the legs' IK runs there).
  const pelvisL = rb.makeTranslation(px, H, pz).multiply(pelvisRot(ra, p))
  out.hip.copy(out.body).multiply(pelvisL)
  out.chest.copy(out.hip).multiply(rot(ra, p[C.cPitch], p[C.cYaw], p[C.cRoll], 'XZY'))
  // The neck keeps the eyes up when the back bends forward.
  const neck = p[C.hPitch] - 0.7 * (p[C.cPitch] + p[C.pPitch])
  out.head.copy(out.chest).multiply(ra.makeTranslation(0, SK.TORSO + 0.2, 0.03)).multiply(rot(rb, neck, p[C.hYaw], p[C.hRoll], 'YXZ'))

  // Legs, in the body frame, then out to the world.
  const pelvisL2 = rp.makeTranslation(px, H, pz).multiply(pelvisRot(ra, p))
  for (let k = 0; k < 2; k++) {
    const side = k === 0 ? 1 : -1
    const f = k === 0 ? C.lfx : C.rfx
    vS.set(side * SK.HIP_W * sw, -0.02, 0).applyMatrix4(pelvisL2)
    vT.set(side * p[f], SK.FOOT_H + p[f + 1], p[f + 2])
    const q = k === 0 ? C.lqx : C.rqx
    if (p[q] * p[q] + p[q + 1] * p[q + 1] + p[q + 2] * p[q + 2] > 1e-4) vP.set(side * p[q], p[q + 1], p[q + 2])
    else {
      const ka = p[C.pYaw] * 0.5 + side * p[f + 3]
      vP.set(Math.sin(ka), 0.05, Math.cos(ka))
    }
    twoBone(vS, vT, SK.THIGH, SK.SHIN, vP, vM, vE)
    segment(out.thigh[k], vS, vM, vP)
    out.thigh[k].premultiply(out.body)
    segment(out.shin[k], vM, vE, vP)
    out.shin[k].premultiply(out.body)
    out.foot[k].copy(out.body).multiply(ra.makeTranslation(vE.x, vE.y, vE.z)).multiply(rot(rb, p[f + 5], side * p[f + 4], 0, 'YXZ')).multiply(ra.makeTranslation(0, -0.03, 0))
  }
  // Arms, in the chest frame.
  for (let k = 0; k < 2; k++) {
    const side = k === 0 ? 1 : -1
    const h = k === 0 ? C.lhx : C.rhx
    vS.set(side * SK.SHOULDER_W * sw, SK.TORSO - 0.1, 0)
    vT.set(side * p[h], p[h + 1], p[h + 2])
    const q = k === 0 ? C.lpx : C.rpx
    if (p[q] * p[q] + p[q + 1] * p[q + 1] + p[q + 2] * p[q + 2] > 1e-4) vP.set(side * p[q], p[q + 1], p[q + 2])
    else {
      const e = p[h + 3]
      vP.set(side * Math.sin(e), -0.35, -Math.cos(e))
    }
    twoBone(vS, vT, SK.UPPER, SK.FORE, vP, vM, vE)
    // The inside of the elbow faces away from where the elbow points.
    vP.negate()
    segment(out.upper[k], vS, vM, vP)
    out.upper[k].premultiply(out.chest)
    segment(out.fore[k], vM, vE, vP)
    out.fore[k].premultiply(out.chest)
  }
  return out
}
