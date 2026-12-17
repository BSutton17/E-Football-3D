// D127: the touchdown dances as keyframe clips for the skeleton (skeleton.ts), each built from its
// reference video (docs/Dances/*.mp4). A dance is a sequence of clips, each played some number of times;
// a clip is a list of keyed poses over one loop, joined by Catmull-Rom curves. A "mirror" clip gives only
// its first half: the second half is the same moves on the other side.
//
// Where things are, for reading the numbers (chest frame, yards; x outward from the middle):
//   shoulder (0.38, 0.52, 0)   chin (0.1, 0.7, 0.26)   eyes (0.14, 0.8, 0.26)   forehead (0.2, 0.88, 0.22)
//   top of the head (0.22, 0.98, 0.08)   chest front (0.16, 0.42, 0.28)   belly (0.05, 0.22, 0.25)
//   on the hip (0.3, 0.12, −0.02)   arm straight out (0.95, 0.5, 0.05)   straight up (0.3, 1.08, 0.1)
// A hand's numbers are the wrist; the glove reaches on past it along the forearm.
// Feet (body frame): standing (0.15, 0, 0); the hips' height H is 0.97 standing, about 1.0 straight.
import { C, NC, STAND, blendPose, mirror, nearAngle } from './skeleton'

type V = (number | undefined)[]
/** A pose, as the changes from the clip's base (which is the changes from standing). */
interface Over {
  H?: number
  px?: number
  pz?: number
  bp?: number
  br?: number
  by?: number
  pp?: number
  pr?: number
  py?: number
  cp?: number
  cr?: number
  cy?: number
  hp?: number
  hr?: number
  hy?: number
  /** Left and right hands: [x, y, z, elbow]. */
  L?: V
  R?: V
  /** Left and right feet: [x, y, z, knee, toe out, toe down]. */
  FL?: V
  FR?: V
}
interface ClipDef {
  len: number
  keys: [number, Over][]
  base?: Over
  mirror?: boolean
  /** Played once (no loop back to its first key). */
  once?: boolean
}
interface Clip {
  len: number
  once: boolean
  t: number[]
  p: Float32Array[]
}

const SCALAR: [keyof Over, number][] = [
  ['H', C.H], ['px', C.px], ['pz', C.pz], ['bp', C.bPitch], ['br', C.bRoll], ['by', C.bYaw],
  ['pp', C.pPitch], ['pr', C.pRoll], ['py', C.pYaw], ['cp', C.cPitch], ['cr', C.cRoll], ['cy', C.cYaw],
  ['hp', C.hPitch], ['hr', C.hRoll], ['hy', C.hYaw],
]
const VEC: [keyof Over, number][] = [['L', C.lhx], ['R', C.rhx], ['FL', C.lfx], ['FR', C.rfx]]

function apply(o: Over | undefined, out: Float32Array) {
  if (!o) return
  for (const [k, c] of SCALAR) {
    const v = o[k] as number | undefined
    if (v !== undefined) out[c] = v
  }
  for (const [k, c] of VEC) {
    const v = o[k] as V | undefined
    if (v) for (let j = 0; j < v.length; j++) if (v[j] !== undefined) out[c + j] = v[j]!
  }
}

function clip(d: ClipDef): Clip {
  const t: number[] = []
  const p: Float32Array[] = []
  for (const [at, o] of d.keys) {
    const q = new Float32Array(STAND)
    apply(d.base, q)
    apply(o, q)
    t.push(d.mirror ? at / 2 : at)
    p.push(q)
  }
  if (d.mirror) {
    const n = t.length
    for (let j = 0; j < n; j++) {
      t.push(t[j] + 0.5)
      p.push(mirror(p[j]))
    }
  }
  return { len: d.len, once: !!d.once, t, p }
}

const tmp = new Float32Array(NC)
const tmp2 = new Float32Array(NC)
const q0 = new Float32Array(NC)
const q2 = new Float32Array(NC)
const q3 = new Float32Array(NC)

