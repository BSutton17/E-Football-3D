# The positions: what each one does, and how it plays in first person

Each position below has five parts:

- **Job:** what the player is for.
- **Alignment and technique:** what real players do.
- **Ratings:** which of the E-Football-Two ratings matter (`Server/src/data/ratings.js`).
- **Computer behaviour:** what this player must do when the computer controls it.
- **First person:** how to make it fun for a human, and which aids it needs.

Terms used below:

| Term | Meaning |
|---|---|
| LOS | Line of scrimmage |
| Box | The area between the offensive tackles, about 5–7 yards deep on defense |
| Strong side | The side of the formation with the TE, or with more receivers |
| Field / boundary | The wide side and the short side of the field, measured from the ball's hash |

---

## OFFENSE

### Quarterback (QB)

**Job:** run the play, read the defense, throw accurately and on time, hand off, and sometimes run.

**Alignment and technique:**
- **Where he lines up:**
  - **Under center:** hands under the center.
  - **Shotgun:** about 5 yards deep.
  - **Pistol:** about 4 yards deep, with the RB behind him.
- **Cadence:** "Set… Hut". A **hard count** (a sudden, loud call) tries to draw the defense offside.
- **Dropbacks from under center:** 1-step (quick game), 3-step (short), 5-step (intermediate), 7-step
  (deep).
- **From the shotgun:** a 1-step or a 3-step "hitch". The ball comes out on the last step plus a hitch.
- **Reads:**
  1. **Pre-snap:** identify the coverage from the safeties' depth and count. **Two high** usually means
     Cover 2, 4 or 6. **One high** usually means Cover 1 or 3. **Zero high** means Cover 0 or a blitz.
  2. **Post-snap:** read a **progression** (1st → 2nd → 3rd option, then the check-down), or read **one
     defender** (for example the flat defender on smash).
- **Timing:** the average NFL time to throw was about **2.86 seconds** in 2025. The fastest passers were
  about 2.55 seconds and the slowest about 3.3 seconds (see NUMBERS.md). Holding the ball past about
  3.5 seconds against a good rush means a sack.
- **Pocket movement:** step up into the pocket when the edge rushers go deep around it. Slide away from
  pressure.
- **Scramble:** leave the pocket. Outside the tackle box the QB may throw the ball away.
- **Throwing on the run** costs accuracy. Throwing **across your body** costs more and risks an
  interception.
- **Touch versus velocity:**
  - **Fade or wheel:** a high lob over the defender.
  - **Slant or dig:** a hard, flat throw into a window.
  - **Seam:** a medium arc between a linebacker and a safety.

**Ratings:** accuracy, awareness, vision, speed (scrambling), acceleration.

**Computer behaviour:**
- Port `ai/reads.js` (the progression).
- In 3D, choose a target by **simulating the throw**: work out the arrival time, then test whether a
  defender can reach the arrival point first.
- Throw on rhythm. Check it down when pressured, scramble when the pocket collapses, and throw it away
  rather than take a big sack in field-goal range.

**First person** (the hardest position to make fun in first person, and the most important):
- **Desktop:**
  - The mouse aims; the camera is the aim.
  - Hold the button for power and release to throw. The throw *arc* comes from the power and the pitch
    of the camera.
  - An optional "lead" assist nudges the throw toward the receiver's predicted path when the aim is
    close.
- **Phone:**
  - **Receiver icons** float over each eligible receiver. Tap to throw a bullet; hold for a lob.
  - Swipe up or down while holding to change the arc.
  - This is the standard on touchscreens; free aim on a phone is miserable.
- **Pre-snap:**
  - see the defense;
  - optional hot routes and audibles (M5+);
  - snap with a button. On defense, a "hard count" button tests a human DL's discipline.
- **Pocket awareness:**
  - pressure arrows at the screen edges, or a small radar;
  - the camera shakes slightly when a rusher is near;
  - a "feel" cue (a heartbeat sound).
- **Read aid:** a subtle tint on the receiver icons for open versus covered. Use a setting, like
  E-Football-Two's difficulty rule; on harder settings the human doesn't get openness information.

### Running back (RB / HB)

**Job:**
- carry the ball on runs;
- block blitzers on passes (pass protection);
- run short routes;
- catch screens and check-downs.

**Alignment and technique:**
- **Where he lines up:** about 7 yards deep in the I-formation, about 5 yards in the shotgun beside the
  QB, and about 7 yards in the pistol.
