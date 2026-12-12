# Roadmap

Build the milestones in order. Each one has to end with something playable. "Done when" is the bar from
CLAUDE.md: type check, tests and build all pass; screenshots are taken on desktop and phone-landscape and
you have looked at them; and PROGRESS.md is updated.

During the first autonomous run, a realistic goal is to get through **M3**, or M4 if things go well.
Quality matters more than reach: two milestones that work well beat five half-built ones.

---

## M0 — Scaffold

- Set up npm workspaces (`sim`, `client`, and a `server` placeholder) with TypeScript strict mode, Vitest,
  and Vite with React Three Fiber and drei.
- Add a lint rule or test that fails if `sim/` imports `three`, `react`, or anything from `client/`.
- Add a seeded RNG (port E-Football-Two's `Server/src/game/utils/rng.js` idea).
- Add `.gitignore` entries for `node_modules` and `dist`. Then `git init` (if it isn't done already) and
  make the first commit.

**Done when:** `npm test`, `npm run build` and the type check all pass, and the dev server shows a 3D
scene with a green plane.

## M1 — The field, and running around in first person

- **Regulation field:**
  - yard lines every 5 yards and numbers every 10;
  - hash marks and the one-yard ticks;
  - goal lines, end zones (with color), goalposts and the sideline border;
  - a simple stadium bowl and a sky.
  - Use the measurements in research/NUMBERS.md.
- **One player you control:**
  - movement (ported steering model: acceleration, top speed from ratings, turn-rate limits);
  - sprinting that drains stamina;
  - a first-person camera with a small head bob.
- **Desktop controls:** pointer lock, WASD, Shift.
- **Phone controls:** left joystick, right-side drag to look, and a sprint button.
- **Phone screens:** "rotate your phone" when the phone is upright; a web manifest plus Apple meta tags
  so a home-screen bookmark opens fullscreen.
- **Dev tools:** an FPS counter and a debug overlay (position, speed, stamina) behind a dev flag.
- **Sim tests:** top speed reached matches the rating; acceleration time is in a sensible range; stamina
  drains while sprinting and recovers otherwise.

**Done when:**
- In desktop screenshots, the field looks like a football field from the eye height of a person standing
  on it.
- Phone-landscape screenshots show the joystick and buttons, and nothing overlaps.
- An upright-phone screenshot shows the rotate screen.

## M2 — The ball: carry, throw, catch, tackle

- **Ball model:** a prolate spheroid of real size. It's carried in the hands, and it flies with
  gravity/drag and a spiral visual.
- **Throwing (QB test harness):**
  - **Desktop:** aim with the mouse; hold the mouse button to build power; release to throw.
  - **Phone:** target buttons. The throw is solved so the ball reaches the target's predicted position, and
    accuracy error scales with the `accuracy` rating and pressure.
- **Catching:**
  - The catch window is based on hand reach.
  - The catch roll uses the `catching` rating and how contested the ball is.
  - Drops happen.
  - A defender in position can deflect the ball or intercept it.
  - Add an in-air aid: the ball's shadow plus a landing ring.
- **Tackling:**
  - Contact within reach becomes a tackle attempt.
  - A broken tackle is decided by `runPower`, `strength` and closing speed. Port the *tackle-break table
    lesson* from E-Football-Two (see the reference doc). Don't make every tackle a coin flip.
  - Add a dive tackle.
  - A tackled player goes down for about 1 second.
- **Dead ball rules:** down by contact, out of bounds (the carrier crosses the sideline), forward progress
  spot, and touchdowns.
- **Sandbox mode** (dev only): you plus three AI receivers and two AI defenders, to try passing and
  tackling.

**Done when:**
- Tests show that a thrown ball lands within a set error of its target for a 99-accuracy QB, and that its
  error grows as accuracy drops.
- Tests cover catch rates for open versus contested balls, and a tackle-break rate that falls within the
  set bounds.
- The screenshots show a ball in flight with its landing ring.

## M3 — One real play, 11 on 11

- **Formations and plays as data:** port E-Football-Two's route definitions
  (`Server/src/game/utils/routeDefinitions.js`) and the formation/playbook ideas. Start with about 8
  offensive plays (inside zone, outside zone, power, slant-flat, smash, four verticals, curl-flat, a
  screen) and about 6 defensive calls (Cover 1, Cover 2, Cover 3, Cover 4, Cover 0 blitz, Tampa 2).
- **Computer players:** port the behaviours from E-Football-Two's `Server/src/game/systems/movement.js`:
  - pass protection and run blocking;
  - the pass rush;
  - routes;
  - man and zone coverage with zone coordination;
  - safety rotation;
  - pursuit angles;
  - ball-carrier vision (`rbVision.js`).
- **Engagements:** blocker against defender, using strength/leverage. Port `pushForce.js`,
  `engagement.js` and `leverageModel.js`.
- **The computer QB** reads and throws (port `ai/reads.js` ideas), and gets sacked by real pass-rush
  contact.
- **The human plays one position** from a debug picker: QB, RB, WR, CB, S or LB.
- **Down, distance and field markers:**
  - draw the line of scrimmage (blue) and the first-down line (yellow) on the field;
  - add the chains and a down marker on the sideline;
  - spot the ball for the next snap, including the hash rule.
- **HUD:** down and distance, ball spot, play clock, and your assignment ("Run: Slant").

**Done when:**
- A headless test runs 200 plays computer vs computer. Average yards per play, completion %, sack rate
  and run yards must fall in believable ranges (see research/NUMBERS.md for real NFL figures).
- Screenshots show the formation at the snap and a play in progress from the first-person view of WR, QB
  and CB.

## M4 — A full game

- **Clock and game structure:**
  - game clock with quarters (default 5-minute quarters, like E-Football-Two) and a play clock;
  - the clock stops and restarts the way the NFL's does (see research/NFL-RULES.md);
  - timeouts (3 per half), the two-minute warning, halftime, and overtime.
- **Scoring:** touchdowns, the extra point (snapped at the 15) and the two-point try (at the 2), field
  goals, and safeties.
- **Special teams:**
  - **Kickoffs:** use the NFL's "dynamic kickoff" alignment, with a landing zone and touchback rules (see
    research/NFL-RULES.md), and port E-Football-Two's onside kick menu.
  - **Punts:** include returns, fair catch, coffin-corner/out of bounds, and touchbacks.
  - **Field goals:** port E-Football-Two's kick meter feel and its block attempt.
- **Computer coach:** play calling (port `ai/playcall/` situational logic and the 4th-down
  expected-points model) and clock management (`ai/clockManagement.js`).
- **Penalties (first set):** false start, offside/encroachment, offensive and defensive holding,
  defensive and offensive pass interference, delay of game, and intentional grounding. Each has a
  declined/accepted choice for the computer, and an "accept/decline" prompt for the human when it
  matters.
- **Final whistle:** a box-score summary at the end.

**Done when:** a headless full game, computer vs computer, finishes with believable totals (both teams
score, there are punts, and there's at least one field goal attempt in most seeds), and a human can play a
full short game in the browser without a soft lock.

## M5 — Position select and position-specific play

- The pregame screen picks an **offensive and a defensive position** (see VISION.md).
- **QB:**
  - cadence and snap timing;
  - dropbacks (3/5/7 steps; shotgun);
  - scrambling;
  - throwing on the run with an accuracy penalty;
  - sliding;
  - throwing the ball away (allowed outside the tackle box, past the line of scrimmage).
- **RB:**
  - taking the handoff (the mesh point);
  - following blocks;
  - pass protection when it's a pass play (pick up the blitzer);
  - check-down routes.
- **WR/TE:**
  - getting off the press at the line;
  - route stems and breaks;
  - blocking on runs (stalk blocks).
- **OL/DL:** a hand-fighting mini-game during engagements (timing presses against the opponent's moves).
  It needs to be fun, not just "hold W". See research/POSITIONS.md for ideas.
- **LB:** read your keys, fill your gap, drop into zone, blitz.
- **CB/S:**
  - press or off alignment;
  - backpedal and turn;
  - play the ball, not the man;
  - safeties call the coverage rotation.
- **The play call screen:** the QB calls offense plays and the MLB calls defensive plays. Everyone else
  sees their assignment.
- **Special teams roles:** returner, gunner, and kicker/punter (with the meter).

## M6 — Polish and feel

- Procedural animation polish: arm pump, cuts, stumbles, celebrations.
- Hit stop and camera shake on big tackles.
- Crowd reactions, plus synthesized whistle and cadence sounds.
- Between-play broadcast camera and a quick replay of a big play (by recording sim states).
- Team colors and numbers, plus a simple team builder. Port E-Football-Two team ratings later if the user
  wants.
- Settings: field of view, sensitivity, invert-Y, aids on/off, and quarter length.

## M7 — Online

- Add a `server/` workspace: Socket.io rooms with codes, running the same `sim/`.
- Client prediction and reconciliation for your own player; interpolation for everyone else.
- Humans take positions, and the computer fills the rest. If a human leaves, the computer takes their
  player. Reconnects are supported (see E-Football-Two's pause/reconnect lessons).
- Deployment matches the user's other games (Heroku server, Netlify/Vercel client), **only when the user
  asks.**
- **Built (D82, 2026-12-11):** the server, rooms, prediction and these rules. Hosting is not done.
- **The user's rules for online play** (saved 2026-12-11):
  - **Teams:** at most 3 human players per team.
  - **Head-to-head humans are matched up man to man on a man call.** When two humans line up across
    from each other and the call has the defender in man, he covers the offensive player. Examples: a WR
    and a CB, an RB and the Mike linebacker, a TE and a safety. On a zone call he plays his zone like
    everyone else (changed 2026-12-12 at the user's request, D86; it used to be "whatever the call").
  - **The computer QB looks for that matchup.** When a human receiver is manned up by a human defender,
    the computer QB is more likely to throw to him on a pass play.

---

## Research tasks (do these alongside the milestone they feed)

- **Before M2:** catch mechanics and how real receivers track the ball; tackling technique (wrap, hip-drop
  ban).
- **Before M3:** how each position's assignment works on the 8 starter plays (who blocks whom, landmarks,
  route depths); coverage landmarks for Cover 1/2/3/4.
- **Before M4:**
  - exact clock rules;
  - the current kickoff alignment rules (2026 changed the receiving-team setup zone, so check the 2026
    NFL rulebook at operations.nfl.com);
  - penalty enforcement details.
- **Before M5:** how to make first-person line play fun (look at how other sports games turn line play
  into a mini-game); QB dropback timing.

Write findings into `docs/research/` with sources. Mark anything not verified as **(unverified)**.
