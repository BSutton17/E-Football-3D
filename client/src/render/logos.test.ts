// D103: every team in the game has its logo file, and nothing else is claimed to.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { NFL_TEAMS } from '@efb/sim'
import { LOGO_TEAMS } from './logos'

describe('team logos (D103)', () => {
  it('each of the 32 teams has a logo SVG in public/logos', () => {
    expect(NFL_TEAMS.length).toBe(32)
    for (const t of NFL_TEAMS) {
      expect(LOGO_TEAMS.has(t.abbr), t.abbr).toBe(true)
      const f = join(__dirname, '../../public/logos', `${t.abbr}.svg`)
      expect(existsSync(f), f).toBe(true)
      const svg = readFileSync(f, 'utf8')
      expect(svg.startsWith('<svg'), t.abbr).toBe(true)
      expect(svg).toMatch(/viewBox="[^"]+"/)
      // No script or outside reference sneaks in with the drawing.
      expect(svg).not.toMatch(/<script|href="http|on[a-z]+=/i)
    }
    expect(LOGO_TEAMS.size).toBe(32)
  })
})
