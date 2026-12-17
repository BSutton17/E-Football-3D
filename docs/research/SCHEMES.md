# Schemes: formations, routes, run and pass concepts, coverages, fronts

This file is the football knowledge the computer players and the playbook need. **The route waypoints**
already exist as data in E-Football-Two (`Server/src/game/utils/routeDefinitions.js`). Its route names
are `flat`, `drag`, `quick_out`, `slant`, `zig`, `curl`, `out`, `comeback`, `dig`, `return`, `cross`,
`go`, `post`, `corner`, `seam`, `wheel`, `deep_cross`, `angle`, `delay`, `swing`, `check_down`, `flare`,
`texas`, `screen` and `block`. **Start from those**, and check them against the depths below.

---

## 1. Personnel and formations

**Personnel groupings:** two digits = the number of RBs, then the number of TEs. The rest are WRs (out of
5 eligible receivers).

| Code | Players | Typical use |
|---|---|---|
| 11 | 1 RB, 1 TE, 3 WR | The NFL's most common grouping, by far |
| 12 | 1 RB, 2 TE, 2 WR | Runs, play-action |
| 21 | 2 RB (FB+RB), 1 TE, 2 WR | I-formation power runs |
| 10 | 1 RB, 0 TE, 4 WR | Spread, passing downs |
| 22 / 13 | Heavy | Goal line, short yardage |

**Formations:**

| Formation | Description |
|---|---|
| **Singleback (Ace)** | The QB under center, one RB about 7 yards deep. |
| **I-form** | QB, FB at about 4 yards, RB at about 7 yards, in a line. |
| **Shotgun** | The QB at 5 yards, the RB beside him. |
| **Pistol** | The QB at 4 yards, the RB directly behind him at about 7. |
| **Empty** | No backs; five receivers spread out. |
| **Trips** | Three receivers to one side. **Bunch:** three receivers clustered tight together. |
| **2x2** | Two receivers on each side. |

**Receiver numbering** (used by coverage rules): count from the **outside in** on each side. #1 is the
widest, #2 is next, and #3 is the third (often the TE or the RB).

---

## 2. The route tree (depths from the LOS, for a receiver on the right side)

The numbers are the classic "route tree". Odd numbers break outside and even numbers break inside (the
convention varies by team).

| # | Route | Shape | Depth |
|---|---|---|---|
| 0 | Hitch / quick curl | Stop and turn back to the QB | 5–6 yd |
| 1 | Flat / quick out | Flat to the sideline | 0–5 yd |
| 2 | Slant | 1–3 steps upfield, then 45° inside | Break at 2–3 yd |
| 3 | Out / comeback (short) | Square out to the sideline | 5–10 yd (the "speed out" at 5) |
| 4 | Curl | Stem, then turn back inside | 10–12 yd |
| 5 | Out / comeback | Deep stem, then break back toward the sideline | 12–15, comes back to 10–12 |
| 6 | Dig / in | Stem, then square across inside | 10–15 yd |
| 7 | Corner | Stem, then 45° toward the sideline pylon | Break at 10–12 |
| 8 | Post | Stem, then 45° toward the goalposts | Break at 10–15 |
| 9 | Go / fly / fade | Straight deep (the fade lands near the sideline) | — |

**Others:**

| Route | Description |
|---|---|
| Drag / shallow cross | Across the field, under 5 yd |
| Seam | Vertical up the hash, between safeties (TE/slot) |
| Wheel | Out to the flat, then turn up the sideline |
| Swing / flare | RB arcs to the flat behind the LOS |
| Texas / angle | RB stems outside, then cuts back inside under the LB |
| Sit / option | Read the defender: sit in the zone hole, or break away from man coverage |
| Double moves | Out-and-up, sluggo (slant-and-go), stop-and-go |
| Screen | Linemen release, the receiver catches behind the blockers |

**Timing:** a quick route (slant, hitch, flat) is thrown at about 1.5–2.0 s; an intermediate one (curl,
dig, out) at about 2.3–2.8 s; deep at about 2.8–3.5 s. The QB's dropback is tied to the route: 3-step =
quick, 5-step = intermediate, 7-step = deep.

---

## 3. Run concepts

