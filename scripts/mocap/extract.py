# Track one dance video with MediaPipe Pose Landmarker: 33 landmarks a frame, in metres (world) and on the image.
# Usage: python extract.py VIDEO OUT.json MODEL.task   (MODEL: pose_landmarker_heavy.task, see docs/research/DANCE-ANIMATION.md)
import sys, json, cv2, mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision
video, out, model = sys.argv[1], sys.argv[2], sys.argv[3]
opts = vision.PoseLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=model), running_mode=vision.RunningMode.VIDEO, num_poses=1)
lm = vision.PoseLandmarker.create_from_options(opts)
cap = cv2.VideoCapture(video); fps = cap.get(cv2.CAP_PROP_FPS); frames = []; i = 0
while True:
    ok, img = cap.read()
    if not ok: break
    r = lm.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(img, cv2.COLOR_BGR2RGB)), int(i * 1000 / fps))
    if r.pose_world_landmarks:
        frames.append({'t': i / fps, 'w': [[round(p.x,4), round(p.y,4), round(p.z,4), round(p.visibility,2)] for p in r.pose_world_landmarks[0]],
                       'n': [[round(p.x,4), round(p.y,4)] for p in r.pose_landmarks[0]]})
    else: frames.append({'t': i / fps, 'w': None})
    i += 1
json.dump({'fps': fps, 'size': [img.shape[1] if False else int(cap.get(3)), int(cap.get(4))], 'frames': frames}, open(out, 'w'))
print(video, 'frames', i, 'found', sum(1 for f in frames if f['w']), 'fps', fps)