- **The mesh:** take the handoff with the arms forming a pocket, and keep the eyes on the defense, not the
  ball.
- **Reading blocks:**
  - **Inside zone:** read the first defensive lineman past the center ("bang, bounce, bend").
  - **Outside zone:** press the edge; if the edge is sealed, cut up or back.
  - **Power/counter:** follow the pulling guard.
- **Patience,** then **one cut** and go downhill. Moves: **jump cut**, **stiff arm**, **spin**,
  **juke**, and **lowering the shoulder** for extra yards.
- **Pass protection:** pick up the most dangerous unblocked rusher, usually a blitzing linebacker, and
  stay between him and the QB. If no one comes, release into a route as a check-down.

**Ratings:** speed, acceleration, vision, runPower, catching, strength (pass protection).

**Computer behaviour:** port `moveBallCarrier` and `rbVision.js` (lane choice), and `pickupThreat` (blitz
pickup).

**First person:**
- **Running is the most natural position in first person.**
- **Juke and spin:** short animations driven by the rating that change direction quickly but cost speed.
  Mistimed moves get you tackled.
- **Stiff arm:** pushes off a tackler who's in front of you and to the side. Its success uses strength
  against the tackler's strength.
- **Aids:**
  - a subtle highlight on the play's designed hole;
  - the blockers' assignments shown as faint lines before the snap;
  - lean the camera into cuts for a sense of speed.

### Fullback (FB)

**Job:** the lead blocker in front of the RB (the "isolation" play, "iso"). Short-yardage runs, flat
routes.

**First person:** blocking (see OL). Low priority; put the FB on the roster as a computer player. A human
can play him as "RB" in some formations.

### Wide receiver (WR)

**Job:**
- run precise routes;
- beat press coverage;
- catch the ball, including contested balls;
- block downfield on runs (stalk blocks).

**Alignment and technique:**
- **Roles:**
  - **X (split end):** on the line, usually on the weak side; faces press coverage.
  - **Z (flanker):** off the line; may go in motion.
  - **Slot:** inside, between the outside WR and the tackle.
- **Release versus press:** a hesitation, a swim, or rip moves. Win in the first 5 yards, because
  illegal contact starts after 5 yards.
- **The stem:** run straight at the defender to "stack" him, then break. Good route runners **sell**
  vertical before breaking (`routeRunning` = sharper breaks with less speed lost).
- **Route depths:** see the route tree in SCHEMES.md.
- **Catching:** catch with the hands, away from the body. **High-point** contested balls. On sideline
  catches, toe-tap two feet in bounds.
- **After the catch:** turn upfield immediately; avoid the first tackler.
- **Blocking on runs:** the **stalk block**. Mirror the corner, then engage. Port `getStalkBlockTarget`.

**Ratings:** speed, acceleration, routeRunning, catching, strength (blocking and contested balls).

**Computer behaviour:** route following (port `routeEngine.js`), settling in zone holes on option routes,
scramble drill (go to open space when the QB leaves the pocket), and stalk blocks.

**First person** (the best showcase for first person: running a route, looking back, tracking the ball):
- **The route:** your assigned route is drawn on the ground before the snap. Afterwards, a faint ghost
  line shows it (an aid that can be turned off).
- **Ball tracking:**
  - the camera can look back over the shoulder while you keep running, using a "look back" button or
    automatic head turning;
  - the ball has a trail;
  - a landing ring plus the ball's shadow are visible on the ground.
- **The catch:**
  - Pressing **catch** in the window ("hands up") raises the catch chance.
  - A **dive** catch can reach about 1 more yard, but then you're down.
  - A **high-point jump** helps contested balls.
  - There's an animation for the ball arriving into the hands.
- **Separation feel:** you should *feel* yourself beat the defender. Sharp break = quick deceleration and
  redirection; a defender with lower awareness lags a few frames.

### Tight end (TE)

**Job:** a hybrid of blocker and receiver. Line up next to the tackle (**inline**, called "Y"), off the
line (**H-back**), or split out like a receiver.

**Technique:**
- **Run blocking:** down blocks on the DE, or reach blocks for outside zone.
- **Pass routes:** seams, crossers, corner routes, and option routes against linebackers.
- **Chip block:** hit the edge rusher, then release into the route.

**Ratings:** strength, runBlock/passBlock, catching, routeRunning, speed.

**First person:** a mix of WR (routes) and OL (blocking). A good "do both" position for players who want
contact plus catches.