| Concept | How it's blocked | RB read |
|---|---|---|
| **Inside zone** | All linemen step playside together and block the gap they step into. Combo blocks on the DTs, then one lineman climbs to the LB. | Aim at the guard's outside leg and read the first DT past the center: **bang** (hit the hole), **bounce** (go outside), or **bend** (cut back). |
| **Outside zone (stretch)** | Linemen try to "reach" (get outside the defender). If they can't, they run him past the hole. | Aim at the TE's outside hip, press the edge, then cut up the first crease. One cut. |
| **Power (gap)** | Down blocks on the playside. The **backside guard pulls** and leads through the hole. The FB or TE kicks out the end. | Follow the puller; hit it inside his block. |
| **Counter** | Like power, but with a counter step the other way first; the pulling guard and tackle (or a TE) lead. | Counter step, then follow the pullers. |
| **Trap** | Leave a DT unblocked on purpose; a pulling guard "traps" (kicks him out) from the side. | Quick hit right behind the trap. |
| **Draw** | Linemen show pass protection, inviting the rushers in. | The QB fakes a pass; a late handoff up the middle. |
| **Toss / sweep** | Pitch to the RB running wide; pullers lead. | Get to the edge, then follow the lead blockers. |
| **QB sneak** | Push straight ahead (short yardage). | — |
| **Read option / RPO** | The QB reads an unblocked defender: give the ball (run) or keep it / throw (RPO). | — (E-Football-Two has an RPO play type in `systems/rpo.js`.) |

**Defensive answers:**

- **Gap integrity:** every gap has one defender. Linebackers "fit" into the gaps left open by the line.
- **Setting the edge:** keep the ball carrier inside.
- **Spill versus box:** force the run wide into the pursuit (spill), or keep it inside (box).
- **Run fits** are one of E-Football-Two's port targets (`classifyRunDefender`).

---

## 4. Pass concepts (the starter set for M3)

| Concept | Routes | QB read |
|---|---|---|
| **Slant-flat** | The outside WR runs a slant, the inside WR/RB a flat. | Read the flat defender: if he widens to the flat, throw the slant. If he sits inside, throw the flat. |
| **Smash** | Outside: a hitch (5–6 yd). Inside: a corner route (12 yd). | Read the Cover 2 corner: if he sinks with the corner route, throw the hitch. If he comes up, throw the corner. **Beats Cover 2.** |
| **Four verticals** | 4 receivers deep; the seams split the safeties. | Read the middle safety: throw away from him. **Beats Cover 3** (4 vertical routes against 3 deep defenders). |
| **Curl-flat** | Curl plus flat on the same side. | A high-low read of the flat defender. **Beats Cover 3.** |
| **Flood (sail)** | Three levels to one side: go (deep), out at 10–12 (middle), flat (short). | Read from the top down. **Beats Cover 3.** |
| **Mesh** | Two shallow crossers that rub past each other (picks are illegal if deliberate). | Against man, someone gets free from the crossing. **Beats man.** |
| **Dagger** | A seam to clear the middle, plus a dig behind it. | The dig opens behind the vacated linebacker. |
| **Y-cross** | The TE runs a deep cross. | Strong against single-high coverage. |
| **Screen** (RB or WR) | Linemen release downfield; the catch happens behind them. | Strong against blitzes. |
| **Play-action** | A run fake, then usually deep shots. | Linebackers step up for the run, so the area behind them opens. |

**Coverage matchups to encode:** smash → Cover 2; four verticals and flood → Cover 3; mesh and crossers →
man; screens → the blitz.

---

## 5. Coverages

