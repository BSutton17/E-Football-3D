# Decisions

This is the log of every design choice. Each entry gives the choice, the options that were rejected, and
the reason. The user reviews this file, so keep the entries short and plain.

Status values:
- **Confirmed:** the user decided it.
- **Proposed:** the agent decided it; the user hasn't reviewed it yet.

---

## D1: Engine and stack is web 3D (React Three Fiber + Three.js, TypeScript, Vite)

**Status:** confirmed. The user and the agent discussed this on 2026-12-10, and the user asked to start
the project after hearing the recommendation.

**Rejected:**
- **Unity:** the best phone performance, but much of the work happens in the editor, where an agent can't
  work.
- **Godot 4:** web exports must use GDScript, and it's weaker on phones.
- **Roblox:** the game would live inside Roblox, not as the user's own site.

**Why:**
- It runs from a link on a computer and a phone, with no app store. The user plays from a home-screen
  bookmark.
- The agent can build it, run it and screenshot it.
- It reuses the user's TypeScript/Node skills and the E-Football-Two logic.

## D2: Offline first; online later, with the same sim

**Status:** confirmed. The user said there's "potential for online play".

The game runs fully in the browser against the computer first. The game logic lives in a pure `sim/`
package that a Node server can run later for online play. See ARCHITECTURE.md.

## D3: Inspired by E-Football-Two, not a one-for-one copy

**Status:** confirmed. The user said: "the game doesn't have to be a 1 to 1 of this game just inspired by
it."

## D4: The human picks one offensive AND one defensive position

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

**Rejected:**
- **Picking one position only:** you'd sit out half the game.
- **Switching to whoever's nearest the ball:** that isn't first person, and it isn't "picking a position".

When possession changes, the human switches between their two players.

## D5: Generic placeholder teams in the prototype

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

E-Football-Two uses real NFL team names. Whether to port that team data is left to the user. The
prototype uses two generic teams (Home/Away) with E-Football-Two's position-default ratings
(`Server/src/data/ratings.js`).

## D6: No physics engine to start

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

Players are moved by custom, deterministic kinematics, ported from E-Football-Two's `steer`/`advance`.
The ball is moved by custom ballistics. Add Rapier only if a real need appears.

## D7: Units are yards; x across the field, z along it, y up

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

This matches E-Football-Two and the rulebook, so numbers port without conversion.

---

<!-- The agent adds new decisions below, numbered D8, D9, … -->

## D8: Inspirations are Ultimate Football (Roblox), Madden 27 and E-Football-Two, and none of them is law

**Status:** confirmed (the user, 2026-12-10, before the first build run).

- E-Football-Two is the **inspiration, not the rulebook**. Much of its defending and movement exists
  *because* its passes resolve instantly with no ball flight. This game has a real ball in flight, so its
  logic should be more realistic, not a copy of the 2D workarounds.
- **Ultimate Football (Roblox)** gives the *genre* feel: you are one player, controlling yourself in a
  full team game. **Madden 27** gives the football depth: ball-carrier moves, passing feel, presentation.
- We take mechanics and feel only. No names, menus, art, characters or look are copied from any of them.

## D9: Catches are decided by physics, not a catch-odds formula

**Status:** confirmed (the user: "Instead of using math and equations to determine a catch, we will use
physics animations and other things to determine it.").

**Rejected:** E-Football-Two's openness → catch/incomplete/INT odds table.

How it works (see `sim/src/physics/catch.ts`):
- The ball really flies. Every tick its path segment is tested against every player's **hand points**
  (positioned from the body: facing, height, reaching/jumping/diving pose) and **body capsule**.
- The **first** player whose hands the ball physically reaches gets the chance to secure it. Defenders'
  hands in the path deflect or intercept the ball just as physically.
- Whether the hands **secure** it depends on physical things: how fast the ball arrives relative to the
  hands, whether the player is facing it (catching over the shoulder vs. blind), whether both hands are
  there, and whether a defender's hands arrive at the same moment. The `catching` rating widens the hand
  radius and raises the speed the hands can absorb. A ball that isn't secured **bounces off** the hands
  or body with real velocity (a drop or a tip that can be intercepted).
- Ball hits the body but not the hands → it bounces off (a drop), it doesn't magically stick.

## D10: Controls are rebindable from a Settings page on the main menu; spin = double-tap Z / C

**Status:** confirmed (the user).

- Tap **Z** = juke left, tap **C** = juke right; **double-tap Z** = spin left, **double-tap C** = spin
  right. The first tap starts the juke; a second tap inside the double-tap window turns it into a spin.
- Every action's key is editable in **Settings → Controls** on the main menu and saved in `localStorage`.
  No login or accounts.

## D11: The GitHub repository exists but nothing is pushed

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

The user shared `https://github.com/BSutton17/E-Football-3D.git` with the commands to add it as a remote
and push. CLAUDE.md says never add a remote and never push, and the user didn't say to push during the
unattended run, so the agent **did not** add the remote or push. Everything is committed locally on
`main`. When the user is back, `git remote add origin … && git push -u origin main` publishes it.

## D12: Touch controls are chosen by the `(pointer: coarse)` media query

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

Measured in Playwright's Chromium: `navigator.maxTouchPoints` is positive even on the desktop context, and
`'ontouchstart' in window` is false even on the touch phone context. Only `matchMedia('(pointer: coarse)')`
told them apart. A `?touch=1` / `?touch=0` URL flag overrides it for testing.

## D13: Who calls the plays, fatigue subs, screens and under-center formations

**Status:** confirmed (the user, 2026-12-10, mid-run).

- **Play calling:** if your offensive position is **QB**, you call the offense's plays. At any other
  offensive position the coach (computer) calls them, unless a real person is playing QB (online, later).
  On defense the same rule applies to the **middle linebacker (Mike)**: the human Mike calls the defense;
  anyone else gets the coach's call. (VISION.md's "any player can choose *let the coach call it*" still
  holds for the QB/Mike.)
- **Playbook:** start from E-Football-Two's plays, research real play calling, and include **screen
  plays that actually work** (linemen release, the catch happens behind a convoy of blockers, strong
  against the blitz).
- **Formations** include **under center** (singleback, I-form, goal line) as well as shotgun/pistol.
- **Fatigue is in.** The coach can **sub you out** when you're too tired, or when the called formation
  doesn't use your position (for example a 4-WR set when you're the TE). While you're on the sideline,
  you watch, and you recover stamina.

## D14: Speed and acceleration numbers

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

- **Top speed** maps rating 0–99 to 4.0–9.5 yd/s (E-Football-Two's numbers). Real players top out near
  10–11 yd/s, but in first person 9.5 already feels fast. Sprint widens the field of view by up to 7° to
  sell the speed.
- **Jogging** (no sprint button) is 74% of top speed. Sprinting drains stamina; jogging recovers it.
- **Acceleration** follows v(t) = vTop·(1 − e^(−k t)), with k from 1.1 (rating 0) to 2.0 (rating 99).
  Measured by test: a 95/95 player runs 10 yd in 1.4–1.9 s and 40 yd in 4.2–5.2 s; linemen are slower.
- **Turning** is limited by a sideways-acceleration budget from the new `agility` rating, so a 90° cut at
  full speed loses more than 15% of the speed, and a 10° curve loses almost nothing.
- **Rejected:** E-Football-Two's linear 5–28 yd/s² acceleration: in live control it felt like an
  instant start, and it gave no cost for cutting.

## D15: step() mutates the state in place

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

ARCHITECTURE.md calls `step` "pure apart from the seeded RNG". It's deterministic (same seed + inputs =
same game, tested), but it updates the state object **in place** rather than returning a copy, to avoid
allocating 60 states a second on phones. Code that needs a snapshot (replays, online reconciliation)
copies it with `structuredClone`.

## D16: New ratings: agility, throwPower, tackling

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

E-Football-Two's rating set has no arm strength, tackling or change-of-direction rating, and first-person
play needs all three. `agility` drives cuts, jukes and spins; `throwPower` sets the QB's max launch speed
(18–28 yd/s, NUMBERS.md); `tackling` drives tackle quality. Defaults per position are in
`sim/src/ratings.ts`.

## D17: M3 game flow simplifications (to be replaced in M4)

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

To get a full drive-after-drive game running before special teams exist:
- every kickoff is a touchback to the 25;
- the extra point is automatic (94%, about the NFL rate);
- on 4th down the coach decides to punt (a net 40 yards, with no return), kick a field goal (the chance
  falls with distance), or go for it, even when a human is on the field;
- the clock runs 14 s after each in-bounds play instead of stopping and starting exactly the NFL way.

**Rejected:** building kicks first, because it would have delayed any playable 11-on-11 game. M4 replaces
each of these.

## D18: The computer QB decides by simulating the throw and valuing each read

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

E-Football-Two's read logic picked the first "open" read by a distance rule. Here the ball really flies,
so the QB calls the same throw solver the ball uses and measures how much margin the receiver has over the
nearest defender at the catch point. That margin becomes "chance it's open" (a sigmoid). He throws when
chance × depth value clears a bar that falls the longer he holds the ball, and falls further under
pressure. The bar includes a bonus for throws that gain the first down.

**Rejected:** rules by distance alone (they don't account for ball flight, so lobs were thrown into
coverage), and a fixed timer per read (QBs held the ball and sack rates swung between 0% and 40%).

## D19: The human and the defender both face their attack direction at the snap

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

At each new presnap, your view snaps to face the way your team attacks. On offense that's downfield; on
defense it's at the offense. Looking at your own player's body yaw put defenders' cameras sideways.

## D20: Special teams are real plays; the human watches them for now

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

Punts, field goals, extra points and kickoffs are live plays in `sim/src/game/kicks.ts`. They use the
same ball flight, catching, blocking and tackling as a pass play.
- **Kickoffs** use the 2025 dynamic alignment and its results: an end-zone catch is a touchback to the 35,
  short of the 20 goes to the 40, and out of bounds goes to the 40.
- **Punts** have gunners, jammers, fair catches, touchbacks, downed balls and muffs.
- **Field goals** are good only if the ball physically passes between the uprights above the bar.

Simplifications:
- **The human doesn't play on special teams yet.** They watch from the broadcast camera. Playing returner
  or gunner is planned for M5.
- **Kickoff fair catches aren't modelled.** The research marks that rule as unverified.
- **Onside kicks use the coach's rule:** trailing by 1–16 late in the 4th quarter. There's no human onside
  menu yet.
- **A blocked kick goes to the receiving team at the spot.** There's no scramble for a loose blocked ball.
- **Two-point tries:** the coach goes for two late, from a simplified chart (margin after the TD of −2, −5,
  −9, −10, −12, +1 or +5). A human QB calls the two-point play like any other.

**Rejected:** keeping kicks as dice rolls. The user wants real physics in this game, and a kick returned
by real players makes good first-person play later.

## D21: Clock times scale with the quarter length

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

With 5-minute quarters, the real NFL thresholds would cover half the game. So the two-minute warning,
"out of bounds stops the clock late in a half" (the last 2:00 of the 1st half, the last 5:00 of the 2nd),
hurry-up and timeout usage are scaled by quarter length ÷ 15 min. That makes the two-minute warning 0:40
in a 5-minute quarter (`lateSecs` in flow.ts, never below 20 s).
- The coach calls timeouts late when they help: the trailing offense, or a defense that's ahead by 0–8 in
  the 4th quarter.
- Overtime is one period of quarter × 10/15 with 2 timeouts each. Both teams get the ball unless the first
  drive ends in a safety. It can end tied.

## D22: Penalties come from what happens on the field, and the computer accepts or declines them

**Status:** confirmed by the user on 2026-12-11 (changes noted in D23).

- **Holding:** when a blocker is beaten, he sometimes grabs instead of letting go (3.5% of sheds on
  passes, 2% on runs). The flag flies and his man stays held.
- **Defensive pass interference:** comes from the catch contest. The closer a defender is to the intended
  receiver when the ball arrives, the likelier the flag. It's a spot foul and an automatic first down; in
  the end zone the ball goes to the 1.
- **Intentional grounding:** a throwaway from inside the tackle box is flagged 60% of the time. Loss of
  down, plus 10 yards or the spot, whichever is worse.
- **Pre-snap fouls:** false start (0.7%) and offside (0.6%) are random. Delay of game is called when a
  human QB doesn't hike within 25 s. The snap then comes on its own 3 s later.
- **Accept or decline:** the fouled team keeps whichever outcome is better in yards and downs. Offsetting
  fouls replay the down. Half-the-distance is enforced.
- **Not built:** the human accept/decline prompt, roughing, illegal contact, offensive PI and the
  10-second runoff. The computer's yards-and-downs comparison stands in for an expected-points model.
- **Tuning:** a full game averages about 4–6 penalties per team (NFL about 6).


## D23: The user's review of D4–D22, and the changes they asked for (2026-12-11)

**Status:** confirmed (the user).

- **D11:** push to `origin` is allowed. Done on 2026-12-11.
- **D4:** keep picking both an offensive and a defensive position.
- **D20:** watching field goals and extra points is fine, but on **kickoffs and punts the human is always
  the return man (receiving) or a gunner (kicking)**.
- **D5:** Home/Away for now; **real NFL teams later**. Copyright isn't a concern: the game is private and
  played only by the user.
- **D14:** speed is fine.
- **D17/D21:** 5-minute quarters are the default; **Settings allows 3–6 minute quarters**. The warning is
  always at **1:00** and is called the **"1 minute warning"** (replaces the scaled two-minute warning).
  Overtime rules are fine.
- **D22 + 4th down:** the human always gets the accept/decline choice when their team is the one choosing,
  and decides 4th down on offense. Online with several humans on a team, the decider is the first human
  in this order. Offense: QB, then RB, then WR. Defense: Mike LB, then any LB, then CB, then S. (The same
  order decides 4th down.)
- **D12:** a Surface Pro is a touch screen but used like a computer, so **Settings has a Touch controls
  option (Auto / On / Off)**.
- D6, D7, D15, D16, D18, D19: approved as written.

## D24: The play-call screen and the bigger playbook (2026-12-11, run 2)

**Status:** proposed (made while the user was away).

- **Three cards, like E-Football-Two's PlayPicker.** The QB (offense) or the Mike (defense) sees three
  calls with play art filling the screen. The coach's own call comes first and is marked. "All plays" opens
  the whole book, with filters, as a scrolling grid of art. The three never scroll.
  - Offense: the coach's call plus two more from **different formations**. A run and a pass are both on
    the menu unless the situation rules one out (pass rate above 85% or below 20%).
  - Defense: always **one zone, one man and one pressure** (E-Football-Two recommend.js). The coach's call
    fills its bucket.
  - Rejected: ranking the whole book and taking the top three. E-Football-Two learned this gives three
    shades of the same answer.
- **The playbook port.** The 131 authored pass plays and 18 formations were copied from E-Football-Two's
  `authored.json` into `sim/src/plays/authored.ts` by `scripts/port-authored.mjs`. That game's folder is
  only read, never changed.
  - The routes keep their exact points.
  - Each route is also *named* after the nearest route-tree route (`classifyPath`). The name drives the
    label, the QB's timing and whether the receiver settles or keeps running.
  - Red routes are read first and blue (check-down) last.
  - E-Football-Two's 16 authored runs are only a formation label, so each of its formations with a back
    gets a run from this game's schemes instead: inside zone, outside zone, draw and counter, in rotation.
  - The book now has 168 plays. The hand-tuned core plays are weighted 5× (passes) and 2× (runs), so they
    still come up next to the ported ones.
- **Shotgun drops** for the ported plays are 1, 2 or 3 yards (quick, mid, deep). With 3–5-yard drops from
  the gun, the sack rate was 13–14%; it's now about 10%.
- **Seven more defensive calls,** named after E-Football-Two shells: Cover 6, Sam Blitz, Mid Blitz, Will
  Blitz 1, Safety Blitz, Nickel Blitz and Creeper (simulated pressure). That makes 17.
  - E-Football-Two's 3-4, 5-3, 3-3-5 and dime fronts were **not** ported. The roster and the alignment
    code only know 4-3 and nickel. That's a later step.
- **Play-art orientation.** Each card matches the player's first-person view:
  - the offense sees downfield up, with the QB's right on the right;
  - the defense sees the same picture turned 180°.
  - Checked in a screenshot: the X receiver is at the right edge of the card, with the sideline on his
    right in 3D.
- **The pre-snap card** (top left, Settings → "Play card before the snap") is drawn from the real
  alignment, with your own route, block, zone or man line highlighted.
  - It never shows the other side's assignments: the offense sees where defenders stand, but not their
    zones, and the defense never sees the routes.
  - Rejected: showing everything. It would tell the QB the coverage.
- **OL mirror fix:** linemen now mirror with the play. Before, a flipped Power or Counter pulled the
  *playside* guard.

## D25: Life before the snap, the hard count and the road crowd (2026-12-11, run 2)

**Status:** proposed (made while the user was away).

