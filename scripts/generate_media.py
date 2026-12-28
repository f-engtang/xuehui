#!/usr/bin/env python3
"""Generate sample micro-lesson slides, narration audio and MP4 videos.

Usage:
    python scripts/generate_media.py            # generate everything
    python scripts/generate_media.py --force    # regenerate existing files
    python scripts/generate_media.py --only p1-math-20
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SEED = ROOT / "src" / "data" / "seed.json"
OUT = ROOT / "public" / "media"
FONT_REG = "C:/Windows/Fonts/msyh.ttc"
FONT_BOLD = "C:/Windows/Fonts/msyhbd.ttc"
W, H = 1280, 720
MARGIN = 88

SUBJECT_PALETTE = {
    "chinese": ("#3A1C1C", "#C8553D", "#F6C28B"),
    "math": ("#0D2B33", "#1D5C63", "#F2C14E"),
    "english": ("#101F36", "#3D5A80", "#F4A261"),
    "science": ("#0D2E2B", "#2A9D8F", "#FFD166"),
    "physics": ("#10243D", "#3A6EA5", "#F7B267"),
    "chemistry": ("#211A38", "#7B5EA7", "#F4D35E"),
    "biology": ("#172B14", "#4F772D", "#D4E09B"),
    "economics": ("#33200D", "#B5651D", "#F2C078"),
    "programming": ("#0E1B24", "#2A6F77", "#F4A261"),
    "data": ("#0B2B2A", "#0F766E", "#F6BD60"),
    "ai": ("#1B1633", "#5B4B8A", "#F28482"),
    "office": ("#2E1D0C", "#BC6C25", "#FFE8A3"),
}

DEFAULT_PALETTE = ("#10202E", "#1D5C63", "#F2C14E")


def hex_to_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))


def mix(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(int(a[i] * (1 - t) + b[i] * t) for i in range(3))


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_BOLD if bold else FONT_REG, size)


def text_width(draw: ImageDraw.ImageDraw, text: str, fnt: ImageFont.FreeTypeFont) -> int:
    box = draw.textbbox((0, 0), text, font=fnt)
    return box[2] - box[0]


NO_LINE_START = "，。、；：？！）》」』”’】…·,.!?;:)]}"


def wrap_text(draw: ImageDraw.ImageDraw, text: str, fnt: ImageFont.FreeTypeFont, max_width: int) -> list[str]:
    lines: list[str] = []
    current = ""
    for ch in text:
        if ch == "\n":
            lines.append(current)
            current = ""
            continue
        trial = current + ch
        if text_width(draw, trial, fnt) <= max_width or not current:
            current = trial
        else:
            if ch in NO_LINE_START:
                # keep punctuation with the previous character
                if len(current) > 1:
                    lines.append(current[:-1])
                    current = current[-1] + ch
                else:
                    current = trial
            else:
                lines.append(current)
                current = ch
    if current:
        lines.append(current)
    return lines


def draw_text_block(
    draw: ImageDraw.ImageDraw,
    xy: tuple[int, int],
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill,
    max_width: int,
    line_gap: int = 16,
    max_lines: int | None = None,
) -> int:
    x, y = xy
    lines = wrap_text(draw, text, fnt, max_width)
    if max_lines is not None:
        lines = lines[:max_lines]
    line_h = fnt.size + line_gap
    for i, line in enumerate(lines):
        draw.text((x, y + i * line_h), line, font=fnt, fill=fill)
    return y + len(lines) * line_h


def make_background(subject_id: str) -> Image.Image:
    top_hex, mid_hex, accent_hex = SUBJECT_PALETTE.get(subject_id, DEFAULT_PALETTE)
    top = hex_to_rgb(top_hex)
    bottom = mix(hex_to_rgb(mid_hex), (10, 24, 34), 0.35)
    accent = hex_to_rgb(accent_hex)
    img = Image.new("RGB", (W, H), top)
    px = img.load()
    for y in range(H):
        t = y / (H - 1)
        row = mix(top, bottom, t)
        for x in range(W):
            # subtle horizontal lightening toward the right
            k = 0.06 * (x / (W - 1))
            px[x, y] = (
                min(255, int(row[0] + 255 * k)),
                min(255, int(row[1] + 255 * k)),
                min(255, int(row[2] + 255 * k)),
            )

    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    # soft glows
    od.ellipse((860, -240, 1480, 380), fill=(*accent, 46))
    od.ellipse((-260, 480, 360, 980), fill=(*accent, 26))
    overlay = overlay.filter(ImageFilter.GaussianBlur(90))
    img = Image.alpha_composite(img.convert("RGBA"), overlay)

    deco = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dd = ImageDraw.Draw(deco)
    # dot grid top-right
    for gy in range(8):
        for gx in range(9):
            cx, cy = 1000 + gx * 26, 120 + gy * 26
            dd.ellipse((cx - 2, cy - 2, cx + 2, cy + 2), fill=(255, 255, 255, 38))
    # thin arcs
    dd.arc((820, -180, 1480, 480), 100, 260, fill=(*accent, 90), width=3)
    dd.arc((760, -250, 1540, 530), 110, 250, fill=(255, 255, 255, 36), width=2)
    # bottom rule
    dd.line((MARGIN, H - 74, W - MARGIN, H - 74), fill=(255, 255, 255, 34), width=1)
    return Image.alpha_composite(img, deco)


def draw_header(img: Image.Image, course: dict, lesson_idx: int, total: int, accent: tuple[int, int, int]):
    d = ImageDraw.Draw(img)
    # brand mark
    d.rounded_rectangle((MARGIN, 46, MARGIN + 38, 84), radius=11, fill=(*accent, 255))
    d.text((MARGIN + 19, 65), "学", font=font(23, True), fill=(18, 32, 44, 255), anchor="mm")
    d.text((MARGIN + 52, 64), "学汇", font=font(24, True), fill=(255, 255, 255, 235), anchor="lm")
    d.text((MARGIN + 124, 65), "示例微课", font=font(19), fill=(255, 255, 255, 150), anchor="lm")
    label = f"第 {lesson_idx + 1} 讲 / 共 {total} 讲"
    d.text((W - MARGIN, 65), label, font=font(21), fill=(255, 255, 255, 185), anchor="rm")


def draw_footer(d: ImageDraw.ImageDraw, text: str):
    d.text((MARGIN, H - 48), text, font=font(19), fill=(255, 255, 255, 150), anchor="lm")
    d.text((W - MARGIN, H - 48), "把想学的，一次找齐", font=font(19), fill=(255, 255, 255, 130), anchor="rm")


def make_cover(course: dict, lesson: dict, idx: int, total: int, meta: dict) -> Image.Image:
    subject_id = course["subjectId"]
    _, _, accent_hex = SUBJECT_PALETTE.get(subject_id, DEFAULT_PALETTE)
    accent = hex_to_rgb(accent_hex)
    img = make_background(subject_id)
    draw_header(img, course, idx, total, accent)
    d = ImageDraw.Draw(img)
    subj = meta["subjects"][subject_id]

    # huge watermark glyph
    d.text((W - 70, H - 110), subj["glyph"], font=font(310, True), fill=(255, 255, 255, 16), anchor="rs")

    # course pill
    pill_text = f"{meta['stage_name']} · {meta['grade_name']} · {subj['name']}"
    pf = font(22, True)
    pw = text_width(d, pill_text, pf)
    d.rounded_rectangle((MARGIN, 150, MARGIN + pw + 44, 196), radius=23, fill=(*accent, 255))
    d.text((MARGIN + 22, 173), pill_text, font=pf, fill=(18, 32, 44, 255), anchor="lm")

    # lesson title
    title_font = font(74, True)
    lines = wrap_text(d, lesson["title"], title_font, W - MARGIN * 2 - 30)
    if len(lines) > 2:
        title_font = font(62, True)
        lines = wrap_text(d, lesson["title"], title_font, W - MARGIN * 2 - 30)[:2]
    y = 238
    for i, line in enumerate(lines):
        d.text((MARGIN, y + i * (title_font.size + 18)), line, font=title_font, fill=(255, 255, 255, 250))

    # subtitle
    sub_y = y + len(lines) * (title_font.size + 18) + 16
    d.rounded_rectangle((MARGIN, sub_y + 6, MARGIN + 8, sub_y + 40), radius=4, fill=(*accent, 255))
    d.text((MARGIN + 26, sub_y + 22), f"{course['title']}  ·  {course['subtitle']}", font=font(27), fill=(255, 255, 255, 200), anchor="lm")

    draw_footer(d, "学汇自制示例内容 · 站内播放")
    return img


def make_points(course: dict, lesson: dict, idx: int, total: int) -> Image.Image:
    subject_id = course["subjectId"]
    _, _, accent_hex = SUBJECT_PALETTE.get(subject_id, DEFAULT_PALETTE)
    accent = hex_to_rgb(accent_hex)
    img = make_background(subject_id)
    draw_header(img, course, idx, total, accent)
    d = ImageDraw.Draw(img)

    d.text((MARGIN, 122), "本讲要点", font=font(24, True), fill=(*accent, 255))
    d.text((MARGIN, 158), lesson["title"], font=font(46, True), fill=(255, 255, 255, 248))
    d.line((MARGIN, 232, MARGIN + 92, 232), fill=(*accent, 255), width=5)

    points = lesson["keyPoints"]
    count = len(points)
    top = 276 if count <= 3 else 262
    spacing = 104 if count <= 3 else 86
    text_font = font(31, False) if count <= 3 else font(27, False)
    for i, point in enumerate(points):
        cy = top + i * spacing
        r = 25 if count <= 3 else 21
        d.ellipse((MARGIN, cy - r, MARGIN + 2 * r, cy + r), fill=(*accent, 255))
        d.text((MARGIN + r, cy), str(i + 1), font=font(22 if count <= 3 else 19, True), fill=(18, 32, 44, 255), anchor="mm")
        # vertical guide
        if i < count - 1:
            d.line((MARGIN + r, cy + r + 12, MARGIN + r, cy + spacing - r - 12), fill=(255, 255, 255, 50), width=2)
        lines = wrap_text(d, point, text_font, W - MARGIN * 2 - 80)
        if len(lines) > 2:
            lines = lines[:2]
        line_h = text_font.size + 10
        start_y = cy - (len(lines) * line_h - 10) // 2 - 4
        for j, line in enumerate(lines):
            d.text((MARGIN + 74, start_y + j * line_h), line, font=text_font, fill=(255, 255, 255, 235))

    draw_footer(d, f"{course['title']} · 第 {idx + 1} 讲")
    return img


def make_summary(course: dict, lesson: dict, idx: int, total: int) -> Image.Image:
    subject_id = course["subjectId"]
    _, _, accent_hex = SUBJECT_PALETTE.get(subject_id, DEFAULT_PALETTE)
    accent = hex_to_rgb(accent_hex)
    img = make_background(subject_id)
    draw_header(img, course, idx, total, accent)
    d = ImageDraw.Draw(img)

    d.text((MARGIN, 128), "一句话记住", font=font(25, True), fill=(*accent, 255))
    d.line((MARGIN, 170, MARGIN + 74, 170), fill=(*accent, 255), width=5)

    summary_font = font(46, True)
    lines = wrap_text(d, lesson["summary"], summary_font, W - MARGIN * 2 - 20)
    if len(lines) > 3:
        summary_font = font(38, True)
        lines = wrap_text(d, lesson["summary"], summary_font, W - MARGIN * 2 - 20)[:3]
    y = 208
    for i, line in enumerate(lines):
        d.text((MARGIN, y + i * (summary_font.size + 20)), line, font=summary_font, fill=(255, 255, 255, 250))

    # exercise card
    card_top = max(y + len(lines) * (summary_font.size + 20) + 30, 468)
    card_bottom = min(card_top + 132, H - 96)
    d.rounded_rectangle((MARGIN, card_top, W - MARGIN, card_bottom), radius=22, fill=(255, 255, 255, 22), outline=(255, 255, 255, 50), width=1)
    d.text((MARGIN + 30, card_top + 32), "随堂练习", font=font(21, True), fill=(*accent, 255))
    q_font = font(25, False)
    q_lines = wrap_text(d, lesson["exercise"]["question"], q_font, W - MARGIN * 2 - 60)
    for i, line in enumerate(q_lines[:2]):
        d.text((MARGIN + 30, card_top + 64 + i * 34), line, font=q_font, fill=(255, 255, 255, 225))

    draw_footer(d, "看完视频，去完成随堂练习")
    return img


def generate_slides(course: dict, lesson: dict, idx: int, total: int, meta: dict, out_dir: Path) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    slides = [
        make_cover(course, lesson, idx, total, meta),
        make_points(course, lesson, idx, total),
        make_summary(course, lesson, idx, total),
    ]
    paths = []
    for i, slide in enumerate(slides):
        p = out_dir / f"{lesson['id']}_slide{i + 1}.png"
        slide.convert("RGB").save(p, "PNG", optimize=True)
        paths.append(p)
    # poster = cover
    slides[0].convert("RGB").save(out_dir / f"{lesson['id']}.jpg", "JPEG", quality=86, optimize=True, progressive=True)
    return paths


async def synth_audio(text: str, voice: str, out_path: Path, rate: str = "+8%") -> None:
    import edge_tts

    last_err: Exception | None = None
    for attempt in range(4):
        try:
            communicate = edge_tts.Communicate(text, voice, rate=rate)
            await communicate.save(str(out_path))
            if out_path.exists() and out_path.stat().st_size > 1000:
                return
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            await asyncio.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"TTS failed for {out_path.name}: {last_err}")


def probe_duration(path: Path) -> float:
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        capture_output=True,
        text=True,
        check=True,
    )
    return float(result.stdout.strip())


def build_video(slides: list[Path], audio: Path, out_path: Path, total_duration: float, force: bool = False) -> None:
    if out_path.exists() and not force and out_path.stat().st_size > 20_000:
        return
    weights = [0.24, 0.46, 0.30]
    durations = [round(total_duration * w, 2) for w in weights]
    # make the sum exact enough
    durations[-1] = round(total_duration - durations[0] - durations[1], 2)
    cmd = ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error"]
    for s, dur in zip(slides, durations):
        cmd += ["-loop", "1", "-framerate", "24", "-t", str(dur), "-i", str(s)]
    cmd += ["-i", str(audio)]
    total = sum(durations)
    filter_complex = (
        "[0:v]scale=1280:720,setsar=1[v0];"
        "[1:v]scale=1280:720,setsar=1[v1];"
        "[2:v]scale=1280:720,setsar=1[v2];"
        "[v0][v1][v2]concat=n=3:v=1:a=0,fade=t=in:st=0:d=0.35[v];"
        "[3:a]adelay=350|350,apad,atrim=0:%s,asetpts=PTS-STARTPTS[a]" % total
    )
    cmd += [
        "-filter_complex", filter_complex,
        "-map", "[v]", "-map", "[a]",
        "-t", f"{total:.2f}",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "27", "-pix_fmt", "yuv420p", "-r", "24",
        "-c:a", "aac", "-b:a", "96k", "-ar", "44100",
        "-movflags", "+faststart",
        str(out_path),
    ]
    subprocess.run(cmd, check=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--only", default="")
    parser.add_argument("--skip-video", action="store_true")
    parser.add_argument("--skip-audio", action="store_true")
    args = parser.parse_args()

    seed = json.loads(SEED.read_text(encoding="utf-8"))
    stages = {s["id"]: s for s in seed["stages"]}
    subjects = {s["id"]: s for s in seed["subjects"]}
    grades = {g["id"]: g["name"] for s in seed["stages"] for g in s["grades"]}

    jobs = []
    for course in seed["courses"]:
        if args.only and course["id"] != args.only:
            continue
        stage = stages[course["stageId"]]
        meta = {
            "subjects": subjects,
            "stage_name": stage["name"],
            "grade_name": grades[course["gradeId"]],
        }
        for idx, lesson in enumerate(course["lessons"]):
            jobs.append((course, lesson, idx, len(course["lessons"]), meta))

    print(f"[media] {len(jobs)} lessons to prepare", flush=True)
    OUT.mkdir(parents=True, exist_ok=True)

    # 1) slides
    slide_map: dict[tuple[str, str], list[Path]] = {}
    for course, lesson, idx, total, meta in jobs:
        d = OUT / course["id"]
        existing = [d / f"{lesson['id']}_slide{i}.png" for i in (1, 2, 3)]
        if not args.force and all(p.exists() for p in existing) and (d / f"{lesson['id']}.jpg").exists():
            slide_map[(course["id"], lesson["id"])] = existing
        else:
            slide_map[(course["id"], lesson["id"])] = generate_slides(course, lesson, idx, total, meta, d)
    print("[media] slides ready", flush=True)

    # 2) audio
    async def audio_job(course: dict, lesson: dict) -> None:
        d = OUT / course["id"]
        mp3 = d / f"{lesson['id']}.mp3"
        if mp3.exists() and not args.force and mp3.stat().st_size > 2000:
            return
        voice = "zh-CN-XiaoxiaoNeural" if course["stageId"] in ("primary", "junior") else "zh-CN-YunxiNeural"
        await synth_audio(lesson["narration"], voice, mp3)

    if not args.skip_audio:
        async def run_audio() -> None:
            sem = asyncio.Semaphore(4)

            async def guarded(c: dict, l: dict) -> None:
                async with sem:
                    for attempt in range(3):
                        try:
                            await audio_job(c, l)
                            return
                        except Exception as exc:  # noqa: BLE001
                            if attempt == 2:
                                raise
                            print(f"[media] retry audio {l['id']}: {exc}", flush=True)
                            await asyncio.sleep(1)

            await asyncio.gather(*(guarded(c, l) for c, l, *_ in jobs))

        asyncio.run(run_audio())
        print("[media] narration ready", flush=True)

    # 3) videos
    if args.skip_video:
        return

    def video_job(course: dict, lesson: dict) -> str:
        d = OUT / course["id"]
        mp4 = d / f"{lesson['id']}.mp4"
        mp3 = d / f"{lesson['id']}.mp3"
        if mp4.exists() and not args.force and mp4.stat().st_size > 20_000:
            return f"skip {mp4.name}"
        audio_dur = probe_duration(mp3)
        total = max(audio_dur + 1.6, 8.0)
        build_video(slide_map[(course["id"], lesson["id"])], mp3, mp4, total, force=args.force)
        return f"done {mp4.name} {mp4.stat().st_size // 1024}KB {total:.1f}s"

    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = {pool.submit(video_job, c, l): (c, l) for c, l, *_ in jobs}
        done = 0
        for fut in as_completed(futures):
            done += 1
            c, l = futures[fut]
            try:
                print(f"[{done}/{len(jobs)}] {c['id']}/{fut.result()}", flush=True)
            except Exception as exc:  # noqa: BLE001
                print(f"[{done}/{len(jobs)}] FAILED {c['id']}/{l['id']}: {exc}", flush=True)
                raise

    # 4) move intermediate slides and mp3 out of public/ to keep build output lean
    archive = ROOT / ".tmp" / "media-intermediate"
    for course in seed["courses"]:
        if args.only and course["id"] != args.only:
            continue
        d = OUT / course["id"]
        for lesson in course["lessons"]:
            for i in (1, 2, 3):
                p = d / f"{lesson['id']}_slide{i}.png"
                if p.exists():
                    target = archive / course["id"] / p.name
                    target.parent.mkdir(parents=True, exist_ok=True)
                    shutil.move(str(p), str(target))
            mp3 = d / f"{lesson['id']}.mp3"
            if mp3.exists():
                target = archive / course["id"] / mp3.name
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.move(str(mp3), str(target))
    print("[media] all done", flush=True)


if __name__ == "__main__":
    main()
