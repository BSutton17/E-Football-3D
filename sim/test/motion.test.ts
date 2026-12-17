// D96: pre-snap motion. The hike starts the motion, the ball is snapped on its own when the man gets to
// the end of it (a second hike snaps it early), man coverage runs with him, and the art draws it.
import { describe, expect, it } from 'vitest'
import { DT, hypot2, neutralInput, newGame, offenseArt, step, submitCall, type GameState } from '../src/index'
import { MOTION } from '../src/game/motion'
import { PLAYBOOK } from '../src/plays/playbook'
import { runPlays } from './lab'

function until(s: GameState, c: () => boolean, inp: () => Record<number, ReturnType<typeof neutralInput>> = () => ({}), max = 60 * 120) {
  for (let n = 0; n < max; n++) {
    if (c()) return true
    step(s, inp(), DT)
  }
  return c()
}

/** A human QB's game at the pre-snap of `off` vs `def`. */
function presnap(off: string, def: string, seed = 3) {
  const s = newGame({ seed, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
  s.firstPossession = 0
  until(s, () => s.phase === 'huddle' && s.awaitingCall === 'offense')
  submitCall(s, 'offense', off)
  s.nextCall!.defense = def
  until(s, () => s.phase === 'presnap')
  const qb = s.players[s.humanId]
  const idle = () => ({ [qb.id]: neutralInput(qb.lookYaw) })
  const hike = () => ({ [qb.id]: { ...neutralInput(qb.lookYaw), hike: true } })
  return { s, qb, idle, hike }
}

describe('pre-snap motion', () => {
  it('the hike starts the motion and the ball is snapped when he gets there', () => {
    const { s, idle, hike } = presnap('jetFlat', 'cover3')
    const mo = s.play!.motion!
    expect(mo).toBeTruthy()
    const z = s.players[mo.id]
    expect(z.ai.tag).toBe('Z')
    const x0 = z.x
    // Without a hike nothing moves.
    for (let i = 0; i < 60; i++) step(s, idle(), DT)
    expect(mo.t).toBeLessThan(0)
    expect(Math.abs(z.x - x0)).toBeLessThan(0.3)
    // One hike: still pre-snap, he's moving.
    step(s, hike(), DT)
    expect(s.phase).toBe('presnap')
    expect(mo.t).toBeGreaterThanOrEqual(0)
    let n = 0
    while (s.phase === 'presnap' && n++ < 60 * 10) step(s, idle(), DT)
    expect(s.phase).toBe('live')
    // Snapped on its own, with him at the end of the motion and still flying (a jet).
    const end = mo.pts[mo.pts.length - 1]
    expect(hypot2(z.x - end.x, z.z - end.z)).toBeLessThan(MOTION.arriveJet + 0.3)
    expect(Math.abs(z.x - x0)).toBeGreaterThan(15)
    expect(hypot2(z.vx, z.vz)).toBeGreaterThan(5)
    expect(n * DT).toBeGreaterThan(1.5)
    expect(n * DT).toBeLessThan(MOTION.maxT)
    // His route starts from there: a flat to the side he's going.
    expect(Math.sign(z.ai.route[0].x - end.x)).toBe(Math.sign(end.x - x0))
  })

  it('a second hike snaps it early', () => {
    const { s, idle, hike } = presnap('motionFlood', 'cover3')
    step(s, hike(), DT)
    for (let i = 0; i < 30; i++) step(s, idle(), DT)
    expect(s.phase).toBe('presnap')
    step(s, hike(), DT)
    expect(s.phase).toBe('live')
  })

  it('man coverage runs with him; zone does not', () => {
    const follow = (def: string) => {
      const { s, idle, hike } = presnap('jetFlat', def)
      const mo = s.play!.motion!
      const z = s.players[mo.id]
      const d = s.players.filter((p) => p.onField && p.team !== z.team)
      const x0 = new Map(d.map((p) => [p.id, p.x]))
      step(s, hike(), DT)
      while (s.phase === 'presnap') step(s, idle(), DT)
      return Math.max(...d.map((p) => Math.abs(p.x - x0.get(p.id)!)))
    }
    // Cover 1: his man crosses the formation with him. Cover 3: nobody moves far.
    expect(follow('cover1')).toBeGreaterThan(12)
    expect(follow('cover3')).toBeLessThan(6)
  })

  it('the play art draws the motion as its own line, and his route starts at its end', () => {
    for (const id of ['jetFlat', 'jetZone', 'motionFlood', 'hbMotionWheel']) {
      const art = offenseArt(id, 1)
      const mo = art.lines.find((l) => l.kind === 'motion')
      expect(mo, id).toBeTruthy()
      const end = mo!.pts[mo!.pts.length - 1]
      const route = art.lines.find((l) => l.owner === mo!.owner && l.kind === 'route')!
      expect(route.pts[0]).toEqual(end)
    }
  })

  it('a jet sweep hands the ball to the man in motion, on the run', () => {
    for (const id of ['jetSweep', 'jetSweepSingle']) {
      const { s, idle, hike } = presnap(id, 'cover3')
      const mo = s.play!.motion!
      const z = s.players[mo.id]
      expect(z.ai.tag).toBe('Z')
      step(s, hike(), DT)
      until(s, () => s.phase !== 'presnap', idle)
      until(s, () => s.play?.carrier === z.id || s.phase !== 'live', idle, 60 * 6)
      expect(s.play?.carrier, id).toBe(z.id)
      expect(hypot2(z.vx, z.vz), id).toBeGreaterThan(4)
      // The art: a motion line, then his run line from its end through the mesh to the far edge.
      const art = offenseArt(id, 1)
      const m = art.lines.find((l) => l.kind === 'motion')!
      const run = art.lines.find((l) => l.kind === 'run')!
      expect(run.owner).toBe(m.owner)
      expect(run.pts[0]).toEqual(m.pts[m.pts.length - 1])
      expect(Math.sign(run.pts[run.pts.length - 1].x)).toBe(-Math.sign(m.pts[0].x))
      expect(art.lines.some((l) => l.owner === 'Z' && l.kind === 'route')).toBe(false)
    }
  })

  it('computer offenses run the motion plays and they end like football plays', () => {
    for (const off of PLAYBOOK.filter((p) => p.motion).map((p) => p.id)) {
      const { rows } = runPlays(11, 20, { forceOff: off })
      expect(rows.length, off).toBe(20)
      const avg = rows.reduce((a, r) => a + r.yards, 0) / rows.length
      if (process.env.LAB) console.log(off, avg.toFixed(1), rows.map((r) => r.result).join(','))
      expect(avg, off).toBeGreaterThan(0)
    }
  }, 120000)
})
