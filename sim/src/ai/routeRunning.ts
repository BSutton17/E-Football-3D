// Route-running numbers ported from E-Football-Two ratings.js: how much speed a receiver keeps through
// a cut (0.55 at routeRunning 0 → 0.95 at 99).
export function cutRetention(routeRunning: number): number {
  const r = Math.max(0, Math.min(99, routeRunning)) / 99
  return 0.55 + r * 0.4
}
