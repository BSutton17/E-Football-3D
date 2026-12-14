// The route tree as waypoint data, ported from E-Football-Two (Server/src/game/utils/routeDefinitions.js)
// and checked against SCHEMES.md depths. Each waypoint is [outward, downfield]:
//   outward  — yards toward the receiver's own sideline (+) or across the field (−), measured from his
//              alignment, flipped by which side of the ball he's on;
//   downfield — yards past the line of scrimmage.
// Added: hitch, fade, bubble, tunnel (screens) and the RB 'slip' (screen) route.

export type RoutePoint = readonly [number, number]

export const ROUTE_DEF: Record<string, readonly RoutePoint[]> = {
  flat: [[8, 3]],
  drag: [[0, 3], [-12, 4.5]],
  quick_out: [[0, 4], [6, 4.5]],
  return: [[0, 1], [6, 3], [-4, 3]],
  cross: [[0, 8], [-12, 9]],
  go: [[0.5, 6], [1, 40]],
  fade: [[2, 6], [4, 40]],
  seam: [[-1, 8], [-2, 40]],
  angle: [[5, 2], [-4, 6]],
  delay: [[0, 2], [0, 7]],
  swing: [[6, -1], [10, 1]],
  check_down: [[2, 1], [3, 3]],
  flare: [[7, 0], [9, 3]],
  hitch: [[0, 5.5], [-0.5, 4.8]],
  slant: [[0, 2.5], [-8, 8]],
  zig: [[0, 1], [-4, 4], [6, 5]],
  curl: [[0, 11], [-1.5, 9.5]],
  out: [[0, 10], [9, 10.5]],
  comeback: [[0, 14], [4, 11.5]],
  dig: [[0, 11], [-14, 12]],
  post: [[0, 11], [-12, 30]],
  corner: [[0, 11], [9, 22]],
  wheel: [[6, 0], [9, 4], [9, 30]],
  deep_cross: [[0, 10], [-18, 18]],
  texas: [[5, 3], [-3, 9]],
  // Screens and blocking.
  slip: [[-0.5, -2.2], [3.5, -2], [4.5, -1.4]], // RB screen: sets, then slips outside the tackle behind the line
  tunnel: [[0, 0.5], [-2.5, -1.5]], // WR tunnel screen: steps up, comes back inside behind the line
  bubble: [[2, -1], [4, -0.5]],
  block: [[0, 0]],
}

/** Routes that stop at the last waypoint and settle (face the QB). Everything else keeps running. */
export const SETTLE_ROUTES = new Set(['curl', 'comeback', 'hitch', 'check_down', 'flat', 'return', 'slip', 'tunnel', 'bubble', 'block', 'flare', 'swing', 'out', 'quick_out', 'texas', 'angle', 'delay'])

/** Routes the QB throws early (quick game) vs. late (deep). Seconds after the snap a route is "ready". */
export const ROUTE_READY: Record<string, number> = {
  slant: 0.9, quick_out: 1.0, hitch: 1.1, flat: 0.9, bubble: 0.5, tunnel: 0.8, slip: 1.45, check_down: 1.4,
  swing: 1.0, flare: 1.2, drag: 1.4, angle: 1.6, return: 1.6, zig: 1.6, curl: 1.8, out: 1.9, texas: 1.9,
  delay: 1.9, cross: 1.9, dig: 2.2, comeback: 2.3, corner: 2.4, seam: 2.0, post: 2.4, go: 2.3, fade: 2.2,
  wheel: 2.4, deep_cross: 2.6, block: 99,
}

export const ROUTE_LABEL: Record<string, string> = {
  flat: 'Flat', drag: 'Drag', quick_out: 'Quick out', return: 'Return', cross: 'Cross', go: 'Go', fade: 'Fade',
  seam: 'Seam', angle: 'Angle', delay: 'Delay', swing: 'Swing', check_down: 'Check-down', flare: 'Flare',
  hitch: 'Hitch', slant: 'Slant', zig: 'Zig', curl: 'Curl', out: 'Out', comeback: 'Comeback', dig: 'Dig',
  post: 'Post', corner: 'Corner', wheel: 'Wheel', deep_cross: 'Deep cross', texas: 'Texas', slip: 'Screen (slip out)',
  tunnel: 'Tunnel screen', bubble: 'Bubble screen', block: 'Block',
}

