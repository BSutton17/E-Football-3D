# Catching, tackling, play calling and screens: research for M2–M4

Researched 2026-12-10 for the M2 ball physics and the M3/M4 playbook. Each section ends with **Game:**,
saying how the finding becomes gameplay. The sources are coaching sites and news reports, so treat the
coaching cues as common practice, not standards. Items marked **(unverified)** weren't confirmed.

---

## 1. How receivers catch

What coaches teach:
- **Eyes first.** Track the ball all the way into the hands. Letting the ball cross the eyes (catching it
  beside or behind the head) causes drops.
- **Hands, not body.** Catch with the hands out in front, away from the body. The hands "collapse around
  the ball" when its nose touches the thumbs and forefingers.
- **Hand shape by height.** High balls (chest and above): thumbs and index fingers form a **diamond**.
  Low balls (below the waist): **pinkies together** in a basket, bending at the knees.
- **Over the shoulder is the hardest catch.** The ball has to cross the eyes, so eye discipline matters
  most. Coaches teach **waiting until the last moment to raise the hands** (raising them early slows the
  runner), and keeping the catch **above the shoulders**, because a ball that falls below the shoulders
  can't be fully tracked.
- Body catches (trapping it against the pads) are a fallback, and they're less reliable.

**Game** (D9: catches are physical, not an odds table; `sim/src/physics/catch.ts`):
- A catch needs the ball to **physically reach the hands**. The hands sit in front of the body at a
  height that follows the ball (a diamond above the chest, a basket below the waist). Reach comes from
  arm length, and from a jump or dive.
