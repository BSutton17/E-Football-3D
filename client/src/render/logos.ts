// Real team logos (D103, the user: "You can use real logos whenever and wherever you want"). One SVG per
// team in public/logos/<ABBR>.svg, rebuilt from the npm package nfl-team-logos by
// scripts/logos-from-npm.py. Used on the team badges, the scoreboard and the field.

export const LOGO_TEAMS = new Set([
  'ARI', 'ATL', 'BAL', 'BUF', 'CAR', 'CHI', 'CIN', 'CLE', 'DAL', 'DEN', 'DET', 'GB', 'HOU', 'IND', 'JAX', 'KC',
  'LAC', 'LAR', 'LV', 'MIA', 'MIN', 'NE', 'NO', 'NYG', 'NYJ', 'PHI', 'PIT', 'SEA', 'SF', 'TB', 'TEN', 'WAS',
])

/** The logo's URL, or null for a team without one (free roam's HOME / AWAY, a custom team). */
export function logoUrl(abbr: string): string | null {
  return LOGO_TEAMS.has(abbr) ? `${import.meta.env.BASE_URL}logos/${abbr}.svg` : null
}

const cache = new Map<string, Promise<HTMLImageElement | null>>()

/** The logo as a loaded image (for drawing on a canvas), or null if there's none or it failed. */
export function loadLogo(abbr: string): Promise<HTMLImageElement | null> {
  const url = logoUrl(abbr)
  if (!url) return Promise.resolve(null)
  let p = cache.get(abbr)
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.src = url
    })
    cache.set(abbr, p)
  }
  return p
}
