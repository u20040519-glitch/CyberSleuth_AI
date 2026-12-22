# =============================================================================
# build_public_dataset_cases.py - builds the Indian case archive from NINE
# public Kaggle datasets.
#
#   python scripts/build_public_dataset_cases.py
#
# Every evidence file is included BYTE-FOR-BYTE from its downloaded archive
# (no rows altered). Because the evidence is real public data, manifest entries
# are marked is_synthetic=false / source_type=public-dataset with a source URL,
# while every ANALYSIS output derived from them stays a synthetic exercise.
# The "public facts" per pack are computed from the files at build time.
# =============================================================================

from __future__ import annotations

import csv
import hashlib
import io
import json
import shutil
import zipfile
from datetime import datetime, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
WORK = Path(r"C:\Users\Nona\report_build\datasets")
BACKEND_ROOT = REPO / "backend" / "datasets" / "india_cases"
FRONTEND_ROOT = REPO / "frontend" / "public" / "datasets" / "india_cases"
NOW = datetime.now(timezone.utc).replace(microsecond=0).isoformat()
NOTICE_TEXT = "SYNTHETIC EDUCATIONAL EVIDENCE \u2014 NOT ORIGINAL CASE EXHIBIT"
BANNER = "EDUCATIONAL CASE SIMULATION - PUBLIC DATASET ANALYSIS + SYNTHETIC ANALYSIS OUTPUTS"
KAGGLE = "https://www.kaggle.com/datasets/"

# Each entry: id, slug, name, category, kaggle ref, archive (zip or None),
# evidence files to include (paths inside the archive), and an optional
# plain-file source (used for IN-DATA-001 which was already downloaded).
DATASETS = [
    {
        "id": "IN-DATA-001", "slug": "cyber-crime-statewise-india",
        "name": "Cyber Crime in India - State/UT Statistics (2016-2018)",
        "category": "Cyber crime statistics / data analysis",
        "ref": "amritvirsinghx/cyber-crime-statewise",
        "plain": (Path(r"C:\Users\Nona\Downloads\cyber_crimes.csv"), "cyber_crimes.csv"),
    },
    {
        "id": "IN-DATA-002", "slug": "cybersecurity-intrusion-detection",
        "name": "Cybersecurity Intrusion Detection Dataset",
        "category": "Network intrusion detection",
        "ref": "dnkumars/cybersecurity-intrusion-detection-dataset",
        "archive": "ds_intrusion.zip", "files": ["cybersecurity_intrusion_data.csv"],
    },
    {
        "id": "IN-DATA-003", "slug": "cybersecurity-threat-detection",
        "name": "Cybersecurity Threat Detection Dataset",
        "category": "Threat detection",
        "ref": "dhrubangtalukdar/cybersecurity-threat-detection-dataset",
        "archive": "ds_threat_detection.zip", "files": ["cybersecurity.csv"],
    },
    {
        "id": "IN-DATA-004", "slug": "cyber-security-indexes",
        "name": "Cyber Security Indexes",
        "category": "Security indicator analysis",
        "ref": "katerynameleshenko/cyber-security-indexes",
        "archive": "ds_indexes.zip", "files": ["Cyber_security.csv"],
    },
    {
        "id": "IN-DATA-005", "slug": "global-cybersecurity-threats",
        "name": "Global Cybersecurity Threats (2015-2024)",
        "category": "Threat statistics",
        "ref": "atharvasoundankar/global-cybersecurity-threats-2015-2024",
        "archive": "ds_global_threats.zip", "files": ["Global_Cybersecurity_Threats_2015-2024.csv"],
    },
    {
        "id": "IN-DATA-006", "slug": "suspicious-web-threat-interactions",
        "name": "Suspicious Web Threat Interactions (CloudWatch traffic)",
        "category": "Web traffic log analysis",
        "ref": "jancsg/cybersecurity-suspicious-web-threat-interactions",
        "archive": "ds_web_threats.zip", "files": ["CloudWatch_Traffic_Web_Attack.csv"],
    },
    {
        "id": "IN-DATA-007", "slug": "nsl-kdd-network-intrusion",
        "name": "NSL-KDD Network Intrusion Detection (20 percent set)",
        "category": "Network intrusion detection",
        "ref": "hassan06/nslkdd",
        "archive": "ds_nslkdd.zip", "files": ["nsl-kdd/KDDTrain+_20Percent.txt"],
    },
    {
        "id": "IN-DATA-008", "slug": "text-based-cyber-threat",
        "name": "Text-based Cyber Threat Detection",
        "category": "Cyber threat text analysis",
        "ref": "ramoliyafenil/text-based-cyber-threat-detection",
        "archive": "ds_text_threat.zip", "files": ["train.jsonl", "validation.jsonl"],
    },
    {
        "id": "IN-DATA-009", "slug": "cyber-security-attacks",
        "name": "Cyber Security Attacks",
        "category": "Attack record analysis",
        "ref": "teamincribo/cyber-security-attacks",
        "archive": "ds_attacks.zip", "files": ["cybersecurity_attacks.csv"],
    },
]


