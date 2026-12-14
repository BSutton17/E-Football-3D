// What the two teams look like (D5 → D26: real NFL colors). TEAM_COLORS is [home, away] and is repainted
// with paintTeams() before a game's scene mounts; everything reads it at draw time.
import { uniformOf, type TeamInfo } from '@efb/sim'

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
  /** D84: the rest of the uniform set. */
  mask: string
  sleeve: string
  stripe: string
  socks: string
  endZone: string
  /** Crowd shirt colors for the home stands. */
  fans: string[]
  /** The team badge's colors (D102: the midfield logo): fill and border, as on the team picker. */
  primary?: string
  secondary?: string
  /** D85: the share of the crowd in this team's colors (the home team; 0.5 normally, more at a
   *  white-out). */
  crowd?: number
  /** D85: shirt colors when it differs from `fans` (a white-out: the stands in white). */
  shirts?: string[]
}

export const TEAM_COLORS: [TeamPaint, TeamPaint] = [
  { name: 'HOME', city: 'HOME', nick: 'HOME', jersey: '#1f4fbf', helmet: '#16357f', pants: '#c9ccd4', trim: '#ffffff', numbers: '#ffffff', mask: '#c4c4c4', sleeve: '#ffffff', stripe: '#1f4fbf', socks: '#1f4fbf', endZone: '#1b3f96', fans: ['#1f4fbf', '#16357f'] },
  { name: 'AWAY', city: 'AWAY', nick: 'AWAY', jersey: '#f2f2f2', helmet: '#b3262d', pants: '#b3262d', trim: '#b3262d', numbers: '#b3262d', mask: '#c4c4c4', sleeve: '#b3262d', stripe: '#f2f2f2', socks: '#f2f2f2', endZone: '#9c2228', fans: ['#b3262d'] },
]

function shade(hex: string, k: number): string {
  const n = parseInt(hex.replace('#', ''), 16)
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)))
  return '#' + [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join('')
}

/**
 * Each team wears the uniform set chosen for the game (D84: real sets from the user's uniform sheets;
 * the away team defaults to whichever of its sets reads apart from the home jersey). End zones and the
 * crowd keep the team's own colors.
 */
export function paintTeams(teams: [TeamInfo, TeamInfo]): void {
  teams.forEach((t, i) => {
    const words = t.name.split(' ')
    const nick = words.length > 1 ? words[words.length - 1] : t.name
    const city = words.length > 1 ? words.slice(0, -1).join(' ') : t.name
    const u = uniformOf(t)
    TEAM_COLORS[i] = {
      name: t.abbr,
      city: city.toUpperCase(),
      nick: nick.toUpperCase(),
      jersey: u.jersey,
      helmet: u.helmet,
      numbers: u.numbers,
      pants: u.pants,
      trim: u.sleeve,
      mask: u.mask,
      sleeve: u.sleeve,
      stripe: u.stripe,
      socks: u.socks,
      endZone: shade(t.primary, 0.9),
      primary: t.primary,
      secondary: t.secondary,
      fans: [t.primary, t.primary, t.secondary, shade(t.primary, 0.7)],
      // A home team in an all-white set (the Bengals' white set, say) gets a white-out: most of the
      // crowd in white, a few in the team color (D85).
      ...(i === 0 && allWhite(u) ? { crowd: 0.85, shirts: ['#f4f4f2', '#ffffff', '#ecece8', '#f4f4f2', '#f4f4f2', t.primary] } : {}),
    }
  })
}

/** Dark text for a light background (D103: the white "BUF" on a white scoreboard chip). */
export function textOn(hex: string): string {
  return light(hex) ? '#111111' : '#ffffff'
}

function light(hex: string): boolean {
  const n = parseInt(hex.replace('#', ''), 16)
  return 0.3 * ((n >> 16) & 255) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255) > 215
}

/** Helmet, jersey and pants all white. */
export function allWhite(u: { helmet: string; jersey: string; pants: string }): boolean {
  return light(u.helmet) && light(u.jersey) && light(u.pants)
}

/** The home stands' shirt colors and how much of the crowd wears them. */
export function homeCrowd(): { colors: string[]; share: number } {
  const h = TEAM_COLORS[0]
  return { colors: h.shirts ?? h.fans, share: h.crowd ?? 0.5 }
}
