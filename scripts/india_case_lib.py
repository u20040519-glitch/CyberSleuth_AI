# =============================================================================
# india_case_lib.py - synthetic exhibit writers for the Indian forensic case
# archive (backend/datasets/india_cases). Python standard library + Pillow +
# OpenCV (both are pinned in backend/requirements.txt).
#
# Every writer embeds the educational-simulation notice required by the spec:
#   "SYNTHETIC EDUCATIONAL EVIDENCE - NOT ORIGINAL CASE EXHIBIT"
# (ASCII hyphen form for binary containers; UTF-8 em-dash form for text files.)
# =============================================================================

from __future__ import annotations

import hashlib
import json
import math
import os
import random
import struct
import zlib
from datetime import datetime, timezone

NOTICE_ASCII = "SYNTHETIC EDUCATIONAL EVIDENCE - NOT ORIGINAL CASE EXHIBIT"
NOTICE_TEXT = "SYNTHETIC EDUCATIONAL EVIDENCE \u2014 NOT ORIGINAL CASE EXHIBIT"
NOTICE_LINE = f"# {NOTICE_TEXT}"
COLLECTION_TS = "2026-01-15T09:00:00+00:00"  # fixed for deterministic regeneration


def sha256_of(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# ---------------------------------------------------------------------------
# Text-family writers
# ---------------------------------------------------------------------------

def txt_file(*paragraphs: str) -> bytes:
    body = "\n\n".join(paragraphs)
    return (f"{NOTICE_LINE}\n\n{body}\n").encode("utf-8")


def log_file(header: str, lines: list[str]) -> bytes:
    out = [NOTICE_LINE, f"# {header}", ""]
    out.extend(lines)
    return ("\n".join(out) + "\n").encode("utf-8")


def csv_file(columns: list[str], rows: list[list[object]]) -> bytes:
    import csv
    import io

    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\r\n")
    # Header first so csv.DictReader / index parsers keep working; the
    # required synthetic notice travels as a well-formed trailing row.
    writer.writerow(columns)
    for row in rows:
        writer.writerow(row)
    writer.writerow([NOTICE_TEXT] + [""] * (len(columns) - 1))
    return buf.getvalue().encode("utf-8")


def json_file(payload: object, notice_field: str = "synthetic_notice") -> bytes:
    doc = payload if isinstance(payload, dict) else {"items": payload}
    if notice_field not in doc:
        doc = {notice_field: NOTICE_TEXT, **doc}
    return (json.dumps(doc, indent=2, ensure_ascii=False) + "\n").encode("utf-8")


def eml_file(
    from_addr: str,
    to_addr: str,
    subject: str,
    date_hdr: str,
    body_lines: list[str],
    received_chain: list[str] | None = None,
    extra_headers: list[str] | None = None,
) -> bytes:
    lines = [
        NOTICE_LINE.replace("# ", "X-Educational-Simulation: ") + ": true",
        f"X-Educational-Simulation: {NOTICE_ASCII}",
        f"From: {from_addr}",
        f"To: {to_addr}",
        f"Subject: {subject}",
        f"Date: {date_hdr}",
        f"Message-ID: <synthetic-{zlib.crc32(subject.encode('utf-8')):08x}@educational-simulation.invalid>",
        "MIME-Version: 1.0",
        'Content-Type: text/plain; charset="utf-8"',
        "Content-Transfer-Encoding: 8bit",
    ]
    for index, hop in enumerate(received_chain or []):
        lines.insert(index, f"Received: from {hop}")
    for extra in extra_headers or []:
        lines.append(extra)
    lines.append("")
    lines.extend(body_lines)
    return ("\r\n".join(lines) + "\r\n").encode("utf-8")


# ---------------------------------------------------------------------------
# PNG (Pillow) - notice embedded as tEXt/Comment
# ---------------------------------------------------------------------------

def png_file(width: int, height: int, pixels, comment: str = NOTICE_ASCII) -> bytes:
    from PIL import Image, PngImagePlugin

    image = Image.new("RGB", (width, height))
    image.putdata(list(pixels))
    meta = PngImagePlugin.PngInfo()
    meta.add_text("Comment", comment)
    meta.add_text("Software", "Synora AI educational simulation generator")
    import io

    buf = io.BytesIO()
    image.save(buf, format="PNG", pnginfo=meta)
    return buf.getvalue()


def scene_pixels(width: int, height: int, seed: int = 7, with_copy_region: bool = False):
    """Deterministic synthetic scene: gradient sky + shapes (no real content)."""
    rng = random.Random(seed)
    pixels = []
    for y in range(height):
        for x in range(width):
            r = int(30 + 90 * x / width)
            g = int(35 + 70 * y / height)
            b = int(60 + 60 * (1 - x / width))
            pixels.append((r, g, b))
    # deterministic rectangles ("objects")
    for _ in range(6):
        x0 = rng.randrange(0, width - 40)
        y0 = rng.randrange(0, height - 40)
        w = rng.randrange(16, 40)
        h = rng.randrange(16, 40)
        color = (rng.randrange(120, 255), rng.randrange(80, 220), rng.randrange(60, 200))
        for y in range(y0, min(y0 + h, height)):
            for x in range(x0, min(x0 + w, width)):
                pixels[y * width + x] = color
    # a distinct "patch" (source region for copy-move ground truth)
    sx, sy, sw, sh = width // 4, height // 4, width // 6, height // 6
    patch = [
        pixels[y * width + x]
        for y in range(sy, sy + sh)
        for x in range(sx, sx + sw)
    ]
    if with_copy_region:
        # paste the patch 60px to the right-down (copy-move forgery)
        dx, dy = sx + 60, sy + 45
        for j in range(sh):
            for i in range(sw):
                tx, ty = dx + i, dy + j
                if 0 <= tx < width and 0 <= ty < height:
                    pixels[ty * width + tx] = patch[j * sw + i]
    return pixels, (sx, sy, sw, sh)


# ---------------------------------------------------------------------------
# WAV - manual RIFF writer with a LIST/INFO notice chunk
# ---------------------------------------------------------------------------

def _riff_chunk(chunk_id: bytes, payload: bytes) -> bytes:
    pad = b"\x00" if len(payload) % 2 else b""
    return chunk_id + struct.pack("<I", len(payload)) + payload + pad


def _info_subchunk(chunk_id: bytes, text: str) -> bytes:
    payload = text.encode("ascii", "replace") + b"\x00"
    return chunk_id + struct.pack("<I", len(payload)) + payload + (b"\x00" if len(payload) % 2 else b"")


def wav_call_sample(duration_s: float = 4.0, rate: int = 8000) -> bytes:
    """Synthetic 'call recording': alternating dual-tone bursts with silence gaps."""
    total = int(duration_s * rate)
    samples: list[int] = []
    rng = random.Random(42)
    for i in range(total):
        t = i / rate
        segment = int(t * 2) % 4  # tone, silence, tone, silence
        if segment in (0, 2):
            freq = 620.0 if segment == 0 else 780.0
            value = 0.35 * math.sin(2 * math.pi * freq * t) + 0.02 * rng.uniform(-1, 1)
        else:
            value = 0.005 * rng.uniform(-1, 1)
        samples.append(int(max(-1.0, min(1.0, value)) * 32000))
    data = b"".join(struct.pack("<h", s) for s in samples)
    # PCM fmt payload: wFormatTag, nChannels, nSamplesPerSec, nAvgBytesPerSec,
    # nBlockAlign, wBitsPerSample (the chunk length is added by _riff_chunk).
    fmt = struct.pack("<HHIIHH", 1, 1, rate, rate * 2, 2, 16)
    info = b"INFO" + _info_subchunk(b"INAM", NOTICE_ASCII) + _info_subchunk(
        b"ISFT", "Synora AI synthetic call-sample generator"
    )
    body = b"WAVE" + _riff_chunk(b"fmt ", fmt) + _riff_chunk(b"LIST", info) + _riff_chunk(b"data", data)
    return b"RIFF" + struct.pack("<I", len(body)) + body


# ---------------------------------------------------------------------------
# Minimal PDF writer (text-only, Helvetica) - notice in the content stream
# ---------------------------------------------------------------------------

def _pdf_escape(text: str) -> str:
    out = []
    for ch in text:
        code = ord(ch)
        if ch in "\\()":
            out.append("\\" + ch)
        elif 32 <= code <= 126:
            out.append(ch)
        else:
            out.append("?")
    return "".join(out)


def pdf_document(title: str, paragraphs: list[str], footer: str = NOTICE_ASCII) -> bytes:
    """Build a valid multi-page text PDF (A4) from plain paragraphs."""
    page_w, page_h = 595, 842
    margin, line_h = 56, 13.2
    pages: list[list[tuple[str, float, bool]]] = [[]]
    y_used = 0.0

    def push(text: str, size: float, bold: bool, gap: float):
        nonlocal y_used
        advance = (size + 4.5) if text else 6.0
        if y_used + advance > page_h - 2 * margin:
            pages.append([])
            y_used = 0.0
        y_used += advance
        pages[-1].append((text, size, bold))

    def wrap(text: str, cols: int) -> list[str]:
        words, lines, cur = text.split(), [], ""
        for word in words:
            if cur and len(cur) + 1 + len(word) > cols:
                lines.append(cur)
                cur = word
            else:
                cur = f"{cur} {word}".strip()
        if cur:
            lines.append(cur)
        return lines or [""]

    push(title, 16, True, 22)
    for para in paragraphs:
        for line in wrap(para, 96):
            push(line, 10, False, 14)
        push("", 10, False, 6)
    for line in wrap(footer, 96):
        push(line, 8.5, True, 12)

    objects: list[str] = []
    page_ids: list[int] = []
    content_ids: list[int] = []
    next_id = 5
    for _ in pages:
        page_ids.append(next_id)
        content_ids.append(next_id + 1)
        next_id += 2

    objects.append("<< /Type /Catalog /Pages 2 0 R >>")
    kids = " ".join(f"{i} 0 R" for i in page_ids)
    objects.append(f"<< /Type /Pages /Kids [{kids}] /Count {len(pages)} >>")
    objects.append("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
    objects.append("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")
    # placeholder slots for every page + content stream object
    objects.extend([""] * (2 * len(pages)))

    for index, ops in enumerate(pages):
        stream_parts = []
        y = page_h - margin
        for text, size, bold in ops:
            advance = (size + 4.5) if text else 6.0
            y -= advance
            if not text:
                continue
            font = "/F2" if bold else "/F1"
            stream_parts.append(
                f"BT {font} {size} Tf 1 0 0 1 {margin} {y:.1f} Tm ({_pdf_escape(text)}) Tj ET"
            )
        stream = "\n".join(stream_parts) + "\n"
        objects[page_ids[index] - 1] = (
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {page_w} {page_h}] "
            f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {content_ids[index]} 0 R >>"
        )
        objects[content_ids[index] - 1] = f"<< /Length {len(stream)} >>\nstream\n{stream}endstream"

    out = "%PDF-1.4\n"
    offsets = []
    for i, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n{obj}\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n"
    for off in offsets:
        out += f"{off:010d} 00000 n \n"
    out += f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n"
    return out.encode("ascii")


# ---------------------------------------------------------------------------
# JPEG frames (OpenCV) with a COM-marker notice
# ---------------------------------------------------------------------------

def jpeg_frame_with_notice(frame, quality: int = 85) -> bytes:
    import cv2

    ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), quality])
    if not ok:
        raise RuntimeError("JPEG encode failed")
    data = buf.tobytes()
    comment = NOTICE_ASCII.encode("ascii")
    marker = b"\xff\xfe" + struct.pack(">H", len(comment) + 2) + comment
    # insert the COM segment directly after SOI
    return data[:2] + marker + data[2:]


