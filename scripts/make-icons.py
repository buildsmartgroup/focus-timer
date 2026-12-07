#!/usr/bin/env python3
"""Rasterise the Buildsmart mark onto a navy icon. No third-party image libraries."""

import struct
import zlib
from pathlib import Path

NAVY = (0, 66, 107, 255)  # #00426B
WHITE = (255, 255, 255, 255)
CLEAR = (0, 0, 0, 0)
OUT = Path(__file__).resolve().parents[1] / "public" / "icons"

# viewBox="619.152 183.067 88.416 120.656"
VB_X, VB_Y, VB_W, VB_H = 619.152, 183.067, 88.416, 120.656
POLYGONS = [
    [
        (619.152, 224.901),
        (619.152, 303.723),
        (707.568, 303.723),
        (707.568, 251.730),
        (653.267, 251.730),
        (639.623, 265.378),
        (693.924, 265.378),
        (693.924, 290.075),
        (632.800, 290.075),
        (632.800, 211.998),
        (619.152, 224.901),
    ],
    [
        (663.361, 183.067),
        (640.326, 204.848),
        (640.349, 204.859),
        (639.623, 205.546),
        (639.623, 205.812),
        (639.623, 265.377),
        (653.267, 251.730),
        (653.267, 211.390),
        (663.361, 201.847),
        (693.924, 230.745),
        (693.924, 246.121),
        (707.568, 246.121),
        (707.568, 224.866),
        (663.361, 183.067),
    ],
]


def chunk(tag: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(tag + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)


def write_png(path: Path, width: int, height: int, pixels: bytes) -> None:
    raw = bytearray()
    stride = width * 4
    for y in range(height):
        raw.append(0)
        raw.extend(pixels[y * stride : (y + 1) * stride])
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def in_round_rect(nx: float, ny: float, radius: float) -> bool:
    if not (0 <= nx <= 1 and 0 <= ny <= 1):
        return False
    dx = min(nx, 1 - nx)
    dy = min(ny, 1 - ny)
    if dx >= radius or dy >= radius:
        return True
    cx = radius if nx < 0.5 else 1 - radius
    cy = radius if ny < 0.5 else 1 - radius
    return (nx - cx) ** 2 + (ny - cy) ** 2 <= radius**2


def point_in_poly(x: float, y: float, poly: list[tuple[float, float]]) -> bool:
    inside = False
    j = len(poly) - 1
    for i, (xi, yi) in enumerate(poly):
        xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi) + xi):
            inside = not inside
        j = i
    return inside


def on_mark(vx: float, vy: float) -> bool:
    return any(point_in_poly(vx, vy, poly) for poly in POLYGONS)


def color_at(nx: float, ny: float, maskable: bool) -> tuple[int, int, int, int]:
    if not maskable and not in_round_rect(nx, ny, 0.18):
        return CLEAR
    span = 0.58 if maskable else 0.74
    mark_h = span
    mark_w = span * (VB_W / VB_H)
    left = 0.5 - mark_w / 2
    top = 0.5 - mark_h / 2
    if not (left <= nx <= left + mark_w and top <= ny <= top + mark_h):
        return NAVY
    vx = VB_X + (nx - left) / mark_w * VB_W
    vy = VB_Y + (ny - top) / mark_h * VB_H
    return WHITE if on_mark(vx, vy) else NAVY


def render(size: int, maskable: bool, samples: int = 3) -> bytes:
    buf = bytearray(size * size * 4)
    n = samples * samples
    for y in range(size):
        for x in range(size):
            r = g = b = a = 0
            for sy in range(samples):
                for sx in range(samples):
                    px = (x * samples + sx + 0.5) / (size * samples)
                    py = (y * samples + sy + 0.5) / (size * samples)
                    cr, cg, cb, ca = color_at(px, py, maskable)
                    r += cr
                    g += cg
                    b += cb
                    a += ca
            i = (y * size + x) * 4
            buf[i] = round(r / n)
            buf[i + 1] = round(g / n)
            buf[i + 2] = round(b / n)
            buf[i + 3] = round(a / n)
    return bytes(buf)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = [
        ("icon-32.png", 32, False, 4),
        ("icon-192.png", 192, False, 3),
        ("icon-512.png", 512, False, 2),
        ("icon-maskable-192.png", 192, True, 3),
        ("icon-maskable-512.png", 512, True, 2),
        ("apple-touch-icon.png", 180, True, 3),
    ]
    for name, size, maskable, samples in jobs:
        print(f"drawing {name}")
        write_png(OUT / name, size, size, render(size, maskable, samples))


if __name__ == "__main__":
    main()
