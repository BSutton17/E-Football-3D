# Getting the dances into the game: research (2026-12-17)

**Why this exists.** The hand-made dances (D127, keyframes authored by eye from the videos) don't look
like the originals. This note compares other ways to get real dance motion onto our players, and records
a test of the most promising one.

## The options

| Way | Looks like the original? | Cost / accounts | Fits the rules? |
|---|---|---|---|
| **1. Track the motion out of our own videos** (MediaPipe Pose, offline) | Yes: it *is* the original motion, frame by frame | Free, no account (Apache 2.0; the model file downloads from Google's storage) | Yes |
| 2. Free mocap libraries (CMU, AIST++, Bandai Namco) | Real dancing, but **not these dances** | Free. AIST++ is CC BY 4.0; Bandai Namco's is non-commercial | Yes, but the wrong dances |
| 3. Web video-to-mocap services (DeepMotion, Rokoko Video, Move.ai, Plask) | Good | Need an account; free tiers are limited | Not for me: CLAUDE.md says no sign-ups. You could use them yourself |
| 4. Mixamo (Adobe) dance clips | Real mocap, but generic dances | Needs an Adobe account | Same as 3 |
| 5. Desktop video-to-mocap apps (RGB Mocap; video2bvh; mocap-ts) | Good to OK | Free. RGB Mocap needs an NVIDIA GPU and about 32 GB; most of its models are non-commercial | Possible, but heavy |
| 6. Ripping Fortnite's own animation files | Exact | — | **No.** They are Epic's copyrighted assets |
| 7. Keep hand-keying (what D127 did) | No: we tried | Free | Yes |

## The test: MediaPipe Pose Landmarker on our videos

- **Set-up:**
  - `pip install mediapipe opencv-python-headless`.
  - The model is `pose_landmarker_heavy.task`, from storage.googleapis.com/mediapipe-models/.
  - On Linux it also needed `libegl1`.
  - Runs on the CPU; no GPU needed.
- **Output:** 33 body landmarks a frame: shoulders, elbows, wrists, hips, knees, ankles, heels, toes and
  the face. It gives them in metres (3D, hips at the origin) and on the image.
- **Results:**
  - **Floss:** 450 of 450 frames tracked. **Griddy:** 292 of 292.
  - The drawn skeleton sits on the dancer in every check frame, and the 3D pose from the side is
    believable: arms swinging in front of and behind the body.
  - **The Worm:** 344 of 461 frames. It loses the dancer on the ground and while upside down, and that
    video shows the character small in a menu screen. Cropping to the dancer and filling the gaps should
    help. Expect the floor moves (the Worm, Stay Afloat's flip) to need the most clean-up.
- Scripts: `scripts/mocap/extract.py` and `scripts/mocap/sheet.py`.

## How it would go into the game (proposed)

The D127 skeleton already takes exactly what tracking gives: where the hands and feet are, and how the
hips, chest and head are turned. So only the hand-made keyframes get replaced; the engine stays.

1. **Track** each video, cropped to the dancer.
2. **Clean up:**
   - fill short gaps;
   - smooth the jitter;
   - pin a foot to the grass while it's still (no sliding);
   - put the hips at the right height from the lowest foot.
3. **Retarget:**
   - the pelvis turn from the two hips, the chest from the shoulders, the head from the nose and ears;
   - wrists into the chest's frame and ankles into the body's frame, scaled from the dancer's arm and
     leg lengths to our player's;
   - which way the elbows and knees point, from the elbow and knee landmarks.
4. **Bake** each dance as a frame track at 30 fps, about 15 KB a dance, with a loop point picked where
   the start and end poses match. It plays back through the same springs, ground contact and walking
   legs.
5. **Check** each one side by side with its video in the dance studio.

**Limits:**
- One camera can mix up depth (is the hand in front of the body or behind it?). Clean-up and a check
  against the video catch most of this.
- Fingers aren't used (our players have mitts), so the L and the goggles come from the wrist and elbow.

## What was built (D128)

All 18 videos were tracked with MediaPipe Pose Landmarker (heavy) and baked into skeleton tracks.

| Dance | frames found | notes |
|---|---|---|
| Best Mates | 391/400 | |
| Billy Bounce | 704/704 | |
| Floss | 450/450 | |
| Fresh | 439/439 | |
| Griddy | 292/292 | |
| Groove Jam | 1200/1200 | |
| Hit It | 799/809 | |
| Jabba Switchway | 410/411 | |
| Orange Justice | 1100/1102 | |
| Out West | 834/834 | |
| Savage | 359/360 | two dancers side by side: cropped to the left one |
| Scenario | 780/782 | |
| Smeeze | 927/928 | |
| Smooth Moves | 286/286 | |
| Stay Afloat | 655/670 | |
| Take the L | 450/450 | |
| Twist | 446/446 | |
| The Worm | 355/461 | cropped; upside-down frames are noisier |

The pipeline:

1. `scripts/mocap/extract.py VIDEO OUT.json MODEL [MAX_S] [CROP]` writes 33 world landmarks and 33 image
   landmarks per frame.
2. `scripts/mocap/cuts.json` picks each dance's start and length (8–9 s).
3. `npx tsx scripts/mocap/bake.ts TRACKDIR` retargets the landmarks onto our skeleton's 47 channels at
   30 fps. It writes `client/src/render/danceTracks.ts`, which loads lazily as its own chunk (547 kB,
   327 kB gzipped).
4. `scripts/mocap/compare.py` makes side-by-side sheets (video above, game below), which is how each
   dance was checked.

The retargeting:

- **Limbs.** Hands and feet are taken relative to the shoulder and hip and scaled to our limb lengths.
- **Elbows and knees.** They follow the tracked joints through pole vectors.
- **Trunk.** A known MediaPipe forward bias in the trunk is removed (0.14 rad).
- **Hands near the face.** They are re-aimed relative to the head, so goggles land on the helmet.
- **Height and drift.** Height comes from the lowest point of the body, so the Worm lies on the grass.
  Sideways drift comes from the image.
- **Feet.** Planted feet are locked.
- **Looping.** The end crossfades into the start over 0.4 s.
- **Smoothing.** Tracked dances use stiffer springs, so the motion isn't blurred.

The hand-keyed D127 clips remain as the fallback while the chunk loads.

## Fixes after the first look (D131)

**The Worm (and other upside-down moves)** need more than one pass:

1. Track the video upright and turned 90/180/270° (`extract.py ... CROP ROT`).
2. Merge the runs with `python scripts/mocap/merge.py OUT.json IN0 IN90 IN180 IN270`. It keeps the best
   turn per frame along the smoothest path, and undoes left/right swaps and depth flips.
3. Point `cuts.json` at the merged file. A per-dance `"sigma"` sets extra smoothing.

**In the skeleton:**
- The pelvis is a quaternion in tracked dances, so there's no gimbal lock when lying flat.
- The head and chest turns are re-centred, damped and capped, because the tracker's depth for ears and
  shoulders is unreliable.
- Hands are kept outside our torso.

## Limbs hidden behind the body (D132)

One camera can't see an arm behind the back; the tracker marks it with low visibility and guesses. The
bake now:
- re-places low-visibility points (relative to their parent joint) from the nearby frames where they
  were seen;
- puts hidden points that sit inside the torso's outline in the picture behind the torso;
- mends frames read as their own mirror image: the hips and trunk say one facing while the toes and nose
  say the other, so the bake flips the depth or swaps left and right.

## Sources

- MediaPipe Pose Landmarker (web): https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker/web_js
- RGB Mocap, free video-to-mocap app: https://www.actionvfx.com/blog/rgb-mocap-free-ai-motion-capture
- mocap-ts, video to BVH in TypeScript: https://github.com/ellyseum/mocap_ts
- video2bvh: https://github.com/ScoutZhang/video2bvh
- MotionLab: https://github.com/Aboodtt404/MotionLab
- AIST++ dance dataset: https://google.github.io/aistplusplus_dataset/factsfigures.html
- CMU mocap in BVH: https://github.com/sfd158/cmu-mocap
- MediaPipe recordings driving a three.js rig (and kalidokit): https://discourse.threejs.org/t/how-can-i-animate-a-character-arm-hand-rig-from-recorded-mediapipe-landmark-data/92216
