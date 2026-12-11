// The bigger playbook (E-Football-Two's authored plays), the three-card shortlists and the play art.
import { describe, expect, it } from 'vitest'
import {
  DEF_BY_ID, DEF_CALLS, DT, FORMATIONS, PLAYBOOK, PLAY_BY_ID, defKind, defenseArt, liveArt, newGame, offenseArt, step,
  type GameState,
} from '../src/index'
import { setupPlay } from '../src/game/setup'
import { snap } from '../src/game/live'
import { offerDefense, offerOffense } from '../src/ai/coach'

function scrimmage(seed: number): GameState {
  const s = newGame({ seed, human: null, quarterSeconds: 300 })
  for (let i = 0; i < 60 * 60 && !(s.phase === 'presnap' && s.play?.special === ''); i++) step(s, {}, DT)
  return s
}

describe('playbook (E-Football-Two port)', () => {
  it('has the 131 authored passes and a run from each formation with a back, all with valid formations', () => {
    const efb2 = PLAYBOOK.filter((p) => p.source === 'efb2')
    // 131 authored passes, the play-action ones (PA …, boots) marked as such (D73).
    expect(efb2.filter((p) => p.kind === 'pass' || p.kind === 'pa').length).toBe(131)
    expect(efb2.filter((p) => p.kind === 'pa').map((p) => p.name).sort()).toEqual(['Boot', 'PA Crossers', 'Shift Boot'])
    expect(efb2.filter((p) => p.kind === 'run').length).toBeGreaterThanOrEqual(15)
    for (const p of PLAYBOOK) {
      const f = FORMATIONS[p.formation]
      expect(f, p.id).toBeDefined()
      // Every route belongs to someone in the formation, and every receiver has a job.
      for (const role of Object.keys(p.routes)) expect(f.spots.some((sp) => sp.role === role), `${p.id} ${role}`).toBe(true)
      for (const r of p.reads) expect(p.routes[r], `${p.id} read ${r}`).toBeDefined()
    }
  })

  it('every authored play lines up and runs two seconds without breaking anything', () => {
    const s = scrimmage(5)
    for (const p of PLAYBOOK.filter((q) => q.source === 'efb2')) {
      s.nextCall = { offense: p.id, defense: 'cover3', mirror: (p.id.length % 2 ? 1 : -1) as 1 | -1 }
      s.phase = 'presnap'
      setupPlay(s)
      const eligible = s.players.filter((q) => q.onField && q.team === s.sit.possession && ['WR', 'TE', 'RB', 'FB'].includes(q.pos))
      expect(eligible.length, p.id).toBe(5)
      snap(s)
      for (let i = 0; i < 120; i++) step(s, {}, DT)
      for (const q of s.players) {
        expect(Number.isFinite(q.x) && Number.isFinite(q.z), p.id).toBe(true)
        if (q.onField && q.ai.role === 'route') expect(q.ai.route.every((w) => w.x >= 1 && w.x <= 52.4), p.id).toBe(true)
      }
    }
  })
})

describe('play-call shortlists', () => {
  it('offense: three plays from three different formations, the coach’s call first', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = scrimmage(seed)
      const coach = s.nextCall!.offense
      const ids = offerOffense(s, s.rng, coach)
      expect(ids[0]).toBe(coach)
      expect(ids.length).toBe(3)
      expect(new Set(ids.map((id) => PLAY_BY_ID[id].formation)).size).toBe(3)
    }
  })

  it('defense: one zone, one man, one pressure', () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = scrimmage(seed)
      const ids = offerDefense(s, s.rng, s.nextCall!.defense)
      expect(ids.map((id) => defKind(DEF_BY_ID[id]))).toEqual(['zone', 'man', 'blitz'])
      expect(ids).toContain(s.nextCall!.defense)
    }
  })
})

describe('play art', () => {
  it('draws every play and every defense with finite coordinates', () => {
    const finite = (art: ReturnType<typeof offenseArt>) =>
      art.dots.every((d) => Number.isFinite(d.x) && Number.isFinite(d.y)) && art.lines.every((l) => l.pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)))
    for (const p of PLAYBOOK) {
      const a = offenseArt(p.id, 1)
      expect(a.dots.length, p.id).toBe(11)
      expect(finite(a), p.id).toBe(true)
    }
    for (const d of DEF_CALLS) {
      const a = defenseArt(d.id)
      expect(a.dots.filter((q) => q.side === 'def').length, d.id).toBe(11)
      expect(finite(a), d.id).toBe(true)
    }
  })

  it('the live card keeps the other side’s assignments secret', () => {
    const s = scrimmage(3)
    const all = liveArt(s)!
    const off = liveArt(s, 'off')!
    expect(all.dots.length).toBe(22)
    expect(off.dots.length).toBe(22)
    expect(off.zones.length).toBe(0)
    expect(off.lines.every((l) => l.kind !== 'man' && l.kind !== 'rush' && l.kind !== 'zone')).toBe(true)
    const def = liveArt(s, 'def')!
    expect(def.lines.every((l) => l.kind !== 'route' && l.kind !== 'run')).toBe(true)
  })
})
