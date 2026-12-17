# Side by side: the video (top) and the game's dancer (bottom) at the same eight moments.
# Usage: python compare.py SHOTS_DIR OUT.jpg ID FILE START [T0 STEP]   (FILE, START from cuts.json)
import sys, subprocess, os, re
from PIL import Image
shots, out, did, name, start = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], float(sys.argv[5])
t0, step = (float(sys.argv[6]), float(sys.argv[7])) if len(sys.argv) > 7 else (0.3, 0.9)
video = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'Dances', re.sub(r'_(crop|rot)$', '', name).replace('_', ' ') + '.mp4')
cols = []
for k in range(8):
    t = start + t0 + k * step
    tmp = f'/tmp/_cmp_{os.getpid()}_{k}.png'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(t), '-i', video, '-frames:v', '1', tmp], check=True)
    v = Image.open(tmp)
    g = Image.open(f'{shots}/{did:02d}-{k}.png')
    h = 260
    v = v.resize((int(v.width * h / v.height), h))
    g = g.resize((int(g.width * h / g.height), h))
    w = max(v.width, g.width)
    c = Image.new('RGB', (w, h * 2), (20, 20, 20))
    c.paste(v, ((w - v.width) // 2, 0))
    c.paste(g, ((w - g.width) // 2, h))
    cols.append(c)
    os.remove(tmp)
sheet = Image.new('RGB', (sum(c.width for c in cols), cols[0].height))
x = 0
for c in cols:
    sheet.paste(c, (x, 0))
    x += c.width
sheet.save(out)
