# =============================================================================
# generate_demo_media.py - richer, per-module synthetic demo evidence
# =============================================================================
# Writes REAL files into frontend/public/demo/files/generated/ and a typed
# manifest into frontend/src/services/demo/generatedMedia.generated.ts.
# The demo API then exposes them as evidence of the first demo investigation,
# so every module page has several DIFFERENT files to analyse.
#
#   python scripts/generate_demo_media.py
#
# Content is synthetic by construction and embeds the educational notice.
# =============================================================================

from __future__ import annotations

import hashlib
import io
import json
import math
import random
import struct
import sys
import zipfile
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
REPO = SCRIPTS.parent
PUBLIC_DIR = REPO / "frontend" / "public" / "demo" / "files" / "generated"
TS_OUT = REPO / "frontend" / "src" / "services" / "demo" / "generatedMedia.generated.ts"

sys.path.insert(0, str(SCRIPTS))
from india_case_lib import (  # noqa: E402
    NOTICE_ASCII,
    NOTICE_TEXT,
    csv_file,
    json_file,
    log_file,
    png_file,
    scene_pixels,
    sha256_of,
    txt_file,
)

COLLECTED_AT = "2026-01-10T09:00:00+00:00"


def deterministic_uuid(seed: str) -> str:
    digest = hashlib.sha256(seed.encode()).hexdigest()
    return f"{digest[0:8]}-{digest[8:12]}-4{digest[13:16]}-9{digest[17:20]}-{digest[20:32]}"


# ---------------------------------------------------------------------------
# Audio: varied tone patterns (different duration / gaps / clipping)
# ---------------------------------------------------------------------------
def wav_tone(
    seconds: float,
    freqs: list[float],
    silence_plan: list[tuple[float, float]],
    rate: int = 16000,
    clip: bool = False,
) -> bytes:
    total = int(seconds * rate)
    samples: list[int] = []
    rng = random.Random(len(freqs) * 7 + int(seconds))
    for i in range(total):
        t = i / rate
        value = 0.0
        for j, freq in enumerate(freqs):
            value += (0.22 if not clip else 0.55) * math.sin(2 * math.pi * freq * t + j)
        value += 0.01 * rng.uniform(-1, 1)
        if clip:
            value *= 1.25
        for start, end in silence_plan:
            if start <= t <= end:
                value = 0.002 * rng.uniform(-1, 1)
        samples.append(int(max(-1.0, min(1.0, value)) * 32000))
    data = b"".join(struct.pack("<h", s) for s in samples)

    def chunk(cid: bytes, payload: bytes) -> bytes:
        pad = b"\x00" if len(payload) % 2 else b""
        return cid + struct.pack("<I", len(payload)) + payload + pad

    fmt = struct.pack("<HHIIHH", 1, 1, rate, rate * 2, 2, 16)
    info_payload = b"INFO" + b"INAM" + struct.pack("<I", len(NOTICE_ASCII) + 1) + NOTICE_ASCII.encode() + b"\x00"
    if len(NOTICE_ASCII) + 1 % 2:
        info_payload += b"\x00"
    body = b"WAVE" + chunk(b"fmt ", fmt) + chunk(b"LIST", info_payload) + chunk(b"data", data)
    return b"RIFF" + struct.pack("<I", len(body)) + body


# ---------------------------------------------------------------------------
# APK: real ZIP with binary-manifest string pool + fake dex header/strings
# ---------------------------------------------------------------------------
def string_pool(strings: list[str]) -> bytes:
    parts, offsets, data_len = [], [], 0
    for s in strings:
        raw = s.encode("utf-8")
        chunk = bytes([len(raw), len(raw)]) + raw + b"\x00"
        offsets.append(data_len)
        parts.append(chunk)
        data_len += len(chunk)
    offsets_buf = b"".join(struct.pack("<I", o) for o in offsets)
    strings_data = b"".join(parts)
    header_size = 28
    strings_start = header_size + len(offsets_buf)
    head = struct.pack("<HHIIIIII", 0x0001, header_size, strings_start + len(strings_data),
                       len(strings), 0, 0x100, strings_start, 0)
    return head + offsets_buf + strings_data


def manifest_xml(strings: list[str]) -> bytes:
    pool = string_pool(strings)
    return struct.pack("<HHI", 0x0003, 8, 8 + len(pool)) + pool


