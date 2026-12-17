import type { PlayerStats } from './game/pstats'
import type { TeamInfo } from './teams/apply'
import type { Pos, Ratings } from './ratings'
import type { RngState } from './rng'

export type TeamId = 0 | 1
export type Unit = 'O' | 'D'

/**
 * What one human player intends this tick. Device-independent: the client turns keys, mouse and touch
 * into this. Edge-triggered fields (`jump`, `dive`, `juke`, `spin`, `stiffArm`, `hike`, `passTarget`)
 * are true/non-zero only on the tick the button was pressed.
 */
export interface PlayerInput {
  /** Desired movement direction in WORLD space (x across, z along); length 0..1. */
  moveX: number
  moveZ: number
  /** Where the player is looking (camera). Yaw 0 = +z, π/2 = +x. Pitch > 0 = up. */
  lookYaw: number
  lookPitch: number
  sprint: boolean
  /** Primary action held: charge a throw (QB), hands up (receiver/defender), tackle. */
  action: boolean
  /** Secondary action held: swat the ball (defender), lob modifier (QB icon passing). */
  action2: boolean
  jump: boolean
  dive: boolean
  /** −1 left, +1 right, 0 none. A juke, or a spin when the same side is double-tapped. */
  juke: -1 | 0 | 1
  spin: -1 | 0 | 1
  stiffArm: boolean
  hike: boolean
  /** Hard count (double-tap hike before the snap, human QB only). */
  hardCount: boolean
  /** Icon pass: 1..5 = throw to that receiver slot this tick, 0 = none. */
  passTarget: number
  /** For icon passes: true = lob (touch), false = bullet. */
  passLob: boolean
  /** Double-tap of a receiver's slot (1..5) before the snap: keep a back or tight end in to block, or
   *  send him back out on his route (D74). 0 = none. */
  keepIn: number
  /** The player's Auto-hands setting: raise hands automatically for a catchable ball. */
  autoHands: boolean
  /** The primary button was pressed this tick (an edge): throw (QB), hands / intercept, block (offense),
   *  tackle (defense, near the carrier), and Ready before the snap (D50). */
  click: boolean
  /** D125: this tick's click may not call for the ball (a phone tap on the screen, or the action button
   *  pressed while it said SHOVE, JAM, RIP, BLOCK or HANDS): on a phone only the CALL button calls. */
  noCall?: boolean
  /** A double-click this tick: swat the ball (defense) when it's in the air. */
  dblClick: boolean
  /** The QB's throw power from the power bar, 0..1. */
  power: number
  /** Free look is on (D50): the camera looks one way while the hips turn to where he runs. */
  freeLook?: boolean
  /** Played on a touch screen (D102): a punt returner's hands reach further (see PUNT_TOUCH_REACH). */
  touch?: boolean
  /** Celebration (D119): 1..4 picks that dance (the hero), or joins in (a teammate). 0 = none. */
  dance?: number
}

export function neutralInput(lookYaw = 0): PlayerInput {
  return {
    moveX: 0, moveZ: 0, lookYaw, lookPitch: 0, sprint: false, action: false, action2: false,
    jump: false, dive: false, juke: 0, spin: 0, stiffArm: false, hike: false, hardCount: false, passTarget: 0, passLob: false, keepIn: 0,
    autoHands: true, click: false, dblClick: false, power: 0.8,
  }
}

/** How a player went to the ground (D80). */
export type DownLook = 'fall' | 'big' | 'side' | 'spin' | 'trip' | 'held'

export type MoveKind = 'none' | 'juke' | 'spin' | 'stiff' | 'jump' | 'dive' | 'tackle' | 'stumble' | 'throw'

