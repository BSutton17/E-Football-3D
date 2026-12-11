// Field, physics and rules numbers. Units are yards and seconds (1 world unit = 1 yard).
// Axes: x across the field (0 = left sideline → 53.33), z along it (0 = back of one end zone → 120),
// y up. Sources: docs/research/NUMBERS.md and NFL-RULES.md.

export const SIM_HZ = 60
export const DT = 1 / SIM_HZ

export const FIELD = {
  WIDTH: 53.33,
  LENGTH: 120,
  END_ZONE: 10,
  /** Real NFL hashes: 70'9" from each sideline. */
  HASH_LEFT: 23.58,
  HASH_RIGHT: 29.75,
  CENTER_X: 53.33 / 2,
  GOAL_POST_WIDTH: 6.17,
  CROSSBAR_HEIGHT: 3.33,
  UPRIGHT_HEIGHT: 11.67,
} as const

export const GRAVITY = 10.73 // yd/s²

export const BODY = {
  /** Collision radius of a player's body (capsule), yards. */
  RADIUS: 0.42,
  /** Shoulder height of a standing player, yards. */
  SHOULDER: 1.5,
  /** Arm length from the shoulder to the hands, yards. */
  ARM: 0.78,
  /** Eye height used for the first-person camera when a position has no override. */
  EYE: 1.9,
  /** Reach used to start a tackle (centre to centre), yards. */
  TACKLE_REACH: 1.15,
  DIVE_REACH: 2.3,
} as const

export const BALL = {
  /** Half-length of the prolate spheroid (11 in tip to tip). */
  HALF_LENGTH: 0.153,
  /** Radius across the middle (~6.7 in diameter). */
  RADIUS: 0.093,
  /** Linear air drag coefficient (per second). A spiral is aerodynamic; small. */
  DRAG: 0.045,
  /** Height the ball is carried at, and a typical release height. */
  CARRY_HEIGHT: 1.1,
  RELEASE_HEIGHT: 2.05,
} as const

export const RULES = {
  DOWNS: 4,
  FIRST_DOWN_YARDS: 10,
  QUARTER_SECONDS: 300,
  PLAY_CLOCK: 40,
  PLAY_CLOCK_ADMIN: 25,
  TD_POINTS: 6,
  FG_POINTS: 3,
  XP_POINTS: 1,
  TWO_POINT_POINTS: 2,
  SAFETY_POINTS: 2,
  /** Offense-relative yard line a new drive starts from when kickoffs aren't simulated yet. */
  DRIVE_START: 25,
} as const

/** Absolute z of an offense-relative yard line (0 = own goal line, 100 = opponent's). */
export function absZ(yardLine: number, dir: 1 | -1): number {
  return dir === 1 ? FIELD.END_ZONE + yardLine : FIELD.LENGTH - FIELD.END_ZONE - yardLine
}

/** Offense-relative yard line of an absolute z. */
export function relYard(z: number, dir: 1 | -1): number {
  return dir === 1 ? z - FIELD.END_ZONE : FIELD.LENGTH - FIELD.END_ZONE - z
}

/** Spot the ball laterally for the next snap: inside the hashes it stays, outside it moves to the hash. */
export function hashSpot(x: number): number {
  return Math.max(FIELD.HASH_LEFT, Math.min(FIELD.HASH_RIGHT, x))
}
