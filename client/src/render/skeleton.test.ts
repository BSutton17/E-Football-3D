import * as THREE from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { DANCE_COUNT, danceTracked, sampleDance, tracksReady } from './dances'
import { C, NC, PoseSprings, SK, buildRig, groundContact, nearAngle, newRig } from './skeleton'

const at = (m: THREE.Matrix4, y = 0) => new THREE.Vector3(0, y, 0).applyMatrix4(m)

describe('skeleton (D127)', () => {
  beforeAll(() => tracksReady)
  it('the tracked dances load (D128)', () => {
    expect(danceTracked(0)).toBe(true)
  })

  it('the Worm turns smoothly, flat and upside down, with no spinning (D131)', () => {
    const pose = new Float32Array(NC)
    const q = new THREE.Quaternion()
    const prev = new THREE.Quaternion()
    let maxStep = 0
    let flat = 0
    for (let k = 0; k < 9 * 60; k++) {
      sampleDance(10, k / 60, pose)
      q.set(pose[C.qx], pose[C.qy], pose[C.qz], pose[C.qw])
      expect(q.length()).toBeGreaterThan(0.5)
      q.normalize()
      if (k) maxStep = Math.max(maxStep, q.angleTo(prev))
      prev.copy(q)
      // How far the pelvis's up has tipped from straight up.
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
      if (up.y < 0.5) flat++
    }
    // At 60 frames a second no turn of more than ~15° from one frame to the next.
    expect(maxStep).toBeLessThan(0.27)
    // And he really does go over (it's the Worm).
    expect(flat).toBeGreaterThan(60)
  })

  it('the helmet stays within a neck\'s turn of the chest in every tracked dance (D131)', () => {
    const pose = new Float32Array(NC)
    for (let d = 0; d < DANCE_COUNT; d++) {
      if (!danceTracked(d)) continue
      for (let t = 0; t < 8; t += 0.1) {
        sampleDance(d, t, pose)
        expect(Math.abs(pose[C.hYaw])).toBeLessThan(0.62)
        expect(Math.abs(pose[C.hRoll])).toBeLessThan(0.32)
      }
    }
  })

  it('every dance, all the way through: limbs keep their lengths and stay joined', () => {
    const rig = newRig()
    const pose = new Float32Array(NC)
    const world = new THREE.Matrix4()
    for (let d = 0; d < DANCE_COUNT; d++) {
      for (let t = 0; t < 7; t += 0.05) {
        sampleDance(d, t, pose)
        groundContact(pose, 1)
        buildRig(pose, 1, world, rig)
        for (let k = 0; k < 2; k++) {
          const knee = at(rig.thigh[k], -SK.THIGH)
          expect(knee.distanceTo(at(rig.shin[k])), `dance ${d} t ${t.toFixed(2)} side ${k} knee`).toBeLessThan(1e-3)
          const ankle = at(rig.shin[k], -SK.SHIN)
          expect(ankle.distanceTo(at(rig.foot[k], 0.03)), `dance ${d} t ${t.toFixed(2)} side ${k} ankle`).toBeLessThan(1e-3)
          const elbow = at(rig.upper[k], -SK.UPPER)
          expect(elbow.distanceTo(at(rig.fore[k])), `dance ${d} t ${t.toFixed(2)} side ${k} elbow`).toBeLessThan(1e-3)
          for (const m of [rig.thigh[k], rig.shin[k], rig.upper[k], rig.fore[k], rig.foot[k]]) for (const e of m.elements) expect(Number.isFinite(e)).toBe(true)
        }
      }
    }
  })

  it('one foot is always on the grass and neither sinks into it (tracked Orange Justice)', () => {
    const rig = newRig()
    const pose = new Float32Array(NC)
    const world = new THREE.Matrix4()
    const seen: number[] = []
    for (let t = 0; t < 6; t += 0.05) {
      sampleDance(5, t, pose)
      groundContact(pose, 1)
      buildRig(pose, 1, world, rig)
      const l = at(rig.shin[0], -SK.SHIN).y, r = at(rig.shin[1], -SK.SHIN).y
      expect(Math.min(l, r)).toBeGreaterThan(SK.FOOT_H - 0.02)
      expect(Math.min(l, r)).toBeLessThan(SK.FOOT_H + 0.06)
      seen.push(pose[C.H])
    }
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.03)
  })

  it('springs settle on the target and survive a slow frame', () => {
    const sp = new PoseSprings(1)
    const a = new Float32Array(NC)
    const b = new Float32Array(NC)
    sampleDance(0, 0, a)
    sampleDance(0, 0.25, b)
    sp.set(0, a)
    sp.step(0, b, 0.2)
    for (let k = 0; k < 60; k++) sp.step(0, b, 1 / 60)
    const v = sp.view(0)
    for (let c = 0; c < NC; c++) expect(Math.abs(v[c] - b[c])).toBeLessThan(0.01)
  })

  it('a backflip ends where it began (no spin back on the way out)', () => {
    const sp = new PoseSprings(1)
    const p = new Float32Array(NC)
    sampleDance(16, 0, p)
    sp.set(0, p)
    let maxTurn = 0
    let last = 0
    for (let t = 0; t < 2.9 * 2; t += 1 / 60) {
      sampleDance(16, t, p)
      sp.step(0, p, 1 / 60)
      const b = sp.view(0)[C.bPitch]
      maxTurn = Math.max(maxTurn, Math.abs(nearAngle(last, b) - last))
      last = b
    }
    expect(maxTurn).toBeLessThan(0.5)
  })
})
