// D91: phone autopilot. With the stick untouched, a human receiver runs his route and a human corner
// covers like the computer would; any stick input takes over at once; the ball carrier is never driven.
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, submitCall, type GameState, type Player } from '../src/index'

function toSnap(seed: number, offense: boolean): { s: GameState; me: Player } | null {
  const s = newGame({ seed, human: { team: 0, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
  let ok = false
  for (let n = 0; n < 60 * 600 && !ok; n++) {
    if (s.phase === 'huddle' && s.awaitingCall === 'offense') submitCall(s, 'offense', 'fourVerts')
    if (s.phase === 'huddle' && s.awaitingCall === 'defense') submitCall(s, 'defense', 'cover1')
    if (s.phase === 'huddle' && s.nextCall) {
      if (s.sit.possession === 0) s.nextCall.offense = 'fourVerts'
      else s.nextCall.defense = 'cover1'
    }
    step(s, {}, DT)
    ok = s.phase === 'presnap' && (s.sit.possession === 0) === offense && !!s.play && !s.play.special
  }
  if (!ok) return null
  return { s, me: s.players[s.humanId] }
}

function run(s: GameState, me: Player, secs: number, inp: () => ReturnType<typeof neutralInput>) {
  for (let n = 0; n < secs * 60 && s.phase !== 'dead'; n++) {
    if (s.phase === 'presnap') step(s, { [me.id]: { ...inp(), hike: true } }, DT)
    else step(s, { [me.id]: inp() }, DT)
  }
}

describe('phone autopilot', () => {
  it('an idle receiver runs his route with autopilot on, and stands without it', () => {
    let on = 0
    let off = 0
    let n = 0
    for (let seed = 1; seed <= 6; seed++) {
      for (const auto of [true, false]) {
        const r = toSnap(seed, true)
        if (!r) continue
        const { s, me } = r
        const z0 = me.z
        const look = s.play!.dir === 1 ? 0 : Math.PI
        run(s, me, 2.5, () => ({ ...neutralInput(look), autopilot: auto }))
        const gained = (me.z - z0) * s.play!.dir
        if (auto) on += gained
        else off += gained
        if (auto) n++
      }
    }
    expect(n).toBeGreaterThan(3)
    expect(on / n).toBeGreaterThan(8) // a go route: well downfield in 2.5 s
    expect(off / n).toBeLessThan(1)
  })

  it('stick input takes over at once', () => {
    const r = toSnap(2, true)!
    const { s, me } = r
    const look = s.play!.dir === 1 ? 0 : Math.PI
    // Run straight backward, against the route.
    run(s, me, 1.5, () => ({ ...neutralInput(look), autopilot: true, moveZ: -s.play!.dir }))
    expect((me.z - s.play!.losZ) * s.play!.dir).toBeLessThan(0)
  })

  it('an idle corner covers his man', () => {
    let near = 0
    let n = 0
    for (let seed = 1; seed <= 6; seed++) {
      const r = toSnap(seed, false)
      if (!r) continue
      const { s, me } = r
      const look = s.play!.dir === 1 ? Math.PI : 0
      run(s, me, 2, () => ({ ...neutralInput(look), autopilot: true }))
      if (me.ai.role !== 'man' || me.ai.target < 0) continue
      const man = s.players[me.ai.target]
      n++
      if (Math.hypot(man.x - me.x, man.z - me.z) < 6) near++
    }
    expect(n).toBeGreaterThan(2)
    expect(near / n).toBeGreaterThan(0.6)
  })
})
