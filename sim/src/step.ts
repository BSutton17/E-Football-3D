// step(state, inputs, dt): the ONE way the world advances. Deterministic apart from the seeded RNG in
// the state: the same seed and inputs give the same game. It mutates `state` in place (D15).
import { DT } from './constants'
import { applyHumanMovement } from './human'
import { integrate, tickMoves, tickStamina } from './physics/locomotion'
import { neutralInput, type GameState, type PlayerInput } from './types'

export type Inputs = Record<number, PlayerInput | undefined>

/** Hook for the game mode (plays, AI, rules). Installed by game.ts so step.ts stays small. */
export type ModeStep = (s: GameState, inputs: Inputs, dt: number) => void
let gameModeStep: ModeStep | null = null
export function installGameMode(fn: ModeStep): void {
  gameModeStep = fn
}

export function step(s: GameState, inputs: Inputs, dt = DT): void {
  s.tick++
  s.time += dt
  s.phaseT += dt
  if (s.mode === 'free') stepFree(s, inputs, dt)
  else if (gameModeStep) gameModeStep(s, inputs, dt)
  else throw new Error('game mode not installed: import "@efb/sim" (index.ts) so game.ts registers it')
}

function stepFree(s: GameState, inputs: Inputs, dt: number): void {
  for (const p of s.players) {
    if (!p.onField) continue
    tickMoves(p, dt)
    if (p.human) applyHumanMovement(p, inputs[p.id] ?? neutralInput(p.lookYaw), dt)
    integrate(p, dt, true)
    tickStamina(p, dt)
  }
}
