// D130: the coaches watch the game. The offense leans to what's working (±0.12), play action comes after
// the runs work, the same formation isn't shown snap after snap, the defense counters the other offense's
// run/pass mix, and the call screen gets a reason line and the drive so far.
import { describe, expect, it } from 'vitest'
import {
  adaptShift, ADAPT_MAX, chooseDefense, chooseOffense, DEF_BY_ID, defenseReason, defShape, driveLog, gamePassRate, newGame,
  offenseReason, offerDefense, offerOffense, passRate, PLAY_BY_ID, PLAYBOOK, DT, step, submitCall, neutralInput,
} from '../src/index'
import { makeRng } from '../src/rng'
import type { CallLogEntry, GameState, TeamId } from '../src/types'

function at(down: number, distance: number, yardLine: number): GameState {
  const s = newGame({ seed: 7, human: { team: 0, offPos: 'QB', defPos: 'S' }, quarterSeconds: 300 })
  s.sit.possession = 1
  Object.assign(s.sit, { down, distance, yardLine, quarter: 2, clock: 200, score: [0, 0] })
  return s
}

const RUN = PLAYBOOK.find((p) => p.kind === 'run' && p.id !== 'kneel')!.id
const PASS = PLAYBOOK.find((p) => p.kind === 'pass')!.id
function entry(team: TeamId, off: string, gain: number, success: boolean, drive = 1): CallLogEntry {
  return { team, drive, off, def: 'cover3', down: 1, dist: 10, yl: 30, gain, result: 'tackle', success }
}

