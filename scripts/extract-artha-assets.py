"""Reproducible extractor for Artha mascot WebPs and PWA/Android launcher icons.

Slices the 6 studio 4x2 sprite sheets in frontend/raw-assets/artha/ into 48
transparent, edge-defringed 384x384 WebP poses under frontend/public/mascot/,
and builds multi-persona PWA, favicon, and Android mipmap icons from
artha-icon-aru.png, artha-icon-tara.png, and artha-icon-couple.png.

Dependencies: Pillow only (available in project .venv).
"""

from __future__ import annotations

import pathlib
import sys
from collections import deque
from typing import Iterable

from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "frontend" / "raw-assets" / "artha"
MASCOT_OUT = ROOT / "frontend" / "public" / "mascot"
PUBLIC_OUT = ROOT / "frontend" / "public"
APP_OUT = ROOT / "frontend" / "src" / "app"
ANDROID_RES = ROOT / "frontend" / "android" / "app" / "src" / "main" / "res"

PERSONAS = [
    ("solo_him", "aru"),
    ("solo_her", "tara"),
    ("couple", "couple"),
]

SHEET_LAYOUT: dict[str, list[str]] = {
    "1": [
        "tea-ledger",
        "emerald-cheer",
        "piggy-bank",
        "ledger-detective",
        "calendar-watch",
        "wallet-guard",
        "steady-umbrella",
        "ringing-bell",
    ],
    "2": [
        "night-owl",
        "golden-sapling",
        "voucher-hunter",
        "wifi-sync",
        "pocket-watch",
        "long-receipt",
        "zen-breath",
        "spotlight-siren",
    ],
}

OUT_SIZE = 384
PAD_FRAC = 0.06  # ~6% uniform padding
WEBP_QUALITY = 88
WEBP_METHOD = 6

# Border-seeded flood-fill background detection thresholds
BG_MIN_CHANNEL = 236
BG_MAX_SAT = 16

ANDROID_MIPMAPS: dict[str, tuple[int, int]] = {
    "mipmap-mdpi": (48, 108),
    "mipmap-hdpi": (72, 162),
    "mipmap-xhdpi": (96, 216),
    "mipmap-xxhdpi": (144, 324),
    "mipmap-xxxhdpi": (192, 432),
}


def find_clean_split(
    px: object,
    width: int,
    height: int,
    axis: str,
    approx: int,
    radius: int = 80,
    span_start: int = 0,
    span_end: int | None = None,
) -> tuple[int, int]:
    """Find the whitest ink-free line within [approx - radius, approx + radius]."""
    best_pos = approx
    best_score = -10**12
    best_ink = 10**9
    lo = max(1, approx - radius)
    hi = width - 2 if axis == "x" else height - 2
    hi = min(hi, approx + radius)
    s0 = span_start
    s1 = (height if axis == "x" else width) if span_end is None else span_end

    for pos in range(lo, hi + 1):
        ink_count = 0
        min_chan = 255
        if axis == "x":
            for y in range(s0, s1, 2):
                r, g, b, _ = px[pos, y]  # type: ignore[index]
                mc = min(r, g, b)
                if mc < min_chan:
                    min_chan = mc
                if mc < 236 and (max(r, g, b) - mc > 16 or mc < 220):
                    ink_count += 1
        else:
            for x in range(s0, s1, 2):
                r, g, b, _ = px[x, pos]  # type: ignore[index]
                mc = min(r, g, b)
                if mc < min_chan:
                    min_chan = mc
                if mc < 236 and (max(r, g, b) - mc > 16 or mc < 220):
                    ink_count += 1

        score = -ink_count * 10000 + min_chan * 10 - abs(pos - approx)
        if score > best_score:
            best_score = score
            best_pos = pos
            best_ink = ink_count

    return best_pos, best_ink


def is_neutral_bg(r: int, g: int, b: int, min_chan: int = BG_MIN_CHANNEL, max_sat: int = BG_MAX_SAT) -> bool:
    mx = max(r, g, b)
    mn = min(r, g, b)
    return mn >= min_chan and (mx - mn) <= max_sat


