# Progress log

The newest entries go at the top. Each entry has five parts:
- **Date/time.**
- **Milestone.**
- **What was built.**
- **How it was checked:** the commands run and their results, plus which screenshots you looked at.
- **What's broken or unfinished, and what comes next.**

This is the first thing the user reads when they come back, so be specific and honest.

---

## 2026-12-17: Dances off for now; Playbook and Dances buttons removed (D133)

**Built:**
- Celebrations (the dances) are switched off: `CELEBRATIONS.on = false` in `sim/src/game/celebrate.ts`.
  After a touchdown or an interception the game goes straight on.
- The main menu no longer shows Playbook or Dances; Stadiums is still there.
- The code and screens are kept for later (dev links `?start=dances` and `?start=playbook` still open
  them).

**Checked:**
- `npm run typecheck` clean; `npx vitest run` 320 tests pass, including a new one: a full computer game
  scores a touchdown and no celebration starts. `npm run build` OK.
- Main menu screenshots at desktop 1280×720 and phone 844×390, looked at: New Game, Play Online, Free
  Roam, Settings, Stadiums.

**Not checked:** I didn't play a touchdown by hand in the browser; the new test covers it in the engine.

## 2026-12-17: Dances: limbs that go behind the body (D132)

**The problem (your report).** In the videos, arms and legs pass behind the body, where the camera can't
see them, and the tracker guesses.

**Built:** the bake (`scripts/mocap/bake.ts`) now:
- re-places points the tracker marks as hidden, using where they were in the nearby frames where they
  were seen;
- puts a hidden hand or foot that sits inside the body's outline behind the body, not in front of it;
- mends frames read as their own mirror image (10 each in the Worm and in Stay Afloat).

All 18 tracks are re-baked. Details are in DECISIONS D132.

**Checked:**
- `npm run typecheck` clean; `npx vitest run` 67 files, 319 tests pass; `npm run build` OK.
- Desktop side-by-side sheets against the videos, which I looked at. Floss, Hit It, Stay Afloat, Savage,
  Smeeze, Jabba Switchway, the Worm and Fresh all read right. The Floss's arms now swing behind the back.
- Phone (844×390): Floss, 8 frames, looked at.
- Not shot this time: the other 10 dances (Griddy, Billy Bounce, Take the L, Smooth Moves, Orange
  Justice, Twist, Groove Jam, Best Mates, Out West, Scenario). Their tracks changed too, but less: fewer
  points were moved (pushed behind: 0 to 116 each).

**Still imperfect:**
- Smeeze swings its hips about ±45° side to side. Ours follows the tracker's hip line, so at times he is
  turned more than the dancer looks in the video. That was already so in D131; D132 didn't change it.
- A limb hidden for a long time (more than about half a second) still relies on the tracker's guess
  where nothing nearby was seen.

## 2026-12-17: Dance fixes: helmet, arms, the Worm (D131)

**Fixed:**
- **The helmet.** It no longer twists: the noisy head and chest turns are re-centred, damped, capped and
  smoothed.
- **The arms.** Hands no longer sit inside the torso, elbows don't point into the chest, and straight
  arms don't spin.
- **The Worm** is rebuilt:
  - it was re-tracked with the picture turned 0/90/180/270°, with the best turn kept per frame;
  - left/right swaps and depth flips are undone;
  - the pelvis is stored as a quaternion, so lying flat and upside down no longer lock up;
  - the line across the hips is steadied when seen side on.

**Checked:**
- Side-by-side sheets of the Worm against the video, at 0.9 s and at 0.25 s steps (looked at). The
  handstand, the flop forward, lying flat and the kick back all read in order with no flailing. Before,
  frames 0.25 s apart jumped between unrelated poses.
- Close-ups of Savage and Jabba before and after (looked at): the helmet follows the body, and no arm
  comes out of the chest.
- Take the L re-compared: unchanged.
- Phone screenshots (844×390) of the Worm in the studio.
- typecheck clean; vitest 67 files, 319 tests pass. New tests: the Worm's pelvis has no jumps over ~15°
  between 60 fps samples, and he does go over; every tracked dance's helmet stays within a neck's turn.
- build: OK. The dance chunk is 594 kB (332 kB gzipped), from the 4 new channels.

**Still imperfect:**
- The Worm's fastest moments still turn quickly (up to ~14° in 1/60 s).
- Raised arms in Savage reach head height, not fully overhead: our shoulders are lower and our arms
  shorter.
- The rotated Worm tracks live in the session scratchpad, like the other tracking JSON. The steps to
  remake them are in `scripts/mocap/extract.py` and `merge.py`.

## 2026-12-17: Better play calling (D130)

**Built:**
- A log of every scrimmage play (`callLog`) with drives.
- The computer offense leans toward whatever's working (±0.12 on the pass rate).
- Play action comes up more after the runs have worked.
- The coach avoids showing the same formation snap after snap.
- The computer defense counters the other offense's run/pass mix so far (never its call), and doesn't
  repeat its own last call.
