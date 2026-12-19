"""Draws the app icons (icons/*.png): a gold ring and laurel around a stylised globe on dark green.
Run:  python3 tools/make-icons.py   (needs Pillow)"""
from PIL import Image, ImageDraw
import math, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'icons')
def draw(size, maskable=False):
    S = 4 * size; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    pad = 0 if maskable else S * 0.06
    r = S / 2 - pad
    cx = cy = S / 2
    if maskable: d.rectangle([0, 0, S, S], fill=(20, 38, 32, 255))
    else: d.rounded_rectangle([pad, pad, S - pad, S - pad], radius=S * 0.2, fill=(20, 38, 32, 255))
    k = 0.62 if maskable else 0.78           # keep the art inside the maskable safe zone
    R = r * k
    # globe
    d.ellipse([cx - R * 0.62, cy - R * 0.62, cx + R * 0.62, cy + R * 0.62], fill=(38, 92, 120, 255))
    for blob in [(-0.25, -0.15, 0.28, 0.22), (0.2, 0.18, 0.22, 0.17), (0.18, -0.3, 0.14, 0.1), (-0.15, 0.3, 0.12, 0.09)]:
        bx, by, bw, bh = blob
        d.ellipse([cx + (bx - bw) * R, cy + (by - bh) * R, cx + (bx + bw) * R, cy + (by + bh) * R], fill=(108, 150, 72, 255))
    w = max(2, int(S * 0.012))
    d.ellipse([cx - R * 0.62, cy - R * 0.62, cx + R * 0.62, cy + R * 0.62], outline=(226, 192, 96, 255), width=w)
    d.arc([cx - R * 0.62, cy - R * 0.25, cx + R * 0.62, cy + R * 0.25], 0, 360, fill=(226, 192, 96, 150), width=max(1, w // 2))
    d.line([cx, cy - R * 0.62, cx, cy + R * 0.62], fill=(226, 192, 96, 150), width=max(1, w // 2))
    # laurel: leaves along two arcs
    for side in (-1, 1):
        for i in range(9):
            a = math.radians(110 + i * 17) if side < 0 else math.radians(70 - i * 17)
            px, py = cx + math.cos(a) * R * 0.86, cy + math.sin(a) * R * 0.86
            ang = a + side * (math.pi / 2 - 0.55)
            L, Wd = R * 0.21, R * 0.085
            pts = []
            for t in range(13):
                u = t / 12 * 2 * math.pi
                lx, ly = math.cos(u) * L / 2, math.sin(u) * Wd / 2
                pts.append((px + lx * math.cos(ang) - ly * math.sin(ang), py + lx * math.sin(ang) + ly * math.cos(ang)))
            d.polygon(pts, fill=(214, 176, 74, 255))
    # crown of three points at the top
    tw = R * 0.32; ty = cy - R * 0.98
    d.polygon([(cx - tw, ty + R * 0.2), (cx - tw, ty + R * 0.02), (cx - tw * 0.5, ty + R * 0.11), (cx, ty - R * 0.04), (cx + tw * 0.5, ty + R * 0.11), (cx + tw, ty + R * 0.02), (cx + tw, ty + R * 0.2)], fill=(240, 204, 102, 255))
    return im.resize((size, size), Image.LANCZOS)
os.makedirs(OUT, exist_ok=True)
draw(192).save(os.path.join(OUT, 'icon-192.png'))
draw(512).save(os.path.join(OUT, 'icon-512.png'))
draw(512, True).save(os.path.join(OUT, 'icon-maskable-512.png'))
draw(64).save(os.path.join(OUT, 'favicon-64.png'))
print('icons written')