/** A clip at time `time` (seconds into it). */
function sampleClip(c: Clip, time: number, out: Float32Array): Float32Array {
  const n = c.t.length
  if (n === 1) {
    out.set(c.p[0])
    return out
  }
  let u = time / c.len
  if (c.once) {
    u = Math.max(0, Math.min(1, u))
    if (u >= c.t[n - 1]) {
      out.set(c.p[n - 1])
      return out
    }
    if (u <= c.t[0]) {
      out.set(c.p[0])
      return out
    }
  } else u -= Math.floor(u)
  // The key at or before u (a loop's u before its first key belongs to the last key's span).
  let i = n - 1
  for (let j = 0; j < n; j++) if (c.t[j] <= u) i = j
  if (!c.once && u < c.t[0]) i = n - 1
  const at = (j: number) => (c.once ? Math.max(0, Math.min(n - 1, j)) : ((j % n) + n) % n)
  const t1 = c.t[i]
  let t2 = c.t[at(i + 1)]
  if (!c.once && i === n - 1) t2 += 1
  let uu = u
  if (!c.once && uu < t1) uu += 1
  const s = t2 > t1 ? (uu - t1) / (t2 - t1) : 0
  const p1 = c.p[i]
  // The neighbours, turned to sit near p1 where the angles wrap (a loop that spins doesn't spin back).
  q0.set(c.p[at(i - 1)])
  q2.set(c.p[at(i + 1)])
  q3.set(c.p[at(i + 2)])
  if (!c.once)
    for (const k of [C.bPitch, C.bRoll, C.bYaw]) {
      q2[k] = nearAngle(p1[k], q2[k])
      q0[k] = nearAngle(p1[k], q0[k])
      q3[k] = nearAngle(q2[k], q3[k])
    }
  const s2 = s * s
  const s3 = s2 * s
  for (let k = 0; k < NC; k++) {
    const a = q0[k]
    const b = p1[k]
    const cc = q2[k]
    const d = q3[k]
    out[k] = 0.5 * (2 * b + (cc - a) * s + (2 * a - 5 * b + 4 * cc - d) * s2 + (3 * b - a - 3 * cc + d) * s3)
  }
  return out
}

// ---------------------------------------------------------------------------------------------------
// The poses that come up again and again.

const HIP: V = [0.3, 0.12, -0.02, 1.55] // a hand on the hip, elbow out
const WIDE: V = [0.3, 0, 0.03, 0.5, 0.45] // a foot planted wide, knee and toe out
const FLAT: V = [0.15, 0, 0, 0.12, 0.15, 0]

interface DanceDef {
  seq: [ClipDef, number][]
  /** Walks with the legs when he moves (false: on the ground or in the air). */
  walk?: boolean
}

// 0 Floss: one arm straight out to the side, the other bent across the belly, both thrown to one side
// and then the other, the hips swinging the opposite way. Fast: about half a second a cycle.
const FLOSS: DanceDef = {
  seq: [[{
    len: 0.56, mirror: true, base: { H: 0.95, cp: 0.04 },
    keys: [
      [0, { L: [0.93, 0.42, 0.1, 0.2], R: [-0.06, 0.2, 0.27, 1.35], px: -0.06, pr: -0.08, cr: 0.1, hr: -0.06 }],
      [0.3, { L: [0.9, 0.4, 0.12, 0.2], R: [-0.04, 0.21, 0.27, 1.35], px: -0.065, pr: -0.09, cr: 0.11, hr: -0.06 }],
      [0.65, { L: [0.42, 0.3, 0.42, 0.6], R: [0.42, 0.3, 0.42, 0.6], H: 0.92 }],
    ],
  }, 1]],
}

// 1 Griddy: heel taps out in front on a skip, the other foot kicking up behind, arms pumping, bent at the
// waist; then the goggles: both hands in rings over the eyes, bouncing.
const GRIDDY: DanceDef = {
  seq: [
    [{
      len: 0.6, mirror: true, base: { H: 0.92, cp: 0.16 },
      keys: [
        [0, { FL: [0.12, 0, 0.32, 0.1, 0.1, -0.7], FR: [0.15, 0.08, -0.16, 0.1, 0.1, 0.4], H: 0.9, L: [0.36, 0.06, -0.2, 0.1], R: [0.24, 0.36, 0.33, 0.35], py: -0.14, cy: 0.22 }],
        [0.5, { FL: [0.13, 0.1, 0.06, 0.1, 0.1, 0.2], FR: [0.15, 0.03, 0.04], H: 0.97, L: [0.38, 0.16, 0.08], R: [0.38, 0.18, 0.1] }],
      ],
    }, 4],
    [{
      len: 1.2, base: { L: [0.13, 0.79, 0.27, 1.65], R: [0.13, 0.79, 0.27, 1.65], cp: 0.22, FL: WIDE, FR: WIDE },
      keys: [
        [0, { H: 0.86 }],
        [0.25, { H: 0.92, hr: 0.12 }],
        [0.5, { H: 0.86 }],
        [0.75, { H: 0.92, hr: -0.12 }],
      ],
    }, 1],
  ],
}

