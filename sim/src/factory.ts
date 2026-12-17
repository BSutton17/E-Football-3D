import { GENERIC_TEAMS } from './teams/apply'
import { BALL, FIELD } from './constants'
import { MASS_LB, defaultRatings, type Pos } from './ratings'
import { makeRng } from './rng'
import type { AiState, Ball, GameState, GameStats, Player, TeamId, Unit } from './types'

export function blankAi(): AiState {
  return {
    label: '', role: 'idle', tag: '', route: [], wp: 0, routeName: '', ready: 99, zoneX: 0, zoneZ: 0, zoneKind: '',
    target: -1, laneX: 0, t: 0, react: 0, scrT: 0, flag: 0, memX: 0, memZ: 0, memVx: 0, memVz: 0, dvx: 0, dvz: 0, sprint: false,
    homeX: 0, homeZ: 0, homeT: -1, wanderX: 0, wanderZ: 0, wanderT: 0, showT: 0, creep: false, gest: 0, gestT: 0,
  }
}

export function makePlayer(id: number, team: TeamId, unit: Unit, pos: Pos, num: number): Player {
  return {
    id, team, unit, pos, num, name: '', ovr: 75, heightIn: 0, r: defaultRatings(pos), mass: MASS_LB[pos], onField: false,
    x: FIELD.CENTER_X, z: 60, y: 0, vx: 0, vz: 0, vy: 0, yaw: 0, lookYaw: 0, lookPitch: 0,
    stamina: 100, sprinting: false, move: 'none', moveT: 0, moveDir: 0, moveCd: 0, downT: 0, fall: 1, downLook: 'fall', downSide: 1, downDelay: 0, slideX: 0, slideZ: 0, jamT: 0, jamCd: 0, jamFoe: -1,
    handsUp: false, catchIntent: 'none', tracking: false, engaged: -1, engageT: 0, shedT: 0, human: false, seat: -1, charge: 0, handsT: 0, swatT: 0, blockT: 0, rushCd: 0, ai: blankAi(),
  }
}

export function makeBall(): Ball {
  return {
    state: 'dead', carrier: -1, x: FIELD.CENTER_X, y: BALL.RADIUS, z: 60, vx: 0, vy: 0, vz: 0, thrower: -1,
    forwardPass: false, airT: 0, touchedBy: -1, touchAt: 0, tips: 0, batted: false, spin: 0, wobble: 0, intended: -1,
  }
}

export function emptyStats(): GameStats {
  return {
    plays: 0, passAtt: [0, 0], passComp: [0, 0], passYds: [0, 0], rushAtt: [0, 0], rushYds: [0, 0],
    sacks: [0, 0], ints: [0, 0], tds: [0, 0], fgAtt: [0, 0], fgMade: [0, 0], punts: [0, 0], firstDowns: [0, 0], penalties: [0, 0], penaltyYds: [0, 0],
  }
}

export function baseState(seed: number): GameState {
  return {
    teams: [{ ...GENERIC_TEAMS[0] }, { ...GENERIC_TEAMS[1] }],
    tick: 0, time: 0, rng: makeRng(seed), mode: 'free', phase: 'free', phaseT: 0, players: [], ball: makeBall(),
    sit: {
      possession: 0, quarter: 1, clock: 300, playClock: 40, down: 1, distance: 10, yardLine: 25,
      ballX: FIELD.CENTER_X, score: [0, 0],
    },
    humanId: -1, humans: [], viewSeat: 0, readyIds: [], play: null, nextCall: null, events: [], eventSeq: 0, stats: emptyStats(), pstats: {},
    timer: 0, awaitingCall: '', offers: { offense: [], defense: [] }, over: false, quarterLen: 300, clockRuns: false, firstPossession: 0, recentCalls: [[], []], callLog: [],
    pending: null, twoPoint: false, timeouts: [3, 3], queuedTimeout: -1, lastRunoff: 0, twoMinWarned: false, readyCountdown: false, decision: null, ot: null,
    strict: false,
  }
}

/** Free-roam (M1): one human player on the field, plus (optionally) players standing for scale. */
export function newFreeRoam(seed = 1, pos: Pos = 'WR', dummies = false): GameState {
  const s = baseState(seed)
  const p = makePlayer(0, 0, 'O', pos, 11)
  p.onField = true
  p.human = true
  p.seat = 0
  p.x = FIELD.CENTER_X - 12
  p.z = 33
  s.players.push(p)
  s.humanId = 0
  if (dummies) {
    // An offensive line + a 4-3 defense lined up at the 30, for a sense of scale.
    const los = 40
    const line: [Pos, number][] = [['T', -4.6], ['G', -2.3], ['C', 0], ['G', 2.3], ['T', 4.6]]
    line.forEach(([lp, dx], i) => {
      const q = makePlayer(s.players.length, 0, 'O', lp, 70 + i)
      Object.assign(q, { onField: true, x: FIELD.CENTER_X + dx, z: los - 0.8, yaw: 0 })
      s.players.push(q)
    })
    const qb = makePlayer(s.players.length, 0, 'O', 'QB', 12)
    Object.assign(qb, { onField: true, x: FIELD.CENTER_X, z: los - 5, yaw: 0 })
    s.players.push(qb)
    const def: [Pos, number, number][] = [
      ['DE', -6, 1], ['DT', -1.6, 1], ['DT', 1.6, 1], ['DE', 6, 1], ['LB', -4, 5], ['LB', 0, 5], ['LB', 4, 5],
      ['CB', -18, 7], ['CB', 18, 7], ['S', -7, 13], ['S', 7, 13],
    ]
    def.forEach(([dp, dx, dz], i) => {
      const q = makePlayer(s.players.length, 1, 'D', dp, 20 + i * 4)
      Object.assign(q, { onField: true, x: FIELD.CENTER_X + dx, z: los + dz, yaw: Math.PI })
      s.players.push(q)
    })
  }
  return s
}
