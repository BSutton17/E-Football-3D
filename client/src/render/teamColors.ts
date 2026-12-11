// Generic placeholder teams (D5). One place to change what the teams look like.
export interface TeamPaint {
  name: string
  jersey: string
  helmet: string
  pants: string
  trim: string
  endZone: string
}

export const TEAM_COLORS: [TeamPaint, TeamPaint] = [
  { name: 'HOME', jersey: '#1f4fbf', helmet: '#16357f', pants: '#c9ccd4', trim: '#ffffff', endZone: '#1b3f96' },
  { name: 'AWAY', jersey: '#f2f2f2', helmet: '#b3262d', pants: '#b3262d', trim: '#b3262d', endZone: '#9c2228' },
]
