# A check sheet: 8 frames of the video with the tracked skeleton drawn on, beside its 3D pose from the front and side.
# Usage: python sheet.py VIDEO TRACK.json OUT.jpg
import sys, json, cv2, numpy as np
video, js, out = sys.argv[1], sys.argv[2], sys.argv[3]
d = json.load(open(js)); F = d['frames']
B = [(11,12),(11,13),(13,15),(12,14),(14,16),(11,23),(12,24),(23,24),(23,25),(25,27),(24,26),(26,28),(27,31),(28,32),(0,11),(0,12)]
cap = cv2.VideoCapture(video); imgs = []
pick = [int(x) for x in np.linspace(30, len(F) - 30, 8)]
i = 0
while True:
    ok, img = cap.read()
    if not ok: break
    if i in pick: imgs.append((i, img))
    i += 1
tiles = []
for i, img in imgs:
    f = F[i]; h, w = img.shape[:2]
    a = img.copy()
    if f['w']:
        n = f['n']
        for p, q in B:
            cv2.line(a, (int(n[p][0]*w), int(n[p][1]*h)), (int(n[q][0]*w), int(n[q][1]*h)), (0,255,255), 3)
    # world: front (x,y) and side (z,y), 1 m = 200 px
    for view in (0, 2):
        c = np.full((h, 260, 3), 30, np.uint8)
        if f['w']:
            W = f['w']
            P = lambda k: (int(130 + W[k][view] * 200 * (1 if view == 0 else 1)), int(h * 0.45 + W[k][1] * 200))
            for p, q in B:
                col = (0,200,255) if p % 2 else (255,120,0)
                cv2.line(c, P(p), P(q), col, 3)
        cv2.putText(c, 'front' if view == 0 else 'side', (8, 24), 0, 0.7, (255,255,255), 2)
        a = np.hstack([a, c])
    tiles.append(cv2.resize(a, (a.shape[1]//2, a.shape[0]//2)))
rows = [np.hstack(tiles[k:k+4]) for k in (0, 4)]
cv2.imwrite(out, np.vstack(rows))
