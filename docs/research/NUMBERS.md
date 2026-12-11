# Numbers: measurements, physics and league averages

**Units are yards** unless stated. Unit conversions:

| From | To |
|---|---|
| 1 ft | 0.3333 yd |
| 1 in | 0.02778 yd |
| 1 mph | 0.4889 yd/s |
| 1 m/s | 1.0936 yd/s |
| Gravity: 9.81 m/s² | **10.73 yd/s²** |

**Confidence:**
- **(verified)** was checked against a source listed at the bottom.
- **(approx)** is from general knowledge, good enough for tuning a game but not for exact claims.

---

## 1. The field

| Thing | Value | In yards |
|---|---|---|
| Length including end zones | 360 ft | **120** |
| Width | 160 ft | **53.33** |
| End zone depth | 30 ft | **10** |
| Hash marks, NFL: distance from each sideline | 70 ft 9 in | **23.58** (so the hashes are at x = 23.58 and x = 29.75) |
| Gap between the hashes (same as the goalpost width) | 18 ft 6 in | **6.17** |
| Yard lines | every 5 yd across the field; short ticks every 1 yd at the sidelines and at the hashes | |
| Numbers | every 10 yd, 6 ft tall; roughly 7–9 yd in from each sideline **(approx; NFL vs college placement differs, so check)** | |
| Sideline border | the white border outside the sideline, about 6 ft **(approx)** | |
| Goalposts | at the **back line** of the end zone; crossbar **10 ft** (3.33 yd) high; uprights **18 ft 6 in** (6.17 yd) apart, extending **35 ft** above the crossbar **(approx)** | |
| Pylons | 4, at the corners of each end zone | |

E-Football-Two uses hashes at 0.35/0.65 of the width (18.67 / 34.67), a gameplay choice for its top-down
view. **Use the real values in 3D.**

## 2. The ball

| | Value | In yards |
|---|---|---|
| Length (tip to tip) | about 11 in | 0.31 |
| Long circumference | about 28 in | — |
| Short circumference | about 21 in, so the diameter is about 6.7 in | 0.19 |
| Weight | 14–15 oz | — |
| Pressure | 12.5–13.5 psi | — |

All **(approx; standard NFL ball specs)**.

**Pass speed:**
- Typical NFL throws leave the hand at about **45–60 mph** (22–29 yd/s). The strongest arms reach the
  low 60s. **(approx)**
- **For the game:** QB throw speed spans about 18 yd/s (touch) to 28 yd/s (fastball), scaled by an "arm"
  stat. E-Football-Two has no arm rating; use `accuracy` plus a new `throwPower`, or derive it from a
  QB's X-Factor ("Cannon").

**Flight times** (no drag, launch speed v, angle θ):
- The range is `v² · sin(2θ) / g`, and the air time is `2 · v · sin θ / g`.
- Example: a 25 yd/s throw at 15° → range 29 yd, air time 1.2 s.
- Example: a 25 yd/s throw at 35° → range 55 yd, air time 2.7 s.
- **Solve the other direction for the QB assist:** given a target point and a desired air time, compute
  the launch velocity.

## 3. Players

**Typical sizes** (all **(approx)**):

| Position | Height | Weight (lb) | Eye height (yd) |
|---|---|---|---|
| QB | 6'3" | 220 | 1.97 |
| RB | 5'11" | 215 | 1.85 |
| WR | 6'1" | 200 | 1.91 |
| TE | 6'5" | 250 | 2.02 |
| OL | 6'5" | 315 | 2.02 |
| DT | 6'3" | 305 | 1.97 |
| EDGE/DE | 6'4" | 265 | 2.00 |
| LB | 6'2" | 240 | 1.94 |
| CB | 6'0" | 195 | 1.88 |
| S | 6'0" | 205 | 1.88 |
| K/P | 6'1" | 200 | 1.91 |

- **Eye height** is about the player's height minus 4.5 inches. Default the camera to **1.9 yd**, then
  adjust per position.
- **Body width** for collisions: E-Football-Two uses a radius of 0.75 yd and a contact distance of 1.5
  yd centre to centre. For 3D, consider a capsule radius of about 0.4–0.5 yd for collisions, and a
  separate, larger "reach" radius of about 1.0–1.3 yd for tackles and catches.

**40-yard dash averages** (from the NFL Combine):