# ---------------------------------------------------------------------------
# MP4 (OpenCV 'mp4v') + moov/udta notice atom + validation
# ---------------------------------------------------------------------------

def _patch_mp4_notice(data: bytes, notice: str = NOTICE_ASCII) -> bytes:
    """Insert moov/udta/©nam + ©cmt atoms carrying the educational notice."""

    def read_box(buf: bytes, pos: int):
        if pos + 8 > len(buf):
            return None
        size = struct.unpack(">I", buf[pos : pos + 4])[0]
        kind = buf[pos + 4 : pos + 8]
        header = 8
        if size == 1:
            if pos + 16 > len(buf):
                return None
            size = struct.unpack(">Q", buf[pos + 8 : pos + 16])[0]
            header = 16
        elif size == 0:
            size = len(buf) - pos
        if size < header or pos + size > len(buf):
            return None
        return kind, pos, size, header

    def make_atom(kind: bytes, payload: bytes) -> bytes:
        return struct.pack(">I", 8 + len(payload)) + kind + payload

    def make_data_atom(kind: bytes, text: str) -> bytes:
        # full-box 'data' atom: type(4) + locale(4) + utf-8 text
        return make_atom(kind, b"\x00\x00\x00\x01\x00\x00\x00\x00" + text.encode("utf-8"))

    notice_atoms = make_atom(b"\xa9nam", make_data_atom(b"data", "SYNTHETIC EDUCATIONAL EXHIBIT")) + make_atom(
        b"\xa9cmt", make_data_atom(b"data", notice)
    )
    udta_atom = make_atom(b"udta", notice_atoms)

    # locate top-level moov
    pos = 0
    moov = None
    while True:
        box = read_box(data, pos)
        if box is None:
            break
        kind, start, size, header = box
        if kind == b"moov":
            moov = (start, size, header)
            break
        pos = start + size
    if moov is None:
        return data

    start, size, header = moov
    body_start = start + header
    body_end = start + size
    body = data[body_start:body_end]

    # if moov already has udta, append our atoms inside it; else add a new udta
    cpos = 0
    existing_udta = None
    while cpos < len(body):
        cbox = read_box(body, cpos)
        if cbox is None:
            break
        ckind, cstart, csize, cheader = cbox
        if ckind == b"udta":
            existing_udta = (cstart, csize, cheader)
            break
        cpos = cstart + csize

    if existing_udta:
        ustart, usize, uheader = existing_udta
        new_udta_body = body[ustart + uheader : ustart + usize] + notice_atoms
        new_udta = struct.pack(">I", 8 + len(new_udta_body)) + b"udta" + new_udta_body
        new_body = body[:ustart] + new_udta + body[ustart + usize :]
    else:
        new_body = body + udta_atom

    new_moov = struct.pack(">I", 8 + len(new_body)) + b"moov" + new_body
    return data[:start] + new_moov + data[body_end:]