/** Per-play scratch memory for the computer brain controlling a player (also used for assignments). */
export interface AiState {
  /** Short assignment label shown on the HUD for a human ("Route: Slant", "Zone: Deep third"). */
  label: string
  role: Role
  /** Formation/defensive role tag: X, Z, SL, SR, Y, Y2, RB, FB, QB, OL0..OL4, DE_L, MIKE, CB_L, … */
  tag: string
  /** Route waypoints (absolute x,z) and the index of the next one. */
  route: { x: number; z: number }[]
  wp: number
  routeName: string
  /** Seconds after the snap this receiver is a target (route developed). */
  ready: number
  /** Zone landmark (absolute) and its id. */
  zoneX: number
  zoneZ: number
  zoneKind: string
  /** Man-coverage or blocking target player id, −1 none. */
  target: number
  /** Run lane / gap aim (absolute x). */
  laneX: number
  /** Generic timers and flags for the brain. */
  t: number
  react: number
  /** When this defender sees the QB scrambling (D72); 0 = hasn't. */
  scrT: number
  flag: number
  /** What the brain last SAW of its key (a delayed snapshot: reaction lag). */
  memX: number
  memZ: number
  memVx: number
  memVz: number
  /** The brain's output for this tick: desired velocity and sprint. */
  dvx: number
  dvz: number
  sprint: boolean
  /** Pre-snap life (game/presnap.ts): the real alignment, where he's wandering to, and his gesture. */
  homeX: number
  homeZ: number
  homeT: number
  wanderX: number
  wanderZ: number
  wanderT: number
  /** Seconds left showing blitz (after a hard count). */
  showT: number
  creep: boolean
  /** Gesture for the renderer: 0 none, 1 point, 2 arms up (the call), 3 clap, 4 flinch. */
  gest: number
  gestT: number
}

export type Role =
  | 'idle'
  | 'special' // special teams (kicks.ts brains)
  | 'qb' // the passer
  | 'runner' // ball carrier on a designed run (before the handoff)
  | 'route' // pass route
  | 'passPro' // pass protection
  | 'runBlock'
  | 'screenBlock' // linemen releasing for a screen
  | 'screenTarget' // the screen catcher
  | 'rush' // pass rusher
  | 'blitz'
  | 'man'
  | 'zone'
  | 'spy'
  | 'kneel'

export interface Player {
  id: number
  team: TeamId
  unit: Unit
  pos: Pos
  num: number
  /** Real name (NFL teams), '' for generic players. */
  name: string
  /** Overall rating shown on the player card. */
  ovr: number
  /** Height in inches (0 = the position's typical height). */
  heightIn: number
  /** Depth at his position (D99): 0 the starter, 1 the first backup, ... Kick units prefer backups. */
  depth?: number
  r: Ratings
  /** Mass in pounds (momentum in collisions). */
  mass: number
  onField: boolean
  x: number
  z: number
  /** Height of the feet above the ground (jumps and dives). */
  y: number
  vx: number
  vz: number
  vy: number
  /** Body facing. */
  yaw: number
  lookYaw: number
  lookPitch: number
  /** 0..100. */
  stamina: number
  sprinting: boolean
  move: MoveKind
  moveT: number
  moveDir: number
  moveCd: number
  /** Seconds left lying on the ground (tackled, dove, stumbled). 0 = on his feet. */
  downT: number
  /** Speed multiplier for a passer holding the ball in the pocket (D95; 1 otherwise), set each tick. */
  pocketSlow?: number
  /** Seconds a blocker stays stunned after a rusher's bull rush or swim beat him (D102): slow, can't block. */
  stunT?: number
  /** This human is on a touch screen (D102), copied from his input on kicks. */
  touchHands?: boolean
  /** Which way he went down: 1 forward (face down), −1 back (on his back). */
  fall: number
  /** How he went down (D80), for the animation: a plain fall, a big hit, rolled to the side, spun down,
   *  tripped up, or held up by a gang tackle first. `downSide` ±1 is the side he rolls/spins toward;
   *  `downDelay` s he's held upright before the pile goes down. */
  downLook: DownLook
  downSide: number
  downDelay: number
  /** Yards still to slide on the ground after a tackle (the pile moving as one, D60), eased out. */
  slideX: number
  slideZ: number
  /** Held up at the line by a jam or a shove (s left, D61); the cooldown before his next try; who he's fighting. */
  jamT: number
  jamCd: number
  jamFoe: number
  /** Reaching for the ball with his hands. */
  handsUp: boolean
  /** What he'll do if the ball reaches his hands: try to catch it, knock it down, or nothing. */
  catchIntent: 'none' | 'catch' | 'swat'
  /** Looking at the ball in the air (eyes on it). Humans: from the camera; computer: after reading the throw. */
  tracking: boolean
  /** Id of the opponent this player is locked in a block with, −1 none. */
  engaged: number
  engageT: number
  /** Seconds this player ignores blocks after shedding one. */
  shedT: number
  human: boolean
  /** The human seat driving this player (online play has several), −1 for the computer. */
  seat: number
  /** Throw power a human QB has set (0..1), shown on the power bar and the aim arc. */
  charge: number
  /** Seconds left in a human's hands window (click to catch / intercept: forgiving on purpose). */
  handsT: number
  /** Seconds left in a human defender's swat window (double-click). */
  swatT: number
  /** Seconds left in a human's block attempt (click on offense, D50): blocks only start while it's open. */
  blockT: number
  /** Cooldown before a human lineman can try another pass-rush move. */
  rushCd: number
  ai: AiState
}