### Offensive line (C, G, T)

**Job:** protect the QB (pass protection) and open holes (run blocking). The **center** snaps the ball
and makes the protection calls ("Mike is 52!").

**Technique:**
- **Stance:** 3-point (a hand on the ground) for runs, 2-point for obvious passes.
- **Pass pro:**
  - **kick-slide** to stay between the rusher and the QB;
  - punch with the hands inside, anchor against a **bull rush**;
  - mirror **speed rushes** wide;
  - **pass off stunts** (a DL **twist** or **E-T stunt**) by switching rushers with the neighbouring
    lineman.
- **Run blocking:**
  - **Zone:** step in the play's direction and block whoever shows up in your gap. **Combo blocks:** two
    linemen double the DL, then one **climbs** to the LB.
  - **Gap/power:** **down blocks** toward the inside, a **pulling** guard (who leaves the line to kick out
    or lead through the hole), and a **trap**.
- **Positions:**
  - **Left tackle:** protects a right-handed QB's blind side against the best edge rusher.
  - **Guards:** pull on power plays and counters.
  - **Center:** snaps and makes the line calls.

**Ratings:** strength, passBlock, runBlock, awareness (picking up stunts and blitzes).

**Computer behaviour:** port all of the blocking in `systems/movement.js`: `getPassBlockTarget`,
`findDoubleTeamRusher`, `assignRunBlockers`, `getRunBlockTarget`, combo/climb, and `pushForce.js` /
`engagement.js` / `pancake.js`.

**First person** (the hardest position to make fun; ideas to prototype in M5):
- **Before the snap:** your assignment is highlighted (the defender's outline, or the gap shown on the
  ground).
- **The engagement mini-game:** when you meet a rusher, a **hand-fight** starts:
  - **The defender telegraphs a move:** bull, speed, swim, spin. Telegraph it with an animation tell plus
    a small icon on easy settings.
  - **You counter:** with the right timing, by pressing the matching direction or button (anchor against
    the bull, slide against speed, punch against the swim).
  - **Results:** win = **you drive him**, and a strong win = a **pancake** (port E-Football-Two's
    pancake rules). Lose = he gets past you.
  - **Holding:** holding him when you're beaten risks a holding flag.
- **Feedback to make it rewarding:**
  - a "Pancake!" pop-up;
  - a sack-allowed counter at the end of the game;
  - a "protection grade" for each play.
- **On run plays:** steer into the block and drive with the stick (strength against strength). On
  outside zone, the combo-then-climb is a satisfying two-step.

---

## DEFENSE

### Defensive line (DE/EDGE, DT, NT)

**Job:** beat blocks to stop the run in your gap, and pressure or sack the QB.

**Alignment** (the "technique" numbers, measured from the center outward):

| Technique | Where |
|---|---|
| 0 | Head-up on the center (the nose tackle in a 3-4) |
| 1 | Shaded to the center's shoulder |
| 2i / 2 / 3 | The guard: inside shoulder / head-up / outside shoulder. The **3-technique** is the classic one-gap penetrator DT. |
| 4i / 4 / 5 | The tackle: inside shoulder / head-up / outside shoulder |
| 7 / 6 / 9 | The tight end: inside shoulder / head-up / wide outside shoulder. The **9-technique** is the wide edge rusher. |

**Gaps:**
- **A:** between the center and a guard.
- **B:** between a guard and a tackle.
- **C:** between a tackle and the TE.
- **D:** outside the TE.

**Technique:**
- **Get off on the snap.** Watch the ball, not the cadence; this is how you avoid jumping offside.
- **Pass rush moves:** speed rush (around the edge, "bending" the corner), bull rush (power into the
  blocker), swim, rip, spin, and a **long arm**.
- **Rush plan:** set up one move with another ("counter").
- **Stunts:** a **T-E twist** (the tackle crashes outside, the end loops inside) and an **E-T**.
- **Run defense:** **two-gap** (control the blocker and play either side; nose tackles in a 3-4) or
  **one-gap** (attack a single gap). **Set the edge** (the DE keeps the ball inside him). **Squeeze**
  down blocks.
- **Contain:** an edge rusher must not rush so deep that the QB can step up and escape around him.

**Ratings:** strength, passRush, acceleration, awareness (run reads).

**Computer behaviour:** port `edgeRushTarget`, `passRush.js`, `avoidBlockerInPath`, and the run fits.

