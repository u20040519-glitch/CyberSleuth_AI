# =============================================================================
# run_case_engines.py - runs the EXISTING forensic engines against every
# evidence file in backend/datasets/india_cases and records the ACTUAL output
# in <case>/analysis/analysis_results.json.
#
#   python scripts/run_case_engines.py [--case IN-CYBER-001] [--all]
#
# Rules:
#   - results are whatever the engines really returned (status/findings);
#     nothing is invented, nothing is coerced to "success";
#   - EXPECTED_TEST_RESULTS in expected_results.json stays separate from this
#     file - this file is engine output only;
#   - correlation runs with explain=False so no AI layer is required.
# =============================================================================

from __future__ import annotations

import argparse
import json
import sys
import traceback
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT / "backend"))

CASES_ROOT = REPO_ROOT / "backend" / "datasets" / "india_cases"

MODULES: dict[str, object] = {}


def load_modules() -> dict[str, object]:
    global MODULES
    if MODULES:
        return MODULES
    from app.forensic.cybersleuth import analyzer as cybersleuth
    from app.forensic.deeptrace import analyzer as deeptrace
    from app.forensic.spytrace import analyzer as spytrace
    from app.forensic.voiceproof import analyzer as voiceproof

    MODULES = {
        "cybersleuth": cybersleuth,
        "deeptrace": deeptrace,
        "spytrace": spytrace,
        "voiceproof": voiceproof,
    }
    return MODULES


def run_case(case_dir: Path) -> dict:
    manifest = json.loads((case_dir / "evidence_manifest.json").read_text(encoding="utf-8"))
    modules = load_modules()
    analysis_dir = case_dir / "analysis"
    runs: list[dict] = []

    for entry in manifest["evidence"]:
        rel = entry["relative_path"]
        fpath = case_dir / rel
        for module_name in entry.get("compatible_analysis_modules", []):
            analyzer = modules.get(module_name)
            record: dict = {
                "evidence_id": entry["evidence_id"],
                "filename": entry["filename"],
                "relative_path": rel,
                "module": module_name,
                "ran_at": datetime.now(timezone.utc).isoformat(),
            }
            if analyzer is None:
                record.update({"status": "error", "error": f"unknown module {module_name}"})
                runs.append(record)
                continue
            try:
                options = {
                    "output_dir": str(analysis_dir / "artifacts" / module_name),
                    "case_id": manifest.get("case_id"),
                }
                result = analyzer.analyze(str(fpath), options)
                # Keep the real engine payload but trim huge blobs for storage.
                record["status"] = result.get("status", "unknown")
                record["module_result"] = {
                    k: v
                    for k, v in result.items()
                    if k not in ("raw_text", "text_excerpt")
                }
                findings = result.get("findings") or []
                record["finding_count"] = len(findings) if isinstance(findings, list) else None
            except Exception as exc:  # noqa: BLE001 - honest failure capture
                record.update(
                    {
                        "status": "error",
                        "error": f"{type(exc).__name__}: {exc}",
                        "traceback": traceback.format_exc(limit=4),
                    }
                )
            runs.append(record)

    # --- correlation over the collected analyses (deterministic, no AI) ------
    correlation: dict | None = None
    try:
        from app.correlation import engine as correlation_engine

        analyses = [
            {
                "module": r["module"],
                "evidence_id": r["evidence_id"],
                "result_data": r["module_result"],
            }
            for r in runs
            if r.get("module_result") and r.get("status") not in ("error", "failed")
        ]
        evidence_list = [
            {
                "id": e["evidence_id"],
                "original_filename": e["filename"],
                "file_size": e["file_size"],
                "mime_type": e["mime_type"],
                "sha256_hash": e["sha256"],
            }
            for e in manifest["evidence"]
        ]
        info = json.loads((case_dir / "case_info.json").read_text(encoding="utf-8"))
        import asyncio

        correlation = asyncio.run(
            correlation_engine.correlate(
                investigation={"id": manifest.get("case_id"), "title": info.get("name")},
                evidence=evidence_list,
                analyses=analyses,
                explain=False,
            )
        )
    except Exception as exc:  # noqa: BLE001
        correlation = {
            "status": "error",
            "error": f"{type(exc).__name__}: {exc}",
            "traceback": traceback.format_exc(limit=4),
        }

    summary = {
        "case_id": manifest.get("case_id"),
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "generator": "scripts/run_case_engines.py",
        "disclaimer": (
            "ACTUAL ENGINE OUTPUT from the existing CyberSleuth/Synora forensic modules. "
            "SYNTHETIC_TRAINING_EVIDENCE inputs; results describe only the synthetic corpus."
        ),
        "runs": runs,
        "run_count": len(runs),
        "status_counts": {},
        "correlation": correlation,
    }
    for r in runs:
        key = r.get("status", "unknown")
        summary["status_counts"][key] = summary["status_counts"].get(key, 0) + 1

    (analysis_dir / "analysis_results.json").write_text(
        json.dumps(summary, indent=2, ensure_ascii=False, default=str) + "\n",
        encoding="utf-8",
    )
    return summary


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--case", help="single case id")
    parser.add_argument("--all", action="store_true", help="run every case")
    args = parser.parse_args()

    if args.case:
        targets = [CASES_ROOT / args.case]
    else:
        targets = sorted(p for p in CASES_ROOT.iterdir() if p.is_dir())

    grand_errors = 0
    for case_dir in targets:
        if not case_dir.is_dir():
            print(f"  MISSING CASE: {case_dir.name}")
            grand_errors += 1
            continue
        try:
            summary = run_case(case_dir)
        except Exception as exc:  # noqa: BLE001
            print(f"  {case_dir.name}: RUNNER FAILURE {type(exc).__name__}: {exc}")
            grand_errors += 1
            continue
        corr = summary.get("correlation") or {}
        corr_status = corr.get("status", "ok") if isinstance(corr, dict) else "ok"
        timeline_len = len(corr.get("timeline", [])) if isinstance(corr, dict) else 0
        conn_len = len(corr.get("connections", [])) if isinstance(corr, dict) else 0
        print(
            f"  {summary['case_id']}: {summary['run_count']} runs "
            f"{summary['status_counts']} | correlation={corr_status} "
            f"timeline={timeline_len} connections={conn_len}"
        )
        if corr_status == "error":
            print(f"      correlation error: {corr.get('error')}")
        for r in summary["runs"]:
            if r.get("status") in ("error", "failed"):
                grand_errors += 1
                print(
                    f"      {r['status'].upper()} {r['module']}/{r['filename']}: "
                    f"{r.get('error') or (r.get('module_result') or {}).get('message', '')}"
                )

    print(f"\nEngine smoke summary: {grand_errors} non-success run(s) (honest reporting).")

    # Keep the frontend/public mirror byte-identical (analysis outputs included).
    frontend_root = REPO_ROOT / "frontend" / "public" / "datasets" / "india_cases"
    if CASES_ROOT.is_dir():
        import shutil

        if frontend_root.exists():
            shutil.rmtree(frontend_root)
        shutil.copytree(CASES_ROOT, frontend_root)
        print(f"Mirrored to {frontend_root}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