export type BallState = 'held' | 'snap' | 'air' | 'loose' | 'dead'

export interface Ball {
  state: BallState
  /** Player holding the ball when state = 'held'. */
  carrier: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  /** Who threw it, −1 none. */
  thrower: number
  /** A forward pass that hasn't been caught yet (incomplete if it hits the ground). */
  forwardPass: boolean
  /** Seconds in the air. */
  airT: number
  /** Last player whose hands touched it in the air (tips), and when (airT). */
  touchedBy: number
  touchAt: number
  /** Times the ball has been tipped on this throw (after a few it's knocked down). */
  tips: number
  /** Knocked down by a defender: it falls to the ground and can't be caught. */
  batted: boolean
  /** Visual spiral angle. */
  spin: number
  /** How wobbly the throw is, 0..1 (visual + a little drag). */
  wobble: number
  /** The receiver it was aimed at, −1 none. */
  intended: number
}

export type Phase = 'free' | 'huddle' | 'presnap' | 'live' | 'dead' | 'over'

export interface GameEvent {
  seq: number
  tick: number
  kind:
    | 'snap' | 'throw' | 'catch' | 'int' | 'drop' | 'deflect' | 'incomplete' | 'tackle' | 'brokenTackle'
    | 'sack' | 'td' | 'safety' | 'firstDown' | 'turnover' | 'outOfBounds' | 'handoff' | 'juke' | 'spin'
    | 'whistle' | 'sub' | 'message' | 'hit' | 'kick' | 'bounce' | 'score' | 'timeout' | 'penalty'
  /** Main player involved, −1 none. */
  a: number
  /** Second player involved, −1 none. */
  b: number
  text: string
}

/** One scrimmage play in the game's log (D130). */
export interface CallLogEntry {
  /** The offense. */
  team: TeamId
  /** Drive number (counts up each time a drive ends). */
  drive: number
  off: string
  def: string
  down: number
  dist: number
  /** Offense-relative yard line at the snap. */
  yl: number
  gain: number
  /** tackle, incomplete, td, sack, int, … ('flag' when a penalty decided the play). */
  result: string
  /** A successful play by the usual measure: 40% of the distance on 1st, 60% on 2nd, all of it on 3rd/4th. */
  success: boolean
  /** The drive ended on this play (score, turnover, turnover on downs, kick). */
  ends?: boolean
}

export interface PlayCall {
  offense: string
  defense: string
  /** +1 = as drawn, −1 = flipped left/right. */
  mirror: 1 | -1
}

