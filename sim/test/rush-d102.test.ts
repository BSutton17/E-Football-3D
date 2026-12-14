// D102: a slower human QB; a QB who drops too deep or rolls out lets the ends through; a human end's bull
// rush or swim stuns the blocker he beat.
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, submitCall, type GameState, type PlayerInput } from '../src/index'
import { ESCAPE_RELEASE, qbLeftPocket, RUSH_STUN } from '../src/physics/engage'

function untilPhase(s: GameState, ok: () => boolean, inp: () => Record<number, PlayerInput> = () => ({}), max = 60 * 120) {
  for (let n = 0; n < max && !ok(); n++) step(s, inp(), DT)
}

/** A human QB's game, snapped on `off` vs `def`. */
function snapped(off: string, def: string, seed = 4) {
  const s = newGame({ seed, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
  s.firstPossession = 0
  untilPhase(s, () => s.phase === 'huddle' && s.awaitingCall === 'offense')
  submitCall(s, 'offense', off)
  s.nextCall!.defense = def
  s.sit.yardLine = 40 // room behind him to drop into
  untilPhase(s, () => s.phase === 'presnap')
  const qb = s.players[s.humanId]
  step(s, { [qb.id]: { ...neutralInput(qb.lookYaw), hike: true } }, DT)
  untilPhase(s, () => s.phase === 'live', () => ({ [qb.id]: neutralInput(qb.lookYaw) }))
  return { s, qb }
}

describe('QB pace and the pocket (D102)', () => {
  it('a human QB sprinting straight back for 2 s gets about 9 yd, not 14', () => {
    const { s, qb } = snapped('fourVerts', 'cover3')
    const z0 = qb.z
    const back = { ...neutralInput(qb.lookYaw), moveZ: -s.play!.dir, sprint: true }
    for (let i = 0; i < 120 && !s.play!.result; i++) step(s, { [qb.id]: back }, DT)
    const got = Math.abs(qb.z - z0)
    expect(got).toBeGreaterThan(5)
    expect(got).toBeLessThan(10.5)
  })

  it('dropping far too deep lets the ends go, and nobody picks them up', () => {
    const { s, qb } = snapped('fourVerts', 'cover3')
    const back = { ...neutralInput(qb.lookYaw), moveZ: -s.play!.dir, sprint: true }
    let freed = false
    for (let i = 0; i < 60 * 6 && !s.play!.result; i++) {
      step(s, { [qb.id]: back }, DT)
      if (qbLeftPocket(s)) {
        // Give it a tick to let go, then the ends are loose for as long as he stays back there.
        step(s, { [qb.id]: back }, DT)
        if (s.play!.result) break
        const ends = s.players.filter((p) => p.onField && p.team === 1 && p.pos === 'DE')
        expect(ends.length).toBeGreaterThan(0)
        for (const e of ends) expect(e.engaged, `DE ${e.id}`).toBe(-1)
        freed = true
        break
      }
    }
    expect(freed).toBe(true)
    // It took a drop well past the play's own: four verticals from the gun is 5 + its drop.
    expect((s.play!.losZ - qb.z) * s.play!.dir).toBeGreaterThan(ESCAPE_RELEASE.deep)
  })

  it('rolling out wide lets them go too', () => {
    const { s, qb } = snapped('fourVerts', 'cover3')
    const out = { ...neutralInput(qb.lookYaw), moveX: 1, moveZ: -0.2 * s.play!.dir, sprint: true }
    let freed = false
    for (let i = 0; i < 60 * 6 && !s.play!.result; i++) {
      step(s, { [qb.id]: out }, DT)
      if (qbLeftPocket(s)) {
        freed = Math.abs(qb.x - s.sit.ballX) > ESCAPE_RELEASE.wide
        break
      }
    }
    expect(freed).toBe(true)
  })
})

describe('a human end beating his man stuns him (D102)', () => {
  it('after a bull rush or swim win the blocker is stunned and cannot block', () => {
    let wins = 0
    for (let seed = 1; seed <= 12 && wins < 3; seed++) {
      const s = newGame({ seed, human: { team: 1, offPos: 'WR', defPos: 'DE' }, quarterSeconds: 300 })
      s.firstPossession = 0
      untilPhase(s, () => s.phase === 'huddle' && !!s.nextCall && s.sit.possession === 0)
      s.nextCall!.offense = 'fourVerts'
      untilPhase(s, () => s.phase === 'live')
      const de = s.players.find((p) => p.human && p.unit === 'D')!
      for (let i = 0; i < 60 * 5 && !s.play!.result; i++) {
        const b = de.engaged >= 0 ? s.players[de.engaged] : null
        const swim = i % 2 === 0
        const inp: PlayerInput = { ...neutralInput(de.lookYaw), moveZ: -s.play!.dir, juke: b && swim ? 1 : 0, click: !!b && !swim }
        step(s, { [de.id]: inp }, DT)
        if (b && de.engaged < 0 && (b.stunT ?? 0) > 0) {
          expect(b.stunT).toBeLessThanOrEqual(RUSH_STUN.power)
          // For the next half second he can't latch on to anyone.
          for (let k = 0; k < 30 && !s.play!.result; k++) {
            step(s, { [de.id]: neutralInput(de.lookYaw) }, DT)
            expect(b.engaged).toBe(-1)
          }
          wins++
          break
        }
      }
    }
    expect(wins).toBeGreaterThan(0)
  })
})

describe('a bigger punt catch radius on phones (D102)', () => {
  it('a punt 1.3 yd from his hands: a miss with keys and mouse, a catch chance on a phone', async () => {
    const { makePlayer, makeBall } = await import('../src/factory')
    const { findContact } = await import('../src/physics/catch')
    const { PUNT_TOUCH_REACH } = await import('../src/game/kicks')
    const p = makePlayer(0, 0, 'O', 'WR', 10)
    p.onField = true
    p.x = 20
    p.z = 50
    p.handsUp = true
    p.catchIntent = 'catch'
    const b = makeBall()
    b.state = 'air'
    // Falling past him 1.3 yd to his side, at shoulder height.
    const p0 = { x: 21.3, y: 1.9, z: 50.2 }
    b.x = 21.3
    b.y = 1.2
    b.z = 49.8
    expect(findContact(b, p0, [p])).toBeNull()
    expect(findContact(b, p0, [p], () => PUNT_TOUCH_REACH)).not.toBeNull()
  })
})