**First person:**
- **Get-off timing:** react to the ball moving, not to sound. A hard count can draw you offside (a
  5-yard flag). This is a skill test that's very satisfying in first person.
- **Pass rush:** the same hand-fight mini-game as OL from the other side. Choose a move (each move is a
  different button or a stick direction). The blocker's weakness gives a better success rate (port the
  leverage model).
- **Sacks** are the payoff. Add a big hit effect, plus a "SACK" banner.

### Linebacker (MLB/Mike, WLB/Will, SLB/Sam)

**Job:** stop runs (fill gaps), cover short zones or a back/TE in man coverage, blitz, and spy the QB.

**Alignment:**
- In the box, about 4–5 yards deep.
- **Mike:** the middle. He calls the defense and lines up the fronts.
- **Sam:** the strong side, over the TE.
- **Will:** the weak side, usually the fastest; he chases the play from the backside.

**Technique:**
- **Read keys:** watch the guards and the backs. A guard pulling = power coming. Linemen showing pass
  (standing up) = drop into coverage.
- **Fill your gap:** "fit" into your assigned gap, and **scrape** over the top when the run goes wide.
- **Take on blocks:**
  - **"Spill"** the run: take the blocker on with the inside shoulder, forcing the run wide to the
    pursuit.
  - Or **"box"** the run: keep it inside.
- **Zone drops:** hook/curl zones about 10–12 yards deep. Collision with crossing receivers ("wall" them).
- **Man coverage** on the RB or TE.
- **Blitz:** timing the blitz to the snap, picking your gap.
- **Spy:** mirror a running QB.

**Ratings:** speed, strength, awareness, coverage, tackling (E-Football-Two has no separate tackling
rating; it uses strength and speed).

**Computer behaviour:** port the run-defender classification (`classifyRunDefender`), zone coverage,
blitzing, and pursuit.

**First person:**
- **LB is the "quarterback of the defense,"** so let the human Mike **call the defense** (M5).
- **Reading keys** must be possible in first person. The play happens in front of you, which is good for
  first person.
- A **Block shed** button: you meet a blocker, and you shed with timing (strength).
- **Tackle mechanics are the payoff:**
  - a closing-speed meter;
  - a **form tackle** (button near the carrier), a **dive tackle** (risky, from longer range), and a
    **hit stick** (high risk of a broken tackle, chance of a fumble).

### Cornerback (CB)

**Job:** cover the WRs (man or zone), defend the ball, support against the run on the edge, tackle.

**Alignment:**
- **Press:** about 1 yard off, to jam.
- **Off:** 5–7 yards off, backpedalling.
- **Bail:** shows press, then turns and runs to deep coverage at the snap.
- **Leverage:** inside or outside shade, depending on where the help is (for example in Cover 1, play
  *outside* leverage because the help is in the middle).

**Technique:**
- **Press:**
  - **Jam** the WR in the first 5 yards. Contact past 5 yards before the throw is illegal contact.
  - **Mirror** the release.
  - Get **in phase** (on his hip).
- **Off:**
  - Backpedal, read the WR's hips and the QB, and **break on the throw**.
  - **Turn and run** when the WR "eats the cushion" (closes the distance on a deep route).
- **Zone:**
  - **Cover 2 corner:** "sink" in the flat, about 5 yards deep, and re-route the outside WR.
  - **Cover 3 corner:** the deep outside third.
  - **Cover 4 corner:** the deep quarter; read the #1 receiver.
- **Playing the ball:** look back for the ball when the receiver's eyes and hands go up. Otherwise,
  playing through the hands without looking can be **PI** (pass interference).

**Ratings:** speed, acceleration, coverage, awareness, press, catching (interceptions).

**Computer behaviour:** port `getManTarget` and `anticipateRouteBreak`, man shading
(`over`/`under`/`in`/`out`, and read the lesson about "under"), zone coverage, and press.

