// D95: in the NFL a runner isn't down until an opponent touches him. A carrier who dives or falls
// untouched gets up and keeps going; a defender who touches him while he's on the ground ends it.
import { describe, expect, it } from 'vitest'
import { DT, newGame, step } from '../src/index'
import { DOWN_TOUCH, whistles } from '../src/game/live'
import { carrierOf } from '../src/ai/common'

function liveWithCarrier(seed: number) {
  const s = newGame({ seed, human: null, quarterSeconds: 100000 })
  for (let i = 0; i < 60 * 60; i++) {
    step(s, {}, DT)
    const c = s.phase === 'live' ? carrierOf(s) : null
    if (c && s.ball.state === 'held') return { s, c }
  }
  throw new Error('no live carrier')
}

describe('down by contact', () => {
  it('a carrier on the ground untouched is not down; a touch makes him down', () => {
    const { s, c } = liveWithCarrier(3)
    // Clear everyone away and put him on the ground mid-field, as after a dive.
    for (const p of s.players) if (p.onField && p.team !== c.team) { p.x = c.x + 20; p.z = c.z + 20 }
    c.downT = 0.9
    whistles(s)
    expect(s.play!.result).toBeFalsy()
    // A defender arrives and touches him.
    const d = s.players.find((p) => p.onField && p.team !== c.team)!
    d.x = c.x + DOWN_TOUCH * 0.8
    d.z = c.z
    whistles(s)
    expect(s.play!.result).toBe('tackle')
    expect(s.play!.tackler).toBe(d.id)
  })

  it('a made tackle is down by contact whoever is near', () => {
    const { s, c } = liveWithCarrier(4)
    for (const p of s.players) if (p.onField && p.team !== c.team) { p.x = c.x + 20; p.z = c.z + 20 }
    c.downT = 0.9
    s.play!.downBy = c.id
    whistles(s)
    expect(s.play!.result).toBe('tackle')
  })
})