// 2 Billy Bounce: hopping from foot to foot, the free foot flicked back and out, bent arms swinging
// across, a crouch on each landing.
const BILLY: DanceDef = {
  seq: [[{
    len: 0.8, mirror: true, base: { cp: 0.16 },
    keys: [
      [0, { FL: [0.32, 0.3, -0.28, 0.6, 0.3, 0.6], FR: [0.14, 0, 0.02], H: 0.95, pr: -0.1, cr: 0.14, L: [0.16, 0.32, 0.36, 1.0], R: [0.42, 0.12, 0.18, 0.4], hr: 0.1 }],
      [0.5, { FL: [0.17, 0, 0.02], FR: [0.17, 0, 0.02], H: 0.85, L: [0.34, 0.16, 0.28, 0.6], R: [0.3, 0.22, 0.3, 0.7] }],
    ],
  }, 1]],
}

// 3 Take the L: the left hand an L on the forehead, the right on the belly, the left leg kicking out to
// the side again and again with a hop on the right.
const TAKE_L: DanceDef = {
  seq: [[{
    len: 0.6, base: { L: [0.2, 0.87, 0.22, 1.75], R: [0.03, 0.22, 0.26, 1.3], cp: 0.05 },
    keys: [
      [0, { FL: [0.52, 0.3, 0.06, 1.3, 0.6, 0.2], FR: [0.12, 0.05, 0], H: 0.98, pr: -0.13, cr: 0.17, hr: -0.12 }],
      [0.5, { FL: [0.22, 0.02, 0.02, 0.4], FR: [0.12, 0, 0], H: 0.86, pr: -0.04, cr: 0.06 }],
    ],
  }, 1]],
}

// 4 Smooth Moves: a wide squat, arms out, one arm swept over the head with a lean the other way; then a
// side step-touch with a salute at the forehead and the other hand on the hip.
const SMOOTH: DanceDef = {
  seq: [
    [{
      len: 1.2, mirror: true, base: { FL: [0.34, 0, 0.03, 0.55, 0.5], FR: [0.34, 0, 0.03, 0.55, 0.5], H: 0.84, cp: 0.1 },
      keys: [
        [0, { L: [0.76, 0.26, 0.26, 0.5], R: [0.76, 0.26, 0.26, 0.5], H: 0.8 }],
        [0.45, { L: [0.06, 1.0, 0.24, 1.2], R: [0.72, 0.18, 0.16, 0.4], px: 0.07, cr: 0.28, hr: 0.15, H: 0.86 }],
      ],
    }, 2],
    [{
      len: 1.0, base: { R: [0.22, 0.88, 0.22, 1.75], L: HIP, H: 0.92 },
      keys: [
        [0, { FL: [0.36, 0.03, 0.06, 0.3, 0.4, 0.35], FR: [0.13, 0, 0], px: -0.08, pr: 0.09, cr: -0.06 }],
        [0.25, { FL: [0.2, 0, 0.02], FR: [0.2, 0, 0.02], H: 0.88 }],
        [0.5, { FR: [0.36, 0.03, 0.06, 0.3, 0.4, 0.35], FL: [0.13, 0, 0], px: 0.08, pr: -0.09, cr: 0.06 }],
        [0.75, { FL: [0.2, 0, 0.02], FR: [0.2, 0, 0.02], H: 0.88 }],
      ],
    }, 2],
  ],
}

// 5 Orange Justice: a wide bouncing stance, knees knocking in and out, the arms swung down low in front,
// then out, down again and up over the head.
const ORANGE: DanceDef = {
  seq: [[{
    len: 1.0, base: { FL: [0.3, 0, 0.03, 0, 0.4], FR: [0.3, 0, 0.03, 0, 0.4] },
    keys: [
      [0, { L: [0.14, -0.04, 0.4, 0.3], R: [0.14, -0.04, 0.4, 0.3], FL: [, , , -0.55], FR: [, , , -0.55], H: 0.82, cp: 0.36 }],
      [0.25, { L: [0.76, 0.46, 0.3, 0.3], R: [0.76, 0.46, 0.3, 0.3], FL: [, , , 0.9], FR: [, , , 0.9], H: 0.9, cp: 0.1 }],
      [0.5, { L: [0.1, -0.02, 0.42, 0.3], R: [0.1, -0.02, 0.42, 0.3], FL: [, , , -0.55], FR: [, , , -0.55], H: 0.8, cp: 0.38 }],
      [0.75, { L: [0.3, 1.05, 0.15, 0.6], R: [0.3, 1.05, 0.15, 0.6], FL: [, , , 0.9], FR: [, , , 0.9], H: 0.92, cp: -0.05, hp: -0.2 }],
    ],
  }, 1]],
}

