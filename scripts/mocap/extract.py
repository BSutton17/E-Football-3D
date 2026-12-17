# Track one dance video with MediaPipe Pose Landmarker: 33 landmarks a frame, in metres (world) and on the
# image (normalised to the whole frame, even when a crop is tracked).
# Usage: python extract.py VIDEO OUT.json MODEL.task [MAX_SECONDS] [CROP x,y,w,h in pixels] [ROT 0|90|180|270]
# ROT turns the picture clockwise before tracking (the tracker is trained on upright people: a handstand
# or a body lying flat tracks better turned); the landmarks are turned back, so every run is comparable.
# merge.py picks the best-tracked turn frame by frame.
# MODEL: pose_landmarker_heavy.task (see docs/research/DANCE-ANIMATION.md).
import sys, json, cv2, mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

video, out, model = sys.argv[1], sys.argv[2], sys.argv[3]
max_s = float(sys.argv[4]) if len(sys.argv) > 4 and sys.argv[4] else 1e9
crop = [int(v) for v in sys.argv[5].split(',')] if len(sys.argv) > 5 and sys.argv[5] else None
rot = int(sys.argv[6]) if len(sys.argv) > 6 else 0
ROT = {90: cv2.ROTATE_90_CLOCKWISE, 180: cv2.ROTATE_180, 270: cv2.ROTATE_90_COUNTERCLOCKWISE}


def back_n(u, v):
    # A point on the turned picture (normalised) back onto the upright one.
    if rot == 90: return v, 1 - u
    if rot == 180: return 1 - u, 1 - v
    if rot == 270: return 1 - v, u
    return u, v


def back_w(x, y):
    # A world vector (x right, y down, in the picture's plane) turned back.
    if rot == 90: return y, -x
    if rot == 180: return -x, -y
    if rot == 270: return -y, x
    return x, y
opts = vision.PoseLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=model),
                                    running_mode=vision.RunningMode.VIDEO, num_poses=1,
                                    min_pose_detection_confidence=0.3, min_tracking_confidence=0.3)
lm = vision.PoseLandmarker.create_from_options(opts)
cap = cv2.VideoCapture(video)
fps = cap.get(cv2.CAP_PROP_FPS)
W, H = int(cap.get(3)), int(cap.get(4))
frames = []
i = 0
while i / fps < max_s:
    ok, img = cap.read()
    if not ok:
        break
    cx, cy, cw, ch = crop or (0, 0, W, H)
    sub = img[cy:cy + ch, cx:cx + cw]
    if crop:
        # Small figures track better bigger.
        k = max(1.0, 640 / max(cw, ch))
        sub = cv2.resize(sub, (int(cw * k), int(ch * k)))
    if rot:
        sub = cv2.rotate(sub, ROT[rot])
    r = lm.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(sub, cv2.COLOR_BGR2RGB)), int(i * 1000 / fps))
    if r.pose_world_landmarks:
        wl = [(*back_w(p.x, p.y), p.z, p.visibility) for p in r.pose_world_landmarks[0]]
        nl = [back_n(p.x, p.y) for p in r.pose_landmarks[0]]
        frames.append({'t': round(i / fps, 4),
                       'w': [[round(x, 4), round(y, 4), round(z, 4), round(vis, 2)] for x, y, z, vis in wl],
                       'n': [[round((cx + u * cw) / W, 4), round((cy + v * ch) / H, 4)] for u, v in nl]})
    else:
        frames.append({'t': round(i / fps, 4), 'w': None})
    i += 1
json.dump({'fps': fps, 'size': [W, H], 'frames': frames}, open(out, 'w'))
print(video, 'frames', i, 'found', sum(1 for f in frames if f['w']), 'fps', round(fps, 2), flush=True)
import os
os._exit(0)  # skip MediaPipe's noisy shutdown
