#!/usr/bin/env python3
"""Generate original, geometric 256x256 sRGB PNG icons for Soundwave extensions.

All icons use original abstract geometry with no third-party trademarks,
no rounded-corner masks, and no drop shadows (per soundwave.media.v1 §3.4).
"""
import argparse
import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Map directory name -> (extension_id, motif, (dark_bg, accent, highlight))
EXTENSIONS = {
    "subsonic": (
        "org.soundwave.ext.subsonic",
        "orbital",
        ((15, 33, 52), (56, 206, 192), (236, 248, 246)),
    ),
    "jellyfin": (
        "org.soundwave.ext.jellyfin",
        "prism",
        ((28, 26, 64), (154, 125, 245), (244, 240, 255)),
    ),
    "ytmusic": (
        "org.soundwave.ext.ytmusic",
        "equalizer_rings",
        ((38, 16, 24), (240, 84, 79), (255, 232, 214)),
    ),
    "plex": (
        "org.soundwave.ext.plex",
        "facets",
        ((26, 28, 36), (242, 184, 64), (255, 246, 224)),
    ),
    "spotify": (
        "org.soundwave.ext.spotify",
        "harmonics",
        ((14, 34, 28), (52, 211, 132), (232, 252, 242)),
    ),
}


def chunk(kind: bytes, data: bytes) -> bytes:
    body = kind + data
    return (
        struct.pack(">I", len(data))
        + body
        + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)
    )


def blend(a, b, t: float):
    t = max(0.0, min(1.0, t))
    return tuple(round(a[i] * (1.0 - t) + b[i] * t) for i in range(3))


def pixel_color(motif: str, x: int, y: int, colors):
    dark, accent, light = colors
    dx, dy = x - 128.0, y - 128.0
    radius = math.hypot(dx, dy)
    # Subtle radial background gradient (full square bleed, no rounded mask)
    bg_mix = max(0.0, 1.0 - radius / 190.0) * 0.28
    color = blend(dark, accent, bg_mix)

    if motif == "orbital":
        if radius <= 104:
            color = blend(dark, accent, 0.36)
        if 46 <= radius <= 53 or 76 <= radius <= 82:
            color = accent
        if abs(dx) <= 8 and abs(dy) <= 64:
            color = light
        if abs(dy) <= 8 and abs(dx) <= 64:
            color = light
        if (dx + 32) ** 2 + (dy + 32) ** 2 <= 12 ** 2:
            color = accent
        if (dx - 32) ** 2 + (dy - 32) ** 2 <= 12 ** 2:
            color = accent

    elif motif == "prism":
        # Concentric rotated diamonds with inner harmonic node
        manhattan = abs(dx) + abs(dy)
        if manhattan <= 104:
            color = blend(dark, accent, 0.32)
        if 76 <= manhattan <= 86 or 44 <= manhattan <= 53:
            color = accent
        if manhattan <= 24:
            color = light
        if abs(dx) <= 7 and 24 < abs(dy) <= 72:
            color = blend(accent, light, 0.55)

    elif motif == "equalizer_rings":
        # Concentric acoustic rings with five symmetric frequency bars
        if 82 <= radius <= 92:
            color = accent
        elif 62 <= radius <= 68:
            color = blend(dark, accent, 0.65)
        bar_heights = (-54, -27, 0, 27, 54)
        half_heights = (26, 44, 58, 44, 26)
        for bx, bh in zip(bar_heights, half_heights):
            if abs(dx - bx) <= 8 and abs(dy) <= bh:
                color = light if bx == 0 else blend(accent, light, 0.72)

    elif motif == "facets":
        # Abstract nested geometric chevrons / stacked bars
        if radius <= 106:
            color = blend(dark, accent, 0.26)
        for offset, width, tone in ((-34, 48, accent), (0, 64, light), (34, 48, accent)):
            if abs(dy - offset) <= 10 and abs(dx) <= width:
                color = tone
        if abs(dx) <= 10 and abs(dy) <= 68:
            color = light
        if 88 <= radius <= 95:
            color = accent

    elif motif == "harmonics":
        # Abstract concentric wave arcs and central resonance bar
        if radius <= 104:
            color = blend(dark, accent, 0.28)
        for ring_r, thick, col in ((84, 7, accent), (58, 7, blend(accent, light, 0.45)), (32, 7, light)):
            if abs(radius - ring_r) <= thick and abs(dy) <= ring_r * 0.75:
                color = col
        if radius <= 13:
            color = light

    return color


def render_png(motif: str, colors) -> bytes:
    rows = []
    for y in range(256):
        row = bytearray([0])
        for x in range(256):
            r, g, b = pixel_color(motif, x, y, colors)
            row.extend((r, g, b, 255))
        rows.append(bytes(row))
    raw = b"".join(rows)
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", 256, 256, 8, 6, 0, 0, 0))
    png += chunk(b"sRGB", b"\x00")
    png += chunk(b"IDAT", zlib.compress(raw, 9))
    png += chunk(b"IEND", b"")
    return png


def main():
    parser = argparse.ArgumentParser(description="Generate 256x256 sRGB PNG icons.")
    parser.add_argument(
        "--out",
        help="Optional directory to write <extension_id>.png for all registered extension IDs.",
    )
    args = parser.parse_args()

    if args.out:
        os.makedirs(args.out, exist_ok=True)
        for name, (ext_id, motif, colors) in EXTENSIONS.items():
            png = render_png(motif, colors)
            with open(os.path.join(args.out, f"{ext_id}.png"), "wb") as output:
                output.write(png)

    for name, (ext_id, motif, colors) in EXTENSIONS.items():
        ext_dir = os.path.join(ROOT, "extensions", name)
        if not os.path.isdir(ext_dir):
            continue
        target = os.path.join(ext_dir, "icon.png")
        png = render_png(motif, colors)
        with open(target, "wb") as output:
            output.write(png)


if __name__ == "__main__":
    main()
