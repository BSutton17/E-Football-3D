// D104: every passing play has a red primary route; wheel routes are blue the whole way; plays that
// already had a red primary keep it.
import { describe, expect, it } from 'vitest'
import { PLAYBOOK, offenseArt } from '../src/index'
import { AUTH_FORMATIONS, AUTH_PLAYS } from '../src/plays/authored'
import { FORMATIONS } from '../src/plays/formations'
import { classifyPath } from '../src/plays/routes'

describe('route colours (D104)', () => {
  const passing = PLAYBOOK.filter((p) => p.kind !== 'run')

  it('every pass, play-action and screen play has a red primary, and it is a real route', () => {
    for (const p of passing) {
      const reds = Object.entries(p.colors ?? {}).filter(([, c]) => c === 'red').map(([r]) => r)
      expect(reds.length, p.id).toBeGreaterThan(0)
      for (const r of reds) expect(p.routes[r as never], `${p.id} ${r}`).not.toBe('block')
    }
  })

  it('every wheel route is drawn blue, never red', () => {
    let wheels = 0
    for (const p of passing) {
      for (const [role, r] of Object.entries(p.routes)) {
        if (r !== 'wheel') continue
        wheels++
        expect(p.colors?.[role as never], `${p.id} ${role}`).toBe('wheel')
        const line = offenseArt(p.id, 1).lines.find((l) => l.kind === 'route' && l.owner === role)
        expect(line?.color, `${p.id} ${role}`).toBe('wheel')
      }
    }
    // HB Motion Wheel, plus the out-and-up routes from E-Football-Two's book.
    expect(wheels).toBeGreaterThanOrEqual(5)
  })

  it('a play that already had a red primary keeps the same one', () => {
    for (const ap of AUTH_PLAYS) {
      const p = PLAYBOOK.find((q) => q.id === 'a_' + ap.id)
      if (!p) continue
      const f = FORMATIONS[ap.f]
      for (const [slot, a] of Object.entries(ap.a)) {
        if (a === 'block' || a.c !== 'red') continue
        const role = f.slots![slot as never] as string
        if (p.routes[role as never] === 'wheel') continue
        expect(p.colors?.[role as never], `${p.id} ${role}`).toBe('red')
      }
    }
  })

  it('a wheel is out to the flat, then up the field', () => {
    expect(classifyPath([[-15.7, 1.6], [-15.3, 21.3]], -1)).toBe('wheel')
    expect(classifyPath([[9, 3.3], [9.4, 16.2]], 1)).toBe('wheel')
    // A go route straight up, and a corner, are not wheels.
    expect(classifyPath([[0, 20]], 1)).not.toBe('wheel')
    expect(classifyPath([[0, 10], [6, 18]], 1)).not.toBe('wheel')
    void AUTH_FORMATIONS
  })
})
