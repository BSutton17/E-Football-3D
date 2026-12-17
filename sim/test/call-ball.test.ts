// D75: a human receiver clicks to call for the ball; the computer QB answers by how open he is.
import { describe, expect, it } from 'vitest'
import { CALL, canCallForBall, DT, neutralInput, newGame, step, submitCall, type GameState } from '../src/index'
import { openness } from '../src/game/callball'

function until(s: GameState, c: () => boolean, inp: () => Record<number, ReturnType<typeof neutralInput>> = () => ({}), max = 60 * 120) {
  for (let n = 0; n < max; n++) {
    if (c()) return true
    step(s, inp(), DT)
  }
  return c()
}

/** One pass play with the human at WR running straight down the field; clicks at the given times (s after
 *  the snap). Returns who the ball went to and the messages he got. */
function play(seed: number, clicks: number[], noCall = false) {
  const s = newGame({ seed, human: { team: 0, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
  // The first snap of ours from scrimmage, with Four Verts called (the computer calls our plays).
  let ok = false
  for (let n = 0; n < 60 * 600 && !ok; n++) {
    if (s.phase === 'huddle' && s.nextCall && s.sit.possession === 0) s.nextCall.offense = 'fourVerts'
    if (s.phase === 'huddle' && s.awaitingCall === 'offense') submitCall(s, 'offense', 'fourVerts')
    step(s, {}, DT)
    ok = s.phase === 'presnap' && s.sit.possession === 0 && !!s.play && !s.play.special && s.play.call.offense === 'fourVerts'
  }
  const me = s.players[s.humanId]
  if (!ok || !me) return null
  const dir = s.play!.dir
  const look = dir === 1 ? 0 : Math.PI
  until(s, () => s.phase === 'live', () => ({ [me.id]: { ...neutralInput(look), hike: true } }), 60 * 30)
  const pending = [...clicks]
  let calledOk = false
  until(
    s,
    () => s.phase !== 'live' || s.play!.passThrown,
    () => {
      const t = s.time - s.play!.snapT
      const click = pending.length > 0 && t >= pending[0]
      if (click) {
        pending.shift()
        calledOk ||= canCallForBall(s, me)
      }
      return { [me.id]: { ...neutralInput(look), moveZ: dir, sprint: true, click, noCall: click && noCall } }
    },
    60 * 8,
  )
  const msgs = s.events.filter((e) => e.kind === 'message' && e.a === me.id).map((e) => e.text ?? '')
  return { toMe: s.play!.passThrown && s.ball.intended === me.id, msgs, calledOk, lastCall: s.play!.lastCall }
}

describe('call for the ball', () => {
  // D125: a phone tap on the screen, or the action button pressed while it said SHOVE/RIP/HANDS, sends
  // noCall: such a click never calls for the ball.
  it('a click marked noCall never calls for the ball', () => {
    let tried = 0
    for (let seed = 1; seed <= 6; seed++) {
      const r = play(seed, [1.1, 1.5, 2.0], true)
      if (!r || !r.calledOk) continue
      tried++
      expect(r.lastCall).toBeUndefined()
      expect(r.msgs.some((m) => /call/i.test(m))).toBe(false)
    }
    expect(tried).toBeGreaterThan(0)
  })

  it('a call gets the ball thrown his way far more often than not calling', () => {
    let base = 0
    let called = 0
    let answered = 0
    let valid = 0
    let n = 0
    for (let seed = 1; seed <= 30; seed++) {
      const b = play(seed, [])
      const r = play(seed, [1.1])
      if (!b || !r) continue
      n++
      if (b.toMe) base++
      if (r.calledOk) valid++
      if (r.msgs.some((m) => m.includes('coming your way'))) answered++
      if (r.toMe) called++
    }
    const N = n
    expect(N).toBeGreaterThan(15)
    expect(valid).toBeGreaterThan(N * 0.8)
    // Answered at least half the time (the lowest odds), and an answered call is a throw to him.
    expect(answered).toBeGreaterThanOrEqual(valid * 0.5)
    expect(called).toBeGreaterThanOrEqual(answered * 0.85)
    expect(called).toBeGreaterThan(base + N * 0.25)
  })

  it('calls are 0.75 s apart: a second click inside that does nothing', () => {
    let both = 0
    for (let seed = 1; seed <= 6; seed++) {
      const r = play(seed, [1.0, 1.3])
      if (!r) continue
      const calls = r.msgs.filter((m) => /coming your way|looks elsewhere|range/.test(m)).length
      if (calls > 1) both++
    }
    expect(both).toBe(0)
  })

  it('openness tiers: covered 50%, open 75%, wide open 95%', () => {
    expect(CALL.odds[openness(-0.6)]).toBe(0.5)
    expect(CALL.odds[openness(0)]).toBe(0.75)
    expect(CALL.odds[openness(0.4)]).toBe(0.95)
    expect(CALL.cooldown).toBe(0.75)
  })
})
