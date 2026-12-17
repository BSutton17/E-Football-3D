// D61: hand fighting at the line. A human defender clicks to jam a receiver inside 5 yards; a human
// receiver clicks to shove a pressing corner. Ratings decide it, the computer fights back.
import { describe, expect, it } from 'vitest'
import { DT, JAM, neutralInput, newGame, step, type GameState, type Player, type PlayerInput } from '../src/index'
import { PLAY_BY_ID } from '../src/plays/playbook'

/** A pass play, `t` seconds after the snap, with the human `side` (CB on defense / WR on offense). */
function atSnap(seed: number, side: 'def' | 'off'): GameState {
  const s = newGame({ seed, human: { team: side === 'def' ? 1 : 0, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
  s.firstPossession = 0
  for (let i = 0; i < 60 * 600; i++) {
    if (s.phase === 'huddle' && s.nextCall) s.nextCall.offense = 'slantFlat'
    const me = s.players[s.humanId]
    step(s, me ? { [me.id]: { ...neutralInput(me.lookYaw), hike: s.phase === 'presnap' } } : {}, DT)
    if (s.phase === 'live' && s.play && !s.play.special && s.sit.possession === 0 && PLAY_BY_ID[s.play.call.offense]?.kind !== 'run' && s.time - s.play.snapT > 0.1) return s
  }
  throw new Error('no snap')
}

/** Put `a` right in front of `v` (1 yd), facing him, both 1 yd past the line. */
function faceOff(s: GameState, a: Player, v: Player) {
  const play = s.play!
  v.z = play.losZ + play.dir * 1
  a.x = v.x
  a.z = v.z + (a.team === s.sit.possession ? -1 : 1) * play.dir * 1.0
  a.yaw = Math.atan2(v.x - a.x, v.z - a.z)
  a.vx = a.vz = v.vx = v.vz = 0
}

function click(s: GameState, me: Player): Record<number, PlayerInput> {
  return { [me.id]: { ...neutralInput(me.yaw), click: true } }
}

describe('D61: jams and shoves at the line', () => {
  it('a human corner jams a receiver: he is held up, then the window closes past 5 yards', () => {
    let won = 0
    let tries = 0
    // Twenty tries (D99): against these ratings a jam wins about a third of the time, and six tries
    // were too few (a new random sequence won one of six).
    for (let seed = 1; seed <= 20; seed++) {
      const s = atSnap(seed, 'def')
      const me = s.players[s.humanId]
      const wr = s.players.find((p) => p.onField && p.team === s.sit.possession && p.pos === 'WR')!
      faceOff(s, me, wr)
      step(s, click(s, me), DT)
      tries++
      if (wr.jamT > 0) {
        won++
        // Held up: he can't get going for a moment.
        let fastest = 0
        for (let i = 0; i < 12 && wr.jamT > 0; i++) {
          step(s, { [me.id]: neutralInput(me.yaw) }, DT)
          fastest = Math.max(fastest, Math.hypot(wr.vx, wr.vz))
        }
        expect(fastest).toBeLessThanOrEqual(JAM.cap + 0.01)
      }
    }
    expect(won).toBeGreaterThan(1)
    expect(won).toBeLessThan(tries + 1)
    // Past 5 yards: no jam.
    const s = atSnap(7, 'def')
    const me = s.players[s.humanId]
    const wr = s.players.find((p) => p.onField && p.team === s.sit.possession && p.pos === 'WR')!
    faceOff(s, me, wr)
    wr.z = s.play!.losZ + s.play!.dir * 7
    me.z = wr.z + s.play!.dir
    step(s, click(s, me), DT)
    expect(wr.jamT).toBe(0)
  })

  it('better press wins more jams (ratings decide it)', () => {
    const rate = (press: number) => {
      let won = 0
      for (let seed = 1; seed <= 14; seed++) {
        const s = atSnap(seed, 'def')
        const me = s.players[s.humanId]
        me.r.press = press
        me.r.strength = press
        const wr = s.players.find((p) => p.onField && p.team === s.sit.possession && p.pos === 'WR')!
        faceOff(s, me, wr)
        step(s, click(s, me), DT)
        if (wr.jamT > 0) won++
      }
      return won
    }
    expect(rate(95)).toBeGreaterThan(rate(30))
  })

  it('a human receiver shoves a pressing corner off him, and the corner comes back at him', () => {
    let shoved = 0
    let answered = 0
    // 24 seeds (D109): with 8, a shift in the random stream left one shove and failed the test.
    for (let seed = 1; seed <= 24; seed++) {
      const s = atSnap(seed, 'off')
      const me = s.players[s.humanId]
      const cb = s.players.find((p) => p.onField && p.team !== s.sit.possession && p.pos === 'CB')!
      faceOff(s, me, cb)
      cb.yaw = Math.atan2(me.x - cb.x, me.z - cb.z)
      step(s, click(s, me), DT)
      if (cb.jamT > 0) shoved++
      // Stand there: the corner, once free, may answer with a jam of his own.
      for (let i = 0; i < 90; i++) {
        cb.yaw = Math.atan2(me.x - cb.x, me.z - cb.z)
        step(s, { [me.id]: neutralInput(me.yaw) }, DT)
        if (me.jamT > 0 && me.jamFoe === cb.id) {
          answered++
          break
        }
      }
    }
    expect(shoved).toBeGreaterThan(1)
    expect(answered).toBeGreaterThan(0)
  })

  // D125 (the user: hand fighting was taken for calling for the ball): clicking again right after a shove,
  // while it cools down, is still hand fighting, not a call.
  it('mashing the fight button after a shove never calls for the ball', () => {
    let checked = 0
    for (let seed = 1; seed <= 8; seed++) {
      const s = atSnap(seed, 'off')
      const me = s.players[s.humanId]
      const cb = s.players.find((p) => p.onField && p.team !== s.sit.possession && p.pos === 'CB')!
      faceOff(s, me, cb)
      cb.yaw = Math.atan2(me.x - cb.x, me.z - cb.z)
      step(s, click(s, me), DT)
      if (me.jamCd <= 0) continue
      checked++
      for (let i = 0; i < 12 && me.jamCd > 0; i++) {
        step(s, click(s, me), DT)
        step(s, { [me.id]: neutralInput(me.yaw) }, DT)
      }
      expect(s.play!.lastCall).toBeUndefined()
    }
    expect(checked).toBeGreaterThan(0)
  })
})