| Position | Time | Source |
|---|---|---|
| WR | **4.44 s** (2026, the fastest on record) | (verified) |
| DB | **4.44 s** (2026) | (verified) |
| CB | 4.45 s (2023) | (verified) |
| OL | **5.10 s** (2026) | (verified) |
| OT | 5.14 s (2023) | (verified) |
| G | 5.21 s (2023) | (verified) |
| RB | about 4.5 | (approx) |
| LB | about 4.6 | (approx) |
| TE | about 4.7 | (approx) |
| EDGE | about 4.7 | (approx) |
| QB | about 4.8 | (approx) |
| DT | about 5.0 | (approx) |

**Top speeds in games** (NFL Next Gen Stats):
- The fastest ever recorded was **23.24 mph** (about 11.4 yd/s). **(verified)**
- In 2022, 36 players topped 21 mph (about 10.3 yd/s), and only 2 topped 22 mph. **(verified)**
- Typical ball carriers on long runs reach 18–21 mph (8.8–10.3 yd/s); linemen reach about 14–16 mph
  (6.8–7.8 yd/s). **(approx)**

**Acceleration:**
- The 10-yard split for skill players is about 1.5–1.6 s; for linemen, about 1.75–1.85 s. **(approx)**
- A player reaches about 90% of top speed in about 2–2.5 s.

**For the game:**
- E-Football-Two maps a speed rating to a top speed of up to **9.5 yd/s**. In first person,
  start from that and playtest.
- Real top speed (about 10–11 yd/s) may feel *too* fast in a helmet view. A slightly lower top speed
  with a strong sense of speed (field-of-view widening at a sprint, motion lines) usually feels best.
- Record the number you choose in DECISIONS.md.

## 4. Timing

All **(approx)** except where marked.

| Event | Typical value |
|---|---|
| QB time to throw, league average | **2.86 s** (2025, the highest in years). Range: about 2.55 s (fastest QB) to 3.30 s (slowest). **(verified)** |
| Quick-game throw (slant/hitch) | 1.5–2.0 s |
| A sack usually arrives | after about 3+ s against a 4-man rush; about 2.5 s on an unblocked blitz |
| Long snap on a punt (15 yd) | about 0.75 s |
| Punt operation (snap to kick) | about 2.0–2.1 s |
| Punt hang time | 4.0–4.8 s for a good punt |
| Field goal operation (snap to kick) | about 1.25–1.35 s |
| Kickoff hang time | about 3.8–4.2 s |
| Play clock | 40 s / 25 s (NFL); E-Football-Two uses 30 s / 45 s |
| Real time per play (snap to whistle) | about 5–6 s on average |
| Time between snaps, clock running | about 35–40 s |

## 5. Kicking

All **(approx)**.

| Kick | Typical value |
|---|---|
| Punt gross average | about 47–49 yd |
| Punt net average | about 42–44 yd |
| Field goal % by distance | under 30 yd ≈ 98%; 30–39 ≈ 93%; 40–49 ≈ 83%; 50+ ≈ 70% (recent seasons, which have more long attempts) |
| Longest field goals | about 66 yd |
| Extra point (33 yd) | about 94–96% |
| Two-point conversion | about 45–50% |

## 6. League averages for calibrating the computer-vs-computer sim (M3/M4)

All **(approx)**, for one NFL team in one game, from recent seasons. Use them as targets, with wide
tolerances.

**Play volume:**

| Stat | Value |
|---|---|
| Plays from scrimmage | about 62–65 |
| Drives | about 11 |
| Points | about 21–23 |
| Touchdowns per drive | about 22–24% |
| Punts | about 4 |
| Field goal attempts | about 1.8 |

**Per play:**

| Stat | Value |
|---|---|
| Yards per play | about 5.3–5.5 |
| Pass share of plays | about 57–60% |
| Completion % | about 64–66% |
| Yards per pass attempt | about 6.9–7.2 |
| Sack rate | about 6–7% of dropbacks |
| Interception rate | about 2.2% of attempts |
| Rush yards per carry | about 4.3–4.4 |

**Down conversions:**

| Stat | Value |
|---|---|
| 3rd-down conversion | about 38–40% |
| 4th-down conversion | about 50–55% |

With short quarters (5 minutes), scale the play counts down. E-Football-Two's `chewClock.js` and memory
`football-two-fatigue.md` explain how it keeps a realistic number of snaps.

## Sources

