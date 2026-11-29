"""Render the login screen's CoolBlueWindBackdrop as a looping animated GIF
used as the FULL-PAGE background of outbound emails (CSS animations are
stripped by Gmail/Outlook — a GIF background is the reliable way to animate
email; Outlook shows its static first frame). Edges fade to the #f6f9fe
canvas so cover-cropping/tiling seams are invisible."""
import math, os
from PIL import Image, ImageDraw, ImageFilter

W, H = 360, 470
FRAMES = 18
BG = (246, 249, 254)  # #f6f9fe app canvas

def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

# vertical + horizontal edge fade so the image melts into the canvas color
edge = Image.new("L", (W, H), 255)
ed = ImageDraw.Draw(edge)
fade = 150
for i in range(fade):
    v = int(255 * (i / fade) ** 0.8)
    ed.rectangle([0, i, W, i + 1], fill=v)                 # top
    ed.rectangle([0, H - i - 1, W, H - i], fill=v)         # bottom
edge_h = Image.new("L", (W, H), 255)
ehd = ImageDraw.Draw(edge_h)
for i in range(90):
    v = int(255 * (i / 90) ** 0.7)
    ehd.rectangle([i, 0, i + 1, H], fill=v)                # left
    ehd.rectangle([W - i - 1, 0, W - i, H], fill=v)        # right
from PIL import ImageChops
EDGE_MASK = ImageChops.multiply(edge, edge_h)

def ribbon_layer(cx, cy, rw, rh, angle, color, alpha, blur):
    layer = Image.new("RGBA", (W * 2, H * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x0, y0 = W - rw // 2, H - rh // 2
    d.ellipse([x0, y0, x0 + rw, y0 + rh], fill=color + (int(255 * alpha),))
    layer = layer.rotate(angle, resample=Image.BICUBIC, center=(W, H))
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    dx, dy = int(cx - W), int(cy - H)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    out.alpha_composite(layer, (dx, dy))
    return out

frames = []
for f in range(FRAMES):
    t = 2 * math.pi * f / FRAMES
    img = Image.new("RGBA", (W, H), BG + (255,))

    glow_alpha = 0.40 + 0.15 * math.sin(t)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W * 0.16, -H * 0.35, W * 0.84, H * 1.1],
               fill=lerp((191, 219, 254), (224, 242, 254), 0.5) + (int(255 * glow_alpha),))
    glow = glow.filter(ImageFilter.GaussianBlur(42))
    img.alpha_composite(glow)

    ribbons = [
        (0.22, 1.45, 90, -6, (96, 165, 250), 1.0, 0.0, 0.44, 26),
        (0.48, 1.60, 110, -3, (56, 189, 248), -0.85, 2.1, 0.38, 32),
        (0.74, 1.40, 84, -8, (103, 232, 249), 1.15, 4.2, 0.44, 22),
    ]
    wind = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for yb, wf, rh, ang, col, spd, ph, al, blur in ribbons:
        cx = W / 2 + math.sin(t * spd + ph) * W * 0.15
        cy = H * yb + math.sin(t * spd * 1.3 + ph * 1.7) * H * 0.05
        alpha = al * (0.55 + 0.45 * math.sin(t * spd + ph + math.pi / 3))
        wind.alpha_composite(ribbon_layer(cx, cy, int(W * wf), rh, ang, col, max(alpha, 0.05), blur))

    # apply the edge fade to the wind layer only
    a = wind.getchannel("A")
    wind.putalpha(ImageChops.multiply(a, EDGE_MASK))
    img.alpha_composite(wind)
    frames.append(img.convert("RGB"))

sample = Image.new("RGB", (W, H * 3))
for i, idx in enumerate([0, FRAMES // 2, FRAMES - 1]):
    sample.paste(frames[idx], (0, i * H))
palette = sample.quantize(colors=48, method=Image.MEDIANCUT)
frames_p = [f.quantize(palette=palette, dither=Image.NONE) for f in frames]

out = "/home/user/ai-agents/public/images/email-wind.gif"
frames_p[0].save(out, save_all=True, append_images=frames_p[1:], duration=110,
                 loop=0, optimize=True, disposal=1)
frames[0].save("/home/user/ai-agents/public/images/email-wind-static.png", optimize=True)
print(f"saved {out} — {os.path.getsize(out) / 1024:.0f} KB, {FRAMES} frames, {W}x{H}")