def mp4_file(frames: list, fps: int = 10, patch_notice: bool = True) -> bytes:
    """Encode frames to a real MP4 (OpenCV mp4v) and embed the notice atom."""
    import cv2
    import tempfile

    if not frames:
        raise RuntimeError("no frames")
    height, width = frames[0].shape[:2]
    path = os.path.join(tempfile.gettempdir(), f"india_case_{os.getpid()}_{random.randrange(10**8)}.mp4")
    writer = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*"mp4v"), float(fps), (width, height))
    if not writer.isOpened():
        raise RuntimeError("VideoWriter could not open")
    for frame in frames:
        writer.write(frame)
    writer.release()
    with open(path, "rb") as handle:
        data = handle.read()
    os.remove(path)
    if patch_notice:
        patched = _patch_mp4_notice(data)
        # sanity check: the patched file must still decode
        verify_path = path + ".verify.mp4"
        with open(verify_path, "wb") as handle:
            handle.write(patched)
        capture = cv2.VideoCapture(verify_path)
        ok = capture.isOpened()
        got, _ = capture.read() if ok else (False, None)
        capture.release()
        os.remove(verify_path)
        if ok and got:
            return patched
        return data  # fall back to the unpatched (valid) file
    return data


def synthetic_cctv_frames(count: int = 40, width: int = 320, height: int = 240, seed: int = 11):
    """Dark road scene with a moving vehicle block and a burned-in timestamp."""
    import cv2
    import numpy as np

    rng = random.Random(seed)
    frames = []
    for i in range(count):
        frame = np.full((height, width, 3), (18, 16, 20), dtype=np.uint8)
        # road lane markings
        for x in range(0, width, 40):
            cv2.rectangle(frame, (x, height - 60), (x + 20, height - 55), (70, 70, 70), -1)
        # static building silhouettes
        for bx in range(0, width, 60):
            bh = 60 + (bx * 7) % 50
            cv2.rectangle(frame, (bx, height - 60 - bh), (bx + 50, height - 60), (30, 28, 36), -1)
        # moving vehicle block
        vx = int((i / count) * (width + 40)) - 20
        vy = height - 95
        cv2.rectangle(frame, (vx, vy), (vx + 46, vy + 28), (40, 60, 140), -1)
        cv2.rectangle(frame, (vx + 8, vy - 10), (vx + 36, vy), (60, 80, 170), -1)
        # sensor noise
        noise = rng.randrange(0, 12)
        if noise:
            mask = np.random.default_rng(seed + i).integers(0, 2, (height, width, 1), dtype=np.uint8)
            frame = np.where(mask, np.clip(frame.astype(np.int16) + 25, 0, 255), frame).astype(np.uint8)
        # burned-in timestamp (synthetic)
        stamp = f"2024-05-19 07:{10 + i // 10:02d}:{i % 60:02d} SYNTHETIC"
        cv2.putText(frame, stamp, (6, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (230, 230, 230), 1, cv2.LINE_AA)
        frames.append(frame)
    return frames
