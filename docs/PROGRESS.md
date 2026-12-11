# Progress log

The newest entries go at the top. Each entry has five parts:
- **Date/time.**
- **Milestone.**
- **What was built.**
- **How it was checked:** the commands run and their results, plus which screenshots you looked at.
- **What's broken or unfinished, and what comes next.**

This is the first thing the user reads when they come back, so be specific and honest.

---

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