// 6 Twist: fists at the chest, the hips and knees twisting one way and the shoulders the other, the feet
// pivoting on the balls, a small bounce.
const TWIST: DanceDef = {
  seq: [[{
    len: 0.5, mirror: true, base: { L: [0.16, 0.42, 0.28, 1.4], R: [0.16, 0.42, 0.28, 1.4], FL: [0.16, 0, 0.02], FR: [0.16, 0, 0.02], cp: 0.12 },
    keys: [
      [0, { py: 0.45, cy: -0.4, FL: [, , , 0.5, 0.55, 0.2], FR: [, , , -0.35, -0.25, 0.2], H: 0.86, pr: 0.05 }],
      [0.5, { H: 0.92 }],
    ],
  }, 1]],
}

// 7 Groove Jam: arms up in a Y, swaying the hips on bouncing knees; then a hand on the hip and the other
// arm swung out and back in.
const GROOVE: DanceDef = {
  seq: [
    [{
      len: 1.0, mirror: true, base: { FL: WIDE, FR: WIDE, L: [0.64, 0.98, 0.12, 0.9], R: [0.64, 0.98, 0.12, 0.9] },
      keys: [
        [0, { px: 0.07, pr: -0.1, cr: 0.12, H: 0.86, hr: 0.1 }],
        [0.5, { H: 0.93 }],
      ],
    }, 2],
    [{
      len: 1.0, base: { FL: WIDE, FR: WIDE, L: HIP },
      keys: [
        [0, { R: [0.8, 0.48, 0.25, 0.3], H: 0.87, cr: -0.08 }],
        [0.5, { R: [0.06, 0.3, 0.36, 1.0], H: 0.92, cr: 0.05 }],
      ],
    }, 2],
  ],
}

// 8 Best Mates: a goofy jig, hopping on one foot with the other knee up, elbows out and hands flapping.
const MATES: DanceDef = {
  seq: [[{
    len: 0.8, mirror: true, base: { cp: 0.05 },
    keys: [
      [0, { FL: [0.12, 0.42, 0.22, 0.25, 0.2, 0.5], FR: [0.14, 0.09, 0], H: 1.06, L: [0.58, 0.56, 0.05, 1.7], R: [0.55, 0.36, 0.05, 1.7], hr: 0.16, cr: -0.08 }],
      [0.5, { FL: [0.15, 0.04, 0.02], FR: [0.14, 0, 0], H: 0.88, L: [0.55, 0.38, 0.05, 1.7], R: [0.58, 0.52, 0.05, 1.7] }],
    ],
  }, 1]],
}

// 9 Fresh: arms swinging bent at the sides, one knee dipping in with its heel up, a shuffle side to side.
const FRESH: DanceDef = {
  seq: [[{
    len: 0.8, mirror: true, base: { cp: 0.08 },
    keys: [
      [0, { L: [0.33, 0.28, 0.36, 0.2], R: [0.36, 0.1, -0.22, 0.1], FL: [0.12, 0.04, 0.04, -0.6, 0, 0.55], FR: [0.16, 0, 0], H: 0.87, pr: -0.08, py: 0.16, cy: -0.26, hr: 0.08 }],
      [0.5, { L: [0.38, 0.16, 0.1], R: [0.38, 0.16, 0.1], H: 0.93 }],
    ],
  }, 1]],
}