The landmarks are **shares of the field** (see lesson #2 in E-FOOTBALL-TWO-REFERENCE.md). They're measured
from the middle of the field, **not from the ball**.

| Coverage | Deep players | Underneath | Notes |
|---|---|---|---|
| **Cover 0** | None | Pure man on everyone, plus a blitz with 6–7 rushers | High risk. Man defenders must play "over the top" (lesson #9). |
| **Cover 1** | 1 free safety (the deep middle) | Man on everyone; one "robber" or rat in the hole | The CBs play outside leverage (the help is in the middle). The QB's answer: crossers, a go route vs a slower CB. |
| **Cover 2 (zone)** | 2 safeties, each a deep half | 5 underneath zones: 2 flats (the CBs, about 5 yd), 2 curl/hook zones, 1 middle hook | Weakness: the "hole" between the CB and the safety (around 18–22 yd on the sideline), and the deep middle. |
| **Tampa 2** | 2 safeties + the Mike running the deep middle | 4 underneath | Fixes Cover 2's middle weakness. |
| **2-Man** | 2 safeties, the deep halves | Man underneath, trailing technique | Strong against short throws; weak to the QB running. |
| **Cover 3** | 3: both CBs take the outside thirds, the FS the middle third | 4 underneath: 2 curl/flat (one is the SS), 2 hook | The NFL's base zone. Weakness: the seams and the flats against 4 verticals. |
| **Cover 4 (quarters)** | 4: both CBs and both safeties take quarters | 3 underneath | Pattern-matching: the safeties read the #2 receiver; if #2 runs short, the safety helps on #1. Strong against verticals; can support the run. |
| **Cover 6** | Quarters on one side, Cover 2 on the other | — | |

**Landmarks** (yards from the left sideline on a 53.33-wide field):
- **Halves:** centred about **13.3** and **40** (the middle at 26.67 ± 13.3).
- **Thirds:** **8.9 / 26.67 / 44.4** (the outside thirds sit about 8.9 from each sideline).
- **Quarters:** **6.7 / 20 / 33.3 / 46.6**.
- **Depths:** deep safeties start at about 12–15 yards; a Cover 2 corner sits at about 5 yards; hook
  zones at about 10–12 yards; curl/flat at about 8–10 yards.

E-Football-Two's authored numbers match these: ±13.3 for two-deep, ±17.8/0 for three-deep, ±20/±6.7 for
four-deep, from the field centre.

**Man techniques:**
- **Press:** jam at the line.
- **Off:** backpedal and read.
- **Trail:** follow from underneath, with safety help over the top.
- **Shades:** inside or outside leverage, over (stay deeper than the receiver) or under (stay shallower).
  `under` only works with deep help behind.

**Pattern matching (a modern zone):** zone defenders take a receiver man to man once his route declares
itself (for example "match #2 vertical"). E-Football-Two's zone coordination (`computeZoneCoordination`)
is a light version of this. Using it as the computer defense's base keeps zones from being shredded by
vertical routes.

**Disguise and rotation:** show two-high, then rotate one safety down at the snap (Cover 2 look → Cover 3).
In first person this matters a lot for a human QB, so the computer defense should disguise sometimes.


### 5a. Zone against trips (3×1), and alignment

Trips puts three receivers on one side to flood a zone. Defenses answer by **getting numbers to the
trips side** and **matching the alignment to the formation**:
- **Four (or five) over three.** Against 3×1 the defense wants at least as many coverage players to the
  trips side as receivers, plus one: the corner, the force/curl-flat player, a linebacker bumped out of
  the box, and the safety shading over. Coach Kou's breakdowns show "5 over 3" (Chiefs' cloud), "4 over 3"
  to the bunch (Rams), and an outside linebacker coming over to the trips set (Utah).
- **Linebackers bump toward the three.** A Cover 2 team "bumps the Sam out of the box and inserts the
  Will with the Mike" (xandolabs). The hook players shift toward strength; the flats stay home.
- **The backside single receiver** is often locked in man by his corner ("Cover 3 lock", "solo"), so the
  rest of the coverage can roll to the three.
- **Apex alignment:** an underneath defender over a slot lines up between the slot and the end man on
  the line (inside the receiver), so he can still play the run and wall off inside routes.
- **Landmarks are handed out by where the players stand.** A defender never runs across the formation
  to reach his zone; the left-most underneath player takes the left-most underneath zone.

How the game uses it (D77):
- Zones are sorted left to right within the deep and the underneath groups.
- Hook zones shift 3 yd per extra receiver toward the strength (at most 7 yd). A lone deep-middle
  safety shades 1.5 yd per extra receiver (at most 3).
- Before the snap, every split receiver gets a defender over him: a man defender on his man (5 yd off,
  pressed only by a nickel corner on a press call), or the nearest underneath zone defender from that
  side at the apex.

Sources: [Coach Kou, Defending Trips](https://coachkoufootball.substack.com/p/pass-defense-defending-trips-and),
[Coach Kou, Coverage Concepts vs Trips](https://coachkoufootball.substack.com/p/pass-defense-different-coverage-concepts),
[X&O Labs, Split Coverage vs Spread](https://www.xandolabs.com/?p=5369),
[Wikipedia, Trips formation](https://en.wikipedia.org/wiki/Trips_formation).

---

## 6. Fronts

| Front | Personnel | Shape |
|---|---|---|
| **4-3** | 4 DL, 3 LB | DE, DT, DT, DE + Sam/Mike/Will |
| **3-4** | 3 DL, 4 LB | Nose (0 technique), two 4i/5-technique DEs, 2 outside LBs (edge rushers), 2 inside LBs |
| **Nickel (4-2-5)** | 4 DL, 2 LB, 5 DB | **The most common NFL defense today** (against 11 personnel) |
| **Dime** | 6 DB | Passing downs |
| **Goal line** | 5–6 DL | Short yardage |

---

## 7. Pressure

- **Blitz:** more than 4 rushers (usually linebackers, sometimes a nickel corner or a safety).
- **Zone blitz / fire zone:** 5 rushers, but a DL drops back into coverage. Behind them: 3 deep, 3
  underneath. Pressure with low risk.
- **Simulated pressure:** show a blitz, rush 4 (some unexpected), drop the rest.
- **Stunts:** DL loop and twist to confuse the blocking (T-E, E-T, "tex").
- **The offense's answers:**
  - hot routes (a quick throw to where the blitzer came from);
  - the RB and TE staying in to block;
  - screens.

E-Football-Two found the **six-man blitz dominated** at one point (a balance bug, memory
`football-two-training-findings.md`), so make sure blitzes have a real cost: hot routes and screens beat
them.

---

## 8. Situational football (for the computer coach)

- **Down and distance tendencies:**
  - 1st & 10: a balanced mix of runs and passes.
  - 3rd & long: passes past the sticks; the defense plays the sticks.
  - 3rd/4th & short: a run, a sneak or a play-action shot.
- **4th down:** decide in expected points (E-Football-Two `ai/specialTeams.js` + memory
  `football-two-fourth-down-model.md`). Modern NFL teams go for it more than tradition says (4th & 1–2
  near midfield).
- **Red zone:** the field is compressed, so fades and back-shoulder throws, plus quick game. The defense
  plays more man.
- **Two-minute drill:**
  - no huddle;
  - sideline routes (out of bounds stops the clock);
  - spikes;
  - timeouts saved for the end.
  - The defense plays **prevent** (deep zone, concedes underneath) only with a lead.
- **Protecting a lead:**
  - runs (keep the clock running);
  - the kneel-down at the end;
  - make the opponent use their timeouts.
- **Two-point decisions:** a standard chart by score difference (for example, go for two when down 2, or
  down 5 after the TD…). E-Football-Two already makes these choices.


## Defensive fronts and packages (D107)

Fronts are named by down linemen and linebackers; packages by the defensive backs (nickel = 5th DB,
dime = 6th, quarter = 7th). What the game uses, and when:
- **4-3** (4 DL, 3 LB) and **3-4** (2 ends and a nose tackle, 4 LB with the outside two on the edges): the
  base fronts, for 1st/2nd down and ordinary yardage.
- **Nickel 4-2-5** and **Big Nickel** (a third safety at the nickel spot, sturdier against the run): the
  modern every-down package against three receivers.
- **Dime 4-1-6:** passing downs (3rd & long).
- **Quarter 3-1-7 (prevent):** protect a lead late, or the last-play shot; it gives up the short gain.
- **Goal line 5-3 / 6-2:** short yardage and the goal line, run prevention first.
- **46 "Bear":** the center and both guards covered, the weak linebacker on the line and the strong
  safety down in the box, one safety deep; a loaded front against the run.
- **3-3-5 stack:** three down, three linebackers stacked behind them, five backs; pressure from
  unexpected angles.

Sources: [3–4 defense](https://www.wikipedia.com/wiki/3-4), [4–3 defense](https://www.Wikipedia.org/wiki/4-3),
[46 defense](https://Www.wikipedia.org/wiki/46_defense),
[Glossary of American football terms](https://Www.wikipedia.org/wiki/Hut!),
[Dummies: types of football defenses](https://www.dummies.com/article/home-auto-hobbies/sports-recreation/fantasy-sports/fantasy-football/types-of-football-defenses-205786/),
[Bleacher Report: the 4-3 and 3-4](https://bleacherreport.com/articles/1074050-nfl-defensive-schemes-the-basics-of-the-4-3-3-4-and-ryan-defenses).
