# E-Football-Two: what to take, and what it learned

E-Football-Two is the user's 2D multiplayer football game, and it's where this project gets its football.

```
C:\Users\Btpit\OneDrive\Desktop\Coding Projects\E-Football-Two\
  HANDOFF.md        architecture cheat-sheet (read section 4)
  Server\           Node/Socket.io, authoritative 20 Hz sim — the football brain   (git: BSutton17/Football-Server)
    README.md       "Balance dials": every tuning number for passing, coverage, runs, pancakes, with worked examples
    src\
  Client\           React/Vite/TS 2D renderer                                      (git: BSutton17/Football)
```

**It is READ-ONLY for you.** It's deployed and people play it. Copy code into this repo, and then
convert it to TypeScript and adapt it. Never import from that folder at runtime, and never edit it.

The user's past sessions on it left detailed notes in:
`C:\Users\Btpit\.claude\projects\c--Users-Btpit-OneDrive-Desktop-Coding-Projects\memory\`

Files there named `football-two-*.md`, `project_football_two_*.md`, `zone-coverage-strength.md` and
`coverage-lab-tool.md` are about this game. They're worth reading before you port the matching
system, because they record what was measured and which "obvious fixes" made things worse.

## How E-Football-Two differs from this game

| E-Football-Two | E-Football-3D |
|---|---|
| A top-down 2D view. Each human commands a whole team. | First person. Each human *is* one player. |
| Players run on their own once a play starts, with no live steering. | The human's player is steered live, at 60 Hz. |
| **A pass resolves instantly when it's released.** An "openness" score (0–1) is turned into catch/incomplete/INT odds. There's no ball flight. | **The ball really flies.** Whoever is at the spot when it arrives decides the outcome. Openness becomes an *AI decision tool* (for the computer QB's reads), not the result. |
| The sim runs at 20 Hz on the server. | The sim runs at 60 Hz, offline in the browser first. |
| JavaScript. | TypeScript. |
| Hashes at 0.35/0.65 of the width (a gameplay choice). | Real NFL hashes (see research/NUMBERS.md). |

So port the **rules, game flow, ratings, AI positioning and decision logic** almost directly. **Rethink
anything that depends on instant pass resolution or on a human ordering 11 players.**

## File-by-file: what to port

All paths are under `E-Football-Two\Server\src\` unless they say otherwise.

### Rules and game flow (port almost as-is)

| File | What's in it |
|---|---|
| `constants.js` | Field size, the `RULES` block (downs, points, the XP/2-pt spots, kickoff/touchback spots, play clock 30/45, timeouts, delay of game), the onside meter, stamina bands, player radius/contact radius. This game's version is in `sim/src/constants.ts`. Note that the 2D game uses its own house values (XP from the 25, 2-pt from the 3, a 30-second play clock); see research/NFL-RULES.md for the real NFL values, and record which ones you pick in DECISIONS.md. |
| `game/gameState.js` | The state shape, `getLosY`, first-down distance, goal-to-go. |
| `game/stateMachine.js` | The phases. |
| `game/eventQueue.js` (2,100 lines) | What happens on a tackle, touchdown, safety, turnover, delay of game, quarter/half end. **This is the rulebook in code.** Read `onTouchdown`, `onTackle`, `applyDelayOfGame`, `onClockExpired`, `advanceQuarter`, and `changePossession`. |
| `game/systems/clock.js`, `playClock.js`, `decisionClock.js`, `game/chewClock.js` | Game clock, play clock, and running the clock off between plays. |
| `game/specialTeams.js`, `game/kickEngine.js` | Kickoffs, punts (bounce, backspin, returns), field goals/XP (distance and accuracy from kicker ratings, the block attempt), and the onside flow (`canChooseOnside`, the meter, recovery). |
| `game/fieldLegality.js`, `game/validation.js` | Which formations are legal: offside, the number of players on the line, and so on. |
| `game/stats.js`, `game/statSpotlight.js` | The box score and stat tracking. |
| `game/systems/stamina.js` | The fatigue model. Read memory `football-two-fatigue.md` for the targets the user set: about 60–65 stamina at halftime, and most players yellow/red late in Q4. |

### Movement and the 21 computer players (port the logic, adapt to live play)

| File | What's in it |
|---|---|
| `game/utils/movement.js` | `steer` / `advance`: the acceleration/top-speed kinematics. This is the base for **all** player movement, human-controlled included. |
| `game/systems/movement.js` (2,650 lines) | **The heart of the computer players.** Pass-pro targets (`getPassBlockTarget`, `pickupThreat` for blitz pickup), run blocking (`assignRunBlockers`, `getRunBlockTarget`, double teams, climbing to the 2nd level), stalk blocks for WRs, ball-carrier movement (`moveBallCarrier`), the pass rush (`edgeRushTarget`, `avoidBlockerInPath`), pursuit (`getPursuitTarget`, intercept-point math), zone coverage (`findZoneThreat`, `getZoneTarget`, `computeZoneCoordination`), safety rotation (`computeSafetyRotation`), man coverage (`getManTarget`, `anticipateRouteBreak`), and QB scramble detection. |
| `game/utils/routeDefinitions.js`, `routeEngine.js`, `routeGeometry.js` | The route tree as waypoint data, plus how a route is walked (and flipped by side). The client mirror is `Client/src/game/routePaths.ts`. |
| `game/utils/rbVision.js` | How a ball carrier picks a running lane (the `vision` rating = how often he re-reads). |
| `game/systems/pushForce.js`, `engagement.js`, `game/utils/leverageModel.js`, `engagementZone.js`, `pancake.js`, `passRush.js` | Blocker against defender: who wins, how far they push, pancakes, and pressure. |
| `game/systems/tackleDetection.js` | Contact, tackles and **tackle breaks**. |
| `game/utils/openness.js`, `passOutcome.js` | How open a receiver is, and how a pass resolves. The *ideas* matter here (man shade, over-the-top help, throwing-lane blocks). In this game, use them for the computer QB's decisions and as catch-roll modifiers, not as the outcome itself. |
| `game/systems/xFactors.js`, `Client/src/data/xFactors.ts` | X-Factors: special abilities earned in-game (memory `project_football_xfactors.md`). This is a strong feature to bring over later (M6+). |
| `data/ratings.js` | The 0–99 rating scale, what each rating means, and the position defaults. **Port this file early.** |

### The computer coach (port for M4)

| File | What's in it |
|---|---|
| `ai/playcall/` (`situation.js`, `select.js`, `solve.js`, `solved.json`, `tendencies.js`, `cooldown.js`) | Situational play calling, using a solved offense-vs-defense table. Memory `football-two-authored-playbook.md` and `football-two-defensive-call.md` explain it. |
| `ai/reads.js` | The computer QB's progression reads. |
| `ai/clockManagement.js`, `ai/tempo.js` | Timeouts, hurry-up, and killing the clock. |
| `ai/specialTeams.js` | The computer's kick decisions: punt/FG/go on 4th down in expected points (memory `football-two-fourth-down-model.md`), onside kicks, and kick-meter timing. |
| `ai/assignments.js`, `ai/defense.js`, `ai/offense.js` | Mapping formations and shells to the players. |
| `ai/difficulty.js` | Easy/medium/hard. **The rule: difficulty changes what the computer DOES with what it knows, never WHAT it knows.** One exception was granted: the computer QB may see true receiver openness. |

### Client ideas worth looking at

| File | What's in it |
|---|---|
| `Client/src/game/specialTeamsFormation.ts` | Where all 22 players stand on each kick type. |
| `Client/src/components/SpecialTeamsView.tsx`, `Client/src/game/onsideMeter.ts` | The kick meter and the onside recovery meter UI. |
| `Client/src/data/teams.ts`, `teamColors.ts`, `teamRatings.ts` | Team data and colors. The 2D game uses real NFL team names. For this prototype, use **generic placeholder teams**, and leave porting team data to the user's decision (see DECISIONS.md). |
| `Client/src/game/zones.ts`, `zoneShells.ts` | How the zone shells are laid out. |

## Lessons the 2D game learned the hard way

Each of these cost real debugging time. Carry them forward.

1. **The defense must never see the play call.** The computer defense reacts only to what it can
   *observe*: positions and velocities. Never read the offense's route list or play design. The user set
   this as a hard rule. (memory `zone-coverage-strength.md`)
2. **A zone is a share of the FIELD, not an offset from the ball.** Cover 2 halves, Cover 3 thirds and
   Cover 4 quarters are measured from the middle of the 53.33-yard field. Measuring zone landmarks from
   the ball's hash slid the whole defense 8 yards and left one side empty. Deep zones shift together as
   one body (≤2 yd). (memory `football-two-alignment-fixes.md`)
3. **The ball's lateral spot (`ballX`) is the formation center.** It isn't the middle of the field. Run
   lanes, route flips and backfield bounds all pivot on it. (memory `project_football_two_movement.md`)
4. **Pursuit angles were fine; the tackle-break table was the bug.** Break chances must *decrease* with
   each extra tackler (they were `[0.45, 0.30, 0.50]` and became `[0.28, 0.14, 0.06]`). Spreading
   pursuers into "lanes" made the defense *worse*, because bodies at the ball are what stop runs. (memory
   `football-two-pursuit-and-tackling.md`)
5. **Measure before you fix, and pair your experiments.**
   - Compare A/B changes on the *same random seeds*. Unpaired comparisons once reversed the sign of a
     real effect.
   - "A fix that doesn't move the number didn't fix the fault."
   - Build headless "lab" scripts that run hundreds of plays and print the numbers (E-Football-Two has
     `Server/scripts/pursuitLab.mjs`, `shellLab.mjs`, `fullGameLab.mjs`).
6. **Score touchdowns as yards.** One harness reported 0 yards on a touchdown play, and that flipped a
   conclusion. Count a TD as the yards to the goal line.
7. **Computer-player errors must be loud.** A missing import inside the computer player's code was
   swallowed by an error catcher, and it froze games. In development, let computer-player exceptions
   throw, and fail tests on them.
8. **Possession and direction flip together, and a player's role comes from possession.** Never cache
   "I'm on offense". Derive it. Cached roles went stale on turnovers and soft-locked reconnects. (memory
   `football-two-role-is-derived.md`)
9. **Shade words collide.** In man coverage, "under" (sit underneath, no help over the top) loses to any
   vertical route. Using it where "over" was meant gave up touchdowns 29% of the time in Cover 0. Name
   things carefully. (memory `football-two-cover0-and-health.md`)
10. **The computer QB must read the same thing the outcome is decided on.** When the QB guessed openness
    with its own formula but passes resolved on the engine's number, it took sacks it shouldn't have. In
    3D, the computer QB's read should predict the *actual* ball flight and arrival against defender
    positions.
11. **Fatigue shape.** Fast drain plus fast recovery reaches equilibrium by halftime, so Q4 feels like Q2.
    Slow drain with recovery only off the field keeps sliding into Q4, and that's what the user wanted.
12. **OneDrive breaks Jest discovery.** It silently runs fewer test files. Use Vitest.

## What the user cares about (from working with them)

- **Real football:** situations, clock management, 4th-down decisions and real coverage shells. They
  notice when the computer does something a real team wouldn't (like "Cover 4 on 3rd and short").
- **Fun over strict simulation** when the two conflict. For example, they let the computer QB see true
  openness because it made the game more fun.
- **Phone landscape matters.** They play on an iPhone.
- **Honest reports.** Say what was measured, what wasn't, and what's still broken.