// 10 The Worm: arms swept up, a crouch, down onto the hands; then the wave along the ground, chest up,
// hips up, legs up; and back up onto the feet.
const PLANK: Over = { bp: 1.42, H: 0.3, cp: -0.1, FL: [0.1, -0.72, 0, 0, 0, 0.8], FR: [0.1, -0.72, 0, 0, 0, 0.8], L: [0.36, 0.45, 0.32, 0], R: [0.36, 0.45, 0.32, 0], hp: -0.3 }
const CROUCH: Over = { H: 0.74, cp: 0.5, L: [0.4, 0.36, 0.46, 0.2], R: [0.4, 0.36, 0.46, 0.2], FL: WIDE, FR: WIDE }
const KNEEL: Over = { H: 0.5, bp: 0.7, cp: 0.4, L: [0.36, 0.5, 0.42, 0.1], R: [0.36, 0.5, 0.42, 0.1], FL: [0.13, -0.05, -0.1, 0, 0, 0.6], FR: [0.13, -0.05, -0.1, 0, 0, 0.6] }
const WORM: DanceDef = {
  walk: false,
  seq: [
    [{ len: 1.0, once: true, keys: [[0, {}], [0.45, { L: [0.3, 1.05, 0.25, 0.8], R: [0.3, 1.05, 0.25, 0.8], hp: -0.25 }], [1, CROUCH]] }, 1],
    [{ len: 0.6, once: true, keys: [[0, CROUCH], [0.5, KNEEL], [1, PLANK]] }, 1],
    [{
      len: 0.9, base: PLANK,
      keys: [
        [0, { cp: -0.85, H: 0.26, bp: 1.5, L: [0.36, 0.36, 0.5, 0], R: [0.36, 0.36, 0.5, 0], hp: -0.5 }],
        [0.35, { cp: 0.1, H: 0.62, bp: 1.15, FL: [0.1, -0.5, 0.2, 0, 0, 0.6], FR: [0.1, -0.5, 0.2, 0, 0, 0.6] }],
        [0.7, { cp: 0.35, H: 0.32, bp: 1.55, FL: [0.1, -0.45, -0.7, 0, 0, 0.3], FR: [0.1, -0.45, -0.7, 0, 0, 0.3], L: [0.36, 0.55, 0.26], R: [0.36, 0.55, 0.26] }],
      ],
    }, 5],
    [{ len: 0.7, once: true, keys: [[0, PLANK], [0.5, KNEEL], [1, { L: [0.5, 0.95, 0.2, 0.6], R: [0.5, 0.95, 0.2, 0.6] }]] }, 1],
  ],
}

// 11 Savage: a deep wide squat bouncing, hands down by the knees; then walking in place with the hips
// swinging, a hand on top of the head.
const SAVAGE: DanceDef = {
  seq: [
    [{
      len: 0.6, base: { FL: [0.36, 0, 0.04, 0.6, 0.5], FR: [0.36, 0, 0.04, 0.6, 0.5], cp: 0.36, L: [0.32, 0.05, 0.38, 0.6], R: [0.32, 0.05, 0.38, 0.6] },
      keys: [[0, { H: 0.76 }], [0.5, { H: 0.83, hp: -0.12 }]],
    }, 2],
    [{
      len: 0.8, base: { R: [0.22, 0.98, 0.08, 1.4], H: 0.92 },
      keys: [
        [0, { FL: [0.13, 0.1, 0.06, 0.2, 0.1, 0.5], FR: FLAT, px: -0.06, pr: -0.13, L: [0.42, 0.08, 0.2, 0.2], cr: 0.06 }],
        [0.25, { H: 0.89 }],
        [0.5, { FR: [0.13, 0.1, 0.06, 0.2, 0.1, 0.5], FL: FLAT, px: 0.06, pr: 0.13, L: [0.4, 0, -0.06, 0.2], cr: -0.06 }],
        [0.75, { H: 0.89 }],
      ],
    }, 3],
  ],
}

// 12 Smeeze: marching on the spot, knees high, arms pumping; then a long point up and out with the right
// arm, leaning off it, the other hand at the chest.
const SMEEZE: DanceDef = {
  seq: [
    [{
      len: 0.7, mirror: true, base: { cp: 0.02, hp: -0.05 },
      keys: [
        [0, { FL: [0.12, 0.42, 0.2, 0.1, 0.1, 0.5], FR: [0.14, 0, 0], H: 0.97, L: [0.36, 0.1, -0.15, 0.2], R: [0.28, 0.36, 0.3, 0.6] }],
        [0.5, { FL: [0.14, 0.02, 0.02], FR: [0.14, 0, 0], H: 0.92, L: [0.38, 0.2, 0.08], R: [0.38, 0.2, 0.08] }],
      ],
    }, 3],
    [{
      len: 1.0, base: { R: [0.62, 1.0, 0.5, 0.4], L: [0.06, 0.4, 0.26, 1.3], cr: -0.14, FL: [0.28, 0, 0.1, 0.4, 0.4], FR: [0.2, 0, -0.05], hy: -0.3, hp: -0.25 },
      keys: [[0, { H: 0.9 }], [0.5, { H: 0.94 }]],
    }, 1],
  ],
}

