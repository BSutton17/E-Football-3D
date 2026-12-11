# Vision

## The game in one sentence

You pick a position, step onto a 3D field in first person, and play real 11-on-11 football. The computer
plays everyone else, using the football brains from E-Football-Two.

## Where the idea comes from

- **E-Football-Two** (the user's own 2D game, in `../E-Football-Two`) provides the football:
  - the rules, downs, clock, special teams, ratings and X-Factors;
  - the computer's play calling, routes, coverage, blocking, pursuit and tackling.

  That game shows all 22 players from above, and the human gives orders to the whole team. **This game puts
  you inside one player's helmet.** It doesn't have to copy E-Football-Two one-for-one. Take what makes it
  good and rethink anything that doesn't fit first person.
- **The genre**: Roblox games where every player controls one footballer in a 3D stadium. Take the *genre
  idea* only, meaning first-person/third-person control of one player in a full team game. **Don't copy any
  specific game's name, menus, art, characters or look.** This game has its own identity.

## Platforms

- **Computer:** keyboard and mouse in Chrome, Edge, Firefox and Safari. Mouse look uses pointer lock.
- **Phone, landscape:** iPhone Safari and Android Chrome. Touch controls: a joystick on the left, drag on the
  right side to look, and big action buttons.
  - The user plays it from a **home-screen bookmark**. Saved to the home screen with the right web-app
    settings (`display: "fullscreen"` in the manifest, `apple-mobile-web-app-capable`), it opens without
    Safari's bars. Support this from the start.
  - iPhone still can't lock the screen sideways. When the phone is held upright, show a "rotate your phone"
    screen.
- **No app store.** It's a website, deployed like the user's other games once the user decides to publish.

## Core loop

1. **Menu:** quick game against the computer. Online play comes later.
2. **Pick your positions** (see below).
3. **Kickoff → drives → scoring → quarters → final.** The structure is E-Football-Two's: real downs, a
   game clock with short quarters (the 2D game allows 3–6 minute quarters, with 5 as the default), a play
   clock, timeouts, punts, field goals, extra points and two-point tries, and kickoffs (including onside
   kicks).
4. **Between plays:** the play call happens, then you walk to the line in first person. The computer calls
   plays unless you're the QB (offense) or the middle linebacker (defense), who can pick the play. Any player
   can choose "let the coach call it".

## Picking a position

Football players play one side of the ball. You'd be stuck watching for half the game if you only picked one
position. So **you pick one offensive position and one defensive position** before the game (for example
"WR" and "CB"). When the ball changes hands, you switch to your other player.

- **Offense:** QB, RB, WR, TE, OL.
- **Defense:** DL (edge or interior), LB, CB, S.
- **Special teams:** you play a role that fits your positions. Returners and gunners are natural fits for
  skill players. There's also a setting to play kicker/punter on kicks, and a setting to let the computer
  handle special teams entirely.
- **Picking OL or DL** is allowed. Their first-person play needs extra design work to be fun (see
  research/POSITIONS.md), so it comes in a later milestone than the skill positions.

This is a design decision recorded in DECISIONS.md. The user may change it.

## Camera and feel

- **First person is the default.** The eye height is about 1.9 yards. Use a wide field of view (about 80–90°)
  because football needs awareness. Add a small amount of head bob, plus a camera shake on a big hit.
- **The broadcast or overhead view** is allowed *between* plays and in the play-call screen, so you can see
  the formation. Once the ball is snapped, you're in the helmet.
- **First person makes it hard to see**, which no other view has to deal with. Add aids that don't break
  immersion:
  - the ball's shadow and a landing ring while a pass or kick is in the air;
  - outlines on teammates and opponents;
  - a small radar/minimap in a corner, which can be turned off;
  - a soft arrow pointing to the ball when it's off screen.
- **Speed must feel fast but readable.** Real top speed is about 10 yards per second. In first person that
  can feel overwhelming, so tune it by playtesting. E-Football-Two caps players at 9.5 yd/s.

## Art

There are no downloaded art assets for now. **Build everything from shapes in code:**

- **Players:** low-poly bodies from capsules and boxes, with a helmet, jersey colors and number textures
  drawn onto a canvas.
- **Animation:** procedural (leg/arm swing from velocity, a lean when cutting, a tackle "fall").
- **Field:** regulation markings drawn into a canvas texture or as instanced quads.
- **Stadium:** a simple stadium with bowl stands and instanced crowd quads.

Keep everything cheap to draw on a phone. Later, the user may swap in real models and animations (for example
from Mixamo), so keep "what a player looks like" behind one component that's easy to replace.

## Audio

Synthesize sounds with WebAudio (whistle, hits, crowd murmur, crowd roar on big plays, the cadence "Set…
Hut!"). Sound is optional, but it adds a lot of feel cheaply.

## What "good" looks like for the first playable version

- You can run, cut, juke and sprint smoothly at 60 frames per second on a laptop, and play at about 30+ fps
  or better on a mid-range phone.
- **As a WR:** run your route, look back, track the ball in the air, catch it or drop it, run after the
  catch and get tackled.
- **As a QB:** take the snap, see your receivers, throw with timing and touch, and get sacked if you hold it
  too long.
- **As a CB/S/LB:** cover, break on the ball, and make a tackle. Tackling feels physical.
- The 21 computer players behave like football players, because they use E-Football-Two's logic.
- A full game (short quarters) can be played from kickoff to final whistle.

## Not in scope yet

Online multiplayer comes after the offline game is fun. Leave out seasons, accounts, rosters of real players,
and a career mode for now. Design the code so online play can be added (see ARCHITECTURE.md), but don't build
it until its milestone.
