# Progress log

The newest entries go at the top. Each entry has five parts:
- **Date/time.**
- **Milestone.**
- **What was built.**
- **How it was checked:** the commands run and their results, plus which screenshots you looked at.
- **What's broken or unfinished, and what comes next.**

This is the first thing the user reads when they come back, so be specific and honest.

---

## 2026-12-10 ~20:40: M2 (ball) and M3 (11 on 11 with game flow), done with known weak spots

- **What was built:**
  - **Ball (sim/src/physics/ball.ts):** a real-size ball with gravity and drag. The throw solver aims at
    where the receiver will be. Bullet vs lob: a lob's flight time is 0.5 + distance/19 s, and the solver
    searches for the flight time the QB's arm can actually reach. Error grows as accuracy drops, with
    pressure, and with throwing on the run.
  - **Catching (physics/catch.ts):** a ball is caught only if it physically passes within hand reach.
    Contested balls are decided by how close each player's hands are, by coverage and by the `catching`
    rating. Drops, deflections and interceptions all come from the same model. Auto-hands is on by
    default (Settings > Gameplay).
  - **Tackling (physics/tackle.ts):** contact within reach becomes a tackle attempt. The break chance is
    a table by tackler count, not a coin flip, and depends on run power, strength and closing speed. A
    dive tackle exists. A tackled runner falls forward 0–2 yards depending on the hit angle.
  - **Blocking (physics/engage.ts):** blocks happen on contact. Shed rates depend on the rating edge and
    whether it's a run or a pass. Double teams count, and the pocket gets pushed.
  - **Computer players (sim/src/ai/):**
    - Pass protection matches each rusher to a blocker.
    - Run blocking assigns box defenders; pullers and the lead blocker go to the second level.
    - Screen blocking: the OL sell pass for about 1 s, then release in front of the catcher.
    - Routes come from data (sim/src/plays/routes.ts).
    - Man coverage reacts with a short delay, so receivers can actually get open.
    - Zone coverage uses landmarks, with deep defenders staying over the top.
    - DE contain, blitzes, a spy, pursuit angles and dive tackles.
  - **Computer QB (ai/qb.ts):** simulates each throw before making it. Every read gets a value from "how
    open" times "how deep" (more if it gains the first down). Under pressure he lowers his standard, then
    throws it away (aware QBs) or scrambles (fast QBs with a lane).
  - **Plays (plays/formations.ts and playbook.ts):** under-center, shotgun, pistol, I-form and goal-line
    formations, including the 8 starter plays plus HB Draw, Dive, QB Sneak, Counter, screens and play
    action. Defense has Cover 0, 1, 2, 3, 4 and Tampa 2 plus blitzes.
  - **Game flow (game/flow.ts):** huddle → presnap → live → dead, with downs, the first-down line,
    touchdowns, safeties, turnovers on downs, a quarter clock with runoff, halftime and a final screen.
  - **Who calls plays (D13):**
    - A human QB calls the offense. A human Mike LB calls the defense.
    - Everyone else gets the coach's call (ai/coach.ts: pass rate by down and distance, no repeats, flips
      to the wide side).
    - Fatigue subs: the coach benches a tired player below 30 stamina and brings him back at 70. The
      human gets benched too, and then watches on the TV camera.
  - **Client:**
    - The position picker and the play-call screen (filters and Flip, with the coach's call highlighted).
    - The scorebug, an assignment label ("CB #24 Man: #13 (WR)"), and event toasts ("#22 tackled by
      #52").
    - Blue line of scrimmage and yellow first-down line on the field, and receiver number icons for a
      human QB.
    - Free-aim throwing with a power meter, and the ball with its shadow and landing ring.
    - A top-right radar, touch buttons that change with the situation, camera shake on hits, and the
      broadcast camera when you're benched.
  - **Dev URL:** `?start=game&off=QB&def=LB&seed=3&dev=1`, with `&team=1` to start on defense.
- **How it was checked:**
  - Typecheck passes. **66 tests pass**, including:
    - throw accuracy for 99- and low-accuracy QBs;
    - open vs contested catch rates and tackle-break bounds;
    - 5 game-flow tests: a human QB calls and hikes; a human WR gets the auto call; a human Mike calls
      the defense; downs turn over; a tired player gets benched;
    - a lab of 200 computer-vs-computer plays on each of 2 seeds.
  - **Lab numbers** (`LAB=1 npx vitest run sim/test/game-lab.test.ts`):

    | Seed | Yards/play | Run YPC | Comp % | Yards/att | Sack % | INTs | TDs |
    |---|---|---|---|---|---|---|---|
    | 1 | 5.8 | 3.05 | 68.6 | 10.4 | 13.9 | 0 | 7 |
    | 2 | 6.66 | 3.16 | 65.3 | 11.9 | 10.9 | 0 | 8 |

    The NFL is about 5.3 yards per play, 4.3 YPC, 65% completions, 7 yards per attempt and a 6–7% sack
    rate.
  - `npm run build` passes.
  - Screenshots I looked at, desktop 1280×720 and phone 844×390 with touch (in `test-results/m3/`):
    - **WR:** presnap, live and later; the toasts and the down update work.
    - **QB:** the play-call screen (phone too), presnap, dropback with icons 1–5 and the touch pass
      buttons, the throw, and "Knocked away by #31 / Incomplete" afterwards.
    - **CB** (`&team=1`): faces his man at the snap, with "Man: #13 (WR)" and the SWAT and TACKLE/PICK
      buttons.
  - A bug the screenshots caught: the defender's camera faced sideways at the snap. Fixed: both units now
    face their team's attack direction.
- **Known weak spots (honest list):**
  - **Passing is too good, running too weak.** Yards per attempt is 10–12 (NFL about 7), sacks are
    11–14% (NFL about 7%), and there are **0 interceptions in 400 plays**. The contest model needs more
    jump-the-route INTs.
  - **Screens** usually gain only 0–3 yards; the convoy is late.
  - **Play action and four verticals** are too strong against Cover 1/3.
  - **Human icon passes** release instantly, while the computer QB has a wind-up.
  - **4th downs, field goals, extra points and kickoffs are automatic** (D17); there are no fumbles.
  - **Not built yet from the M3 list:** the sideline chains and down marker, and the play clock in the
    HUD (the clock exists in the sim).
  - A camera can sit inside another player's body when they collide (seen once in the CB shots).
  - **Not checked:** a real mouse with pointer lock, real phone touch, or the frame rate on a real phone.
- **Next:** tune INTs, sacks and yards per attempt; make screens work; then M4 (real kicks, penalties,
  timeouts, two-minute warning).

## 2026-12-10 ~19:45: M1 field, stadium and running in first person, done

- **What was built:**
  - **Sim:** constants (real NFL field, hashes at 23.58/29.75), ratings (E-Football-Two's set + agility,
    throwPower, tackling, kicker ratings; position defaults, mass, eye height), the movement model for
    everyone (acceleration curve, braking, a turn-rate budget, jog vs sprint, fatigue slows you), juke,
    spin (can cut a juke short), stiff arm, jump and dive, stamina, `step()` with free-roam mode.
  - **Client:** a regulation field (canvas texture for grass, mowed stripes, end zones, numbers and
    arrows; all lines, hashes and 1-yard ticks in ONE merged mesh; goalposts and pylons), a stadium bowl
    with an instanced crowd (one draw call), sky and fog, instanced player models (about 6 draw calls for
    all players, procedural leg/arm swing, lean, spin, dive, lying down), a first-person camera (eye height
    per position, head bob, FOV widening at a sprint, a third-person toggle on T), a fixed 60 Hz loop with
    interpolation, desktop controls (pointer lock, WASD, Shift), phone controls (floating joystick, drag
    to look, big buttons), a main menu, **Settings with Controls (every action rebindable, 2 slots,
    saved in localStorage), Gameplay and Display tabs**, a pause menu, a "rotate your phone" screen, an
    FPS counter + dev overlay (`?dev=1` or dev builds), a top-down dev camera (`?cam=top`).
  - Spin = double-tap Z / C, juke = single tap (D10).
- **How it was checked:** typecheck passes; 26 tests pass (top speed matches the rating within 3%, never
  above 9.5; 10-yd and 40-yd times in range; jog < sprint; a hard cut costs speed while a gentle curve
  doesn't; stamina drains sprinting and recovers; better stamina drains slower; jukes move sideways and
  scale with agility; spins keep speed and have a cooldown). Build passes. Screenshots looked at:
  desktop menu, settings, free roam standing and sprinting (8.8 yd/s, stamina falling), phone landscape
  menu, settings and free roam with the joystick and buttons (nothing overlaps after moving the dev
  overlay), phone portrait shows the rotate screen, and a top-down view confirms the markings.
- **Not checked:** real pointer-lock mouse look (headless can't lock the pointer; the code path is
  simple), real touch dragging, and frame rate on a real phone. The JS bundle is 1.2 MB (330 KB gzip),
  mostly three.js; code-splitting can come later.

## 2026-12-10 ~19:33: M0 scaffold, done

- **What was built:** npm workspaces (`sim`, `client`, `server` placeholder), TypeScript strict, Vitest,
  Vite 8 + React 19 + React Three Fiber 9 + drei 10, the seeded RNG (`sim/src/rng.ts`, mulberry32 ported
  from E-Football-Two), a boundary test that fails if `sim/` imports three/react/client code or uses
  `Math.random` or DOM globals, a web manifest + Apple meta tags + icons, and Playwright scripts
  (`scripts/webgl-smoke.mjs`, `scripts/shoot.mjs`).
- **How it was checked:** `npm run typecheck` passes, `npm test` passes (8 tests), `npm run build` passes.
  A screenshot of the built page at 1280x720 shows the sky and the green plane (looked at it).
- **Notes:** the GitHub remote the user shared was **not** added and nothing was pushed (D11). A
  30-minute heartbeat (session-only scheduled prompt) restarts the work if the agent stops.

## 2026-12-10: Project created (docs only, no code yet)

- **What was built:** the folder, CLAUDE.md, and the docs (vision, architecture, roadmap, the
  E-Football-Two reference, and the research on rules, positions, schemes and numbers). The folder was set
  up as its own local git repository with no commits.
- **What comes next:** **M0 (scaffold)**, then M1. See ROADMAP.md.