def remove_white_bg_floodfill(cell: Image.Image) -> Image.Image:
    """Remove studio white background via border-seeded flood-fill + anti-aliased de-fringing.

    Preserves interior white/cream fur, glasses lenses, receipt paper, TODAY card,
    and soft warm glows enclosed within outlines.
    """
    rgba = cell.convert("RGBA")
    w, h = rgba.size
    raw = bytearray(rgba.tobytes())
    total = w * h

    # 1. Border-seeded BFS flood-fill marking background pixels
    is_bg = bytearray(total)
    queue: deque[int] = deque()

    def try_seed(x: int, y: int) -> None:
        idx = y * w + x
        if is_bg[idx]:
            return
        o = idx * 4
        if is_neutral_bg(raw[o], raw[o + 1], raw[o + 2]):
            is_bg[idx] = 1
            queue.append(idx)

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(1, h - 1):
        try_seed(0, y)
        try_seed(w - 1, y)

    while queue:
        idx = queue.popleft()
        x = idx % w
        y = idx // w
        if x > 0:
            n = idx - 1
            if not is_bg[n]:
                o = n * 4
                if is_neutral_bg(raw[o], raw[o + 1], raw[o + 2]):
                    is_bg[n] = 1
                    queue.append(n)
        if x + 1 < w:
            n = idx + 1
            if not is_bg[n]:
                o = n * 4
                if is_neutral_bg(raw[o], raw[o + 1], raw[o + 2]):
                    is_bg[n] = 1
                    queue.append(n)
        if y > 0:
            n = idx - w
            if not is_bg[n]:
                o = n * 4
                if is_neutral_bg(raw[o], raw[o + 1], raw[o + 2]):
                    is_bg[n] = 1
                    queue.append(n)
        if y + 1 < h:
            n = idx + w
            if not is_bg[n]:
                o = n * 4
                if is_neutral_bg(raw[o], raw[o + 1], raw[o + 2]):
                    is_bg[n] = 1
                    queue.append(n)

    # Clear background pixels
    for idx in range(total):
        if is_bg[idx]:
            o = idx * 4
            raw[o] = 0
            raw[o + 1] = 0
            raw[o + 2] = 0
            raw[o + 3] = 0

    # 2. Remove isolated white/grey dust specks detached from character (tiny FG islands)
    visited = bytearray(total)
    for start in range(total):
        if is_bg[start] or visited[start]:
            continue
        comp: list[int] = [start]
        visited[start] = 1
        head = 0
        while head < len(comp):
            cur = comp[head]
            head += 1
            cx = cur % w
            cy = cur // w
            if cx > 0 and not is_bg[cur - 1] and not visited[cur - 1]:
                visited[cur - 1] = 1
                comp.append(cur - 1)
            if cx + 1 < w and not is_bg[cur + 1] and not visited[cur + 1]:
                visited[cur + 1] = 1
                comp.append(cur + 1)
            if cy > 0 and not is_bg[cur - w] and not visited[cur - w]:
                visited[cur - w] = 1
                comp.append(cur - w)
            if cy + 1 < h and not is_bg[cur + w] and not visited[cur + w]:
                visited[cur + w] = 1
                comp.append(cur + w)
        if len(comp) < 18:
            # Drop only tiny near-white paper grain specks
            avg_luma = sum(
                0.299 * raw[i * 4] + 0.587 * raw[i * 4 + 1] + 0.114 * raw[i * 4 + 2]
                for i in comp
            ) / len(comp)
            if avg_luma > 200:
                for i in comp:
                    is_bg[i] = 1
                    o = i * 4
                    raw[o] = 0
                    raw[o + 1] = 0
                    raw[o + 2] = 0
                    raw[o + 3] = 0

    # 3. Two-pass anti-aliased edge de-fringing (un-premultiply light neutral halo against white)
    for _pass in range(2):
        # Snapshot transparency mask so each pass peels evenly
        cur_alpha = bytearray(total)
        for i in range(total):
            cur_alpha[i] = 1 if raw[i * 4 + 3] == 0 else 0

        for y in range(1, h - 1):
            row_off = y * w
            for x in range(1, w - 1):
                idx = row_off + x
                if cur_alpha[idx]:
                    continue
                # Must touch at least one transparent neighbor (8-connected)
                if not (
                    cur_alpha[idx - 1]
                    or cur_alpha[idx + 1]
                    or cur_alpha[idx - w]
                    or cur_alpha[idx + w]
                    or cur_alpha[idx - w - 1]
                    or cur_alpha[idx - w + 1]
                    or cur_alpha[idx + w - 1]
                    or cur_alpha[idx + w + 1]
                ):
                    continue

                o = idx * 4
                r, g, b, a_byte = raw[o], raw[o + 1], raw[o + 2], raw[o + 3]
                mx = max(r, g, b)
                mn = min(r, g, b)
                sat = mx - mn
                luma = 0.299 * r + 0.587 * g + 0.114 * b

                # Only soften bright low-saturation white/grey sticker halo pixels
                if sat <= 24 and luma >= 188:
                    # Smooth ramp: 188 -> opaque, 246 -> transparent
                    t = (246.0 - luma) / (246.0 - 188.0)
                    new_a = max(0.0, min(1.0, t))
                    if new_a <= 0.08:
                        raw[o] = 0
                        raw[o + 1] = 0
                        raw[o + 2] = 0
                        raw[o + 3] = 0
                    else:
                        denom = max(new_a, 0.25)
                        nr = int(max(0, min(255, round((r - 255.0 * (1.0 - new_a)) / denom))))
                        ng = int(max(0, min(255, round((g - 255.0 * (1.0 - new_a)) / denom))))
                        nb = int(max(0, min(255, round((b - 255.0 * (1.0 - new_a)) / denom))))
                        raw[o] = nr
                        raw[o + 1] = ng
                        raw[o + 2] = nb
                        raw[o + 3] = min(a_byte, int(round(new_a * 255)))
                elif _pass == 0 and sat <= 42 and luma >= 218:
                    # Slight edge attenuation for faint warm/cool anti-aliased fringe
                    t = (252.0 - luma) / (252.0 - 210.0)
                    new_a = max(0.15, min(1.0, t))
                    raw[o + 3] = min(a_byte, int(round(new_a * 255)))

    return Image.frombytes("RGBA", (w, h), bytes(raw))


