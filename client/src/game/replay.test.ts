import { describe, expect, it } from 'vitest'
import { DT, newGame, step } from '@efb/sim'
import { ReplayDeck, applyFrame, bigPlay } from './replay'

describe('instant replay (D118)', () => {
  it('records a big play, names it, and plays it back onto a copy', () => {
    const titles: string[] = []
    let checked = false
    for (const seed of [1, 2, 3]) {
      const s = newGame({ seed, human: null, quarterSeconds: 300 })
      const deck = new ReplayDeck()
      for (let i = 0; i < 60 * 60 * 30 && !s.over && titles.length < 6; i++) {
        step(s, {}, DT)
        deck.record(s)
        if (deck.ready(s)) {
          const title = deck.pending
          titles.push(title)
          expect(deck.frames.length).toBeGreaterThan(60)
          deck.start(s)
          const r = deck.playing!
          expect(r.title).toBe(title)
          // Played back: the copy shows the recorded positions; the real game is untouched.
          const realX = s.players.map((p) => p.x)
          const f = r.frames[Math.floor(r.frames.length / 2)]
          applyFrame(r.view, f)
          const i0 = f.ps.findIndex((q) => q)
          expect(r.view.players[i0].x).toBe(f.ps[i0]!.x)
          expect(s.players.map((p) => p.x)).toEqual(realX)
          let n = 0
          while (deck.advance(1 / 60)) n++
          expect(n).toBeGreaterThan(30)
          checked = true
        }
      }
    }
    expect(checked).toBe(true)
    for (const t of titles) expect(t).toMatch(/Touchdown|Pick six|Interception|-yard run|-yard pass/)
  }, 120000)

  it('a short gain is not a big play', () => {
    const s = newGame({ seed: 1, human: null, quarterSeconds: 300 })
    for (let i = 0; i < 60 * 60 && !(s.play && s.play.special === ''); i++) step(s, {}, DT)
    s.play!.result = 'tackle'
    s.play!.isRun = true
    s.play!.yards = 7
    expect(bigPlay(s, false)).toBe('')
    s.play!.yards = 24
    expect(bigPlay(s, false)).toBe('24-yard run')
    expect(bigPlay(s, true)).toBe('Interception')
  })
})
