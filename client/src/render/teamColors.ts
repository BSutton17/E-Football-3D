// What the two teams look like (D5 → D26: real NFL colors). TEAM_COLORS is [home, away] and is repainted
// with paintTeams() before a game's scene mounts; everything reads it at draw time.
import type { TeamInfo } from '@efb/sim'

export interface TeamPaint {
  name: string
  /** End-zone words: home city in one end zone, the nickname in the other. */
  city: string
  nick: string
  jersey: string
  helmet: string
  pants: string
  trim: string
  /** Jersey numbers: a color that reads against the jersey. */
  numbers: string
  endZone: string
  /** Crowd shirt colors for the home stands. */
  fans: string[]
}

export const TEAM_COLORS: [TeamPaint, TeamPaint] = [
  { name: 'HOME', city: 'HOME', nick: 'HOME', jersey: '#1f4fbf', helmet: '#16357f', pants: '#c9ccd4', trim: '#ffffff', numbers: '#ffffff', endZone: '#1b3f96', fans: ['#1f4fbf', '#16357f'] },
  { name: 'AWAY', city: 'AWAY', nick: 'AWAY', jersey: '#f2f2f2', helmet: '#b3262d', pants: '#b3262d', trim: '#b3262d', numbers: '#b3262d', endZone: '#9c2228', fans: ['#b3262d'] },
]

function luma(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.replace('#', ''), 16)
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)))
  return '#' + [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('')
}

/**
 * Home wears its color, away wears white (the NFL default), so the two teams always read apart.
 * Helmets are the primary color; pants are the secondary unless it's too dark to see against grass.
 */
export function paintTeams(teams: [TeamInfo, TeamInfo]): void {
  teams.forEach((t, i) => {
    const home = i === 0
    const words = t.name.split(' ')
    const nick = words.length > 1 ? words[words.length - 1] : t.name
    const city = words.length > 1 ? words.slice(0, -1).join(' ') : t.name
    const darkSecondary = luma(t.secondary) < 0.25
    // A very light primary (e.g. old gold) still needs a readable helmet: darken a touch.
    const helmet = luma(t.primary) > 0.75 ? shade(t.primary, 0.85) : t.primary
    const jersey = home ? t.primary : '#f4f4f4'
    // Numbers: white on a color jersey, the team color on white (whichever first reads clearly).
    const numCands = home ? ['#ffffff', t.secondary, '#111111'] : [t.primary, t.secondary, '#111111']
    const numbers = numCands.find((c) => Math.abs(luma(c) - luma(jersey)) > 0.4) ?? '#111111'
    TEAM_COLORS[i] = {
      name: t.abbr,
      city: city.toUpperCase(),
      nick: nick.toUpperCase(),
      jersey,
      helmet,
      numbers,
      pants: home ? (darkSecondary ? '#e6e6e6' : t.secondary) : darkSecondary ? t.primary : t.secondary === '#FFFFFF' ? t.primary : t.secondary,
      trim: home ? t.secondary : t.primary,
      endZone: shade(t.primary, 0.9),
      fans: [t.primary, t.primary, t.secondary, shade(t.primary, 0.7)],
    }
  })
}
