#!/usr/bin/env python3
"""Draw simple timer icons. No third-party image libraries."""

import math
import struct
import zlib
from pathlib import Path

NAVY = (10, 23, 48, 255)
WHITE = (255, 255, 255, 255)
AMBER = (240, 180, 41, 255)
CLEAR = (0, 0, 0, 0)
OUT = Path(__file__).resolve().parents[1] / "public" / "icons"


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
    return (nx - cx) ** 2 + (ny - cy) ** 2 <= radius ** 2


def dist_to_segment(px: float, py: float, x1: float, y1: float, x2: float, y2: float) -> float:
    vx, vy = x2 - x1, y2 - y1
    wx, wy = px - x1, py - y1
    c1 = vx * wx + vy * wy
    if c1 <= 0:
        return math.hypot(px - x1, py - y1)
    c2 = vx * vx + vy * vy
    if c2 <= c1:
        return math.hypot(px - x2, py - y2)
    t = c1 / c2
    return math.hypot(px - (x1 + t * vx), py - (y1 + t * vy))


def color_at(nx: float, ny: float, maskable: bool) -> tuple[int, int, int, int]:
    if maskable:
        bg = NAVY
        nx = (nx - 0.5) / 0.66 + 0.5
        ny = (ny - 0.5) / 0.66 + 0.5
    elif in_round_rect(nx, ny, 0.2):
        bg = NAVY
    else:
        return CLEAR

    d = math.hypot(nx - 0.5, ny - 0.5)
    outer, inner = 0.36, 0.25
    if inner <= d <= outer:
        # Clockwise from 12 o'clock. An amber arc reads as time already spent.
        ang = math.atan2(ny - 0.5, nx - 0.5)
        clockwise = (ang + math.pi / 2 + 2 * math.pi) % (2 * math.pi)
        return AMBER if clockwise < 1.15 else WHITE
    # Hand points to about 1 o'clock and stops inside the ring.
    hand = -math.pi / 2 + 0.65
    reach = inner - 0.02
    if dist_to_segment(nx, ny, 0.5, 0.5, 0.5 + math.cos(hand) * reach, 0.5 + math.sin(hand) * reach) <= 0.04:
        return WHITE
    if d <= 0.05:
        return WHITE
    return bg


def render(size: int, maskable: bool, samples: int = 4) -> bytes:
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
        ("icon-32.png", 32, False, 3),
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
