# NFL rules: a reference for building the game

These are the rules as of the 2026 season, written for implementation. Each section ends with a
**Game:** note saying how this project should handle it.

**Confidence:**
- Items marked **(verified)** were checked against the sources at the bottom.
- Items marked **(unverified)** are from general knowledge and should be checked against the official
  2026 rulebook (https://operations.nfl.com/rules-officiating/2026-nfl-rulebook) before you rely on
  details.
- Everything else is standard, long-stable NFL rules.

---

## 1. Game structure

- **Players:** 11 per side.
- **Quarters:** four 15-minute quarters, with halftime after Q2. Teams switch ends after Q1 and Q3.
  - **Game:** quarter length is a setting (3–6 min, default 5, the same as E-Football-Two).
- **Coin toss:** the winner chooses to receive, to kick, to defer the choice to the second half, or which
  goal to defend. The other team chooses first in the second half.
  - **Game:** a simple toss screen. The computer always defers (real teams almost always do).

## 2. Scoring

| Score | Points | Notes |
|---|---|---|
| Touchdown | 6 | The ball breaks the plane of the goal line while possessed, or is caught in the end zone. |
| Extra point (kick) | 1 | Snapped from the **15-yard line**, so it's about a 33-yard kick. |
| Two-point try | 2 | Snapped from the **2-yard line**. |
| Defensive return on a try | 2 | If the defense takes a try back the other way for a score. |
| Field goal | 3 | Any down; the ball goes between the uprights, above the crossbar. |
| Safety | 2 | The offense is downed in its own end zone (or other cases). The team that gave up the safety then free kicks from its own 20. |

- **Field goal distance** = the yard line of the line of scrimmage + 10 (end zone depth) + about 7 (the
  holder's spot). From the opponent's 30, that's about a 47-yard attempt.
- **Missed field goal:** the opponent takes over at the spot of the kick, or at its own 20 if the kick
  spot was inside the 20.
- **Game:**
  - E-Football-Two kicks the XP from the 25 and snaps the 2-point try from the 3, which are house values.
  - **Use the real NFL spots here (15 and 2)** unless playtesting says otherwise. Record the choice in
    DECISIONS.md.

## 3. Downs, line of scrimmage, formation

- **Downs:** 4 downs to gain 10 yards. A new first down resets the count.
  - **Goal to go:** when the first-down line would be past the goal line, the distance is "goal".
- **Line of scrimmage (LOS) and neutral zone:** the neutral zone is the length of the ball. Before the
  snap, no one but the snapper may be in it.
- **Offensive formation at the snap:**
  - At least **7 players on the line**. The ends of the line and the backfield players (QB, RBs, flanked
    receivers off the line) are **eligible receivers**. Interior linemen are **ineligible**.
  - All 11 must be **set for at least 1 second** before the snap.
  - **One** player may be in motion at the snap, and he may not be moving toward the LOS.
- **Shift vs motion:** after a shift (two or more players moving), everyone must be set for 1 second.
- **Ineligible downfield:** an ineligible lineman may not be more than **1 yard** past the LOS before a
  forward pass that crosses the LOS is thrown.
- **Game:**
  - The computer always lines up legally. Port `fieldLegality.js` checks for the human's position if a
    human could break alignment (offside, false start).
  - **Draw the LOS in blue and the first-down line in yellow** on the field, the way TV does. It's
    essential in first person.

## 4. Passing

- **One forward pass per play,** thrown from **behind** the LOS (the passer's whole body behind it).
- **Backward passes (laterals):** any number, from anywhere. A dropped lateral is a fumble (a live ball).
- **The catch** (2018 definition):
  1. control of the ball;
  2. both feet, or another body part other than the hands, in bounds;
  3. after 1 and 2, either an act common to the game (a third step, a tuck, reaching for the line) or
     holding the ball long enough to do one. A receiver *going to the ground* must keep control
     through contact with the ground. **(verified in principle; the exact wording is unverified)**
- **Out of bounds:** a receiver forced out by contact still needs two feet down in bounds (there's no
  "force-out" rule in the NFL).
- **Intentional grounding:** throwing the ball away to avoid a sack without a realistic chance of
  completion.
  - **Exception:** a passer **outside the tackle box** may throw it away if the ball reaches the LOS
    (including out of bounds beyond it).
  - The penalty is 10 yards or the spot of the foul, whichever is farther, plus **loss of down**. If the
    passer is in his own end zone, it's a **safety**. **(verified)**
- **Spike:** the QB may spike the ball right after the snap to stop the clock. It costs a down, and it
  isn't grounding.
- **Game:**
  - **Throw-away rule:** let a QB throw the ball away only outside the tackle box, past the LOS.
    Otherwise it's grounding, as in the NFL. This makes scrambling matter.
  - **Spike:** add it as a button for the two-minute drill (M4).
  - **Catches:** "Two feet in bounds" is a great first-person moment. Implement sideline catches with a
    real foot-in-bounds check (track the last two foot contacts while the player is airborne or
    catching).

## 5. When the ball is dead

- **Down by contact:** the runner is touched by an opponent and any part of the body other than the hands
  or feet touches the ground. **In the NFL a runner who falls untouched is NOT down.** He can get up and
  keep running.
- **Other ways the ball goes dead:**
  - **Out of bounds:** the ball is spotted where it crossed the sideline (forward progress counts).
  - **Forward progress:** when the runner is stopped and driven back, the ball goes at his most forward
    point.
  - **An incomplete pass.**
  - **A score or touchback.**
  - **A QB slide:** dead where the slide began. Defenders can't hit a sliding QB.
  - **A kneel-down:** dead immediately.
  - **A fair catch.**
- **Spotting for the next snap:** the ball is always snapped between or on the **hash marks**. A play
  that ends outside the hashes is moved in to the nearest hash.
- **Game:** port E-Football-Two's forward-progress tracking (`advanceForwardProgress`) and hash spotting.

## 6. The clock

- **The game clock STOPS on:**
  - an incomplete pass;
  - the ball carrier going **out of bounds**;
  - a score;
  - a change of possession;
  - a timeout, a penalty, an injury, a measurement or a replay review;
  - the two-minute warning;
  - the end of a quarter.
  - **A first down does NOT stop the clock in the NFL** (it does in college).
- **When it restarts:**
  - **After an incomplete pass:** on the snap.
  - **After out of bounds:** when the referee signals the ball ready for play, **except** in the last
    **2:00 of the 1st half** and the last **5:00 of the 2nd half**. Then it restarts on the snap.
    **(unverified detail)**
  - **After a change of possession, a score, or a kick:** on the snap. On a kick, the clock starts when
    the receiving team legally touches the ball. **(unverified detail)**
- **Two-minute warning:** an automatic stoppage at 2:00 of the 2nd and 4th quarters.
- **Play clock:** **40 seconds** from the end of the previous play. It's **25 seconds** after
  administrative stoppages (timeouts, penalties, the start of a period, the two-minute warning, injuries,
  changes of possession). Letting it run out is **delay of game**: 5 yards, replay the down.
- **Timeouts:** 3 per team per half. Unused timeouts don't carry over. 2 per team in a regular-season
  overtime.
- **10-second runoff:** in the last minute of a half (or of overtime), a foul or act that stops the clock
  and would otherwise not have (for example a false start, an illegal forward pass, or intentional
  grounding) brings a 10-second runoff. The team that was fouled may decline it. A team may use a timeout
  to avoid the runoff. If 10 seconds or fewer remain, the half ends. **(verified)**
- **Game:**
  - Port E-Football-Two's clock code. Its play clock is shorter (30/45, which is fine for an online game).
    Pick values in DECISIONS.md.
  - With short quarters, **run time off between plays** the way E-Football-Two's `chewClock.js` does, so
    a game has a realistic number of plays.

### 6a. Clock management (strategy), for the computer coaches

**A leading team milks the clock:**
- It runs more than it passes, keeps the carrier in bounds (the middle of the field), and snaps with
  the play clock nearly out (up to ~40 s off between plays).
- **Victory formation:** the offense can kneel out the game when the defense can't stop the clock
  enough. At the snap of first down, roughly:
  - clock under 2:00 with the defense out of timeouts;
  - under 1:20 with one timeout left;
  - under 0:40 with two timeouts left.
  Each kneel takes about 40 s if the defense doesn't use a timeout.

**A trailing team saves time:**
- No-huddle (hurry-up). Throws to the sideline, and runners get out of bounds.
- Incomplete passes stop the clock.
- A spike (costs a down) or a timeout after an in-bounds play.

**End of a half, in field goal range:**
- A team tied or down 1–2 at the end of the game, or anyone at the end of the 2nd quarter, runs the
  clock down and stops it with about 5 s or less, then kicks.
- With a 10-second runoff in play and ≤10 s left, the half simply ends, so the timeout must come
  first.

**Timeouts:**
- Analytics (Brian Burke for ESPN; Michael Lopez, NFL) value a second-half timeout at about 3% win
  probability. Timeouts used before the last few minutes of a half are mostly wasted.
- So save them for the end of each half:
  - the offense uses them to stop the clock when it needs time;
  - the defense, when the opponent leads late, uses them after the opponent's in-bounds plays to get
    the ball back.

**The clock after out of bounds:** in the NFL it restarts on the ready-for-play signal, except in the
last 2:00 of the first half and the last 5:00 of the game, when it waits for the snap.

Sources:
- [Wikipedia: Clock management](https://en.wikipedia.org/wiki/Clock_management) (its strategy section
  is unsourced, so treat it as convention).
- [The Ringer on NFL timeouts (Lopez, Burke)](https://www.theringer.com/nfl/2023/1/12/23552113/nfl-timeouts-playoff-coaches-mike-mccarthy-pete-carroll-kevin-oconnell).
- [Beasley, timeouts on final drives (USF)](https://core.ac.uk/download/216977964.pdf).
- [Sharp Football pace data](https://www.sharpfootballanalysis.com/stats-nfl/nfl-team-pace-stats/):
  neutral-situation pace is about 24–29 s per play from snap to snap. That includes the play
  itself.

## 7. Kickoffs (the "dynamic kickoff", 2024+, revised 2025 and 2026)

**The alignment** (all **unverified on exact counts**; check the rulebook):

- **Kicker:** kicks from his own **35**.
- **His 10 teammates:** line up on the **receiving team's 40**, split on both sides of the kicker's line.
- **Receiving team:**
  - **At least 9 players** stand in the **"setup zone"** between their own 30 and 35.
  - **Up to 2 returners** stand in the **landing zone**.
  - **2026 change:** the league "modified the kickoff alignment requirements for the receiving team
    players in the setup zone." The details weren't in the summary I could read.
    **(verified that it changed; details unverified)**
- **Movement:** no one except the kicker and the returners may move until the ball **hits the ground or
  a player in the landing zone**, or goes into the end zone.

**The landing zone** is the receiving team's 20 to its goal line. **(verified)**

**Results:**

| What the kick does | Result |
|---|---|
| Lands in the landing zone | Must be returned. |
| Lands in the landing zone, then rolls into the end zone | Return it, or down it at the **20**. **(verified)** |
| Goes into the end zone in the air (a touchback) | Ball at the receiving **35** (2025+; it was the 30 in 2024). **(verified)** |
| Lands short of the landing zone | Ball at the receiving **40**. **(verified)** |
| Goes out of bounds | Ball at the receiving **40**. **(verified)** |
| Kicked from the 50 after a penalty, and it's a touchback | Ball at the **20**, which takes away the reason to kick it out of bounds. **(verified as reported, 2026)** |

**Other kickoff rules:**

- **Fair catch on a kickoff under the dynamic rules:** **(unverified)**. Check before you implement it.
- **Onside kick:**
  - Must be **declared** ahead of time. Both teams then use the traditional onside alignment.
  - The ball must travel **10 yards** before the kicking team may touch it.
  - **2024–2025:** only allowed when trailing in the 4th quarter.
  - **2026: allowed at any time.** **(verified)**
- **Onside recovery rates (researched 2026-12-17):**
  - 2000–2017: about 19.5% of onside kicks recovered. 2018–2023, after the 2018 kickoff changes: 8.7%.
  - Dynamic kickoff (must be declared, no surprise): about 6% in 2024 and about 9.6% in 2025 (5 of 52).
  - Back when surprise was possible, surprise onside kicks worked ~60% of the time and expected ones
    under 20%. The declaration rule took that away.
  - Teams were 0-for-104 on *expected* onside kicks in games they needed one over two seasons (selection
    bias: only desperate teams try them).
  - No public model gives a simple rule for when to try one. The game's coach uses a clock model (D115).
  - Sources: [NFL.com, returns surge, onside a concern](https://www.nfl.com/news/nfl-sees-surge-in-returns-with-new-dynamic-kickoff-onside-kicks-remain-concern),
    [CBS: double the onside success rate](https://www.cbssports.com/nfl/news/nfl-plans-to-boost-onside-kick-success-rate-after-all-time-low-excitement),
    [PFT: 0-104 when needing one](https://www.nbcsports.com/nfl/profootballtalk/rumor-mill/news/nfl-teams-are-0-104-when-needing-an-onside-kick-in-last-two-years),
    [Wikipedia: Onside kick](https://en.wikipedia.org/wiki/Onside_kick).
- **Safety kick:** from the kicking team's **20**. It can be a punt or a place kick. **(unverified for
  dynamic alignment)**

**Game:**

- Use the dynamic kickoff. It's very good for first person:
  - returners read a bouncing ball in a big landing zone;
  - the coverage team and the blockers collide at full speed.
- Port E-Football-Two's onside menu and meter, and widen the eligibility to match the 2026 rule. Or keep
  E-Football-Two's "trailing late" rule as a house rule. Record which you pick in DECISIONS.md.

## 8. Punts

- **The formation:**
  - The long snapper snaps about 15 yards back to the punter.
  - **Only the two players split wide at the ends of the line (the gunners)** may leave before the ball
    is kicked. The others must wait. **(unverified wording)**
- **Fair catch:** the returner waves an arm. Then:
  - he may not advance the ball;
  - he may not be touched;
  - the ball is dead at the spot of the catch.

  Interfering with a fair catch is **kick catch interference**, a 15-yard penalty.
- **Touchback:** the ball goes into the end zone, and it's placed at the **20**.
- **Out of bounds:** the ball is placed where it went out.
- **Downed:** the kicking team touches the ball first beyond the LOS. Then it's dead there; it's illegal
  touching, and the receiving team gets the ball at that spot.
- **Muff:** a muff is different from a fumble. A muffed punt can be recovered by the kicking team, but it
  can't be advanced by them.
- **Game:** port E-Football-Two's punt engine (bounce, backspin, returns). In first person:
  - **as a gunner:** beat the jammers and down the ball inside the 10;
  - **as a returner:** track the punt, then call a fair catch or return it.

## 9. Field goals and extra points

- The holder is about 7 yards behind the LOS. The snap-to-kick time is about 1.3 seconds.
- **Defenses may not:**
  - leap over the line;
  - push teammates into the line;
  - line up over the long snapper in a way that's illegal (snapper protection).

  **(unverified details)**
- **Blocked kicks behind the LOS** are live, and either team may recover.
- **Game:** port the kick meter and the block attempt from E-Football-Two (`kickEngine.js`,
  `SpecialTeamsView.tsx`). Add a first-person block: time a jump at the line.

## 10. Fumbles and turnovers

- **Fumble:** any team can recover a fumble. A recovered fumble may be advanced.
- **4th-down and last-two-minutes fumble rule:** on 4th down, or in the last 2 minutes of either half, only
  the player who fumbled may advance a fumble his own team recovers. **(standard rule)**
- **Fumble into and out of the opponent's end zone:** a fumble that goes forward into the opponent's end
  zone and out of bounds is a **touchback for the defense**.
- **Interception in the end zone** that's downed there: a touchback, so the ball goes to the 20.
- **Game:** fumbles come in after M3. The fumble chance depends on the hit, the carrier's ball security
  (`runPower`/`strength`), and how many tacklers are involved.

## 11. Overtime

- **Regular season (2025+):**
  - one **10-minute** period, with a coin toss;
  - **both teams are guaranteed a possession,** even if the first team scores a TD;
  - **exceptions:** the game ends if the first team gives up a **safety** (the defense wins), or if the
    first team's drive uses up the whole 10 minutes;
  - after both teams have had the ball, the next score wins;
  - the game can end **tied**;
  - **2 timeouts** each.

  **(verified)**
- **Playoffs:** 15-minute periods until there's a winner. Both teams are guaranteed a possession.
- **Game:** use the regular-season rules, scaled to the quarter-length setting.

## 12. Penalties (the common ones)

"Auto 1st" means an automatic first down. Offensive fouls usually **replay the down** from the new spot.
**(verified unless marked)**

| Foul | Yards | Notes |
|---|---|---|
| False start (offense) | 5 | A dead-ball foul; the play doesn't happen. |
| Offside / encroachment / neutral zone infraction (defense) | 5 | A first down only if the 5 yards reach the line to gain. |
| Delay of game | 5 | |
| Illegal formation / illegal shift / illegal motion | 5 | |
| Too many men on the field | 5 | |
| Holding, offense | 10 | In its own end zone, it's a **safety**. |
| Holding, defense | 5 | Auto 1st. |
| Illegal contact (defense; more than 5 yards past the LOS before the throw) | 5 | Auto 1st. |
| Defensive pass interference | Spot of the foul | Auto 1st. **In the end zone, the ball goes to the 1.** |
| Offensive pass interference | 10 | |
| Intentional grounding | 10, or the spot | Loss of down. In the end zone, it's a safety. |
| Illegal forward pass (thrown from past the LOS, or a second forward pass) | 5 from the spot | Loss of down. |
| Ineligible receiver downfield | 5 | |
| Illegal block in the back | 10 | |
| Roughing the passer | 15 | Auto 1st. |
| Unnecessary roughness / face mask / horse-collar / clipping / chop block / tripping | 15 | Auto 1st if the defense commits it. |
| Hip-drop tackle (banned in 2024) | 15 | Auto 1st. **(unverified yardage)** |
| Unsportsmanlike conduct / taunting | 15 | |
| Roughing the kicker | 15 | Auto 1st. |
| Running into the kicker | 5 | |
| Kick catch interference | 15 | **(unverified yardage)** |

**Enforcement rules:**

- **Half the distance:** no penalty may move the ball more than half the distance to the offending team's
  goal line.
- **Accept or decline:** the team that was fouled may decline a penalty and keep the result of the play.
- **Offsetting fouls:** if both teams foul, the fouls offset and the down is replayed. A 15-yard foul
  against a 5-yard foul is enforced instead.

**Game (which penalties to build, and in what order):**

1. **Pre-snap fouls for a human:** false start (moving early on offense) and offside (crossing the LOS
   early on defense). They're natural in first person.
2. **Holding:** a chance roll during engagements when a blocker is beaten but grabs. Its odds rise with
   the rating gap and the play's duration.
3. **Pass interference:** detected from contact *while the ball is in the air* between a defender and
   a receiver who isn't playing the ball. Port E-Football-Two's man-shade/contact ideas.
4. **Intentional grounding, illegal forward pass, delay of game:** these are easy rule checks.
5. **Roughing the passer:** a hit on the QB more than about 0.75 seconds after the release, or a hit to
   the head.

For each penalty, the computer should decide accept/decline by comparing expected points (E-Football-Two
has an expected-points model in `ai/specialTeams.js`).

## Sources

- NFL, 2026 playing rules adopted (onside at any time, the kickoff out-of-bounds change from the 50, the
  receiving-team setup-zone change):
  https://www.nfl.com/news/nfl-announces-new-playing-rules-bylaws-resolutions-for-2026
- 2026 coverage: https://www.cbssports.com/nfl/news/nfl-rule-changes-2026 ,
  https://www.si.com/nfl/explaining-five-new-nfl-rules-for-2026-season ,
  https://www.aol.com/articles/nfl-kickoff-rules-2026-league-213518217.html
- Dynamic kickoff (2025 touchback to the 35, the landing zone, short kicks to the 40):
  https://www.atlantafalcons.com/news/dynamic-kickoff-touchback-rule-change-2025 ,
  https://www.deseret.com/sports/2025/08/08/understanding-new-nfl-kickoff-rules-2025-season/
- Overtime 2025: https://www.nbcsports.com/nfl/profootballtalk/news/2025-nfl-overtime-rules-how-does-it-work-rule-changes-for-2025-season-explained ,
  https://operations.nfl.com/the-rules/nfl-overtime-rules
- Penalties table, the 10-second runoff, half the distance: https://en.wikipedia.org/wiki/Penalty_(gridiron_football)
  (cites the NFL rulebook)
- The official rulebook, for anything marked unverified: https://operations.nfl.com/rules-officiating/2026-nfl-rulebook