/**
 * Absolute waypoints for a route. `pivotX` is the ball's lateral spot (the formation centre, E-Football-Two
 * lesson 3): a receiver right of it breaks "outward" toward +x, left of it toward −x.
 */
export function buildRoute(name: string, startX: number, startZ: number, losZ: number, dir: 1 | -1, pivotX: number): { x: number; z: number }[] {
  const def = ROUTE_DEF[name] ?? ROUTE_DEF.go
  const out = startX >= pivotX ? 1 : -1
  const pts: { x: number; z: number }[] = []
  for (const [o, d] of def) {
    if (o === 0 && d === 0) {
      pts.push({ x: startX, z: startZ })
      continue
    }
    // Backfield players measure "downfield" from the line too, but never start behind themselves.
    const z = losZ + dir * d
    pts.push({ x: Math.max(1, Math.min(52.33, startX + o * out)), z })
  }
  return pts
}

/**
 * Name an authored (point-by-point) route after the route-tree route it most resembles, from the
 * receiver's own view: `pts` are [dx, dd] offsets from his alignment and `outward` is +1 when +dx points
 * at his own sideline. The name drives the label, when the quarterback expects him open, and whether he
 * settles at the end or keeps running.
 */
export function classifyPath(pts: readonly (readonly [number, number])[], outward: number): string {
  if (!pts.length) return 'block'
  const last = pts[pts.length - 1]
  const prev = pts.length > 1 ? pts[pts.length - 2] : ([0, 0] as const)
  const d = last[1]
  const legO = (last[0] - prev[0]) * outward // lateral of the last leg, + = toward his sideline
  const legD = last[1] - prev[1]
  const o = last[0] * outward
  const maxD = Math.max(...pts.map((q) => q[1]))
  if (maxD <= 1.2) {
    if (d < -0.3 && legO > 0) return o > 7 ? 'swing' : 'bubble'
    if (d < -0.3) return 'slip'
    return o > 3 ? 'flat' : o < -3 ? 'drag' : 'check_down'
  }
  // Comes back toward the quarterback at the end: hitch / curl / comeback.
  if (legD < -0.8 && Math.abs(legO) < Math.abs(legD) * 2.2) {
    if (maxD < 7.5) return 'hitch'
    return legO > 0.8 && maxD >= 11 ? 'comeback' : 'curl'
  }
  // A wheel (D104): out to the flat first (shallow, toward his own sideline), then turned up the field.
  const first = pts[0]
  if (pts.length >= 2 && first[1] < 3.5 && first[0] * outward > 2.5 && d >= 12 && legD > 5) return 'wheel'
  if (d >= 17) {
    if (Math.abs(legO) < legD * 0.25) return o < -4 ? 'seam' : 'go'
    if (legO > 0) return pts.length >= 3 && pts[0][1] < 2 ? 'wheel' : 'corner'
    return Math.abs(legO) > legD * 1.2 ? 'deep_cross' : 'post'
  }
  if (d < 4) return legO > 0 ? (o > 4 ? 'flat' : 'quick_out') : o < -4 ? 'drag' : 'check_down'
  if (d < 7.5) {
    if (legO > 2) return 'quick_out'
    if (legO < -2) return pts.length === 2 && pts[0][1] < 3.5 ? 'slant' : 'drag'
    return 'hitch'
  }
  if (legO > 2.5) return 'out'
  if (legO < -2.5) return legD > 3 ? (d >= 12 ? 'deep_cross' : 'slant') : d >= 9 ? 'dig' : 'cross'
  return d >= 12 ? 'seam' : 'curl'
}
