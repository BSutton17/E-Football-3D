// D92: pausing an online game for everyone, and the computer taking over a seat that goes quiet.
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, ONLINE, Room } from '../src/index'

function started(n: number, seed = 7): Room {
  const r = new Room('PAUS')
  for (let i = 0; i < n; i++) r.join(`P${i}`, `tok${i}`)
  r.start(r.seats[0].seat, seed)
  return r
}

/** One tick with an input from every seat in `talking`. */
function tick(r: Room, talking: number[], seq: number) {
  for (const s of talking) r.input(s, seq, neutralInput(0))
  r.tick()
}

describe('online pause (D92)', () => {
  it('stops the game for everyone; resume counts down, then play goes on', () => {
    const r = started(2)
    const g = r.state!
    const seats = r.seats.map((s) => s.seat)
    let seq = 0
    for (let i = 0; i < 120; i++) tick(r, seats, ++seq)
    const guest = seats[1]
    expect(r.command(guest, { kind: 'pause' })).toBe(true)
    expect(g.netPause?.name).toBe('P1')
    const before = { tick: g.tick, timer: g.timer, phaseT: g.phaseT, clock: g.sit.clock }
    for (let i = 0; i < 300; i++) tick(r, seats, ++seq)
    expect({ tick: g.tick, timer: g.timer, phaseT: g.phaseT, clock: g.sit.clock }).toEqual(before)
    // Inputs during the pause are still acknowledged (the clients' replay buffers drain).
    expect(r.snapshot().full.acks[guest]).toBe(seq)
    // Anyone resumes (the host here); the game waits out the countdown, then moves.
    expect(r.command(seats[0], { kind: 'resume' })).toBe(true)
    for (let i = 0; i < Math.floor(ONLINE.resumeCount / DT) - 5; i++) tick(r, seats, ++seq)
    expect(g.tick).toBe(before.tick)
    expect(g.netPause?.resumeIn).toBeGreaterThan(0)
    for (let i = 0; i < 20; i++) tick(r, seats, ++seq)
    expect(g.netPause).toBeNull()
    expect(g.tick).toBeGreaterThan(before.tick)
  })

  it('each seat has a few pauses a game, and a pause ends by itself', () => {
    const r = started(2)
    const g = r.state!
    const seats = r.seats.map((s) => s.seat)
    let seq = 0
    for (let k = 0; k < ONLINE.pauses; k++) {
      expect(r.command(seats[0], { kind: 'pause' })).toBe(true)
      // A second pause on top of one does nothing.
      expect(r.command(seats[1], { kind: 'pause' })).toBe(false)
      r.resume()
      for (let i = 0; i < (ONLINE.resumeCount + 0.2) / DT; i++) tick(r, seats, ++seq)
      expect(g.netPause).toBeNull()
    }
    expect(r.command(seats[0], { kind: 'pause' })).toBe(false)
    expect(g.pausesLeft?.[seats[1]]).toBe(ONLINE.pauses)
    // Left alone, a pause runs out and play resumes.
    expect(r.command(seats[1], { kind: 'pause' })).toBe(true)
    for (let i = 0; i < (ONLINE.pauseMax + ONLINE.resumeCount + 0.5) / DT; i++) tick(r, seats, ++seq)
    expect(g.netPause).toBeNull()
  })
})

describe('a seat that goes quiet (D92)', () => {
  it('is played by the computer after a few seconds, and is his again with his next input', () => {
    const r = started(2)
    const g = r.state!
    const [host, guest] = r.seats.map((s) => s.seat)
    let seq = 0
    // Both talking past the kickoff grace.
    for (let i = 0; i < (ONLINE.startGrace + 1) / DT; i++) tick(r, [host, guest], ++seq)
    expect(g.humans.some((h) => h.seat === guest)).toBe(true)
    // The guest's phone goes to another app: nothing from him.
    for (let i = 0; i < (ONLINE.silentAfter + 0.5) / DT; i++) tick(r, [host], ++seq)
    expect(g.humans.some((h) => h.seat === guest)).toBe(false)
    expect(g.players.filter((p) => p.seat === guest).every((p) => !p.human)).toBe(true)
    expect(g.away).toEqual([{ seat: guest, name: 'P1' }])
    // The host, still talking, is never benched.
    expect(g.humans.some((h) => h.seat === host)).toBe(true)
    // He's back.
    tick(r, [host, guest], ++seq)
    expect(g.humans.some((h) => h.seat === guest)).toBe(true)
    expect(g.players.filter((p) => p.seat === guest).every((p) => p.human)).toBe(true)
    expect(g.away).toEqual([])
  })

  it('a dropped seat shows as away until it rejoins', () => {
    const r = started(2)
    const g = r.state!
    const guest = r.seats[1]
    r.drop(guest.seat)
    expect(g.away?.map((a) => a.seat)).toEqual([guest.seat])
    r.join('P1', 'x', guest.token)
    expect(g.away).toEqual([])
  })
})