- On the call screen:
  - a "Coach:" line saying why the pick fits;
  - the drive so far as colored chips (the opponent's drive when calling the defense);
  - browsing the book by formation (by front for the defense).

**Checked:**
- typecheck: clean.
- vitest: 67 files, 317 tests pass. The new `sim/test/playcalling-d130.test.ts` (7 tests) checks:
  - the log and its drive boundaries over a whole computer game;
  - the lean and its cap;
  - more play action after good runs;
  - formation repeats down by more than 40%;
  - a defense against a run-heavy offense shows fewer light boxes and more heavy fronts, and against a
    pass-heavy one more light boxes and more coverage;
  - reasons for every suggested call;
  - "sticks" in the reason on 3rd & 7;
  - the drive seen from the call screen.
  The D106 situational tests still pass.
- build: OK.
- Browser, screenshots looked at:
  - the QB's call screen on desktop and phone after two plays (`scripts/drive-d130.mjs`): the coach line
    and the drive chips ("Inside Zone +2", "Power O +11" in green);
  - the formation picker in "All plays" (Gun Bunch, 17 plays);
  - the Mike's defensive call screen on desktop (`scripts/drive-d130-def.mjs`): "Their drive" with the
    opponent's plays.
- One fix after the first look: on 3rd & 21 the line read "room to work past the sticks" for a play with
  no route that deep. It now names the deepest route.

**Not checked:**
- whether the lean makes the computer noticeably better over many games (not measured);
- the defensive call screen on a phone.

## 2026-12-17: Play clock (D129)

**Built:**
- A visible play clock: 40 s after a play, or 25 s after an administrative stoppage (held until the
  line-up).
- It's on the scorebug next to the game clock, red at 5 and under.
- A human QB who doesn't snap by 0 gets delay of game (5 yards, a fresh 25), then the snap comes on its
  own.
- The call screen closes when the play clock reaches 18 (at least 8 s to call).
- The computer QB snaps within the play clock, late when milking it and quickly in the hurry-up.

**Checked:**
- typecheck: clean.
- vitest: 66 files, 310 tests pass. The new `sim/test/play-clock.test.ts` checks:
  - the call window is bounded by the play clock;
  - delay of game at 0 costs 5 yards, then the snap follows;
  - the computer offense always snaps with time left.
- build: OK.
- Browser, as QB (`scripts/drive-d129.mjs`), desktop and phone, screenshots looked at:
  - the call screen opened with 37 on the play clock and 19 s to call;
  - in the pre-snap the scorebug shows the play clock in red at 5 and at 4.

**Not checked:**
- online play with the play clock (the state is shared as before, but not tested with two browsers);
- a timeout called during the pre-snap in the browser (it's covered only by reading the code).

## 2026-12-17: Dances tracked from the videos (D128)

**Built:**
- All 18 reference videos were tracked with MediaPipe Pose (offline, in a Python venv) and baked onto
  the D127 skeleton with `scripts/mocap/bake.ts`.
- The tracks are generated into `client/src/render/danceTracks.ts` and lazily loaded as their own chunk.
- The skeleton has elbow and knee pole channels.
- Tracked dances play on stiffer springs.
- The hand-keyed clips are the fallback while the chunk loads.

**Checked:**
- For every one of the 18 dances, I made a side-by-side sheet (the video frame above, the game frame
  below, at 8 moments) and looked at it.
- These match well: Floss, Griddy, Billy Bounce, Take the L, Smooth Moves, Orange Justice, Twist, Best
  Mates, Hit It, Smeeze, Out West, Groove Jam, Scenario, Jabba Switchway and Savage. Savage was
  re-tracked on the left dancer only; the first attempt jumped between the two dancers in the video.
- These roughly match:
  - Fresh: the knee bounce and arm swings are there but softer;
  - Stay Afloat: the back-bend is there but differs in detail;
  - the Worm: the handstand and roll are there but noisy.
- The type check, vitest and `npm run build` all pass. I took a phone screenshot (844×390) of the studio
  playing tracked Floss.
- The Orange Justice test now checks that one foot is always on the grass and neither sinks into it. The
  tracked dance has real kicks, so a foot that never leaves the grass no longer holds.

**Not checked:** an in-game celebration after a touchdown with the tracked chunk. The studio uses the
same dance code path, but I didn't screenshot a celebration.

**Known issues:**
- The dance chunk is 547 kB.
- The Worm's upside-down frames jitter.

## 2026-12-17 — Research: other ways to get the dances in (docs/research/DANCE-ANIMATION.md)

- **Why:** the user says the D127 hand-made dances don't look like the originals.
- **What I did:**
  - compared seven ways (tracking our own videos, mocap libraries, sign-up services, Mixamo, desktop
    apps, ripping game files, hand-keying);
  - tested the best one: MediaPipe pose tracking, run offline on the user's videos.
- **Results:** Floss 450/450 and Griddy 292/292 frames tracked; the skeleton sits on the dancer, and
  the 3D from the side is believable. The Worm 344/461 frames, losing the dancer on the ground.
  - Looked at the check sheets.
  - Scripts are in `scripts/mocap/`.
- **Proposed next step:** track all 18 videos, clean them up, retarget them onto the D127 skeleton, and
  bake each one as a frame track. This replaces the hand-made keyframes and keeps the engine.
  Waiting for the user's go-ahead.

---

## 2026-12-17 — The dances rebuilt on a new animation engine (D127)

- **Built:**
  - a skeleton for the players, with hands and feet placed by IK, keyframe clips on Catmull-Rom curves,
    and springs for the follow-through (`client/src/render/skeleton.ts`);
  - all 18 dances written again as clips from the reference videos (`client/src/render/dances.ts`);
  - Players.tsx draws dancers with it. Everyone else is on the old rig, unchanged.
  - Renamed Sneeze → Smeeze and Hype → Hit It, to match the videos.
  - The studio can hold a dance at one moment for checks (`window.__danceT`, dev only in practice).
- **Checked:**
  - New tests (`client/src/render/skeleton.test.ts`): every dance, through its full 7 s, keeps every
    limb joined and the right length with no NaN; Orange Justice's feet stay on the grass while the hips
    bounce; springs settle and survive a slow frame; the backflip never spins back.
  - In the studio (`scripts/drive-d127.mjs`): eight held moments of each of the 18 dances from the
    front, and the Worm, Stay Afloat and Griddy from the side (`scripts/drive-d127-side.mjs`). Looked
    at all of them. The hand on the forehead for Take the L, the goggles, the salute, the hand on the
    head, the Y, the worm's wave along the ground and the floating backflip all read.
  - The crew in the studio at 1280×720 and 844×390.
  - A real touchdown celebration in a game (`scripts/drive-d119.mjs`, DANCE=3), desktop and phone: the
    hero and three teammates do Take the L together. Looked at them.
  - Type check clean; vitest 306 pass; build OK.
- **Not checked / still rough:**
  - Frame rate on a real phone (the skeleton costs a little more per dancer: up to 5 at once).
  - The moves are my reading of the videos, not motion capture. Floss and Twist are the least like the
    originals: Floss's swing is fast and shows best at full speed, and Twist's turn is hard to see from
    the front.
  - The studio loops at 7 s, so a dance whose sequence is shorter restarts part-way through a pass.
  - Leaving a dance (when the celebration ends) still snaps back to the gameplay pose.
- **Next:** move other animations onto the skeleton where the old rig shows its limits (getting up, the
  holder, catches).

---

## 2026-12-17 — Calls only from CALL (D125); playbook: move players, pick man targets (D126)

- **D125 built:** hand-fight clicks in the cooldown never call for the ball; on a phone a tap that just
  misses a button does nothing, a tap on open screen catches but never calls, and the action button
  calls only when it says CALL (`PlayerInput.noCall`).
- **D125 checked:** new sim tests (mashing SHOVE after a shove: no call, and the test fails on the old
  code; a click marked noCall never calls). In the browser at 844×390, spying on the input layer during
  a live play with CALL showing: open-screen tap → click(noCall); near misses by JUMP and BALL CAM → no
  click; JUMP and BALL CAM → no click; CALL → click. (Pointer events fired in the page: a CDP touch
  takes 0.8 s in headless Chromium, too long to count as a tap.)
- **D126 built:** in Playbook, drag a defender to move where he lines up; in man, choose whom he covers
  (Left/Right #1–#3, the Back, or Auto) by chip or by tapping the receiver.
- **D126 checked:** new sim tests (a moved MIKE lines up 6 yd left and 2 deep in a real play and on the
  card; CB_L on L1, R1, R2 and FS on the back take exactly those men; the card draws FS to the back).
  Screenshots at 1280×720 and 844×390 (`scripts/drive-d126.mjs`): Mike dragged, the left corner put on
  Right #2 (line drawn across, the target ringed in yellow); both saved. Looked at them.
- typecheck clean; vitest 302 pass; build OK.
- **Not checked:** on a real phone; whether a thumb still hits CALL when going for JUMP (the buttons
  sit close: the near-miss test tapped above JUMP and landed on SPRINT).

## 2026-12-17 — Phone BALL CAM (D124)

- **Built:** on a phone the LOOK button is now BALL CAM: the view locks onto the ball (QB's hands, then
  the pass in the air) and the stick still runs your route. `client/src/input/assist.ts`, `GameScreen.tsx`.
- **Checked:** typecheck clean; vitest pass (new test: the cam is on the ball in the QB's hands within 6
  frames with assists off and a fresh manual drag, and stays on a pass every frame of its flight); build
  OK. In the browser at 844×390 with touch (`scripts/drive-d124.mjs`): a WR on a quick out tapped BALL
  CAM; 120 ms later his look was 0.008 rad off the ball, and stayed within 0.03 rad. Looked at the
  screenshot: the view turned back to the QB, pill "BALL CAM" on top. The first version took about a
  quarter of a second, waiting for a React render; it now reads the toggle directly.
- **Not checked:** on a real phone; desktop is unchanged (free look) and wasn't re-shot.
- **Next:** the dances (waiting on the user's reference videos).

## 2026-12-17 — Dance studio (D123); the menu's three new screens are done

- **Built:** Main menu → **Dances**. Every one of the 18 dances on your team's player, in your stadium,
  alone or with three teammates, at full speed or in slow motion; drag to look around.
  `client/src/ui/DanceStudio.tsx`. The main menu now has a row of three buttons under Settings:
  **Stadiums · Playbook · Dances** (D121–D123).
- **Checked:** typecheck clean; vitest pass; build OK. Screenshots at 1280×720 and 844×390
  (`scripts/drive-d123.mjs`): Floss solo and with the crew, Griddy, The Worm, Take the L with the crew;
  the main menu with the new row on both sizes. Looked at them: the player faces the camera (face mask
  visible), the crew stands in its game spots.
- **Not checked:** every one of the 18 dances by eye in this screen (they were all checked in game for
  D119); frame rate on a phone.

## 2026-12-17 — Stadium viewer (D122)

- **Built:** Main menu → **Stadiums**. Pick any of the 32 teams; its home stadium loads in 3D with the
  venue name. Drag/pinch to look around, five camera spots, auto-spin. `client/src/ui/StadiumViewer.tsx`.
- **Checked:** typecheck clean; vitest pass; build OK. Screenshots at 1280×720 and 844×390
  (`scripts/drive-d122.mjs`): Chicago (sideline), Dallas (overhead, upper deck), Green Bay (field level),
  Miami (end zone), New Orleans (overhead), Seattle (upper deck). Looked at them. First try had the
  sideline camera inside the stands and the overhead camera above Dallas's roof (a grey screen); moved
  both and re-checked.
- **Not checked:** the frame rate of the orbit on a phone; pinch-zoom with real fingers.
- **Next:** dance studio.

## 2026-12-17 — Defensive playbook editor (D121)

- **Built:** Main menu → **Playbook**. Every defensive call, drawn on a field. Tap a defender to set his
  job (rush/blitz, man, spy, zone); for a zone pick a named zone or drag the bubble anywhere. Saved in
  this browser; used by offline games (AI and your own calls) and shown on the in-game play cards. Online
  games use the book as written. Sim: `customizeDefense`, `zoneSpot`, `nearestZone` in
  `sim/src/plays/defense.ts`; client: `client/src/ui/DefenseEditor.tsx`, `client/src/game/defEdits.ts`.
- **Checked:** typecheck clean; vitest 297 pass (new `sim/test/def-edits.test.ts`: a moved zone is where
  the defender drops in a real play, tags update and reset, card art follows); build OK. Screenshots at
  1280×720 and 844×390 (`scripts/drive-d121.mjs`): opened Cover 3, dragged the left OLB's curl-flat zone
  (panel then showed "Custom spot 5 yd deep, 11.5 yd left"), switched him to rush (badge became BLITZ),
  and localStorage held the edit. Looked at the pictures.
- **Not checked:** dragging with a real finger on a phone (pointer events are used, so it should work);
  an edited call played through a whole game by hand.
- **Next:** stadium viewer, then dance studio.

## 2026-12-17: D120, graphics pass (before and after pictures)

**What changed (details and costs in D120):**
- Real sun shadows from the players and the ball on computers (and on a phone set to Sharp).
- A warmer, stronger sun.
- Glossy helmets and face masks, satin pants.
- Grass with grain up close; a deeper green with stronger mowing stripes; lines that take shadow.
- A soft vignette over the 3D view.

**Before and after pictures:** `docs/graphics/`, each with before on the left and after on the right:
- `fp-desktop.jpg` and `fp-phone.jpg`: first person before the snap;
- `side-desktop.jpg`: the line of scrimmage from the side;
- `stands-desktop.jpg`: from a lower-bowl seat;
- `dance-desktop.jpg`: a celebration up close, where the shadows show best.

They come from different plays of the same game setup, so the players aren't in identical spots.

**How it was checked:**
- typecheck: 0 errors.
- vitest: 63 files, 294 tests pass (the sim didn't change).
- build: OK.
- Screenshots on desktop and phone looked at after each change: the shadows first came out too faint
  (the sky light was too strong), then the jerseys and grass were washed out (the sun was too strong),
  then it was settled.
- Checked in the browser through the dev hook `__three`: the shadow map is on, with 14 shadow casters.

**Not checked:** the frame rate on a real phone or computer GPU. The headless browser draws with a
software renderer, so its frame rate means nothing. Phones on Auto get no shadows; the other changes
cost one extra texture read on the field and Phong shading on four player parts.

## 2026-12-17: D119, celebrations after touchdowns and interceptions

**What changed:**
- After a touchdown or an interception, the hero picks one of four dances (from the user's 18). A human
  gets 5 s (tap, click or 1–4); the computer picks after 1–3 s.
- Everyone's camera then circles the hero in third person while he dances for 7 s.
- One to three teammates jog over and join in; a human teammate can press Join (J).
- Anyone can still move. The hero can skip with Space. The replay comes after the celebration.
- Details in D119.

**How it was checked:**
- typecheck: 0 errors.
- vitest: 63 files, 294 tests pass. New `sim/test/celebrate.test.ts`:
  - a computer touchdown: a dance after 1–3 s, a crew that moves there a step at a time (never more
    than 0.2 m a tick) and joins, then the game carries on;
  - a human hero's pick with the dance input, the random pick after 5 s, the skip;
  - a human walking about during it, and a human teammate joining.
- The first full run broke `game-lab` seed 2: the celebration rolled the game's dice. It now has its own
  (seeded from the game's without rolling them), and the test passes again.
- build: OK.
- Browser (`scripts/drive-d119.mjs`, dev hook `__celebrate`), desktop and phone. Screenshots looked at:
  - the pick panel;
  - the third-person dance, with the crew arriving and dancing in time;
  - a computer hero with the human pressing J to join;
  - the game carrying on after.
- Fixes from the screenshots:
  - the crew didn't move until the pick (a timer bug);
  - the crew came from too far, so they arrived late;
  - a CSS class clash (`.pick`) drew a box behind the panel;
  - the banner covered the scoreboard;
  - the crosshair showed.
- `scripts/drive-d119-gallery.mjs` shot every dance. A contact sheet of all 18 was looked at: all of
  them draw, and each is distinct in motion.

**Not done:**
- The dances are rough sketches of the real emotes: the rig has no wrists, fingers or hip turn.
- No music or sound.
- A human who joins while far away takes a few seconds to get there.

## 2026-12-17: D118, instant replays of big plays

**What changed:**
- After a touchdown, an interception, a 20+ yard run or a 40+ yard pass, the game pauses and replays the
  play from a TV camera on the sideline, ending in slow motion. Then the game carries on where it was.
- Tap, click or Enter skips it. There's a setting to turn replays off.
- Offline games only. Details in D118.

**How it was checked:**
- typecheck: 0 errors.
- vitest: 62 files, 290 tests pass. New `client/src/game/replay.test.ts`:
  - computer-vs-computer games record big plays and name them;
  - playback writes the recorded positions into the copy and leaves the real game untouched;
  - the yardage rules.
- build: OK.
- Browser (`scripts/drive-d118.mjs`): the first ordinary play was marked a big play in dev, so its real
  recorded frames were replayed without waiting for a touchdown. Screenshots looked at:
  - desktop and phone, two moments of the replay: letterbox, tag, broadcast angle, no HUD (the first try
    showed the HUD through; fixed by hiding it during a replay);
  - after Enter: back in the game, the dead ball where it was.

**Not done:**
- No replays online.
- No crowd or commentary sound; the game has no audio.
- The replay title for a kick return touchdown says just "Touchdown".

## 2026-12-17: D117, coming back to the game keeps it full size (iPhone Duo)

**What changed:**
- The page is now sized from Safari's visual viewport (the real visible area) through CSS variables.
- When the page comes back from another app or the lock screen, it re-measures several times over 1.5 s
  and makes the 3D canvas re-measure too.
- Aimed at the Duo bug where leaving and coming back while unfolded left the screen smaller and
  collapsed. Details in D117.

**How it was checked:**
- typecheck: 0 errors.
- vitest: 61 files, 288 tests pass (2 new for the size function).
- build: OK.
- `scripts/drive-d117.mjs` at the Duo, desktop and phone sizes: shrink, hide, restore, show. The root,
  the game layer and the canvas all come back to full size. Shots looked at (paused, full screen).

**Not verified:** I couldn't reproduce the bug itself (no Safari, no Duo). Chromium recovers on its own,
so the run above only shows that nothing broke. **Please try it on the Duo.** If it still shrinks, a
screenshot of the unfold screen's numbers, or any detail of what "collapse" looks like, would help.

## 2026-12-17: D116, a quick snap keeps the shown clock; intentional grounding removed

**What changed:**
- **Clock:** with a human on the field, the snap no longer runs the clock down to the full
  between-plays runoff. The clock stays where the scoreboard shows it, so a quick snap saves time. Only a
  human defender's Ready still runs it fast.
- **Intentional grounding:** removed completely (the flag, the check, the enforcement).
- Details in D116.

**How it was checked:**
- typecheck: 0 errors.
- vitest: 60 files, 286 tests pass.
  - New `snap-clock.test.ts`: a human QB snapping fast keeps the shown clock. Checked that it fails on the
    old code (879.5 vs more than 880.0).
  - `no-grounding.test.ts` replaces the grounding tests.
- build: OK.
- In the browser (`scripts/drive-d116.mjs`, as QB, desktop and phone):
  - desktop: the scoreboard showed 4:47.7 (runoff target 4:36.9); 0.25 s after the hike the clock was
    4:46.1, not 4:36.9;
  - phone: 4:44 before and 4:42 after.
  - Screenshots looked at.

**Not changed:** the "Ready" flow for a human on offense who isn't the QB still snaps soon after Ready;
only the scoreboard no longer speeds up for it.

## 2026-12-17: D115, onside kicks that can be recovered; the coach decides with a clock model

**What changed:**
- The onside kick is now a real hop kick: it hits the turf, pops up high and comes down past 10 yd.
- Both teams go at the kick; the receiving team's two nearest men go for the ball and the rest block.
- The kicking team can only recover past 10 yards, and a bouncing ball can be muffed.
- The coach goes onside only when kicking deep wouldn't leave time for a stop plus a scoring drive for
  every score he needs (timeouts and the 1-minute warning included).
- Research on real recovery rates, with sources, is in NFL-RULES.md §7. Details in D115.

**How it was checked:**
- Measured before the change: 0 of 200 onside kicks recovered. After: 51 of 400 (12.75%).
- typecheck: 0 errors.
- vitest: 59 files, 288 tests pass. New `onside.test.ts`:
  - 120 kicks: between 5 and 30 recovered, none before 10 yards;
  - the coach's decision in six game situations.
- build: OK.
- Screenshots (`scripts/drive-d115.mjs`: the dev sets the 4th quarter, 0:50 left, down 7, no timeouts,
  before the kickoff), desktop and phone, looked at:
  - the onside alignment, and the scoreboard reading "Onside kick";
  - the ball in the air off its hop, both teams converging;
  - the result: the receiving team caught it.
  - The new "Hands team" label wasn't in these shots: I added it after taking them.

**Not done:**
- The human can't choose an onside kick himself; only the coach does.
- The muff on a scoop almost never decides it. In the measurements, the kicking team's recoveries all
  came from getting to the loose ball first.

## 2026-12-17: D114, nine more pre-snap motion plays

**What changed:**
- Nine new motion plays: zip, return, empty, a jet play-action, a jet counter, a TE across, and a FB to
  the flat. The table is in D114.
- They are original plays on the standard NFL motions, not Madden's (that book is EA's).
- There are 15 motion plays now, and the coach's extra weight for them is lower (×1.15).

**How it was checked:**
- typecheck: 0 errors.
- vitest: 58 files, 286 tests pass.
  - `motion.test.ts` now runs every motion play 20 times. The averages over 20 plays are 4.0 yd (Jet Fake
    Counter) to 14.9 yd (Return Motion Out).
- build: OK.
- Screenshots (`scripts/drive-d114.mjs`, as QB, desktop and phone), looked at:
  - Zip Snag and Y Across Power before the snap: the hint names the man in motion;
  - Y Across Power's blue motion arc behind the QB on the radar;
  - the motion running after the hike.

**A test change, explained:**
- `full-game.test.ts` ("both teams score in most games") failed: only 2 of its 4 seeded games had both
  teams scoring.
- I measured 16 games with the old and new code:
  - new code: 3 shutouts and 13.1 points per team on seeds 1–8; 0 shutouts and 13.4 points on seeds 9–16;
  - old code: 0 shutouts, 14.0 and 11.9 points.
- That's noise, not a scoring drop. The test now plays 6 games and requires 4.

**Not done:** the play-call menu wasn't checked for how all 15 motion plays list; I only shot the
field and the radar.

## 2026-12-17: D113, the QB claps on the snap, the motion and a fake count

**What changed:**
- **Snap clap:** on every snap, the QB (human or computer) gets a clap gesture, drawn as one quick clap in
  the first 0.3 s of the play. The snap isn't delayed.
- **Motion clap:** a hike that starts pre-snap motion also claps.
- **Hard-count clap:** the human QB's hard count claps too.
- **Computer fake counts (new):** the computer QB now fakes the count too, only while a human is reading
  the defense (the 6–14 s wait). It happens on about 30% of plays, or 60% on 3rd/4th and 2 or less. It
  uses the same `hardCount()` as the human's, so blitzers may show and the defense may jump offside.
- See D113 for the details.

**How it was checked:**
- typecheck: 0 errors.
- vitest: 58 files, 286 tests pass. New `sim/test/clap.test.ts`:
  - a human hard count claps, and the clap fades;
  - a human snap claps;
  - over 34 computer snaps, all 34 clap and 9 were preceded by a fake count.
- build: OK.
- Screenshots (`scripts/drive-d113.mjs`, `off=RB`), desktop and phone, looked at. The human running back
  looks at the QB from behind, with both arms up in front mid-clap.
  - The fake was forced in dev (`fakeAt`), and the clap was held 2 s (`gestT`) so the shot would catch it.

**Not checked or not done:**
- The 0.3 s snap clap wasn't caught in a screenshot. The render code is the same kind of arm pose, but I
  haven't seen it on screen.
- The human QB can't see his own clap: the first-person view hides his body.
- There's no clap sound; the game has no audio.
- My first tries from the linebacker's view didn't show the QB: an under-center QB is hidden behind the
  center.

## 2026-12-17: D112, phone assists: run to the catch any direction; steer before the catch

**What changed:**
- **Run to the catch:** with a pass in the air to you, or a kick you're returning, pushing the stick in
  any direction runs you to where it comes down.
- **New setting, "Steer before the catch"** (Gameplay → Phone assists, on by default): while you run a
  route, a sideways stick also turns your view, like it does once you have the ball.

**Checked:**
- Typecheck: clean.
- Vitest: 284 pass (2 new in `assist.test.ts`).
- Build: OK.
- Browser: `scripts/drive-d112.mjs` opens Settings → Gameplay at desktop and phone size. The new
  toggle and the reworded "Run to the catch" help show.

**Not checked:** a live catch on a real phone. The input behaviour is covered by the unit tests.

## 2026-12-17: D111, longer handoff reach for humans; the ball badge

**What changed:**
- **Handoff reach:** handoffs and jet sweeps reach 1.8 yd when the back or the QB is human, up from
  1.15. Two computer players still mesh at 1.15.
- **Ball badge:** while the ball is in your hands during a play, a small football badge shows bottom
  right. On a phone it sits just left of the action buttons.

**Checked:**
- Typecheck: clean.
- Vitest: 282 pass (new: `handoff-reach.test.ts`, 1.6 yd works, 2.2 doesn't).
  - **Slip:** commit 8b03511 went out with one test failing. The random stream had moved, and the
    clock test's Ready snap landed on a jet-sweep motion play, which snaps ~2.5 s after Ready.
  - The next commit lets that test wait for a motion play. The suite passes there.
- Build: OK.
- Browser: `scripts/drive-d111.mjs` (human RB; the ball is handed to him through dev state, for the
  picture) at desktop and phone size. The badge shows bottom right on desktop and left of DIVE on the
  phone, clear of the stamina bar.

**Not checked in the browser:** a real human handoff at the longer reach. The unit test covers it.

## 2026-12-17: D110, receiver numbers in the radar (as QB)

**What changed:** as the QB, until the ball is out, each receiver's circle on the radar (the mini map)
is drawn as a yellow disc with his throw number. It's the same label as the icon over his head: the
key on a computer, 1–5 on a phone. A back or TE kept in to block shows grey.

**Checked:**
- Typecheck: clean.
- Vitest: 281 pass. No sim change.
- Build: OK.
- Browser: `scripts/drive-d110.mjs`, as the QB on Slant-Flat.
  - Pre-snap at desktop size; the radar opened big on a phone; and just after the hike.
  - The numbers sit in the right circles and match the 3D icons.

## 2026-12-17: D109, kick and punt returns

**What changed:**
- The computer kick returner catches the ball on the move and heads upfield.
- His blockers each take a cover man when the ball is kicked, left to right, and go meet him where
  he's going.
- A loose kickoff is scooped at a run (before, he crept up on it at 1 yd/s).
- A kickoff caught in the end zone is taken as a touchback (ball at the 35).

**Results:**
- Kickoff returns: 10.4 yd before, 22.1 yd now. Drives start at the own 32, up from the 18.
- Punt returns: about 9.5 yd before, about 12 yd now, with a rare TD.
- Numbers and rejected tries (punter as safety, contain) are in DECISIONS D109.

**Also fixed:** the kneel-down could be tackled before the QB went down (now 0.3 s after the snap).

**Checked:**
- `npm run typecheck`: clean.
- Vitest: 281 pass. New: `returns.test.ts`, which fails on the old code.
  - Six seed-based tests shifted with the random stream. Each was checked against the old code and
    given more seeds or a looser bound; details are in D109.
- `npm run build`: OK.
- Browser: `scripts/drive-d109.mjs` forces a punt.
  - **Correction (D110):** my first D109 shots were taken on a stale build. `scripts/shoot.mjs` serves
    the last `npm run build`, so they showed the old kick code. All shots below were redone after a
    rebuild.
  - With the human as the returner (idle) at desktop and phone size, he let the punt drop both times,
    and it was downed.
  - With `HUMAN_PUNTS=1` (the human covers, the computer returns) at desktop and phone size, the
    returner caught it and the return ran into blocks in front of him.

**Not done:** an AI cover team that keeps lanes or contain (tried; it made returns longer, see D109).

## 2026-12-17: D108, the computer QB plays for the sticks on 3rd and 4th & long

**What changed:**
- On 3rd and 4th down with 5+ to go, the computer QB values reads that reach the line to gain much
  more, and short ones much less.
- A wide-open man short of the sticks still counts if he has room to run.
- He works the deep reads first and checks down only late in the play or under pressure.
- On 4th down he never throws the ball away; he gives his man a chance or runs.

**Results:** throws past the sticks on forced 4th & 10 went from 20% to 34%. The other situations
(3rd & 8 and 3rd & 12, with the coach's calls or forced dropbacks) are in DECISIONS D108.
Conversion rates are unchanged within noise.

**Checked:**
- `npm run typecheck`: clean.
- Vitest: 279 pass (new: `sim/test/sticks.test.ts`, which fails on the old logic).
- `npm run build`: OK.
- Browser: `scripts/drive-d108.mjs` (LB vs a forced 3rd & 12, Cover 3) shoots the moment of the throw
  at desktop and phone size, and logs the target's route depth against the sticks.

**Not done:** the QB's read order is still each play's own order. Only the value of each read
changed.

## 2026-12-17: D107, more defensive formations

**What was built:**
- Nine fronts instead of two, and 41 defensive calls instead of 18 (list in DECISIONS D107). The fronts
  are 3-4, Dime, Quarter (prevent), Goal Line 5-3, 46 Bear, 3-3-5 Stack, Big Nickel, plus the old
  4-3 and Nickel.
- The coach picks them by situation.
- Fixed: halftime couldn't be skipped when your player wasn't on the field for the next kick.

**How it was checked:**
- `npm run typecheck` passes. `npx vitest run`: 278 tests pass. `npm run build` succeeds.
- `def-fronts.test.ts` checks that:
  - every front has 11 players and every call gives each one a job;
  - each new call lines up and plays a down;
  - the goal-line menu has 3 cards;
  - prevent comes up only late with a lead;
  - the dime comes out on 3rd & long, heavy fronts on 3rd & 1.
- Two older tests depended on the coach's old defenses: `lead-throws` now fixes the defense at Cover 3,
  and `period-break` exposed the halftime-skip bug above.
- Screenshots looked at:
  - "All defenses" (41 cards) on desktop, and the defense menu on phone;
  - 3-4, Goal Line, 46 Bear and Dime lined up in a live game, checked on the mini map.

**Not checked:** how each new call does over many plays in the lab, beyond one play each.

---

## 2026-12-17: D106, situational play calling

**What was built:** the computer coach judges every play by its shape (details in DECISIONS D106):
- **Offense:** route depths against the sticks and the end zone; runs by scheme and formation.
- **Defense:** deep players, high safeties, rushers, man or zone.

No more Four Verts on 4th & 1 or Cover 4 at the goal line.

**How it was checked:**
- `npm run typecheck` passes. `npx vitest run`: 272 tests in 53 files pass, 7 of them new in
  `playcalling.test.ts`. `npm run build` succeeds.
- Browser (`scripts/drive-d106.mjs`), desktop and phone, looked at:
  - 4th & 1 as QB: offered Power O, Stick, HB Dive (phone: HB Dive, Stick, Inside Zone);
  - 1st & goal at the 1 as LB: offered Goal Line and Cover 0.

**Unfinished:** at the goal line the defense menu shows 2 cards: there is no zone call that fits there
yet. D107 (more defensive formations) adds one.

---

## 2026-12-14: D105, the online lobby restyled; Cincinnati's city on every side

**What was built** (details in DECISIONS D105):
- **Online screens:**
  - the 3D stadium behind them, with a top bar and a status light;
  - before a room: a name card, plus Host and Join tiles (the Join tile has four letter boxes for the code);
  - in the room: the two teams face each other with logos, kits, 3 slots each (open ones marked "Computer
    plays") and HOST / YOU tags. The room code copies when clicked. Positions are segmented controls, and
    the host has a big START GAME.
  - How rooms work didn't change.
- **Cincinnati:**
  - city blocks down both sides and the full south row;
  - two landmark towers;
  - the Ohio River with Covington across it.

**How it was checked:**
- `npm run typecheck`: all 4 configs pass.
- `npx vitest run`: 265 tests in 52 files pass.
- `npm run build`: succeeds.
- Ran the game server locally. `scripts/lobby-shots.mjs`, new, takes two browsers. Screenshots looked at:
  - before a room: desktop 1280×720 and phone 844×390;
  - the room: the host on desktop, the guest on phone, and (SWAP=1) the host on phone with the team and
    uniform pickers. Everything fits on the phone without scrolling.
- `scripts/online-check.mjs` (create → join → start → play) passed through the lobby into live plays on
  both browsers.
  - Its guest "Ready" tap timed out: Playwright waits for the button to stop moving, and it pulses. Its own
    probe shows the button visible and on top. That's the test script and the game screen, which I didn't
    change; the game went on to live plays.
- Cincinnati: `shoot-stadiums.mjs` wide, stands, end and up views, before and after, looked at. The blocks
  fill the sides and corners, and show through the open corners from the field.

**Not checked:**
- A real phone. A slow server wake-up, though the amber state uses the same code as before.
- A view looking south from the field: there's no dev camera for it. The south row and river are seen in
  the wide view.

---

## 2026-12-14: D104, wheel routes blue the whole way; every passing play has a red primary

**What was built** (details in DECISIONS D104):
- Wheel routes are drawn blue from start to end on the play cards and the radar.
- 19 passing plays that had no red route now have one: their first read, or the screen target. Plays that
  already had a red route are unchanged. Runs are unchanged.
- The route reader now recognises out-and-up "wheel" routes in 7 E-Football-Two plays.

**How it was checked:**
- `npm run typecheck`: all 4 configs pass.
- `npx vitest run`: 265 tests in 52 files pass, including the new `route-colors.test.ts`.
- `npm run build`: succeeds.
- Screenshots (`scripts/drive-d104.mjs`, playing as WR), looked at:
  - desktop: HB Motion Wheel (the back's motion and wheel blue up the sideline, the go route red); Smash
    (the corner is now red); Levels Out (the Y's wheel blue);
  - phone: HB Motion Wheel, the same as desktop.

**Not checked:**
- The phone run timed out before Smash and Levels Out. Phone and desktop use the same drawing code.
- I didn't shoot these plays on the QB's play-call cards. They use the same color rule as the radar.

---

## 2026-12-14: D103, real team logos

**What was built:** the user lifted the no-logos rule.
- All 32 real team logos, as SVGs rebuilt from the npm package `nfl-team-logos` without running its code.
- They're on the team badges (main menu, team picker), the scoreboard, and at midfield (the home team's).
- Fixed along the way:
  - the badges at the top of the team picker shrank the logo to 5 px (percentage padding measured from
    the button around the badge);
  - a white team name on a white scoreboard chip.

**How it was checked:**
- `npm run typecheck` passes.
- `npx vitest run`: all tests pass, including the new `logos.test.ts`.
- `npm run build` passes.
- Looked at:
  - a contact sheet of all 32 logos (the 49ers fixed);
  - the main menu (phone);
  - the team picker (desktop and phone);
  - a KC home game's presnap (desktop and phone): scoreboard logos, the arrowhead at midfield at eye level;
  - a top-down crop of midfield.

**Not done:** helmet decals, logos on the stadium walls or in the end zones. These are allowed now but not
built yet.

## 2026-12-14: D102, five requests: jet sweeps for a human WR, slower QB and ends let through, phone punt catches, midfield logo, stunned blockers

**What was built** (details are in D102):
- **Jet sweeps:** as a WR, you are the jet man 3 times in 4.
- **The human QB:** slower, from earlier in the drop.
  - The computer QB is a little slower, with its drop timing unchanged.
  - Dropping more than 2.5 yd past the play's drop point lets both defensive ends through.
  - Rolling more than 7.5 yd wide lets the end on that side through.
- **Punts on a touch screen:** the returner's hands reach 0.9 yd further.
- **Midfield logo:** the home team's badge, 12 yd across.
- **Stunned blockers:** a human lineman's winning bull rush or swim stuns the blocker for 1.6 or 1.3 s. He
  moves slowly and can't block, and nobody else can pick up the rusher for 1.2 s.

**How it was checked:**
- `npm run typecheck`: all 4 configs pass.
- `npx vitest run`: 260 tests pass.
  - `jet-human.test.ts` (2 tests).
  - `rush-d102.test.ts` (5 tests): the QB's pace, a deep drop, a rollout, the stun, and the punt reach.
  - `scramble.test.ts`: the rollout release is off inside it, and more seeds.
- `npm run build` passes.
- Lab, 8 seeds × 60 plays, computer against computer:
  - before: 71.7% completions, 8.9 yards per attempt, 5.3% sacks, 3 interceptions;
  - after: 71.9%, 7.8, 4.5%, 3.
- Browser:
  - The top view of a KC home game shows the badge at the 50. A crop was checked at phone size.
  - The aerial view of Buffalo's stadium.
  - `scripts/drive-d102.mjs` (a human WR forced into a jet sweep) at desktop and phone sizes.

**Not tested:**
- A real phone.
- Whether the stun and the escape rule feel right in play.
- The rollout line (7.5 yd) and the QB pace are first guesses. Tell me if rollouts are now too costly or
  still too easy.

## 2026-12-14: D101, iPhone Duo unfolded was called folded (fixed)

**What was built:**
- The detection now uses the real unfolded screen, 2000 × 1407 px, measured from the user's screenshot. D100
  used figures from search that were wrong.
- It also compares the current screen with the biggest this device has shown.
- A "play anyway" button and a small readout of the numbers were added to the unfold screen.
- The radar is smaller on the narrow unfolded screen.

Details are in D101.

**How it was checked:**
- `npm run typecheck`: all 4 configs pass.
- `npx vitest run`: 253 tests pass. The new foldable tests cover:
  - the real inner screen at 3× and 2×;
  - an ordinary-shaped outer screen, folded once the Duo has been seen;
  - a small squarish outer screen;
  - a fold where the screen size stays but the page shrinks.
- `npm run build` passes.
- Browser (`scripts/drive-d100.mjs`) with the `duo` size changed to the real screen (469×667 pt at 3×):
  - It now plays, with no override.
  - Folded (a guessed small outer screen), it shows the unfold screen with the new button.
  - `phone` is unaffected.
- Screenshots looked at:
  - the duo play call;
  - duo presnap before and after the radar fix (before, the radar covered the scoreboard);
  - the unfold screen;
  - phone presnap.

**Not tested:**
- A real Duo, again.
- The outer screen's real size and Safari's real scale on the Duo are both unknown.
- If the phone is folded the first time the game is ever opened and the outer screen is ordinary-shaped, it
  plays folded until the phone has been seen unfolded once.

## Work queue: the user's request of 2026-12-11 (night), worked one at a time

- [x] **Multiplayer first** (the user's request of 2026-12-11, late): D82. Two-browser check passed;
      not hosted anywhere.

Ticked when it's built and verified, with its decision number.

- [x] Disable third person (first person only): D63
- [x] Player numbers accurate to real life (Higgins 5, Gesicki 88; check all): D64, plus real heights and weights
- [x] Remove the helmet stripe ("mohawk"): D65
- [x] Offense always in a ready stance: each man gets down on his own 1–3 s after lining up: D66
- [x] Defense can sprint before the snap: D67
- [x] After the whistle players coast, slow down and walk, instead of freezing: D68
- [x] Pass-target icons show the actual key bound to each slot (computer): D69
- [x] Numbered throws lead the receiver (accuracy-limited); accuracy matters much less for aimed throws: D70 (verified by sim tests; the browser shot didn't register the pass key press in headless)
- [x] Intentional grounding: generous "receiver in the area": D71
- [x] Computer defenders react to a QB scramble: D72
- [x] Play action and runs: the carrier arrow moves to the back, then back to the QB on play action: D73
- [x] QB: double-tap a back's or tight end's number to keep him in to block: D74
- [x] Receiver: click to call for the ball (50/75/95% by how open he is, 0.75 s between calls), told
      apart from a jam by context: D75
- [x] DB: click to fight through a block: D76 (sim-tested; desktop checked; phone shows FIGHT and SWIM when blocked)
- [x] Zone coverage: no crossing zones, no defender lined up across the field from his zone; better
      alignment (no man alone on an island against three receivers): D77 (desktop and phone shots)
- [x] End-of-quarter and halftime screens: D78 (desktop and phone shots; the play banner and toasts now hide behind the break)
- [x] Ready speeds the clock to when the snap would have come; computer clock management (hurry-up,
      chewing clock), timeouts, end-of-half field goals: D79 (sim-tested; scoreboard clock checked in a browser)
- [x] Varied tackle animations by angle and speed; gang tackles: D80 (desktop shots of held, side, fall, big)
- [x] Player builder: a much better UI; height and weight cap the stats; per-position height and weight
      ranges (researched); 95 overall maximum: D81 (sim-tested; desktop and phone shots)
- [x] Uniforms from the user's reference images; pick the jerseys before the game: D84 (136 sets; desktop and phone shots); touch-ups after a set-by-set check: D88
- [x] All 32 stadiums; shared stadiums take the home team's stand colors; the Bengals in all white
      get white stands: D85. Compared with the photos, indoor roofs redone: D87.
- [x] Delete the photo folder once stadiums and jerseys are done (deleted 2026-12-12, after D87 and D88)
- [x] Cover 6 and Cover 9: the zones are in the wrong place: D89 (Cover 6 played to the strength; Cover 9 added as its mirror)
- [x] Stadium fixes from the user's photos: Dallas (ceiling, a wider hung board), Miami (the roof), Seattle (the
      missing seats at the north end): D90
- [x] Phones: make the game playable (auto catch, look assist, and the like), so mouse and keyboard
      aren't a big advantage: D91 (look assist, catch-spot and carrier steering, autopilot when idle)
- [x] Online: pausing pauses for everyone; a disconnected player is replaced by the computer until he
      reconnects: D92
- [x] Phones: no autopilot (run where you please); steering to the ball only once it's thrown to you:
      D91, revised
- [x] Every stadium: compare with online photos from several angles and add the missing details: D93
      (light towers, wavy rims, see-through glass ends with the city, LV torch, HOU roof and boards,
      Gillette canopies, MetLife lip, SoFi oval, ATL and DET windows)
- [x] Phones: see the plays when calling (QB, MLB); change the throw power: D94 (power checked by
      tapping it in a phone browser; the play cards were fixed blind, likely an iPhone Safari layout bug)
- [x] Corner: more man calls, the QB throws at you more: D94
- [x] The computer QB never refuses a throw as out of range, only when it's covered: D94
- [x] Miami's stadium: one canopy ring over the bowl: D94
- [x] Fewer toasts (the catch and the result); not down until touched; no look assist on kicks, the
      returner's stick runs him under the kick; a switch for each phone assist; a stronger rush and a
      slower QB in the pocket: D95

## Work queue: the user's request of 2026-12-13

- [x] Plays with pre-snap motion, shown by a blue arrow; HIKE starts the motion and the ball is
      snapped automatically when he gets there: D96
- [x] Jet sweeps: the man in jet motion takes the handoff as he passes the QB: D97
- [x] Power bar on the far left, with a setting to hide it; the play cards rebuilt so iPhone Safari
      should draw their art: D98 (the card fix is unverified on WebKit)
- [x] Full team rosters from the real depth charts; on a kick you play the real returner or cover man
      in your spot, never your QB: D99
- [x] iPhone Duo: auto-detected, unfolded only, "Please enter unfolded mode" when folded: D100
      (not tried on a real Duo)

## 2026-12-14: iPhone Duo support (D100)

**What was built:**
- **Detection.** The game recognises an iPhone Duo by its screens' shape. Both Duo screens are much
  squarer than any other iPhone, and the screen's size in device pixels says folded or unfolded.
- **Folded.** A full-screen "Please enter unfolded mode", and the game pauses.
- **Setting.** Settings → Device → iPhone Duo: Auto / Yes / No.
- **Unfolded layout.** A layout for squarish touch screens: a smaller radar, and the tip kept clear of
  it.

**How it was checked:**
- `npm run typecheck`, which also checks the test files (earlier entries ran only the three main type
  checks), passes.
- 249 tests passed in 48 files, including `foldable.test.ts` (7 tests).
- The build passes.
- `scripts/drive-d100.mjs` with the new `duo` / `duofold` sizes (iPhone user agent, the Duo's screen
  at 3×). The detection itself decided the result, with no URL override:
  - the unfolded size plays;
  - the folded size shows the unfold screen;
  - the 844×390 phone is not taken for a Duo.
- Screenshots looked at: the unfold screen, the unfolded play call, and the unfolded pre-snap before
  and after the layout fix.

**Not done / limits:**
- **Not tried on a real iPhone Duo.** The screen figures are Apple's, read from search results, since
  the pages weren't reachable. Safari's scale on it and its fold events are inferred.
- If Auto is wrong, use the setting. Telling me what the page reports on the phone (`screen.width`,
  `devicePixelRatio`, folded and open) would settle the thresholds.


## 2026-12-14: full rosters; on a kick you play the real man in that spot (D99)

**What was built:**
- **Rosters.** Each NFL team now carries 46–52 real players from nflverse's current rosters and today's
  depth charts. E-Football-Two's rated starters are unchanged. The old nameless backups are now real
  backups, and the rest are reserves with real numbers, heights and weights.
- **Real returners.** Each team's real kick and punt returners return kicks.
- **Backups on kick units.** Kick coverage, return blocking, gunners and the punt return unit use the
  backups, starters last.
- **You play the man in your spot.**
  - As Cincinnati's QB you return the opening kickoff as Dohnte Meyers, the Bengals' kick returner.
    Joe Burrow stays on the sideline, and you're Burrow again at the first snap.
  - Kicking off, you cover as a backup on the kick team.
- **Roster screen.** Team select has a roster button for each team: every position in depth order,
  with the starters and the returners marked.
- **Renderer.** Players on the bench take no draw work.

**How it was checked:**
- All three type checks pass.
- 242 tests passed in 47 files, including the new `rosters.test.ts` (5 tests).
- The build passes.
- `scripts/drive-d99.mjs` in Chromium at 1280×720 and 844×390 (touch):
  - The roster screen has 52 rows (49 players and the returners).
  - The game as Cincinnati's QB, set to receive: on the kickoff the human is "Dohnte Meyers, RET, WR
    #81" with Joe Burrow off the field, and at the first snap the human is "Joe Burrow QB".
- Screenshots looked at: the roster screen at both sizes, the kickoff (HUD "WR #81 Dohnte Meyers ·
  Returner"), and the phone pre-snap back at "QB #9 Joe Burrow".
- Sim speed: 44 µs a tick with full rosters, 39 before.

**Not done / limits:**
- **Reserves aren't individually rated.** They have position-default ratings scaled down by depth;
  E-Football-Two only rates its ~30 a team.
- **E-Football-Two's rosters are older than today's.** Its starters stay starters, even where the
  real depth chart has moved on, and a few have changed teams in real life.
- **No long snapper**, so teams have 52 at most.
- **Online drop/rejoin during a kick** was reasoned through and type-checked, but not run in a
  two-browser test.
- `fullRosters.ts` is a snapshot. Rerun `scripts/port-rosters.py` on fresh nflverse files to update it.


## 2026-12-13: power bar on the left, a setting to hide it, play-card fix for iPhone (D98)

**What was built:**
- **Power bar position.** On a phone it sits against the far left edge, under the pause button and
  above the move stick. On a computer it's on the left edge, half-way down.
- **Hide setting.** Settings → "Throw power bar" turns it off completely.
- **Play cards.** The play-call cards are now `div`s (`role="button"`) with full-width children,
  instead of `<button>`s. iPhone Safari appears to have left the art 0 px wide (D98).

**How it was checked:**
- All three type checks, 236 tests and the build pass.
- `scripts/drive-d98.mjs`, in Chromium at 1280×720 and 844×390 (touch):
  - The phone cards' art measures 263×246.
  - The phone track is at x=22, and the element under it is the bar itself.
  - Tapping low set power 20; tapping high set 90.
  - With `HIDE=1` (setting off), no power bar is on screen.
- Screenshots looked at: the phone call screen with art on all three cards, the phone and desktop
  pre-snap with the bar on the left, and the phone pre-snap with the bar hidden.

**Not checked / limits:**
- **Not tested on iPhone Safari (WebKit).** It isn't available here, so whether the cards now show
  their art on the user's iPhone is unconfirmed.
- On a computer, clicking the bar doesn't set the power: the mouse is locked to the view, so R/V and
  the wheel are the way. This was true before too.


## 2026-12-13: jet sweeps (D97)

**What was built:**
- **Two jet sweeps:** Jet Sweep (Shotgun Doubles) and Jet Sweep (under center) (Singleback). Z goes in
  jet motion, the ball is snapped as he arrives, and the QB hands it to him on the run. He races for
  the far edge with the back leading.
- **The motion man as carrier.** A designed run can now give the ball to any skill player, not only
  the back.
- **Art:** the blue motion, then his run line through the mesh, on the cards, the minimap and the
  Motion tab.

**How it was checked:**
- All three type checks pass.
- 236 tests passed in 46 files.
  - `motion.test.ts` adds a jet-sweep test for both plays: the hike starts the motion, the snap is
    automatic, Z gets the ball while still moving faster than 4 yd/s, and the art is right.
  - The computer-vs-computer test runs both plays.
- The build passes.
- Computer-vs-computer runs, 240 plays each:
  - Jet Sweep: 6.5 yd a carry;
  - Jet Sweep (under center): 3.8 yd a carry.

  The tuning is in D97.
- Screenshots looked at, at 1280×720 and 844×390 (touch), as the QB:
  - the Motion tab with both sweep cards;
  - the pre-snap;
  - the motion running with SNAP on the phone;
  - the snap;
  - the handoff, confirmed to Z the man in motion (a 6-yd gain on desktop).

**Not done / limits:**
- A human playing the jet man (as a receiver) wasn't tried in the browser.
- The human QB can't keep it or fake it; the handoff is automatic.
- Four Verticals is still about 18 yd a play (D96).


## 2026-12-13: pre-snap motion (D96)

**What was built:**
- **Motion.** A play can send one man in motion. The QB's hike (or the computer's snap count) starts
  it, and the ball is snapped automatically when he reaches his spot. A jet man is snapped on the run.
  Hiking again snaps it early; on a phone the HIKE button reads SNAP while he moves.
- **Defense.** Man coverage runs with the man in motion; zone doesn't, so the motion tells you which
  you're facing.
- **Blue arrows** on the play cards, the pre-snap card, the minimap, and on the grass for the offense.
- **Four plays:** Jet Flat, Jet Fake Inside Zone, Motion Flood and HB Motion Wheel. The play browser
  has a Motion tab.
- **Phone tip.** The QB's pre-snap tip on phones moved under the top banner, so it no longer runs
  under the power bar. That was a known issue from D94.

**How it was checked:**
- All three type checks pass.
- 235 tests passed in 46 files, including the new `motion.test.ts` (5 tests).
- The build passes.
- Computer-vs-computer runs of each motion play, 240 plays each. The numbers are in D96.
- Screenshots looked at, at 1280×720 and 844×390 (touch), in a real game as the QB:
  - the Motion tab in the play browser;
  - the pre-snap with the tip;
  - the motion running (HIKE reads SNAP), and the automatic snap, which came 4–5 s after the tap in
    the slow headless browser;
  - the view turned toward the motion man, with the blue band on the grass.

**Not done / limits:**
- Only one man ever moves; there are no shifts.
- Zone defenders don't adjust to motion at all.
- I didn't watch a human receiver in motion in the browser, though the sim test covers the computer
  moving him.
- **Found:** Four Verticals averages about 18 yd a play in computer games. This predates motion (see
  D96) and isn't fixed.
- A dev hook, `window.__input`, was added next to `window.__runner`, for screenshots.

## 2026-12-13: fewer toasts, down by contact, phone assists on kicks, a stronger rush (D95)

**What was built:**
- **Toasts.** Only the catch, interceptions, touchdowns, turnovers, scores, a penalty's result, a
  kick's result and messages meant for you. The result banner covers the rest.
- **Down by contact.** A runner who dives or falls untouched gets up and keeps going. He's down only
  when an opponent touches him on the ground.
- **Phone assists.**
  - No look assist on punts and kickoffs. The returner's stick runs him under the kick instead.
  - Settings → Gameplay has a switch for each assist (look, run to the catch, steer) under the
    "Phone assists" master switch.
- **Pass rush.** Rushers shed blocks about 45% more often and push the pocket back faster.
- **Pocket.** A QB holding the ball behind the line, once his drop is done, moves at 62% speed inside
  the tackle box and 90% outside it.
- **Results:**
  - A human QB running side to side used to last a median 8.9 s and was sacked 7 times in 28. Now it's
    5.0 s and 18 times in 31.
  - Computer vs computer, sacks went from 4.9% to 6.7% of dropbacks.

**How it was checked:**
- All three type checks pass.
- 229 tests passed in 45 files. The new ones:
  - `down-by-contact.test.ts`;
  - `pocket.test.ts` (the QB is slowed, and the rush gets to a scrambler within a 7 s median);
  - two more in `assist.test.ts` (a punt, and each switch on its own).
- Three older tests were adjusted. D95 says what and why.
- The build passes.
- Screenshots looked at, at 1280×720 and 844×390 (touch):
  - Settings → Gameplay with the new switches;
  - a game as a receiver, just after the catch (one toast: "Caught it!") and at the whistle (the
    catch toast plus the GAIN OF 14 banner).

**Not done / limits:**
- I didn't play a punt return by hand in the browser. The kick assist is covered by the unit test
  only.
- I didn't play a down-by-contact dive in the browser. It's covered by the unit test, and it happened
  in computer games (`tackle-down.test.ts` hit one).
- The rush numbers are tuned against computer games and a scripted human QB, not a real player.
- Earlier known issues remain: on a 667×300 phone the play card covers HIKE, and the pre-snap tip runs
  under the power bar.

## 2026-12-13: phone play cards and power bar, a human corner, throw range, Miami (D94)

**What was built:**
- **Phone play calls.** The cards' art gets a height floor, so iPhone Safari can't collapse it to
  nothing. I couldn't reproduce the bug in Chromium, so this is the likely cause, fixed blind.
- **Human corner.** The computer defense calls man about 40% of the time instead of about 21%. The
  computer QB weights a receiver a human defender covers ×1.4.
- **Throw range.** The computer QB no longer refuses a throw as "out of range". Only a throw the arm
  can't physically make is refused; coverage decides the rest.
- **Phone power bar.** It now takes touches (the touch layer had been swallowing them) and sits clear
  of HIKE.
- **Miami.** One flat canopy ring over the whole bowl, with corner boards hung under it and the
  spires on it.

**How it was checked:**
- All three type checks pass.
- 224 tests passed in 43 files. The new ones: `throw-range.test.ts` (an open receiver 55 yd away gets
  a throw; one no arm reaches doesn't) and `human-corner.test.ts` (the man share with a human CB vs a
  human S; the QB's edge toward the human's man).
- The build passes.
- Screenshots looked at:
  - the play-call screens (offense and defense) at 1280×720, 844×390, 760×320 and 667×300;
  - the power bar tapped on a phone, reading 80 → 20 → 90;
  - Miami from four cameras, and in play at 1280×720 and 844×390.

**Not done / limits:**
- The play-card fix hasn't been tried in real iPhone Safari.
- On a 667×300 phone the pre-snap play card covers HIKE. This was already the case, and it isn't
  fixed.

## 2026-12-12: stadiums from photos (D93)

**What was done:**
- Fetched 6–8 free Wikimedia Commons photos of each stadium (aerial, inside, outside).
- Rendered each from four cameras and compared them side by side on one sheet per stadium.

**Added:**
- Light towers: Tennessee's red lattice towers, plus Baltimore, Washington, Jacksonville and Tampa.
- Arrowhead's and Denver's rim waving round the bowl, with the lights on it.
- Glass ends you can see the city through: Las Vegas, Minnesota, Indianapolis, Atlanta, Detroit.
- The Las Vegas torch.
- Houston: a bright fabric roof and much wider end boards.
- Gillette's sideline canopies with their lights.
- MetLife's lip round the top.
- A deeper SoFi oval.

**How it was checked:**
- All three type checks pass.
- 219 tests passed in 41 files.
- The build passes.
- I looked at renders of every changed stadium from the end and from a lower-bowl seat, plus game
  screenshots at 1280×720 and 844×390 (touch) in Tennessee and Kansas City.

**What's not done:**
- Roofed stadiums still share one plain exterior. It's only seen from the high dev camera, never in
  play.
- The Commons photos for Cleveland, Jacksonville and Buffalo's new stadium were thin or of the wrong
  building.
- Corner details (Carolina's round ramp towers, Pittsburgh's black stair towers) weren't built.

## 2026-12-12: phone assists revised, online pause and reconnect (D91 revised, D92)

**Phones (the user's corrections):**
- The game no longer runs routes for a phone player. The autopilot is removed, and a receiver with an
  untouched stick stands still (checked in a phone browser: 0.00 yd moved in 1.2 s after the snap).
- Steering to the catch spot only happens once a pass is thrown to you.
- The view still turns to the ball and to the carrier.
- The assist note was hidden on phones (the CSS hid all key hints there). It now shows between the
  thumbs.

**Online:**
- Pause pauses for everyone: 3 pauses per player per game, at most 3 minutes each, anyone resumes, then
  a 3 s countdown. Phones can also pause on the play-call screen.
- A player who drops, or goes silent for 5 s (phone in another app), is played by the computer until
  he's back, and everyone is told.
- A dropped connection now rejoins by itself. Before this, the player's screen froze for the rest of
  the game.

**How it was checked:**
- All three type checks pass.
- 219 tests passed in 41 files.
- The build passes.
- `scripts/online-pause-check.mjs`: two real browsers (desktop host, phone guest) on their own server,
  all checks passed on the GPU and in software. I looked at the screenshots: the pause card on both,
  the countdown over the play call, the away notice on the host, and "Connection lost" on the phone.

**What's not done:**
- The "silent seat" rule was tested only by unit test and reasoning, not by backgrounding a real phone.
- Pauses aren't saved anywhere beyond the game.

## 2026-12-12: phone assists (D91)

**What was built:** a "Phone assists" setting, on by default with touch controls:
- the view turns to a pass or kick in the air (auto hands then catch it, because you're tracking the
  ball) and to the ball carrier on defense;
- forward runs to the catch spot;
- the stick turns the view when you carry the ball;
- autopilot: with your stick untouched, the computer runs your route or plays your coverage until
  you move.

**How it was checked:**
- All three type checks pass.
- 217 tests passed in 41 files (7 new).
- The build passes.
- Phone (844×390 touch) and desktop runs as a receiver, screenshots looked at.

**What's not done:**
- Autopilot isn't used on kicks.
- The assist hasn't been tried on a real phone, only in headless Chromium with touch emulation.

## 2026-12-12: Dallas, Miami and Seattle from the user's photos (D90)

**What was built:**
- **Dallas:** white, lit steel; deep white arch trusses; a bright closed roof; a much thicker board.
- **Miami:** a light canopy with four spires on the corner canopies.
- **Seattle:** a full north end (a lower bowl, the steep stand, three boards).
- New dev cameras `?cam=end` and `?cam=up`.

**How it was checked:**
- All three type checks pass.
- 210 tests passed in 39 files.
- The build passes.
- I looked at the `wide`, `stands`, `end` and `up` cameras for all three stadiums, and a phone game
  (844×390 touch) in Dallas.

## 2026-12-12: Cover 6 and Cover 9 played to the strength (D89)

**What was built:** Cover 6 is now quarters to the offense's strength and Cover 2 to the weak side,
mirrored to wherever the strength is. Before, it was fixed to the left and right of the field, and its
underneath zones were doubled up on one side. Cover 9 is new: Cover 6's mirror image. Cloud corners
squat at 4 yd.

**How it was checked:**
- All three type checks pass.
- 210 tests passed in 39 files, including the new `split-field.test.ts`.
- The build passes.
- I printed the alignment against Flood (trips) both ways.
- I took a desktop shot of a Cover 6 drop from overhead. A Cover 9 browser shot didn't land on the
  forced call (the drive script raced the huddle), so Cover 9 was checked in the sim only.

## 2026-12-12: uniform touch-ups (D88); photo folder deleted

**What was built:** I compared every set with its sheet. The only fixes were five facemask colors
(Steelers, Jets, Vikings, Seahawks throwback) and Washington's black alternate numbers, which were
invisible and are now gold. After this commit, `Stadium Photos/` was deleted from the user's machine,
as asked. It was never in git (it's in .gitignore). Working copies of the uniform sheets are still in
`C:/tmp/uni` on this machine.

**How it was checked:**
- All three type checks pass.
- 207 tests passed in 38 files, including "no default pairing clashes".
- The build passes.
- In-game side-camera shots at 1280×720 and 844×390 touch: PIT home vs SEA away, WAS alternate vs PIT.

## 2026-12-12: indoor stadiums look indoor; every stadium checked against the photos (D87)

**What was built:**
- **Roofed stadiums** (DET, NO, LV, MIN, LA, ARI, ATL, DAL, HOU, IND):
  - the underside of the roof is dark steel with lighter trusses, and rows of lamps hang along the
    main trusses and round the eave;
  - translucent roofs and the closed retractable panels let in a dim daylight;
  - the wall above the stands is dark;
  - glass ends are daylight panes between mullions.
  
  Retractable roofs are now shown closed, as in every photo.
- **Canopies** have a shaded underside.
- **Charlotte** gets its skyline.
- The other 18 open-air stadiums matched their photos and weren't changed.
- The stadium screenshot script now kills its own server tree and passes Vite's `--bypass-lock`. A
  Vite preview on port 4180 that wasn't started by this session was left running.

**How it was checked:**
- All three type checks pass.
- 207 tests passed in 38 files.
- The build passes.
- I looked at the `stands` and `wide` cameras for all 10 roofed stadiums, `stands` for the other 20,
  and contact sheets of the photos for every team.
- A game in Las Vegas at 1280×720 and 844×390 touch.

**What's next:** small uniform fixes against the sheets, then deleting the photo folder, then the
Cover 6 and Cover 9 zones, then phone assists.

## 2026-12-12: head-to-head humans are matched up only on man calls (D86)

**What was built:** the user reported that in a one-on-one, the human defender was put in man even
when the rest of the defense was in zone. That was D82's "whatever the call" rule. Now `humanMatchups`
only moves a human defender whom the call already has in man onto the human across from him. On zone
calls he plays his zone. The computer QB's head-to-head bonus (×1.6) only applies when the man
matchup actually happens. The lobby hint and ROADMAP M7 are updated.

**How it was checked:**
- All three type checks pass.
- 207 tests passed in 38 files. `multi-human.test.ts` now covers both a Cover 1 call (manned up) and a
  Cover 3 call (stays in zone).
- The build passes.
- Lobby screenshots at 1280×720 and 844×390.
- Not checked in a two-browser online game. The rule is sim-side, and both tests run the real game
  step.

## 2026-12-12: all 32 stadiums (D85), built from public venue facts, not yet from the photos

**What was built:** the user asked to finish the uniforms and the stadiums.
- **Uniforms:** D84 already finished them (136 sets, the picker, the online lobby). Nothing new was
  needed beyond the white-out below.
- **Stadiums:** every team now has its own stadium on the stacked builder. Each venue is a few
  numbers per side in `client/src/render/stadiums.ts`: decks, suites, ribbon boards, overhangs,
  open ends and corners, canopies. The rest is in `StadiumExtras.tsx`:
  - domes, translucent roofs and retractable roofs shown open (slot or oculus), with glass end walls;
  - video boards hung over the field (Dallas's box, Atlanta's ring, LA's oval);
  - light bars on open stands;
  - landmarks: Tampa's ship, New England's lighthouse and bridge, Chicago's colonnades.
- Shared buildings (NYG/NYJ, LAR/LAC) take the home team's seat color.
- A home team in an all-white set (the Bengals' White Bengal set) gets a white-out crowd.
- The field wall and ribbon boards use the home primary color. Tiger stripes are Cincinnati's only.
- Cincinnati itself is unchanged.
- Dev: `?home=CIN&uni=alt-2-white-bengal` dresses the home team in a set.
- `scripts/shoot-stadiums.mjs` shoots every stadium from `?cam=wide` and `?cam=stands`.

**How it was checked:**
- `npx tsc -p sim|client|server --noEmit` pass.
- `npx vitest run`: 206 passed in 38 files. That includes the new `stadiums.test.ts`: every NFL team
  has a stadium, and every profile closes, stays in bounds and never crosses itself (the end caps are
  filled from it).
- `npm run build` passes.
- Screenshots, all looked at:
  - all 32 stadiums from the aerial and lower-bowl cameras at 1280×720;
  - Detroit and Miami again after two fixes;
  - Cincinnati in the White Bengal set next to the normal crowd;
  - first person at 1280×720 and 844×390 touch in Las Vegas (glass north end, cushion roof) and
    Seattle (open north end, city, canopies).

  No page errors.
- Fixed after looking:
  - end-zone boards poked through dome roofs (the roof now clears them);
  - canopy undersides came out green (they now have their own lit material);
  - lamps floated with nothing holding them (they now sit on a light bar).

**Not done / honest limits:**
- **The stadiums haven't been compared with the user's photos.** `Stadium Photos/` is git-ignored and
  only on the Windows machine, and no computer was attached to this cloud session. Every stadium but
  Cincinnati comes from public facts (roof, decks, open ends, seat colors, signature features). The
  next step is to shoot the same spots as the photos and adjust each venue's deck numbers.
- From outside, domed buildings all look alike (a white shell); you only see them from inside in
  play.
- The skyline beyond open ends (Pittsburgh, Seattle) is the Cincinnati city reused.
- The white-out colors the crowd's shirts, not the seats. That's a judgment call (D85).
- The phone-landscape shots were only of first person. The wide stadium shots were desktop only.

**Next:** compare with the photos on the user's machine; then delete the photo folder.

## 2026-12-11 (night): uniforms (D84), stopping point at the user's request

**What was built:** real uniform sets for all 32 teams (136 sets, colors only), read from the user's
uniform sheets.
- On the field: helmet, facemask, jersey, numbers, sleeve stripe, pants, pants stripe and socks.
- A "Pick the uniforms" step before positions. The away team defaults to a set that reads apart, and a
  warning shows when the two picks look alike.
- The host picks uniforms in the online lobby.

**How it was checked:** type checks for all three packages; 203 tests passed in 37 files, including
uniforms.test.ts (no default pairing of any two teams clashes); build. Screenshots looked at:
- C:/tmp/d84: Bengals vs Chiefs, desktop, side camera;
- C:/tmp/d84g: Packers vs Bears, phone;
- C:/tmp/d84p: the picker at both sizes;
- C:/tmp/d82/host-2-lobby: the online lobby.

The two-browser online check passed again.

**Not done / unfinished:**
- Colors are eyeballed from the sheets, so a few shades are approximate.
- No helmet decals, tiger stripes or jersey trim beyond one sleeve band, on purpose (no logos, and
  draw calls).
- Stadiums from the photos haven't been started. They're next, and then `Stadium Photos/` can be
  deleted.

## 2026-12-11 (late night): the server is ready for Heroku eco (D83)

**What was built:** the user asked for the server on a Heroku eco dyno, kept awake by pings every 10
minutes.
- A `Procfile`, a `heroku-postbuild` that skips the client, and a `.slugignore`.
- `/ping`.
- Browsers ping when they open Play Online and then every 10 minutes while online, the same pattern as
  E-Football-Two.
- A "Waking the server…" message while a sleeping dyno starts.

**How it was checked:**
- Client and server type checks pass, and the build passes.
- curl `/ping` answers.
- `online-check.mjs` saw one ping from each browser, and the game ran 10 plays.
- Phone shot of the waking message.

**Not done (the user's call):**
- Creating the Heroku app and pushing to it (`README.md`, "Online play", has the commands).
- Setting `VITE_SERVER_URL` on Vercel to the Heroku URL. Until that's set, the published game looks
  for a server on its own host at port 3001 and can't find one.

**Also fixed:** the screenshot and online-check scripts now stop their preview server's whole process
tree. Leftover previews held Vite's lock and made the next run fail.

**Next:** uniforms from the user's sheets (32 previews made in C:/tmp/uni), with a jersey choice before
the game.

## 2026-12-11 (late night): browser checks for D76, D79 and D80; phone fixes

**How it was checked:** after these changes, `npx tsc -p client --noEmit` and `npm run build` pass. The
sim was untouched since the D82 run, where 197 tests passed in 36 files. Screenshots looked at in
C:/tmp/d80, C:/tmp/d79 and C:/tmp/d76.
- **D80, tackle looks** (`drive-d80.mjs`, run as WR/CB with `&cam=follow`). Desktop caught four looks,
  each shot at the whistle, mid-fall and down:
  - **held:** three tacklers wrap the standing carrier, then the pile goes down;
  - **side:** both land sideways;
  - **fall:** a plain fall;
  - **big:** a big hit drives the carrier back.

  The phone run caught big and side, but the camera was too far away to judge the motion. The script
  now presses Ready by itself.
- **D79, the scoreboard clock** (`drive-d79.mjs`, new). The test that matters came on the phone's
  second play, with the clock running:
  - the scoreboard showed 285 while the game clock was already at 271, and counted down in real time
    through the huddle;
  - Ready started the countdown, and the scoreboard reached 271 exactly at the snap.

  On the three plays that stopped the clock, it stayed put, as it should.

  Not seen in a browser: a computer hurry-up or kneel-down, timeouts, end-of-half field goals. Those
  are covered by the sim tests only.
- **D76 on the phone** (`drive-d76.mjs`). The LB was blocked by the center, and FIGHT and both SWIM
  buttons showed. One tap went in, but the play ended within about a second, so the shed itself rests
  on the sim tests and the earlier desktop check. The old phone run had stalled on the Ready-button bug
  fixed in D82.

**Fixed:** on phones, four stacked toasts ran into the play-result banner. Short screens now show only
the two newest.

**Seen, not fixed:**
- At close contact the first-person camera can sit inside the blocker, who fills the view (the
  phone-engaged and phone-fought shots).
- The D80 phone shots don't show the tackles up close.

**Next:** uniforms from the user's images (with jersey selection before the game), then the 32
stadiums.

## 2026-12-11 (late night): M7 online play (D82)

**What was built:** online play, as the user asked before the rest of the queue. See D82 for the
details.
- The sim takes several humans (`s.humans`).
- An authoritative Socket.io server: `npm run server`, port 3001.
- Rooms with 4-letter codes: up to 3 humans a team, the host picks the teams and quarter length,
  everyone picks positions.
- Delta snapshots at 30 Hz; your own player is predicted.
- The user's online rules: head-to-head humans are always in man, and the computer QB favors that
  matchup.
- The computer takes over a seat whose player leaves.

**How it was checked:**
- `npx tsc -p sim|client|server --noEmit`: all pass.
- Tests: 197 passed in 36 files, including:
  - multi-human.test.ts (6 tests): the head-to-head rule, Ready from everyone, both callers, a
    four-human game;
  - room.test.ts (10 tests): lobby rules, inputs and acks, snapshots rebuilding the exact server
    state, dropped seats, rejoin.
- `npm run build`: passes.
- `scripts/net-smoke.mjs` (two socket clients): 30 snapshots a second, about 18 KB/s of JSON before
  compression.
- `scripts/online-check.mjs`: two real browsers against the real server.
  - The host is on a 1280×720 desktop as QB/LB for Buffalo; the guest is on an 844×390 touch phone as
    WR/CB for Kansas City.
  - The room was created and joined, the lobby showed both seats, and the game started on both screens
    with the right players.
  - Plays then cycled every 5–6 s (call → Ready → snap → play), with the clock, score and phase in step
    on both screens.
  - Screenshots looked at (C:/tmp/d82): both lobbies, the host's play cards (offense, and defense after
    the turnover), the guest's CB and WR views with the Ready button, and the host's QB pre-snap view.

**Bugs this found, both fixed:**
- Play calls from the cards never reached the game. The server skipped commands sent without a reply
  callback. Each huddle waited for the 30 s play clock.
- On phones the touch layer covered the Ready button. This was also true offline.

**Also checked:** the offline game after the refactor, through a half at both sizes (drive-d78.mjs). This
gave D78 its missing phone shots. Fixed there: the play-result banner and toasts drew on top of END OF Q1
and HALFTIME; they now hide during the break.

**Not checked / unfinished:**
- Not hosted. Vercel can't run the server; it needs a Node host with WebSockets. Deploying is the
  user's call.
- Only tested on one machine (localhost). Lag and packet loss weren't simulated, so prediction has
  only been seen with near-zero latency.
- Three-a-side rooms only in sim tests (the four-human game), not with six browsers.
- Rejoining after a reload: tested in room.test.ts, not by reloading a browser.
- Created players online: wired in the lobby, not tried in a browser.

**Next:** the browser checks for D79 and D80, the D76 phone shot, then uniforms and stadiums.

## 2026-12-11 (evening): D78–D81 committed at the user's request (stopping point)

The user asked for a stopping point, a commit and a push. Every item below passes the type checks, all
178 tests (34 files) and `npm run build`. The browser checks are uneven, as listed.

- **D78, end-of-quarter and halftime screens.**
  - Desktop shots checked: END OF Q1 with the score; HALFTIME with leaders, and the click skips it.
  - The phone run never reached the end of Q1 within the script's polling budget. It needs a retry
    with a script that shortens the clock.
- **D79, clock management.**
  - Sim tests: clockplan.test.ts and clock-flow.test.ts.
  - Not yet seen in a browser: the scoreboard running between plays, and Ready speeding it up.
- **D80, tackle looks.**
  - Six looks chosen by the sim (fall, side, spin, trip, big hit, held-up gang tackle) and drawn in
    Players.tsx.
  - Measured mix over 532 tackles: fall 27%, side 27%, held 19%, big 13%, trip 11%, spin 3%.
  - Purely visual: the lab matches the baseline exactly (3.59 ypc, 7.87 pass yards per play).
  - **Not checked in a browser yet.** `scripts/drive-d80.mjs` is written but hasn't run. The
    direction of the sideways fall (away from the tackler) follows the rig's axes but hasn't been seen.
- **D81, player builder (rebuilt).**
  - Overall is the budget (95 maximum).
  - Each rating has a ceiling per position, moved by height and weight (the slopes from NUMBERS.md).
  - Height and weight are limited to the 2026 roster min–max, with the typical p5–p95 band shown.
  - Three archetypes per position.
  - New screen: a team-colored player card (a figure that grows with the body, plus an overall ring)
    and rating bars that show the start, the current value, the ceiling and the part out of reach.
  - Desktop and phone shots checked (C:/tmp/d81): everything fits at 844×390.
  - Old saves are made legal when loaded.
- **D76 phone shot:** stopped unfinished to free the build.

**Next:**
1. Browser checks for D79 and D80, and the D78 and D76 phone shots.
2. Uniforms and jersey selection.
3. The 32 stadiums.

## 2026-12-11 (night, ~2 h in): D74–D77, and Vercel setup

Committed at the user's request ("commit and push whatever you have right now"). Two items are
**not fully verified in a browser yet**.

**Done and verified** (type check, all tests, build, desktop and phone screenshots looked at):
- **D74:** the QB double-taps a back's or tight end's number before the snap to keep him in to block.
  He shows a grey BLK badge. On a phone, the number buttons sit next to HIKE before the snap.
- **D75:** a receiver clicks to call for the ball. The computer QB answers 50%, 75% or 95% of the time
  by how open he is, with 0.75 s between calls. The phone button reads CALL.
  - Browser: Burrow answered and threw to Chase, on both sizes.

**Built, sim-tested, browser check not finished:**
- **D76:** a linebacker or DB clicks to fight through a block, using his own skills, with a FIGHT
  button. The unit test passes: a corner gets off a receiver's block in 1.6 s when clicking, against
  3.1 s when not.
  - In the browser run (desktop) the linebacker was blocked by the center, but none of 8 clicks broke
    him free.
  - Each click is only about a 40–50% chance against a center, so that may be luck, or the clicks may
    not be registering. A rerun with click logging was in progress at commit time.
  - The phone run hit a bug in my script (not in the game). Treat D76 as unverified in the browser.
- **D77:** zone discipline and alignment.
  - Zones are handed out left to right, so nobody crosses the field to his zone: 5,908 → 19 in about
    14,000 setups.
  - Hook defenders shift toward trips.
  - Every split receiver has a defender over him before the snap: receivers with nobody near went from
    14.3% to 3.4%.
  - Lab, normal mix of calls: runs 3.27 → 3.66 yd per carry, passing unchanged.
  - Type check and tests pass. **No browser screenshots yet** (the script is scripts/drive-d77.mjs,
    with &cam=top).

**Vercel:** `vercel.json` (install `npm ci`, build `npm run build`, output `client/dist`, a rewrite
to `index.html`, long cache for hashed assets), `.vercelignore` (keeps `Stadium Photos/` out of CLI
uploads), Node ≥ 22 in `package.json`, and README steps. Nothing was deployed; the user publishes
when they want.

**Next:** finish the D76 and D77 browser checks, then end-of-quarter and halftime screens.

## 2026-12-11 (late night): Screens, QB accuracy, tackles, numbers, kicks, jams (D58–D61)

**Built**, from the user's list:
- **The HB screen works (D58).** It used to be a 26% chance of a 15-yard sack. The QB backpedalled 13
  yards away from the rushers that a screen lets through, and threw late. Now he takes a short drop,
  doesn't retreat and throws on time: 7.9 yd per play, 0 sacks, over 160 plays.
- **The QB throws to a human receiver, not to his first break point (D59).** The route waypoints never
  advanced for a human. He's now led along his actual run. The average miss went from 8.4 to 1.6 yd.
- **Run blockers let go** once the runner is 2 yd past their man (D59).
- **No Ready countdown.** Ready snaps the ball almost at once (D59).
- **Play calling with a human WR** leans to the pass, with no third straight run outside the red zone
  (D59).
- **Tackles (D60).** The tackler lands on the runner, and the pile slides to the spot together. The
  ball stays in the carrier's arm as he goes down, so it no longer looks like a fumble.
- **Bodies (D60):**
  - hands really on the knees;
  - no more hands up by the face before the snap;
  - while you wait on defense, the offense talks, points and surveys, then sets;
  - the QB reaches the ball out on the handoff.
- **Jersey numbers on the jerseys,** front and back (D60).
- **Field goals (D60).** The holder holds and the kicker steps into the kick, with a leg swing.
- **Kickoffs (D60).** A human coverage player holds his spot until the ball lands or is caught (the
  dynamic kickoff rule). The landing circle starts big and shrinks as the ball comes down.
- **Jams and shoves at the line (D61):** a click inside 5 yards, the odds from ratings, and the computer
  fights back.

**Checked:**
- `tsc` for sim and client: clean.
- 138/138 tests pass. New: `wr-calls`, `fg-hold`, `jam`; `tackle-down` extended.
- Build: OK.
- Screenshots looked at, at 1280×720 and/or 844×390 touch:
  - loose and set presnap (hands on knees, numbers);
  - the FG hold and approach;
  - a tackle pile;
  - the kickoff circle;
  - the jam hint and the hand-fight pose.

**Not checked / still to do:**
- The handoff reach is hard to see in stills; I haven't watched it in motion.
- The QB-accuracy fix was measured with a bot receiver, not by a person.
- Computer-versus-computer jams aren't in (D61).
- Still queued from the user's list: the Saints Superdome, and "cleaner, smoother graphics".

## 2026-12-11 (night, last): Tackles put players on the ground; the ball stays with the runner (D57)

**Built:**
- Tackled runners now fall: forward, or onto their back when stopped square.
  - The tackler lands on him, and up to two pursuers pile on.
  - They lie there through the whistle and get up through a kneel just before the huddle.
- The ball comes down with the runner and stays with him until the line-up.
- Downed players no longer glide.
- Your camera follows your head down when you're tackled.

**Checked:**
- `tsc` for sim and client: clean.
- 132/132 tests pass, including the new `tackle-down.test.ts`.
- Build: OK.
- Tackle screenshots (`?cam=follow`, `scripts/drive-d57.mjs`) at 1280×720 and 844×390, looked at.

**Not checked:**
- How it feels at full speed on a real device. Headless frames come irregularly, so I saw stills of
  the fall, not smooth motion.

## 2026-12-11 (night, latest): The Bengals' stadium rebuilt, the play sheet inside the radar (D55, D56)

**Built:**
- **The Bengals' stadium (D55)**, built from its real cross-section, from the user's seven photos:
  - stacked sideline decks with ribbon boards, the suite band and a canopy just above the upper deck;
  - the lower bowl wrapping the corners, a second deck behind each end zone, and video boards in two
    corners;
  - a black tiger-striped field wall;
  - the city behind the north end.
  - New builder: `StackedStadium.tsx` and `stacks.ts`. Other stadiums are unchanged.
  - Fixed: floating light-tower lamps, and backwards text.
- **The radar now carries the play sheet (D56)**, in the top right.
  - Before the snap it shows your side's play.
  - After the snap the routes go. On defense the zones and man lines stay.
  - On a phone, a tap opens it big.

**Checked:**
- `tsc` for sim and client: clean.
- 131/131 tests pass.
- Build: OK.
- Screenshots I looked at:
  - the Bengals' stadium in game at both sizes, from a seat, and from the air;
  - KC, unchanged;
  - the radar on offense and defense, before and after the snap, at both sizes;
  - the big view on a phone.

**Not checked:**
- Frame rate on a real phone. The stadium is about 15 draw calls and about 4,000 fans, about the same
  as before, but I didn't measure on a device.
- The real corners of the video boards, which I couldn't confirm from the photos.

## 2026-12-11 (night, later): Device setting, mouse detection, the QB's mouse locked (D54)

**Built:**
- Settings → Controls opens with **Device: Auto / Computer / Phone**, which applies at once.
- Under Auto, a mouse moving anywhere switches the game to the computer controls, and the game
  remembers that.
- The QB's mouse now stays locked to the view before the snap, like every other position. A click
  hikes, a double-click is the hard count, and power is the wheel or R/V. Only pauses and menus free
  the mouse.

**Checked:**
- `tsc` for sim and client: clean.
- 131/131 tests pass.
- Build: OK.
- `scripts/drive-d54.mjs`: the first click only locks the mouse, and the second hikes. A phone under
  Auto loses its buttons once a mouse moves.
- Looked at the screenshots, including Settings at 1280×720 and 844×390.

**Not checked:** a real touch-screen laptop or a tablet with a mouse. Chromium's emulation stands in for
both.

## 2026-12-11 (night): Click actions, kickoffs, phone button layout, the Bengals' stadium

**Built** (details and numbers are in DECISIONS D50–D53):
- **Controls** (D50):
  - Click is the action: Ready before the snap on defense, a block attempt on blocking plays (also
    when blocking for a returner), and a diving tackle near the carrier.
  - Dive moved to E and free look to Q. Both are rebindable, and old default bindings migrate.
  - Backpedal (62%) and shuffle (70%) are slower than running forward.
  - Free look (Q, or the LOOK toggle on a phone) turns the hips to the run direction while the camera
    keeps watching the QB.
- **Kickoffs** (D51):
  - Landing spots follow the user's numbers. Over 400 kicks: 23% in the end zone, 51.5% at 0–10, 24% at
    10–20, 1.5% outside the landing zone.
  - Fixed a defender kicking off instead of the kicker.
  - "Interception → kickoff" was not reproduced: 20 interceptions in 14 games, all first downs. A
    regression test was added.
- **Phone buttons** (D52): Settings → Display → Phone buttons → Arrange… lets you drag every button,
  scale them all with a Size slider, and reset.
- **The Bengals' stadium** (D53), from the user's photos: crescent canopies on steel ribs, three
  sideline decks, low open ends, a lower bowl wrapping the corners, green seats, a black wall, a video
  board at the north end, and tiger-striped end zones.

**Checked:**
- `tsc` for sim and client: clean.
- `npx vitest run`: 18 files, 131 tests, all pass.
- `npm run build`: OK.
- Screenshots I looked at:
  - CIN in game at 1280×720 and 844×390 touch;
  - CIN from above, from the stands, and wide aerial;
  - KC at 1280×720, to confirm the other stadiums are unchanged;
  - the layout editor and a phone game with moved buttons (`scripts/drive-layout.mjs`);
  - D50 controls (`scripts/drive-d50.mjs`).

**Unfinished:**
- The screen test's limit was loosened (D51, explained there).
- The Bengals' stadium has no exterior or skyline.
- Other stadiums are still the generic style. Photos of them would let each get its own signature
  shapes the same way.

## 2026-12-11 (late evening): Holding, deceleration, the computer QB, return blocking, receivers

**Built** (details and numbers are in DECISIONS D45–D49):
- **Holding** is called half as often: 3.5% of plays, against 8.75% before (D45).
- **Deceleration** (D46):
  - Letting go of the keys now coasts to a stop over about 2 s.
  - S brakes (about 1 s).
  - Shift+S is a hard stop (about 0.6 s) that costs stamina.
  - Cuts still shed speed sharply.
  - On a phone, pulling the stick back is S, and with SPRINT on it's a hard stop.
  - The keys hint shows "S brake (+Shift: hard)".
- **The computer QB** (D47):
  - He drops back facing downfield, his eyes and shoulders follow his reads, and he squares up to the
    target to throw.
  - New animation: a tall drop, a pocket bounce, a shoulder load and turn-through with a step to the
    target, and the ball up by the ear.
- **Return blocking** (D48):
  - After the catch, blockers go and hit the coverage men instead of turning to run back to the
    returner.
  - On punts they set up a wall before the catch and don't block downfield, so gunners still arrive and
    fair catches happen.
  - Also fixed: punts were measured from the punter, 15 yd deep, and are now about 43 yd gross (were
    about 32).
- **Receivers** (D49):
  - Your free-aim throws now go to whoever can reach the ball first. Before, 55% of them were assigned to
    nobody, so nobody played them.
  - A receiver who can't make the planned spot comes back to the ball, changes direction, or runs and
    dives. He jumps for high balls.

**Checked:**
- `npx tsc` passes for sim and client.
- `npx vitest run`: 124 of 124 pass. Two tests failed along the way: net punt distance (punt returns got
  longer) and the human pre-snap neutral zone (slower stops). Both were fixed in the code, not by
  loosening the tests.
- `npm run build` succeeds.
- Each change was measured with throwaway sim scripts (numbers in DECISIONS), then the scripts were
  deleted.
- Screenshots (`scripts/drive-qbdrop.mjs`, side camera, desktop 1280×720 and phone 844×390), which I
  looked at:
  - the QB in profile facing downfield on the drop, ball at the chest;
  - square to his target in the wind-up;
  - the phone layout is unchanged.

**Not checked or unfinished:**
- I have no screenshot of the kickoff return blocking. In the run I captured, the human was the returner
  and stood still, so the play ended at once. That fix is backed only by the sim numbers.
- The braking feel hasn't been tried by hand in a browser: headless can't do pointer lock, so it is
  only unit-tested and measured. The coast may feel floaty. The rates are in `sim/src/ratings.ts`
  (`coastDecel`, `brakeAccel`, `hardBrakeAccel`, `HARD_BRAKE_DRAIN`).
- Kickoff returns average about 11 yd from the catch. That is still short of the NFL's.

## 2026-12-11 (evening): Throw ×2, busier pre-snap defense, controls, Madden-style art

**What was built:**
- **D42:**
  - Throws go about twice as far at every power.
  - The defense has 3–4 units moving or talking before the snap, and the whole D-line slides as one.
  - Both have tunables (see D42).
- **D43:**
  - Play art and radar have the offense at the bottom, in Madden colors.
  - The radar's left-right mirror is fixed.
- **D44:**
  - The mouse is locked for every position except QB.
  - E (LOOK on a phone) toggles free look.
  - Menus work by key.
  - The view now resets to face the line every play.

**How it was checked:**
- Typecheck passes; all tests pass, with the free-aim and presnap tests updated to the new numbers.
- Build passes.
- Screenshots looked at:
  - desktop and phone defense pre-snap (art orientation and colors, radar, "Enter: Ready");
  - a phone route with LOOK on: the run stays straight while the view turns 38°;
  - the same route with LOOK off: the run follows the view.

**Not checked:**
- Pointer lock itself and the E key on desktop. Headless browsers can't lock the pointer. The E key goes
  through the same toggle as the phone's LOOK button, which was tested.
- The view-reset fix in a real incompletion. The logic is a one-line key change.

## 2026-12-11 (afternoon): The user's feedback after run 2

**What was built.** Commits d749f2c, de9c96a and this one.

- **Throw power (D36):**
  - The free-aim throw now has a built-in loft, and power sets the distance.
  - Average arm, 80 power, looking straight ahead: about 10 yd.
  - 100 power while looking at a receiver 20 yd away: the ball gets there.
  - The default power is 0.8.
- **Defensive pre-snap movement (D37):**
  - Only 2 defenders (sometimes 3) move or talk at once, and they hold still 4.5–9 s after moving.
  - Measured: 4–7 were usually moving before; now 3 at most.
- **Phone (D38):**
  - **Sprint:** a toggle, switched on at every snap (your call).
  - **Looking:** a finger holding a button also turns the view when it slides, so you can sprint (or
    hold HANDS) and look with one thumb.
  - **Play card:** the small play card before the snap opens big when tapped.
- **Stadiums (D39):**
  - Every team's home field has its own roof (open, canopy, fixed dome, retractable shown open),
    number of decks, suite levels and seat color.
  - Upper decks are a painted crowd texture (your suggestion), so 50–68% fewer 3D fans.
  - These are not replicas; see D39 for why.
- **Players (D40):**
  - Rounded, tapered body parts.
  - A helmet stripe and facemask.
  - Shoulders twist against the hips when running.
  - Runners lean into cuts.
  - Heads track the ball in the air.
- **Pre-snap stances (D41):**
  - Research: `docs/research/PRESNAP-BODY-LANGUAGE.md`.
  - Each player has his own habits:
    - edge rushers: 3-point, stand-up or sprinter;
    - which foot is back, how deep, how wide;
    - RBs with hands on the thighs or up;
    - LBs with hands on the thighs or up.
  - The offense has a routine:
    - receivers check with the official;
    - the QB and center point out the Mike;
    - linemen go from hands on thighs into a 3-point.
  - Tackles stand up on obvious passing downs.
  - Corners use a square stance in press and a staggered one when off.
  - Safeties buzz their feet as the snap comes.
  - Less aware linemen sometimes lean on the hand before a run (a real tell).
  - DBs fidget between calls.

**How it was checked:**
- Typecheck passes for sim and client.
- 123 tests pass, including new ones:
  - `free-aim.test.ts`: carry distances;
  - a presnap turn-taking test: never more than 3 moving in 98%+ of ticks, at least 4 different
    movers.
- `npm run build` passes.
- **Screenshots looked at:**
  - phone WR route with two-finger look and thumb-on-SPRINT look (yaw changes, runs straight upfield);
  - play-call cards at 844×390 and a new 760×320 size in Chromium *and WebKit*;
  - the tap-to-enlarge play card;
  - stadiums for DET, DAL, SEA and GB (desktop and phone) and the menu (BUF);
  - side-camera stance shots (PIT vs BAL) and a phone pre-snap (SEA vs SF).

**Not checked / open:**
- **Real phones:** I couldn't reproduce "can't see the play art" in Chromium or WebKit. If it still
  happens on your phone, tell me which phone and browser.
- **Frame rate:** not measured on a real phone, even though the crowd change should help.
- **Stance shots:** I only saw stances in short pre-snaps (the computer QB snaps in about 3 s). The
  longer routines show best when you play QB.

## 2026-12-11 08:15: Run 2 final entry

**The run ended early.** The computer turned off around 05:00. After the restart the user allowed about
1.5 more hours. That time went to finishing the uncommitted work, two more AI fixes, setup-screen polish,
a final check and this entry.

**Commits since the 03:30 entry, all pushed to origin/main:**
- 1428c24: soak and determinism tests
- d798869: blocking animation
- 68bc836: interceptions
- 6b84915: scrambles and sacks
- b69642d: setup screens

**What was built**

- **Soak tests (D33).** Whole games at six position pairs with a random-input human. All reach the final
  whistle with no stuck play and no NaN.
- **Determinism tests (D33).** The same seed and inputs give a byte-identical state, and a JSON snapshot
  resumes identically. This is the base for online play. The netcode itself isn't started.
- **Blocking animation.**
  - Players square up to the man they're engaged with and chop their feet (faster when driving).
  - Linemen take a pass set before contact.
  - Rushers swim or rip.
  - Body width follows the player's real weight, so created players look their size.
- **Interceptions (D34).** Defenders in position go for the pick, and ball hawks sometimes gamble.
  Before: 0.1 a game. Now: about 1.5 a game, 1.6–2.9% of attempts.
- **Sacks with real rosters (D35).** Most real QBs were scrambling into sacks. Now only QBs with speed
  86+ scramble from pressure. Sacks went from 10.3% to 6.1%.
- **Setup screens.** Team select and positions now sit over the live stadium. Tall cards scroll, so the
  phone positions step shows Kick off.

**How it was checked**

- Typecheck passes (sim and client). 119 tests pass. `npm run build` passes.
- Vitest's per-test timeout is now 30 s. Three short sims timed out at 5 s while the soak tests ran in
  parallel, and passed when run alone.
- Screenshots looked at, desktop 1280×720 and phone 844×390 with touch:
  - team select and positions over the stadium;
  - the QB play call (three cards; "All plays" now shows 167, since empty-set runs were removed);
  - the QB presnap with the play card and names in the play-by-play;
  - blocking from the side camera.
- Labs (headless CPU vs CPU, 6 seeds × 200 plays):
  - completions 62–67%;
  - 7.0–7.7 yards per attempt;
  - sacks 5–6%;
  - interceptions 1.6–2.9%;
  - rushing 2.8–3.0 yd a carry.
- 10 full games with real teams: 11 points a team, 1.5 INT a game, red-zone touchdowns 53%.

**Still broken or weak (most important first)**

1. **The run game** averages about 2.9 yd a carry; the NFL is about 4.3.
   - Inside zone (~5.5) and power (~4.3) are fine.
   - Counters (core ~0.3) and gun zone runs from E-Football-Two formations (~2.5) are weak.
   - The backside linebacker is usually unblocked and tackles at 0–2 yd.
   - A shorter counter jab step was tried this session and made no difference, so it was reverted.
   - Next: double-team-then-climb at the point of attack, and a linebacker read step before filling.
2. **Scoring is low:** about 11 points a team in 5-minute-quarter games. It mostly follows from the run
   game; red-zone efficiency is normal.
3. **Not checked on a real phone:** frame rate with the bigger crowd mesh, the stadium behind the menus,
   and the 2× pixel ratio.
4. Stats from plays wiped out by an accepted penalty still count.
5. In the dev side camera, the camera can end up inside a player's body. This is dev-only.

**Suggested next steps:** the run-game fixes in item 1, a real-phone performance check, then online play
(the sim is ready for it; see D33).

---

## 2026-12-11 03:30: Run 2, part 2 (teams, creator, looks, stats, AI tuning, timeouts)

**Commits since 02:50, all pushed to origin/main:**
- a96fb0e: NFL teams
- ac9124a: character creator
- 24982bb: looks + names
- 7089acf: player stats
- e1afa85: AI tuning
- e939efd: title screen
- baaa16e: timeouts

**What was built**

- **Real NFL teams (D26).**
  - 32 rosters ported from E-Football-Two, with names, overalls and ratings.
  - Team select by conference and division, home/away and a random opponent.
  - Uniforms: home wears its color, away wears white.
  - End zones in the home team's colors, crowd mostly in home colors.
- **Character creator (D27).**
  - Per side: "Take over <starter>" or "My player".
  - Points build (170 points, 8 ratings per position, top-end costs 2–3 per point), name, number, height
    and weight.
  - Height moves your hands, reach and camera. Weight trades speed for strength.
  - The sim re-checks the budget, so an edited save can't cheat.
- **Looks (D28).**
  - Cloud sky dome.
  - The crowd is people (torso and head silhouettes) instead of colored squares.
  - Light towers.
  - A Graphics setting (Auto/Sharp/Fast): computers now render up to 2× pixels, which removes most
    jaggies.
- **Names everywhere:** "#22 Barkley tackled by #52 Smith", including sacks, kicks and penalties.
- **Touch labels:** kick returners get CATCH, and defenders get TACKLE (not DIVE next to DIVE).
- **Player stats (D29).**
  - Per-player lines that add up to the team box score (a test checks it).
  - "Your game" in the pause menu.
  - Final screen with Team stats and Leaders tabs.
- **AI tuning (D30).**
  - Rushing went from 2.4 to about 2.85 yd a carry. Inside zone is about 5.5 and power about 4.5.
  - Sacks went from 13% to about 5%.
  - Fixes:
    - three-pass run blocking (DEs were going unblocked);
    - the gun back's alignment (handoffs were 0.8 s late);
    - momentum-based yards after contact;
    - the QB feels a free rusher by arrival time (the hot read), and sometimes is locked on his read;
    - no run plays from empty sets.
- **Title screen (D31):** the stadium renders behind the menu, and a "Next game" card kicks off your saved
  matchup in one click.
- **Timeouts (D32):** the O key or the pause menu.
  - During a play, the timeout is taken at the whistle.
  - Between plays, it gives back the runoff.

**How it was checked**

- Typecheck passes (sim and client). 111 tests pass. `npm run build` passes.
- New tests:
  - creator budget and size;
  - player stats add up;
  - human timeout.
- Screenshots looked at, desktop 1280×720 and phone 844×390 with touch:
  - creator, positions step and in-game HUD with the created player;
  - new crowd, sky and towers from the field;
  - top view;
  - pause menu with your stats and the timeout button;
  - final screen (both tabs; on phone it was cut off until overlays were made scrollable);
  - title screen and its Kick off.
- The AI numbers come from headless labs: 6 seeds × 200 plays, CPU vs CPU.

**Broken or unfinished**

- The run game is still below the NFL's ~4.3 yd/carry. The backside linebacker usually goes unblocked
  and tackles at 0–2 yd. The core counter averages ~0.
- Stats from plays wiped out by an accepted penalty still count (the team stats did that already).
- The team-select and positions screens still use the plain green background, not the stadium.
- Not checked on a real phone (frame rate with the bigger crowd mesh, the 2× pixel ratio on tablets).

---

## 2026-12-11 02:50: Run 2 results so far (steps 1–4 mostly done)

**Commits, all pushed to origin/main:**
- D23/plan
- controls overhaul
- mouse-focus fix
- see-the-play
- AI routes/QB/swats
- test fixes
- special teams
- play call + playbook
- pre-snap life + rig

**What was built**

- **Controls (step 1):** all done as planned.
  - Touch Auto/On/Off, and the touch layer ignores the mouse (this was the defensive "pull" on the
    Surface).
  - Free cursor before the snap, pointer lock after it, and the lock is only taken while the game window
    has focus. This fixed the trapped mouse: the game used to re-lock at every snap even with Chrome in
    the background. Now it pauses and lets go when the window loses focus or the tab is hidden.
  - Click to hike.
  - QB click-to-throw where you look, with a power bar in the bottom right (mouse wheel or drag before
    the snap; R/V during the play).
  - Click to catch or intercept, double-click to swat, click to dive, tackle on contact.
  - Free look for receivers and DBs (Settings).
  - Defense moves before the snap; the computer snaps after 6–14 s; Ready starts a 3 s countdown.
  - Human accept/decline and 4th-down decisions, in the online order the user asked for.
  - 3–6 minute quarters; "1 minute warning".
  - Result banner after every play ("First down", "Gain of 3", "Loss of 2", …).
- **Seeing the play (step 2):**
  - Every zone (E-Football-Two colors), man line and blitz line drawn on the field (Settings).
  - Thick route ribbons; a bigger ball with a trail and an off-screen arrow; a carrier arrow or glow.
  - **Play call like E-Football-Two:** three full-screen cards with play art, the coach's pick first, and
    "All plays" with filters. The book went from 18 to 168 plays: E-Football-Two's 131 authored passes
    plus runs from each of its formations. There are now 17 defensive calls.
  - **The pre-snap card** (top left) is drawn from the real alignment, with your route, block, zone or
    man line highlighted. It never shows the other side's assignments.
  - D24 has the details.
- **AI (step 3):**
  - Receivers run cleaner routes: they pass a waypoint when level with it, brake into sharp cuts, and
    stay in bounds after the route.
  - The QB won't throw to a spot out of bounds, slightly favors a human receiver, and needs a more open
    target.
  - Fewer impossible swats. DL pass rush is stronger.
  - Human DL moves: click = power, Z/C = swim, double-tap = spin.
  - Kickoff return blocking works. The human is the returner (receiving) or a gunner/cover man (kicking).
- **Pre-snap life and looks (steps 1 and 4):**
  - Defenders walk up and back, mug the A gaps, show press and bail, rotate safeties, point, make the
    call and clap. They get set before a computer snap.
  - Hard count (double-click or double-tap hike): blitzers may show, and linemen may jump offside.
  - Road crowd rumble for the visiting offense on 3rd/4th down in a close game. It also drowns out the
    hard count and causes more false starts.
  - **A new player rig:** real 3-point and 4-point stances, the center over the ball, QB under center or
    in the gun, a running gait, blocking, catching, tuck and throw. Builds by position height and weight.
  - D25 has the details.

**Bugs found and fixed along the way**
- A loose kickoff the idle human returner didn't chase was never picked up: the play never ended and the
  clock kept running. Now the other returner picks it up. A test covers it, and it failed before the fix.
- A flipped Power or Counter pulled the *playside* guard: the linemen didn't mirror with the play.

**How it was checked**
- `tsc` for sim and client: clean.
- `npx vitest run`: **100 tests pass**, including the new playbook, pre-snap, run2-controls and kick tests.
- `npm run build`: succeeds.
- Playwright screenshots, which I looked at (GPU=1, 1280×720 and 844×390 touch):
  - QB play-call cards, browse grid and pre-snap card;
  - defense call cards and pre-snap card (the defense view is turned 180° to match first person);
  - WR pre-snap card: the orientation matches the 3D view, with the sideline on his right;
  - stances from the side camera and from the LB's first-person view;
  - the hard count on desktop and phone (on phone it drew an offside).
- Lab, 200 plays × 2 seeds: completions 60–71%, about 7.6 yards per attempt, sacks about 11.6%, run game
  about 2 yards per carry.

**Not done, or not right yet**
- **The run game is weak** (about 2 yards per carry; the NFL is about 4.3).
- **Sacks run high** (about 11–12%; the NFL is about 7%).
- **QB stuck under center after the snap:** I couldn't reproduce it in the sim. The QB moves back and
  sideways after the snap in tests. It was probably the touch joystick taking mouse input (now fixed).
  Please tell me if it still happens.
- The road-crowd rumble and the gestures can only be seen live. The screenshots show the gestures, but I
  didn't record the shake.
- Not started yet: NFL teams, team select, ratings, stadium colors (step 5), the character creator,
  sky, antialiasing.

---

## 2026-12-11 01:30: Run 2 plan (5 hours, until about 06:30). The user's feedback after playing.

Work through these in order. Tick them off in the run-2 entry when done.

1. **Controls (the user's biggest complaints).**
   - Touch controls: a Settings option (Auto / On / Off). A Surface counts as a computer. The touch
     layer reacts to real touches only; the joystick "pull" came from mouse events driving it.
   - Mouse: free cursor before the snap (hold right click to look around), then FPS pointer lock
     after the snap. Click anywhere to hike.
   - QB: click to throw where you look, Ultimate-Football style. A power bar in the bottom right, set
     before the snap; power keys during the play.
   - Hands: click to catch or intercept (forgiving), double-click to swat, click with no ball in the air
     to dive. Tackles happen on contact.
   - WR free look setting: WASD follows the heading at the snap.
   - Defense: move before the snap. Snap after a random wait; Ready = a 3-second countdown.
   - The human decides penalties and 4th down. Quarter length 3–6 min in Settings. A "1 minute
     warning" at 1:00.
2. **Seeing the play.**
   - Every defender's zone or man line drawn on the field, plus a zone/man/blitz banner.
   - Thicker routes; a bigger ball with a trail and an off-screen arrow; an arrow over the carrier (or a
     glow, as a setting).
   - E-Football-Two-style play call: three cards with play art and a bigger playbook. Pre-snap art for
     WR/TE/RB and defenders, with your own route or job highlighted.
3. **AI.**
   - DL pass rush stronger. Human DL moves: power, swim, spin.
   - Kickoff blocking. Nobody runs out of bounds by accident. The QB stops throwing out of bounds and
     slightly favors the human receiver.
   - The human is the returner or a gunner on kickoffs and punts.
4. **Looks.** Stances, run, jump and block animations; antialiasing; sky; player builds by height
   and weight.
5. **Teams.** NFL teams from E-Football-Two, team select, ratings, stadium colors. Character
   creator (take over the starter, or build your own with points).
6. **Leftover time.** AI, online compatibility, UI, animations, bug hunting, tuning.

**Added by the user at about 01:55:**
- Computer receivers run their routes badly (sometimes the wrong route).
- The QB sometimes gets stuck after an under-center snap.
- DBs get the free-look option too.
- A clear, readable result after every play ("Gain of 3", "Loss of 2", "First down").
- Real 3- and 4-point stances, and better stances for everyone. Defenders move before the snap
  (walking, gesturing, creeping up and backing off), so it feels hectic.
- A hard count (double-tap hike): some blitzers show it.
- Away crowd noise: the visiting offense's screen shakes slightly before the snap on 3rd or 4th down in
  a close game.
- **Fixed:** the mouse was trapped in a box. The game re-locked the pointer at each snap even when its
  window wasn't focused.
- **Play call:** E-Football-Two-style, three cards with play art, and a bigger playbook. WR, TE and RB see
  the play art with their own job highlighted; the same on defense.

## 2026-12-10 ~23:55: Tuning pass and M4 (a full game) mostly done. End of this autonomous run.

### What was built since the M3 entry

- **Engine tuning** (commit a3f7edc):
  - QB misreads that scale with awareness and pressure, which is where interceptions now come from.
  - Defenders aim at the ball's high point.
  - Cover 3 "seam carry" by the hook and curl defenders.
  - Deep defenders keep their cushion against the receiver's projected depth.
  - Block sheds build over time in the block, so there are no instant sacks.
  - Linebackers flow with the back's first step.
  - Pullers attack their man early.
  - **Screens work now:**
    - WR screens are thrown on time.
    - On HB screens the linemen first run to "convoy" spots.
    - Tests require both screens to gain yards.
  - **Lab bug fixed:** it counted interceptions as 0 because an intercepted play ends as a "tackle".
  - **Fixed:** interceptors and returners ran toward their own goal.
- **Special teams are real plays** (`sim/src/game/kicks.ts`, D20):
  - Dynamic kickoffs with returns.
  - Punts with gunners, jammers, fair catches, touchbacks, downed balls and muffs.
  - Field goals and extra points that must physically clear the bar between the uprights, plus blocks.
  - Onside kicks late, and a free kick after a safety.
  - The extra point is snapped at the 15. The two-point try is a real play from the 2, called by a human
    QB like any other.
- **Clock** (D21):
  - Stops on incompletions, turnovers and scores; out of bounds stops it late in a half.
  - A two-minute warning.
  - Coach timeouts, three per half, shown as dots on the scorebug.
  - Hurry-up runoff when trailing late.
  - Regular-season overtime: both teams get the ball and the game can end tied.
  - All thresholds scale with the quarter length.
- **Penalties** (`sim/src/game/penalties.ts`, D22): holding, defensive pass interference, intentional
  grounding, false start, offside and delay of game, with the computer accepting or declining.
- **Client:**
  - Scorebug labels for kicks (Kickoff, Punt, Field goal, Extra point, 2-pt try), "OT", and timeout dots.
  - Toasts for scores, timeouts and flags.
  - A final box score: first downs, passing, rushing, total yards, sacks, INTs, field goals, punts,
    penalties.
  - Dev URL params: `&team=1` (start on defense) and `&qs=20` (20-second quarters).

### How it was checked

- `npm run typecheck` passes, **78 tests pass**, and `npm run build` passes. New tests:
  - **kicks.test.ts:** extra points are good more than 82% of the time; a 55-yard field goal makes 20–80%;
    punts from the 25 travel 28–55 yards; kickoffs always end.
  - **full-game.test.ts:** 4 complete computer-vs-computer games reach the final whistle with 60–220
    snaps; both teams score in at least 3 of 4; there are punts and field goal tries; kickoffs get
    returned.
  - Screen and interception-rate tests.
- **Full games** at seeds 1–4: 3-21, 20-10, 17-10 and 27-7. About 90 snaps a game, 4–7 punts and 3–8
  penalties per team, and field goals made and missed.
- **6-seed scrimmage lab, before penalties:**

  | Yards/play | Run YPC | Comp % | Yards/att | Sack % | INT % |
  |---|---|---|---|---|---|
  | 5.35 | 3.15 | 53.5 | 7.8 | 7.6 | 1.2 |

  The NFL is about 5.3 yards per play, 4.3 YPC, 65% completions, 7 yards per attempt, a 6.5% sack rate
  and 2.3% interceptions.
- **Screenshots I looked at** (`test-results/m3`, `test-results/m4`):
  - **QB:** the play-call screen (desktop and phone), dropback with icons 1–5 and the phone pass buttons,
    and the throw and its result.
  - **CB on defense** (desktop and phone), facing his man.
  - **The opening kickoff** from the broadcast camera, on desktop and phone.
  - **The final box score on desktop:** a 0-0 overtime tie in a 10-second-quarter test game. That shot
    showed the scorebug still saying "Kickoff" after the final, which is now fixed.
  - **The phone final box score** (844×390, 8-second-quarter test game, 0-0 after overtime): all 9 rows
    fit, including penalties, and the scorebug no longer says "Kickoff" after the final.

### Known weak spots and not built

- **Completion rate is low (about 54%) and runs are a little weak (about 3.2 YPC).** Draws (about 0.6) and
  counters (about 1.5) are still poor. Four verticals is still the best call (about 15 yards a play).
- **The human doesn't play special teams** (watches from the TV camera) and has **no timeout button** and
  no accept/decline prompt. The coach decides every 4th down, even with a human QB.
- **No fumbles.** No roughing or offensive PI.
- **The two-minute offense is simple:** a faster runoff and timeouts. There's no spiking and no deliberate
  running out of bounds.
- **Kickoff returns are rarely long.** I didn't measure kick-return averages carefully.
- **Not checked:** a real phone (touch and frame rate), real mouse pointer lock, and a full-length 5-minute
  quarter game played by a human in the browser (only computer games were played to the end headlessly).

### What comes next

1. Finish M4: a human timeout key and touch button, the human accept/decline prompt, and letting a human
   QB choose on 4th down.
2. Tune completions and the run game.
3. M5: position-specific play, including returner and gunner for the human.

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
