// D76: a human linebacker or DB clicks to fight through a block: a chance each click (not a sure thing),
// from his strength, feet, hands and tackling against the blocker's.
import { describe, expect, it } from 'vitest'
import { DT, newGame, step, updateBlocks, type GameState, type Player } from '../src/index'

function livePass(seed: number): GameState {
  const s = newGame({ seed, quarterSeconds: 300 })
  for (let n = 0; n < 60 * 600; n++) {
    if (s.phase === 'huddle' && s.nextCall) s.nextCall.offense = 'fourVerts'
    step(s, {}, DT)
    if (s.phase === 'live' && s.play && !s.play.special && s.time - s.play.snapT > 0.2) return s
  }
  throw new Error('no live pass play')
}

/** Seconds until the defender gets off the block (cap 4 s), clicking every 0.3 s or never. */
function shedTime(s: GameState, b: Player, d: Player, click: boolean): number {
  const x = b.x
  const z = b.z
  for (let trial = 0, total = 0; ; trial++) {
    if (trial === 200) return total / 200
    s.play!.flags = []
    b.x = x
    b.z = z
    d.x = x
    d.z = z + s.play!.dir * 1.0
    b.vx = b.vz = d.vx = d.vz = 0
    b.engaged = d.id
    d.engaged = b.id
    b.engageT = d.engageT = 0
    d.rushCd = 0
    d.shedT = 0
    let t = 0
    while (d.engaged === b.id && t < 4) {
      const tick = Math.round(t / DT)
      updateBlocks(s, DT, s.rng, (p) => (p === d && click && tick % 18 === 0 ? { kind: 'power', side: 0 } : null))
      t += DT
    }
    total += t
  }
}

describe('a linebacker or DB fights through a block', () => {
  it('clicking gets a corner off a receiver\'s block much sooner, and off a lineman less easily', () => {
    const s = livePass(3)
    const off = s.sit.possession
    const wr = s.players.find((p) => p.onField && p.team === off && p.pos === 'WR')!
    const ol = s.players.find((p) => p.onField && p.team === off && p.pos === 'G')!
    const cb = s.players.find((p) => p.onField && p.team !== off && p.pos === 'CB')!
    // Keep everyone else out of it.
    for (const p of s.players) if (p.engaged >= 0 && p !== wr && p !== cb) p.engaged = -1
    cb.human = true
    const idle = shedTime(s, wr, cb, false)
    const fight = shedTime(s, wr, cb, true)
    expect(fight).toBeLessThan(idle * 0.6)
    expect(fight).toBeGreaterThan(0.2) // a chance per click, not a sure thing
    const vsOl = shedTime(s, ol, cb, true)
    expect(vsOl).toBeGreaterThan(fight)
  })
})
