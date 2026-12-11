# Progress log

The newest entries go at the top. Each entry has five parts:
- **Date/time.**
- **Milestone.**
- **What was built.**
- **How it was checked:** the commands run and their results, plus which screenshots you looked at.
- **What's broken or unfinished, and what comes next.**

This is the first thing the user reads when they come back, so be specific and honest.

---

## 2026-12-10 ~19:35: M0 scaffold, done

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
