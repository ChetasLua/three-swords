"""Every frame of a video on numbered contact sheets, for looking at the film one frame at a time.

python3 tools/every.py film.mp4 out_prefix [--cols 5] [--rows 6] [--width 384] [--first 0] [--last 695]
Needs numpy, opencv-python and ffmpeg.
"""
import argparse
import os
import subprocess

import cv2
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument('video')
ap.add_argument('out')
ap.add_argument('--cols', type=int, default=5)
ap.add_argument('--rows', type=int, default=6)
ap.add_argument('--width', type=int, default=384)
ap.add_argument('--first', type=int, default=0)
ap.add_argument('--last', type=int, default=10**9)
a = ap.parse_args()

w, h = a.width, round(a.width * 9 / 16)
raw = subprocess.run(
    [os.environ.get('FFMPEG', 'ffmpeg'), '-nostdin', '-v', 'error', '-i', a.video, '-vf', f'scale={w}:{h}:flags=area',
     '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'],
    capture_output=True, check=True).stdout
frames = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)
picked = [i for i in range(len(frames)) if a.first <= i <= a.last]
per = a.cols * a.rows
for s in range(0, len(picked), per):
    tiles = []
    for i in picked[s:s + per]:
        tile = frames[i].copy()
        for colour, weight in (((0, 0, 0), 3), ((255, 255, 255), 1)):
            cv2.putText(tile, f'{i}  {i / 24:.2f}', (5, 14), 0, .42, colour, weight)
        tiles.append(tile)
    tiles += [np.zeros((h, w, 3), np.uint8)] * (per - len(tiles))
    rows = [np.hstack(tiles[r:r + a.cols]) for r in range(0, per, a.cols)]
    cv2.imwrite(f'{a.out}_{picked[s]:03d}.jpg', np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 88])
print(len(picked), 'frames')