/** Facts about the current/last play, used by rules, the HUD and stats. */
export interface PlayState {
  call: PlayCall
  /** Absolute z of the line of scrimmage, and the offense's attack direction. */
  losZ: number
  dir: 1 | -1
  snapT: number
  /** Most forward point (absolute z) the ball carrier reached, for forward progress. */
  progressZ: number
  passThrown: boolean
  /** Set when the play ends. */
  result: '' | 'tackle' | 'incomplete' | 'td' | 'safety' | 'outOfBounds' | 'int' | 'sack' | 'turnover' | 'kick'
  /** Yards gained (offense-relative), filled when the play ends. TDs count to the goal line. */
  yards: number
  isRun: boolean
  isScreen: boolean
  /** Ids of the eligible receivers in icon order (1..5). */
  receivers: number[]
  /** Who's carrying, rushing, etc. for stats. */
  carrier: number
  handedOff: boolean
  sackT: number
  /** Where the play ended (absolute), the reason text for the HUD. */
  endZ: number
  endX: number
  reason: string
  /** Time the ball was thrown (s after snap), −1 not thrown. */
  throwT: number
  /** The pass target / receiver who caught it. */
  catcher: number
  firstDown: boolean
  turnover: boolean
  /** Tacklers who have hit the carrier recently (break chances fall with each, BREAK_BASE), and when. */
  tacklers: number
  lastHitT: number
  /** The player a tackle put on the ground (D95): only he is down by contact. A carrier who goes to
   *  ground untouched (a dive) is not down until an opponent touches him. */
  downBy?: number
  /** The QB pulled it down and ran (counts as a rush). */
  scramble: boolean
  /** Seed for this play's perception noise (the QB's misreads), drawn once at line-up. */
  noise: number
  /** Special teams: '' for a normal scrimmage play. A 'two' is a two-point try (a normal play). */
  special: Special
  /** Team doing the blocking (the offense, or the receiving team on a kick return). */
  blockTeam?: TeamId
  /** Kicks: when the ball was kicked (s after snap, −1 not yet), how it ended, and fair-catch call. */
  kickT: number
  kickOutcome: KickOutcome
  fairCatch: boolean
  /** Return blocking assignments made (D109): each blocker has his man for the return. */
  retAssigned?: boolean
  /** Onside kick (D115): times the ball has hit the ground, and when a scoop was last muffed (s). */
  hops?: number
  muffT?: number
  /** Penalty flags thrown during the play. */
  flags: Flag[]
  /** Already flagged for delay of game at this line-up (the next snap comes automatically). */
  delayed?: boolean
  /** Hard counts the human QB has used this play (max 2). */
  hardCounts?: number
  /** D113: the computer QB's fake count this play, at this many seconds left on the snap timer (−1 none). */
  fakeAt?: number
  /** For player stats: who threw (−1 none) and who made the tackle (−1 none). */
  passer?: number
  tackler?: number
  /** Backs and tight ends the human QB kept in to block (D74): their route, to restore on a second
   *  double-tap. */
  /** Pre-snap motion (D96): the man in motion and his path (absolute, the last point his spot at the
   *  snap). `t` < 0 until the hike starts it; `leg` is the point he's heading for. */
  motion?: { id: number; pts: { x: number; z: number }[]; jet: boolean; t: number; leg: number; x0?: number }
  keptIn?: Record<number, { routeName: string; route: { x: number; z: number }[]; ready: number; label: string }>
  /** A human receiver calling for the ball (D75): when he last called (s after the snap), and a call
   *  the computer QB answered: throw to him until `until`. */
  lastCall?: number
  called?: { id: number; until: number } | null
  /** The human's answer to "accept or decline the penalty" (unset: not asked yet / the coach decides). */
  penaltyChoice?: 'accept' | 'decline'
}

export type FlagKind = 'hold' | 'dpi' | 'falseStart' | 'offside' | 'delay'
export interface Flag {
  kind: FlagKind
  /** The team that fouled. */
  team: TeamId
  /** Where it happened (absolute z), for spot fouls. */
  spotZ: number
  by: number
}

