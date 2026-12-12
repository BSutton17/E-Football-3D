# Architecture

## Stack (decided, see DECISIONS.md D1)

| Part | Choice | Why |
|---|---|---|
| Language | **TypeScript** everywhere | One language for the client, the simulation and the server. |
| Rendering | **Three.js via React Three Fiber** (`@react-three/fiber`, `@react-three/drei`) | Runs in any browser, needs no app store, and Claude can run and screenshot it. The user already knows React. |
| Build | **Vite** | The same tooling the user's E-Football-Two client uses. |
| UI (menus, HUD) | React DOM laid over the canvas | Easy to build, and easy to make readable on a phone. |
| Physics | **Custom, written in the sim** (no physics engine to start) | Football movement is steering on a flat field plus ball flight. Being deterministic and testable matters more than realistic rigid bodies. Add Rapier (`@dimforge/rapier3d-compat`) **only** if a real need appears, such as ragdolls. |
| Tests | **Vitest** | Jest breaks under OneDrive. See CLAUDE.md. |
| Browser checks | **Playwright** (Chromium), using the swiftshader flags | For screenshots on desktop and phone-landscape window sizes. |
| Server | Node + Socket.io, running **the same sim package** (D82) | Online play, see "Networking". |

## Folder layout (npm workspaces)

```
E-Football-3D/
  package.json          workspaces: ["sim", "client", "server"]
  sim/                  PURE TypeScript game logic. NO three, NO react, NO DOM, NO Math.random.
    src/
      constants.ts      field size, rules, tuning numbers (port from E-Football-Two constants.js)
      rng.ts            seeded random number generator; every random roll goes through it
      state.ts          the game state shape
      step.ts           step(state, inputs, dt): the ONE way the world advances
      rules/            downs, clock, scoring, penalties, special teams, spotting the ball
      physics/          player kinematics, ball flight, collisions, tackles, catches
      ai/               the computer players: per-position behaviour + play calling
      plays/            formations, routes, coverages, run schemes (data)
    test/
  client/               Vite + React + R3F app
    src/
      render/           3D scene: field, stadium, players, ball, camera
      input/            keyboard/mouse + touch joystick → one "PlayerInput" object
      ui/               menus, position select, HUD, play call screen, rotate-your-phone
      game/             runs the sim loop in the browser (offline mode)
    public/manifest.webmanifest   home-screen/fullscreen support
  server/               authoritative online server using sim/ (D82; rules in sim/src/net/room.ts)
```

**The one important rule: `sim/` knows nothing about rendering or input devices.** The client turns
keys, mouse and touch into a plain `PlayerInput` (move direction, look direction, sprint, action buttons)
and hands it to `step()`. The renderer only *reads* state. This separation is what makes online play
possible later, and it's what lets the sim be tested headless at 1000× speed.

## The simulation loop

- **Fixed timestep: 60 Hz** (`dt = 1/60`), using an accumulator. The renderer interpolates between the
  last two sim states, so motion stays smooth at any frame rate.
- `step(state, inputsBySeat, dt)` is pure apart from the seeded RNG in the state. If you give it the same
  inputs from the same seed, you get the same game. Write tests that rely on this.
- **Phases:** like E-Football-Two (`PRE_SNAP → LIVE → DEAD → …`), plus `PLAY_CALL` and `HUDDLE/WALKUP`.
  Special-teams sub-phases work the way E-Football-Two's `specialTeams` sub-machine does.

## Coordinates and units

- **Units are yards.** 1 world unit = 1 yard. This matches E-Football-Two and the rulebook, so numbers can
  be ported without conversion.
- **The field** is 120 long (including two 10-yard end zones) by 53.33 wide.
- **Axes:**
  - `x` runs across the field, from 0 at the left sideline to 53.33.
  - `z` runs along the field, from 0 at the back of one end zone to 120 at the other.
  - `y` is height, and 0 is the ground.
- **Mapping from E-Football-Two:** E-Football-Two uses a 2D `(x, y)` where `y` is along the field, so its
  `(x, y)` becomes our `(x, z)`. Keep this mapping in one helper.