- **Looking at the ball** (the player's look direction toward the ball) is required for a clean catch.
  A ball arriving from behind the eyes (over the shoulder, not looked at) is much harder to secure.
- **Raising the hands early costs speed.** Arms up = slower running (88% of top speed), so the skilled
  play is to raise them late, just as real receivers do. "Auto hands" (a setting, on by default) raises
  them in the last ~0.35 s.
- **Ball hits the body, not the hands** → it may be trapped (a body catch) at a lower success, or it
  bounces off.
- **Ball speed relative to the hands** decides whether the hands can absorb it. A fastball at short range
  is harder than a touch pass; the `catching` rating raises what the hands can absorb.

## 2. Tackling

- The NFL **banned the "swivel" hip-drop tackle in 2024**: grabbing the runner, swivelling, and dropping
  your weight onto the back of his legs. It's a 15-yard penalty and an automatic first down. Officials
  need three indicators before flagging it. The ban covers only that subset of rugby-style tackling, not
  shoulder (rugby-style) tackles in general.
- Good technique, from coaching: **break down** (shorter steps) before contact, hit with the shoulder,
  **wrap** the arms, and drive the legs. An **arm tackle** (reaching without the body behind it) is the
  classic way to miss.

**Game** (`sim/src/physics/tackle.ts`):
- A tackle starts only when the tackler's body is within reach. Its strength comes from **momentum**
  (mass × closing speed), the **angle** (square vs. from the side vs. a diving arm tackle from behind),
  and the `tackling` rating. The carrier's resistance comes from `runPower`/`strength`, his momentum,
  and his active move (a spin beats arm tackles; a stiff arm beats tacklers coming from the arm side).
- The break chance **falls with each extra tackler** (E-Football-Two lesson 4: `[0.28, 0.14, 0.06]`
  as the base for a square tackle).
- We don't model the hip-drop technique, so there's nothing to penalize. A later "hit stick" (a big
  shoulder hit) gets more fumble chance but more miss chance.

## 3. Play calling tendencies

- **Down and distance, score, time left and field position** are the main drivers of run/pass choice.
  League pass rate rose from 54% (2000) to 57% (2014), and to about 57–60% in recent seasons (see
  NUMBERS.md).
- Analytics consistently find passing more efficient on **1st & 10** and on **2nd & long**, but teams
  still run often there (stacked boxes, clock control). Teams adjust pass rate to context ("pass rate over
  expected").
- **Formation tells:** when the RB is level with or ahead of the QB (pistol / shotgun offset), plays are
  passes about 70% / 85% of the time (Next Gen Stats).

**Game** (the coach, `sim/src/ai/coach.ts`):
- 1st & 10: about 50/50, leaning pass. 2nd & long (7+): about 65% pass. 3rd & long: about 85% pass with
  routes past the sticks. 3rd/4th & short (≤2): about 65% run, using under-center power/sneak formations.
- Losing late: pass more. Leading late: run more (keep the clock running).
- **Defense:** a computer defense calls more man and blitz on 3rd & long and in the red zone. It plays
  prevent/deep zones only with a lead late. It never reads the offense's call (E-Football-Two lesson 1).

**Situational fit (D106).** The tendencies above are rates; what a coach actually calls also has to fit
the yardage. Standard coaching practice, and what the user asked for:
- **3rd/4th & short (1–2 yd):** runs from under center (power, iso/dive, inside zone, the sneak) and quick
  throws whose first read is at or just past the sticks (stick, slant/flat, quick out). Not verticals:
  a pass that needs 2–3 seconds and 15+ yards to complete has to be thrown into a defense that is loaded up
  for the short gain.
- **3rd/4th & long:** routes that reach the sticks (curl, dig, out at 10–12 yd, dagger, deep cross). A
  play whose every route ends short of the sticks only converts with yards after the catch. A draw is
  the one run that fits (the defense is in pass rush).
- **Goal to go inside the 3:** the field is 3 yards plus a 10-yard end zone deep. Deep-shell coverage
  (Cover 2, Cover 4 quarters, Cover 6/9) protects grass that isn't there; defenses go to goal-line fronts
  and tight man. Offenses use heavy sets (I-form, goal line), play-action and fades/slants/flats.
- **Defense on 3rd & short:** loaded box, man, pressure; two-high shells are rare. **3rd & long:**
  coverage over the sticks, deep help, lighter fronts.

## 4. Screen passes that actually work

How a screen works:
- The linemen **sell a pass set** for a short count (about **2 seconds**), then **let their rusher go**
  and **release** to the side of the screen to block in space.
- **Assignments** (one common teaching): a **flat blocker** (the first defender outside), an **alley
  blocker** (the first defender inside, usually a linebacker), and a **peel-back / "rat" blocker** (often
  the backside guard) who picks up a defensive lineman who reads the screen and chases it.
- **RB screens:** the back pass-blocks briefly ("sells it"), then slips out behind the line. Often the
  **tackles stay to wall off the ends** and only the interior linemen release. **WR screens** (bubble,
  tunnel): all five linemen may release.
- They're strong **against the blitz**, because the rushers run themselves out of the play. (Coaching
  consensus; I found no measured EPA data.)
- **Variants:** a middle screen (linemen release up the middle), a jailbreak (quick release to the
  perimeter), a swing screen (the back to the flat).

**Game** (the playbook, `sim/src/plays/`):
- **RB screen:** the tackles block their ends. C/G/G pass-set for about 1.6 s, then release toward the
  screen side, flat/alley/peel. The RB sets as if to block, then slips 2–3 yd outside the tackle and 1–2 yd
  behind the line. The QB drops deep (drawing the rush), then lofts it over the rushers to the back.
- **WR tunnel screen:** the outside WR steps up and back toward the QB, and the slot and linemen block out
  in front.
- The computer QB throws a screen once the target is set and has a blocker in front. The computer defense
  **doesn't know it's a screen**; it reacts once the ball is caught, like any other catch.
- **Tests** check that screens gain yards against a blitz on the same seeds where they're tested against
  base zone.

## Sources

- Catching: https://blogs.usafootball.com/blog/6924/coaching-the-wide-receiver-catching ,
  https://www.viqtorysports.com/how-to-coach-different-types-of-catches/ ,
  https://nflflag.com/football-drills/how-to-catch-a-football ,
  https://www.dickssportinggoods.com/protips/sports-and-activities/football/wide-receiver-tips-catching-football
- Hip-drop ban: https://operations.nfl.com/updates/the-rules/nfl-clubs-approve-rule-to-remove-hip-drop-tackle-from-the-game ,
  https://www.cbssports.com/nfl/news/nfl-aiming-to-ban-hip-drop-tackle-in-2024-what-is-it-which-players-have-been-affected-by-it ,
  https://buccaneers.com/news/hip-drop-tackle-ban-requires-clear-obvious-evidence
- Play calling: https://fivethirtyeight.com/features/for-a-passing-league-the-nfl-still-doesnt-pass-enough ,
  https://operations.nfl.com/gameday/analytics/stats-articles/can-next-gen-stats-help-predict-pass-plays ,
  https://spectrum.ieee.org/statistical-model-predicts-whether-nfl-teams-will-run-or-pass ,
  https://nfeloapp.com/nfl-power-ratings/nfl-team-tendencies
- Screens: https://www.wikipedia.org/wiki/Utah_pass (screen pass article) ,
  https://www.xandolabs.com/?p=16304 , https://www.xandolabs.com/?p=7079 ,
  https://youthfootballonline.com/easy-rules-for-the-running-back-screen ,
  https://coachesinsider.com/football/detachment-screens-article/