export type Special = '' | 'punt' | 'fg' | 'xp' | 'kickoff' | 'onside' | 'two'
export type KickOutcome =
  | ''
  | 'return' // the returner was tackled / went out: receiving team's ball there
  | 'touchback'
  | 'downed' // the ball came to rest untouched (or the kicking team downed it)
  | 'fairCatch'
  | 'outOfBounds'
  | 'short' // kickoff short of the landing zone
  | 'good'
  | 'noGood'
  | 'blocked'
  | 'kickingRecovers' // muffed punt / onside kick recovered by the kicking team

export interface Situation {
  possession: TeamId
  quarter: number
  clock: number
  /** The play clock (D129): seconds left to snap. 40 from the whistle, 25 after an administrative
   *  stoppage (it then starts when the teams line up). */
  playClock: number
  down: number
  distance: number
  /** Offense-relative yard line of the ball (0 = own goal line). */
  yardLine: number
  /** Lateral spot of the ball (the formation centre). */
  ballX: number
  score: [number, number]
}

export interface HumanSetup {
  /** Seat number (single player 0; online, the room's seat). */
  seat: number
  /** Display name online ('' single player). */
  name: string
  /** The player this human drives this play, −1 watching. */
  pid: number
  /** His own two players (D99): the offense and the defense player he picked (−1 none). */
  offId: number
  defId: number
  /** On a kick (D99) he plays whoever really lines up in his spot (the team's kick returner, a cover man):
   *  that player's id, −1 watching; undefined on a scrimmage play (he plays his own). */
  stId?: number
  /** Called the offense / defense this game (QB and Mike call plays, D13). */
  callsOffense: boolean
  callsDefense: boolean
  /** Sitting out (tired); returns when rested. */
  benchedOff: boolean
  benchedDef: boolean
  /** Team the human plays for. */
  team: TeamId
  offPos: Pos
  defPos: Pos
  /** Which slot of that position (e.g. WR #1 vs #2), 0-based. */
  offSlot: number
  defSlot: number
}

export interface GameStats {
  plays: number
  passAtt: [number, number]
  passComp: [number, number]
  passYds: [number, number]
  rushAtt: [number, number]
  rushYds: [number, number]
  sacks: [number, number]
  ints: [number, number]
  tds: [number, number]
  fgAtt: [number, number]
  fgMade: [number, number]
  punts: [number, number]
  firstDowns: [number, number]
  penalties: [number, number]
  penaltyYds: [number, number]
}

