# =============================================================================
# validate_india_cases.py - automated validation for the Indian forensic case
# archive (Part 4/5 acceptance checks). Exit code 0 = all checks pass.
#
#   python scripts/validate_india_cases.py
#
# Checks per case:
#   1. required pack files exist (case_info.json, evidence_manifest.json,
#      expected_results.json, README.md, evidence/, analysis/analysis_plan.json)
#   2. every manifest SHA-256 matches the actual file bytes
#   3. manifest covers every file on disk (no extras, no missing)
#   4. synthetic evidence files carry the synthetic-evidence notice;
#      public-dataset files instead carry a source_type + source_url
#   5. JSON parses; EXPECTED/VERIFIED/SYNTHETIC/SIMULATED classes stay separate
#   6. binary magic bytes are valid for png / jpg / wav / pdf / mp4
#   7. README contains the banner
#   8. frontend/public mirror is byte-identical to backend tree
# =============================================================================

from __future__ import annotations

import hashlib
import json
import struct
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = REPO_ROOT / "backend" / "datasets" / "india_cases"
FRONTEND_ROOT = REPO_ROOT / "frontend" / "public" / "datasets" / "india_cases"

NOTICE_ASCII = "SYNTHETIC EDUCATIONAL EVIDENCE - NOT ORIGINAL CASE EXHIBIT"
NOTICE_TEXT = "SYNTHETIC EDUCATIONAL EVIDENCE \u2014 NOT ORIGINAL CASE EXHIBIT"
BANNER = "EDUCATIONAL CASE SIMULATION"

REQUIRED_FILES = [
    "case_info.json",
    "evidence_manifest.json",
    "expected_results.json",
    "README.md",
    "analysis/analysis_plan.json",
]

EXPECTED_CASES = [
    "IN-DATA-001",
    "IN-DATA-002",
    "IN-DATA-003",
    "IN-DATA-004",
    "IN-DATA-005",
    "IN-DATA-006",
    "IN-DATA-007",
    "IN-DATA-008",
    "IN-DATA-009",
]

SEPARATION_KEYS = [
    "VERIFIED_PUBLIC_FACTS",
    "SYNTHETIC_TRAINING_EVIDENCE",
    "SIMULATED_ANALYSIS_RESULTS",
    "EXPECTED_TEST_RESULTS",
]

errors: list[str] = []
warnings: list[str] = []
passed = 0


def check(ok: bool, message: str) -> bool:
    global passed
    if ok:
        passed += 1
    else:
        errors.append(message)
    return ok