def sha256_of(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def derive_facts(filename: str, data: bytes) -> list[str]:
    """Compute honest facts from the file content at build time."""
    text = data.decode("utf-8-sig", errors="replace")
    suffix = Path(filename).suffix.lower()
    facts: list[str] = []
    if suffix == ".csv":
        rows = [r for r in csv.reader(io.StringIO(text)) if r]
        if rows:
            header, body = rows[0], rows[1:]
            facts.append(
                f"{filename}: {len(body)} data rows and {len(header)} columns "
                f"({', '.join(header[:6])}{' ...' if len(header) > 6 else ''})."
            )
            if body:
                widths = [len(r) for r in body]
                facts.append(
                    f"{filename}: every row has {min(widths)}-{max(widths)} fields; "
                    f"first data row starts with {', '.join(body[0][:3])}."
                )
    elif suffix == ".jsonl":
        lines = [line for line in text.splitlines() if line.strip()]
        if lines:
            try:
                first = json.loads(lines[0])
                keys = list(first)[:8] if isinstance(first, dict) else []
                facts.append(f"{filename}: {len(lines)} JSON records; first record keys: {', '.join(keys) or 'array'}.")
            except json.JSONDecodeError:
                facts.append(f"{filename}: {len(lines)} non-empty lines (first line is not valid JSON).")
    else:
        lines = [line for line in text.splitlines() if line.strip()]
        if lines:
            fields = lines[0].count(",") + 1
            facts.append(f"{filename}: {len(lines)} non-empty lines; the first record has {fields} comma-separated fields.")
    facts.append(f"{filename}: {len(data)} bytes, SHA-256 {sha256_of(data)[:16]}...")
    return facts


def evidence_bytes(ds: dict) -> list[tuple[str, bytes]]:
    """Return [(filename, bytes)] for the configured evidence of a dataset."""
    if ds.get("plain"):
        path, name = ds["plain"]
        return [(name, path.read_bytes())]
    out = []
    with zipfile.ZipFile(WORK / ds["archive"]) as zf:
        for member in ds["files"]:
            out.append((Path(member).name, zf.read(member)))
    return out


def build(ds: dict) -> int:
    case_id = ds["id"]
    case_dir = BACKEND_ROOT / case_id
    if case_dir.exists():
        shutil.rmtree(case_dir)
    evidence_dir = case_dir / "evidence"
    evidence_dir.mkdir(parents=True)

    source_url = KAGGLE + ds["ref"]
    items = evidence_bytes(ds)
    facts: list[str] = []
    entries = []
    for i, (filename, data) in enumerate(items, start=1):
        (evidence_dir / filename).write_bytes(data)
        facts.extend(derive_facts(filename, data))
        entries.append({
            "evidence_id": f"{case_id}-E{i:03d}",
            "case_id": case_id,
            "filename": filename,
            "relative_path": f"evidence/{filename}",
            "mime_type": "text/plain" if filename.endswith((".log", ".txt", ".jsonl")) else ("application/json" if filename.endswith(".json") else "text/csv"),
            "file_size": len(data),
            "sha256": sha256_of(data),
            "evidence_category": "public-dataset-file",
            "provenance": f"PUBLIC DATASET - {ds['name']}, Kaggle user {ds['ref'].split('/')[0]} ({source_url}). Included unmodified.",
            "source_type": "public-dataset",
            "source_url": source_url,
            "is_synthetic": False,
            "collection_timestamp": NOW,
            "examiner_notes": "Original public data file, no rows altered; every analysis output is a synthetic exercise result.",
            "compatible_analysis_modules": ["cybersleuth"],
            "expected_findings": ["Text structure is parsed by the CyberSleuth engine"],
            "chain_of_custody": [
                {"timestamp": NOW, "action": "downloaded", "handler": "PROJECT-AUTHOR", "location": "kaggle.com"},
                {"timestamp": NOW, "action": "hashed-sha256", "handler": "PROJECT-AUTHOR", "location": "WORKSTATION"},
            ],
        })

    case_info = {
        "case_id": case_id,
        "archive_slug": ds["slug"],
        "name": ds["name"],
        "category": ds["category"],
        "location": "Public dataset (global/India)",
        "year": 2026,
        "banner": BANNER,
        "synthetic_notice": "ANALYSIS OUTPUTS ARE SYNTHETIC EDUCATIONAL EVIDENCE \u2014 NOT ORIGINAL CASE EXHIBIT; the data files are public",
        "procedural_status": "Public dataset; no criminal proceeding is attached to this pack.",
        "public_facts": facts,
        "background": "Data-analysis exercise: examine a public cyber-security dataset with the CyberSleuth engine and verify its structure and hash.",
        "objectives": [
            "Read the dataset structure and record its real dimensions",
            "Preserve every file with its SHA-256 value",
            "Run the CyberSleuth engine and keep only its actual output",
        ],
        "data_source": {"name": ds["name"], "url": source_url, "platform": "Kaggle"},
        "generated_at": NOW,
        "evidence_count": len(entries),
    }
    (case_dir / "case_info.json").write_text(json.dumps(case_info, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    expected = {
        "case_id": case_id,
        "VERIFIED_PUBLIC_FACTS": facts,
        "SYNTHETIC_TRAINING_EVIDENCE": [
            {"evidence_id": e["evidence_id"], "file": e["filename"],
             "note": "Public dataset file included byte-for-byte; analysis outputs are synthetic exercise results."}
            for e in entries
        ],
        "SIMULATED_ANALYSIS_RESULTS": [],
        "EXPECTED_TEST_RESULTS": [
            {"module": "cybersleuth", "expectation": f"The engine detects the structure of {e['filename']} and reports its records."}
            for e in entries
        ] + [
            {"module": "cybersleuth", "expectation": "Every evidence SHA-256 in the manifest matches the file bytes."},
        ],
        "DATA_SOURCE": {"url": source_url},
    }
    (case_dir / "expected_results.json").write_text(json.dumps(expected, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    manifest = {
        "case_id": case_id,
        "banner": BANNER,
        "synthetic_notice": "ANALYSIS OUTPUTS ARE SYNTHETIC EDUCATIONAL EVIDENCE \u2014 NOT ORIGINAL CASE EXHIBIT; the data files are public",
        "generated_by": "scripts/build_public_dataset_cases.py",
        "generated_at": NOW,
        "hash_algorithm": "SHA-256 (computed from actual file bytes)",
        "evidence_count": len(entries),
        "evidence": entries,
    }
    (case_dir / "evidence_manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    plan = {
        "case_id": case_id,
        "plans": [
            {"evidence_id": e["evidence_id"], "filename": e["filename"],
             "modules": e["compatible_analysis_modules"],
             "expected_indicators": e["expected_findings"],
             "note": "Run the existing engines; record actual output. Never mark success if an engine fails."}
            for e in entries
        ],
    }
    (case_dir / "analysis").mkdir()
    (case_dir / "analysis" / "analysis_plan.json").write_text(json.dumps(plan, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    readme = f"""# {case_id} - {ds['name']}

> **{BANNER}**
> PUBLIC DATASET: the data files are public Kaggle data included unmodified.
> {NOTICE_TEXT}: all analysis outputs, expected results and simulated findings in this pack are generated for education and are not original case exhibits.

- **Category:** {ds['category']}
- **Source:** {ds['name']} - {source_url}

## Files in this pack (public data, unmodified)
""" + "\n".join(f"- `{e['filename']}` - {e['file_size']} bytes, SHA-256 `{e['sha256']}`" for e in entries) + """

## Verified public facts (computed from the files)
""" + "\n".join(f"- {fact}" for fact in facts) + f"""

## Objectives
- Read the dataset structure and record its real dimensions.
- Preserve every file with its SHA-256 value.
- Run the CyberSleuth engine and keep only its actual output.

## What is synthetic in this pack
The data files are public. The `analysis/` folder (engine output), `expected_results.json` and any simulated findings are **synthetic educational outputs** produced by the project's engines.

## Ethics note
These are public cyber-security datasets. No attempt was made to re-identify any person or system, and no third-party system was accessed.
"""
    (case_dir / "README.md").write_text(readme, encoding="utf-8")
    print(f"  {case_id}: {len(entries)} evidence file(s)")
    return len(entries)


def main() -> int:
    if FRONTEND_ROOT.exists():
        shutil.rmtree(FRONTEND_ROOT)
    FRONTEND_ROOT.mkdir(parents=True)
    total = 0
    for ds in DATASETS:
        total += build(ds)
    # mirror everything (analysis is mirrored again after run_case_engines.py)
    for case_dir in BACKEND_ROOT.iterdir():
        if case_dir.is_dir():
            shutil.copytree(case_dir, FRONTEND_ROOT / case_dir.name)
    print(f"Done: {len(DATASETS)} packs, {total} evidence files.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