def fit_bottom_center(sprite: Image.Image, out_size: int = OUT_SIZE, pad_frac: float = PAD_FRAC) -> Image.Image:
    """Trim tightly to alpha > 16 bbox, add uniform padding, and fit bottom-center."""
    alpha = sprite.getchannel("A")
    mask = alpha.point(lambda a: 255 if a > 16 else 0)
    bbox = mask.getbbox()
    if bbox is None:
        raise ValueError("Extracted sprite is completely empty!")

    cropped = sprite.crop(bbox)
    cw, ch = cropped.size
    pad = int(round(out_size * pad_frac))
    max_w = out_size - 2 * pad
    max_h = out_size - 2 * pad

    scale = min(max_w / cw, max_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))

    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (out_size, out_size), (0, 0, 0, 0))
    px = (out_size - nw) // 2
    py = out_size - pad - nh
    canvas.paste(resized, (px, py), resized)
    return canvas


def extract_mascot_sheets(only_prefix: str | None = None) -> list[tuple[str, int]]:
    MASCOT_OUT.mkdir(parents=True, exist_ok=True)
    outputs: list[tuple[str, int]] = []

    for persona_id, file_prefix in PERSONAS:
        if only_prefix and file_prefix != only_prefix and persona_id != only_prefix:
            continue
        for sheet_num, slugs in SHEET_LAYOUT.items():
            sheet_path = RAW_DIR / f"{file_prefix}-sheet-{sheet_num}.png"
            if not sheet_path.exists():
                raise FileNotFoundError(f"Missing raw sheet: {sheet_path}")

            with Image.open(sheet_path) as im:
                sheet = im.convert("RGBA")
                w, h = sheet.size
                px = sheet.load()

                y_mid, y_ink = find_clean_split(px, w, h, "y", h // 2, radius=60)
                ys = [0, y_mid, h]
                print(f"[sheet] {sheet_path.name} ({w}x{h}) y_mid={y_mid} (ink={y_ink})")

                for row in range(2):
                    y0, y1 = ys[row], ys[row + 1]
                    x1, i1 = find_clean_split(px, w, h, "x", w // 4, span_start=y0, span_end=y1)
                    x2, i2 = find_clean_split(px, w, h, "x", w // 2, span_start=y0, span_end=y1)
                    x3, i3 = find_clean_split(px, w, h, "x", (3 * w) // 4, span_start=y0, span_end=y1)
                    xs = [0, x1, x2, x3, w]
                    print(f"  row {row}: xs={xs} inks=[{i1}, {i2}, {i3}]")

                    for col in range(4):
                        slug = slugs[row * 4 + col]
                        cell = sheet.crop((xs[col], y0, xs[col + 1], y1))
                        cleaned = remove_white_bg_floodfill(cell)
                        fitted = fit_bottom_center(cleaned)
                        out_path = MASCOT_OUT / f"artha-{persona_id}-{slug}.webp"
                        fitted.save(
                            out_path,
                            format="WEBP",
                            quality=WEBP_QUALITY,
                            method=WEBP_METHOD,
                            lossless=False,
                        )
                        size = out_path.stat().st_size
                        outputs.append((out_path.name, size))

    return outputs


def _sample_local_emerald_bg(rgba: Image.Image) -> tuple[int, int, int]:
    """Sample median local emerald background just left of the bottom-right sparkle."""
    w, h = rgba.size
    px = rgba.load()
    samples_r: list[int] = []
    samples_g: list[int] = []
    samples_b: list[int] = []
    for y in range(int(h * 0.92), int(h * 0.97)):
        for x in range(int(w * 0.88), int(w * 0.91)):
            r, g, b, _ = px[x, y]
            samples_r.append(r)
            samples_g.append(g)
            samples_b.append(b)
    samples_r.sort()
    samples_g.sort()
    samples_b.sort()
    mid = len(samples_r) // 2
    return (samples_r[mid], samples_g[mid], samples_b[mid])


def _extract_sparkle_alpha_map(
    ref_images: list[Image.Image],
) -> tuple[tuple[int, int, int, int], list[float]]:
    """Derive exact alpha mask for the semi-transparent white corner sparkle.

    Using clean flat-emerald reference icons (aru & tara) lets us reverse-unblend
    the sparkle accurately even on artha-icon-couple.png where it overlaps fur,
    peach shading, brown outline, and emerald background.
    """
    w, h = ref_images[0].size
    x0, y0 = int(w * 0.915), int(h * 0.915)
    x1, y1 = int(w * 0.978), int(h * 0.978)
    bw, bh = x1 - x0, y1 - y0
    acc = [0.0] * (bw * bh)

    for im in ref_images:
        rgba = im.convert("RGBA")
        if rgba.size != (w, h):
            rgba = rgba.resize((w, h), Image.Resampling.LANCZOS)
        bg = _sample_local_emerald_bg(rgba)
        px = rgba.load()
        for dy in range(bh):
            y = y0 + dy
            row_off = dy * bw
            for dx in range(bw):
                x = x0 + dx
                r, g, b, _ = px[x, y]
                ar = (r - bg[0]) / max(1.0, 255.0 - bg[0])
                ag = (g - bg[1]) / max(1.0, 255.0 - bg[1])
                ab = (b - bg[2]) / max(1.0, 255.0 - bg[2])
                a = (ar + ag + ab) / 3.0
                if a < 0.03:
                    a = 0.0
                elif a > 0.95:
                    a = 0.95
                acc[row_off + dx] += a

    inv_n = 1.0 / len(ref_images)
    # Zero out isolated 1-LSB noise outside the star silhouette
    alpha_map = [val * inv_n if val * inv_n >= 0.04 else 0.0 for val in acc]
    return (x0, y0, x1, y1), alpha_map


def clean_icon_watermark(
    icon: Image.Image,
    sparkle_box: tuple[int, int, int, int] | None = None,
    sparkle_alpha: list[float] | None = None,
) -> Image.Image:
    """Remove the semi-transparent white Gemini sparkle in the bottom-right corner.

    When sparkle_box + sparkle_alpha are supplied, performs exact inverse alpha
    unblending so artwork directly underneath the sparkle (e.g. Tara's arm and
    outline in artha-icon-couple.png) is restored cleanly without patching.
    """
    rgba = icon.convert("RGBA")
    w, h = rgba.size

    if sparkle_box is not None and sparkle_alpha is not None:
        x0, y0, x1, y1 = sparkle_box
        bw = x1 - x0
        px = rgba.load()
        for y in range(y0, y1):
            row_off = (y - y0) * bw
            for x in range(x0, x1):
                a = sparkle_alpha[row_off + (x - x0)]
                if a <= 0.0:
                    continue
                r, g, b, _ = px[x, y]
                inv = 1.0 / (1.0 - a)
                nr = int(max(0, min(255, round((r - 255.0 * a) * inv))))
                ng = int(max(0, min(255, round((g - 255.0 * a) * inv))))
                nb = int(max(0, min(255, round((b - 255.0 * a) * inv))))
                px[x, y] = (nr, ng, nb, 255)
        return rgba

    # Fallback: sample local emerald corner background and patch bottom-right corner
    bg_rgb = _sample_local_emerald_bg(rgba)
    fill_rgb = (bg_rgb[0], bg_rgb[1], bg_rgb[2], 255)
    x0, y0 = int(w * 0.915), int(h * 0.915)
    x1, y1 = int(w * 0.98), int(h * 0.98)
    draw = ImageDraw.Draw(rgba)
    draw.rectangle((x0, y0, x1, y1), fill=fill_rgb)
    return rgba


def make_round_icon(square: Image.Image, size: int) -> Image.Image:
    """Supersampled anti-aliased circular icon crop."""
    ss = size * 4
    big = square.resize((ss, ss), Image.Resampling.LANCZOS)
    mask = Image.new("L", (ss, ss), 0)
    d = ImageDraw.Draw(mask)
    d.ellipse((0, 0, ss - 1, ss - 1), fill=255)
    out = Image.new("RGBA", (ss, ss), (0, 0, 0, 0))
    out.paste(big, (0, 0), mask)
    return out.resize((size, size), Image.Resampling.LANCZOS)


def make_adaptive_foreground(square: Image.Image, size: int) -> Image.Image:
    """Center full-bleed mascot artwork inside Android's 72dp adaptive viewport.

    Uses ~67% scale (72/108dp) on a transparent canvas over the matching #0F6B4E
    adaptive background so both Pixel circle masks and OEM squircle masks frame
    the emerald backdrop, hair tuft, ears, and scarves cleanly without clipping.
    """
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    fg_scale = 0.67
    art_size = int(round(size * fg_scale))
    art = square.resize((art_size, art_size), Image.Resampling.LANCZOS)
    offset = (size - art_size) // 2
    canvas.paste(art, (offset, offset), art)
    return canvas


ICON_VARIANTS: list[tuple[str, str, str]] = [
    ("aru", "artha-icon-aru.png", ""),
    ("tara", "artha-icon-tara.png", "_tara"),
    ("couple", "artha-icon-couple.png", "_couple"),
]


def _write_adaptive_xml(anydpi_dir: pathlib.Path, xml_name: str, fg_name: str) -> pathlib.Path:
    xml_path = anydpi_dir / xml_name
    content = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@color/ic_launcher_background"/>\n'
        f'    <foreground android:drawable="@mipmap/{fg_name}"/>\n'
        '</adaptive-icon>\n'
    )
    xml_path.write_text(content, encoding="utf-8")
    return xml_path


def extract_icons() -> list[pathlib.Path]:
    aru_src = RAW_DIR / "artha-icon-aru.png"
    tara_src = RAW_DIR / "artha-icon-tara.png"
    for p in (aru_src, tara_src, RAW_DIR / "artha-icon-couple.png"):
        if not p.exists():
            raise FileNotFoundError(f"Missing icon source: {p}")

    # Extract shared sparkle alpha mask from clean flat-emerald corners (aru + tara)
    with Image.open(aru_src) as im_a, Image.open(tara_src) as im_t:
        sparkle_box, sparkle_alpha = _extract_sparkle_alpha_map([im_a, im_t])

    anydpi_dir = ANDROID_RES / "mipmap-anydpi-v26"
    anydpi_dir.mkdir(parents=True, exist_ok=True)
    written: list[pathlib.Path] = []

    for slug, filename, suffix in ICON_VARIANTS:
        icon_src = RAW_DIR / filename
        with Image.open(icon_src) as im:
            cleaned = clean_icon_watermark(im, sparkle_box, sparkle_alpha)

            # Per-persona 192x192 web icon
            persona_out = PUBLIC_OUT / f"icon-{slug}-192.png"
            cleaned.resize((192, 192), Image.Resampling.LANCZOS).save(
                persona_out, format="PNG", optimize=True
            )
            written.append(persona_out)

            # Default PWA/Web icons and favicon from Aru
            if slug == "aru":
                for fname, sz in [
                    ("icon-512.png", 512),
                    ("icon-192.png", 192),
                    ("apple-touch-icon.png", 180),
                ]:
                    out = PUBLIC_OUT / fname
                    cleaned.resize((sz, sz), Image.Resampling.LANCZOS).save(
                        out, format="PNG", optimize=True
                    )
                    written.append(out)

                favicon_path = APP_OUT / "favicon.ico"
                cleaned.resize((256, 256), Image.Resampling.LANCZOS).save(
                    favicon_path,
                    format="ICO",
                    sizes=[(16, 16), (32, 32), (48, 48)],
                )
                written.append(favicon_path)

            # Android mipmaps
            launcher_base = f"ic_launcher{suffix}"
            round_base = f"ic_launcher{suffix}_round"
            fg_base = f"ic_launcher{suffix}_foreground"

            for folder, (launcher_sz, fg_sz) in ANDROID_MIPMAPS.items():
                target_dir = ANDROID_RES / folder
                target_dir.mkdir(parents=True, exist_ok=True)

                launcher = target_dir / f"{launcher_base}.png"
                cleaned.resize((launcher_sz, launcher_sz), Image.Resampling.LANCZOS).save(
                    launcher, format="PNG", optimize=True
                )
                written.append(launcher)

                rnd = target_dir / f"{round_base}.png"
                make_round_icon(cleaned, launcher_sz).save(rnd, format="PNG", optimize=True)
                written.append(rnd)

                fg = target_dir / f"{fg_base}.png"
                make_adaptive_foreground(cleaned, fg_sz).save(fg, format="PNG", optimize=True)
                written.append(fg)

            # Adaptive icon XMLs
            written.append(_write_adaptive_xml(anydpi_dir, f"{launcher_base}.xml", fg_base))
            written.append(_write_adaptive_xml(anydpi_dir, f"{round_base}.xml", fg_base))

    return written


def build_contact_sheet(
    paths: Iterable[pathlib.Path],
    bg_rgba: tuple[int, int, int, int],
    out_path: pathlib.Path,
    cols: int = 8,
    cell: int = 160,
) -> None:
    items = list(paths)
    rows = (len(items) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * cell, rows * cell), bg_rgba)
    for i, p in enumerate(items):
        with Image.open(p) as im:
            thumb = im.convert("RGBA").resize((cell - 12, cell - 12), Image.Resampling.LANCZOS)
        cx = (i % cols) * cell + 6
        cy = (i // cols) * cell + 6
        sheet.paste(thumb, (cx, cy), thumb)
    sheet.convert("RGB").save(out_path, format="PNG")


def main() -> int:
    icons_only = "--icons-only" in sys.argv
    only_prefix: str | None = None
    if "--only" in sys.argv:
        idx = sys.argv.index("--only")
        if idx + 1 < len(sys.argv):
            only_prefix = sys.argv[idx + 1]

    if not icons_only:
        mascot_files = extract_mascot_sheets(only_prefix=only_prefix)
        total_bytes = sum(sz for _, sz in mascot_files)
        print(f"[mascot] Wrote {len(mascot_files)} WebPs ({total_bytes / 1024:.1f} KB total, avg {total_bytes / len(mascot_files) / 1024:.1f} KB/pose)")

    if not only_prefix:
        icon_files = extract_icons()
        print(f"[icons] Wrote {len(icon_files)} icon assets.")

    # Optional preview contact sheets when --preview <dir> is passed
    if "--preview" in sys.argv and not icons_only:
        idx = sys.argv.index("--preview")
        if idx + 1 < len(sys.argv):
            pdir = pathlib.Path(sys.argv[idx + 1])
            pdir.mkdir(parents=True, exist_ok=True)
            pattern = f"artha-{only_prefix}-*.webp" if only_prefix else "artha-*.webp"
            sample = sorted(MASCOT_OUT.glob(pattern))
            build_contact_sheet(sample, (13, 13, 15, 255), pdir / "preview-dark.png", cols=8, cell=144)
            build_contact_sheet(sample, (246, 247, 249, 255), pdir / "preview-light.png", cols=8, cell=144)
            print(f"[preview] Wrote contact sheets to {pdir}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