describe('the coaches learn from the game (D130)', () => {
  it('logs every scrimmage play with its drive, and ends a drive when the ball changes hands', () => {
    const s = newGame({ seed: 3, quarterSeconds: 300 })
    for (let n = 0; n < 60 * 60 * 8 && !s.over; n++) step(s, {}, DT)
    const log = s.callLog!
    expect(log.length).toBeGreaterThan(20)
    for (let i = 1; i < log.length; i++) {
      if (log[i].team !== log[i - 1].team) expect(log[i - 1].ends).toBe(true)
      expect(log[i].drive).toBe(log[i - 1].ends ? log[i - 1].drive + 1 : log[i - 1].drive)
    }
  }, 120000)

  it('leans toward the pass when the passes work and the runs don\'t, but never past ±0.12', () => {
    const s = at(1, 10, 40)
    expect(adaptShift(s)).toBe(0)
    s.callLog = [...Array(6)].map(() => entry(1, PASS, 9, true)).concat([...Array(6)].map(() => entry(1, RUN, 1, false)))
    expect(adaptShift(s)).toBeGreaterThan(0.1)
    expect(adaptShift(s)).toBeLessThanOrEqual(ADAPT_MAX)
    expect(gamePassRate(s)).toBeCloseTo(passRate(s) + adaptShift(s), 5)
    s.callLog = [...Array(6)].map(() => entry(1, PASS, 0, false)).concat([...Array(6)].map(() => entry(1, RUN, 6, true)))
    expect(adaptShift(s)).toBeLessThan(-0.1)
    // The other team's plays don't count.
    s.sit.possession = 0
    expect(adaptShift(s)).toBe(0)
  })

  it('play action comes up more after the runs have been working', () => {
    const count = (s: GameState) => {
      const rng = makeRng(5)
      let pa = 0
      for (let i = 0; i < 3000; i++) {
        s.recentCalls = [[], []]
        if (PLAY_BY_ID[chooseOffense(s, rng).id].kind === 'pa') pa++
      }
      return pa
    }
    const cold = at(1, 10, 40)
    const hot = at(1, 10, 40)
    // Same pass/run success for both sides of the ledger so the run/pass lean stays put.
    hot.callLog = [...Array(5)].map(() => entry(1, RUN, 7, true))
    hot.callLog.push(...[...Array(5)].map(() => entry(1, PASS, 7, true)))
    expect(count(hot)).toBeGreaterThan(count(cold) * 1.3)
  })

  it('the same formation is less likely right after it was called', () => {
    const s = at(1, 10, 40)
    const rng = makeRng(9)
    const form = PLAY_BY_ID[chooseOffense(s, makeRng(1)).id].formation
    let same = 0, base = 0
    for (let i = 0; i < 3000; i++) {
      s.recentCalls = [[], []]
      if (PLAY_BY_ID[chooseOffense(s, rng).id].formation === form) base++
      const two = PLAYBOOK.filter((p) => p.formation === form).slice(0, 2).map((p) => p.id)
      s.recentCalls = [[], [...two]]
      if (PLAY_BY_ID[chooseOffense(s, rng).id].formation === form) same++
    }
    expect(same).toBeLessThan(base * 0.6)
  })

  it('the defense plays a heavier front against a team that keeps running (and more coverage against one that keeps throwing)', () => {
    const share = (s: GameState, f: (id: string) => boolean) => {
      const rng = makeRng(13)
      let n = 0
      for (let i = 0; i < 3000; i++) if (f(chooseDefense(s, rng))) n++
      return n / 3000
    }
    const heavy = (id: string) => defShape(DEF_BY_ID[id]).heavy
    const cover = (id: string) => defShape(DEF_BY_ID[id]).deep >= 2 || defShape(DEF_BY_ID[id]).light
    const none = at(2, 6, 45)
    const runner = at(2, 6, 45)
    runner.callLog = [...Array(10)].map(() => entry(1, RUN, 3, false))
    const thrower = at(2, 6, 45)
    thrower.callLog = [...Array(10)].map(() => entry(1, PASS, 3, false))
    const light = (id: string) => defShape(DEF_BY_ID[id]).light
    // Most fronts already count as heavy, so the change shows most in the light (nickel/dime) calls.
    expect(share(runner, heavy)).toBeGreaterThan(share(none, heavy))
    expect(share(runner, light)).toBeLessThan(share(none, light) * 0.8)
    expect(share(thrower, light)).toBeGreaterThan(share(none, light) * 1.2)
    expect(share(thrower, cover)).toBeGreaterThan(share(none, cover))
  })

  it('gives a reason for every suggested call, and talks about the sticks on 3rd & 7', () => {
    const rng = makeRng(4)
    for (const [d, dist, yl] of [[1, 10, 25], [2, 3, 60], [3, 7, 45], [3, 1, 70], [1, 1, 99], [4, 2, 80], [3, 15, 20]]) {
      const s = at(d, dist, yl)
      const c = chooseOffense(s, rng).id
      for (const id of offerOffense(s, rng, c)) expect(offenseReason(s, id).length).toBeGreaterThan(5)
      const dc = chooseDefense(s, rng)
      for (const id of offerDefense(s, rng, dc)) expect(defenseReason(s, id).length).toBeGreaterThan(5)
    }
    const s = at(3, 7, 45)
    let sticks = 0
    for (let i = 0; i < 40; i++) {
      s.recentCalls = [[], []]
      const id = chooseOffense(s, rng).id
      if (PLAY_BY_ID[id].kind === 'pass' && /sticks/.test(offenseReason(s, id))) sticks++
    }
    expect(sticks).toBeGreaterThan(5)
  })

  it('the call screen sees the drive so far', () => {
    const s = newGame({ seed: 5, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 900 })
    let seen = 0
    for (let n = 0; n < 60 * 60 * 12 && seen < 3; n++) {
      if (s.phase === 'huddle' && s.awaitingCall === 'offense') {
        const d = driveLog(s)
        if (d.length) {
          expect(d.every((e) => e.team === 0 && e.drive === d[0].drive)).toBe(true)
          seen++
        }
        submitCall(s, 'offense', 'izSingle', 1)
      }
      if (s.phase === 'huddle' && s.awaitingCall === 'defense') submitCall(s, 'defense', s.offers.defense[0], 1)
      step(s, { [s.humanId]: { ...neutralInput(0), hike: s.phase === 'presnap' } }, DT)
    }
    expect(seen).toBeGreaterThan(0)
  }, 120000)
})
