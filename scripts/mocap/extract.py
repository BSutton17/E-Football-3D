# Track one dance video with MediaPipe Pose Landmarker: 33 landmarks a frame, in metres (world) and on the
# image (normalised to the whole frame, even when a crop is tracked).
# Usage: python extract.py VIDEO OUT.json MODEL.task [MAX_SECONDS] [CROP x,y,w,h in pixels]
# MODEL: pose_landmarker_heavy.task (see docs/research/DANCE-ANIMATION.md).
import sys, json, cv2, mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision

video, out, model = sys.argv[1], sys.argv[2], sys.argv[3]
max_s = float(sys.argv[4]) if len(sys.argv) > 4 and sys.argv[4] else 1e9
crop = [int(v) for v in sys.argv[5].split(',')] if len(sys.argv) > 5 else None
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
    r = lm.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(sub, cv2.COLOR_BGR2RGB)), int(i * 1000 / fps))
    if r.pose_world_landmarks:
        frames.append({'t': round(i / fps, 4),
                       'w': [[round(p.x, 4), round(p.y, 4), round(p.z, 4), round(p.visibility, 2)] for p in r.pose_world_landmarks[0]],
                       'n': [[round((cx + p.x * cw) / W, 4), round((cy + p.y * ch) / H, 4)] for p in r.pose_landmarks[0]]})
    else:
        frames.append({'t': round(i / fps, 4), 'w': None})
    i += 1
json.dump({'fps': fps, 'size': [W, H], 'frames': frames}, open(out, 'w'))
print(video, 'frames', i, 'found', sum(1 for f in frames if f['w']), 'fps', round(fps, 2), flush=True)
import os
os._exit(0)  # skip MediaPipe's noisy shutdown