- **Defenders move before the snap** (`sim/src/game/presnap.ts`). Every 1.4–3.4 s each computer defender
  picks a new spot near his real alignment.
  - Linebackers walk up into the A gaps (the "mug") and back out. Blitzers do it more often.
  - Corners show press, then bail, or the reverse.
  - Safeties show two-high on one-high calls, and a safety rotates down on two-high calls.
  - Linemen sometimes shift a step.
  - The Mike points and makes the call most often; safeties talk too; corners clap.
  - Nobody enters the neutral zone.
  - When the computer is about to snap, everyone gets back to his real spot. Players who are far away
    get set earlier. A human QB can snap while they're still moving, just as a real QB can.
  - Research basis: real defenses show two-deep and rotate at the snap, and walk both inside linebackers
    into the A gaps but usually blitz neither of them. Sources: [PFF](https://www.pff.com/news/nfl-preseason-2026-do-nfl-defenses-really-show-their-hand),
    [USA Football on double-A-gap mug pressure](https://blogs.usafootball.com/blog/6893/using-double-mug-pressure-to-create-strategic-advantages).
  - Rejected: purely cosmetic animation. A shift the QB can see and react to is part of the game.
- **Hard count:** a double-click or double-tap of hike before the snap, up to two per play.
  - A single hike waits 260 ms to rule out a double-tap. That's short enough not to feel slow.
  - On a hard count each blitzer shows himself with a chance of about 0.62 − awareness/250. He flinches
    and creeps toward the line for 2.5 s.
  - Non-blitzers sometimes fidget too, so a flinch alone isn't proof.
  - A defensive lineman can jump offside (about 3.5% each, less if he's aware).
  - The QB's own line can false start (1.2%).
  - Research basis: [Wikipedia, "Hard count"](https://en.wikipedia.org/wiki/Hard_count). Its purpose is
    to draw the defense offside or make blitzers show, and a loud road crowd takes it away from the
    visiting QB.
- **The road crowd:** the screen shakes before the snap for the visiting offense (team 1) on 3rd or 4th
  down, unless the margin is more than 16 points.
  - It's louder on 4th down, in the 4th quarter and in a one-score game.
  - The same loudness, `crowdPressure()`, makes the hard count nearly useless (the "crowd drowns it out"
    message) and up to triples the visiting offense's false starts.
  - The home team never shakes.
- **Player rig rewrite** (`client/src/render/Players.tsx`):
  - Two-segment legs and arms, a pelvis, and a torso that leans on its own.
  - Stances:
    - linemen and inline tight ends: real 3-point stances;
    - defensive tackles: 4-point;
    - the center: both hands on the ball;
    - QB: crouched under center, or upright in the gun;
    - backs: hands on thighs;
    - receivers: a 2-point stagger;
    - linebackers and defensive backs: a ready crouch.
  - In a stance, the knees are solved so both feet stay on the grass.
  - Live: a running gait with knee lift and arm drive, a backpedal, blocking (low, hands inside, feet
    churning), hands up to catch, a high-and-tight tuck, the QB's two-hand carry, the throw (wind-up and
    follow-through), the stiff arm, dives and falls.
  - Builds come from position heights and weights (NUMBERS.md): linemen are wider, receivers and DBs
    leaner.
  - It's 12 instanced draw calls for all players.

## D26: Real NFL teams, team select, uniforms and stadium colors (2026-12-11, run 2)

**Status:** proposed (made while the user was away). The user asked for real NFL teams (D23, D5).

- **Data:** `scripts/port-teams.mjs` copies E-Football-Two's `nflTeams.ts`, `teamColors.ts` and
  `specialists.ts` (read only) into `sim/src/teams/nfl.ts`.
  - That's 32 teams and 960 players, with real names, overalls and ratings.
  - Each team also gets its colors, kicker and punter.
- **Roster mapping** (`sim/src/teams/apply.ts`), by position:
  - offense: QB; WR1–4; TE1–2; RB1–2; the third TE plays fullback (an H-back); OL in order LT, LG, C,
    RG, RT; and the kicker and punter;
  - defense: the outside two DL are the ends and the inside two the tackles; CB1–4; S1–3; LB1–4.
  - A named player keeps his real ratings. Ratings E-Football-Two doesn't have (tackling, arm strength,
    agility, …) are the position default shifted by (overall − 78) × 0.45.
  - The third DE and third DT have no real player, so they're generic backups at the team's level.
- **You take over the starter** at each position you pick. The picker shows his name and overall, and
  the HUD shows the name during the game. Building your own player (the character creator) comes next.
- **Uniforms:** home wears its primary color; away wears white with a primary-colored helmet. This
  follows the NFL and keeps the two teams easy to tell apart on any matchup.
  - Pants are the secondary color, unless it's too dark to see on grass.
- **Stadium:** it's always the home team's.
  - Both end zones are in its color, with the city in one and the nickname in the other.
  - Half the crowd wears home colors, a few fans wear the road team's colors, and the rest is mixed.
- **Logos:** a color badge with the abbreviation, as in E-Football-Two. No licensed marks are drawn. *(Superseded by D103: the user allows real logos anywhere.)*
- The flow is now Play → teams → positions → kickoff. The last choices are saved.
- Dev: `?home=BUF&away=KC`.

## D27: Character creator — take over the starter or build your own (2026-12-11, run 2)

- **Choice per side.** On the positions step, each side has "Take over <starter>" or "My player".
  The first time you pick "My player" for a position, the creator opens. Created players are saved per
  position in localStorage (`efb3d.custom`).
- **Points, Madden/2K style.** Each position has 8 ratings that matter (`CREATOR_RATINGS`).
  - Each starts 14 below the position default.
  - You get 170 points. A point costs 1 up to 80, 2 from 80 to 90, and 3 above 90.
  - So you can be elite at two or three things (WR: 96 speed, 90 catching costs 64) or good at
    everything, not both. A fully spent player comes out around 78–82 OVR, below a real star.
  - OVR is a weighted mean: the position's first rating counts most.
- **Size.**
  - Height is ±4 in around the position's usual height. It raises the hands and adds a little reach for
    catches (`physics/catch.ts`), the camera eye, and the drawn body.
  - Weight is ±30 lb. Every 6 lb adds 1 strength and every 10 lb costs 1 speed. Mass feeds collisions.
- **Validation.** The sim (`applyCustom`) re-applies the budget in list order, so an edited localStorage
  can't make a 99-everything player. This matters for online play later.
- **Rejected:**
  - Archetypes and presets: fewer choices, and the points already make you trade off.
  - Free sliders with no budget: everyone would build 99s.
  - Progression/XP between games: there are no seasons yet.

## D28: Looks — sky, crowd, light towers, resolution (2026-12-11, run 2)

- **Sky.** One inside-out sphere that follows the camera. Its texture is painted once at load:
  - a blue gradient;
  - about 34 seeded cumulus clusters made of soft radial puffs, flatter toward the horizon.
  - It replaces drei `<Sky>` (a washed-out gradient). It's one draw call and does no per-pixel noise.
- **Crowd.** Each fan is a torso silhouette (instanced, in team and mixed colors) plus a head (a second
  instanced mesh, skin tones), so two draw calls for about 10k fans. Fans vary a little in size, lean
  and position. The old crowd was flat rectangles, which read as "pixelated".
- **Light towers** at the four corners. The poles merge into the stands mesh. The lamp panels are one
  unlit mesh.
- **Resolution.** New `Graphics` setting:
  - Auto: up to 2× pixels on computers, 1.5× on phones.
  - Sharp: up to 2× pixels everywhere.
  - Fast: 1×.
  - MSAA stays on. The higher pixel ratio is what removes most of the jaggies on a typical 1× laptop
    screen.
- **Rejected:** postprocessing (FXAA/SMAA) passes, which cost a full-screen pass on phones; a real HDR
  skybox, which needs downloaded art.
- **Text.** Play-by-play uses names: "#22 Barkley tackled by #52 Smith" (`tagOf`).
- **Touch labels.** A kick returner gets CATCH. A defender's main button says TACKLE (it said DIVE next to
  the DIVE button). A return blocker gets only SPRINT.

## D29: Player stats (2026-12-11, run 2)

- **What's recorded.** `s.pstats[id]` holds a line per player:
  - passing: att, comp, yds, TD, INT thrown, sacked;
  - rushing: att, yds, TD;
  - receiving: targets, rec, yds, TD;
  - defense: tackles, sacks, INTs, passes defensed (swats).
- **Where.** At the same points as the team stats (throw, catch/INT, end of play), so the player lines
  always add up to the team box score. A test checks this over a full CPU game.
  - A sack also counts as a tackle, as in NFL scoring.
  - Like the team stats, plays wiped out by an accepted penalty still count. That's a known simplification.
- **Where it shows.**
  - The pause menu shows "your game": one line for each of your two players.
  - The final screen shows your game too, plus tabs for Team stats and Leaders (passing, rushing,
    receiving, tackles, and sacks/INTs for each team).
  - Your own players are highlighted.
- **Text uses names everywhere:** tackles, sacks, fair catches, downed punts, recoveries, and the
  fouling player in penalty text.

## D30: AI tuning — run blocking, gun handoffs, yards after contact, the hot read (2026-12-11, run 2)

Measured with headless labs (6 seeds × 200 plays, CPU vs CPU). The scratch lab files were not kept;
`sim/test/lab.ts` has the harness.

| | before | after |
|---|---|---|
| Rush yards per carry | 2.39 | ~2.85 (core inside zone ~5.5, power ~4.5) |
| Sack rate | 13.3% | ~5.1% |
| Completion % | 66.8 | ~62–67 |
| Yards per attempt | 8.1 | ~7.0–7.7 |

- **Run blocking assignment, in three passes** (`assignRunBlocks`):
  1. Linemen take the front, cheapest pairs first.
  2. Then the second level (linebackers by threat to the hole; DBs only if nobody else).
  3. Then receivers on DBs.
  - The old greedy "most dangerous defender first" sent linemen to the linebackers and left the
    defensive ends unblocked: DEs had been making 100 tackles, 64 of them never blocked, at −0.5 yd.
  - A pressed corner no longer counts as part of the front.
- **Gun back alignment.** E-Football-Two's formations put the back 3 yd beside the QB and a yard deeper.
  He's now at 1.6 yd and level with the QB, like the core shotgun sets. The mesh moved from 1.2 s to
  0.4 s after the snap.
  - "Empty" formations (RB1 split wide) no longer get run plays: their QB "runs" averaged −4.3.
  - Gun outside zone aims at 5.5, not 7.5.
- **Yards after contact.** The tackle is an inelastic collision along the runner's path:
  - fall = net momentum × 0.35 + drive (run power) + angle bonus;
  - a back at full speed falls 1–2 yd forward through a linebacker's square hit;
  - a big hit from a fast safety stops him.
- **QB vs the blitz.** `rushArrival()` gives the seconds until the nearest free rusher arrives, at his
  closing speed.
  - Under feel + 0.3 s, the QB takes what's open sooner (the hot read). Under feel, he takes his best
    option, a throwaway or a scramble.
  - Feel is 0.12–0.42 s, by awareness.
  - On some plays the QB is locked on his read and doesn't feel the rush: about 28% at 60 awareness and
    about 35% at 82. This is where sacks come from.
  - Before: cover 0 gave up a sack on 86% of dropbacks.
- **Still weak:** the backside linebacker is usually unblocked (by design, 6 blockers v 7) and makes
  many tackles at 0–2 yd. Counters from the core book are still poor (~0 ypc). The next steps would be a
  double-team-then-climb for the point-of-attack linemen, and a linebacker read delay (shuffle before
  filling).

## D31: Title screen (2026-12-11, run 2)

- **Background.** The real stadium renders behind the menu: the field, crowd, towers and sky in the
  saved home team's colors, with a slow orbiting camera. There are no players and no sim, and the pixel
  ratio is capped at 1.25×. A left-to-right shade keeps the text readable.
- **Left:** the logo and the main choices: New Game (team and position setup), Free Roam, Settings.
- **Right:** "Next game" with the saved matchup (away @ home badges), your two players (name, OVR,
  highlighted if created) and a Kick off button that starts the saved setup directly.
- **Rejected:** a pre-rendered image (needs art) and a video (download size).

## D32: Human timeouts (2026-12-11, run 2)

- Use the **O** key (rebindable; T is the camera) or **Call timeout (n left)** in the pause menu, which
  is how you do it on a phone.
- **During a live play:** the timeout is queued and taken at the whistle, so the between-plays runoff
  never happens. If the play stops the clock anyway (an incompletion, out of bounds), the timeout isn't
  used.
- **Between plays (dead ball, huddle, presnap):** the clock stops and the runoff the last play took is
  given back (`s.lastRunoff`), which is the same as having called it at the whistle.
  - Not allowed during kicks.
  - Not allowed once the quarter's clock has hit 0.
- The computer coach still calls timeouts for both teams late in halves (unchanged).
- Timeout text now uses team abbreviations ("Timeout, BUF (2 left)").

## D33: Soak tests and online readiness (2026-12-11, run 2)

- **`sim/test/human-soak.test.ts`** plays whole 2-minute-quarter games with the human at six position
  pairs (QB/LB, RB/CB, WR/S, TE/DE, QB/CB, WR/LB).
  - A bot drives the human: random movement, sprint, action, hike, jukes, dives, pass buttons, and idle
    stretches.
  - Pending decisions are left to time out or answered at random.
  - Every game must reach the final whistle, with no live play over 30 s and no NaN positions.
  - All pass.
- **Determinism** (the base for online play, ARCHITECTURE.md):
  - the same seed and inputs give a byte-identical `GameState` after 2 minutes of play;
  - a JSON round trip of the state (what a server would send to a joining or desynced client) resumes
    and stays identical.
  - Together with the boundary test (no `Math.random`, no DOM in `sim/`), the sim is ready for
    lockstep or server-authoritative replay. Inputs are the only thing that needs sending.
- **Not done yet:** the actual server and netcode (roadmap). Nothing was deployed.

## D34: Interceptions (2026-12-11, run 2)

- Full CPU games had 0.1 interceptions a game; the NFL has about 1.6. Defenders only went for the catch
  when they were 1.2 yd ahead of the receiver, had catching ≥ 50 and arrived 0.2 s early. Otherwise they
  swatted.
- **Now:**
  - a defender goes for the pick when he's 0.4 yd ahead, has catching ≥ 40 and arrives 0.05 s early;
  - a ball hawk (catching ≥ 65) level with the receiver gambles on about 16% of throws, decided per play
    from the noise seed (deterministic).
- **Result:**
  - lab: 1.6–2.9% of attempts (NFL about 2.3%);
  - 10 full games: 1.5 interceptions a game.
- **Also measured:**
  - red-zone touchdown rate is 53% (NFL 55–60%), so the red zone isn't the scoring problem;
  - scoring is about 10–13 points a team in 5-minute-quarter games. The limiters are the run game and
    sacks with real rosters (below).

## D35: Scrambles and sacks with real rosters (2026-12-11, run 2)

- With real NFL rosters the sack rate was 10.3%, against 6.3% for generic teams.
  - The cause: most real QBs have speed ≥ 78, the old scramble threshold, so under pressure they
    scrambled instead of throwing it away and got caught behind the line. NFL rules count that as a sack.
- **Now** only QBs with speed ≥ 86 (Allen, Jackson, Maye, Willis…) scramble from pressure. The rest throw
  it away.
- **Result:** 6.1% sacks with real rosters (NFL about 6.5%).
- Vitest's per-test timeout is now 30 s. The parallel soak tests made three short sims pass 5 s on a busy
  machine. They passed when run alone.

## D36: Free-aim throw power (2026-12-11, user feedback)

The user reported: "at 100 power the ball doesn't reach intermediate routes; default to 80; at 80 power,
looking straight ahead, the ball should travel 10 yards."

- **Before:**
  - The launch angle was the look pitch + 3°.
  - Speed was `arm × (0.38 + 0.62·power)`.
  - Looking *down* at a receiver 20 yd away (about −5°) drove the ball into the turf about 13 yd out,
    even at 100.
- **Now** (`freeAimVelocity` in `physics/ball.ts`, which the aim arc also uses):
  - **Launch angle:** 9° of built-in loft + 0.6 × the look pitch. Looking down only flattens the arc a
    little, and looking up still throws deep.
  - **Speed:** `arm × (0.25 + 0.75·power⁴)`. Power now mostly sets distance.
- **Carry with an average arm (85):**
  - 80 power, level look: about 10 yd.
  - 100 power, looking at a receiver 20 yd away: about 20 yd.
  - 100 power, level look: about 25 yd.
  - 100 power, looking 25° up: about 47 yd.
- The default power is 0.8.
- Locked by `sim/test/free-aim.test.ts`.
- **Rejected:**
  - Snapping the throw to the nearest receiver. Free aim is the point of the mode.
  - A linear speed curve. It can't give both 10 yd at 80 and 20+ yd at 100 without making the bottom of
    the bar useless.

## D37: Defensive pre-snap movement takes turns (user feedback)

- **Before:** every computer defender re-rolled a new spot every 1.4–3.4 s, so 4–7 of them were usually
  moving at once.
- **Now:**
  - Only 2 defenders (3 on some plays, from the play's seed) may be moving or talking at the same time.
  - A defender whose turn comes up skips it 40% of the time.
  - After a move he holds still for 4.5–9 s.
  - About half the moves are going back to his real spot.
- **Measured over 15 s pre-snaps:** never more than 3 moving at once (0–2 most of the time), with 6–9
  different defenders taking turns.
- Getting set right before a computer snap is unchanged: everyone settles then, as in the NFL.
- Locked by a test in `presnap.test.ts`.

## D38: Phone controls (user feedback)

- **SPRINT is a toggle on touch screens, and it turns on at every snap** (the user's call). The button
  lights up yellow while it's on.
- **A finger holding a touch button also looks** once it slides more than 12 px. This lets you hold
  HANDS or JUMP and turn your head with the same thumb.
  - **Why:** the route runner's right thumb sits on the buttons, so before this, looking around meant
    letting go of them.
  - Free look itself worked: the run follows the snap heading, checked in the emulator with two
    fingers.
- **The play card before the snap is tappable on touch.** It is 200×150 in the corner, and a tap opens
  it at most of the screen.
  - **Why:** on a phone the old 164×124 card was too small to read. The three play-call cards themselves
    rendered fine in Chromium and WebKit at 844×390 and 760×320.
- `scripts/shoot.mjs` gained `BROWSER=webkit` (iPhone Safari layout) and a `short` 760×320 phone size.

## D39: Every team's stadium, procedural (user question: "can we implement all the teams' stadiums?")

**Exact replicas: no.**
- They would need modeled art for each building, and the designs belong to others.
- The game builds everything from shapes in code (VISION.md).

**What we do instead.** Each team's home field gets the things you notice first (`render/stadiums.ts`):
- **Roof:**
  - open air, with corner light towers;
  - a canopy over the sideline seats (BUF's 2026 stadium, MIA, SEA);
  - a fixed dome (DET, LV, MIN, NO; LAR/LAC under a light translucent roof);
  - a retractable roof shown open (ARI, ATL, DAL, HOU, IND).
- **Decks:** 1–3, split by dark suite-glass bands (GB is one bowl).
- **Seats:** tinted toward the home team's color.
- Roofed stadiums swap the light towers for a ring of lamp banks under the roof.
- No names, logos or art are used. *(Superseded by D103: the user allows real logos anywhere.)*

**The crowd: 3D fans near the field, a painted crowd on the upper decks.** This was the user's suggestion:
"use textures for the far away parts if it's easier and takes fewer resources".
- Only the front deck (rows before the first suite band) has instanced 3D fans.
- Every deck above it is one flat sheet per side, with a canvas-painted tile of 16×8 fans in the same
  palette (home, road and mixed colors).
- **Result:** about 50% fewer 3D fans in a two-deck stadium and about 68% fewer in a three-deck one (out of
  ~8,800). It adds two draw calls (the sheets and the suite glass); a roof adds one more.
- From the field the painted decks read as crowd (screenshots checked: DET, DAL, SEA, GB, and the menu at
  BUF).

**Rejected:**
- Downloading stadium models: these need accounts or licences.
- A single generic bowl for everyone: that's what the user asked to move past.

## D40: Rounder player models, more fluid motion (user feedback: "still blocky")

**Shapes.** Every box part is gone:
- **Torso:** a smooth V lathed from the waist to the chest.
- **Pelvis:** a rounded section.
- **Shoulder pads:** a rounded yoke with caps.
- **Helmet:** slightly long front to back, with a stripe in the team trim and a two-bar facemask.
- **Shoes and gloves:** rounded.
- **Limbs:** rounded at the joints, tapered, with a thigh, calf or forearm bulge.

**Cost.** Spline-smoothed profiles keep the creases off. It is still one instanced mesh per part: 13 draw
calls for all players, one more than before (the stripe).

**Motion:**
- The shoulders counter-rotate against the hips with the arm swing when running.
- Runners lean into cuts, by how fast they're turning times their speed.
- Every player's head turns to track a ball in the air.

## D41: Individual pre-snap stances and routines (user request; research in PRESNAP-BODY-LANGUAGE.md)

**Habits per player.** Each player has fixed habits, seeded from his id and number. Research (PFF) shows
stance choice is a stable personal trait. The habits are:
- stance type;
- hip depth;
- width of base;
- which foot is back (for receivers the inside foot is up 65% of the time, the outside foot otherwise);
- hands on the thighs or up (RB, LB);
- a fidget (DBs).

**Edge rushers:** 3-point on 55% of plays, stand-up on 35%, a sprinter's stance on 10% (PFF: about 50%
and 36% in the NFL).

**Offensive routine, then set:**
1. Linemen start with hands on their thighs, then go into a 3-point with the outside foot back.
2. The center points out the Mike (60% of centers).
3. Receivers check with the official:
   - on the line: an arm to the sideline;
   - off the line: an arm back.
4. The QB points at the Mike, then scans the safeties.
5. Everyone is still at least 1.3 s before a computer snap, honoring the NFL's one-second set rule.

**Situations:**
- Tackles (and 30% of guards) take a 2-point on obvious passing downs: 3rd and 7+, or any down at 15+ to
  go.
- Press corners square up with their hands up; off corners stagger with the inside foot back.
- Safeties buzz their feet at the snap.

**A tell.** On run plays, linemen with awareness under 72 lean on the hand. Coaching sources describe this
as a real tell; good linemen don't give it.

**Scope.** This is all rendering (client). The sim's gestures (D25/D37) still drive the defensive calls.

**Rejected:** random stances every play. Real players have one habit, and changing stances every snap
would look twitchy, not individual.

## D42: Throws twice as far; a busier, line-shifting pre-snap defense (user feedback)

**Throws.** "Increase the throw power by 2x for every setting":
- I read "2x" as twice the *distance* at each power. Twice the speed would be about four times the
  distance (80 power, level look: about 40 yd).
- Distance grows about with the square of speed, so every free-aim throw's speed is ×1.5
  (`FREE_AIM.speedScale` in `sim/src/physics/ball.ts`).
- **Average arm, level look:**

  | Power | Before | Now |
  |---|---|---|
  | 80 | 10 yd | 19 yd |
  | 100 | 25 yd | 51 yd |

- At 100 power looking 25° up the ball goes about 100 yd.
- Short tosses gain a little less (about 1.7×), because part of their carry comes from the release
  height.

**Defense before the snap:**
- 3–4 "units" may be moving or talking at once, picked per play. The whole defensive line counts as
  one unit.
- On the line's turn, all the linemen slide the same way by 1 yd, or slide back home, to muddle the
  blocking calls.
- Holds after a move are 3–6 s (from 4.5–9).
- The chance of passing on a turn is 20% (from 40%).
- **Measured:** 3–4 units active most of the time; more than 4 in under 3% of ticks.
- All the numbers live in `PRESNAP_DEFENSE` in `sim/src/game/presnap.ts`.

## D43: Play art and radar like Madden (user feedback)

**Orientation.** Defense play art (the pre-snap card and the defensive play-call cards) and the radar now
show the **offense at the bottom going up**, as Madden does. Before, defense art was turned 180° to match
the defender's first-person view.

**Colors, from fan-documented Madden legends** (EA publishes no official one):
- **Zones:** deep = dark blue, flat = light blue, hook = yellow, curl-to-flat/buzz = purple.
- **Routes:** primary = red, other routes = yellow, block-and-release = purple (E-Football-Two's "blue"
  routes are exactly that).
- **Blocks:** grey.
- **Blitz/rush:** red.
- **Man coverage:** a light dashed line.
- **Dots:** every player's dot takes the color of his job.

**Fixed: the radar was mirrored left to right.** Facing +z your right is −x, but the radar drew +x on the
right. It now agrees with the first-person view and the play art.

## D44: Controls: mouse locked for non-QBs, free look on E, the view resets every play (user feedback)

**Mouse lock:**
- Every position except QB keeps the mouse locked to the view for the whole game: huddle, pre-snap, play
  and dead ball. Escape pauses and gives the mouse back. The QB keeps a free cursor before the snap for
  the power bar and the hike.
- Desktop pre-snap shows "Enter: Ready" instead of a button.
- The play-call and 4th-down menus still free the mouse. Both now also work by key: 1–3 for a
  suggested play, 1/2 for a decision, Enter for the coach's pick. No mouse is needed.

**Free look is a toggle on E** (LOOK on a phone):
- Running a route or covering, it keeps you running the way you were going when you turned it on, and
  the mouse only turns your head.
- Off is the default: movement follows the view.
- A FREE LOOK tag shows while it's on.
- E used to be the second key for swat; swat stays on right click. Saved key bindings are migrated (v3).
- The old "free look" setting is now "Free look on at the snap", off by default.

**Fixed: the view kept the last play's facing.** The reset key was built from the snap time and the line
of scrimmage. After an incompletion the next play lines up on the same spot, so the view wasn't reset.
It now uses the play's own seed, so every play starts facing the line.

## D45: Holding called half as often (user feedback)

`HOLD_CHANCE` in `sim/src/physics/engage.ts` went from 0.035/0.02 (pass/run) to 0.0175/0.01. The chance
applies each time a blocker is beaten. Measured over 1,200 computer plays (4 seeds): holding was called
on 8.75% of plays (about 11 a game) before and 3.5% (about 4.5 a game) after. The NFL calls roughly 2–3
offensive holds a game per team, so this is close.

## D46: Deceleration: coast, brake, hard brake (user request)

The request: "players should not stop on a dime. Holding S decelerates (good for comeback routes), and
Shift + S decelerates faster but costs stamina."

**Before:** any slow-down used one braking rate of 13–22 yd/s² (about 2 g), so a player at full speed
stopped in about half a second.

**Now:** there are four modes, chosen in `brakeModeFor` (`sim/src/physics/locomotion.ts`). The rates are
in `sim/src/ratings.ts` and scale with the acceleration rating.

| Mode | When (human) | Rate | Full speed to a stop |
|---|---|---|---|
| coast | no input, or easing from a sprint to a jog | 4–6 yd/s² | ~1.6–2.4 s |
| brake | pulling back (S) | 7–11 | ~0.9–1.35 s |
| cut | input 45–110° off the run direction | 11–17 | (sheds speed in a cut) |
| hard | pulling back with sprint held (Shift+S) | 11–17, plus 12 stamina %/s | ~0.55–0.85 s |

- **Why these numbers:** sports-science stop tests put athletes' average horizontal braking at about
  5–10 m/s², which is 5.5–11 yd/s², with the best a little beyond.
- **Cuts:** they keep the stronger rate so a hard cut at full speed still costs speed (an existing test
  checks this). They don't cost stamina.
- **Rejected: one slower rate for everything.** Cuts would have become wide arcs.
- **Rejected: coasting for the computer players.** They always mean their stops, so they brake. They dig
  in (hard) only when sprinting and reversing.
- **Phone:** pulling the stick back is S. With the SPRINT toggle on, that is a hard stop.
- **Fixed with it:** a human defender pre-snap could now slide past the neutral-zone limit (the old
  limit assumed instant stops). He now stops asking to move a stopping distance early, with a hard clamp
  at 0.6 yd.
- **Effect on the computer game** (6 games): 3.50 rush yd/carry against 2.92 before; 71.8% completions
  and 8.10 yd/att against 71.6% and 7.65.

## D47: The computer QB drops back facing downfield and turns to throw (user feedback)

The user: "The AI QB is just turned around."

**The cause:** every computer player turned to face the way he was moving. On a drop the QB moves
backwards, so he turned his back to the defense.

**Now** (`stepLive` in `sim/src/game/live.ts` and `lookAtRead` in `sim/src/ai/qb.ts`):
- A QB holding the ball faces his eyes' direction (`lookYaw`).
- During the drop his eyes are straight downfield, so he backpedals.
- In the pocket his eyes move to each read in his progression, kept within 80° of downfield.
- In the throw wind-up he turns square to the target.

**Rendering** (`client/src/render/Players.tsx`):
- On the drop the QB stays tall: little lean, no shoulder swing.
- Set in the pocket, he bounces lightly on his feet.
- The throw loads the shoulders away from the target and rotates through, with the front foot stepping
  at the target. The follow-through finishes across the body.
- The ball comes up from the chest to behind the right ear during the wind-up (`Ball.tsx`).

**Measured** (2 computer games): before, the QB faced away from downfield on 84.5% of the ticks he held
the ball, and he faced the target on 0% of throw ticks. Now the numbers are 1.6% and 91%.

## D48: Return blocking that blocks, and NFL-length punts (user feedback)

The user: "During kickoffs, the receiving team will literally turn around to run to the ball carrier
instead of blocking the kicking team."

**The cause:** each blocker aimed for the point halfway between his man and the returner. With the
returner 20–30 yd behind, that point was behind the blocker, so he turned and ran back.

**Now** (`blockForReturn` in `sim/src/game/kicks.ts`, tuning in `RETURN_BLOCK`):
- **Once the returner has the ball,** each blocker attacks his man. He meets him 0.8–2.5 yd on the
  returner's side of where the man is.
- **Choosing a man:** a tackler who has already run past the blocker is a poor choice (an extra cost of
  10 in the pick), unless there's nobody else.
- **Facing:** a blocker faces his man within 14 yd when closing or shuffling. On a long run back he
  faces the way he runs.
- **Before a punt comes down,** blockers run with the coverage and set up a wall at most 10 yd in front
  of the catch. They may only engage within 14 yd of the returner (`PUNT_WALL_DIST` in `engage.ts`), so
  the jams end at the kick.

**Measured** (5 games, kickoff returns): blockers had their backs to the kicking team on 75.6% of
unengaged ticks before and 11.4% after. Kickoff returns averaged 7.9 yd from the catch before and
10.6–11.8 after.

**Punt distance bug, found on the way:** the punt distance was measured from the punter, 15 yd behind
the line, so gross punts averaged about 32 yd. It is now measured from the line of scrimmage, at 36 + 12
× power (± 4.5) yd. A sample of punts from the 25 now averages about 43 yd gross; the NFL averages
about 47.

**Punt returns** (40 punts from the 25):

| | Average return | Fair catches |
|---|---|---|
| Before | 5.0 yd | 15 of 40 |
| Longer punts with attacking blockers | 17.2 yd | 0 |
| With the wall and no downfield blocks | 9.8 yd | 7 of 40 |

The NFL averages about 9–10 yd a punt return with a fair catch on 25–30% of punts.
`RETURN_BLOCK.fairCatchRoom` (7 yd, was 4.5) is the threat distance at which the returner calls a fair
catch.

## D49: Receivers fight for imperfect balls (user feedback)

The user: "Even if the ball is not a perfect ball, receivers should still try to work their way to catch
the ball … they should not just give up."

**The main cause was the human QB's free-aim throws.** The ball was assigned to the receiver standing
within 6 yd of where it would come down at the moment of release. A receiver running onto a lead pass is
usually farther than that, so 55% of free-aim balls went to nobody, and nobody played them.

**The ball now goes to the receiver who can get to its path first** (`catchPoint` in
`sim/src/ai/offense.ts`):
- A receiver who can get there in time beats one who can't.
- Among those, the one who gets his hands on it first wins.
- Past 1.2 s late, it's nobody's ball.

**When a receiver can't reach the planned catch spot** (`playTheBall`, tuning in `BALL_HAWK`):
- He goes to the earliest point on the ball's path, at a catchable height (0.15–2.85 yd), that he can
  still reach in time. That means coming back for an underthrow or changing direction.
- If there's no such point, he runs flat out for the point he'd miss by the least. He lays out (dives)
  when it's within reach in the last half second.
- He jumps for a high ball at the last moment.
- **A good ball** (he gets to the planned spot in time) is played exactly as before. Rethinking every
  ball also cut off good lead throws: yards per attempt halved in the first try, so that version was
  rejected.

**Measured** with a bot QB throwing free-aim with ±7° aim and ±15% distance error (4 games):

| | Balls assigned to nobody | Caught |
|---|---|---|
| Before | 54.6% | 31% |
| After | 0% | 47% |

On computer throws perturbed the same way, most of the remaining near misses were broken up by a
defender.

## D50: Click is the action (ready, block, tackle), dive on E, slower backpedal and shuffle, free look opens the hips (user requests)

**Click to ready.** On desktop every position but QB has the mouse locked, so a click is the Ready
signal before the snap. Enter still works too. The prompt reads "Click or Enter: Ready".

**Click to block.** A human on offense no longer starts a block by walking into a man.
- A click opens a 0.45 s block attempt that takes whoever is roughly in front of him within 1.7 yd
  (`HUMAN_BLOCK_REACH` in `engage.ts`).
- On a phone the action button reads BLOCK on blocking plays.
- It also works when blocking for a kick returner, which humans couldn't do before.
- On defense a click near the ball carrier (3.2 yd) is a diving tackle. Otherwise a click on defense
  does nothing unless the ball is in the air (intercept; double-click swats).

**Dive on E, free look on Q.** The user asked for dive on E, but E was free look (D44).
- **Chosen:** swap the two. Q, the old dive key, sits next to E.
- **Rejected:** E meaning both, depending on the situation. Divers and route runners are the same
  people at the same moment.
- Saved bindings still on the old defaults are migrated (keybinds v4). Custom bindings are left alone.
  Both are rebindable in Settings.

**Backpedal and shuffle are slower than running forward** (`facingSpeedMult` in `human.ts`). The limit
depends on the angle between the body's facing and the run direction:

| Running | Speed |
|---|---|
| Within ~45° of facing | 100% |
| Side-on (shuffle) | 70% |
| Straight back (backpedal) | 62% |

DB backpedal speed is commonly put at 60–70% of sprint speed.
- **Humans only.** Computer players already face the way they run. The exceptions (the QB's drop, a
  zone defender squared to the QB at low speed) would get stuck slow without logic to open their hips.

**Free look now turns the hips.** With free look on (Q on desktop, the LOOK toggle on a phone), the
body turns to the run direction at the normal turn rate while the camera keeps looking where you
aim. So in coverage you backpedal, then hit free look, and your hips come around. You run at full speed
while still watching the QB. Every man or zone defender (linebackers too) gets free look now, not only
CBs and safeties.

**Tests:** `sim/test/controls-d50.test.ts` checks:
- the backpedal is slower and free look lets you run at full speed;
- the three braking modes (D46);
- a human blocks only after a click.

## D51: Kickoff landing spots, the real kicker on kickoffs, interception spot (user feedback)

**Where kickoffs land.** The user's numbers, as `KICKOFF_LANDING` in `kicks.ts`:
- 20% in the end zone (a big leg adds a few);
- 1% outside the landing zone (short of the 20, or out of bounds);
- 55% between the goal line and the 10;
- 24% between the 10 and the 20.

Measured over 400 kickoffs from the 35: 23% in the end zone, 51.5% at 0–10, 24% at 10–20, 1.5% outside.

**Bug: a defender was kicking off.** Kickoffs fill from the defensive unit, but the kicker is listed with
the offense, so the "K" slot fell back to any defender (kick power 30). Slots can now name their unit,
and the real kicker kicks off.

**"An interception put us in a kickoff": not reproduced.** I tracked every interception in 14 games: 8
computer games and 6 with a bot human QB throwing free-aim balls, 20 interceptions in all. Each one ended
in a first down for the intercepting team at the end of the return. A kickoff after an interception is
correct in three cases:
- a pick-six, after the try;
- an interception on a two-point try;
- one on the last play of the half.

Found on the way: the spot after an interception wasn't rounded, so the ball could sit on a fractional
yard line. It is now rounded. A regression test checks that an interception not returned for a score
gives the other team first down, with no kickoff.

**Test changes, honestly:**
- **`presnap.test.ts`** checked the line of scrimmage of the play it started with. After a false start
  that play is replaced, so the check was against the old line. It now reads the current play.
- **The screen test in `game-lab.test.ts`** averaged 80 plays over 2 seeds. Per-seed averages swing
  ±1.5 yd, and the new kickoffs changed which situations those seeds hit. Over 16 seeds the screen
  averages about 1.9 yd now and about 2.1 before, so nothing changed. The test now uses 6 seeds (240
  plays) and checks its stated goal, "gains yards on average, not loses them" (> 0.5 yd).

## D52: Arrange the phone buttons (user request)

**Settings → Display → Phone buttons → Arrange…** opens a full-screen editor showing every phone button
at once.
- Drag each one where you want it. A Size slider scales them all.
- Reset puts everything back.
- Each button's spot is saved by the class that places it (`b-action`, `b-sprint`, …) as its centre, in
  fractions of the screen (`touchLayout` in settings), so a layout fits any phone. Buttons never moved
  keep their CSS default.
- The action button is one spot whatever it says (THROW / HANDS / CATCH / TACKLE / BLOCK).
- The joystick isn't placed: it appears wherever the left thumb lands.
- HIKE, LOOK and STIFF share a corner by default because they never show at the same time. In the
  editor you can split them up.

**Checked:** `scripts/drive-layout.mjs` drags ACTION and SPRINT in the editor, checks the saved layout,
then starts a game. The phone screenshot shows CATCH and SPRINT in their new spots.

## D53: The Bengals' stadium from the user's photos (user request)

The user sent three photos of the Bengals' home stadium: an aerial, a top-down view and a seat view.
The CIN style now copies its signature shapes. Like every stadium here, it's built from shapes in code,
with no names, logos or downloaded art. The end zones read "CINCINNATI" and "BENGALS", the home city *(Superseded by D103: the user allows real logos anywhere.)*
and name the game already uses.

**What's in it:**
- **Crescent canopies** over both sideline upper decks: white fabric, deepest at midfield and pulling
  back toward the ends, on bowstring steel ribs. Masts run down behind the stands, and banks of lights
  sit on the front edge. The usual light towers are left out because the canopy carries the lights.
- **Three sideline decks.** The ends are low (15 rows) and open, so the sky shows over them, as in the
  photos.
- **A lower bowl that wraps the corners,** with seats and fans, so the ends join the sidelines.
- **Dark green seats** and a black wall around the field.
- **A video board above the north end**, on legs, with a texture: replay window, stat panels, and a
  striped band in the home colors.
- **Orange and black tiger-striped end zones** (slanted, tapered stripes) with the name outlined.

**How it's built:** `StadiumStyle` gained optional fields: `canopy: 'crescent'`, `endRows`, `corners`,
`board`, `stripes`, `seats`, `wall`. Every other stadium leaves them unset and looks exactly as before.
I compared a KC screenshot before and after. So any other stadium can get its own signature details
the same way, from photos.

**A fix on the way:** `mergeGeos` (`Field.tsx`) dropped texture coordinates, so the board's screen showed
one flat color. It now keeps UVs when every part has them. Other merged meshes may now carry UVs too, but
the board is the only one with a textured material, so nothing else looks different.

**Dev cameras:** `?cam=wide` (an aerial from the corner) and `?cam=stands` (a lower-bowl seat), next to
the existing `side` and `top`.

**Not done:**
- The white exterior shell and the river and skyline outside. The in-game camera never sees outside
  the bowl.
- Seat-color patterns.

## D54: A Device setting (Auto / Computer / Phone), a mouse means computer, the QB's mouse is locked too (user requests)

**"The game thinks I'm on mobile again."** The Touch controls choice (D12) was easy to miss, at the bottom
of Display, and only took effect on the next game. Auto went only by the device's media queries. A
computer with a touch screen can report a coarse pointer, and then nothing else ever changed its mind.
- **Settings → Controls now opens with "Device: Auto / Computer / Phone."** It takes effect at once,
  even mid-game. The help line says what Auto picked.
- **Auto switches to Computer the moment a mouse is seen:** any pointer event with
  `pointerType === 'mouse'`. Phones and tablets report touches as `'touch'`, so this doesn't fire on
  them. The game remembers it (`efb3d.mouseSeen` in localStorage), so the next visit starts on the
  computer controls.
- **Rejected:** going back to phone on the next touch. A touch-screen laptop would flip back and forth
  every time the screen was tapped. Anyone who really wants the buttons picks Phone.
- A tablet that once had a mouse or trackpad stays on Computer under Auto. Pick Phone there.

**The QB's mouse is locked before the snap too.** The QB used to get a free cursor before the snap (D44)
for the power bar and the hike click. Now he's like every other position: the mouse is the view all
game, and only a pause or a menu (the play call, a 4th-down decision) frees it.
- A click hikes and a double-click is the hard count (the same gate as the hike key).
- The click that grabs the mouse doesn't snap the ball.
- Power is the wheel or R/V, as during the play. On a phone the power bar still drags.
- **Rejected:** keeping the play-call and 4th-down menus locked too. They need a pointer (keys also
  work there).

**Checked:** `scripts/drive-d54.mjs` in Chromium:
- Desktop QB: the first click locks the mouse without a snap (still presnap, locked). The second
  click hikes (live, still locked).
- Phone with Auto: the on-screen buttons show, and after the mouse moves they're gone.
- Screenshots looked at: the QB presnap with the mouse locked, phone before and after, and Settings at
  both sizes.
- `scripts/shoot.mjs` now adds `touch=1` for touch sizes (unless the URL sets `touch=`), because
  Playwright's mouse counts as a real mouse.

## D55: The Bengals' stadium rebuilt from its cross-section (user feedback with photos)

The user compared a seat-view photo with the game. The D53 version was one long, low ramp with a canopy
floating far above on stilts, and the real building is nothing like that. Then they asked for the areas
behind the end zones too ("the entire stadium should look accurate") and sent four more photos: views
from both upper decks, a seat behind an end zone, and the end decks at dusk.

**Chosen:** a new builder for stadiums with a known cross-section (`StackedStadium.tsx`, `stacks.ts`).
- Each side is a profile: a line in (out from the wall, up) over the seats, fascias, suites, overhangs
  and the back wall. It's swept along the sidelines, the ends, and around the corners, and the open
  ends are capped with concrete.
- Every edge is tagged and drawn in its material: seats, concrete, shadowed undersides, suite glass, the
  white outside, and three textured strips (LED ribbon boards, the orange suite band, the field wall).
- The fans near the field are 3D. The rest are the painted crowd sheet, now with concrete aisles.

**The Bengals' building, from the photos:**
- **Sidelines:** three stacked decks.
  - A 26-row lower bowl (flatter near the field, steeper at the back).
  - The club deck overhanging it, with a ribbon board on its front.
  - A band of suite glass with an orange stripe.
  - A second ribbon on the upper deck's front, and a 26-row upper deck rising to about 48 yd.
- **The canopy:** a white crescent just above the upper deck, about 3 yd clear of the top row.
  - V struts land on the top of the stands, and masts run down the outside.
  - A row of 70 lights runs along its front edge.
- **Ends:** the same lower bowl wraps all the way round. Behind each end zone a second deck sits back
  above it, with its own ribbon board. The corners are lower bowl only.
- **Video boards:** one at each end, up in a corner. Both photos show the board in the left corner as
  seen from the opposite end zone. I couldn't confirm the real corners from the photos.
- **The field wall:** black, with orange tiger-stripe runs and the home city and name (the home team's
  words, like the end zones). No real slogans or sponsor names.
- **The city:** brick and stone mid-rises close behind the north end, and downtown's towers further
  back in the haze, two with stepped tops. A short row of buildings stands behind the south end. They're
  boxes with a window texture, one instanced draw call.
- A ground plane outside the building, so the wide views don't float.

**Rejected: downloading models.** The user allowed it if it wouldn't hurt performance. A detailed stadium
model would be heavy for the phone target. The free ones need accounts or carry licences that are
unclear for a real venue. Also, the big gap was shapes and proportions, which code fixes for almost
nothing. The whole building is about 15 draw calls and about 4,000 3D fans, about the same as before.

**Bugs fixed on the way:**
- The light-tower lamps were still drawn (floating) after D53 removed the towers. Visible in the user's
  screenshot.
- Text on the far sideline and one end read backwards. Each path now checks which way is the viewer's
  right.

**Checked:** screenshots I looked at:
- in game at 1280×720 and 844×390;
- from a lower-bowl seat (`?cam=stands`) and the wide aerial (`?cam=wide`);
- KC, to confirm the generic stadiums are unchanged.

**Not done:**
- Logos (none, by rule). *(Superseded by D103: the user allows real logos anywhere.)*
- The real sponsor and slogan words.
- Crowd color by occasion. The user's photos show an almost all-orange crowd, and the crowd mix is
  still the generic one (half home colors).

## D56: The play sheet goes inside the radar, top right (user request)

The play card (top left) and the radar (top right) are now one map in the top right. It's bigger:
300×240 on a computer, 175×140 on a phone, and a tap on a phone opens it big.
- **Before the snap:** your side's play art is drawn on the map at the real spots.
  - On offense: routes, blocks and the run.
  - On defense: zones, man lines and rushes.
  - Your own job is highlighted, and the play name and your job are across the top.
- **After the snap:**
  - On offense the lines go, as asked ("the routes can disappear after the ball is hiked").
  - On defense the zones and man matchups stay, following the play (live zone spots and the man's
    current position). Rush arrows go, since they point at where the QB was.
- The settings still work: Radar (M) shows the map, and "Pre-snap play art" puts the play on it.

**Checked:** `scripts/drive-d56.mjs` takes screenshots of the map before and during a play, on offense
and on defense, at both sizes. A tap test opens it big on the phone. I looked at all of them.

## D57: Tackles put bodies on the ground, and the ball stays with the runner (user feedback)

**"After the play the ball just kind of floats there."** The ball followed the carrier only while the play
was live. From the whistle it hung in the air where the play ended, while the runner coasted on, out of
bounds or after a tackle. Now (`holdDeadBall` in `flow.ts`), between plays the ball stays with whoever
has it:
- tucked while he's on his feet;
- when he's down, it falls under gravity with him (about 0.4 s, close to the 0.5 s topple) and slides
  from his hands to his chest on the turf;
- when he gets up, it comes up with him.
The line-up then spots it as before.

**"If a tackle is made there should actually be an animation and players on the ground."** There were
three problems.
- **The pose was never drawn.** The "down" pose existed but was only drawn while the play was live. A
  tackle ends the play on the same tick, so nobody was ever drawn down. It now applies in any phase.
- **Players got up too soon.** The runner was down 1.4 s and the tackler 0.8 s, inside a 2.6 s dead
  time. Now (`TACKLE_DOWN` in `live.ts`):
  - the runner stays down 2.3 s and the tackler 2.1 s;
  - up to two more defenders within 1.6 yd who are still moving pile on (1.9 s);
  - everyone is up just before the huddle.
- **The fall itself is animated** (`downPose` in `Players.tsx`). The body topples over 0.5 s, slow then
  fast like a real fall, with the arms out to break it. It lies flat, then gets up over the last 0.6 s
  through a kneel, hands pushing off the turf.
  - **Which way he falls:** a runner stopped square, or driven back (net momentum under 1.2 yd/s), goes
    down on his back. Otherwise he falls forward the way he was going.
  - Tacklers fall forward onto him.
  - Your own first-person camera follows your head down and back up.

**Also fixed:** a player on the ground (a dive, or a broken tackle during the play) kept gliding at
running speed. He now slides to a stop in about a yard (`groundSlide`).

**Rejected:**
- **Full ragdoll physics:** heavy for the phone target, and not deterministic.
- **Keyframed tackle animations per angle:** a lot of authoring for little gain over the parametric fall
  in this blocky art style.

**Checked:**
- `sim/test/tackle-down.test.ts`, over two whole computer games, checks four things:
  - the runner and his tackler are down for at least 1.8 s;
  - the ball stays within a yard of the runner, and is on the turf while he's down;
  - nobody slides 2 yd or more after the whistle;
  - everyone is up by the huddle.
- `scripts/drive-d57.mjs` with the new dev camera `?cam=follow` takes screenshots of tackles at the
  whistle, falling, down and getting up, at both sizes. I looked at them.

## D58: The HB screen is thrown on time from a short drop (user bug report)

**Problem:** "The screen play did not work, the QB just got sacked for 14 yards." Measured over 160 HB
screens: 26% were sacks of 13–16 yards, and the play averaged 1.2 yards. A trace showed what went wrong:
- The QB dropped 6 yards from the gun.
- He kept backpedalling away from the rushers that a screen lets through on purpose (the pocket "step away
  from pressure" logic), reaching 13 yards deep.
- He waited for the rush to clear before throwing to the back, so the sack came during the wind-up.

**Choice:**
- The HB screen drop is now 3 yards from the gun, about 8 deep, the depth of a real screen.
- On a screen, the pocket logic moves the QB sideways only. He doesn't retreat.
- He starts the throw one wind-up before the back is set, so the ball meets him as he turns.
- The slip route is set at 1.45 s, down from 1.7. A rusher closing within 2.6 yards triggers the throw
  at once.
- `throwWindup` moved into `ai/qb.ts`. live.ts re-exports it.

**Result** (4 seeds × 40 plays):

| Play | Before | After |
|---|---|---|
| HB screen | 1.2 yd average, 26% sacks | 7.9 yd average, 0 sacks |
| Tunnel screen | 3.0 yd | 2.6 yd |

**Rejected:** cutting the screen from the computer's playbook. The play is sound. The QB was running it
wrong.

## D59: The QB leads a human receiver; blockers let go; Ready snaps at once; WR play calling (user requests)

**QB throwing behind a human receiver.** The user said: "it throws to where my break is and not to me."
That was exactly the bug.
- The QB predicts a receiver from his route waypoints, but the waypoint index only advances for computer
  receivers. For a human it stayed at 0, so every throw went to his first break point.
- **Fix:** a human receiver is led along his actual velocity, allowing for acceleration. The throw is
  re-aimed again at release.
- **Measured** with a bot WR running his routes (3 seeds, about 40 throws): the ball's closest approach
  to him went from 8.4 yd to 1.6 yd on average. 62% are now caught.
- **Rejected:** following the drawn route while he's on it. When a human breaks early or late, the QB
  would throw to the drawing, which is the bug again.

**Holding on runs.** Once the ball carrier is 2.2 yd past a defender, measured along the runner's path,
the blocker lets go, and nobody picks up a defender who is already beaten. At 1.2 yd, the freed defender
could still reach the runner and run gains dropped. At 2.2 the change is within the noise of the lab
sample (about 3.1 vs 3.4 yd on 100 runs).

**The Ready countdown is gone.** Ready (a click or the hike key) now snaps the ball after 0.35 s, the
QB's cadence, with nothing shown. Without Ready, the computer still snaps after its random 6–14 s wait.

**Play calling with a human WR.**
- The coach's pass rate gets +8%.
- After two straight runs outside the red zone (yard line < 80), the next call is a pass. Inside the red
  zone, runs may repeat.
- The call history now records the play actually run when the human calls it.
- `wr-calls.test.ts` checks two whole games for no third straight run outside the red zone, and a run
  share under 45%.

**Tests reseeded** because the games now play out differently:
- The bench test uses seed 5. On seed 8, the first play became a fumble, so the human was on defense.
- The interception test runs over 4 seeds instead of 2.

## D60: Bodies, numbers and kicks (a batch of user requests)

**Tackles: the tackler lands on the runner.** The user saw "players getting tackled and the defender
3 or 4 yards behind them."
- **Cause:** yards after contact teleported the runner up to 3 yards ahead at the moment of the hit,
  while the tackler stayed where he was. A dive also starts a tackle from about 2 yards away.
- **Fix:** the runner, the tackler and the pile-ons now share a slide to where the runner ends up. A new
  `Player.slideX/Z` field holds the yards still to slide, eased out over about half a second.
- The tackler slides to 0.8 yd short of the runner, facing him; pile-ons to 1.0 yd.
- The spot is where the slide ends.
- `tackle-down.test.ts` now checks that the runner ends within 0.6 yd of the spot, and the tackler within
  1.3 yd of the runner.

**The ball stays in the runner's arm.** The user said ball carriers "look like they are fumbling during
tackling animations."
- **Cause:** the ball was drawn at the sim's spot, dropping under gravity, while the body toppled over
  on its own timing.
- **Fix:** Players.tsx now writes the crook of each player's right arm, as drawn, to `BALL_ANCHOR`, and
  runs its frame first (priority −1). The ball draws there for any carrier, so it goes down with him.
- Exceptions: the QB in the pocket, a throw, the holder's spot and the punter before the kick.

**Hands on knees, and no hands up before the snap.**
- A new pose flag, `knees`, solves each arm (shoulder → elbow → glove) so the glove rests on the thigh
  just above the knee, for the legs and lean as drawn.
- It's used for backs in the hands-on-knees stance, linemen walked up to the line, and linebackers in
  that stance.
- Other players' hands are lowered: receivers' arms hang relaxed with a little bend. Linebackers, off
  corners, stand-up ends and backs stand loose. Press corners hold their hands at the waist, and the QB
  in the gun holds his low.

**Life before the snap while you wait on defense.**
- With the computer's 6–14 s snap wait, the offense now stays loose until about 2–2.7 s before the
  snap, then gets set. A human QB is unchanged: he still sets on his own rhythm.
- While loose:
  - linemen stand with hands on knees, look down the line at each other and sometimes point at a
    linebacker;
  - the center points out the Mike;
  - the QB stands tall, surveys, points, signals a receiver out wide, and claps;
  - receivers stand, some with hands on hips, and look to the sideline;
  - the back stands behind the QB.
- Each player has his own talk cycle.

**The handoff.**
- In the first 1.3 s of a run or play action, the QB turns his shoulders and head to the back and
  reaches the ball out with both arms as the back closes. He holds the reach 0.3 s after the exchange.
- The back makes the pocket: top arm across the chest, bottom arm across the belly.

**Jersey numbers on the jerseys.**
- One instanced quad per digit, on the front and back of each torso, curving with the torso: 1 draw
  call for all 22 players.
- Digits come from a 10-cell canvas atlas, picked by a per-instance `digit` attribute
  (`onBeforeCompile` shifts the map's UVs).
- The number color is the first of white / secondary / black that reads against the jersey (home), or
  primary / secondary / black (away).

**Field goals: the holder holds and the kicker kicks.**
- **Cause:** the holder is the ball carrier between snap and kick, so the carrier brain ran him
  downfield with it. The kicker just stood.
- **Fix:** the holder stays on his spot, drawn on one knee with a finger on the ball. The kicker starts
  his steps 0.9 s before the kick and arrives beside the ball as it's kicked, with a leg swing and
  follow-through.
- Kickoff kickers and punters get the same swing. The punter takes a step and a half and kicks, where
  the carrier brain used to run him.
- `fg-hold.test.ts` checks that the holder never moves 0.4 yd before the kick, and that the kicker is
  within 1.2 yd of the ball at the kick.

**Kickoffs: you can't move until the ball is caught or lands.** I read this as the rule the user wants
enforced. It is the dynamic kickoff's real rule.
- Computer players already obeyed it, but a human on the coverage team could run.
- Now the human holds his spot (he can still look) until the ball lands or is touched. Returners are
  exempt.
- The label says so.
- Tested in `fg-hold.test.ts`.

**The kickoff and punt landing circle.**
- A yellow ring with a faint fill where the ball comes down, always shown on kicks.
- Its radius is 0.9 + 2.0 × seconds to landing, capped at 7 yd, so it starts big and closes in as the
  ball arrives.
- The Ball aids ring stays for passes.

## D61: Jams and shoves at the line (user request)

**The request:** "Inside 5 yards, you can click to jam a receiver on defense, or click to push back a
corner on offense. Both should give you an advantage, and the AI on the other side should fight back.
The effectiveness should be based on stats."

**Choice** (`sim/src/game/jam.ts`):

*When it's allowed.* A pass play, the first 2.6 s after the snap, with the ball still with the QB. Both
men must be between 1.5 yd behind the line and 5 yd past it, the legal contact zone.

*The click.* A human corner, safety or linebacker clicks to **jam** the receiver within 1.7 yd in front
of him. A human receiver, tight end or back clicks to **shove** the defender in front of him. On a
phone, the action button reads JAM, SHOVE or RIP; on desktop a pill says "Click: jam" and so on. The
click only does this when there's a target. Otherwise it does what it did before.

*The odds come from ratings.*
- Jam: the presser's `press`·0.6 + `strength`·0.4, against the receiver's route running·0.45 +
  agility·0.3 + strength·0.25.
- Shove: the receiver's strength·0.5 + route running·0.3 + agility·0.2, against the defender's
  press·0.55 + strength·0.45.
- The win chance is 0.52 + (A − V)/70, kept between 15% and 88%.
- The `press` rating existed but was unused until now.

*A win.* The man is held up for 0.35–0.95 s (longer for a bigger edge), capped at 2.2 yd/s, knocked back
a step (0.3 yd on a jam, 0.45 yd on a shove), and his momentum is cut.

*A miss.* The one who tried is off balance for 0.32 s. Each try has a 0.9 s cooldown.

*The computer fights back.*
- A jammed computer player works to release. Each tick he has a chance to break free, at a rate of
  0.4–2.6 per second from his release ratings against the jammer's.
- A computer player who just fought the human answers with his own jam or shove once he's free and in
  reach, quicker if his rating is better.
- A human who is held up can click to rip free, with odds from his ratings.

*Looks.* The man held up swipes at the hands on him; the one who just punched has his arms out.

**Not done:**
- Computer-versus-computer jams. Adding them changes the balance of every pass play, and needs its own
  tuning pass.
- A flag for contact past 5 yards. Out there the click does nothing.

**Tested** (`jam.test.ts`):
- a human corner's jam holds a receiver under the speed cap, and there's no jam past 5 yards;
- press 95 wins more jams than press 30 over 14 seeds;
- a human receiver's shove holds up a corner, and the corner answers with a jam.

## D62: Cleaner, smoother, easier on the eyes (user request)

**The request:** "improve the graphics to make it look cleaner, smoother and easier on the eyes." I picked
the changes that help most for little cost on a phone:
- **Soft shadows under every player.** A disc that fades out to the rim through per-vertex alpha. It
  stretches along the body when he's down and fades as he leaves the ground. 1 draw call for all 22, and
  the players now stand on the grass instead of floating over it. (A canvas-gradient texture came out
  fully transparent here; I didn't find out why, and vertex alpha avoids textures entirely.)
- **A double-resolution field on computers:** 38.4 px/yd, used when the GPU allows 8192-px textures (or
  with Sharp graphics on a phone). Yard numbers and end-zone words were blocky up close. Phones keep
  19.2 px/yd to save memory. The grass speckle is a little fainter.
- **A calmer crowd.** A 20% wash of the seat color over the crowd tiles takes the edge off the confetti
  of shirt colors at a distance. Anisotropic filtering goes from 4 to 8.
- **Gentler camera.** Head bob is 0.035 → 0.022 yd. The sprint widening of the view is 7° → 5° at most.

**Rejected:**
- **Real-time shadow maps:** a shadow pass doubles the draw calls, which is too heavy for the phone
  target.
- **Post-processing (bloom, SSAO):** the same cost problem, and it can look muddy on small screens.

## D63: First person only (user request)

**The request:** "Disable third person mode, this game is meant to be played in first person."

**Removed:**
- the camera key (T) and its entry in the key settings;
- the "Camera: first / third person" pause-menu buttons (game and free play);
- the "Start in third person" setting;
- the third-person branch of the camera rig.

The camera is always the player's eyes now, and his own body is always hidden. Dev cameras (`?cam=side`,
`top`, `wide`, `stands`, `follow`) stay, because they only work with `dev=1` and are needed to check
the field and stadiums.

**Saved settings:** an old saved `thirdPerson` value or `camera` key is ignored. I didn't add a
migration, because nothing reads either one.

## D64: Real jersey numbers, heights and weights (user request)

**The request:** "Double check that all player numbers are accurate to real life. Higgins is not 81 (he
wears 5), and Geseki is not 87 (he wears 88)."

**What was wrong:** no player had his real number. E-Football-Two's rosters carry no numbers, so every
team wore the same slot numbers (QB 12, WR1 11, WR2 81, TE 87, …).

**What I did:**
- `scripts/port-numbers.py` reads ESPN's public roster JSON
  (`site.api.espn.com/apis/site/v2/sports/football/nfl/teams/<abbr>/roster`, 2026 season). It writes
  `sim/src/teams/rosterInfo.ts`: team → name → [number, height in inches, weight in lb].
- 962 of the 1,024 named players were on their own team's roster.
- For about 40 players who have since moved teams, I wrote the number they wore with the game's team
  into the script by hand (for example Aaron Rodgers 8 for Pittsburgh, DeForest Buckner 99 for
  Indianapolis).
- Otherwise a player takes the number he wears on his new team.
- 17 players (rookies, or players I couldn't place) have no known number. They, and the generic
  backups, get a free number in the NFL's range for their position.
- No two teammates share a number.
- Checked: Higgins 5, Gesicki 88, Chase 1, Burrow 9.

**Real heights and weights came with the numbers, so they're in too.** The game already used them for
body size (render), eye height, catch reach and mass in contact, but every NFL player had the position
default. Mass moves a few percent in collisions. The test suite didn't move.

**Rejected:**
- **Numbers from memory:** too many (1,024) to trust.
- **Editing the generated nfl.ts:** it is regenerated from E-Football-Two. A separate generated table
  keeps the two sources apart.

## D65: No helmet stripe (user request)

**The request:** "Remove the mohawk from the helmets."

**What I did:** removed the trim-colored ridge over the top of every helmet. Helmets are one solid color
for now, and it's one draw call fewer. Real helmet designs (stripes where a team really has them, shells,
masks) come with the uniforms work, from the user's reference images.

## D66: The offense is always in its stance (user request; replaces D60's "loose" offense)

**The request:** the OL, TE, RB and WR should always be in their ready stance, even before everyone is
ready. Better still, wait 1–3 s, then each player gets into his stance on his own.

**What I did:**
- Every offensive player but the QB gets a personal "down" time between 1 and 3 s into the presnap,
  from a per-player trait, so they drop one by one.
- Before that he does the short walk-up routine:
  - linemen: hands on knees, a look down the line, now and then a point at a linebacker;
  - the center: the Mike point;
  - receivers: a check with the official;
  - backs: standing behind the QB.
- After that he holds his stance (3-point, 2-point or hands on knees, as in D41) until the snap, even
  when a computer snap waits 6–14 s on a human defense.
- Set receivers and backs keep only a tiny head movement.

**The QB keeps D60's waiting routine** (surveying, pointing, signals, a clap). The QB is the one player
who really does move around before the snap, and it keeps a long wait from looking frozen.

**Rejected:** timing the 1–3 s from when each player reaches his spot. Most players arrive at about the
same moment the presnap starts, and anyone who arrives late goes straight into his stance, which reads
fine.

## D67: Defenders can sprint before the snap (user request)

**The request:** "On defense you should be able to sprint pre snap."

**What I did:**
- Holding sprint before the snap now gives a full sprint (rating speed, tired legs slower). Without it,
  the old 3.2 yd/s walk is unchanged.
- A presnap sprint drains stamina like any sprint. Standing or walking recovers it as before.
- The rule against entering the neutral zone still holds, including the stopping-distance check (D46).
  The faster you come at the line, the earlier you must stop asking to go forward.
- Phones get a SPRINT button before the snap when you're on defense (scrimmage downs only).

**Test:** run2-controls: a walk stays under 3.4 yd/s; a sprint goes over 5.5 yd/s and costs stamina.

## D68: After the whistle, players coast, walk and huddle (user request)

**The request:** "Players just stand awkwardly when a play is over they should still be moving and
decelerating or walking."

**What I did:**
1. **Coast:** at the whistle, a computer player eases off the way a human who lets go of the stick does
   (4–6 yd/s², by acceleration). A runner at full speed rolls on 5–8 yards instead of planting.
2. **Walk:** once he's down to walking pace, and after his own short delay (0.5–1.6 s), he walks
   (1.3–1.9 yd/s, his own pace) to his huddle:
   - the offense, about 7 yd behind the new spot;
   - the defense, about 6 yd off the ball on its side.
   He slows as he arrives.
3. **Huddle:** each unit stands in a ring, facing in. Some put their hands on their hips, some on their
   knees, some stand loose, with a little breathing sway.

Players still down from a tackle stay down until they get up (D57/D60), then walk. The human isn't
moved. Phones no longer show DIVE, BLOCK or JUMP between plays.

**What you see:** the 2.6 s dead ball, plus however long the human takes to call a play. The huddle
itself is mostly behind the play-call menu. When the computer calls the play, the line-up follows the
dead ball at once, as before.

**Test:** afterplay.test.ts:
- 0.3 s after the whistle, fast players have shed no more than a coast would;
- 2 s on, at least 6 players are still moving;
- while the human calls a play, more than 70% stand within 1.5 yd of their huddle spots.

The tackle-down test now measures the tackler's gap only while both are down, because now he walks off
once he's up.

**Rejected:** helping teammates up, or handing the ball to an official. Both are nice, but they need
new animations for a 2.6 s window. They're left for the tackle-animation work.

## D69: Receiver icons show the key that throws to them (user request)

**The request:** "The indicators above the WR heads should be the keybind they are on not necessarily
1-5… Obviously this only applies to computer."

**What I did:**
- On a computer, each target's yellow icon shows the first key bound to its pass slot (Settings →
  Passing), shortened to fit:
  - Q, 7;
  - LMB, RMB, MMB for the mouse buttons; M4 for mouse button 4;
  - N4 for numpad 4;
  - Shift, Ctrl, Space, F1.
- Text shrinks for 2–5 characters.
- If a slot has no key (the computer default, where click-to-throw is the main way to pass), it shows the
  slot number as before.
- On a phone the icons keep 1–5, because those match the on-screen buttons.
- The icon textures are rebuilt only when the bindings change.

**Checked:** sideline screenshot with Q, Mouse4, Numpad4 and 7 bound shows "Q", "M4", "N4" and "7" over
the four receivers.

## D70: Numbered throws lead the receiver into a catch in stride; accuracy matters less when you aim (user request)

**The request:** "When using numbered throwing the ball never leads the reciever… it should lead them
(obviously based on the accuracy stat of the QB…). The accuracy stat should matter much less when using
real throwing."

**What was actually wrong:** the throw was already aimed at a lead point. I measured it: the receiver is
at the planned spot at the planned time. Deep balls that seemed short were defenders' tips. The
problem was the catch:
- on a ball he could reach early, the receiver sprinted to where it would come down and waited, slowing
  from 8.3 to about 5 yd/s;
- so every completion looked like a ball thrown behind him.

**What I did:**
- **Catch in stride:** on an on-time ball the receiver paces himself so that he and the ball arrive
  together (speed = distance / ball's time left, up to his top speed). In the last instant he runs on
  through. Throws he can't reach on time are unchanged (come back, lay out).
- **Numbered throws miss the lead by the passer's accuracy:**
  - the lead point shifts along his run by gauss × (1 − accuracy/99) × 5 yd;
  - it's biased slightly behind him (−0.3 sd), so worse passers make receivers reach back more often
    than they overthrow;
  - a 95 passer is within ~0.2 yd; a 70 passer misses by 1.5 yd typically.
  - This is on top of the existing yaw/pitch error. It is the cost of letting the game aim.
- **Aimed (free-aim) throws:** the accuracy part of the throw error drops from 0.15 to 0.045 rad
  (best to worst passer), so your aim decides it. Pressure and throwing on the run count in full.

**League effect** (4 seeds × 150 computer plays, before → after):
- completion 63.8% → 67.1%;
- yards per attempt 6.85 → 7.75;
- interceptions 13 → 7 in about 345 attempts.

Catching in stride means more yards after the catch and fewer jumped routes. That's inside NFL norms
(NUMBERS.md: ~65%, 7.0 Y/A, ~2.3% INT), slightly on the pass-friendly side. Something to watch.

**Tests:** lead-throws.test.ts:
- the lead error is under 0.3 yd at 95 accuracy and over 1.2 yd at 70;
- an aimed throw's accuracy spread is under 40% of a numbered one's;
- on four verticals, numbered throws are caught, most of them with the receiver still above 90% of his
  speed the tick before the catch.

## D71: Intentional grounding only when it is grounding (user request)

**The request:** "Fix intentional grounding half the time it isn't intentional grounding. Be generous
with how far a reciever can be to be considered 'in the area'."

**What was wrong:**
- Only the computer QB's throw-away was ever checked.
- From inside the tackle box it was a 60% coin flip, ignoring receivers and pressure.
- Human throws were never checked.

**What I did:** the call is now made where the pass comes down, for every incomplete forward pass,
human or computer, following the NFL rule (NFL-RULES.md). It's grounding only if all of these hold:
- **Untouched:** a tipped or batted ball is never grounding.
- **He was getting rid of it to dodge a sack:** at the release, a free rusher was within 3 yd or 0.8 s
  of him.
- **In the tackle box** (between where the tackles lined up, ±4.6 yd from the ball), **or short of the
  line**. Outside the box, a ball that reaches the line is legal.
- **No eligible receiver in the area,** generously: any WR/TE/RB/FB within **10 yd** of where it came
  down, counting either where he is then or where he was when it was thrown.
- The foul spot is where the passer threw from (10 yd or the spot, loss of down; unchanged).

**The computer QB throws it away like a real one:** out of bounds over the head of the receiver working
nearest a sideline, level with him or a little past. That's legal, because he's in the area. The flight
time grows with the distance; it used to be a fixed 0.9 s fastball.

**Effect** (6 computer games, about 600 plays): 28 → 23 throw-aways, **15 → 2 grounding calls**. The NFL
calls it on about 0.1% of plays.

**Test:** grounding.test.ts:
- flagged: pressured, in the box, nobody within 10 yd;
- not flagged: a receiver within 10 yd; no pressure; outside the box with the ball past the line.

**Not done:** grounding from the passer's own end zone should be a safety. The penalty walk-off
doesn't do that yet (it's rare).

## D72: Defenders react to a QB scramble (user request)

**The request:** "AI defenders don't react to the QB scrambling out of the pocket, they should react."

**What was wrong:** a defender only reacted once the QB crossed the line. Until then, zone defenders
kept their landmarks 11–13 yd away, and a QB who got outside ran for about 12 yd.

**What I did:** `scrambling()` is true when the QB still has the ball 0.8 s after the snap and either:
- is outside the tackle box (> 5.2 yd from the ball) on the move; or
- is stepping up hard near the line.

Each defender sees it after his own reaction time (×1.5 for eyes on a man). Then:
- **Underneath zones** squeeze toward the QB's side (40% of the way) and hold at 4–8 yd, between him and
  the receivers there. A throw can still come, so they don't charge the line.
- **Deep zones** shade toward his side (35%) and stay over the top for the scramble-drill throw.
- **Man defenders** stay on their men; receivers keep working in a scramble drill.
- **Anyone** attacks the QB when he's at the line and heading up within 10 yd of him, or when he's within
  3.5 yd.
- Rushers already chased the QB with contain. The spy is unchanged.
- Once he crosses the line, everyone pursues, as before.

**Effect:**
- Scripted roll-out-and-run against Cover 3: the nearest zone defender when he reaches the line is
  ~6–7 yd away (was 11–13); the gain is 4.5–7.5 yd (was ~12).
- The NFL's QB scramble average is around 7 yd, so a good juke still gets more.
- Computer games (600 plays): sack rate 5.8% → 4.6% and yards per attempt 7.75 → 8.08 (this run
  also includes D71). That's partly noise and partly defenders leaving coverage to chase.

**First tuning rejected:** zones coming up to 3–6 yd and attacking 1.5 yd before the line held
escapes to 2–3 yd. Too stingy, and it ignores that a throw can still come.

**Test:** scramble.test.ts (the roll-out scenario: nearest zone defender at the line < 9 yd, average
gain < 9 yd).

## D73: The ball-carrier arrow sells the play-action fake (user request)

**The request:** "On play action plays the arrow should go onto the RB until it is back on the QB to
trick the defense. This means run plays should also have the arrow to make it look real."

**What I did:**
- **The marker** (arrow or glow over the ball carrier): on play action, when the tailback meshes with
  the QB (within 1.5 yd, in the first 1.3 s), it jumps to the back for 0.7 s, exactly as it does at a
  real handoff, and then returns to the QB.
- Runs already move the marker to the back at the handoff, so for the first beat a run and a PA look
  the same to a defender.
- A human QB doesn't get the fake marker, because he knows where the ball is.
- In dev mode, the id of the marked player is exposed as `window.__markerId` for the screenshot
  scripts.
- **The fake itself was broken:**
  - The QB's fake ended at 0.55 s, but the tailback (6 yd deep in the I) gets there at about 0.9 s,
    so the QB faked to nobody and dropped.
  - Now the QB holds the fake until the back arrives (at most 0.95 s), then drops.
  - The fake hand-off animation (QB reaching into the back's belly, the back's pocket) was only for a
    back whose role is "runner"; on PA the tailback is a blocker. It now plays on PA too.
- **More play action:** E-Football-Two's PA plays (PA Crossers, Boot, Shift Boot) were filed as plain
  passes. They're now play action (the fake, the marker, and linebackers biting on the run look).

**Balance** (PA Shot forced, 180 plays):
- Before: 16.4 yards per attempt, 21 air yards at the catch. There was no fake, so it was a free deep
  shot.
- Fake to 0.95 s: 11.4 yards per attempt, 3.9% sacks, 13 air yards.
- Rejected: a fake to 1.15 s gave 12% sacks.

**Test:** pa-fake.test.ts: on PA Shot the tailback meshes with the QB, who still has the ball, on more
than 85% of plays. The marker itself was checked in the browser (dev log: "RB #32 at 1.08 s", then
"QB #7 at 2.03 s"; screenshots).

## D74: The QB keeps a back or tight end in to block (user request)

**The request:** "As QB, you should be able to tell your RB or TE to block by double tapping their
number."

**What I did:**
- **Before the snap,** a double-tap of a pass slot's key (the window is the double-tap setting already
  used for the hard count and spins) toggles that receiver between his route and "stay in and block".
  On a phone the slot numbers show next to HIKE before the snap, laid out in their own block so they
  don't cover HIKE or the power meter.
- **Only running backs, fullbacks and tight ends,** and only on pass and play-action calls (on a run
  or a screen everyone already has a job). Double-tapping a wide receiver does nothing.
- **Double-tap again** to send him back out: his route is saved and put back exactly as it was.
- A kept-in man pass-protects like any blocking back. His icon turns into a grey "BLK" badge, and a
  message says "#88 Gesicki: stay in and block" (or "run your route").
- A man defender whose man stays in already turns into a "green dog" and rushes (the existing
  coverage rule), so keeping a man in buys a blocker but also brings a rusher.
- **Before the snap only.** After the snap a single tap of a number throws the ball. Waiting to see
  whether a second tap is coming would delay every throw, so I rejected that.

**Rejected:** a separate "block" button per receiver (too many buttons on a phone), and holding the
number key (it clashes with holding a pass key to aim).

**Test:** keep-in.test.ts. A kept-in tight end becomes a pass protector and stays behind the line
after the snap. Toggling again restores his route. A wide receiver can't be kept in. Browser
screenshots (desktop and phone) show the BLK badge over the tight end and the message.

## D75: A receiver calls for the ball (user request)

**The request:** a receiver clicks to call for the ball. The QB answers 50%, 75% or 95% of the time
depending on how open he is, with at least 0.75 s between calls. The click must be told apart from a
jam by context.

**What I did:**
- **What the click means, in order:**
  1. The ball is in the air: hands (catch).
  2. A man in front of you at the line (or you're held up): jam, shove or rip (D61).
  3. You're running a route on a pass or play-action call, before the throw, with a computer QB
     behind the line holding the ball: **call for the ball**.
  4. Otherwise: block.
  The phone's action button says which it will be (CALL, JAM, RIP, BLOCK, HANDS), and so does the
  desktop hint ("Click: call for the ball, then catch").
- **How open:** the QB's own throw-window measure (D59): how much later the nearest defender reaches
  the catch point than the ball does. 0.25 s or more is wide open (95%), −0.25 s or more is open
  (75%), and anything tighter is covered (50%). A receiver out of the QB's range, or one the throw
  would lead out of bounds, isn't answered.
- **The answer** is rolled once, at the call, and a message says what happened: "#9 Burrow: coming
  your way" or "#9 Burrow looks elsewhere".
  - An answered call stands for 0.75 s from the moment the QB is free to throw (0.6 s after the
    snap, or 1.0 s after a play-action fake). In that time, the QB throws to you, bullet or lob,
    whichever has the better window.
  - The throw goes through the normal accuracy and lead (D70), so a covered call can still be
    picked off. That's the risk of calling for it in traffic.
- **0.75 s between calls.** A click inside that window does nothing (it doesn't turn into a block).

**Rejected:**
- Rolling again on every tick while the call stands (it would make the odds meaningless).
- Answering with the QB's normal read value (the user asked for fixed odds by openness).

**Measured** (sim, Four Verts, human WR sprinting straight down the field, 30 plays):
- Without a call, he was thrown to 0 times out of 30.
- With a call at 1.1 s, all 30 calls were valid. 18 were answered (60%, so mostly the "covered"
  and "open" tiers), and all 18 answered calls were thrown to him.

**Test:** call-ball.test.ts covers the call vs no call, the 0.75 s spacing, and the tier odds.
- Browser check (CIN, human WR, Ja'Marr Chase): on desktop and on a phone, the call was answered and
  the ball thrown to him.
- The phone screenshots show CALL on the action button before the throw and HANDS after it.

## D76: A linebacker or DB clicks to fight through a block (user request)

**The request:** "When playing as a DB you should be able to click to fight through a block" (a
chance, not a guarantee).

**What was wrong:** a human defender in a block already had moves: click for power, Z/C to swim,
double-tap to spin. But those are a lineman's moves.
- Power was the defender's strength against the blocker's.
- Swim used the pass-rush rating.

A corner (strength 46, pass rush 34) almost never won either one, so clicking looked like it did
nothing. For a linebacker against a center, clicking actually kept him in the block longer (1.13 s
against 0.61 s without clicking), because a failed bull rush holds him in place.

**What I did:**
- For anyone who isn't a defensive lineman, the click is now **fight through the block**. The chance
  per click is 0.40 + (his fight skill − the blocker's skill) / 120, plus a little more the longer the
  block has lasted, clamped to 8–80%.
  - Fight skill = 35% strength + 30% agility + 15% press (hands) + 20% tackling (getting off blocks).
  - One try every 0.75 s.
- When it works he slips off to one side, can't be picked up again for 0.7 s, and a message says "Off
  the block!".
- Linemen keep power, swim and spin. They also get a message when a move wins.
- The phone button says FIGHT for linebackers and DBs (POWER for linemen), and the desktop hint says
  "Click: fight through the block".

**Measured:**
- Unit test, corner against a receiver's block on a pass play, 200 trials: 3.1 s to get off without
  clicking, 1.6 s clicking. Against a guard: 3.5 s without, 2.7 s clicking.
- Full games, run plays, 144 plays each:
  - A clicking corner's blocks average 0.30 s, against 0.52 s without clicking.
  - A linebacker's average 0.41 s, against 0.61 s (it was 1.13 s with the old power click).

**Test:** db-fight.test.ts.

## D77: Zone discipline and alignment (user request)

**The request:** no crossing zones; no defender lined up across the field from his zone; and "if there
are three players on the left side of the field there shouldn't be one guy on an island even if it is
zone".

**What was wrong:**
- Zones belonged to roles, not to where the player stood. In Cover 3 the strong safety always took the
  right curl/flat and the Will the left one. So when the strength was to the left, the safety (lined up
  left) ran across the field to the right and the Will crossed the other way.
- Measured over about 14,000 setups (every pass play against every call, three ball spots, both
  mirror images): 5,908 underneath defenders started across the ball and more than 14 yd from their
  zone.
- Slot receivers often had nobody near them before the snap: 14.3% of split receivers had no defender
  within 4 yd.

**What I did** (research in SCHEMES.md §5a):
1. **Zones are handed out left to right** within the deep players and within the underneath players,
   so nobody crosses the formation. Crossings went from 5,908 to 19; the 19 are Mid Blitz's single
   middle linebacker taking its only hook zone.
2. **Against an unbalanced set, the hook zones shift toward the strength**, 3 yd per extra receiver
   (at most 7). A lone deep-middle safety shades 1.5 yd per extra receiver (at most 3).
   - Flat zones stay home. Shifting them too (tried first) dragged the weak-side Cover 2 corner
     inside, and big plays went up 50%.
3. **Before the snap, every split receiver gets a defender over him.**
   - A non-corner man defender lines up on his man, 5 yd off. Only a nickel corner on a press call
     presses.
     - Pressing every slot was tried first and rejected: jammed slots couldn't get open, and Cover 1
       sacks went from 6% to 15%.
   - For slot receivers nobody is over, the nearest underneath zone defender from that side lines up
     at the apex, about two-thirds of the way from the edge of the box to the slot.
   - Receivers with nobody within 4 yd went from 14.3% to 3.4%.

**Trips:**
- Looks with fewer than four coverage players to the trips side went from 63% to 39%.
- What's left is man coverage (three men on three with the free safety over the top) and blitzes
  (the hot read), which is what those calls are.

**Balance** (8 seeds × 200 plays, normal mix of calls):
- Runs: 3.27 → 3.66 yd per carry (closer to the NFL's ~4.3). Linebackers who used to run across the
  formation were accidentally in the way of runs.
- Passing barely changed: 7.98 → 8.02 yd per attempt, 64.9 → 66.3% completions, sacks 6.0 → 6.1%.

**Rejected:**
- A full "lock the backside corner in man" check against 3×1. It's real, but it's a coverage change,
  not alignment, and would need new matching logic. It's a possible follow-up.

**Test:** zone-fit.test.ts checks crossings (under 0.5%), receivers with nobody over them (under 5%),
and that deep zones are handed out in order. The browser screenshots are listed below.

## D78: End-of-quarter and halftime screens (user request)

**The request:** end-of-quarter and halftime screens, as in E-Football-Two.

**E-Football-Two** shows a full-screen "END OF Q#" for 5 s. Halftime also shows each team's top three
performers, and in a solo game it waits for a tap.

**What I did:**
- **In the game logic:** when a period ends, a break starts (`periodBreak`) and the game waits in the
  dead ball. Play clocks and snaps hold, and players keep walking off and catching their breath (D68).
  - End of the 1st or 3rd quarter: 5 s.
  - Halftime: up to 30 s. A click or tap (or the Ready/hike key) skips it once it's been up 1.5 s, so
    a stray click from the last play doesn't skip it.
  - Start of overtime: 5 s.
- **On screen:**
  - A quarter break is a big "END OF Q1" with the score, over a dimmed field. It doesn't block input.
  - Halftime is a solid screen: "HALFTIME", the score, each team's top three leaders (the final
    screen's list), your own stat line, and "Click/Tap to continue · second half in Ns".

**Rejected:** a halftime that waits forever for a tap, as E-Football-Two's solo game does. Here a
computer-only game (and a player who walked away) should go on by itself, so it times out after 30 s.

**Test:** period-break.test.ts checks:
- a quarter break holds the game about 5 s with no snap;
- a halftime click before 1.5 s does nothing, and after it skips;
- halftime ends on its own at 30 s.

## D79: Ready runs the clock; the computer coaches manage the clock (user request)

**The request:**
- "If a play is sped up, either on offense or defense by clicking ready, the clock should accelerate
  to when the ball would have been snapped."
- "AI coaches should also understand when to chew clock and when to be in hurry up", call timeouts
  sensibly, and kick end-of-half field goals (researched: NFL-RULES.md §6a).

**The scoreboard clock:**
- Between plays the game takes its runoff off the clock at the whistle (D17: 14 s, the huddle plus the
  play clock), so the scoreboard used to jump.
- Now the scoreboard (`clockShow`) runs down to that value in real time between plays. When you press
  Ready it runs there in the moment before the snap. So waiting or pressing Ready costs the same game
  time; Ready only gets you there sooner.
- A timeout between plays now stops the clock where the scoreboard shows it, and the part of the
  runoff that hadn't run yet comes back. (Before, the whole runoff came back.)

**The computer coaches** (`clockplan.ts`):
- **Hurry or milk:**
  - Behind in the 4th quarter with ≤ 5:00 (real time, scaled to the quarter length): hurry-up,
    0.45 × runoff. The same with ≤ 10:00 when down two scores or more.
  - A drive before the half (≤ 2:00, past his own 35): hurry-up.
  - Ahead in the 4th with ≤ 6:00: milk the clock, 1.35 × runoff (most of the play clock).
- **Kneel-downs:** a new "Victory (Kneel)" play. The QB takes the snap and goes down at once.
  - A coach kneels when (4 − down − the defense's timeouts) milked runoffs cover what's left. That's
    the 2:00 / 1:20 / 0:40 rule for 0 / 1 / 2 timeouts, scaled.
  - At the end of the 2nd quarter he also kneels from his own side of the field.
  - A human QB can call it from "All plays"; the coach never picks it otherwise.
- **End-of-half field goals:** in range (≤ 52 yd) with ≤ 10 s left, the field goal unit comes on
  whatever the down.
  - At the end of the game this happens only when tied or down 3 or less.
  - A human who calls his own plays is asked ("kick now / one more play").
  - When the runoff would run out the half on a team in range, it calls a timeout or, with none left,
    the field goal unit hurries on with 3 s left.
- **Timeouts** after in-bounds plays late in a half:
  - in the 4th quarter, a trailing offense calls them;
  - so does a defense behind by one score (≤ 8), unless the offense can already kneel it out;
  - in the 2nd quarter, an offense driving past midfield calls them.

**Measured** (24 computer games, 5-minute quarters):
- About one kneel-down per game, at the end (there were none before).
- 2 end-of-half field goals set up in Q2.
- Timeouts: 1.5 per game in Q2 and 2.75 in Q4 (before: 1.8 and 2.9).
- 107 plays per game (109 before); points unchanged within noise.

**Rejected:**
- Spiking the ball (the hurry-up runoff stands in for it).
- Running the game clock in real time between plays. The runoff model (D17) keeps the number of plays
  per game right with short quarters; the scoreboard now shows it as running.

**Tests:**
- clockplan.test.ts covers the decision rules.
- clock-flow.test.ts covers the scoreboard running about 1 s per s between plays, Ready catching it
  up before the snap, a kneel-down late with the defense out of timeouts, and the field goal unit with
  6 s left.

## D80: Tackles look different by angle, speed and help; gang tackles stand the runner up

**The user asked for:** varied tackle animations, chosen by the angle and speed of the hit, and gang
tackles.

**What the sim decides** (`tackleLook` in live.ts; the renderer only draws it):

| Look | When | How it's drawn |
|------|------|----------------|
| held (gang tackle) | A second defender is closing within 3.2 yd, the runner is under 7.5 yd/s, the hit isn't from behind and isn't a dive | Runner stood up for 0.55 s, leaning back with both arms round the ball; tacklers drive in with arms wrapped; then the pile (up to 3 more) goes down together |
| trip | A diving tackler from the side or behind | Pitches forward over the tackler fast (0.32 s), arms out ahead |
| big | Square hit with impact over 10 (mass × closing speed) | Knocked onto his back fast (0.36 s), feet off the turf first, arms flung wide |
| side | Hit from the side at 5.5 yd/s or more | Goes over sideways, away from the tackler, ending half on his side |
| spin | Hit from the side under 5.5 yd/s | Twisted round as he falls (about 110°) |
| fall | Everything else | The D57 fall: forward, or back if stopped square |

- The player records which side he was hit from (`downSide`), so side and spin falls go away from the
  tackler.
- **The look never changes the spot.** An earlier version cut the slide in gang tackles to 40% (less
  ground after contact). That dropped yards per carry from 3.59 to 3.04 and pass yards per play from
  7.87 to 5.59 in a 600-play lab, which is too big a balance change to hide inside an animation. With
  the spot untouched, the lab matches the baseline exactly (3.59 / 7.87).

**Measured** (4 computer games, 532 tackles):
- fall 27%, side 27%, held 19%, big 13%, trip 11%, spin 3%.
- A gang tackle puts 2.4 defenders on the ground on average.

**Rejected:**
- Choosing the look at random. It would ignore the hit.
- A physics ragdoll. It costs too much on a phone, and the timed poses already read well.
- Making gang tackles shorten the run. Possible later, as its own balance change.

**Tests:** tackle-look.test.ts covers:
- the rule table;
- in real games, every look but spin appears in at least 4% of tackles;
- fall is under half of tackles;
- gang tackles put 2 or more defenders down.

## D81: The player builder is rebuilt; overall is the budget (95 maximum); the body sets each rating's ceiling

**The user asked for:**
- "Drastically improve the UI of the character creator."
- Height and weight "increase or decrease cap your speed, strength and other stats".
- A min and max height and weight per position, based on research.
- "The max for a player builder is a 95 ovr so set the max stats accordingly and per position".

**What was built:**
- **The budget is the overall.** The 170-point budget is gone, and the overall (95 at most) is the
  budget instead. The ratings that matter most at the position weigh most in overall, so they cost the
  most to raise.
- **Ceilings per position.** Each rating's ceiling at median size is in `POS_CAP`. Maxing every rating
  at median size comes to 96–97 overall, so every build gives up something.
- **The body moves the ceilings** (`SIZE_EFFECT`, per inch and per pound from the median):
  - weight costs speed (−1.5 per 10 lb, from the combine fit), acceleration, agility and stamina;
  - weight buys strength, run power, blocking, tackling, press and pass rush;
  - height buys stride (speed), blocking, press and pass-rush reach, and costs agility.
  - Changing the body pulls any rating above its new ceiling down to it.
- **Body limits.** Height and weight are limited to the 2026 roster min–max for the position. The
  typical p5–p95 band is shaded on the slider.
- **Mass is the chosen weight.** It feeds every collision, and height still sets reach and eye height.
- **Archetypes.** Three per position. Each sets a body and fills the ratings in its order up to 95.

**Rejected:**
- Keeping the points budget. With it, 95 was unreachable: the old budget topped out in the 80s.
- Letting weight change the ratings directly after spending (the old +strength and −speed). Caps
  are clearer, and they match "cap your stats".

**Tests:** custom.test.ts covers:
- the 95 limit binds at every position;
- weight trades speed for strength;
- height trades agility for reach;
- getting heavier lowers speed to its new ceiling;
- body limits;
- every archetype builds a legal 95;
- a tampered save is made legal in the game.

## D82: Online play: an authoritative server, rooms with codes, up to 3 humans a team

The user asked for multiplayer before the rest of the queue. The rules saved in ROADMAP M7 (3 humans a
team at most; head-to-head humans always manned up; the computer QB looks for that matchup) are built in.

**What was built:**
- **The sim takes any number of humans.** `s.human` became `s.humans` (one `HumanSetup` per seat, each
  with `seat`, `name` and the `pid` of the player he controls). Each player has a `seat` (−1 for the
  computer). `viewHuman(s)` and `s.viewSeat` say whose eyes the screen uses; `syncHumanIds` keeps pids
  current through substitutions and kicks. Offline is the one-human case of the same code.
- **Line-up.** Each human gets the first starter at his position (WR: X, Z, slot; LB: Mike, Will, Sam;
  and so on). Who calls is the offline rule: a human QB calls the offense and a human LB the defense,
  at most one of each per team; otherwise the coach calls. On kicks one human per team plays.
- **Head-to-head (the user's rule).** `humanMatchups` runs after the line-up: a human CB, S or LB across
  from a human WR, TE, RB or FB (per `H2H`) is put in man on him whatever the call; the defender who had
  that man takes the human's old job and spot. The computer QB's target value has `HUMAN_EDGE`: ×1.15
  for any human receiver and ×1.6 for one covered by a human.
- **Ready.** The snap countdown starts when every human on the field except a human QB has pressed Ready
  (`s.readyIds`). A human QB snaps when he likes; the old pre-snap time limit still applies.
- **Calls.** `awaitingCall` can be `'both'`: both callers choose at once, each sees only his side, and
  the huddle ends when both have called (or the play clock runs out and the coach calls the rest).
- **Room** (`sim/src/net/room.ts`, no networking, fully tested): the lobby (4-letter code, host, seats,
  teams, positions limited per team, quarter length, created players), start, a queue of numbered inputs
  per seat (one used per tick, extra one-shot presses merged rather than lost), commands (call, decision,
  timeout) checked against the seat, and snapshots.
- **Snapshots** (`sim/src/net/delta.ts`): a full state when a client joins, then only what changed
  (`diff`/`applyPatch`), numbers rounded to 3 decimals, and only the AI fields the screen uses. About
  30 snapshots a second at about 18 KB/s of JSON before compression (measured with net-smoke.mjs).
- **Server** (`server/`, `npm run server`, port 3001 or `PORT`): Socket.io, every room stepped at
  60 Hz, snapshots every second tick. Empty rooms close after 2 minutes.
- **Client:** "Play Online" on the main menu → name → create a room or join with its code → the lobby
  (the host picks the two NFL teams and the quarter length; everyone picks positions and a team, and
  may use his created player) → Start. `NetRunner` draws snapshots interpolated, predicts your own
  player with the server's movement code, and replays inputs the server hasn't used yet (errors fade
  over a few frames; over 2.5 yards it snaps). The pause button becomes a menu: the game doesn't stop
  online.
- **Leaving.** A seat that disconnects is played by the computer. The browser keeps a seat token, and
  reopening the page rejoins the same seat.
- **Server address:** `?server=` in the page address, else `VITE_SERVER_URL` at build time, else the
  page's host on port 3001.

**Rejected:**
- **Peer-to-peer or lockstep.** Lockstep makes everyone wait for the slowest connection and breaks on
  any divergence; peer-to-peer needs one player to be the host. E-Football-Two already learned to use
  an authoritative server.
- **Sending whole states 30 times a second.** About 91 KB each: far too much for a phone.
- **Predicting everything** (the ball, other players). Interpolation is enough for them and can't be
  wrong; only your own movement needs to feel instant.
- **Pausing online.** One person can't stop everyone else's game.

**Bugs found by the two-browser check:**
- The server ran commands only when the client asked for an answer (`cb?.(room.command(...))` skips the
  call when `cb` is missing). Play calls from the cards were dropped and the play clock called for the
  human. Fixed: the command runs first.
- On phones the touch layer covered the Ready button (same z-index, later in the page), so a tap
  missed it. This affected offline phone play too. Fixed: the Ready button is above the touch layer.

**Not built:** hosting. Vercel serves only the static client; the server needs a Node host that keeps
WebSockets open (Render, Railway, Fly, Heroku). Deploying is the user's call.

## D83: The server is ready for Heroku eco, kept awake by pings from open games

The user: "The server should be running on heroku eco mode (need pings every 10 min to keep the server
on)".

**What was built:**
- `Procfile` (`web: npm run server`); the server already listens on `PORT`.
- A root `heroku-postbuild` that skips the client build (Vercel builds the client).
- `.slugignore` for the photos, docs and scripts.
- `/ping` answers `pong`, uncached.
- **Keep-awake, the E-Football-Two way.** `connect()` starts pinging: once at once, which also starts
  waking a sleeping dyno, then every 10 minutes. `disconnect()` stops it. The socket lives from the
  online lobby through the game, so any open lobby or game keeps the server up, and nothing else does.
- The lobby says "Waking the server…" for the first 45 s of failed connection attempts, instead of "Is
  it running?".

**Rejected:**
- **The server pinging its own URL** (or an outside pinger) around the clock. Eco hours are one monthly
  pool (1000 hours) shared by all the account's eco apps, and E-Football-Two's server already draws on
  it. Two always-on dynos (about 1460 hours) would run it dry. A sleeping server costs only a wake-up of
  up to 30 s for the first player.
- **Deploying it.** CLAUDE.md says never deploy. The README lists the commands for the user, and the
  user must also set `VITE_SERVER_URL` on Vercel.

**Checked:**
- curl `/ping` answers.
- The two-browser online check: each browser sent its ping on going online, and 10 plays ran.
- Phone shot of the waking message with no server.
- Not tried on Heroku itself.

## D84: Real uniform sets for all 32 teams, picked before the game

The user asked for uniforms from their reference images, with the jerseys picked before the game.

**What was built:**
- **The data** (`sim/src/teams/uniforms.ts`): 136 sets, 3–6 per team, read by eye from the uniform
  sheets in `Stadium Photos/`. The Chiefs' sheet is an SVG, rendered first. Each set has:
  - helmet, facemask, jersey, numbers, sleeve stripe, pants, pants stripe and socks;
  - colors only: no logos, helmet decals or tiger stripes. *(Superseded by D103: the user allows real logos anywhere.)*
- **Drawing.** Facemask, socks and numbers come from the set. There are two new instanced parts: a
  sleeve band above the elbow, and a stripe down each side of the pants (lathe strips on the thigh).
  That adds 2 draw calls.
- **Defaults** (`pickUniforms`):
  - the home team wears its first set (the Cowboys' first is their white home set);
  - the away team wears whichever of its first set and its first white set is farther from the home
    jersey;
  - if that still clashes, it wears whichever of all its sets is farthest.
  - A test checks that no default matchup of any two of the 32 teams clashes.
- **Picking.** A new "Pick the uniforms" step sits between teams and positions. Both teams' sets are
  drawn as small kit figures, and the screen warns when the two picks look alike. Picks are saved per
  team. Online, the host picks a set per team in the lobby, and changing a team resets its set.
- The choice is `TeamInfo.uniform` in the game state, so every online client draws the same sets.

**Rejected:**
- Painting from two team colors as before: it can't show white pants, colored socks or alternate sets.
- Textures with logos: the project uses no logos or brands. *(Superseded by D103: the user allows real logos anywhere.)*
- A helmet stripe: the user had the "mohawk" removed (D65).

**Checked:**
- uniforms.test.ts (5 tests); full suite 203 passed in 37 files; type checks; build.
- Screenshots looked at:
  - Bengals vs Chiefs (desktop, side camera) and Packers vs Bears (phone), on the field;
  - the picker at both sizes, where the Cowboys switch to navy when the Bengals pick white;
  - the online lobby with the host's pickers;
  - the online two-browser check still runs (10 plays).
- The colors are eyeballed from the sheets: some shades (silver pants, rivalry sets) are close
  matches, not exact.

## D85: All 32 stadiums, built from deck numbers; shared buildings take the home colors; white-outs

The user asked for all 32 stadiums from their photos, with shared stadiums in the home team's stand
colors and white stands when the Bengals wear all white.

**The photos weren't available.** `Stadium Photos/` lives only on the user's Windows machine (it's
git-ignored), and this run was a cloud session with no computer attached. So every stadium except
Cincinnati (built from the photos in D53/D55) is built from public facts about the venue: roof type,
deck count, which ends and corners are open, seat color, where the video boards are, and the one
thing you'd know it by. **They haven't been compared with the photos.** That check is still open.

**What was built:**
- **A profile generator** (`profile()` in `stacks.ts`). A stadium is a list of decks, each with:
  - rows and steepness;
  - suite levels below it;
  - a ribbon board;
  - how far it hangs over the deck below.

  An optional canopy slab runs off the back of the stands. Each stadium gives these for its sidelines,
  ends and corners. The sweep from D55 draws them, so all 32 use the stacked builder.
- **Asymmetry and open ends.** `side2`, `end2` and `corner2` override one sideline, the south end and
  the south corners. This covers:
  - San Francisco's suite tower, and Chicago's two different sidelines;
  - Pittsburgh's horseshoe, open to the north with the city beyond;
  - Seattle's low north end with the city beyond;
  - New England's low north end;
  - Green Bay's south-end upper deck.

  An empty corner profile leaves the corner open (Baltimore, Carolina, Philadelphia, San Francisco,
  Tennessee).
- **Roofs** (`StadiumExtras.tsx`). Fixed and retractable roofs are a rounded-rectangle wall round the
  building with a cap on it:
  - a solid cap: Detroit, New Orleans;
  - translucent cushions: Las Vegas, Minnesota, the shared LA building;
  - a retractable roof, shown open: a long slot with the panels parked over the ends (Arizona, Dallas,
    Houston, Indianapolis), or a round oculus (Atlanta).

  Glass walls at Dallas (both ends), Indianapolis, Las Vegas and Minnesota (north), and Detroit
  (south). The roof always clears the end-zone boards.
- **Canopies** are part of the profile: all round at Buffalo and Miami, over the sideline upper decks
  at Philadelphia, rising over both sidelines at Seattle.
- **Hung boards:**
  - Dallas: the long four-sided box between the 20s;
  - Atlanta: a ring round the oculus;
  - the LA building: a long double-sided oval.
- **Landmarks:** Tampa's ship over the north end, New England's lighthouse and bridge, and Chicago's
  colonnades.
- **Light bars.** Open stands have lights on a light bar along the top of each sideline, or under the
  canopy's front edge.
- **Field wall and ribbon boards.** Pads in the home color with the city and nickname. The black pads
  with tiger stripes are Cincinnati's only now (they were drawn for every stacked stadium before).
  Decor uses the team's primary color, not the jersey of the day, so a white jersey doesn't turn the
  walls white.
- **Shared stadiums** (NYG/NYJ, LAR/LAC) are marked `shared`. Their seats are the stadium's gray
  blended halfway to the home team's primary color, so the Giants' building is blue and the Jets'
  green.
- **White-out.** When the home team wears a set whose helmet, jersey and pants are all white (the
  Bengals' White Bengal set, for one), 85% of the crowd wears white instead of the usual 50% in team
  colors. This applies to any team, not only the Bengals.

**Rejected:**
- **Hand-drawing every cross-section** edge by edge, as for Cincinnati. That's 31 times the work for
  numbers that are guesses without the photos anyway. The deck list is easy to correct once the photos
  are compared.
- **Real transparency for the translucent roofs.** Sorting cost and phone fill rate. A bright emissive
  cushion grid reads the same from below.
- **Painting the seats white for a white-out.** "White stands" reads as the crowd in white, as at a
  real white-out game, and the seats stay the stadium's own color. This is a judgment call; flip it in
  `paintTeams` if the user meant the seats.

**Draw calls.** A stacked stadium was about 15 draw calls. The extras add at most 6: wall, cap, roof
lamps, hung frame and screen, light bar and lamps, landmark.

## D86: Head-to-head humans are matched up only when the call is man

The user: "When it's a one on one it puts the defensive person on man even if everyone else is in
zone."

D82 followed the rule saved in ROADMAP M7: a human defender across from a human receiver is in man on
him "whatever the call". In practice that pulled one defender out of a zone call. The defense lost his
zone, and the human defender couldn't play the coverage his team called.

**Now:** `humanMatchups` only touches a human defender whom the call already has in man (Cover 1, 2-Man,
Cover 0, the man blitzes, goal line). He's switched onto the human across from him, and the teammate
who had that man takes over his old man job, as before. On a zone call (or when he's rushing), he keeps
the job the call gave him. The computer QB's ×1.6 head-to-head bonus follows from this: it only applies
when a human defender is actually manned up on the human receiver, so on zone calls a human receiver
gets the ordinary ×1.15.

**Rejected:**
- **Turning the whole defense into man when two humans face each other.** That overrides the caller
  even more.
- **Dropping the matchup entirely.** On man calls, putting the two humans on each other is still what
  the user asked for in M7.

**Checked:** `multi-human.test.ts` now forces Cover 1 (the human CB is in man on the human WR, with the
×1.6 bonus) and Cover 3 (the human CB isn't in man, and the receiver gets only ×1.15). The lobby hint and
ROADMAP M7 now describe the new rule.

## D87: Indoor stadiums look indoor; canopies in shade; compared against the photos

The user: "indoor stadiums don't feel like they are indoor, the roofs should be darker since the lights
cause shadows instead of being brightly illuminated."

D85 was built without the photos. Its roofs were a pale cap lit from inside (a glowing cushion grid on
the translucent ones), which read as an overcast sky. Every interior photo in `Stadium Photos/`
(Detroit, Las Vegas, Dallas, Atlanta, Houston, Indianapolis, Arizona) shows the opposite: the field is
the brightest thing in the building, the roof's underside is dark steel crossed by lighter trusses, and
the light comes from rows of lamps hung on those trusses.

**Now (`StadiumExtras.tsx`):**
- **The roof underside** is unlit dark steel: a beam grid with braces, darker toward the crown, away
  from the lamps. Seen from above, the roof is still the light grey it was, so the outside view
  doesn't change. It's the same shape drawn twice, inside faces and outside faces, with their own
  materials.
- **Translucent roofs** (LV, MIN, LA, ARI) let in a dim daylight between dark ribs, and only inside
  the outer ring of steel.
- **Retractable roofs are shown closed.** In every photo they're closed for the game. The closed panels
  (the slot over the field, Atlanta's oculus) use the same dim panel look.
- **Trusses with lamps:**
  - slot roofs and Detroit: two main trusses along the field, as in the photos;
  - Atlanta: a ring round the oculus;
  - other domes: a catwalk ring.
  
  Every roof also gets a ring of lamps under the eave.
- **The inside wall** above the stands is dark, with a faint concourse band. Glass ends are panes
  between mullions and transoms, in a daylight tone that's bright but not white.
- **Canopies** (MIA, BUF, PHI, SEA and the others built from profiles) now have a shaded underside;
  only the top and the front edge stay white, as in the photos.
- **Charlotte** gets the uptown skyline beyond the north end, as its photos show.

**Compared with the photos and unchanged:** BAL, BUF (already the new 2026 building), CHI, CIN, CLE,
DEN, GB, JAX, KC, MIA, NE, PHI, PIT, SEA, SF, TB, TEN, WAS. Their seat colors, decks, open ends,
canopies and landmarks match. MetLife's real seats are grey, but the earlier rule stands: shared
buildings take the home team's colors.

**Rejected:**
- **Dimming the scene lights indoors.** That would darken the field and players too, and the photos
  show them bright. The roof is unlit, so it stays dark however the scene is lit.
- **Showing the retractable roofs open, as D85 did.** It isn't what the photos show, and it makes the
  building feel outdoors.

**Draw calls:** a roofed stadium has two more meshes than before (outside wall and outside cap), plus
the panels and trusses. That's about 4 more in all.

## D88: Uniform touch-ups from a set-by-set check against the sheets

The user: "The uniforms look good, just minor tweaks is all."

I rendered all 136 sets as flat figures next to each team's uniform sheet
(`scripts/dump-uniforms.ts` writes them out as JSON) and compared them one by one. The colors of
helmets, jerseys, pants, stripes and socks matched. What didn't match:
- **Facemasks:** grey had been the default where a mask was hard to see.
  - Steelers home, away and alternate: black.
  - Jets white and throwback: white.
  - Vikings alternate and throwback: white.
  - Seahawks throwback: royal blue.
- **Washington's black alternate:** the numbers were burgundy on black. The sheet outlines them in
  gold, and our model can't draw outlines, so they were invisible. They're gold now.

**Rejected:** adding number outlines. That's a second number layer on every jersey, which is a bigger
change than "minor tweaks", and now only Washington's black set needs one.

## D89: Cover 6 and Cover 9 played to the offense's strength

The user: "Cover 6 and cover 9 need to be fixed the zones are in the wrong place."

**What was wrong:**
- **Cover 6 was tied to field sides:** quarters on the left, Cover 2 on the right. But the nickel and
  the linebackers line up by the offense's strength. Against strength on the left, D77's left-to-right
  zone sort handed the nickel a middle hook and left nobody in the quarters side's curl/flat.
- **Cover 6's underneath zones were wrong even with strength on the right:** the nickel (curl/flat
  right) and the corner (flat right) were both on the Cover 2 side, and the quarters side had no
  curl/flat defender.
- **Cover 9 didn't exist.**

**Now (sources: [Wikipedia, zone defense](https://en.wikipedia.org/wiki/Zone_defense_in_American_football),
[Viqtory Sports, split-field coverage](https://www.viqtorysports.com/split-field-coverage-in-football/),
[Operation Sports, reading coverages](https://operationsports.com/identifying-coverages-pre-snap-in-madden-25-and-college-football-25)):**
- **Cover 6 (quarter-quarter-half):** quarters to the strength (the strong corner, the strong safety,
  and the nickel in the curl/flat). On the weak side: a cloud corner in the flat and the free safety on
  the deep half. Two hooks.
- **Cover 9:** the mirror image.
  - Strong side: Cover 2, with the cloud corner in the flat and the strong safety on the half.
  - Weak side: quarters, with the weak linebacker carrying the curl/flat.
  - Underneath: the nickel in the strong hook/curl, the other linebacker in the middle hook.
- **Strength-relative calls:** a call can be marked `strongRight`. Its jobs are written with the
  strength on the right and mirrored (zones and left/right players) when the strength is on the left
  (`jobsFor`). Strength is the side with more eligible receivers, as for the alignment, so the zones
  and the alignment agree.
- **Cloud corners** (any corner whose zone is the flat on an off call) squat at 4 yd instead of 7.
- **The computer's weights:** Cover 6 is 6 and Cover 9 is 5. Cover 6 was 7 before, so Cover 6 and
  Cover 9 now come up about 1.5 times as often together.

**Rejected:**
- **Field/boundary rules** (quarters to the wide side). The sources disagree, and the user's mental
  model (Madden) is strength-based.
- **Fixing it in D77's sort.** The sort is right. The jobs themselves were in the wrong places.

**Checked:** `split-field.test.ts`. For every pass play, three ball spots and both formation mirrors,
it checks that:
- the quarters are on the right side and the half and the cloud corner are on the other;
- there are four underneath defenders with a landmark on each side;
- nobody runs across the field to his zone.

I also printed the alignment against trips both ways and checked it.

## D90: Dallas, Miami and Seattle, from the user's photos

The user: "Make improvements to the Cowboys stadium (ceiling is a bit off and the jumbo tron is too
skinny). The roof of miami's stadium is off. The seating area on the end of the seahawks stadium is
missing." Photos were attached.

**Dallas:**
- **The steel is painted white and lit, not dark** (new `steel: 'light'`). The beams are light and
  the closed roof panels a bright daylight white.
- **The two main trusses** along the field are the great deep arches: 6 yd deep, 3 wide, white.
- **The hung board** has the real proportions: long screens about 53 × 24 yd facing the sidelines,
  end screens about 17 yd wide, so the box is about 17 yd thick, not 5. It hangs 30 yd over the field,
  and the roof rises to clear it.

**Miami:**
- **The canopy** is white steel and translucent panels over all four sides and the corners (new
  `canopyLight`). Its underside no longer gets D87's shade.
- **The roof** reaches a little further over the seats.
- **Four white spires** stand on the corner canopies with stays down to the roof (landmark
  `spires`).

**Seattle:**
- **The north end** had only 18 low rows. It's now a full lower bowl with the steep north stand
  behind it, under a tall centre board with a board on each side.
- **Downtown** stays beyond the north end.

**Dev cameras:** `?cam=end` (high in the south end, looking north) and `?cam=up` (from the lower bowl,
up at the roof) were added for these checks.

**Rejected:** modelling Miami's roof as one separate flat plate, with the stands' canopies removed.
That would mean a new kind of roof in the stacked builder. The per-side canopies with continuous
corners already read as one ring from the field.

## D91: Phone assists (look assist, catch-spot steering, carrier steering, autopilot when idle)

The user: "We need to make the game easier to play on phones... They should have auto catch, look
assist, things like that. Having a mouse and keyboard is a big advantage so we need to allow mobile
players to have a chance."

**Why phones were losing:**
- **Catching without looking.** A catch made without looking at the ball keeps only 0.4 of its
  "eyes" factor (looking gives 1.0, `catch.ts`). Auto hands already raised the hands, but a thumb
  steering a joystick rarely also has the view up on the ball.
- **Routes and coverage.** These need continuous, precise steering, which a mouse and keyboard do
  easily and a thumb doesn't.

**Now:** a new setting, "Phone assists" (on by default; it only acts when the on-screen controls show):
- **Look assist (`client/src/input/assist.ts`):**
  - With a pass or kick in the air, the view turns to the ball (exponential, 7/s), so the player is
    tracking it and auto hands make the catch. That's the "auto catch".
  - On defense, once someone other than the QB in the pocket has the ball, the view turns to the
    carrier (3.5/s), so pushing forward pursues him.
  - When the player drags the view, the assist stands back for 0.7 s.
- **Catch-spot steering:** with the ball in the air and the player within 16 yd of where it comes
  down, forward on the stick runs to that spot (a hint says so).
- **Carrier steering:** with the ball in his hands (not a QB in the pocket), pushing the stick
  sideways also turns the view, so one thumb runs and steers.
- **Autopilot when idle (sim, `autopilot()` in live.ts):**
  - While the phone player's stick is untouched, his own computer brain moves him: route, coverage,
    playing the ball, pursuit. Its steering goes through the human movement rules as stick input.
  - Hands, catches, tracking (from his own view) and every button stay his.
  - Never with the ball in his hands, and never while locked in a block.
  - Any stick input takes over that same tick.
  - It's an input flag, so it works online (the server's input sanitizer passes it).

**Fairness:** the look assist only moves the camera and the stick's heading, input the player could
give himself. Autopilot plays at computer level, and taking over is always one thumb away. Desktop
play is unchanged.

**Rejected:**
- **A sim-side "always tracking" for phone players.** The view assist does the same thing honestly:
  the player sees the ball and the catch rules don't change.
- **A bigger tackle or catch radius on phones.** That changes the physics for one device. Steering is
  the real problem, and the assists fix it.

**Not covered:** kicks don't use autopilot (the returner's view does follow the kick). Coverage-team
humans on kicks still steer themselves.

**Checked:**
- `client/src/input/assist.test.ts` (4 tests):
  - a receiver looking downfield is turned onto the ball within 0.5 s;
  - the stick heading points at the predicted catch spot;
  - a manual drag stops the assist;
  - nothing happens with the setting off;
  - a defender is turned onto a running back.
- `sim/test/autopilot.test.ts` (3 tests):
  - an idle receiver gets more than 8 yd downfield in 2.5 s on a go route with autopilot, and stays
    put without it;
  - the stick overrides it;
  - an idle corner stays within 6 yd of his man.
- Phone browser run as a receiver: autopilot ran the route and the view followed the pass
  (`tracking=true`). On desktop, `tracking=false` without the assist.

**Revised the same day (the user):**
- "On mobile the game should not be running routes for the player, they should be able to run where
  they please." The autopilot is gone: `autopilot()`, the `autopilot` input flag and its tests are
  removed, and the sim is back to how it was before D91.
- "The game can assist the player in getting to the ball but that should [be] after the ball is thrown
  to the player." Catch-spot steering now only acts on a pass whose intended receiver is you
  (`ball.intended`), never before the throw and never on a pass to someone else.
- The look assist, auto hands and carrier steering stay. They move the view, and the player still
  goes where the stick sends him.
- The assist note had been hidden on phones by the phone-landscape rule that hides key hints. It now
  has its own line, low in the middle, between the thumbs.

## D92: Online pause for everyone; the computer covers a dropped or silent seat until it's back

The user: "fix online pausing (should pause for everyone) and when a player disconnects replace them with
an AI until they reconnect again."

**What was wrong:**
- Online, Pause only opened this screen's menu; the server's game kept running.
- A dropped seat was handed to the computer (D82), but a player whose connection dropped mid-game
  never got it back. Only the lobby listened for the socket coming back, and it's gone once the game
  screen is up. So his screen froze and the computer kept his seat for the rest of the game.
- A phone switched to another app stays connected but sends nothing. His player stood still, and
  nobody covered for him.

**Now:**
- **Pause (`Room.pause` / `resume`, commands `pause` / `resume`):**
  - Any player pauses the game for everyone with the pause key or button. Phones also get a pause
    button on the play-call screen.
  - While paused the server doesn't step the game: the clock, the play clock and the players stand
    still. Inputs are still acknowledged and then dropped.
  - Every screen shows "Paused by NAME", how long until it resumes by itself, and a Resume button.
  - Anyone can resume. A 3 s countdown ("Resuming in 3") shows on every screen, then play goes on.
  - Limits, so it can't be used to stall: 3 pauses per player per game, and a pause ends by itself
    after 3 minutes.
  - Clicking away or hiding the page online still only opens your own menu (as before), so one player
    alt-tabbing doesn't stop the game. That menu has "Pause for everyone (N left)".
- **The computer covers a seat (`Room.bench`):**
  - when its connection drops (as before), and
  - (new) when it's connected but has sent no input for 5 s (a phone in another app, a hidden tab).
    New games and rejoining pages get a 20 s grace to load the stadium first.
  - The seat's next input, or its rejoin, gives it back at once (its player on the field now).
  - Every screen shows "NAME is away: the computer is playing for them until they're back"
    (`state.away`).
- **Reconnecting (NetRunner):** when the socket comes back, the game screen sends the seat's rejoin
  token itself and gets a full snapshot. Meanwhile its screen says "Connection lost: reconnecting…
  the computer plays for you meanwhile."

**Rejected:**
- **Host-only pause.** The user said it "should pause for everyone", and a guest on a phone needs it
  as much as the host does.
- **Unlimited pauses.** One player could hold the game forever. Three per player, at most 3 minutes
  each, then it resumes on its own.
- **Pausing the whole game while someone is disconnected.** The user asked for the computer to play
  for them instead, which keeps the game moving.
- **A heartbeat on a timer instead of "no input".** Timers keep firing in a hidden desktop tab, which
  would hide that the player is gone.

**Checked:**
- `sim/test/room-pause.test.ts` (4 tests):
  - a pause stops the tick, timers and clock for 300 ticks with inputs still acknowledged;
  - resume waits out the countdown;
  - the pause limit holds, and a pause ends by itself;
  - a silent seat is benched after 5 s and is human again with his next input, while the talking host
    never is;
  - a dropped seat is listed away until it rejoins.
- `scripts/online-pause-check.mjs`: two real browsers (a desktop host and a phone guest) with their own
  server, run on the GPU and in software. All checks passed:
  - the guest pauses and both screens stand still for 2 s;
  - the host sees "Paused by Bo";
  - the host resumes, the guest sees the countdown, and play goes on;
  - the guest's network is cut: the host is told Bo is away, and the guest sees "Connection lost";
  - back online, the guest's seat is his again and his screen is live.
- In software rendering (3 fps, two pages) the host was briefly benched by the silent-seat rule during
  long stalls. On the GPU (60 fps) never. A real device would have to stall for 5 s first.

## D93: Every stadium checked against photos from several angles; the missing details added

The user: "Go through every NFL stadium and use online images from different angles to improve the
accuracy of how each stadium looks. Some have small details missing."

**How:**
- For every stadium I fetched about 6–8 free photos from Wikimedia Commons (aerial, inside and
  outside; no account, a slow polite pace).
- I rendered our version from four cameras (wide, end, top, a lower-bowl seat), then put each
  stadium's photos and renders on one sheet and compared them.
- Some searches returned unrelated photos (old stadiums of the same name, other buildings), so for a
  few stadiums the check rests on fewer views.

**What I prioritized:** what a player sees from the field. The roofed stadiums' exteriors (all one
plain shell) are only visible from the high dev camera, so I left them.

**Added (batch 1):**
- **Light towers** (`lights: { kind: 'towers' }`): tall cross-braced steel rigs above the stands, each
  with a lamp head tipped at the field.
  - Tennessee's red lattice towers, four each side: the first thing you notice there.
  - Baltimore's tall white rigs.
  - Washington's white frames, all round.
  - Jacksonville's grey ones.
  - Tampa's short white ones.
  - These stadiums drop the generic light bar.
- **Wavy rim** (`crest` in a stack): the top deck rises toward the middle of each side and end and
  dips into the corners, and the light bar rides it.
  - Arrowhead's crown (0.38 of the top deck's height).
  - Denver's gentler wave (0.22).
- **See-through glass ends:** the panes are their own translucent mesh, and the city stands behind
  them at Las Vegas, Minnesota and Indianapolis. The photos from inside all show a skyline through the
  glass.
- **Las Vegas:** the tall dark torch in the north end, in front of the glass.
- **Houston:** the roof is white translucent fabric (bright inside, as every interior photo shows),
  and the end-zone boards are much wider (66 yd).

**Rejected:**
- **Downloading many more photos per stadium.** Wikimedia rate-limits fast clients. Six to eight
  views per stadium were enough to find what was missing.
- **Modelling the roofed stadiums' exteriors.** They're never seen in play.

**Added (batch 2):**
- **Gillette:** a short canopy over each sideline's upper deck, with the lamp row under its front
  edge, as in the inside photos.
- **MetLife:** a steel lip all round the top of the bowl carrying the lights (sides, ends and
  corners).
- **SoFi:** the hung oval's band is deeper (12 yd, was 8) and runs end to end (112 yd).
- **Atlanta:** the great window at one end, with downtown beyond it.
- **Detroit:** the city through the glass end.

**Reviewed and left as they were:**
- Matched the photos well enough: ARI, BUF (the new 2026 stadium; Commons only had photos of the old
  one), CAR, CHI, DAL, GB, IND, NO, PHI, PIT, SF.
- Done from the user's own photos before: CIN, MIA, SEA.
- Commons searches gave few useful pictures for CLE and JAX, so those two rest on the earlier work
  plus the one or two usable photos.

## D94: Phone play cards and power bar; a human corner gets man calls and throws; the arm is the range; Miami's ring

The user, 2026-12-13:
1. "On mobile, as a QB or M-linebacker you still can't see the plays when making play calls."
2. "When playing corner, the AI should be more likely to call man to man plays and the QB should be
   more persuaded to throw you the ball."
3. "When playing WR, the QB should not be not throwing the ball because it's 'out of range' only if
   it's covered. AI throw power should always adjust automatically to make the throw."
4. "On mobile, you can't change the power as a QB."
5. "Fix miamis stadium."

**1. The play cards on phones.**
- In headless Chromium the three cards (offense and defense) and "All plays" showed their art at
  844×390, 760×320 and 667×300. I couldn't reproduce the problem.
- The likely cause is iPhone Safari. A card's art is `flex: 1; min-height: 0` inside a grid cell
  inside a panel with no set height. Safari can resolve that to zero, leaving only the names.
- **Fix:** the three cards' art gets a floor from the screen height: `100dvh − 160px` on phones,
  `− 300px` elsewhere. It's just under what Chromium already draws, so nothing moves there.
- **Not verified in real Safari.** No WebKit browser is available in this environment.

**2. A human corner.**
- **Calls.** When a human plays CB for the defending team, the computer multiplies every man-tagged
  call by 2.5 (`MAN_FOR_HUMAN_CB`): Cover 1, 2-Man, Cover 0, the man blitzes and goal line. Man goes
  from about 21% of calls to about 40% (test: below 30% with a human safety, above 35% with a human
  corner).
- **Throws.** `humanEdge` gives ×1.4 (`HUMAN_EDGE.vsHuman`) to any receiver a human defender is
  covering: his man, or within 4 yd of him, which catches zone too.
- The head-to-head ×1.6 (human receiver manned up by a human) and the plain human-receiver ×1.15 stay.
  The edge multiplies the throw's value, so the QB still won't throw into a closed window.

**3. Range is the arm.**
- The computer QB dropped any read farther than 30 + power × 0.25 yd, or with more than 2.9 s of
  flight. For a human receiver's call it answered "Out of range".
- The solver already picks the speed and arc for the distance, so the fixed cap was stricter than
  the arm. An 80-power arm reaches about 60 yd.
- **Now:** `solveLeadThrow` reports `reach` (some flight time works within the arm's speed). The
  progression and `throwTo` refuse only throws that can't reach. Coverage decides everything else,
  along with never leading a receiver out of bounds.
- The "Out of range" message is gone. An unanswered call says the QB looks elsewhere.

**4. The power bar on phones.**
- It had the same z-index as the touch layer, and the touch layer comes later on the page, so it took
  every touch. HIKE was also drawn over its top.
- **Now:** on touch the bar sits above the touch layer, just left of the button cluster, with a wider
  track (34 × 120, or 92 tall on screens under 340 px).
- Checked by tapping it in a phone browser: 80 → 20 → 90, at 844×390 and 667×300.

**5. Miami.**
- D90 built the canopy as a roof slab on each side's profile. The ends sat lower than the sidelines,
  and each slab was a thick wedge, so from the field it read as four blocks.
- **Now:** one flat ring (`ring` style), the real stadium's shape:
  - it follows the stands' plan, round the corners too, at one height 8 yd over the top row;
  - its inner edge reaches 30 yd in from the back of the stands, with a white truss band lined with
    lights;
  - ribs run across its light underside;
  - a video board hangs under each corner, facing the field;
  - the four spires stand on it.
- The stands lost their own canopies and light bars.

**Seen, not fixed (already there before this change):**
- On a 667×300 phone the pre-snap play card in the top right covers HIKE.
- The pre-snap tip text runs under the power bar.

## D95: Fewer toasts; down by contact; phone assists on kicks, each its own switch; a stronger rush and a slower pocket

The user: "There's also a lot of clutter on the screen with the event queue. You don't have to say
every thing that happened. Mostly just who caught the ball, and the result of the play. / In the NFL
you aren't downed until someone touches you / Look assist should not apply on punts. And also the move
assist should kick in on mobile for punts when returning. All mobile assists should be able to be turned
off in settings / Pass rushing in this game is too weak, the qb is able to run around too easily and
there is little pressure / It should also be harder to move in the pocket as qb ... slower"

**1. Toasts (`eventText` in `GameScreen.tsx`).**
- **Kept:**
  - the catch ("Caught it!" or "Caught by #N Name"), interceptions and touchdowns;
  - turnovers, safeties, non-touchdown scores and a penalty's result;
  - a kick's result (touchback, return to the N, fair catch, out of bounds, downed, blocked);
  - a missed kick or try, overtime, final;
  - messages addressed to you: the QB's answer to your call, jams, keep-in, a sub.
- **Dropped:** deflections, broken tackles, "First down" (the banner says it), the whistle reason (the
  banner shows the result), the mid-play "FLAG", timeouts, hard counts, the play clock, the 1-minute
  warning, quarter ends (they have their own screen), and decision titles (they have their own panel).

**2. Down by contact (`whistles` in `live.ts`).**
- A carrier on the ground was down at once, so a dive ended the play untouched.
- **Now:** a tackle is contact (`play.downBy`). A carrier who goes to ground without one (a dive)
  slides, gets up after his 0.9 s and runs on, unless an opponent touches him (within `DOWN_TOUCH`,
  1.1 yd) while he's down.
- Down by contact, he stays down through the whistle and stops where he was touched. The toucher gets
  the tackle; the reason reads "down by contact".
- A dive into the end zone is still a touchdown, and the kneel-down still ends the play.

**3. Phone assists on kicks, each with its own switch.**
- **Kicks:** no look assist on a punt or kickoff (the returner's view and a gunner's view stay their
  own). The returner's stick runs him to where the kick comes down, from any distance.
- I took "punts" to mean kickoffs too: the returner's job is the same, and a camera that swings up to
  follow a high kick is just as disorienting on either.
- **Settings:** "Phone assists" is now the master switch. Under it, each assist has its own
  (`assistLook`, `assistCatchSpot`, `assistSteer`):
  - Look assist;
  - Run to the catch;
  - Steer with the stick.
- Auto hands already had its own switch.

**4. The pass rush and the pocket.**
- **Rush (`PASS_RUSH` in `engage.ts`):**
  - shed rates go from 0.42 to 0.62 (linemen) and from 0.32 to 0.45 (others);
  - the pocket push goes from 0.8 to 1.2 and from 0.55 to 0.8.
- **Pocket (`POCKET` in `live.ts`):** a QB holding the ball behind the line before a throw moves at
  0.62 of his speed inside the tackle box and 0.9 outside it. The slowdown blends in from 0.6 to
  1.2 s after the snap, so the drop itself is at full speed. Past the line he's a runner at full
  speed.
- The tackle box is now one constant, `TACKLE_BOX_HALF` (5.2 yd), shared with the defense's
  scramble check, so "left the pocket" means the same thing to both.
- **Measured:**

  | | Before | After |
  |---|---|---|
  | Human QB scrambling side to side, median time to the whistle | 8.9 s | 5.0 s |
  | Same, sacked | 7 of 28 | 18 of 31 |
  | Human QB standing still, median time to the sack | 4.9 s | 4.4 s |
  | Computer vs computer sacks per dropback (800 plays) | 4.9% | 6.7% |
  | Computer vs computer time to throw | 2.67 s | 2.54 s |

  The NFL is about 6–7% sacks.

**Rejected:**
- **A flat speed cut for the QB at all times.** He'd also be slower scrambling past the line and on
  designed runs.
- **Slowing the drop.** It would wreck the timing of every pass play.
- **A bigger tackle radius for rushers.** That changes the physics instead of the rush winning more
  often.

**Tests changed:**
- `scramble.test.ts`: the rollout now rolls until he's outside the box, not for a fixed 1.1 s (the
  slower QB didn't get out). It also uses more seeds, since some rollouts are sacked now.
- `tackle-down.test.ts`: a down-by-contact toucher doesn't lie on the runner. The slide is measured
  against the on-field spot. That clamp is an old sideline quirk the new play sequence happened to
  hit.
- `afterplay.test.ts`: huddle share 0.7 → 0.65. Players from deep routes are still walking back when
  it samples, and one player of 21 crossed the line.

## D96: Pre-snap motion: the hike starts it, the snap comes on its own; four motion plays

The user: "Add plays with pre snap motions, indicated by a blue arrow. Tapping hike, starts the motion
and the ball is hike automatically at the right time like in madden"

**How it works:**
- **The play.** A play may have `motion` (`playbook.ts`): one man, a path as drawn (`[dx, depth]` from
  the ball, mirrored with the play), and regular or jet. His route is built from the end of the path,
  so the route the card shows is the route he runs.
- **The hike.** The first hike (the human QB's, or the computer's snap count; a defender's Ready
  counts too) passes the false-start and delay checks and starts the motion. The phase stays
  pre-snap. `motion.ts` drives the man: a jog (4.6 yd/s) or a jet (7.6 yd/s, capped at his top
  speed).
- **The snap.**
  - It comes on its own when he reaches his spot. A jog settles into it; a jet is snapped as he flies
    past it, still at full speed.
  - A second hike snaps it early. On a phone, HIKE turns into SNAP while the motion runs.
  - A safety net snaps it after 7 s.
- **The rule.** One man in motion, moving across or backward, never toward the line. Every path is
  written that way.
- **The defense.** A man-coverage defender whose man is in motion runs with him, keeping his
  leverage, and goes behind the linebackers when the motion crosses the formation. Zone defenders
  don't follow. That's the real-football tell: motion shows man or zone.
- **Blue arrow:**
  - on the play cards (`offenseArt`), the pre-snap card and the minimap (`liveArt`): blue with a
    dark edge, since motion often runs along the blue line of scrimmage;
  - on the grass: a blue band for anyone on the offense until the snap. A human in motion sees his
    yellow route start where the motion ends.
- **The play browser** has a Motion tab, and motion cards say "· MOTION".
- **Tips:** the QB's pre-snap tip says what the hike will do. On phones that tip now sits under the
  top banner, clear of the stick, the power bar and the buttons. That also fixes the overlap with the
  power bar noted in D94.

**The plays:**

| Play | Formation | Motion | Then |
|---|---|---|---|
| Jet Flat | Singleback | Z jet across behind the QB | Flat to the far side; X go, Y seam, SR dig |
| Jet Fake Inside Zone | Gun Doubles | Z jet one way | Inside zone the other way; Z runs on to the flat as a decoy |
| Motion Flood | Gun Doubles | The left slot jogs across behind the QB to make trips | Corner, out, flat; X dig |
| HB Motion Wheel | Gun Spread | The back jogs out wide | Wheel; Y seam, Z post, SL drag, X curl |

The coach weights motion plays ×1.5, so they come up in its calls and on the menu.

**Tuning (computer vs computer, 240 plays each):**

| Play | Yards per play | Completions |
|---|---|---|
| Jet Flat | 9.3 | 85% |
| Jet Fake Inside Zone | 4.8 | (run) |
| Motion Flood | 5.6 | 60% |
| HB Motion Wheel | 6.1 | 54% |

- **Motion Flood** first had Z on a go and averaged 12–13 yd. An identical copy without the motion
  was just as high, so the route combination was the problem, not the motion. Z now runs a corner.
- **HB Motion Wheel** first read the wheel first and completed 28%. It now reads the seam first and
  the wheel second.

**Found, not fixed:** Four Verticals averages about 18 yd a play in computer games (45% completions,
mostly deep). This predates motion. The likely cause is D94 letting the computer QB throw anything
his arm reaches. It needs its own look.

**Rejected:**
- **Snapping at a fixed time after the hike.** A short or long motion would be snapped early or late.
  Snapping on arrival is the "right time".
- **Shifts (several men re-setting at once).** They're a different rule (all set for a second) and
  weren't asked for.
- **Zone defenders bumping over to motion.** They could later, but the man-or-zone tell is the point
  of the motion.

**Tests:**
- `sim/test/motion.test.ts`:
  - nothing moves before the hike;
  - one hike starts the motion and the snap comes on its own, with the jet man at his spot and still
    over 5 yd/s;
  - a second hike snaps it early;
  - man coverage follows more than 12 yd, and zone stays within 6;
  - the art draws motion with the route starting at its end;
  - the computer runs all four plays to an end.
- `run2-controls.test.ts`: Ready on a motion play starts the motion at once (the snap follows).
- `afterplay.test.ts`: a player still walking straight to his huddle counts as gathering, and the
  threshold is back to D68's 0.7. Players who ran deep routes are often still on their way when it
  samples, which D95's 0.65 only papered over.

## D97: Jet sweeps: the man in jet motion takes the handoff on the run

The user: "This should also allow jet sweeps" (after D96's motion plays).

**How it works:**
- **Any skill player can carry now.** A run's `carrier` may be any slot. A man whose slot is the
  carrier is set up as the runner, so the existing handoff hands him the ball when he passes within
  reach of the QB.
- **The play.** A jet-sweep play sends Z in jet motion toward the QB. The ball is snapped automatically
  as he arrives (D96), still at full speed.
- **Before the handoff** (`jetMesh` in `offense.ts`), he sprints to a mesh point just past the QB's
  shoulder:
  - from the shotgun, 0.6 yd in front of the QB;
  - under center, 0.7 yd behind him.

  Once he is past the QB, he heads for the aiming point on the far side, and the normal carrier logic
  takes over after the handoff.
- **The QB** stays where he took the snap and hands it off; he doesn't step to a back. Under center
  the mesh is shallower than on other runs.
- **Blocking.** Everyone else blocks. The back leads to the edge.
- **The art** draws the blue motion, then his orange run line from the end of the motion, through the
  mesh, to the far edge. The cards, the minimap and the play browser's Motion tab all show it.

**The plays:**

| Play | Formation | Motion | Aiming point | Run yards per carry | Median | Losses | 10+ yd runs |
|---|---|---|---|---|---|---|---|
| Jet Sweep | Shotgun Doubles | Z, ending 4.3 yd deep | 8 yd outside the ball | 6.5 | 4 | 15% | 55 |
| Jet Sweep (under center) | Singleback | Z, ending 1.8 yd deep | 13 yd outside the ball | 3.8 | 4 | 6% | 17 |

The table is from computer-vs-computer runs, 240 plays each. For comparison, outside zone from
singleback averages 3.75 yd a carry. Jet sweeps are meant as a change-up, a bigger-play run used now
and then. This is a rough target, not a sourced number.

**Tuning:**
- **The shotgun sweep first aimed 13 yd wide:** 2.2 yd a carry, 28% losses. A trace showed a flat run
  to the sideline while the edge defenders were unblocked. Aiming 8 yd out turns it upfield sooner
  (5.7–6.5 yd a carry).
- **Under center**, aiming 8 yd wide was worse (2.8). It runs around a tight end, so it keeps the
  wider aim. A 1.8 yd mesh depth was tried against 2.2 and was slightly better (3.9 vs 3.7).

**A test fix:** `wr-calls.test.ts` counted the clock plan's end-of-half kneel-down as a run call. The
new plays shifted the random sequence, so the game now reached a kneel after two runs. The test now
skips kneels. They aren't play calls, and the coach's rule against three straight runs doesn't cover
them.

**Rejected:**
- **A pitch or toss to the jet man.** The game has no pitch-ball flight. A hand-to-hand exchange on
  the run is also how most NFL jet sweeps are run.
- **A new "jet runner" role.** The existing runner role and handoff work once the carrier can be any
  slot. That's less code and the same behavior.

**Still open:** Four Verticals is still about 18 yd a play (see D96).

## D98: The power bar moves to the far left and can be hidden; play cards are no longer buttons

The user, with an iPhone screenshot of the play-call screen whose three cards showed only their names:
"Move the power button for throwing to the far left side and add an option to hide it completely.
I still can't see the plays"

**Power bar:**
- **Placement.**
  - Phone: against the left edge (inside the safe area), under the pause button and above the move
    stick.
  - Computer: left edge, half-way down.
  - The pre-snap play card on phones moves 12 px right to make room.
- **Hiding it.** A new setting, "Throw power bar" (Settings, on by default), hides it completely.
  - Power stays where it was, 80 by default.
  - R/V and the mouse wheel still change it on a computer.
  - On a phone, a throw to a receiver's number picks its own power, as before. A free-aim tap uses
    the last power.
- **Rejected:** taking the power over automatically when the bar is hidden. A free-aim throw has no
  target to size the power for; the receiver buttons already do it.

**The blank cards: a guess I can't confirm here.**
- **Cause, as far as the screenshot shows:** the name boxes were shrunk to their text, the coach badge
  sat in the top-left corner, and there was no green field. That fits WebKit not stretching the
  children of a `<button>` used as a flex column. The art box has no in-flow content (the drawing is
  absolutely positioned), so it came out 0 px wide. D94's minimum height fixed the height but not the
  width.
- **Fix:**
  - The card is a `div` with `role="button"`, `tabIndex` and Enter/Space handling, instead of a
    `<button>`.
  - Its children get an explicit `width: 100%` and `align-self: stretch`.
  - Either change alone should be enough; both are in.
- **Not verified on WebKit.** It isn't installed in this environment, and its download host isn't
  allowed. Chromium shows the cards correctly at 1280×720 and 844×390, but Chromium also did before.
  The user's phone is the real test.

## D99: Full team rosters from the real depth charts; on a kick you play the man really in that spot

The user: "Do research and implement full team rosters. When you are on kickoff you should be the
actual player. We shouldn't have Joe burrow on kickoff"

**What was wrong:**
- **Thin rosters.** Each team had 34 slots: E-Football-Two's ~30 rated players plus generic, nameless
  backups.
- **The wrong man on kicks.** The kick line-ups put the human's own player in the returner's spot
  (receiving) or a cover lane (kicking). As the QB you returned kickoffs as Joe Burrow.

**Research and data:**
- **ESPN is blocked here.** ESPN's roster API (used for D64's numbers) isn't reachable from this
  environment.
- **nflverse instead.** nflverse publishes current NFL rosters and depth charts as public files in its
  GitHub releases (`nflverse/nflverse-data`, tags `rosters` and `depth_charts`). The 2026 depth charts
  are snapshots; the latest is from 2026-12-13, today.
  - They include special-teams depth: PK, P, H, LS, **KR** and **PR**.
  - **The front shows** whether a team plays a 3-4 or a 4-3 (`pos_grp`). In a 3-4 the outside
    linebackers are edge rushers (this game's DE) and the ends are interior linemen (DT), as
    E-Football-Two already lists them (T.J. Watt is on Pittsburgh's line).
- **`scripts/port-rosters.py`** writes `sim/src/teams/fullRosters.ts`. For each team it takes the
  active players (status ACT) and the latest depth chart, and lists the rest of the roster beyond
  E-Football-Two's players:
  - **Per-position targets** (`TARGET`, 52 a team: a 53-man roster less the long snapper, since the
    game has no such position): QB 2, RB 3, FB+TE 4, WR 6, T 4, G 3, C 2, edge 5, interior 4, LB 7,
    CB 6, S 4, K and P one each.
  - **Pick order:** best depth-chart rank first, then experience.
  - **Returners always:** the top two kick returners and the top punt returner are always on it.
  - **No duplicates:** a player E-Football-Two puts on any team is never added again, so no one plays
    for two teams.
  - **Names** are matched with E-Football-Two's spellings (accents, suffixes, nicknames through the
    roster's football name).

**Rosters in the game** (`teams/apply.ts`):
- **E-Football-Two's starters stay** where they were, with their ratings. Its rosters are older than
  today's depth charts, so a few starters now list as backups (Buffalo's new starting guard Alec
  Anderson is the third guard), and a few E-Football-Two players have since changed teams. Both are
  left as E-Football-Two has them.
- **The empty slots** (the third DE and DT, a missing fullback) get real backups. No nameless players
  are left.
- **The reserves** join up to 53 (46–52 a team, depending on how many active players are left).
  - Ratings: the position default, a little below the unit's starters by depth rank, as
    `reserveRatings` computes.
  - Number, height and weight are their real ones.
  - A reserve who returns kicks gets +6 speed, acceleration and agility, since teams pick fast men
    for it.
- **Depth** (`Player.depth`): 0, 1, … at each position, in list order. The roster screen marks the
  usual starters with `STARTERS` (3 WR, 3 LB, 2 CB, ...).
- **Numbers:** when every number in a position's NFL ranges is taken (a full roster), the player gets
  any free number.
- **Generic teams** (no NFL team picked) keep their 34.

**Kicks** (`game/kicks.ts`):
- **Real returners.** The team's real kick returners (`TeamInfo.kr`, two deep) return kickoffs, and
  its punt returner (`pr`) returns punts. Each goes back to the old position rule when tired.
- **Backups on the units.** Cover men, return blockers, gunners, wings, jammers and the punt
  rush/return unit are filled backups first, starters last. The kicking OL and FG units keep the
  starters.
- **You play the man in your spot.**
  - The units are now filled with nobody human. Then each team's first human takes over whoever is in
    his spot (`setControl`): the returner when receiving, a gunner or COV3 when kicking.
  - His own two players keep his seat. `restoreControl` puts him back on them at the next scrimmage
    play.
  - On field goals and extra points he watches, as before. Online, the other humans on a team watch.
  - `HumanSetup` gains `offId`/`defId` (his own players) and `stId` (who he drives on this kick).
    `humanPlayer` means his own player.
- **Online:** a human who drops is put back on his own players first. Rejoining gives him them back;
  if a kick is on, he watches it.

**Renderer:** room for 112 players. A player off the field takes no instances: the used instances are
packed and each mesh's count is cut to them, so the bench costs nothing to draw. Before, all 68 slots
were drawn, hidden ones as zero-size.

**Roster screen:** "CIN roster" / "BUF roster" on the team select. It lists every position in depth
order, starters in bold, and the kick and punt returners. `rosterOf(team)` builds it the way the
game does.

**Speed:** the sim runs 44 µs a tick with 99 players, against 39 µs with 68 (one game, 12 sim
minutes).

**Test changes:**
- `jam.test.ts`: the jam chance against those ratings is about 0.32. Six tries won 4 by luck before
  and 1 by luck now, so it uses 20 seeds.
- `presnap.test.ts`:
  - "Busy" is now checked as a 0.45 average over six seeds and above 0.2 for each. One call in eight
    or so is quiet (0.28); the old code had such a seed too (seed 6).
  - The defender running with the man in motion (D96) is skipped in the "back home at the snap" check.
    The new random sequence met a jet motion against Cover 1.
- New `rosters.test.ts`, five tests:
  - full rosters, each name once per side, unique numbers, two QBs;
  - Cincinnati's real kick returner on the roster;
  - Joe Burrow's team receives: the human is the real kick returner while Burrow is off the field,
    then Burrow again at the next snap;
  - kicking off: the human is a cover man, not his own players, and at most one starter covers;
  - a punt return by the real punt returner.

**Rejected:**
- **Rating reserves from a stats source.** No free, reachable source; this uses position defaults
  scaled by depth instead.
- **Keeping the human's own player on kicks when he's on the unit.** If you play the WR who is also
  the team's returner, you return the kick as him, because he's the man really in that spot.
- **Showing a long snapper.** The center snaps on punts and kicks, as before.

## D100: iPhone Duo: detected automatically, played unfolded only, "Please enter unfolded mode" when folded

The user: "I have an iPhone Duo. Update the game to support the iPhone Duo. The game should only be
playable in unfolded mode so add a "please enter unfolded mode". The game should auto detect when it's
an iPhone Duo, if that's possible"

**Research:** Apple's foldable came out in September 2026, after this agent's training. The sources were
found by web search. The pages themselves weren't reachable from here (apple.com and dev.to don't
resolve), so these figures are from the search results, where two sources agreed:
- **Screens:**
  - inner (unfolded) 7.6", **1878 × 2670 px**, 430 ppi;
  - outer (folded) 5.4", **1398 × 2034 px**, 460 ppi.
  - Sources: Apple's tech specs (support.apple.com/en-us/148588, apple.com/in/iphone-duo/specs) as
    quoted in search results; MacRumors' iPhone Duo roundup.
- **What Safari tells a page** (a DEV Community article, "Apple shipped a foldable iPhone. Safari still
  can't tell you it folded", seen only as a search summary):
  - no viewport segments and no fold API;
  - the scale (points) isn't published; about 3× gives ~626 × 890 pt unfolded and ~466 × 678 pt folded.
  - Safari's user agent says only "iPhone", never the model.

**Detection** (`client/src/device/foldable.ts`), using the screens' shape:
- **It's a Duo** if the user agent says iPhone and the screen's long side over its short side is
  **under 1.65**. Both Duo screens are about 1.42–1.46; every other iPhone is 1.77 (SE) or about 2.17.
  This works at any scale.
- **Unfolded** needs both of these. Requiring both means a fold Safari doesn't report in `screen` is
  still caught by the page size.
  - The screen's short side in device pixels (CSS × devicePixelRatio) is at least 1640 (inner 1878,
    outer 1398).
  - The page's long side is at least 760 CSS px (inner ~890, outer ~678 at 3×; the outer stays under
    either way at 3×).
- **Kept current** on resize, orientationchange and visualViewport resize, plus a 1 s poll, since a
  fold might fire no event.
- **Settings → Device → "iPhone Duo":** Auto / Yes / No, for when Auto gets a phone wrong. Under
  Auto it says what it detected.
- **Dev:** `?duo=folded` or `?duo=unfolded` pretends to be one.

**Folded:**
- A full-screen "**Please enter unfolded mode**" with a phone opening like a book. It sits above
  everything, the rotate screen included.
- Folding mid-game pauses it, as leaving the page does. The screen goes away by itself when the phone
  opens, and the game waits on the pause menu.

**Unfolded layout:**
- Sideways the inner screen is about 890 × 580 with Safari's bars, so it's taller than the phone rules
  (max-height 430) and narrower than a computer.
- A new layout for touch screens under 1000 wide and over 430 tall: a smaller radar (220 × 176), and
  the QB's tip kept clear of it.
- Without this, the radar covered the end of the scoreboard and the tip.

**Checked:**
- 7 unit tests (`foldable.test.ts`):
  - Apple's figures at 3× and 2×;
  - a fold Safari reports late;
  - unfolded in portrait;
  - all twelve current iPhone screen shapes are not Duos;
  - iPad, an Android foldable and a computer are not Duos;
  - the setting.
- `scripts/shoot.mjs` gained `duo` (890 × 580, screen 626 × 890 at 3×, iPhone user agent) and
  `duofold` (678 × 420, screen 466 × 678). The detection runs on its own there, with no `?duo=`:
  - `duo` plays;
  - `duofold` shows "Please enter unfolded mode";
  - the ordinary `phone` size is left alone.

**Not verified:**
- **Not tried on a real iPhone Duo.** The scale Safari uses there, whether `screen` changes on a fold,
  and whether a fold fires `resize` are inferred, not measured.
- If Auto misjudges the phone, the setting fixes it. The thresholds are in `DUO`.

**Rejected:**
- **User-agent model detection.** Safari doesn't name the model.
- **Device Posture API / viewport segments.** Safari doesn't implement them, per the article above.
- **A playable folded mode.** The user asked for unfolded only.

## D101: iPhone Duo fix: the real unfolded screen was called folded

**What happened.** On the user's iPhone Duo, unfolded, the game showed "Please enter unfolded mode". Their
screenshot is **2000 × 1407 px**, sideways. D100 used **1878 × 2670** from search results, which was wrong,
and it called the phone unfolded only when the screen's short side was at least 1640 device pixels. 1407
fell short of that.

**Choice:**
- **Measured from the real phone, not searched.** The inner screen is 2000 × 1407 (aspect 1.42), so an
  iPhone squarer than 1.65 is still a Duo.
- **Unfolded** means all of these:
  - the screen is squarish;
  - its short side is at least **1300** device pixels;
  - its short side is at least 85% of the biggest this device has shown;
  - the page's long side is at least 70% of the biggest this device has shown.

  The device remembers that it is a Duo, and those biggest sizes, in localStorage (`efb3d.duoSeen`).
- **Nothing depends on the outer screen's size.** That size is unknown, since D100's figure for it came from
  the same wrong source.
  - A small squarish outer screen counts as folded the first time.
  - An ordinary phone-shaped outer screen counts as folded once the phone has been seen unfolded. Before
    that, it plays as an ordinary iPhone.
- **"It's unfolded: play anyway" button** on the unfold screen. It sets Settings → Device → iPhone Duo to
  "No". The unfold screen covers everything, Settings included, so before this button a wrong guess locked
  the player out.
- **The numbers the detection used** (screen, scale, page) are shown small on the unfold screen, so a wrong
  guess can be reported.
- **Smaller radar on a narrow, squarish touch screen.** At Safari's 3× the inner screen is about 667 pt wide.
  The radar now sits below the scoreboard, at 180×144, when the screen is at most 760 wide and at least 431
  tall.

**Rejected:**
- **Just lowering 1640 to 1300.** A squarish outer screen of 1300–1400 px would then count as unfolded.
  Comparing with the biggest size seen catches that once the phone has been opened.
- **Trusting more spec figures from search.** That is how D100 went wrong.

## D102: Jet sweeps for a human receiver, a slower QB, ends let through, punt catches on phones, the midfield logo, stunned blockers

The user's five requests, one at a time.

**1. "When playing as WR, if there is a jet sweep play there should be a 75% chance you are the one
running it."**
- On a jet sweep, if the human's receiver is on the field and isn't the jet man, he swaps spots and roles
  with him 3 times in 4.
- The swap uses the game's own random numbers, so online games stay in step.
- The motion runs on its own, as it does for anyone. After the snap the QB hands off when the jet man
  passes him, as he does for a computer runner.
- `jet-human.test.ts` checks that he is the jet man about 75% of the time over 40 seeds, and that he gets
  the handoff.

**2. "The qb is still way too fast; if the qb drops back too far, the DE should automatically be let
through, same with rolling out to the left or right."**
- **The human QB's pace** (`POCKET_HUMAN`):
  - 0.5 of his speed in the tackle box and 0.68 outside it (D95 had 0.62 and 0.9);
  - the slowdown now starts at 0.3 s after the snap and is full by 0.8 s (D95: 0.6–1.2 s).
  - Sprinting straight back for 2 s now covers 5–10.5 yd, where it used to be about 14.
- **The computer QB's pace** (`POCKET`): 0.55 and 0.75, with D95's timing kept.
  - Its drops are timed to its reads, and the human's earlier slowdown made it throw late: completions
    fell from 72% to 63% and interceptions tripled.
  - With these numbers, in the lab run (480 plays): 71.9% completions, 7.8 yards per attempt, 4.5% sacks.
    Before: 71.7%, 8.9, 5.3%.
- **Ends let through** (`qbEscape` in engage.ts):
  - Too deep: more than 2.5 yd past the play's own drop point (QB depth plus drop), and at least 8.5 yd
    behind the line. Both ends are let go.
  - Rolled out: more than 7.5 yd wide of the ball. Only the end on that side is let go. That's how a real
    bootleg works: the play-side end is the one who gets home.
  - Nobody picks a loose end up again while the QB stays out there.
  - The lab result for the computer was unchanged, because computer QBs don't go that deep or wide before
    they throw.
- **Rejected:**
  - Freeing both ends on a rollout.
  - A 6.5 yd rollout line. Rolling toward the end, the QB was caught 0.2–0.9 s later on almost every play
    (16 of 18).
- `scramble.test.ts` checks the zone defenders closing on a running QB. It turns the rollout release off,
  since that test is about the coverage, not the rush.

**3. "On mobile during punts, the catch radius of punts should be larger."**
- New field `PlayerInput.touch`, set by the client while touch controls show and passed through online
  play.
- A human on a touch screen catching a punt gets +0.9 yd of hand reach (`PUNT_TOUCH_REACH`). Normal reach
  is about 0.75 yd with his hands up.
- How well he catches it still depends on how far he stretches, so a fingertip grab is still riskier.
- Kickoffs and passes are unchanged. The request was punts only.

**4. "Team logos should be in the middle of the field like real life."**
- The home team's badge is painted at midfield, 12 yd across, turned to face the sideline like a real
  one.
- The badge is the game's own team logo (D13): a rounded square in the team's color, bordered in its
  second color, with the abbreviation in white.
- No real logos. The standing rule is "no logos or sponsor names (colors and shapes only)", and the game *(Superseded by D103: the user allows real logos anywhere.)*
  has no art for them.

**5. "When playing as a DE, over powering or swim moving a OL should stun them, they shouldn't be able to
reblock immediately."**
- When a human lineman beats a blocker with a bull rush or a swim:
  - the blocker is stunned for 1.6 s after a bull rush, 1.3 s after a swim (`RUSH_STUN`);
  - while stunned he moves at 35% speed and can't block anyone;
  - no other blocker can pick up the rusher for 1.2 s (it was 0.7 s).
- A spin, a computer rusher's win, and a linebacker or DB fighting off a block are unchanged.

## D103: Real team logos

**The user, 2026-12-14:** "You can use real logos whenever and wherever you want, update that rule and update
the game." This replaces the old rule: "no logos or sponsor names (colors and shapes only)". The decisions
that stated it are marked as superseded. Sponsor names weren't mentioned, so they stay out.

**Where the logos come from:**
- The npm package `nfl-team-logos` 1.5.0 (ISC license; the logos themselves are the teams' and the NFL's
  marks). It ships each of the 32 logos as a compiled React component.
- `scripts/logos-from-npm.py` reads those files as text, without running the package's code, and rebuilds
  plain SVG files: `client/public/logos/<ABBR>.svg`, 32 files, about 400 KB in all. They load only when
  shown.
- All 32 were rendered on a contact sheet and checked by eye. The first pass broke the 49ers' "SF": the
  script turned `\r` in the drawing data into the letter r. That was fixed and the sheet checked again.
- Rejected sources:
  - nflverse's square logos: zoomed-in crops, not the whole logo.
  - ESPN and Wikipedia: their hosts are blocked from this machine.
  - `react-nfl-logos`: its files are in a different form.

**Where they show:**
- **Team badges** (main menu, team picker, roster): the logo on a light tile bordered in the team's color.
  A team without a logo (free roam's HOME / AWAY) keeps the old badge.
- **Scoreboard:** a small logo on a white disc beside each abbreviation. The abbreviation is now dark on a
  light chip; the away team's white "BUF" on a white chip was unreadable before.
- **Midfield:** the home team's real logo, up to 15 yd along the field and 11 yd across, turned to face the
  sideline. It's painted onto the field texture once the image loads. D102's badge stays for teams without
  a logo.

**Not done yet** (allowed now; tell me if you want them):
- Helmet decals. The players are instanced meshes, so a decal needs a texture atlas; that's a bigger job.
- Logos on the stadium walls and end zones. The end zones keep the city and nickname, as most NFL fields
  do.

`client/src/render/logos.test.ts` checks that every team has its file, that each file is an SVG with a
viewBox, and that no script or outside link is in it.

## D104: Wheel routes blue the whole way; a red primary route on every passing play

The user asked (2026-12-14): "Routes that are wheel routes should be blue the entire way, also every play on
offense should have a primary route, this only modify plays with current primary red routes".

**How I read it:**
- "This only modify plays with current primary red routes" was read as *don't change plays that already
  have a red primary; only add one to plays that are missing it*. Plays that already had a red route keep
  the same one.
- "Every play on offense" was read as every **passing** play: pass, play-action and screen. Run plays draw
  no red read, because the ball isn't thrown, so they're unchanged.
- Rejected readings:
  - Changing only plays that already have red: that would contradict "every play should have a primary".
  - Giving runs a red route: on a run, a red line would tell the human receiver they're the target when
    they aren't.

**What changed:**
- **Wheel routes** are drawn in the motion blue (#2f9bff) from the snap to the end of the route, on the
  play-call cards and on the radar. A wheel is never the red primary.
- **The red primary** goes to the play's first read (on a screen, the screen target), skipping blocks and
  wheels. 19 of 146 passing plays had none: 15 hand-made plays (Slant-Flat, Smash, Four Verts and others)
  and 4 from E-Football-Two. The colors are set once, in `colorPlays()` in `sim/src/plays/playbook.ts`.
- **Wheel shapes in the E-Football-Two plays** are now named "wheel": out to the flat, then up the
  sideline at least 12 yards. Before, only HB Motion Wheel's back was called a wheel. The change found the
  out-and-up routes in 7 plays (Levels Out, Y Curl, Mesh Spot 3, Inside Cross, Stick 4, Flood, Shift Verts
  X Drag). Their paths are the same; only the label and color changed.

`sim/test/route-colors.test.ts` checks all three rules: every passing play has a red route that isn't a
block, every wheel is blue in the play art, and every red route from E-Football-Two that wasn't a wheel is
unchanged.

## D105: The online screens restyled as a match lobby; Cincinnati's city on every side

The user (2026-12-14): "Improve the UI for the online rooms, make it look like a professional game company
designed it" and "The bengals stadium should have more city buildings filling up the empty spots".

**Online screens** (`client/src/ui/OnlineLobby.tsx`, the "Online" block of `client/src/index.css`):
- **Behind both screens:** the 3D stadium from the main menu, darkened. Before a room it's your saved
  matchup's stadium; in the room it's the home team's, and it rebuilds when the host changes a team.
- **Top bar on both screens:** a back pill, a centered title, and a status light (green "Online", amber
  blinking "Waking server", red "Offline"). The raw server address moved into the light's tooltip and
  the note shown when you're not connected.
- **Before a room:**
  - a player card with your initials and your name;
  - two tiles: **Host** (create a private room) and **Join**, with four letter boxes for the code;
  - a line of three short facts.
- **The room:**
  - The room code is a chip that copies itself when clicked.
  - The two teams face each other with a VS badge. Each panel has the logo, the name, "Home · 1/3", and
    the uniform shown as a kit.
  - Each panel lists 3 slots: players have initials, HOST / YOU / RECONNECTING tags and their two
    positions; empty slots say "Open spot · Computer plays".
  - Your positions are two segmented controls.
  - The footer has the quarter length, the player count, and a big START GAME for the host. A guest sees
    a blinking "Waiting for the host to start".
- Nothing about how rooms work changed: the same events and the same rules.
- Rejected:
  - A full-page redesign with new routes or modals: more risk to the tested online flow for little gain.
  - Keeping the 2D green gradient: the 3D stadium makes it feel like a game's lobby.

**Cincinnati's city** (`cityRing` on `CIN_STACK`, `cityRing()` in `StackedStadium.tsx`):
- Before, the city stood only beyond the north end and in part of the south row. Behind the sideline stands,
  the corners and the south-east was flat grass.
- Now:
  - three rows of blocks down each side, taller away from the stadium, with gaps for cross streets;
  - the whole south row;
  - two landmark towers with stepped tops;
  - the Ohio River to the south, with Covington's lower riverfront across it.
- Paycor Stadium really sits between downtown and the river, with the Banks district beside it.
- The buildings are all in the one instanced mesh the skyline already used; the river adds one mesh. Only
  Cincinnati changed. Other stadiums with a skyline keep theirs.

## D106: Situational play calling, judged by each play's shape

The user (2026-12-17): "Ai play calling needs to be drastically improved on both sides. Why are we
calling cover four on 1st and goal from the 1. Why are we calling four verts on 4th and 1".

**Why it happened:** the coach weighed plays by a few tags. Four Verts had no tag that said "not on short
yardage", and Cover 4 kept 5 of its 11 weight points at the goal line, so both came up now and then.

**What changed** (`sim/src/ai/coach.ts`):
- **Offense:** each pass play is measured by its route depths: where each route is usually caught (a table
  of the route tree; authored E-Football-Two paths by their own depth), and its first read.
  - 3rd/4th down: routes that reach the sticks (and not 15+ yards past them) raise a play's weight; a play
    with none falls to almost nothing (×0.02 when 5+ yards are needed). A first read at the sticks counts
    most.
  - 3rd/4th & short: a play with only deep routes, or 3+ routes of 15+ yards, is ×0.01–0.02.
  - Inside the 10: routes that don't fit in the end zone don't count.
  - Runs by scheme and formation: power/dive/inside zone from under center on short yardage (heavy sets
    at the goal line), draws on long yardage, no sweeps or draws on 3rd & 1.
- **Defense:** each call is measured by its shape: how many play deep, one high safety or two, how many
  rush, man or zone. Each call's ordinary frequency is now on the call itself (`freq`), so new calls
  (D107) plug in.
  - Goal line (3 yd or less): two-deep and three-deep shells are ×0; the goal-line call, man and pressure
    are up.
  - 3rd/4th & short: two-high shells ×0.06.
  - 3rd/4th & long: deep coverage up, zero-deep down, light fronts up.
  - A lead late: deep zones, no Cover 0.
- The run/pass split (`passRate`) is unchanged.

**Checked by `sim/test/playcalling.test.ts`** (thousands of calls per situation):
- 1st & goal at the 1: never a two-deep coverage, never Cover 4; the goal-line call 30%+.
- 4th & 1: Four Verts never; plays with 3+ deep routes under 0.3%.
- 3rd & 12: passes with no route at the sticks under 3%; the first read at the sticks 60%+.
- 3rd & 1: draws, sweeps and outside zone under 15% of runs.

`devRecall` (sim) and `window.__recall` (dev builds) call the next play again after a test sets the
situation in the huddle (`scripts/drive-d106.mjs`).

## D107: More defensive formations, and the calls out of them

The user (2026-12-17): "There's only 18 plays on defense. While the plays are fine, there should be way
more formations than the ones we currently have and different defensive plays out of those formations".

**Fronts** (`FRONT_ROLES`, `FRONT_NAME` in `sim/src/plays/defense.ts`; research in SCHEMES.md):
- Before: two fronts, 4-3 and Nickel 4-2-5, and 18 calls.
- Now nine fronts: 4-3, 3-4, Nickel 4-2-5, Big Nickel, Dime 4-1-6, Quarter 3-1-7, Goal Line 5-3,
  46 Bear and 3-3-5 Stack.
- New roles: the nose tackle (NT), 3-4 outside linebackers (OLB_L / OLB_R, edge rushers that keep
  contain like ends), the dime back (DB) and a third safety (S3).
- The roster has enough bodies for every front (3 DE, 3 DT, 4 LB, 4 CB, 3 S).
- Where each role lines up is one function, `alignRole`, used by the game setup and the play cards
  alike, so the card always matches the field.

**Calls:** 23 new, 41 in all (the 18 old ones are unchanged):
- 3-4: Cover 3, Cover 1, Quarters, Edge Fire, Double A Gap.
- Dime: Cover 3, Quarters, 2-Man, Blitz, Sim Pressure.
- Goal Line: Zero, Zone, Man.
- 46 Bear: Blitz, Cover 3.
- 3-3-5: Cover 3, Stack Fire, Cover 1.
- Big Nickel: Cover 3, Quarters, Fire.
- Quarter: Prevent, Quarter Cover 3.

**When the coach calls them** (D106's shape rules, plus):
- Each call has its own base frequency.
- Light fronts (dime, quarter): up on 3rd & long, nearly never on 3rd & short.
- Heavy fronts (4-3, 3-4, 46, goal line): up on 3rd & short.
- The goal-line front: at the goal line and on a yard or less to go.
- Prevent: almost only to protect a lead late, or on 3rd/4th & 15+.
- At the goal line the menu now has three real choices (it had two in D106).

**Rejected:**
- Copying Madden's defensive book: a commercial game's playbook.
- More roles per front (a separate "Jack" linebacker, a "Star" nickel): more names with no gameplay
  difference in this engine.

**Found and fixed on the way:** during halftime, a human watching a kick from the sideline (his player not
on the field) sent no input, so he couldn't skip the break. His input now goes in under his own
player, offline and online (`runner.ts`, `room.ts`, `flow.ts`).

`window.__call(side, id)` in dev builds submits a call, for test scripts (`scripts/drive-d107.mjs`).

## D108: The computer QB plays for the sticks on 3rd and 4th & long

**The problem:** on 3rd & long the QB checked the ball down at once. His throw value was (chance it's
open)^1.6 × (yards + 2, with a flat +4 for reaching the sticks). A wide-open 3-yard dump beat a
contested 14-yard dig on 3rd & 12.

**The change** (`thinkQb` in `sim/src/ai/qb.ts`). A money down here means 3rd or 4th down with
need ≥ 5, where need = min(distance, yards to the goal). On a money down:
- **Short of the sticks:** a read short of the line to gain is scaled down, by (depth / need)². The
  floor is 0.22 on 3rd down and 0.10 on 4th down. A route a yard short keeps most of its value; a
  flat route on 3rd & 12 keeps about a quarter.
- **Reaching the sticks:** the bonus grows to 4 + need/2 (it was a flat 4).
- **Room to run:** "depth" counts the catch point plus up to 5 yards after the catch, scaled by how
  open the window is. A wide-open crosser 2 yards short still counts as a first-down throw.
- **The check-down still happens.** His bar for a throw still falls as the play ages and drops
  further under pressure. So he works the sticks reads first and takes the check-down late, or when
  the rush is on him.
- **4th down:**
  - No throwaways: an incompletion loses the ball just like a sack.
  - Under pressure, or after 3.4 s, he throws into a tighter window (margin > −1.0, not −0.6), or he
    runs if he has a lane, whatever his speed.

**Measured** (`runPlays`-style loop; 12 seeds × 40 plays per situation). "Past the sticks" means the
target is at the sticks or beyond when the ball arrives.

| Situation | Before | After |
|---|---|---|
| Coach's calls, 3rd & 8 | 32% | 44% |
| Coach's calls, 3rd & 12 | 24% | 31% |
| Forced dropbacks, 3rd & 12 | 12% | 18% |
| Forced dropbacks, 4th & 10 | 20% | 34% |

- Conversion rates held within noise: about 22–25% on 3rd & 12 and 44–46% on 4th & 10.
- The average release came about 0.3 s later.
- Sacks rose a little: the QB holds the ball longer, and on 4th down he no longer throws it away.

**Test:** `sim/test/sticks.test.ts`. It requires a past-the-sticks share above 27% on forced 4th & 10.
The old logic scored 23% on the same seeds and fails it.

**Rejected:**
- A hard rule ("never throw short of the sticks on 3rd & long"). Real QBs check down when nothing is
  there, and a hard rule would turn those plays into sacks.
- Re-ordering the progression to read the deep routes first. The play's read order is part of its
  design; value weighting gives the same result without rewriting 60+ plays.

## D109: Kick and punt returns: the returner, his blockers, and the coverage

**What was wrong** (measured over 120 kickoffs and 120 punts from fixed seeds, all computer players):
- **Kickoff returns** averaged 10.4 yd, so drives started at the receiving team's own 18. Under the
  dynamic kickoff the NFL averages about 26 yd a return, with drives starting around the 30.
  Three causes:
  1. The returner caught the ball standing still.
  2. He then drifted sideways. His lane choice valued open grass far above going forward, and on a
     kickoff the open grass is to the sides.
  3. Almost every tackle was made by a cover man nobody had blocked. Each blocker re-chose his man every
     tick, so two could take the same one, while the man in front of the returner ran free. And each
     aimed 2.5 yd in front of where his man was, so he backpedalled with him instead of meeting him.
- **A loose kickoff:** the computer returner walked up to it at about 1 yd/s, because the steering gain
  was 0.5. The coverage got there first: one test game started at the 2.

**The changes** (`sim/src/game/kicks.ts`, `sim/src/ai/carrier.ts`):
- **The catch on the move:** on a kickoff the returner sets up 3 yd behind the spot, then comes forward
  through the catch. A punt returner still just gets under the ball: a punt's flight is too fickle to
  time a run-up, and a fair catch is made where the ball comes down.
- **Upfield on a kickoff:** while the coverage is far off, any lane with 1.5 s of cushion counts the
  same, and the forward pull is stronger (0.9, up from 0.55). Not on punts: the gunners are on the
  returner as he catches it, so dodging matters more there.
- **Lane assignments:** when the ball is kicked, the coverage men nearest the returner are matched to
  the blockers left to right, one each. The men left over (the kicker, a backside cover man) are the
  returner's to beat. A blocker keeps his man unless a teammate has him, he's down, or he's behind the
  returner. Only then does the blocker pick the most dangerous free man, as before.
- **Meet him:**
  - The blocker aims where his man will be. He leads him by the time it takes to get there, at most
    0.7 s.
  - He aims a yard or less to the returner's side of the man, not up to 2.5 yd.
  - Punt return blockers aim a little further back (`PUNT_MEET`).
- **Touchbacks:** a computer returner who catches a kickoff in his end zone takes the knee, since a
  touchback puts the ball at the 35. A human still decides for himself unless he's 2.5 yd deep.
- **Loose kickoffs:** the returner scoops the ball at a run (steering gain 8, up from 0.5).

**After** (same seeds):

| | Before | After |
|---|---|---|
| Kickoff return | 10.4 yd | 22.1 yd |
| Kickoff: drive starts at | own 18 | own 32 (touchbacks counted at the 35) |
| Punt return | 9.5 yd | about 12 yd (median 10.6) |
| Punt return TDs | — | about 1 in 80 returns (NFL: under 1 in 100) |

So the return side is now a little better than real life on punts, which is what the user asked for
("AI blockers on punts need to be improved").

**Tried and rejected:**
- **The kicker or punter as a deep safety** who hangs back and only comes up once the returner is
  through. Punt return TDs went from 0 to 10–13 in 120. The punter runs down behind the coverage
  anyway, so he already is the last man, and he makes many of the saving tackles.
- **Contain:** the outside cover men coming down outside the returner's shoulder. It made punts worse
  (4 TDs in 120) and kickoffs no better: the returner beat the contain man inside.

**Found and fixed along the way:**
- **The kneel-down** (victory formation) now goes down 0.3 s after the snap, not 0.45 s. A defender who
  beat the snap could tackle the QB first, and the kneel-out test caught it.
- **Six seed-based tests** shifted, because the kicks now play out differently and the random stream
  after them moves. Each was checked against the old code before it was changed:
  - The jet-sweep share test now uses 80 seeds instead of 40. Over 160 seeds the share is 69%.
  - The shove test uses 24 seeds instead of 8. Shoves: 9 now, 11 with the old code.
  - The scramble test uses 20 seeds. Its bound on the nearest zone defender's distance is now 10 yd: the
    average sat right at 9 with the old code too (8.96). The gain bound (< 9 yd), which is the point of
    the test, is unchanged.
  - The two-human-receivers test now accepts the first two receiver spots of the formation called (X and
    the slot in a bunch), not only X and Z.
  - The call-for-the-ball and punt-returner tests pass again as they were.
- **New test:** `sim/test/returns.test.ts`, with 60 kickoffs and 60 punts. The kickoff test fails on the
  old code (12.7 yd a return).

## D110: The QB's receiver numbers in the radar

The user asked: "As QB, on the mini map in the top right, the numbers should also be in the player
circles of the respective players."

**The change:** the radar draws each receiver as a yellow disc holding his throw label, from the same
`iconLabels()` as the 3D icons over the receivers (`PlayAids.tsx`, now exported): the key on a
computer, 1–5 on a phone. A man kept in to block is grey, like his 3D icon. The discs show from the
pre-snap until the throw or handoff, the same window as the icons.

**Rejected:** jersey numbers in every circle. At the radar's size, 22 two-digit numbers are
unreadable, and the throw number is the one that matters to a QB. "The numbers" in the request reads
as the throw numbers he sees over the receivers.

## D111: A longer handoff reach with a human in it; the "you have the ball" badge

The user asked: "Increase the range to accept handoffs and jet sweeps, when you have the ball a little
ball indicator should appear in the bottom right."

**Reach:** handoffs and jet sweeps share one exchange check in `live.ts`. It now reaches 1.8 yd when the
back or the QB is human (`HANDOFF_REACH.human`), up from 1.15. In first person the mesh point is hard
to judge, and missing it by a step used to leave the QB keeping the ball. Two computer players still
mesh at 1.15, so their exchange keeps looking like a real one.

Rejected: raising it for everyone. The ball would visibly jump almost two yards between computer
players on every run.

**Badge:** a small football in a gold-edged chip, shown while the ball is in your hands during a play
(runs, catches, returns, interceptions). It sits bottom right on a computer. On a phone the action
buttons take the corner, so it sits just left of them, clear of the stamina bar.

Test: `sim/test/handoff-reach.test.ts`: a human back gets the ball at 1.6 yd and not at 2.2.

## D112: Run to the catch in any direction; steer before the catch (phones)

The user asked: "Right now the auto movement on mobile only works if you hold forward, if toggled on it
should work in any direction. Add a setting for mobile that's like the auto turn on movement but before
you catch the ball."

**Any direction:** "Run to the catch" (D91/D95) is the assist heading the stick to where a pass thrown to
you, or a kick you're returning, comes down. Before, only the forward part of the stick ran you there;
sideways and back still strafed or backed up relative to that heading. Now, while the assist heading is
set, the stick pushed any way runs you to the spot, as hard as it's pushed (`InputManager.sample`).
Outside that moment, the stick works as before.

**Steer before the catch** (`assistSteerRoute`, on by default, under Phone assists): the "steer with the
stick" assist (a sideways stick also turns the view) now works before the catch too. It applies to a
receiver, back or blocker on offense while the ball is still in someone else's hands. Not the QB (he
aims), not on defense, not on kicks.

**Rejected:** the look assist turning you toward the QB automatically during the route. It would fight
the player over where he looks; steering keeps him in charge.

Tests: 2 new in `client/src/input/assist.test.ts`.

## D113: The QB claps on the snap, the motion and a fake count; the computer QB fakes the count

The user asked: "Both ai and human qb should clap when hiking the ball, they should also clap when fake
hiking it."

**The snap clap:** `snap()` gives the QB (human or computer) a clap gesture. The renderer draws one quick
clap, hands meeting in front, in the first 0.3 s of the play (`SNAP_CLAP`). The snap itself is not
delayed. Holding the snap back a quarter second for a clap first would change the feel of the hike key,
and every timing in the game is tuned to the snap coming at once. A hike that starts a pre-snap motion
(D96) also gets a clap, the way a QB signals the man in motion.

**The fake count clap:** the human QB's hard count (double-tap hike, D25) now claps too (`qbClap`). The
QB's gesture fades in the presnap by itself (the defense's gestures tick in `presnapLife`).

**The computer QB fakes the count too** (new). Before, only the human could hard-count. This happens only
when there's time on the snap timer, which means a human is reading the defense (6–14 s). The chance is
30% of plays, or 60% on 3rd/4th and 2 or less, the downs where real offenses lean on the hard count to
draw the defense offside. The fake comes at a random moment 1.2 s or more before the snap. It is the same
`hardCount()` as the human's: blitzers may show, a lineman may jump (offside), a road crowd may cause a
false start. The pick uses `hashGauss` on the play's noise, so it draws nothing from the game's random
stream unless it fires.

**Rejected:**
- Delaying the snap for a clap first (above).
- Fake counts in all-computer games (1.6 s presnap): nobody is reading, and they would only add fouls.

## D114: Nine more pre-snap motion plays

The user asked: "Use the official madden playbooks to add more plays with pre snap motions."

**Not copied from Madden.** Madden's playbooks are a commercial product: their play names, art and
layouts are EA's. Instead I wrote original plays on the motions every NFL offense uses, the same ideas
Madden's books are built from. Each one uses the D96 motion system (the hike starts the motion and the
snap comes when he gets there; jet motions are still flying at the snap).

| Play | Formation | Motion | Concept |
|---|---|---|---|
| Zip Snag | Gun Trips | Z zips in to a bunch | corner / snag / flat triangle |
| Return Motion Out | Gun Doubles | slot in, then back out | out, with slants inside |
| Zip Mesh | Gun Trips | X zips in tight | mesh crossers |
| Empty Motion Stick | Gun Spread | RB out wide (empty) | stick and flat |
| Jet PA Post | Singleback | Z jet | run fake, post / deep cross |
| Jet Fake Counter | Gun Doubles | Z jet | counter the other way |
| Y Across Power | Singleback | TE across behind the QB | power to the TE's new side, the guard pulls |
| FB Motion PA Flat | I-Form | FB out to the right | run fake left, corner over the flat |
| Slot Return Wheel | Gun Spread | slot in, then back out | wheel behind a slant |

That makes 15 motion plays. With that many in the pool, the coach's extra weight for a motion play drops
from ×1.5 to ×1.15, so they don't take over his calls.

**Checked:** each one, run 20 times by the computer offense (`motion.test.ts`, which now loops over every
motion play in the book), averages between 4 and 15 yards. None is broken or a cheat code.

## D115: Onside kicks: a real hop kick, and the coach's clock model for when to try one

The user asked: "Implemented onside kicks. Let the coach choose when to go for an onside kick if trailing
in the fourth quarter and do research."

**What was there:** onside kicks existed (D-earlier: "trailing by 1–16 late in the 4th"). The kick was a
soft lob that landed on the receiving hands team, and the kicking team had to stand still until it
landed. Measured: **0 of 200 recovered.**

**Research** (NFL-RULES.md §7, with sources):
- Declared onside kicks under the dynamic kickoff are recovered about 6% (2024) and 9.6% (2025) of the
  time.
- Surprise is gone, so kicking deep is right whenever the clock allows a comeback after a stop.

**The kick (kicks.ts, `ONSIDE`):**
- A hop kick: driven into the turf 3–4.5 yd out, it pops up 2.5–4.5 yd high and comes down 10–15 yd away.
- Both teams go at the kick: it's the traditional onside alignment, not the dynamic kickoff's hold.
- The receiving team's two nearest men go for the ball (the hands team); the rest block.
- The kicking team chases it and may catch or scoop it only past 10 yards.
- A bouncing ball can squirt away from the man trying to scoop it (`muff`, less likely with good hands).
- **Measured: 12.75% recovered** (51 of 400 kicks over two sets of 200 seeds). That's a little above the
  NFL's recent 6–10%, so trailing late still has some life.
- Rejected:
  - A pop of 7–9.5 yd/s (6.5% recovered): too close to hopeless for a game.
  - 8.5–11 yd/s (23.5%): far above the NFL.

**The coach (clockplan.ts, `onsideDecision`):**
- Only when trailing (by at most 3 scores) in the 4th quarter or overtime.
- He needs `ceil(behind / 8)` scores. Kicking deep, each score first needs a defensive stop: three plays
  and a punt, with the clock run down between them unless his timeouts stop it. The 1-minute warning
  counts as one free timeout.
- He kicks deep if `clock ≥ scores × (stop + 75 s drive)`; otherwise he goes onside.
- Examples:
  - down 7 with 3 timeouts: onside under ~1:39;
  - down 7 with no timeouts: onside under ~2:16;
  - down 14 with 3 timeouts: onside under ~3:18.

**Rejected:** a human onside choice. The user asked for the coach's decision; a menu for the human
kicking team could come later.

## D116: A quick snap keeps the shown clock; no intentional grounding

The user asked: "Snapping the ball shouldn't accelerate the clock on offense, that's only if you ready up
on defense / Remove the intentional grounding call from the game."

**The clock:** after an in-bounds play, the between-plays runoff (D17/D79) comes off `sit.clock` at the
whistle, and the scoreboard counts down to it in real time.
- **Before:** at the snap the scoreboard jumped to the full runoff, so a quick snap on offense saved
  nothing; the clock seemed to run fast.
- **Now** (`keepShownClock`): with a human on the field, the snap comes at the time the scoreboard shows,
  and the unused part of the runoff comes back. This is the same rule a timeout already used. A
  hurry-up offense saves time, as in the NFL.
- Only a human **defender's** Ready still runs the clock fast to the full runoff (`defenseReadied`). A
  human receiver's or back's Ready no longer does.
- All-computer games keep the full runoff, so they still take the same number of snaps.

**Intentional grounding (D71) is removed:** the flag type, the throw snapshot, the check where the ball
lands, and the penalty enforcement. The computer QB still throws it away near a receiver at the sideline
(it just looks right).
- `grounding.test.ts` became `no-grounding.test.ts`: the throw that used to be flagged (in the box, under
  pressure, nobody near it) is now just an incompletion with no flag.

## D117: Coming back to the game keeps it full size (iPhone Duo)

The user: "Leaving the duo when in unfolded and joining back makes the screen smaller and collapse."

**Likely cause** (not reproduced; there's no Duo or Safari here): after a return from another app or the
lock screen, iOS Safari can leave the layout viewport stale and smaller. The game's layers are
`position: fixed; inset: 0` and `height: 100%`, and they follow it until something lays the page out
again. The 3D canvas measures itself only on a resize.

**Fix** (`client/src/device/viewport.ts`, started in `main.tsx`):
- The real visible size, from the visual viewport, goes into `--app-w` / `--app-h`.
- The root, the game layer and the canvas's container are sized from those variables. Before the script
  runs they fall back to 100%.
- When the page comes back (visible again, `pageshow`, focus, orientation change), it is measured again
  at 0, 60, 250, 600, 1000 and 1500 ms. Each time it scrolls back to the top and sends a `resize`, so the
  canvas re-measures as well.

**Checked:**
- A Playwright run (`scripts/drive-d117.mjs`) at the Duo, desktop and phone sizes:
  - shrink the page to 60%, mark it hidden, restore it, mark it visible;
  - the root, the game layer and the canvas come back to the full size (e.g. 667×440 on the Duo size);
  - the layout looks right in the shots.
- But Chromium recovers by itself anyway, so this shows the fix breaks nothing, **not that it fixes the
  Safari bug.** That needs the user's phone.

**Rejected:** reloading the page on return. It would lose the game.

## D118: Instant replays of big plays

The user asked: "There should be instant replays available of big plays (touchdowns, interceptions, run
plays of 20+, pass plays of 40+)."

**What counts:** a touchdown (scrimmage or return; "Pick six" if intercepted), an interception, a run of
20+ yards, a completed pass of 40+ yards (`bigPlay` in `client/src/game/replay.ts`).

**How it works (offline games):**
- **Recording:** the runner records each live sim step, plus 1.2 s after the whistle. Only what the
  renderer draws is kept: the on-field players' positions, facing, motion and pose fields and gestures,
  and the ball. A full state copy is 85 KB a step (68 players with the benches), about 50 MB for a long
  play, so it isn't recorded whole.
- **Playback:** 1.3 s into the dead ball (the result is on screen first), the sim stops. A copy of the
  game state is shown frame by frame, interpolated, at normal speed, with the last 1.6 s before the
  whistle in slow motion (0.45×). Then the real game carries on exactly where it was; replays never
  touch the real state. The longest replay is the last 13 s of a play.
- **Look:** a TV camera on the press-box sideline, a little behind the ball, with a 48° lens. Letterbox
  bars, a "● REPLAY · TOUCHDOWN" tag, and the human's own player visible. The HUD is hidden.
- **Skip:** tap or click anywhere, or press Enter, Space or Esc.
- **Setting:** Settings → Gameplay → "Instant replays" (on by default).

**Online:** no replays. The server runs the game and wouldn't wait for one player's replay. They could
come later as a server-side pause like D92's.

**Rejected:** a replay from the player's own eyes. First person is the game itself; a replay is for
seeing the whole play.

## D119: Celebrations after touchdowns and interceptions (2026-12-17)

The user asked: "After a touchdown or interception the game should enter celebration mode. If a player is
the cause of this, they should get 5 seconds to select one of four dances. It should then send everyone
into third person on the player as they emote. Teammates can also join in on the dance. If a teammate
joins in they shouldn't just teleport, you should see them jogging over and joining in. If an AI is the
cause, after 1-3 seconds random. Have them enter it by randomly selecting a dance. ... Players can still
move during", with a list of 18 Fortnite dances.

**Who is the hero:** the ball carrier at the whistle of a touchdown (scrimmage, return, pick six), or of
an interception. Not a two-point try. Not a play a penalty wiped out (the celebration starts after the
penalty is enforced).

**The pick:** four of the 18 dances, drawn at random. A human hero gets 5 s to pick: tap a button, click
it, or press 1–4. With no pick, one of the four is chosen at random when time runs out. A computer hero
picks one of his four after 1–3 s (random). A hero who went down in the end zone gets up first.

**The dance:** 7 s, the same dance for everyone in it, in time with each other. Everyone's camera
(online too: it's in the shared state) goes to a third-person camera circling slowly in front of the hero
with a 50° lens. The human's own body is drawn, and the crosshair and the assignment chip are hidden. A
banner shows "TOUCHDOWN · #2 DJ Moore · Griddy".

**Teammates:** one to three computer teammates within 20 m run over (6 m/s, each setting off 0.25–1.6 s
after the whistle) to spots beside and behind the hero, and start dancing when they get there (if the
dance has started). They run from the whistle, not from the pick, so they're there for most of it. A
human teammate presses Join (button, J or 1) and is jogged over the same way, or walks there himself.

**Moving:** any human can walk or run around during the celebration. A dancer who moves keeps dancing
from the waist up while his legs run.

**Skipping:** after 1 s of dancing, the hero (a human) can skip with Space or the Skip button. When the
hero is the computer's, any human can skip.

**The dead ball waits** for the celebration, then 1.2 s more. The instant replay (D118) comes after the
celebration, not during it.

**The dances** are drawn in code from the same pose targets as everything else (Players.tsx
`dancePose`), each a few seconds' loop of the move's signature: the Floss's swinging straight arms, the
Griddy's heel skips and goggles, the Worm's wave along the ground, the Sneeze's wind-up and fold, and so
on. They are simplified: the rig has no wrists or fingers and no hip turn apart from the shoulders'.
"Best moves" in the user's list was taken to mean the emote "Best Mates".

**Determinism:** the celebration rolls its own dice, seeded from the game's without advancing them, so a
seeded game plays the same with or without one (the seeded game tests depend on that).

**Rejected:**
- Freezing everyone during the dance: the user said players can still move.
- Teleporting teammates into place: the user said no.
- A dance picked by the human for a computer hero: the user said the computer picks.

## D120: Graphics pass (2026-12-17)

The user asked: "improve the graphics as much as you can and provide before and after pictures." The
pictures are in `docs/graphics/` (each one is before on the left, after on the right; made with
`scripts/drive-gfx.mjs`).

The target is still a mid-range phone (CLAUDE.md), so everything here either costs nothing on a phone
or is only on where the GPU can take it:

- **Real sun shadows, on computers** (and on a phone set to Sharp). Players and the ball cast them onto
  the field. One 2048² shadow map covers a 64 m square that follows where the camera looks, snapped to
  whole texels so it doesn't shimmer. Further away, and on phones, the soft blob under each player stays
  (at half strength where real shadows are on, as contact shading). The cost is one extra depth pass of
  the players (~14 draw calls).
  - Rejected: a shadow map over the whole field. At 120 m × 53 m it was too blurry to read.
  - Rejected: shadows from the stadium. A large extra cost for shade on the stands only.
- **Light:** a warm sun (`#fff1dc`), stronger (2.0, was 1.6) against a weaker, cooler sky light (0.9,
  was 1.35). The players get light and shade sides and the shadows read. Free.
- **Helmets shine:** Phong highlights on helmets, a metal glint on face masks, a satin sheen on pants and
  shoes. Jerseys, skin and socks stay matte Lambert. Same draw calls; a little more shading work on those
  parts.
- **Grass grain:** a small tiled texture of blades and clumps (256², repeated every 1.4 yd) multiplies
  the field's colors, so the turf at your feet has grain instead of a blur. It averages to 1, so from far
  away nothing changes. One extra texture read on the field; no extra draw call.
- **Field colors:** a deeper, less neon green with slightly stronger mowing stripes. Painted lines now
  take light and shadow too: they were unlit and glowed through shadows.
- **Vignette:** a soft CSS darkening at the edges of the 3D view (not the HUD), like a broadcast lens.
  It costs the 3D scene nothing.
- Rejected: post-processing (bloom, SSAO, color grading passes). Each is a full-screen pass, too much
  for the phone target.

## D121 — Defensive playbook editor in the main menu (2026-12-17)

The user asked to "edit the zones of any defensive play" from the main menu.

- **Main menu → Playbook** opens a screen with every defensive call (grouped by front), the call drawn on
  a field, and a panel for the selected defender. Tap a defender to give him **Rush/Blitz, Man, Spy QB or
  Zone**; for a zone, pick one of the 18 named zones or **drag its bubble anywhere** (x within 25 yd of
  the middle, 1–24 yd deep, half-yard steps).
- **A dragged zone is a custom spot**: the job keeps the nearest named zone (so its color and "deep or
  not" still mean something) plus an exact `x`/`depth`. The sim drops the defender to that exact spot;
  calls are still mirrored to the strength of the offense, so a spot on the left is on the weak side.
- **Edits change the call itself** (`customizeDefense` in the sim rewrites `DEF_CALLS` in place and
  re-derives the man/zone/blitz tag and the number of deep safeties). So the AI and the human play-call
  cards both use them, and the play-call card shows the new drawing.
- **Saved in localStorage** (`efb.defEdits.v1`) on this device. "Reset play" and "Reset all" go back to
  the book as written; a job set back to the original is dropped from the edits.
- **Online games ignore the edits.** The server runs the book as written, and both players must see the
  same calls, so the client turns edits off on the online screens and back on when you leave them.
  Rejected: sending edits to the server (two players' books would differ, and it needs server checks).
- Rejected: editing routes of offensive plays too (not asked for), editing alignments (the fronts' spots
  are shared by many calls and the run fits depend on them).

## D122 — Stadium viewer in the main menu (2026-12-17)

The user asked to "see every stadium" from the main menu.

- **Main menu → Stadiums**: the 32 teams down the left (logos), the chosen team's home stadium in 3D,
  its venue name, team and roof type at the top. Drag to orbit, scroll or pinch to zoom (drei's
  OrbitControls, already installed), and five camera spots: Sideline, End zone, Overhead, Field level,
  Upper deck, plus a slow auto-spin (on when you pick a team, off when you pick a spot).
- **The stadium is the game's own** (`Stadium`, `Field`, `SkyDome`), painted for the chosen home team with
  the next team in the list as the visitors (so the crowd has two colors, like a game day). The venue
  is remounted per team (keyed), because the field and stands read the team colors once, at mount.
  One WebGL canvas for the whole screen; switching teams doesn't make a new one.
- **Venue names** are a small table in the viewer (public facts, 2025 season); the Chargers and Rams
  both show SoFi Stadium, the Giants and Jets MetLife, as in real life.
- The Overhead spot is 46 yd up, under the roofs, so roofed stadiums (Dallas) aren't just a grey lid.
  Rejected: a true blimp shot from above the roof (shows nothing of a domed stadium).

## D123 — Dance studio in the main menu (2026-12-17)

The user asked to "see every dance" from the main menu.

- **Main menu → Dances**: all 18 touchdown dances (D119) in a list; the chosen one loops on your team's
  player in your home stadium. Prev/Next, **Solo / With the crew** (three teammates join, in the same
  spots as in a game) and **Full speed / Slow motion**. Drag to orbit, scroll or pinch to zoom.
- **The same code as the game**: the screen builds a still game (`newGame`), takes every player off the
  field except the dancers, and sets a celebration with the chosen dance; the game's own `Players`
  renderer draws it, through a small stand-in for the game runner. So what you see here is exactly what
  plays after a touchdown, and a change to a dance shows in both places.
- Rejected: a separate preview model or a video of each dance (two copies to keep in step).
- The main menu's three new screens sit in one row of small buttons under Settings, so the main
  buttons keep their size on a phone.

## D124 — Phones: LOOK becomes BALL CAM (2026-12-17)

The user: "On mobile, instead of look, it should be ball cam and it immediately tracks where the ball
is, whether it is still in the QB's hands or in the air."

- The phone's LOOK button (free look, D44) is now **BALL CAM**. Tap it while running a route or in
  coverage: the view swings to the ball at once (it's on the ball within about 0.1 s) and stays on it
  every frame: in the QB's hands, on the throw, through the air. The stick keeps running you on the
  heading you had when you tapped it (free look), so you can run a go route while watching the QB.
- It **overrides** the other phone look assists and the player dragging the view: a camera that
  "immediately tracks" shouldn't be pulled off by a stray thumb. Tap again to get your own view back.
  It works whether or not "Phone assists" is on in Settings.
- It ends when free look ends (a teammate catches it, or you do, or on defense the carrier is a runner
  past the QB); then the usual assists (follow the carrier) take over.
- Computers keep the old free look (the mouse is quicker than a phone thumb, and it was asked for phones).

## D125 — Only CALL calls for the ball (2026-12-17)

The user: "The game still mistakes actions like hand fighting, jumping and ball cam button for calling
for the ball."

Three ways a click became a call:
1. **Hand fighting:** after a shove, jam or rip there's a short cooldown; a click in it found no man to
   fight and fell through to "call for the ball". Now, while still in the fight (held up, or cooling
   down), a click is a fight click that waits, never a call (`humanJamClick`).
2. **Taps on the screen:** on a phone a short tap anywhere on the right half is a click (catch, block,
   swat). A thumb that just missed JUMP or BALL CAM tapped the screen, and the tap called for the ball.
   Now a tap within 28 px of any button does nothing, and a tap on open screen still catches or swats,
   but is marked `noCall`.
3. **The action button's label changes under the thumb** (SHOVE → CALL, HANDS → CALL). The press now
   carries the label it had: it can call only if it said CALL.

`PlayerInput.noCall` (sent online too, sanitized in the room) tells the sim a click may not call. On a
computer, a mouse click still calls (D75), and fight clicks in the cooldown no longer do.
Rejected: a separate CALL button (one more button on a crowded phone screen; the action button
already says CALL when a call is possible).

## D126 — Playbook: move defenders, choose whom they cover (2026-12-17)

The user: "allow me to change the positions of players, their assignments and even who they are
manned on."

- **Positions:** drag any defender on the playbook field to where he lines up (x from the ball, depth;
  half-yard steps; 0.5–22 yd deep). In the game he lines up there, and the pre-snap adjustments
  (man defenders walking over their man, apexing a slot) leave him where you put him. "Spot as drawn"
  puts him back.
- **Assignments:** as in D121 (rush/blitz, man, spy QB, zone anywhere).
- **Who he's on in man:** Auto (the old matching: nearest, by position fit) or a receiver counted the
  way coaches count, from the sideline in on each side: Left #1/#2/#3, Right #1/#2/#3, or the Back. Pick
  a chip, or tap the receiver on the field. In a game, those defenders get their man first; if the
  formation has no such receiver (Left #3 against two-by-two), he's matched automatically.
- Calls written for the strength (Cover 6, Cover 9) mirror the spots and the targets with the strength,
  like the jobs. The play card draws both.
- Saved next to the D121 edits (a second localStorage key, so old saves still load). Online games still
  use the book as written.
- Rejected: naming targets by jersey or position (WR2, TE): formations change who stands where, and
  coaches assign by alignment ("#2 strong"), which works against every formation.

## D127 — A new animation engine for the dances: skeleton, IK, keyframes, springs (2026-12-17)

The old dances were sine waves on the gameplay rig's 19 channels. That rig has no way to put a hand
on the forehead or keep a foot planted while the hips drop: arms are world angles, legs only swing
forward and back with one shared spread, and the hips' height is computed from the legs. The user sent
reference videos (`docs/Dances/*.mp4`) and said the engines could be redone. So:

- **Skeleton (`client/src/render/skeleton.ts`).** A 35-channel pose:
  - the pelvis's position (side, height, forward);
  - a whole-body turn about the pelvis (for flips and the worm);
  - the pelvis, chest and head each turning on three axes;
  - each hand as a point in the chest's frame, plus which way its elbow points;
  - each foot as a point on the ground, plus knee in or out, toe out, and toe down.
  Two-bone IK finds the elbows and knees. It draws the same instanced parts as before (no new draw
  calls), with the numbers and the ball anchor.
- **Keyframe clips (`client/src/render/dances.ts`).** Poses at key times, joined by Catmull-Rom curves.
  - A dance is a sequence of clips, each played some number of times (Griddy: four bars of heel taps,
    then the goggles).
  - A "mirror" clip writes half the moves and gets the other side free.
  - "Once" clips run without looping, for the worm's drop and the backflip.
  - Clips crossfade over 0.2 s.
  - Whole turns unwrap, so a flip that ends at −360° doesn't spin back.
- **Physics on top.**
  - A damped spring on every channel: the hands and head loose and a little bouncy, the hips firm, the
    feet stiff.
  - Ground contact: a planted foot the legs can't reach pulls the hips down, never the foot up.
  - A dancer who moves walks with his legs while his upper body keeps dancing (not the Worm or Stay
    Afloat).
  - A dancer starts from the pose he was in (his gameplay pose is converted to the skeleton's terms
    while a celebration is on), not with a pop.
- **Every dance re-authored from its video**, in the same order and ids. Two names changed to match the
  videos: "Sneeze" → **Smeeze**, "Hype" → **Hit It**.
- The gameplay rig is unchanged; only dancers use the skeleton for now. Rejected:
  - moving every animation onto it at once: a big regression risk for running, blocking and tackling,
    which work;
  - skinned meshes or a mocap library: no art or accounts (VISION.md), and the instanced parts are cheap
    on phones.
  The skeleton is built to take the other animations later, one at a time.

## D128 — Dances come from the videos (motion tracking), not hand-keyed (2026-12-17)

- **Choice.** Every dance is now motion data tracked from its reference video:
  - MediaPipe Pose (heavy model) is run offline;
  - the tracks are baked onto the D127 skeleton as 47-channel, 30 fps tracks;
  - the tracks are lazily loaded.

  The skeleton gained elbow and knee pole channels so the tracked joint bends survive. Tracked dances use
  stiffer springs (ω 55) so the motion isn't smoothed away. The hand-keyed clips stay as the fallback
  until the chunk loads. Savage's video shows two dancers, so it was cropped to one; the Worm was cropped
  too. The details are in `docs/research/DANCE-ANIMATION.md`.
- **Rejected:**
  - more hand-keying: the user judged that none of the hand-keyed dances looked like the originals;
  - skinned glTF characters and a mocap library: they need art or accounts (VISION.md);
  - tracking at runtime in the browser: the model is heavy and the result would be the same every time
    anyway.
- **Cost.**
  - The 547 kB chunk is fetched only when a dance first plays (in the studio or at a celebration).
  - Tracking noise is visible on upside-down frames of the Worm.
- **To re-bake** after changing cuts or the retargeting, run
  `npx tsx scripts/mocap/bake.ts <dir of tracked json>`.

## D129 — A real play clock: 40/25, on the scorebug, delay of game at 0 (2026-12-17)

- **Choice.** `sit.playClock` (in `sim/src/game/flow.ts`, constant `PLAY_CLOCK`) is now a real-time play
  clock.
  - **40 s** from the end of every play.
  - **25 s** after an administrative stoppage. The 25-second clock is held and starts when the teams line
    up (NFL Rule 4-6). These count as administrative stoppages:
    - a timeout;
    - a change of possession;
    - an accepted flag;
    - a score or a kick;
    - the 1 minute warning;
    - a new period;
    - a pre-snap foul.
  - **It pauses** for celebrations, decisions and period breaks. The client pauses the whole sim for
    replays.
  - **The human QB** now has until the play clock hits 0. At 0 it's delay of game: 5 yards and a fresh
    25. If he lets that run out too, the snap comes on its own. This replaces the old fixed 25 s in the
    pre-snap.
  - **The call screen** closes when the play clock reaches 18 (the coach's radio cuts out at 15), and is
    open for at least 8 s. With a held clock it keeps the old 30 s.
  - **The computer QB** always snaps within the play clock. With a human on defense, when milking the
    clock he lets it run nearly out; in the hurry-up he snaps quickly.
  - **The scorebug** shows it next to the game clock, and it blinks red at 5 and under.
- **Kept.** The game clock still takes the D79/D116 runoff at the whistle; the play clock is the visible,
  playable part. Kicks don't run it.
- **Rejected:**
  - tying the game-clock runoff to the play clock exactly: it would undo D116, where a quick snap keeps
    the shown time, and change the clock tuning of every computer-only game;
  - running the play clock during the full 30 s call screen: the QB would then have almost no time
    after calling.

## D130 — Better play calling: coaches that watch the game, reasons, the drive, browse by formation (2026-12-17)

- **Choice.** Every scrimmage play is logged in `s.callLog`: the calls, down and distance, the gain, the
  result, success, and the drive it belongs to. A play counts as a success at 40% of the distance on 1st
  down, 60% on 2nd, and all of it on 3rd or 4th.
- **The computer coaches** (`sim/src/ai/coach.ts`) use the log:
  - **What's working.** The offense's run/pass mix leans toward whichever is succeeding. Success rates
    are shrunk toward 45% with 4 plays of prior, and the lean is capped at ±0.12. It's off late in a close
    game and at the goal line, where the situation decides.
  - **Play action.** Weight ×1.8 once the last few runs average 4.5+ yards.
  - **No same look.** The formation called last play is ×0.6, or ×0.3 when it was called twice running.
  - **The defense** plays against the other offense's run/pass mix so far (shrunk toward 55%), and
    against its average yards per carry. It never sees the call it's about to run.
    - A pass-heavy offense sees more deep and light-box calls.
    - A run-heavy one sees heavier fronts and more blitzes.
    - The defense's previous call is ×0.5.
- **The call screen** (`client/src/ui/PlayCall.tsx`) gets:
  - a coach line: why the coach's pick fits (`offenseReason`/`defenseReason`, e.g. "3rd & 6: 2 routes
    past the sticks", "Play action: your runs average 5.2 yards today, they'll bite", "They've run 70%
    today: a heavy front");
  - the drive so far (or the opponent's drive, on defense), as chips: green for a successful play, red
    for a loss or an interception;
  - in "All plays", a formation picker (the front, for the defense), with counts, alongside the existing
    run/pass filters.
- **Rejected:**
  - letting the defense see the offense's call: E-Football-Two's lesson 1;
  - a learning model (e.g. a bandit over plays): opaque, and hard to test and tune; the shrunk success
    rates do the same job readably;
  - a formation tab row: there are 20+ formations, too many for a phone; a picker fits.

## D131 — Tracked dances: a steady helmet, arms outside the jersey, and a Worm that holds together (2026-12-17)

The user: "During dances the helmet is kind of twisted and the arms look a little distorted and off and
during the worm it's completely bugged and just flails around."

- **The helmet.** The head's turn came from MediaPipe's ear and nose depth, its weakest guess, so a
  dancer looking ahead read as a helmet turned and tilted. The chest's twist came from the shoulders'
  depth, the same weakness.
  - Each now has its resting offset taken out (the median over the dance: the dancer's build and the
    camera, not a pose).
  - A share of the motion is kept (head yaw 60%, roll 40%, chest 80%), capped to a neck's range (head yaw
    ±0.6, roll ±0.3, neck pitch ±0.5 rad), and smoothed.
- **The arms.**
  - Our torso is bulkier than the dancer's, so a hand placed against his body ended up inside ours, and
    the arm came out through the jersey. Hands now stay just outside the front of the torso.
  - Elbows never point in through the chest.
  - On a nearly straight arm, the tracked bend direction is noise (the forearm spun), so it eases to the
    natural out-and-back.
  - The elbow and knee directions are smoothed.
- **The Worm.** Four problems:
  1. **Upside down and lying flat track badly.** `extract.py` can now turn the picture 90/180/270° before
     tracking and turn the landmarks back; the turned runs agree with the upright one to 2–4 cm.
     `merge.py` chooses one turn per frame along the best path over the whole video (Viterbi:
     visibility, less a penalty for each metre the pose jumps).
  2. **Left/right swaps and depth flips.** Upside down, the tracker swaps left and right (sometimes the
     legs only), and the depth can flip: a body can't be told from its mirror image in depth. The merge
     undoes these by keeping the reading nearest the frame before (20 undone in the Worm).
  3. **Gimbal lock.** The pelvis was stored as Euler angles, which lock up at 90° of pitch: yaw and roll
     swung wildly between frames. Tracked dances now carry the pelvis as a quaternion (new channels
     `qx..qw`, `NC` 47 → 51, mirrored and blended the right way). Hand-made clips leave it zero and keep
     their angles.
  4. **A spinning hip line.** Seen side on, the hips overlap in the picture, and the line across them
     shrank and spun. When it's short, the bake leans on the last frame's direction. When he tips over,
     the pelvis now follows the trunk all the way.

  The Worm also gets more smoothing (σ 2.5 frames, per dance in `cuts.json`).
- **Checked.** A new test asserts the Worm's pelvis never turns more than about 15° between 60 fps
  samples, and that he does go flat or upside down for over a second. Before these fixes it found jumps
  of up to 87°.
- **Rejected:**
  - going back to the hand-keyed Worm: the user had rejected the hand-made dances;
  - smoothing the Worm hard enough to hide the flips: it blurs the dance and still spins.


## D132 — Tracked dances: limbs hidden behind the body, and frames read as their own mirror image (2026-12-17)

- **The problem (the user's report).** In the videos, arms and legs often pass behind the dancer's body.
  The camera can't see them, so the tracker guesses where they are: it marks a low "visibility" and
  usually puts the hidden hand in front of the chest or snaps it to a wrong place. With one camera it can
  also read a whole frame as its own mirror image in depth.
- **What the bake does now** (`scripts/mocap/bake.ts`, before smoothing):
  1. **Hidden points are re-placed from the frames where they were seen.**
     - The bake keeps the tracker's visibility for every point.
     - A point below 0.85 visibility is blended, relative to its parent joint (elbow to shoulder, wrist to
       elbow, knee to hip...), toward a visibility-weighted average of the frames around it (Gaussian,
       σ 6 frames ≈ 0.2 s, weight = confidence²).
     - At 0.45 or below it takes the average fully. Parents go first, so a fixed elbow carries its wrist.
  2. **Hidden inside the body's outline = behind the body.**
     - If a hidden point lies inside the torso's outline in the picture (shoulders and hips, grown 10%),
       it can only be hidden because the body is in front of it.
     - Its depth is set at least 8 cm behind the torso's rearmost point. (The D131 rule then keeps hands
       out of our torso box on the back side.)
  3. **Mirror-image frames.**
     - The way the hips and trunk say he faces is compared with the way his toes and nose point. If both
       disagree by a lot, the frame is mended by either flipping its depth or swapping left and right
       (the image points too), whichever lands nearer the frame before.
     - Both have to disagree, because a back-bend points the nose backward on its own.
- **Effect:**
  - 10 mirror frames mended each in the Worm and in Stay Afloat; 0 elsewhere.
  - Hidden points pushed behind the body in every dance but Best Mates. The most: Hit It 725 points,
    Fresh 456, Floss 222.
- **Rejected:**
  - Dropping hidden points and letting IK invent them: that loses real motion. The Floss's arms really
    do go behind the back.
  - Re-tracking every video at several angles like the Worm: it costs much more and does nothing for
    occlusion, because a hidden arm stays hidden at every turn of the picture.
  - A second model (e.g. a 3D-lifting network): it needs downloads and setup for a modest gain.

## D133 — Dances switched off for now; Playbook and Dances taken off the main menu (2026-12-17)

- **The request (the user):** "Disable dancing for now and remove the dancing and playbook button from
  the main menu."
- **Done:**
  - A switch, `CELEBRATIONS.on` (in `sim/src/game/celebrate.ts`), is now `false`. Touchdowns and
    interceptions no longer start a celebration, so there's no dance pick, no crew and no wait; play goes
    on as before D119.
  - The main menu's Playbook and Dances buttons are gone; Stadiums stays.
- **Kept, not deleted:**
  - the celebration code;
  - the dance tracks and skeleton;
  - the Dance Studio and the defensive playbook editor screens (still reachable with the dev links
    `?start=dances` and `?start=playbook`).

  Turning them back on means setting the switch to `true` and putting back the two buttons.
- **Tests:**
  - The D119 celebration tests turn the switch on for themselves, so the code stays covered.
  - A new test checks that a whole computer game reaches a touchdown with no celebration while the
    switch is off.
- **Rejected:** deleting the dance code, because the user said "for now".
