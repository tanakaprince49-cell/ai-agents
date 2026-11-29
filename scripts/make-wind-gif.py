"""Render the login screen's CoolBlueWindBackdrop as a looping animated GIF
for email headers (CSS animations are stripped by Gmail/Outlook — GIF is the
only reliable way to animate email)."""
import math
from PIL import Image, ImageDraw, ImageFilter

W, H = 600, 132
FRAMES = 24
BG = (246, 249, 254)  # #f6f9fe app canvas

def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def ribbon_layer(cx, cy, rw, rh, angle, color, alpha, blur):
    layer = Image.new("RGBA", (W * 2, H * 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x0, y0 = W - rw // 2, H - rh // 2
    d.ellipse([x0, y0, x0 + rw, y0 + rh], fill=color + (int(255 * alpha),))
    layer = layer.rotate(angle, resample=Image.BICUBIC, center=(W, H))
    layer = layer.filter(ImageFilter.GaussianBlur(blur))
    # shift layer so ribbon center lands at (cx, cy)
    dx, dy = int(cx - W), int(cy - H)
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    out.alpha_composite(layer, (dx, dy))
    return out

frames = []
for f in range(FRAMES):
    t = 2 * math.pi * f / FRAMES
    img = Image.new("RGBA", (W, H), BG + (255,))

    # ambient azure glow, slow pulse (like the login hero)
    glow_alpha = 0.42 + 0.16 * math.sin(t)
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([W * 0.18, -H * 0.7, W * 0.82, H * 1.7],
               fill=lerp((191, 219, 254), (224, 242, 254), 0.5) + (int(255 * glow_alpha),))
    glow = glow.filter(ImageFilter.GaussianBlur(30))
    img.alpha_composite(glow)

    # three sweeping wind ribbons, mirrored drift like the login screen
    ribbons = [
        # (y-base, width-fraction, height, angle, color, speed, phase, alpha-peak, blur)
        (0.30, 1.45, 52, -6, (96, 165, 250), 1.0, 0.0, 0.46, 16),   # blue-400
        (0.55, 1.55, 62, -3, (56, 189, 248), -0.85, 2.1, 0.40, 20), # sky-400
        (0.78, 1.40, 48, -8, (103, 232, 249), 1.15, 4.2, 0.46, 14), # cyan-300
    ]
    for yb, wf, rh, ang, col, spd, ph, al, blur in ribbons:
        cx = W / 2 + math.sin(t * spd + ph) * W * 0.16
        cy = H * yb + math.sin(t * spd * 1.3 + ph * 1.7) * H * 0.10
        alpha = al * (0.55 + 0.45 * math.sin(t * spd + ph + math.pi / 3))
        img.alpha_composite(ribbon_layer(cx, cy, int(W * wf), rh, ang, col, max(alpha, 0.05), blur))

    frames.append(img.convert("RGB"))

# One shared palette built from several sample frames — per-frame adaptive
# palettes corrupt colors when frames are stitched into one GIF.
sample = Image.new("RGB", (W, H * 3))
for i, idx in enumerate([0, FRAMES // 2, FRAMES - 1]):
    sample.paste(frames[idx], (0, i * H))
palette = sample.quantize(colors=64, method=Image.MEDIANCUT)
frames_p = [f.quantize(palette=palette, dither=Image.NONE) for f in frames]

out = "/home/user/ai-agents/public/images/email-wind.gif"
frames_p[0].save(out, save_all=True, append_images=frames_p[1:], duration=95,
                 loop=0, optimize=True, disposal=1)
import os
print(f"saved {out} — {os.path.getsize(out) / 1024:.0f} KB, {FRAMES} frames")
