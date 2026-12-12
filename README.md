# E-Football-3D

A first-person 3D football game for the browser, on a computer or a phone held sideways. You pick your
positions before kickoff and play one player in first person, and the computer plays the other 21.

The football logic is inspired by the user's 2D game, E-Football-Two (`../E-Football-Two`).

**Status:** playable single-player game (you plus 21 computer players), in active development. See
[docs/PROGRESS.md](docs/PROGRESS.md).

## Run it

```
npm install
npm run dev      # http://localhost:5173
npm run check    # type check, tests, production build
```

## Publish to Vercel

The repo is ready for Vercel as a static site (`vercel.json` at the root):
- install: `npm ci`; build: `npm run build`; output: `client/dist`; Node 22 or newer.
- Every path that isn't a built file serves `index.html`, and `/assets/*` (hashed names) is cached for a
  year.

Either import the GitHub repo at vercel.com (New Project; it reads `vercel.json`, so leave the settings
as they are; **keep Root Directory as `./`, not `client`**, or Vercel looks for the build output in the
wrong folder), or from this folder run `npx vercel` (a preview) and `npx vercel --prod`. `.vercelignore`
keeps `Stadium Photos/` and local build output out of a CLI upload. Online play (the `server/` package)
isn't built yet, so the published game is single-player.

| If you want to know… | Read |
|---|---|
| What the game is | [docs/VISION.md](docs/VISION.md) |
| The order it's being built in | [docs/ROADMAP.md](docs/ROADMAP.md) |
| How it's built | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Where the football logic comes from | [docs/E-FOOTBALL-TWO-REFERENCE.md](docs/E-FOOTBALL-TWO-REFERENCE.md) |
| The football research | [docs/research/](docs/research/) |
| The choices made, and why | [docs/DECISIONS.md](docs/DECISIONS.md) |
