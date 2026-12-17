import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { DANCE_COUNT, sampleDance } from './dances'
import { C, NC, PoseSprings, SK, buildRig, groundContact, nearAngle, newRig } from './skeleton'

const at = (m: THREE.Matrix4, y = 0) => new THREE.Vector3(0, y, 0).applyMatrix4(m)

describe('skeleton (D127)', () => {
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

  it('a planted foot stays put while the hips bounce', () => {
    const rig = newRig()
    const pose = new Float32Array(NC)
    const world = new THREE.Matrix4()
    // Orange Justice: the feet never leave the grass while the hips go up and down.
    const seen: number[] = []
    for (let t = 0; t < 2; t += 0.05) {
      sampleDance(5, t, pose)
      groundContact(pose, 1)
      buildRig(pose, 1, world, rig)
      const a = at(rig.shin[0], -SK.SHIN)
      expect(a.y).toBeCloseTo(SK.FOOT_H, 2)
      seen.push(pose[C.H])
    }
    expect(Math.max(...seen) - Math.min(...seen)).toBeGreaterThan(0.05)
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
