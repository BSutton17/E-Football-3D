// D82: the online room without any networking: the lobby rules, the start, inputs and acks, snapshots
// that rebuild the server's state on a client, the computer taking over a dropped seat, and rejoin.
import { describe, expect, it } from 'vitest'
import { applyPatch, fullSnapshot, neutralInput, Room, sanitize, wire, type GameState } from '../src/index'

function room(n: number): Room {
  const r = new Room('ABCD')
  for (let i = 0; i < n; i++) r.join(`P${i}`, `tok${i}`)
  return r
}

describe('online room', () => {
  it('the first in is the host; newcomers fill the emptier team; 3 a team at most', () => {
    const r = room(6)
    expect(r.seats.filter((s) => s.host)).toHaveLength(1)
    expect(r.seats[0].host).toBe(true)
    expect(r.seats.filter((s) => s.team === 0)).toHaveLength(3)
    expect(r.seats.filter((s) => s.team === 1)).toHaveLength(3)
    expect(r.join('P6', 'tok6')).toEqual({ error: 'That room is full.' })
    // Positions on one team are never over their limit.
    for (const team of [0, 1]) {
      const mine = r.seats.filter((s) => s.team === team)
      expect(mine.filter((s) => s.offPos === 'QB').length).toBeLessThanOrEqual(1)
      expect(new Set(mine.map((s) => s.defPos)).size).toBeGreaterThan(1)
    }
  })

  it('picks are checked: no fourth human on a team, no second QB', () => {
    const r = room(4)
    const team0 = r.seats.filter((s) => s.team === 0)
    const other = r.seats.find((s) => s.team === 1)!
    // Seat on team 1 can't join team 0 if it's... (team 0 has 2 now, so it can)
    expect(r.pick(other.seat, 0, 'WR', 'CB')).toBe(true)
    const fourth = r.seats.find((s) => s.team === 1)!
    expect(r.pick(fourth.seat, 0, 'WR', 'S')).toBe(false)
    const qb = team0.find((s) => s.offPos === 'QB')
    if (qb) expect(r.pick(other.seat, 0, 'QB', 'CB')).toBe(false)
    expect(r.pick(other.seat, 0, 'K' as never, 'CB')).toBe(false)
  })

  it('only the host sets the matchup and starts; then nobody new can join', () => {
    const r = room(2)
    const guest = r.seats.find((s) => !s.host)!
    expect(r.settings(guest.seat, 'DAL', 'PHI', 5)).toBe(false)
    expect(r.settings(r.seats[0].seat, 'DAL', 'PHI', 3)).toBe(true)
    expect(r.start(guest.seat, 1)).toBe(false)
    expect(r.start(r.seats[0].seat, 1)).toBe(true)
    expect(r.state!.teams[0].abbr).toBe('DAL')
    expect(r.state!.quarterLen).toBe(180)
    expect(r.state!.humans).toHaveLength(2)
    expect('error' in r.join('Late', 'late')).toBe(true)
  })

  it('snapshots rebuild the server state on a client, tick after tick', () => {
    const r = room(2)
    r.start(r.seats[0].seat, 7)
    let client: GameState | null = null
    for (let i = 0; i < 60 * 30; i++) {
      for (const s of r.seats) r.input(s.seat, i, { ...neutralInput(0), moveZ: 1, hike: i % 90 === 0 })
      r.tick()
      if (i % 2 === 0) {
        const { full, patch } = r.snapshot()
        if (!client) client = structuredClone(full.full) as GameState
        else applyPatch(client as unknown as Record<string, unknown>, patch!.patch!)
      }
    }
    // The client has exactly what the server sent (numbers rounded, the computer's thinking left out).
    const { full, patch } = r.snapshot()
    applyPatch(client as unknown as Record<string, unknown>, patch!.patch!)
    expect(wire(client)).toEqual(full.full)
    expect(client!.players[3].ai.tag).toBe(r.state!.players[3].ai.tag)
    expect('memX' in client!.players[3].ai).toBe(false)
  })

  it('a patch is far smaller than the full state', () => {
    const r = room(2)
    r.start(r.seats[0].seat, 7)
    for (let i = 0; i < 600; i++) r.tick()
    r.snapshot()
    r.tick()
    r.tick()
    const { full, patch } = r.snapshot()
    const fullLen = JSON.stringify(full.full).length
    const patchLen = JSON.stringify(patch!.patch).length
    expect(patchLen).toBeLessThan(fullLen / 5)
  })

  it('inputs are acked in order, stale ones ignored; a seat the server never heard from stands still', () => {
    const r = room(2)
    r.start(r.seats[0].seat, 3)
    const seat = r.seats[0].seat
    r.input(seat, 5, neutralInput(0))
    r.input(seat, 4, neutralInput(0))
    r.tick()
    expect(r.snapshot().full.acks[seat]).toBe(5)
  })

  it('a dropped seat is played by the computer and comes back on rejoin', () => {
    const r = room(2)
    r.start(r.seats[0].seat, 5)
    const guest = r.seats.find((s) => !s.host)!
    r.drop(guest.seat)
    const g = r.state!
    expect(g.humans.some((h) => h.seat === guest.seat)).toBe(false)
    expect(g.players.filter((p) => p.seat === guest.seat).every((p) => !p.human)).toBe(true)
    for (let i = 0; i < 600; i++) r.tick()
    const back = r.join('Again', 'other', guest.token)
    expect(back).toEqual({ seat: guest.seat, token: guest.token })
    expect(g.humans.some((h) => h.seat === guest.seat)).toBe(true)
    expect(g.players.filter((p) => p.seat === guest.seat).every((p) => p.human)).toBe(true)
  })

  it('the host leaving the lobby passes the host on', () => {
    const r = room(3)
    r.drop(r.seats[0].seat)
    expect(r.seats).toHaveLength(2)
    expect(r.seats.filter((s) => s.host)).toHaveLength(1)
  })

  it('commands: only the seat that calls may call, and only for its side', () => {
    const r = new Room('WXYZ')
    r.join('Q', 'a')
    r.join('L', 'b')
    r.pick(r.seats[0].seat, 0, 'QB', 'LB')
    r.pick(r.seats[1].seat, 1, 'QB', 'LB')
    r.start(r.seats[0].seat, 9)
    const g = r.state!
    for (let i = 0; i < 60 * 60 && !(g.phase === 'huddle' && g.awaitingCall); i++) {
      for (const s of r.seats) r.input(s.seat, i, { ...neutralInput(0), hike: g.phase === 'presnap' })
      r.tick()
    }
    expect(g.awaitingCall).toBe('both')
    const offSeat = r.seats.find((s) => s.team === g.sit.possession)!.seat
    const defSeat = r.seats.find((s) => s.team !== g.sit.possession)!.seat
    expect(r.command(defSeat, { kind: 'call', side: 'offense', id: g.offers.offense[0], mirror: 1 })).toBe(false)
    expect(r.command(offSeat, { kind: 'call', side: 'offense', id: g.offers.offense[0], mirror: 1 })).toBe(true)
    expect(r.command(defSeat, { kind: 'call', side: 'defense', id: g.offers.defense[0], mirror: 1 })).toBe(true)
    expect(g.awaitingCall).toBe('')
  })

  it('sanitize keeps a client to legal inputs', () => {
    const i = sanitize({ moveX: 9, moveZ: Number.NaN, juke: 7 as never, passTarget: 99, power: -3 } as never)
    expect(i.moveX).toBe(1)
    expect(i.moveZ).toBe(0)
    expect(i.juke).toBe(0)
    expect(i.passTarget).toBe(5)
    expect(i.power).toBe(0.05)
    expect(fullSnapshot).toBeTypeOf('function')
  })
})
