// D128: tracked dance videos → skeleton tracks for the game.
//
// In:  the MediaPipe tracks made by extract.py (one JSON per video; 33 landmarks a frame, in metres with
//      the hips at the origin, and on the image).
// Out: client/src/render/danceTracks.ts, every dance as a frame track of skeleton poses (skeleton.ts), 30 a
//      second, packed as 16-bit numbers.
//
// The steps, per video:
//   1. Fill the frames the tracker lost; smooth the jitter (zero-lag Gaussian).
//   2. Root motion from the picture: how high the lowest foot is off the floor (jumps) and how far the
//      hips are from their usual spot sideways. The tracker's 3D has the hips fixed at the origin.
//   3. Turn him to face +z on average. Our axes: x his left, y up, z ahead.
//   4. Retarget onto our proportions, limb by limb:
//      - the pelvis turned from the line of the hips, the chest from the shoulders, the head from the ears
//        and nose;
//      - the wrists in the chest's frame, from the shoulders, scaled from his arm length to ours;
//      - the ankles from the hip joints, scaled from his leg length to ours;
//      - where the elbows and knees point;
//      - the toes' direction.
//   5. Put him on the grass: the hips' height puts his lowest part on the floor, plus any jump.
//   6. Lock a foot that stands still on the floor in place (no skating).
//
// Usage: npx tsx scripts/mocap/bake.ts TRACK_DIR
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { C, NC, SK } from '../../client/src/render/skeleton'

const dir = process.argv[2]
if (!dir) throw new Error('usage: bake.ts TRACK_DIR')

/** Which part of each video to use (seconds), in dance id order (celebrate.ts DANCES). */
const CUTS: { file: string; start: number; len: number }[] = JSON.parse(readFileSync(new URL('./cuts.json', import.meta.url), 'utf8'))

const OUT_FPS = 30
/** How far forward (rad) the tracker's trunk reads when the dancer stands straight. */
const TRUNK_BIAS = 0.14
/** Our helmet's width (yd), ear to ear. */
const HELMET_W = 0.36
const L = {
  nose: 0, lEar: 7, rEar: 8, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16,
  lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28, lHeel: 29, rHeel: 30, lToe: 31, rToe: 32,
}

interface Raw {
  fps: number
  size: [number, number]
  frames: { t: number; w: number[][] | null; n?: number[][] }[]
}

type V3 = THREE.Vector3
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

function median(a: number[]): number {
  const b = [...a].sort((x, y) => x - y)
  return b[Math.floor(b.length / 2)] ?? 0
}
function pct(a: number[], q: number): number {
  const b = [...a].sort((x, y) => x - y)
  return b[Math.min(b.length - 1, Math.floor(b.length * q))] ?? 0
}

/** Zero-lag Gaussian smoothing of a series. */
function smooth(a: number[], sigma: number): number[] {
  if (sigma <= 0) return a
  const r = Math.ceil(sigma * 3)
  const w: number[] = []
  for (let k = -r; k <= r; k++) w.push(Math.exp(-(k * k) / (2 * sigma * sigma)))
  return a.map((_, i) => {
    let s = 0
    let ws = 0
    for (let k = -r; k <= r; k++) {
      const j = Math.max(0, Math.min(a.length - 1, i + k))
      s += a[j] * w[k + r]
      ws += w[k + r]
    }
    return s / ws
  })
}

/** Fill gaps (null) by straight lines between the frames either side. */
function fill<T>(a: (T | null)[], lerp: (x: T, y: T, u: number) => T): T[] {
  const ok = a.map((x, i) => (x ? i : -1)).filter((i) => i >= 0)
  if (!ok.length) throw new Error('nothing tracked')
  return a.map((x, i) => {
    if (x) return x
    const prev = [...ok].reverse().find((j) => j < i)
    const next = ok.find((j) => j > i)
    if (prev === undefined) return a[next!]!
    if (next === undefined) return a[prev]!
    return lerp(a[prev]!, a[next]!, (i - prev) / (next - prev))
  })
}

