export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const hypot2 = (x: number, z: number) => Math.sqrt(x * x + z * z)
export const dist2d = (ax: number, az: number, bx: number, bz: number) => hypot2(bx - ax, bz - az)

/** Wrap an angle to (-π, π]. */
export function wrapAngle(a: number): number {
  a = (a + Math.PI) % (2 * Math.PI)
  if (a < 0) a += 2 * Math.PI
  return a - Math.PI
}

/** Yaw convention: yaw 0 faces +z, yaw π/2 faces +x. Direction (sin yaw, cos yaw). */
export const yawOf = (x: number, z: number) => Math.atan2(x, z)
export const dirX = (yaw: number) => Math.sin(yaw)
export const dirZ = (yaw: number) => Math.cos(yaw)

/** Rotate `from` toward `to` by at most `maxStep` radians. */
export function turnToward(from: number, to: number, maxStep: number): number {
  const d = wrapAngle(to - from)
  if (Math.abs(d) <= maxStep) return to
  return wrapAngle(from + Math.sign(d) * maxStep)
}

/** Closest approach between segment p0→p1 and point c (3D). Returns t in [0,1] and squared distance. */
export function segPointClosest(
  p0x: number, p0y: number, p0z: number,
  p1x: number, p1y: number, p1z: number,
  cx: number, cy: number, cz: number,
): { t: number; d2: number } {
  const dx = p1x - p0x, dy = p1y - p0y, dz = p1z - p0z
  const len2 = dx * dx + dy * dy + dz * dz
  let t = len2 > 1e-12 ? ((cx - p0x) * dx + (cy - p0y) * dy + (cz - p0z) * dz) / len2 : 0
  t = clamp(t, 0, 1)
  const ex = p0x + dx * t - cx, ey = p0y + dy * t - cy, ez = p0z + dz * t - cz
  return { t, d2: ex * ex + ey * ey + ez * ez }
}