**First person** (very good; it's a duel):
- **The view:** when you face the receiver, the QB is behind him; when you turn to run, you lose sight
  of the QB. This *is* the real cornerback experience, so keep it.
- **Aids:**
  - an audio cue or icon flash at **"ball's in the air!"**;
  - the ball's trail;
  - a "look back" button.
- **Jam:** a timed button at the line.
- **Ball contact:** swat (a high chance of incompletion) or **play the ball** (a lower success chance,
  but an interception is possible). Contact before the ball arrives risks **PI**.

### Safety (FS, SS)

**Job:** last line of deep coverage, run support, and disguising the coverage.

**Alignment:** 10–15 yards deep.
- **Two-high** (both deep): Cover 2, 4 or 6.
- **One-high** (FS deep, SS rotated down into the box): Cover 1 or 3.
- **Disguise:** show two-high, then **rotate** at the snap.

**Roles:**
- **Free safety:** the deep middle in Cover 1 or 3; range and ball skills.
- **Strong safety:** the box against the run, the TE in man coverage, a curl/flat or hook zone in Cover 3,
  and sometimes a **robber** (sitting in the underneath middle).

**Technique:**
- Read the QB's eyes; **break on the throw**.
- **"Fit" the run** as the extra defender in the alley. Keep **leverage**: the ball carrier must stay
  inside and in front.
- Don't let anyone get behind you.
- **Tackling in space:** break down (shorter steps), then wrap. **Angle tackles**, not head-on.

**Ratings:** speed, awareness, coverage, strength, catching.

**Computer behaviour:** port `computeSafetyRotation` (and note that it reads routes, which E-Football-Two
flagged as a possible "defense sees the call" leak), deep zone landmarks, and the over-the-top cushion
rule.

**First person:** the **best view of the whole play**, because you're deep and facing the QB. That makes
it a great position for new players. The decisions are about reading the QB, picking a target and timing
a hit.

---

## SPECIAL TEAMS

### Kicker (K)

**Job:** kickoffs, field goals, extra points.

**Technique:**
- **Field goals:** the operation is snap → hold → kick in about 1.3 seconds.
- **Kickoffs:** deep (a touchback), a **"pooch"** that lands in the landing zone and forces a return
  (strategic under the dynamic rules), or an **onside** kick.
- **Range:** about 50–55 yards for a typical NFL kicker; elite kickers reach 60–66.

**Ratings:** kick power, kick accuracy (E-Football-Two specialists, `Server/src/data/specialists.js`).

**First person:** port E-Football-Two's **kick meter** (power plus accuracy timing). Put a 3D view behind
the ball, aiming at the uprights. Add a wind indicator (optional).

### Punter (P)

**Job:** punt for distance plus hang time; **directional** punts (out of bounds, the "coffin corner");
**pin** the returner deep with backspin so the ball stops inside the 10.

**Technique:**
- Catch the snap 15 yards deep, take two steps, kick. The operation is about 2.0–2.1 seconds from the
  snap.
- **Hang time** of about 4.0–4.8 seconds lets the coverage get down the field.

**First person:** a meter like the kicker's, plus an aim cone. E-Football-Two has punt bounce and backspin
in `kickEngine.js`.

### Long snapper (LS), holder

**Job:** snap 15 yards (punts) or 7–8 yards (kicks) accurately. The holder (often the punter) spots the
ball, laces out.

**Game:** computer-controlled only.

### Returners (KR, PR)

**Job:**
- catch kicks;
- decide whether to fair catch (punts), down it in the end zone (kicks that roll in), or return;
- find the return lane behind the wall of blockers.

**First person:** tracking the high ball (the landing ring helps), a fair-catch button, then a dash.
Very fun; give skill-position players this role on special teams.

### Coverage team: gunners, jammers, wedge, contain

**The roles:**
- **Gunners** (the wide players on the punt team): sprint downfield and beat the double team from the
  **jammers** (the receiving team's players lined up against them).
- **Contain:** outside players on kick coverage keep the returner from getting outside.
- **Kickoff coverage:** in the dynamic kickoff, the coverage starts from the receiving 40, with a short
  run. The collisions happen quickly.

**First person:** a gunner versus jammers is a fun "get free and tackle" mini-duel. A
low-priority role, but cheap to build once tackling exists.

---

## What this means for the pregame position picker

- **Offense:** QB, RB, WR (the user may pick X, Z or slot), TE, OL (any of C/G/T, labelled "OL" for
  simplicity).
- **Defense:** DL (an "edge" or an "interior" variant), LB, CB, S.
- **Order to make each position fun** (best first-person payoff for the effort):
  1. WR
  2. CB
  3. RB
  4. S
  5. QB
  6. LB
  7. TE
  8. DL
  9. OL
- **Special teams:**
  - a skill player → the returner on returns, a gunner on punts;
  - a lineman → the line on FG/XP (field goal block: time a jump);
  - the K/P meter is optional for everyone.