function bake(file: string, start: number, len: number): Float32Array {
  const raw: Raw = JSON.parse(readFileSync(`${dir}/${file}.json`, 'utf8'))
  const [W, H] = raw.size
  // Resample to 30 a second over the cut (nearest source frame; the source is 25–30 fps).
  const n = Math.round(len * OUT_FPS)
  const src = (t: number) => raw.frames[Math.max(0, Math.min(raw.frames.length - 1, Math.round(t * raw.fps)))]
  // 1. Points in our axes (x his left = the picture's x; y up; z toward the camera), gaps filled.
  const world = fill(
    Array.from({ length: n }, (_, i) => {
      const f = src(start + i / OUT_FPS)
      if (!f.w) return null
      const vis = (f.w[L.lHip][3] + f.w[L.rHip][3] + f.w[L.lSh][3] + f.w[L.rSh][3]) / 4
      if (vis < 0.4) return null
      return f.w.map((p) => [p[0], -p[1], -p[2]])
    }),
    (a, b, u) => a.map((p, j) => p.map((x, k) => x + (b[j][k] - x) * u)),
  )
  const img = fill(
    Array.from({ length: n }, (_, i) => src(start + i / OUT_FPS).n ?? null),
    (a, b, u) => a.map((p, j) => p.map((x, k) => x + (b[j][k] - x) * u)),
  )
  // Smooth every coordinate (fast dances like the Floss keep their snap at σ = 1 frame).
  const sig = 1.1
  for (let j = 0; j < 33; j++)
    for (let k = 0; k < 3; k++) {
      const s = smooth(world.map((f) => f[j][k]), sig)
      world.forEach((f, i) => (f[j][k] = s[i]))
    }
  const P = (i: number, j: number) => v(world[i][j][0], world[i][j][1], world[i][j][2])

  // His proportions (medians over the cut).
  const seg = (a: number, b: number) => median(world.map((_, i) => P(i, a).distanceTo(P(i, b))))
  const legLen = (seg(L.lHip, L.lKn) + seg(L.lKn, L.lAn) + seg(L.rHip, L.rKn) + seg(L.rKn, L.rAn)) / 2
  const armLen = (seg(L.lSh, L.lEl) + seg(L.lEl, L.lWr) + seg(L.rSh, L.rEl) + seg(L.rEl, L.rWr)) / 2
  const kLeg = (SK.THIGH + SK.SHIN) / legLen
  const kArm = (SK.UPPER + SK.FORE) / armLen
  const earW = seg(L.lEar, L.rEar)

  // 2. Root motion from the picture: pixels per metre from the trunk, then the jump and the sideways drift.
  const px = (i: number, j: number) => [img[i][j][0] * W, img[i][j][1] * H]
  const trunkPx = median(world.map((_, i) => {
    const a = px(i, L.lHip), b = px(i, L.rHip), c = px(i, L.lSh), d = px(i, L.rSh)
    return Math.hypot((a[0] + b[0] - c[0] - d[0]) / 2, (a[1] + b[1] - c[1] - d[1]) / 2)
  }))
  const trunkM = median(world.map((_, i) => P(i, L.lHip).add(P(i, L.rHip)).sub(P(i, L.lSh)).sub(P(i, L.rSh)).length() / 2))
  const pxPerM = trunkPx / trunkM
  const lowFoot = world.map((_, i) => Math.max(...[L.lAn, L.rAn, L.lHeel, L.rHeel, L.lToe, L.rToe].map((j) => px(i, j)[1])))
  const ground = pct(lowFoot, 0.8)
  const lift = smooth(lowFoot.map((y) => Math.max(0, (ground - y) / pxPerM - 0.03)), 1.5)
  const hipX = world.map((_, i) => (px(i, L.lHip)[0] + px(i, L.rHip)[0]) / 2)
  const hipX0 = median(hipX)
  const drift = smooth(hipX.map((x) => (x - hipX0) / pxPerM), 2)

  // 3. Face +z on average.
  const facing = world.map((_, i) => {
    const x = P(i, L.lHip).sub(P(i, L.rHip))
    return Math.atan2(-x.z, x.x) // the hips' line turned from +x
  })
  const mean = Math.atan2(facing.reduce((a, f) => a + Math.sin(f), 0), facing.reduce((a, f) => a + Math.cos(f), 0))
  const turn = new THREE.Matrix4().makeRotationY(-mean)
  for (const f of world)
    for (const p of f) {
      const q = v(p[0], p[1], p[2]).applyMatrix4(turn)
      p[0] = q.x
      p[1] = q.y
      p[2] = q.z
    }

  // 4–5. Retarget, frame by frame.
  const out = new Float32Array(n * NC)
  const basis = (x: V3, up: V3) => {
    const xx = x.clone().normalize()
    const z = new THREE.Vector3().crossVectors(xx, up).normalize()
    const y = new THREE.Vector3().crossVectors(z, xx).normalize()
    return new THREE.Matrix4().makeBasis(xx, y, z)
  }
  const eu = new THREE.Euler()
  const tmpM = new THREE.Matrix4()
  const neckRaw: number[] = []
  const headWorld: number[] = []
  const toeRaw: number[][] = [[], []]
  for (let i = 0; i < n; i++) {
    const o = i * NC
    const hipL = P(i, L.lHip), hipR = P(i, L.rHip)
    const shL = P(i, L.lSh), shR = P(i, L.rSh)
    const hipM = hipL.clone().add(hipR).multiplyScalar(0.5)
    const shM = shL.clone().add(shR).multiplyScalar(0.5)
    // The tracker's shoulder points sit a little ahead of its hip points: standing straight reads as a
    // slight stoop. Take that out (TRUNK_BIAS), so a lean is a lean.
    const up0 = shM.clone().sub(hipM).normalize()
    const ahead = new THREE.Vector3().crossVectors(hipL.clone().sub(hipR), up0).normalize()
    const up = up0.addScaledVector(ahead, -Math.tan(TRUNK_BIAS)).normalize()
    // Pelvis: the hips' line, leaning a third of the way with the trunk.
    const pelvisUp = v(0, 1, 0).lerp(up, 0.35).normalize()
    const Rp = basis(hipL.clone().sub(hipR), pelvisUp)
    const Rc = basis(shL.clone().sub(shR), up)
    eu.setFromRotationMatrix(Rp, 'YXZ')
    out[o + C.pPitch] = eu.x
    out[o + C.pYaw] = eu.y
    out[o + C.pRoll] = eu.z
    const RpInv = Rp.clone().invert()
    eu.setFromRotationMatrix(tmpM.multiplyMatrices(RpInv, Rc), 'XZY')
    out[o + C.cPitch] = eu.x
    out[o + C.cYaw] = eu.y
    out[o + C.cRoll] = eu.z
    // Head: ears for side to side, nose for ahead.
    const earL = P(i, L.lEar), earR = P(i, L.rEar)
    const earM = earL.clone().add(earR).multiplyScalar(0.5)
    const fwd = P(i, L.nose).sub(earM)
    const hx = earL.clone().sub(earR).normalize()
    const hz = fwd.clone().addScaledVector(hx, -fwd.dot(hx)).normalize()
    const hy = new THREE.Vector3().crossVectors(hz, hx)
    const Rh = new THREE.Matrix4().makeBasis(hx, hy, hz)
    eu.setFromRotationMatrix(tmpM.multiplyMatrices(Rc.clone().invert(), Rh), 'YXZ')
    neckRaw.push(eu.x)
    headWorld.push(eu.x + out[o + C.cPitch] + out[o + C.pPitch])
    out[o + C.hYaw] = eu.y
    out[o + C.hRoll] = eu.z
    // Our pelvis (height set below) and chest frame; the hands from the shoulders.
    const RcInv = Rc.clone().invert()
    for (let k = 0; k < 2; k++) {
      const side = k === 0 ? 1 : -1
      const [sh, el, wr] = k === 0 ? [shL, P(i, L.lEl), P(i, L.lWr)] : [shR, P(i, L.rEl), P(i, L.rWr)]
      const ourSh = v(side * SK.SHOULDER_W, SK.TORSO - 0.1, 0)
      const hand = wr.clone().sub(sh).applyMatrix4(RcInv).multiplyScalar(kArm).add(ourSh)
      // A hand at the face or on the head (goggles, the L, a salute) goes where it is on OUR head: our
      // helmet is bigger than his head, and from the shoulder it would land beside it.
      const near = wr.distanceTo(earM) / earW
      const wHead = Math.max(0, Math.min(1, (2.6 - near) / 1.0))
      if (wHead > 0) {
        const onHead = wr.clone().sub(earM).applyMatrix4(RcInv).multiplyScalar(HELMET_W / earW).add(v(0, SK.TORSO + 0.2, 0.03))
        hand.lerp(onHead, wHead * wHead * (3 - 2 * wHead))
      }
      const elbow = el.clone().sub(sh).applyMatrix4(RcInv).multiplyScalar(kArm).add(ourSh)
      const h = k === 0 ? C.lhx : C.rhx
      out[o + h] = side * hand.x
      out[o + h + 1] = hand.y
      out[o + h + 2] = hand.z
      // Elbow direction: off the line from the shoulder to the hand.
      const d = hand.clone().sub(ourSh).normalize()
      const pole = elbow.clone().sub(ourSh)
      pole.addScaledVector(d, -pole.dot(d))
      if (pole.lengthSq() < 1e-6) pole.set(0, -0.3, -1)
      pole.normalize()
      const q = k === 0 ? C.lpx : C.rpx
      out[o + q] = side * pole.x
      out[o + q + 1] = pole.y
      out[o + q + 2] = pole.z
    }
    // Legs, in the body frame (the pelvis at the origin for now; its height comes after).
    for (let k = 0; k < 2; k++) {
      const side = k === 0 ? 1 : -1
      const [hp, kn, an, heel, toe] = k === 0
        ? [hipL, P(i, L.lKn), P(i, L.lAn), P(i, L.lHeel), P(i, L.lToe)]
        : [hipR, P(i, L.rKn), P(i, L.rAn), P(i, L.rHeel), P(i, L.rToe)]
      const ourHip = v(side * SK.HIP_W, -0.02, 0).applyMatrix4(Rp)
      const foot = an.clone().sub(hp).multiplyScalar(kLeg).add(ourHip)
      const knee = kn.clone().sub(hp).multiplyScalar(kLeg).add(ourHip)
      const f = k === 0 ? C.lfx : C.rfx
      out[o + f] = side * foot.x
      out[o + f + 1] = foot.y // the pelvis's height is added below
      out[o + f + 2] = foot.z
      const d = foot.clone().sub(ourHip).normalize()
      const pole = knee.clone().sub(ourHip)
      pole.addScaledVector(d, -pole.dot(d))
      if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1)
      pole.normalize()
      const q = k === 0 ? C.lqx : C.rqx
      out[o + q] = side * pole.x
      out[o + q + 1] = pole.y
      out[o + q + 2] = pole.z
      const td = toe.clone().sub(heel)
      out[o + f + 4] = side * Math.atan2(td.x, td.z)
      toeRaw[k].push(Math.atan2(-td.y, Math.hypot(td.x, td.z)))
    }
    // On the grass: the lowest part of him (ankles, knees, hands, elbows, head, hips) just touches it.
    const clear: [number, number][] = [
      [out[o + C.lfy], SK.FOOT_H], [out[o + C.rfy], SK.FOOT_H],
      [(P(i, L.lKn).y - hipM.y) * kLeg, 0.08], [(P(i, L.rKn).y - hipM.y) * kLeg, 0.08],
      [(P(i, L.lWr).y - hipM.y) * kLeg, 0.05], [(P(i, L.rWr).y - hipM.y) * kLeg, 0.05],
      [(P(i, L.lEl).y - hipM.y) * kLeg, 0.07], [(P(i, L.rEl).y - hipM.y) * kLeg, 0.07],
      [(P(i, L.lSh).y - hipM.y) * kLeg, 0.14], [(P(i, L.rSh).y - hipM.y) * kLeg, 0.14],
      [(P(i, L.nose).y - hipM.y) * kLeg, 0.15], [0, 0.14],
    ]
    const Hp = Math.max(...clear.map(([y, c]) => c - y)) + lift[i] * kLeg
    out[o + C.H] = Hp
    out[o + C.px] = drift[i] * kLeg
    out[o + C.lfy] += Hp - SK.FOOT_H
    out[o + C.rfy] += Hp - SK.FOOT_H
    out[o + C.lfx] += out[o + C.px] // the feet move with the hips' drift (the body frame stays put)
    out[o + C.rfx] -= out[o + C.px]
  }
  // The head's and toes' resting angles are the dancer's own build, not a pose: take them out.
  // (The nose sits below the ears: the head's pitch over the whole dance, on average, reads as level.)
  const neck0 = median(headWorld)
  const toe0 = [median(toeRaw[0]), median(toeRaw[1])]
  for (let i = 0; i < n; i++) {
    const o = i * NC
    out[o + C.hPitch] = neckRaw[i] - neck0 + 0.7 * (out[o + C.cPitch] + out[o + C.pPitch])
    out[o + C.lfp] = toeRaw[0][i] - toe0[0]
    out[o + C.rfp] = toeRaw[1][i] - toe0[1]
  }
  // Angles: no jumps of a whole turn from one frame to the next.
  for (const c of [C.pPitch, C.pYaw, C.pRoll, C.cPitch, C.cYaw, C.cRoll, C.hPitch, C.hYaw, C.hRoll, C.lfa, C.rfa])
    for (let i = 1; i < n; i++) {
      const a = out[(i - 1) * NC + c]
      let b = out[i * NC + c]
      while (b - a > Math.PI) b -= Math.PI * 2
      while (b - a < -Math.PI) b += Math.PI * 2
      out[i * NC + c] = b
    }
  // 6. Feet that stand still on the floor stay exactly put.
  for (const f of [C.lfx, C.rfx]) {
    const planted = (i: number) => {
      if (out[i * NC + f + 1] > 0.05) return false
      const j = Math.min(n - 1, i + 1)
      const i0 = Math.max(0, i - 1)
      return Math.hypot(out[j * NC + f] - out[i0 * NC + f], out[j * NC + f + 2] - out[i0 * NC + f + 2]) * OUT_FPS / 2 < 0.5
    }
    let i = 0
    while (i < n) {
      if (!planted(i)) {
        i++
        continue
      }
      let j = i
      while (j + 1 < n && planted(j + 1)) j++
      let sx = 0, sz = 0
      for (let k = i; k <= j; k++) {
        sx += out[k * NC + f]
        sz += out[k * NC + f + 2]
      }
      sx /= j - i + 1
      sz /= j - i + 1
      for (let k = i; k <= j; k++) {
        // Ease into and out of the lock over 2 frames.
        const e = Math.min(1, (k - i + 1) / 2, (j - k + 1) / 2)
        out[k * NC + f] += (sx - out[k * NC + f]) * e
        out[k * NC + f + 2] += (sz - out[k * NC + f + 2]) * e
        out[k * NC + f + 1] = Math.max(0, out[k * NC + f + 1]) * (1 - e)
      }
      i = j + 1
    }
  }
  return out
}

