# E-Football-3D

A first-person 3D football game for the browser, on a computer or a phone held sideways. You pick your
positions before kickoff and play one player in first person, and the computer plays the other 21.

The football logic is inspired by the user's 2D game, E-Football-Two (`../E-Football-Two`).

**Status:** playable single-player game (you plus 21 computer players), plus online rooms for up to 3
humans a team (the server isn't hosted anywhere yet). In active development. See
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
keeps `Stadium Photos/` and local build output out of a CLI upload.

## Online play

```
npm run server   # the game server, http://localhost:3001 (PORT to change it)
npm run dev      # then Play Online in the menu
```

Vercel serves only the static game. The server keeps WebSocket connections open, so it runs on
**Heroku, on an eco dyno**. The repo is ready for that:
- `Procfile` starts `npm run server`, and Heroku's `PORT` is used;
- `heroku-postbuild` skips the client build, which is Vercel's job;
- `.slugignore` keeps the photos and docs out of the slug.

To put it up (from this folder, with the Heroku CLI logged in):

```
heroku create <app-name>          # or: heroku git:remote -a <existing-app>
git push heroku main
heroku ps:type eco
heroku info                       # the Web URL, e.g. https://<app-name>-1234abcd.herokuapp.com
```

Then, in Vercel's project settings, set `VITE_SERVER_URL` to that Web URL (no trailing slash) and
redeploy, so the published game knows where its server is.

**Keeping it awake.** An eco dyno sleeps after 30 minutes without an HTTP request, and WebSocket
traffic doesn't count. So every browser that's online pings `/ping` when it opens Play Online and then
every 10 minutes until it leaves online play, as E-Football-Two does. Only open lobbies and games keep
it awake, so a server nobody is using sleeps and saves eco hours (a monthly pool shared by all the
account's eco apps). After a sleep, the first visitor sees "Waking the server…" for up to about 30
seconds.

Tell the game where the server is in one of three ways:
- build with `VITE_SERVER_URL=https://your-server`;
- open the game with `?server=https://your-server`;
- or leave both out, and it uses the page's own host on port 3001 (handy on a home network: phones open
  `http://<your PC's address>:5173`).

| If you want to know… | Read |
|---|---|
| What the game is | [docs/VISION.md](docs/VISION.md) |
| The order it's being built in | [docs/ROADMAP.md](docs/ROADMAP.md) |
| How it's built | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Where the football logic comes from | [docs/E-FOOTBALL-TWO-REFERENCE.md](docs/E-FOOTBALL-TWO-REFERENCE.md) |
| The football research | [docs/research/](docs/research/) |
| The choices made, and why | [docs/DECISIONS.md](docs/DECISIONS.md) |
