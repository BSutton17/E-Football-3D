// D74: the human QB double-taps a back's or tight end's number before the snap to keep him in to block
// (and again to send him back out).
import { describe, expect, it } from 'vitest'
import { DT, neutralInput, newGame, step, submitCall, type GameState } from '../src/index'

function until(s: GameState, c: () => boolean, inp: () => Record<number, ReturnType<typeof neutralInput>> = () => ({}), max = 60 * 120) {
  for (let n = 0; n < max; n++) {
    if (c()) return true
    step(s, inp(), DT)
  }
  return c()
}

function presnap(seed: number) {
  const s = newGame({ seed, human: { team: 0, offPos: 'QB', defPos: 'LB' }, quarterSeconds: 300 })
  s.firstPossession = 0
  until(s, () => s.phase === 'huddle' && s.awaitingCall === 'offense')
  submitCall(s, 'offense', 'fourVerts')
  until(s, () => s.phase === 'presnap')
  const qb = s.players[s.humanId]
  const slot = s.play!.receivers.findIndex((id) => s.players[id].pos === 'RB') + 1
  return { s, qb, slot, rb: s.players[s.play!.receivers[slot - 1]] }
}

describe('keep a back in to block', () => {
  it('double-tap keeps him in; he pass-protects after the snap instead of running his route', () => {
    const { s, qb, slot, rb } = presnap(2)
    expect(slot).toBeGreaterThan(0)
    expect(rb.ai.role).toBe('route')
    step(s, { [qb.id]: { ...neutralInput(qb.lookYaw), keepIn: slot } }, DT)
    expect(rb.ai.role).toBe('passPro')
    expect(s.events.some((e) => e.kind === 'message' && e.text?.includes('stay in and block'))).toBe(true)
    const z0 = rb.z
    step(s, { [qb.id]: { ...neutralInput(qb.lookYaw), hike: true } }, DT)
    until(s, () => s.time - s.play!.snapT > 1.5, () => ({ [qb.id]: neutralInput(qb.lookYaw) }), 200)
    // Still in the backfield, not 8+ yards down the field on a check-down.
    expect((rb.z - s.play!.losZ) * s.play!.dir).toBeLessThan(1)
    expect(Math.abs(rb.z - z0)).toBeLessThan(5)
  })

  it('double-tap again sends him back out on his route; a receiver cannot be kept in', () => {
    const { s, qb, slot, rb } = presnap(2)
    const route = rb.ai.routeName
    step(s, { [qb.id]: { ...neutralInput(qb.lookYaw), keepIn: slot } }, DT)
    step(s, { [qb.id]: { ...neutralInput(qb.lookYaw), keepIn: slot } }, DT)
    expect(rb.ai.role).toBe('route')
    expect(rb.ai.routeName).toBe(route)
    expect(rb.ai.route.length).toBeGreaterThan(0)
    const wrSlot = s.play!.receivers.findIndex((id) => s.players[id].pos === 'WR') + 1
    const wr = s.players[s.play!.receivers[wrSlot - 1]]
    step(s, { [qb.id]: { ...neutralInput(qb.lookYaw), keepIn: wrSlot } }, DT)
    expect(wr.ai.role).toBe('route')
  })
})