def dex_blob(strings: list[str], classes: int, methods: int) -> bytes:
    header = bytearray(112)
    header[0:8] = b"dex\n035\x00"
    struct.pack_into("<I", header, 56, len(strings) * 3)
    struct.pack_into("<I", header, 88, methods)
    struct.pack_into("<I", header, 96, classes)
    return bytes(header) + b"".join(s.encode() + b"\x00" for s in strings)


def build_apk(manifest_strings: list[str], dex_strings: list[str], classes: int, methods: int) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_STORED) as zf:
        zf.writestr("AndroidManifest.xml", manifest_xml(manifest_strings))
        zf.writestr("classes.dex", dex_blob(dex_strings, classes, methods))
        zf.writestr("classes2.dex", dex_blob(dex_strings[:2], max(1, classes // 3), max(1, methods // 3)))
        zf.writestr("META-INF/CERT.RSA", b"SYNTHETIC-CERT-" + NOTICE_ASCII.encode())
        zf.writestr("res/layout/main.xml", b"<xml/>")
        zf.writestr("assets/notice.txt", NOTICE_TEXT.encode())
    return buf.getvalue()


# ---------------------------------------------------------------------------
# Build the media set
# ---------------------------------------------------------------------------
def main() -> int:
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    entries: list[dict] = []

    def add(module: str, filename: str, mime: str, data: bytes) -> None:
        path = PUBLIC_DIR / filename
        path.write_bytes(data)
        entries.append({
            "id": deterministic_uuid(filename),
            "module": module,
            "filename": filename,
            "mime": mime,
            "size": len(data),
            "sha256": sha256_of(data),
            "path": f"demo/files/generated/{filename}",
        })

    # --- VoiceProof: three different WAVs -----------------------------------
    add("voiceproof", "vp_interview_a.wav", "audio/wav",
        wav_tone(9.0, [220.0, 330.0], [(2.0, 3.2), (6.5, 7.4)]))
    add("voiceproof", "vp_interview_b.wav", "audio/wav",
        wav_tone(4.5, [520.0], [], clip=True))
    add("voiceproof", "vp_hold_music.wav", "audio/wav",
        wav_tone(7.0, [440.0, 660.0, 880.0], [(0.0, 0.8), (3.5, 6.2)]))

    # --- DeepTrace: different scenes (one copy-move) -------------------------
    for name, seed, forged in [
        ("dt_scene_clean.png", 3, False),
        ("dt_scene_tampered.png", 5, True),
        ("dt_wide_shot.png", 9, False),
    ]:
        width, height = (384, 288) if name != "dt_wide_shot.png" else (512, 320)
        pixels, _ = scene_pixels(width, height, seed=seed, with_copy_region=forged)
        add("deeptrace", name, "image/png", png_file(width, height, pixels))

    # a real JPEG from the same scene family (OpenCV writer, COM notice)
    import cv2
    import numpy as np

    pixels, _ = scene_pixels(320, 240, seed=13, with_copy_region=False)
    arr = np.array(pixels, dtype=np.uint8).reshape(240, 320, 3)
    arr = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)
    ok, jpg = cv2.imencode(".jpg", arr, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
    if ok:
        data = jpg.tobytes()
        comment = NOTICE_ASCII.encode()
        marker = b"\xff\xfe" + struct.pack(">H", len(comment) + 2) + comment
        add("deeptrace", "dt_counter_photo.jpg", "image/jpeg", data[:2] + marker + data[2:])

    # --- CyberSleuth: bigger text artefacts ----------------------------------
    log_lines = []
    for i in range(180):
        minute = i % 60
        hour = 2 + (i // 60)
        kind = ["INFO", "WARN", "ERROR"][i % 7 == 0 and 2 or (i % 3 == 0 and 1 or 0)]
        src = f"10.20.3.{i % 12}"
        dst = f"203.0.113.{10 + (i % 40)}"
        log_lines.append(
            f"2025-11-{8 + (i // 90):02d}T{hour:02d}:{minute:02d}:{(i * 7) % 60:02d}Z {kind} "
            f"session={i:04d} src={src} dst={dst} port={[443, 22, 8080][i % 3]} "
            f"user=svc_{i % 5} action={'deny' if i % 5 == 0 else 'allow'} bytes={1200 + i * 37}"
        )
    add("cybersleuth", "cs_gateway.log", "text/plain", log_file("Synthetic gateway export", log_lines))

    add("cybersleuth", "cs_entities.json", "application/json", json_file({
        "case_ref": "SYNTH-DEMO-ENT",
        "entities": {
            "emails": ["ops@synthetic-mail.invalid", "alert@soc-synth.invalid", "vendor@archive.invalid"],
            "urls": ["http://login-synth.invalid/verify", "https://files.invalid/dl/notes"],
            "ips": ["198.51.100.14", "198.51.100.15", "203.0.113.90"],
            "phones": ["+91-90000-01001", "+91-90000-01002"],
        },
        "first_seen": "2025-11-08T02:10:00Z",
        "last_seen": "2025-11-09T23:59:00Z",
    }))

    add("cybersleuth", "cs_transactions.csv", "text/csv", csv_file(
        ["txn_id", "timestamp", "payer", "payee", "amount_inr", "channel", "reference"],
        [
            [f"TX-{i:04d}", f"2025-11-0{8 + i % 2}T{9 + i % 10:02d}:{(i * 11) % 60:02d}:00Z",
             f"SYNTH-PAYER-{i % 4}", f"SYNTH-PAYEE-{i % 3}", f"{1500 + i * 233}",
             ["UPI", "NEFT", "IMPS"][i % 3], f"REF-SYNTH-{8000 + i}"]
            for i in range(25)
        ],
    ))

    add("cybersleuth", "cs_notes.txt", "text/plain", txt_file(
        "Synthetic analyst notes for text-engine exercises.",
        "Contact: analyst@synthetic-mail.invalid, backup +91-90000-01003.",
        "Test card used to exercise the Luhn check: 4111 1111 1111 1111 (well-known test number, not a real card).",
        "Timeline anchors: 2025-11-08T02:10:00Z first alert, 2025-11-09T23:59:00Z last event.",
        "Indicator phrase in context: credential harvesting page hosted at http://login-synth.invalid/verify.",
    ))

    # --- SpyTrace: two different real APK/ZIP containers --------------------
    add("spytrace", "st_camera_apk.apk", "application/vnd.android.package-archive",
        build_apk(
            ["android.permission.INTERNET", "android.permission.CAMERA",
             "com.synth.camera.MainActivity", "com.synth.camera.CameraService"],
            ["Landroid/hardware/Camera;", "http://api.synth-camera.invalid/v2", "normal"],
            classes=18, methods=64,
        ))
    add("spytrace", "st_smsx_apk.apk", "application/vnd.android.package-archive",
        build_apk(
            ["android.permission.INTERNET", "android.permission.SEND_SMS", "android.permission.READ_SMS",
             "android.permission.READ_CONTACTS", "android.permission.RECEIVE_BOOT_COMPLETED",
             "android.permission.SYSTEM_ALERT_WINDOW", "android.permission.ACCESSIBILITY_SERVICE",
             "com.synth.smsx.MainActivity", "com.synth.smsx.SmsService", "com.synth.smsx.BootReceiver"],
            ["Landroid/telephony/SmsManager;", "Ljava/lang/Runtime;->exec",
             "Ldalvik/system/DexClassLoader;", "http://c2.synth-smsx.invalid/gate", "192.0.2.77"],
            classes=41, methods=120,
        ))

    # --- manifest module -----------------------------------------------------
    lines = [
        "// =============================================================================",
        "// GENERATED by scripts/generate_demo_media.py - do not edit by hand.",
        "// Synthetic demo media for the four forensic module pages. Every entry is a",
        "// REAL file on disk under frontend/public/demo/files/generated/ with its",
        "// actual size and SHA-256.",
        "// =============================================================================",
        "",
        "export interface GeneratedMedia {",
        "  id: string",
        "  module: 'deeptrace' | 'voiceproof' | 'spytrace' | 'cybersleuth'",
        "  filename: string",
        "  mime: string",
        "  size: number",
        "  sha256: string",
        "  path: string",
        "}",
        "",
        "export const GENERATED_MEDIA: GeneratedMedia[] = [",
    ]
    for entry in entries:
        lines.append("  {")
        for key in ("id", "module", "filename", "mime", "path"):
            lines.append(f"    {key}: {json.dumps(entry[key])},")
        lines.append(f"    size: {entry['size']},")
        lines.append(f"    sha256: {json.dumps(entry['sha256'])},")
        lines.append("  },")
    lines += ["]", ""]
    TS_OUT.write_text("\n".join(lines), encoding="utf-8")

    print(f"Wrote {len(entries)} demo media files to {PUBLIC_DIR}")
    print(f"Manifest: {TS_OUT}")
    for entry in entries:
        print(f"  {entry['module']:11s} {entry['filename']:24s} {entry['size']:>8d} B  {entry['sha256'][:12]}…")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
