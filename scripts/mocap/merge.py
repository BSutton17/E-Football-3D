# Merge tracks of one video made with the picture turned (extract.py ROT): frame by frame, keep the turn
# the tracker saw best (its visibility on the limbs), with a penalty for jumping away from the last frame
# kept, so the choice doesn't flicker between turns that disagree.
# Usage: python merge.py OUT.json IN0.json IN90.json IN180.json IN270.json   (missing turns may be skipped)
import sys, json, math
out, ins = sys.argv[1], sys.argv[2:]
runs = [json.load(open(p)) for p in ins]
KEY = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
JUMP = 3.0  # visibility lost per metre of jump


def vis(f):
    return sum(f['w'][j][3] for j in KEY) / len(KEY) if f['w'] else -1


def dist(a, b):
    return sum(math.dist(a['w'][j][:3], b['w'][j][:3]) for j in KEY) / len(KEY)


# Check: where the upright run and a turned one both see him clearly, they should agree.
for r, run in enumerate(runs[1:], 1):
    d = [dist(a, b) for a, b in zip(runs[0]['frames'], run['frames']) if vis(a) > 0.8 and vis(b) > 0.8]
    print(ins[r], 'agree on', len(d), 'frames, mean gap', round(sum(d) / max(1, len(d)), 3), 'm')
n = min(len(r['frames']) for r in runs)
# The best path through the turns over the whole video (Viterbi): every frame's visibility, less JUMP
# for every metre the pose jumps from the frame before. A frame no turn tracked is skipped over.
cand = [[(r, run['frames'][i]) for r, run in enumerate(runs) if run['frames'][i]['w']] for i in range(n)]
score, back, prev = [], [], None
for i in range(n):
    if not cand[i]:
        score.append(None)
        back.append(None)
        continue
    sc, bk = [], []
    for _, f in cand[i]:
        if prev is None:
            sc.append(vis(f))
            bk.append(-1)
            continue
        pi, ps = prev
        opts = [ps[k] - JUMP * dist(g, f) for k, (_, g) in enumerate(cand[pi])]
        k = max(range(len(opts)), key=lambda k: opts[k])
        sc.append(opts[k] + vis(f))
        bk.append(k)
    score.append(sc)
    back.append(bk)
    prev = (i, sc)
chosen = [None] * n
last = [i for i in range(n) if cand[i]][-1]
k = max(range(len(score[last])), key=lambda k: score[last][k])
i = last
while i is not None and i >= 0:
    chosen[i] = k
    k = back[i][k]
    j = i - 1
    while j >= 0 and not cand[j]:
        j -= 1
    i = j if k >= 0 else None
frames, pick = [], [0] * len(runs)
for i in range(n):
    if chosen[i] is None:
        frames.append({'t': runs[0]['frames'][i]['t'], 'w': None})
        continue
    r, f = cand[i][chosen[i]]
    frames.append(f)
    pick[r] += 1
# Upside down the tracker often swaps his left and right: swap back where that sits nearer the frame before.
UPPER = [(1, 4), (2, 5), (3, 6), (7, 8), (9, 10), (11, 12), (13, 14), (15, 16), (17, 18), (19, 20), (21, 22)]
LOWER = [(23, 24), (25, 26), (27, 28), (29, 30), (31, 32)]


def swapped(f, pairs):
    g = {'t': f['t'], 'w': [p[:] for p in f['w']], 'n': [p[:] for p in f['n']]}
    for a, b in pairs:
        g['w'][a], g['w'][b] = f['w'][b], f['w'][a]
        g['n'][a], g['n'][b] = f['n'][b], f['n'][a]
    return g


def zflip(f):
    # The picture can't tell a body from its mirror image in depth (facing the camera or turned away):
    # the tracker's depth sometimes flips from one frame to the next.
    return {'t': f['t'], 'w': [[p[0], p[1], -p[2], p[3]] for p in f['w']], 'n': f['n']}


# (The upper and the lower body swap on their own: the tracker can mix up the legs and not the arms.)
prevf, swaps = None, 0
for i, f in enumerate(frames):
    if not f['w']:
        continue
    if prevf:
        opts = [f, swapped(f, UPPER), swapped(f, LOWER), swapped(f, UPPER + LOWER)]
        opts += [zflip(g) for g in opts]
        best = min(opts, key=lambda g: dist(g, prevf))
        if best is not f and dist(best, prevf) < dist(f, prevf) * 0.7:
            frames[i] = f = best
            swaps += 1
    prevf = f
print('left/right swaps and depth flips undone', swaps)
json.dump({'fps': runs[0]['fps'], 'size': runs[0]['size'], 'frames': frames}, open(out, 'w'))
print('kept per turn', dict(zip(ins, pick)), 'of', n)