- **Offense-relative yard lines:** E-Football-Two stores `yardLine` relative to the offense (0 = own goal,
  100 = opponent's goal), with a `direction` of ±1 that flips with possession. Copy that idea exactly. Its
  memory notes say possession and direction must always flip together.
- **Hash marks:** use real NFL hash positions (see research/NUMBERS.md), not E-Football-Two's wider 2D
  ones.

## Players

Each player has the following:

- **Identity:** id, team, position label (QB, RB, WR, TE, C, G, T, DE, DT, LB, CB, S, K, P), jersey
  number.
- **Ratings:** 0–99, using E-Football-Two's rating set (speed, acceleration, stamina, routeRunning,
  strength, passRush, awareness, coverage, vision, catching, accuracy, runPower, press, passBlock,
  runBlock), plus kick power and kick accuracy for K/P.
- **Physical state:** position, velocity, facing (yaw), look direction, stamina, and states such as
  engaged, on-ground (with a timer), carrying, and diving.
- **Controller:** `human:<seat>` or `ai`. **The same movement limits apply to both.** A human player can't
  outrun the ratings, and the computer can't cheat.

A human-controlled player's input gives a desired velocity, and the sim applies the same
acceleration/turn-rate limits the computer players get. Port E-Football-Two's `steer`/`advance` model
(`Server/src/game/utils/movement.js`) and extend it with:

- a turn-rate limit that depends on speed, since sharp cuts at full speed have to cost something;
- jukes and spins as short, rating-gated moves;
- dives.

## The ball

- **In flight:** projectile motion with gravity (32.17 ft/s² ≈ 10.72 yd/s²) plus a little drag. A pass is
  aimed by a launch speed and a launch angle. The receiver has to actually be there.
- **Catching:** when the ball passes within reach of a player's hands (about 1.2 yards horizontally, at a
  catchable height), roll a catch using the catcher's `catching` rating, how contested the ball is (the
  nearest defender's distance and facing), and whether the catcher is diving.
  - Port the *spirit* of E-Football-Two's `passOutcome.js` (contested-catch odds, interception odds for a
    defender who's in position). Don't port its *method*: that game resolves passes instantly with no ball
    flight, and this game has real flight.
- **Fumbles, bounces and loose balls:** these can come later. When they do, a loose ball bounces
  unpredictably, because a football isn't a sphere.

## Input

- **Desktop:**
  - WASD to move; the mouse looks (pointer lock); Shift sprints.
  - Space is jump/dive (for catching or tackling).
  - Left click is the action for the moment (throw, tackle, swat).
  - Right click aims, for passing.
  - Q/E are juke left/right; F stiff-arms; R spins.
  - Tab opens the play call screen.
- **Phone:**
  - A floating joystick on the left half of the screen moves you; dragging on the right half looks.
  - Big buttons: sprint, action, juke, dive.
  - QBs get target buttons over each receiver (tap to throw, hold for more power). Free-aim passing is
    hard to do on a touchscreen.
- **One `PlayerInput` type** carries both device types into the sim. It describes what the player
  intends, not which keys were pressed.

## Networking plan (milestone 7, but design for it now)

- **The server is authoritative,** just as in E-Football-Two. The server runs `sim/` at 30–60 Hz.
- **Each client predicts its own player:**
  1. It applies its inputs immediately.
  2. When the server's snapshot arrives, it rewinds and replays any inputs the server hasn't processed yet
     (client-side prediction with reconciliation).
- **Other players** are drawn about 100 ms in the past, interpolated between snapshots.
- **The ball** is simulated by the server. Clients draw it interpolated between snapshots (D82: predicting
  only your own movement was enough).
- **Catches and tackles are decided by the server.** The client may show a predicted catch, but the
  server's result wins.
- **Computer players run on the server,** and empty positions are filled by the computer.
- **Transport:** Socket.io (WebSockets), because browsers can't do raw UDP. It's fine at this scale.
- **Rooms:** 4-character room codes, like the user's other games.

Why this affects the code now: keep all game logic in `sim/`, keep inputs as data, and make `step()`
deterministic. If those three hold, adding the server is plumbing, not a rewrite.

## Performance budget (phones)

- Target under 150 draw calls, and under 150k triangles on screen.
- Use **instancing** for the crowd, the yard-line markings and the 22 players' shared body parts, where
  that's practical.
- **Shadows:** at most one directional light with a small shadow map (or a fake "blob" shadow under each
  player).
- Cap the device pixel ratio at 1.5 on phones (`<Canvas dpr={[1, 1.5]}>`).
- Show an FPS meter in dev builds. Check the phone-sized Playwright screenshot every milestone.