// 13 Out West: looking up, the hands crossing back and forth in front of the chest, stepping out and in
// side to side.
const OUT_WEST: DanceDef = {
  seq: [[{
    len: 0.9, mirror: true, base: { hp: -0.3, cp: -0.05 },
    keys: [
      [0, { L: [-0.06, 0.36, 0.34, 1.1], R: [0.22, 0.28, 0.34, 0.9], px: 0.07, FR: [0.3, 0.03, 0.08, 0.3, 0.3, 0.3], FL: FLAT, H: 0.92, pr: 0.08, cr: -0.06, hr: 0.1 }],
      [0.5, { L: [0.2, 0.44, 0.36, 1.0], R: [0.2, 0.44, 0.36, 1.0], H: 0.87 }],
    ],
  }, 1]],
}

// 14 Jabba Switchway: down in a squat clapping up by the face; then up, a hand on the hip and the other
// arm swung out wide, switching sides.
const JABBA: DanceDef = {
  seq: [
    [{
      len: 0.6, base: { H: 0.8, FL: [0.3, 0, 0.05, 0.5, 0.4], FR: [0.3, 0, 0.05, 0.5, 0.4], cp: 0.25 },
      keys: [
        [0, { L: [0.02, 0.72, 0.34, 1.5], R: [0.02, 0.72, 0.34, 1.5] }],
        [0.5, { L: [0.2, 0.76, 0.3, 1.5], R: [0.2, 0.76, 0.3, 1.5], H: 0.84 }],
      ],
    }, 2],
    [{
      len: 0.8, mirror: true, base: { FL: WIDE, FR: WIDE },
      keys: [
        [0, { L: HIP, R: [0.86, 0.5, 0.1, 0.3], cr: -0.15, px: -0.04, H: 0.93, hr: -0.1 }],
        [0.5, { L: HIP, R: [0.2, 0.35, 0.3, 1.0], H: 0.87 }],
      ],
    }, 2],
  ],
}

// 15 Hit It: the hips swinging, a hand flicked up by the side of the head, a knee lifted and turned in,
// the head tilted; then the same on the other side.
const HIT_IT: DanceDef = {
  seq: [[{
    len: 1.2, mirror: true,
    keys: [
      [0, { R: [0.2, 0.92, 0.12, 1.7], L: HIP, px: 0.07, pr: 0.12, cr: -0.1, hr: 0.18, H: 0.93 }],
      [0.4, { R: [0.36, 1.05, 0.2, 1.4], L: HIP, FL: [0.06, 0.32, 0.12, -0.4, 0, 0.6], H: 0.96, hr: 0.25, px: 0.04 }],
      [0.7, { R: [0.22, 0.9, 0.14, 1.7], L: HIP, H: 0.9, px: 0.02 }],
    ],
  }, 1]],
}

// 16 Stay Afloat: a crouch, a spring up into the air, a slow tucked backflip floating at the top, legs
// out for the landing, and up again with the arms out.
const AFLOAT: DanceDef = {
  walk: false,
  seq: [
    [{ len: 0.5, once: true, keys: [[0, {}], [1, { H: 0.74, cp: 0.36, L: [0.4, -0.04, -0.22, 0], R: [0.4, -0.04, -0.22, 0], FL: [0.17, 0, 0.04, 0.3], FR: [0.17, 0, 0.04, 0.3] }]] }, 1],
    [{
      len: 1.7, once: true,
      keys: [
        [0, { H: 0.74, cp: 0.36, L: [0.4, -0.04, -0.22, 0], R: [0.4, -0.04, -0.22, 0], FL: [0.17, 0, 0.04, 0.3], FR: [0.17, 0, 0.04, 0.3] }],
        [0.14, { H: 1.3, cp: -0.1, L: [0.3, 1.05, 0.1, 0.6], R: [0.3, 1.05, 0.1, 0.6], FL: [0.15, 0.26, 0], FR: [0.15, 0.26, 0] }],
        [0.34, { H: 1.68, bp: -1.6, cp: 0.25, L: [0.33, 0.2, 0.42, 0.8], R: [0.33, 0.2, 0.42, 0.8], FL: [0.13, 1.2, 0.28, 0.2, 0, 0.4], FR: [0.13, 1.2, 0.28, 0.2, 0, 0.4] }],
        [0.54, { H: 1.72, bp: -3.4, cp: 0.25, L: [0.33, 0.2, 0.42, 0.8], R: [0.33, 0.2, 0.42, 0.8], FL: [0.13, 1.24, 0.28, 0.2, 0, 0.4], FR: [0.13, 1.24, 0.28, 0.2, 0, 0.4] }],
        [0.74, { H: 1.45, bp: -5.2, cp: 0.05, L: [0.7, 0.6, 0.15, 0.4], R: [0.7, 0.6, 0.15, 0.4], FL: [0.15, 0.55, 0.05], FR: [0.15, 0.55, 0.05] }],
        [0.88, { H: 1.02, bp: -6.283, L: [0.72, 0.52, 0.2, 0.4], R: [0.72, 0.52, 0.2, 0.4], FL: [0.17, 0.04, 0.05], FR: [0.17, 0.04, 0.05] }],
        [1, { H: 0.78, bp: -6.283, cp: 0.3, L: [0.7, 0.4, 0.25, 0.4], R: [0.7, 0.4, 0.25, 0.4], FL: [0.18, 0, 0.04, 0.4], FR: [0.18, 0, 0.04, 0.4] }],
      ],
    }, 1],
    [{ len: 0.7, once: true, keys: [[0, { H: 0.78, cp: 0.3, L: [0.7, 0.4, 0.25, 0.4], R: [0.7, 0.4, 0.25, 0.4], FL: [0.18, 0, 0.04, 0.4], FR: [0.18, 0, 0.04, 0.4] }], [1, { L: [0.62, 0.95, 0.2, 0.5], R: [0.62, 0.95, 0.2, 0.5], hp: -0.15 }]] }, 1],
  ],
}