// Pack: 16-bit numbers, a thousandth each (±32 yd or rad is plenty), base64.
const lines: string[] = []
for (const [id, cut] of CUTS.entries()) {
  if (!existsSync(`${dir}/${cut.file}.json`)) {
    console.log(id, cut.file, 'NO TRACK (keeps its hand-made clip)')
    lines.push(`  /* ${id} ${cut.file}: no track */ '',`)
    continue
  }
  const t = bake(cut.file, cut.start, cut.len)
  const q = new Int16Array(t.length)
  for (let i = 0; i < t.length; i++) q[i] = Math.max(-32767, Math.min(32767, Math.round(t[i] * 1000)))
  const b64 = Buffer.from(q.buffer).toString('base64')
  lines.push(`  /* ${id} ${cut.file} ${cut.start}s +${cut.len}s */ '${b64}',`)
  console.log(id, cut.file, 'frames', t.length / NC)
}
writeFileSync(
  new URL('../../client/src/render/danceTracks.ts', import.meta.url),
  `// GENERATED by scripts/mocap/bake.ts from the videos in docs/Dances (D128). Don't edit by hand.\n` +
    `// Each dance: ${NC} skeleton channels a frame (skeleton.ts C), ${OUT_FPS} frames a second, 16-bit, a thousandth each.\n` +
    `export const TRACK_FPS = ${OUT_FPS}\nexport const TRACK_NC = ${NC}\nexport const TRACKS: string[] = [\n${lines.join('\n')}\n]\n`,
)
