// Player ratings, 0–99. The set is E-Football-Two's (Server/src/data/ratings.js) plus `throwPower`
// (arm strength), `tackling`, `agility` (cuts, jukes, spins) and the kicker ratings.
// Position defaults are ported from E-Football-Two and extended for the new ratings.

export interface Ratings {
  speed: number
  acceleration: number
  agility: number
  stamina: number
  routeRunning: number
  strength: number
  passRush: number
  awareness: number
  coverage: number
  vision: number
  catching: number
  accuracy: number
  throwPower: number
  runPower: number
  press: number
  passBlock: number
  runBlock: number
  tackling: number
  kickPower: number
  kickAccuracy: number
}

export type Pos = 'QB' | 'RB' | 'FB' | 'WR' | 'TE' | 'C' | 'G' | 'T' | 'DE' | 'DT' | 'LB' | 'CB' | 'S' | 'K' | 'P'

const BASE: Ratings = {
  speed: 65, acceleration: 55, agility: 55, stamina: 65, routeRunning: 55, strength: 60, passRush: 40,
  awareness: 55, coverage: 55, vision: 60, catching: 55, accuracy: 40, throwPower: 40, runPower: 30,
  press: 40, passBlock: 60, runBlock: 60, tackling: 50, kickPower: 30, kickAccuracy: 30,
}

const BY_POS: Record<Pos, Partial<Ratings>> = {
  QB: { speed: 72, acceleration: 55, agility: 62, stamina: 68, strength: 50, awareness: 80, vision: 80, catching: 55, accuracy: 86, throwPower: 85, runPower: 30, tackling: 25 },
  RB: { speed: 88, acceleration: 80, agility: 86, stamina: 72, routeRunning: 65, strength: 62, awareness: 55, vision: 82, catching: 74, runPower: 75, passBlock: 55, tackling: 30 },
  FB: { speed: 72, acceleration: 62, agility: 60, stamina: 70, routeRunning: 50, strength: 74, vision: 60, catching: 66, runPower: 78, passBlock: 70, runBlock: 76, tackling: 40 },
  WR: { speed: 92, acceleration: 88, agility: 88, stamina: 82, routeRunning: 88, strength: 44, awareness: 60, vision: 70, catching: 90, runPower: 35, runBlock: 45, tackling: 25 },
  TE: { speed: 75, acceleration: 62, agility: 64, stamina: 65, routeRunning: 72, strength: 70, awareness: 55, catching: 84, runPower: 55, passBlock: 68, runBlock: 72, tackling: 30 },
  C: { speed: 55, acceleration: 40, agility: 40, stamina: 70, strength: 78, awareness: 50, catching: 25, passBlock: 78, runBlock: 78, tackling: 30 },
  G: { speed: 55, acceleration: 40, agility: 40, stamina: 70, strength: 82, awareness: 40, catching: 25, passBlock: 80, runBlock: 80, tackling: 30 },
  T: { speed: 58, acceleration: 42, agility: 42, stamina: 70, strength: 82, awareness: 40, catching: 25, passBlock: 80, runBlock: 80, tackling: 30 },
  DE: { speed: 74, acceleration: 70, agility: 66, stamina: 70, strength: 80, passRush: 84, awareness: 55, coverage: 30, catching: 40, tackling: 76 },
  DT: { speed: 64, acceleration: 58, agility: 50, stamina: 68, strength: 88, passRush: 78, awareness: 50, coverage: 25, catching: 35, tackling: 74 },
  LB: { speed: 80, acceleration: 74, agility: 72, stamina: 72, strength: 74, passRush: 62, awareness: 76, coverage: 66, catching: 58, press: 50, tackling: 82 },
  CB: { speed: 91, acceleration: 89, agility: 88, stamina: 80, strength: 48, passRush: 32, awareness: 82, coverage: 86, catching: 70, press: 78, tackling: 62 },
  S: { speed: 86, acceleration: 80, agility: 78, stamina: 78, strength: 60, passRush: 38, awareness: 86, coverage: 82, catching: 72, press: 66, tackling: 76 },
  K: { speed: 60, acceleration: 50, stamina: 70, strength: 45, tackling: 20, kickPower: 82, kickAccuracy: 82 },
  P: { speed: 60, acceleration: 50, stamina: 70, strength: 45, tackling: 20, kickPower: 80, kickAccuracy: 76 },
}

/** Body mass in pounds, for momentum in collisions (NUMBERS.md typical sizes). */
export const MASS_LB: Record<Pos, number> = {
  QB: 220, RB: 215, FB: 245, WR: 200, TE: 250, C: 305, G: 315, T: 315, DE: 265, DT: 305, LB: 240, CB: 195, S: 205, K: 195, P: 210,
}

/** First-person eye height per position, yards (height minus ~4.5 in). */
export const EYE_HEIGHT: Record<Pos, number> = {
  QB: 1.97, RB: 1.85, FB: 1.88, WR: 1.91, TE: 2.02, C: 2.0, G: 2.02, T: 2.02, DE: 2.0, DT: 1.97, LB: 1.94, CB: 1.88, S: 1.88, K: 1.91, P: 1.91,
}

export function defaultRatings(pos: Pos): Ratings {
  return { ...BASE, ...BY_POS[pos] }
}

// ── Rating → physics (ported from E-Football-Two utils/movement + ratings.js, retuned for live play) ──

const r01 = (rating: number) => Math.max(0, Math.min(99, rating)) / 99

/** Top sprint speed, yd/s. E-Football-Two maps 0–99 to 4.0–9.5; we keep 9.5 at the top (D14). */
export const topSpeed = (speed: number) => 4.0 + r01(speed) * 5.5

/**
 * Acceleration constant k (1/s) for v(t) = vTop·(1 − e^(−k t)). Higher = reaches top speed sooner.
 * k = 1.1 at 0, 2.0 at 99 → a 99-acceleration player covers 10 yd in ≈1.6 s from a standstill.
 */
export const accelK = (acceleration: number) => 1.1 + r01(acceleration) * 0.9

/**
 * Deceleration (D46: "players should not stop on a dime"), yd/s². Sports-science stop tests put
 * athletes' average horizontal braking around 5–10 m/s² (≈ 5.5–11 yd/s²), the best a bit past that.
 *   coast: let off the stick / keys — he eases down over ~1.5 s;
 *   brake: plant and stop (S, or a cut) — about a second from full speed;
 *   hard:  sprint + S — dig in and stop in ~0.6 s, at a cost in stamina (hardBrakeDrain).
 */
export const coastDecel = (acceleration: number) => 4 + r01(acceleration) * 2
export const brakeAccel = (acceleration: number) => 7 + r01(acceleration) * 4
export const hardBrakeAccel = (acceleration: number) => 11 + r01(acceleration) * 6
/** Stamina lost per second of hard braking, in % of the bar (a full hard stop ≈ 6–8%). */
export const HARD_BRAKE_DRAIN = 12

/** Sideways (turning) acceleration a player's feet can produce, yd/s². Limits sharp cuts at speed. */
export const lateralAccel = (agility: number) => 14 + r01(agility) * 12

/** Stamina lost per second of sprinting, in % of the bar. */
export const sprintDrain = (stamina: number) => 6.5 - r01(stamina) * 3.5

/** Stamina regained per second while not sprinting (on the field, during a play). */
export const jogRecovery = (stamina: number) => 1.2 + r01(stamina) * 1.3