// 17 Scenario: a stepping bounce with the forearms rolling round each other in front of the chest; then
// the arms out wide, flapping; then a hand to the chin, swaying.
const ROLL: [number, Over][] = []
for (let j = 0; j < 8; j++) {
  const a = (j / 4) * Math.PI * 2 // two rolls a clip
  const step = j < 4 ? 1 : -1
  ROLL.push([j / 8, {
    L: [0.06, 0.4 + 0.08 * Math.sin(a), 0.32 + 0.08 * Math.cos(a), 1.3],
    R: [0.06, 0.4 - 0.08 * Math.sin(a), 0.32 - 0.08 * Math.cos(a), 1.3],
    FL: step > 0 && j % 4 === 0 ? [0.22, 0.04, 0.06, 0.3, 0.3, 0.3] : FLAT,
    FR: step < 0 && j % 4 === 0 ? [0.22, 0.04, 0.06, 0.3, 0.3, 0.3] : FLAT,
    H: j % 2 === 0 ? 0.88 : 0.93,
    px: 0.05 * step,
    cr: -0.05 * step,
  }])
}
const SCENARIO: DanceDef = {
  seq: [
    [{ len: 1.0, base: { cp: 0.1 }, keys: ROLL }, 2],
    [{
      len: 0.5, base: { FL: WIDE, FR: WIDE },
      keys: [
        [0, { L: [0.8, 0.5, 0.05, 1.0], R: [0.8, 0.5, 0.05, 1.0], H: 0.9 }],
        [0.5, { L: [0.7, 0.32, 0.12, 1.2], R: [0.7, 0.32, 0.12, 1.2], H: 0.94 }],
      ],
    }, 2],
    [{
      len: 1.0, base: { R: [0.12, 0.7, 0.26, 1.6], L: [0.02, 0.38, 0.26, 1.4] },
      keys: [
        [0, { px: 0.06, pr: 0.1, hr: 0.12, H: 0.92 }],
        [0.5, { px: -0.06, pr: -0.1, hr: -0.04, H: 0.9 }],
      ],
    }, 1],
  ],
}

const DEFS: DanceDef[] = [FLOSS, GRIDDY, BILLY, TAKE_L, SMOOTH, ORANGE, TWIST, GROOVE, MATES, FRESH, WORM, SAVAGE, SMEEZE, OUT_WEST, JABBA, HIT_IT, AFLOAT, SCENARIO]

interface Dance {
  seq: { c: Clip; reps: number; dur: number }[]
  total: number
  walk: boolean
}
const COMPILED: Dance[] = DEFS.map((d) => {
  const seq = d.seq.map(([def, reps]) => {
    const c = clip(def)
    return { c, reps, dur: c.len * reps }
  })
  return { seq, total: seq.reduce((a, x) => a + x.dur, 0), walk: d.walk !== false }
})
export const DANCE_COUNT = COMPILED.length

/** Can he walk while doing this one (the legs walk, the rest keeps dancing)? */
export function danceWalks(d: number): boolean {
  return COMPILED[d]?.walk ?? true
}

/** How long one pass of the dance takes (s). */
export function danceLength(d: number): number {
  return COMPILED[d]?.total ?? 1
}

/** Crossfade into the next clip of the sequence over this long (s). */
const XF = 0.2

