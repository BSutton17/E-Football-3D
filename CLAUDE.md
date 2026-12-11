# E-Football-3D — instructions for the agent

You are building a **first-person 3D football game** that runs in a web browser on a computer and on a
phone held sideways (landscape). The player picks a position before kickoff and plays that one player in
first person. The computer controls the other 21 players. Online play comes later.

This game is **inspired by** the user's existing 2D game, **E-Football-Two**, at:

    C:\Users\Btpit\OneDrive\Desktop\Coding Projects\E-Football-Two

E-Football-Two has the rules, game flow, ratings and computer-player logic already worked out and tested.
Learn from it and port ideas and code from it. **Never edit anything inside that folder**, because it is a
live, deployed game. Treat it as read-only.

## Read these first, in this order

1. [docs/VISION.md](docs/VISION.md): what the game is, who it's for, what "done" feels like.
2. [docs/ROADMAP.md](docs/ROADMAP.md): the milestones in order, each with a test that says it's done.
3. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): the stack, folder layout, coordinates and networking plan.
4. [docs/E-FOOTBALL-TWO-REFERENCE.md](docs/E-FOOTBALL-TWO-REFERENCE.md): what to take from the 2D game, file
   by file, and the lessons it learned the hard way.
5. [docs/research/](docs/research/): football research. It covers the rules
   ([NFL-RULES.md](docs/research/NFL-RULES.md)), each position ([POSITIONS.md](docs/research/POSITIONS.md)),
   schemes and plays ([SCHEMES.md](docs/research/SCHEMES.md)), and real-world measurements
   ([NUMBERS.md](docs/research/NUMBERS.md)).
6. [docs/DECISIONS.md](docs/DECISIONS.md) and [docs/PROGRESS.md](docs/PROGRESS.md): what has been decided and
   what has been done so far. **Read PROGRESS.md at the start of every session** so you know where you are.

## How this run works: the user is away

The user started you and left for several hours. Work on your own the whole time:

- **Don't stop to ask questions.** When something is unclear, make the reasonable choice, write it in
  `docs/DECISIONS.md` (the choice, the options you rejected, and why), and keep going. The user will review
  those decisions when they get back.
- **Alternate between building and research.** Follow the roadmap in order. Before building a rule or a
  position, read its section in `docs/research/`. If the section is thin, research it on the web and
  extend the doc, citing your sources. The research exists to make the game better, so turn what you find
  into gameplay.
- **Use what you already have.** Use code, the E-Football-Two logic, free npm packages, and shapes you build
  in code. Don't sign up for anything. Don't use paid services. Don't download art that needs an account.
  Build players from simple 3D shapes in code (see VISION.md, "Art").
- **Keep `docs/PROGRESS.md` current.** After every milestone, or every hour or so, add an entry: what you
  built, how you checked it, what's broken or unfinished, and what comes next. This file is what the user
  reads when they return, so keep it honest and specific.
- **If you're stuck on one problem for more than about 30 minutes,** write down what you tried in
  PROGRESS.md, leave a `TODO(stuck)` comment, and move on to the next thing you can do.

## Rules you must not break

- **Don't modify E-Football-Two** (see above). Reading it is fine. Copy any code you want into this project.
- **Git:** commit after each verified milestone, with clear messages. The user allowed pushing to the
  existing remote `origin` (github.com/BSutton17/E-Football-3D) on 2026-12-11, so push `main` after a
  verified milestone. **Never create another repository, never force-push, never deploy.**
- **No secrets** in code or commits. This project doesn't need any.
- **Verify before claiming.** A milestone counts as done only when all of these pass:
  - the type check passes;
  - the tests pass;
  - `npm run build` succeeds;
  - you've opened the game in a real browser (Playwright), taken screenshots on a desktop-sized window
    (1280×720) and a phone-landscape window (844×390, touch enabled), and **looked at the screenshots
    yourself**.

  Write in PROGRESS.md what you checked and what you didn't.
- **Report results honestly.** If something doesn't work or wasn't tested, say so in PROGRESS.md. Don't
  call a milestone done because the code compiles.

## Practical notes for this machine

- **Platform:** Windows 11. The folder is inside **OneDrive**. Use **Vitest** for tests, not Jest. Jest
  silently finds fewer test files under OneDrive. Vitest and `node --test` are not affected.
- **Shells:** PowerShell 5.1 is the main shell, and Git Bash is also available. In PowerShell 5.1, `&&`
  doesn't work, so use `;` or `if ($?) { ... }`.
- **WebGL in headless Chromium:** launch Playwright with `--use-angle=swiftshader` and
  `--enable-unsafe-swiftshader` (or run headed). Otherwise the 3D canvas may render black, and you'll think
  the game is broken when it isn't.
- **Don't use `git worktree`** here. A worktree with a linked `node_modules` once emptied the real
  `node_modules` on removal.
- **Frame rate:** a mid-range phone browser is the performance target. Keep the draw-call count low (reuse
  geometries and materials, use instancing for crowds and field markings), and show an FPS counter in dev
  builds.