- 2026 Combine 40-yard averages (WR 4.44, DB 4.44, OL 5.10):
  https://www.nfl.com/news/2026-nfl-combine-best-and-average-40-yard-dash-times-by-position ,
  https://www.nbcsports.com/nfl/profootballtalk/rumor-mill/news/nfl-scouting-combine-40-yard-dash-times-are-faster-than-ever-in-2026
- 2023 CB, OT and G averages: https://sportskeeda.com/nfl/what-average-40-yard-dash-time-nfl-position
- Top speeds (23.24 mph record; 2022, 36 players over 21 mph):
  https://www.foxsports.com/stories/nfl/who-10-fastest-players-nfl-next-gen-stats-era ,
  https://www.ncaa.com/news/trackfield-outdoor-men/article/2024-10-26/can-fastest-nfl-players-beat-ncaa-track-stars-heres-what-numbers-say
- Time to throw (2.86 s in 2025, range 2.55–3.30):
  https://www.pff.com/news/nfl-quarterbacks-are-holding-the-ball-longer-than-ever-the-trends-behind-time-to-throw/

## Height and weight by position (for the player builder)

Computed from the 2026 ESPN rosters of all 32 teams (the same data as D64): 2,400+ players.
Heights are in inches, weights in lb. p5–p95 is the range 90% of players fall in.

| Pos | n | Height p5 / median / p95 (min–max) | Weight p5 / median / p95 (min–max) |
|---|---|---|---|
| QB | 111 | 72 / 75 / 77 (70–78) | 205 / 219 / 236 (192–252) |
| RB | 176 | 68 / 71 / 73 (67–75) | 195 / 210 / 230 (185–252) |
| FB | 19 | 72 / 74 / 76 (72–76) | 234 / 250 / 296 (230–300) |
| WR | 321 | 68 / 73 / 76 (67–78) | 171 / 197 / 222 (155–235) |
| TE | 185 | 75 / 77 / 78 (74–80) | 236 / 250 / 264 (225–271) |
| OT | 197 | 76 / 78 / 80 (75–82) | 303 / 315 / 340 (287–380) |
| G | 165 | 75 / 77 / 79 (74–80) | 301 / 315 / 334 (280–380) |
| C | 82 | 74 / 76 / 78 (71–79) | 292 / 306 / 320 (290–325) |
| DE | 155 | 74 / 76 / 78 (73–80) | 243 / 265 / 301 (222–336) |
| DT | 229 | 73 / 75 / 78 (71–79) | 282 / 307 / 338 (269–373) |
| LB | 359 | 72 / 74 / 77 (70–79) | 224 / 238 / 266 (207–285) |
| CB | 281 | 69 / 72 / 74 (68–77) | 179 / 192 / 205 (170–215) |
| S | 197 | 70 / 72 / 75 (68–76) | 190 / 203 / 216 (180–232) |
| K | 38 | 69 / 72 / 76 (67–77) | 171 / 192 / 220 (156–245) |
| P | 38 | 71 / 74 / 77 (71–77) | 194 / 214 / 246 (190–265) |

**Size and athleticism** (for "height and weight cap the stats"):
- **Weight costs speed.** Combine 40 times get slower with weight. One fit for receivers is
  40 ≈ 4.13 − 0.0125·height(in) + 0.00485·weight(lb), so +10 lb ≈ +0.05 s. One paper reports a 0.83
  correlation between 40 time and weight.
- **Speed Score** = weight × 200 / (40 time)⁴ rewards being fast for your size. About 105 is the
  benchmark for a good back.
- **In the game:** a builder should trade size for speed and agility. Heavier means higher
  strength/blocking/run-power caps and lower speed/acceleration/agility caps. Taller means better
  catching radius (catch/jump) and a lower agility cap. The builder ranges are the p5–p95 above
  (min–max as hard limits).

Sources:
- [PFF: weight-adjusted 40 times](https://www.pff.com/fantasy-football-metrics-that-matter-learning-from-weight-adjusted-40-times/)
- [ESPN: Speed Score](https://www.espn.com/nfl/news/story?id=3337822)
- [Football Perspective: combine](https://footballperspective.com/tag/combine)
- [Emerging Investigators: 40 vs weight](https://emerginginvestigators.org/articles/24-208/pdf)
- [NFL.com: 2026 combine 40 times by position](https://www.nfl.com/news/2026-nfl-combine-best-and-average-40-yard-dash-times-by-position)