// ---------------------------------------------------------------------------------------------------
// D128: the dances as tracked from the videos (scripts/mocap → danceTracks.ts). They load in the
// background (their own chunk); until then, and for any dance without a track, the clips above play.

let tracks: (Float32Array | null)[] = []
let trackFps = 30
let trackNc = NC
function decode(b64: string): Float32Array | null {
  if (!b64) return null
  const bin = atob(b64)
  const q = new Int16Array(bin.length >> 1)
  for (let i = 0; i < q.length; i++) {
    const v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8)
    q[i] = v > 32767 ? v - 65536 : v
  }
  const f = new Float32Array(q.length)
  for (let i = 0; i < q.length; i++) f[i] = q[i] / 1000
  return f
}
/** Resolves when the tracked dances are in. */
export const tracksReady: Promise<void> = import('./danceTracks')
  .then((m) => {
    trackFps = m.TRACK_FPS
    trackNc = m.TRACK_NC
    tracks = m.TRACKS.map(decode)
  })
  .catch(() => {})

/** Is this dance played from its video track (true) or from hand-made clips? */
export function danceTracked(d: number): boolean {
  return !!tracks[d] && trackNc === NC
}

const fa = new Float32Array(NC)
const fb = new Float32Array(NC)
function trackFrame(tr: Float32Array, time: number, out: Float32Array) {
  const n = tr.length / NC
  const x = Math.max(0, Math.min(n - 1, time * trackFps))
  const i = Math.min(n - 2, Math.floor(x))
  const u = x - i
  for (let c = 0; c < NC; c++) out[c] = tr[i * NC + c] + (tr[(i + 1) * NC + c] - tr[i * NC + c]) * u
}
/** Loop crossfade (s): the end of a track runs into its own start. */
const LOOP_XF = 0.4
function sampleTrack(tr: Float32Array, t: number, out: Float32Array) {
  const D = tr.length / NC / trackFps
  if (t < D - LOOP_XF) {
    trackFrame(tr, Math.max(0, t), out)
    return
  }
  const per = D - LOOP_XF * 2
  const s = ((((t - LOOP_XF) % per) + per) % per) + LOOP_XF // in [XF, D − XF) after the first pass
  const s2 = s < LOOP_XF * 2 ? s + per : s // the stretch that ends the track overlaps the start
  if (s2 >= D - LOOP_XF) {
    trackFrame(tr, s2, fa)
    trackFrame(tr, s2 - per, fb)
    const w = (s2 - (D - LOOP_XF)) / LOOP_XF
    blendPose(fa, fb, w * w * (3 - 2 * w), out)
  } else trackFrame(tr, s2, out)
}

/** The dance's pose at time t (s). */
export function sampleDance(d: number, t: number, out: Float32Array): Float32Array {
  const tr = trackNc === NC ? tracks[d] : null
  if (tr) {
    sampleTrack(tr, t, out)
    return out
  }
  const dn = COMPILED[d]
  if (!dn) {
    out.set(STAND)
    return out
  }
  let tt = t % dn.total
  if (tt < 0) tt += dn.total
  let j = 0
  while (j < dn.seq.length - 1 && tt >= dn.seq[j].dur) {
    tt -= dn.seq[j].dur
    j++
  }
  const sec = dn.seq[j]
  sampleClip(sec.c, Math.min(tt, sec.dur), out)
  const left = sec.dur - tt
  if (left < XF && dn.seq.length > 1) {
    const next = dn.seq[(j + 1) % dn.seq.length]
    sampleClip(next.c, 0, tmp)
    const w = 1 - left / XF
    tmp2.set(out)
    blendPose(tmp2, tmp, w * w * (3 - 2 * w), out)
  }
  return out
}

/** The legs walking (a dancer who moves): phase in radians, speed in yd/s. */
export function walkLegs(p: Float32Array, phase: number, speed: number) {
  const stride = Math.min(0.42, 0.16 + speed * 0.05)
  for (const side of [1, -1]) {
    const f = side === 1 ? C.lfx : C.rfx
    const ph = phase + (side === 1 ? 0 : Math.PI)
    p[f] = 0.15
    p[f + 1] = Math.max(0, Math.cos(ph)) * 0.14
    p[f + 2] = Math.sin(ph) * stride
    p[f + 3] = 0.1
    p[f + 4] = 0.1
    p[f + 5] = Math.max(0, Math.cos(ph)) * 0.4
  }
  p[C.H] = Math.min(p[C.H], 0.95) - Math.abs(Math.sin(phase)) * 0.02
  p[C.bPitch] = 0
  p[C.bRoll] = 0
}