export interface GameState {
  /** The two teams: [home, away] (names, colors). */
  teams: [TeamInfo, TeamInfo]
  tick: number
  time: number
  rng: RngState
  mode: 'free' | 'game'
  phase: Phase
  phaseT: number
  players: Player[]
  ball: Ball
  sit: Situation
  /** The id of the player the viewing human (seat `viewSeat`) controls this play, −1 if watching. */
  humanId: number
  /** Every human in the game, one per seat (single player: one, seat 0; online: up to 3 a team). */
  humans: HumanSetup[]
  /** Whose eyes this copy of the game is seen through (the client sets it; the sim only uses it for
   *  `humanId`). Online, the server's copy stays 0. */
  viewSeat: number
  /** Humans on the field who've pressed Ready this pre-snap (player ids). The snap countdown starts
   *  once every human but a quarterback has. */
  readyIds: number[]
  play: PlayState | null
  /** Pending calls for the next snap, chosen by the coach or the human caller. */
  nextCall: PlayCall | null
  events: GameEvent[]
  eventSeq: number
  stats: GameStats
  /** Per-player stats by player id (game/pstats.ts). */
  pstats: Record<number, PlayerStats>
  /** Seconds left before the next phase change (dead-ball pause, huddle, pre-snap). */
  timer: number
  /** Waiting for a human play call: the offense's, the defense's, both (online: a caller on each team),
   *  or none. */
  awaitingCall: '' | 'offense' | 'defense' | 'both'
  /** The three calls offered on the play-call screen (coach's call first for offense). */
  offers: { offense: string[]; defense: string[] }
  /** The final whistle has blown. */
  over: boolean
  /** Length of a quarter (s). */
  quarterLen: number
  /** The clock keeps running between plays (an in-bounds play ended). */
  clockRuns: boolean
  /** Who got the ball first (the other team receives after halftime). */
  firstPossession: TeamId
  /** Each team's last few offensive calls (the coach avoids repeats). */
  recentCalls: [string[], string[]]
  /** Every scrimmage play this game (D130): what was called and how it went. The coaches learn from it
   *  (tendencies, what's working) and the call screen shows the drive so far. */
  callLog?: CallLogEntry[]
  /** Dev/test switch: computer players' exceptions throw (always on in tests). */
  strict: boolean
  /** What happens at the next huddle instead of a scrimmage down: a kickoff, a free kick, or the try. */
  pending: { kind: 'kickoff' | 'safetyKick' | 'try'; team: TeamId } | null
  /** The next snap is a two-point try (a normal play from the 2). */
  twoPoint: boolean
  /** Timeouts left this half, per team. */
  timeouts: [number, number]
  /** A timeout called during a live play, taken at the whistle (team id, −1 none). */
  queuedTimeout: number
  /** Seconds the last between-plays runoff took (a timeout before the snap gives them back). */
  lastRunoff: number
  /** The 1 minute warning has been given this half (the user's rule: always at 1:00). */
  twoMinWarned: boolean
  /** A question waiting for the human (penalty, 4th down). The game holds until it's answered. */
  decision: {
    kind: 'penalty' | 'fourth'
    team: TeamId
    title: string
    detail: string
    options: { id: string; label: string }[]
    /** The coach's recommendation, used if time runs out. */
    coach: string
    timer: number
  } | null
  /** The play clock is running (D129). False while it waits for the line-up after an administrative
   *  stoppage, and on kicks. */
  pcRun?: boolean
  /** Set during the whistle's bookkeeping when the ball changed hands (an administrative stoppage). */
  pcAdmin?: boolean
  /** The human defense pressed Ready: the snap comes when `timer` runs out (a moment later, no countdown). */
  readyCountdown: boolean
  /** Overtime: which teams have had the ball (both must, unless a safety ends it). */
  ot: { poss: [boolean, boolean] } | null
  /** A break between periods (D78): the end-of-quarter, halftime or overtime screen is up and the game
   *  waits. `t` counts down; `age` counts up (halftime can be skipped once it's been up a moment). */
  /** The scoreboard clock (D79). Between plays the runoff comes off `sit.clock` at once; this shows it
   *  running down in real time, and fast after Ready, to where the snap finds it. */
  clockShow?: number
  periodBreak?: { kind: 'quarter' | 'halftime' | 'overtime'; ended: number; t: number; age: number } | null
  /** Online (D92): the game is paused for everyone. `t` counts down the pause's longest length (s);
   *  `resumeIn` > 0 is the countdown after someone pressed Resume. Only the server sets it. */
  netPause?: { seat: number; name: string; t: number; resumeIn: number } | null
  /** Online (D92): pauses each seat has left this game. */
  pausesLeft?: Record<number, number>
  /** Online (D92): seats the computer is playing for (dropped, or nothing heard for a few seconds). */
  away?: { seat: number; name: string }[]
  /** After a touchdown or an interception (D119): the hero's dance, while the dead ball waits. */
  celebration?: Celebration | null
}

/** A celebration (game/celebrate.ts, D119). */
export interface Celebration {
  /** The player who scored or intercepted. */
  star: number
  team: TeamId
  kind: 'td' | 'int'
  /** The four dances offered (ids into DANCES). */
  choices: number[]
  /** Seconds left to pick (a human), or until the computer picks. */
  wait: number
  /** The dance (an id into DANCES), −1 until picked. */
  dance: number
  /** Seconds since the dance began. */
  t: number
  /** Teammates joining: their spot around the hero, how long before they set off (s), and when they
   *  started dancing (seconds into the dance, −1 not yet: still jogging over). */
  crew: { id: number; slot: number; delay: number; at: number }[]
  /** Its own dice (seeded from the game's without advancing them, so seeded games play the same). */
  rng: RngState
}