def sha256_of(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate_magic(path: Path) -> bool:
    """Structural sanity for binary formats (not just extension matching)."""
    data = path.read_bytes()
    suffix = path.suffix.lower()
    if suffix == ".png":
        return data[:8] == b"\x89PNG\r\n\x1a\n" and b"IEND" in data[-32:]
    if suffix in (".jpg", ".jpeg"):
        return data[:2] == b"\xff\xd8" and data[-2:] == b"\xff\xd9"
    if suffix == ".wav":
        return data[:4] == b"RIFF" and data[8:12] == b"WAVE"
    if suffix == ".pdf":
        return data[:5] == b"%PDF-" and b"%%EOF" in data[-64:]
    if suffix == ".mp4":
        if data[4:8] != b"ftyp":
            return False
        # decode check via OpenCV when available
        try:
            import cv2
            import tempfile
            import os

            tmp = os.path.join(tempfile.gettempdir(), "validate_case_probe.mp4")
            with open(tmp, "wb") as handle:
                handle.write(data)
            cap = cv2.VideoCapture(tmp)
            ok = cap.isOpened()
            got, _ = cap.read() if ok else (False, None)
            cap.release()
            os.remove(tmp)
            return bool(ok and got)
        except Exception as exc:  # noqa: BLE001
            warnings.append(f"{path}: mp4 decode check skipped ({exc})")
            return True
    return True


def main() -> int:
    if not check(BACKEND_ROOT.is_dir(), f"missing archive root: {BACKEND_ROOT}"):
        print_report()
        return 1

    case_dirs = sorted(p for p in BACKEND_ROOT.iterdir() if p.is_dir())
    found_ids = [p.name for p in case_dirs]
    check(
        set(found_ids) == set(EXPECTED_CASES) and len(found_ids) == len(EXPECTED_CASES),
        f"case set mismatch: expected {EXPECTED_CASES}, found {found_ids}",
    )

    total_evidence = 0
    for case_dir in case_dirs:
        cid = case_dir.name
        for rel in REQUIRED_FILES:
            check((case_dir / rel).is_file(), f"{cid}: missing {rel}")

        manifest_path = case_dir / "evidence_manifest.json"
        if not manifest_path.is_file():
            continue
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            check(False, f"{cid}: evidence_manifest.json is not valid JSON ({exc})")
            continue

        entries = manifest.get("evidence", [])
        check(len(entries) > 0, f"{cid}: manifest has no evidence entries")
        total_evidence += len(entries)

        listed_paths: set[str] = set()
        for entry in entries:
            rel = entry.get("relative_path", "")
            listed_paths.add(rel)
            fpath = case_dir / rel
            if not check(fpath.is_file(), f"{cid}: manifest file missing on disk: {rel}"):
                continue
            actual = sha256_of(fpath)
            check(
                actual == entry.get("sha256"),
                f"{cid}: SHA-256 mismatch for {rel} (manifest {entry.get('sha256', '?')[:12]}..., actual {actual[:12]}...)",
            )
            check(
                fpath.stat().st_size == entry.get("file_size"),
                f"{cid}: size mismatch for {rel}",
            )
            data = fpath.read_bytes()
            if entry.get("is_synthetic") is True:
                check(
                    NOTICE_ASCII.encode() in data or NOTICE_TEXT.encode("utf-8") in data,
                    f"{cid}: synthetic notice missing in {rel}",
                )
            else:
                check(
                    entry.get("source_type") == "public-dataset" and bool(entry.get("source_url")),
                    f"{cid}: non-synthetic evidence must be marked public-dataset with a source: {rel}",
                )
            check(validate_magic(fpath), f"{cid}: invalid container structure: {rel}")
            check(
                entry.get("is_synthetic") is not None,
                f"{cid}: entry missing is_synthetic flag: {rel}",
            )
            check(
                isinstance(entry.get("compatible_analysis_modules"), list),
                f"{cid}: compatible_analysis_modules missing: {rel}",
            )

        # no unlisted files under evidence/
        evidence_root = case_dir / "evidence"
        actual_evidence = {
            str(p.relative_to(case_dir)).replace("\\", "/")
            for p in evidence_root.rglob("*")
            if p.is_file()
        } if evidence_root.is_dir() else set()
        check(
            actual_evidence == listed_paths,
            f"{cid}: evidence tree/manifest mismatch "
            f"(unlisted={sorted(actual_evidence - listed_paths)}, "
            f"missing={sorted(listed_paths - actual_evidence)})",
        )

        # separation of data classes
        expected_path = case_dir / "expected_results.json"
        if expected_path.is_file():
            try:
                expected = json.loads(expected_path.read_text(encoding="utf-8"))
                for key in SEPARATION_KEYS:
                    check(key in expected, f"{cid}: expected_results.json missing key {key}")
                check(
                    len(expected.get("EXPECTED_TEST_RESULTS", [])) > 0,
                    f"{cid}: EXPECTED_TEST_RESULTS empty",
                )
            except json.JSONDecodeError as exc:
                check(False, f"{cid}: expected_results.json invalid JSON ({exc})")

        info_path = case_dir / "case_info.json"
        if info_path.is_file():
            try:
                info = json.loads(info_path.read_text(encoding="utf-8"))
                check(BANNER in info.get("banner", ""), f"{cid}: banner missing in case_info.json")
                check(
                    info.get("case_id") == cid,
                    f"{cid}: case_info.json case_id mismatch",
                )
            except json.JSONDecodeError as exc:
                check(False, f"{cid}: case_info.json invalid JSON ({exc})")

        readme = case_dir / "README.md"
        if readme.is_file():
            text = readme.read_text(encoding="utf-8")
            check(BANNER in text, f"{cid}: README missing banner")
            check(NOTICE_TEXT in text, f"{cid}: README missing synthetic notice")

    # frontend mirror byte-identical
    if check(FRONTEND_ROOT.is_dir(), f"missing frontend mirror: {FRONTEND_ROOT}"):
        backend_files = {
            str(p.relative_to(BACKEND_ROOT)).replace("\\", "/"): p
            for p in BACKEND_ROOT.rglob("*")
            if p.is_file()
        }
        frontend_files = {
            str(p.relative_to(FRONTEND_ROOT)).replace("\\", "/"): p
            for p in FRONTEND_ROOT.rglob("*")
            if p.is_file()
        }
        check(
            set(backend_files) == set(frontend_files),
            "mirror file-set mismatch between backend and frontend trees",
        )
        mismatched = [
            rel
            for rel, p in backend_files.items()
            if rel in frontend_files
            and sha256_of(p) != sha256_of(frontend_files[rel])
        ]
        check(not mismatched, f"mirror byte mismatches: {mismatched[:5]}")

    print_report(total_evidence)
    return 1 if errors else 0


def print_report(total_evidence: int = 0) -> None:
    print("=" * 70)
    print("INDIAN FORENSIC CASE ARCHIVE - VALIDATION REPORT")
    print("=" * 70)
    print(f"Cases expected : {len(EXPECTED_CASES)}")
    print(f"Evidence files : {total_evidence}")
    print(f"Checks passed  : {passed}")
    print(f"Warnings       : {len(warnings)}")
    print(f"Errors         : {len(errors)}")
    if warnings:
        print("\nWARNINGS:")
        for item in warnings:
            print(f"  ! {item}")
    if errors:
        print("\nERRORS:")
        for item in errors:
            print(f"  x {item}")
        print("\nRESULT: FAIL")
    else:
        print("\nRESULT: PASS")


if __name__ == "__main__":
    raise SystemExit(main())
