// Pre-snap life (D25): defenders mill around but never enter the neutral zone and get set before a
// computer snap; the hard count makes some blitzers show; the road crowd only roars on big downs.
import { describe, expect, it } from 'vitest'
import { DT, crowdPressure, neutralInput, newGame, step, submitCall, type GameState, type PlayerInput } from '../src/index'

function until(s: GameState, cond: () => boolean, inp: () => Record<number, PlayerInput> = () => ({}), max = 60 * 120): boolean {
  for (let n = 0; n < max; n++) {
    if (cond()) return true
    step(s, inp(), DT)
  }
  return cond()
}

describe('pre-snap life', () => {
  it('computer defenders move before the snap, stay out of the neutral zone, and are set when the computer snaps', () => {
    let moved = 0
    for (const seed of [1, 2, 3, 4]) {
      // The human plays CB on the team that defends first: the presnap lasts 6–14 s.
      const s = newGame({ seed, human: { team: 1, offPos: 'WR', defPos: 'CB' }, quarterSeconds: 300 })
      s.firstPossession = 0
      until(s, () => s.phase === 'presnap' && s.play?.special === '' && s.sit.possession === 0)
      const play = s.play!
      const start = new Map(s.players.filter((p) => p.onField && p.team === 1 && !p.human).map((p) => [p.id, { x: p.x, z: p.z }]))
      let maxOff = 0
      while (s.phase === 'presnap') {
        step(s, {}, DT)
        for (const p of s.players) {
          if (!p.onField || p.team !== 1 || p.human || s.phase !== 'presnap') continue
          const st = start.get(p.id)!
          maxOff = Math.max(maxOff, Math.hypot(p.x - st.x, p.z - st.z))
          // (Read the play live: a false start lines everyone up again with a new play.)
          const pl = s.play!
          expect((p.z - pl.losZ) * pl.dir).toBeGreaterThan(0.8)
        }
      }
      if (maxOff > 1) moved++
      // At the snap (computer QB), everyone is back near his real alignment.
      for (const p of s.players) {
        if (!p.onField || p.team !== 1 || p.human) continue
        // His man went in motion and he ran with him (D96): he's wherever the motion took him.
        if (p.ai.role === 'man' && s.play?.motion && p.ai.target === s.play.motion.id) continue
        const d = Math.hypot(p.x - p.ai.homeX, p.z - p.ai.homeZ)
        expect(d, `${p.ai.tag} ${seed}`).toBeLessThan(p.ai.creep ? 3 : 1.6)
      }
    }
    expect(moved).toBeGreaterThanOrEqual(3)
  })

  it('a hard count makes some blitzers show; at most two per play', () => {
    let shown = 0
    let counts = 0
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const s = newGame({ seed, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
      s.firstPossession = 0
      until(s, () => s.phase === 'huddle' && s.awaitingCall === 'offense' && s.sit.possession === 0)
      submitCall(s, 'offense', 'slantFlat', 1)
      // Force a blitz call so there are blitzers to show.
      s.nextCall!.defense = 'cover0'
      until(s, () => s.phase === 'presnap')
      const qb = s.humanId
      for (let k = 0; k < 4 && s.phase === 'presnap'; k++) {
        const inp = { ...neutralInput(0), hardCount: true }
        step(s, { [qb]: inp }, DT)
        for (let i = 0; i < 20; i++) step(s, {}, DT)
      }
      counts = Math.max(counts, s.play?.hardCounts ?? 0)
      shown += s.players.filter((p) => p.onField && p.ai.showT > 0).length
    }
    expect(counts).toBeLessThanOrEqual(2)
    expect(shown).toBeGreaterThan(0)
  })

  it('the road crowd roars only for the visiting offense on 3rd/4th down in a close game', () => {
    const s = newGame({ seed: 3, human: null, quarterSeconds: 300 })
    until(s, () => s.phase === 'presnap' && s.play?.special === '')
    s.sit.possession = 1
    s.sit.down = 3
    s.sit.score = [14, 10]
    expect(crowdPressure(s)).toBeGreaterThan(0)
    s.sit.down = 2
    expect(crowdPressure(s)).toBe(0)
    s.sit.down = 4
    s.sit.score = [35, 3]
    expect(crowdPressure(s)).toBe(0)
    s.sit.score = [14, 10]
    s.sit.possession = 0
    expect(crowdPressure(s)).toBe(0)
  })

  it('three or four units move or talk at once (the whole line counts as one), taking turns (D37, D42)', () => {
    let lineSlid = false
    // Busy share per seed and on average (D99: one call in eight or so is a quiet one, ~0.28; the old
    // per-seed 0.3 bound only held for seeds 1-3 by luck).
    const shares: number[] = []
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      // A human QB: the presnap lasts as long as he wants.
      const s = newGame({ seed, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
      s.firstPossession = 0
      until(s, () => s.phase === 'presnap' && s.play?.special === '' && s.sit.possession === 0)
      const movers = new Set<number>()
      let over = 0
      let busy = 0
      let ticks = 0
      for (let i = 0; i < 60 * 15 && s.phase === 'presnap'; i++, ticks++) {
        step(s, {}, DT)
        let units = 0
        let line = 0
        for (const p of s.players) {
          if (!p.onField || p.team !== 1 || (Math.hypot(p.vx, p.vz) <= 0.4 && !(p.ai.gestT > 0))) continue
          movers.add(p.id)
          if (p.ai.tag.startsWith('DE') || p.ai.tag.startsWith('DT')) line++
          else units++
        }
        if (line >= 3) lineSlid = true
        units += line ? 1 : 0
        if (units > 4) over++
        if (units >= 2) busy++
      }
      expect(ticks).toBeGreaterThan(600)
      expect(over / ticks).toBeLessThan(0.03)
      expect(busy / ticks).toBeGreaterThan(0.2)
      shares.push(busy / ticks)
      expect(movers.size).toBeGreaterThanOrEqual(4)
    }
    expect(shares.reduce((x, y) => x + y, 0) / shares.length).toBeGreaterThan(0.45)
    // The line moves together (slides left or right as one).
    expect(lineSlid).toBe(true)
  })
})
