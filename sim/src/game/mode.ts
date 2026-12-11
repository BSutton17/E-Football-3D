// Registers the full game (plays, AI, rules) with step(). Importing @efb/sim does this.
import { installGameMode } from '../step'
import { stepGame } from './flow'

installGameMode(stepGame)
