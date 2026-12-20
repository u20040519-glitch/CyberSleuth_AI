# Research image-forensics datasets

DeepTrace can consume established research datasets through the import
interface. **Nothing is downloaded or scraped automatically** - obtain each
dataset from its official/authorised source, then import it locally:

```powershell
node scripts/import-research-dataset.mjs --dataset <id> --dir "<local folder>" [--out <folder>]
```

The import writes `metadata/import-manifest.json` with per-image evidence IDs,
SHA-256, dimensions, format, authentic/manipulated category, source
attribution, license and access conditions. **Image files are not copied into
this repository** - only the manifest.

| ID | Dataset | Official source | License / access |
|----|---------|-----------------|------------------|
| `casia-v2` | CASIA v2.0 Image Tampering Detection | CASIA (Chinese Academy of Sciences) distribution | Research use - agree to distributor terms |
| `comofod` | CoMoFoD Copy-Move Forgery Database | https://www.vcl.fer.hr/comofod/ | Free for research with attribution |
| `columbia` | Columbia Image Splicing Evaluation | Columbia University DVMM Lab | Academic research use |
| `imd2020` | IMD2020 Image Manipulation Dataset | https://github.com/aimagelab/IMD2020 | See repository license |
| `nist-nimble` | NIST Nimble / Open Media Forensics Challenge | https://www.nist.gov/itl/iad/mig/open-media-forensics-challenge | Requires NIST authorisation |

## Rules kept by this project

- Benchmark images are **never** labelled as evidence from the Indian case
  library - the two databases stay separate (`metadata/dataset` vs
  `investigation_id`).
- Ground-truth masks ship with the datasets; validation metrics (IoU, Dice,
  precision, recall) are computed by `maskMetrics()` in
  `src/utils/localImageForensics.ts`.
- No claim of model training: DeepTrace's local engine is deterministic
  image processing (ELA, block-matching copy-move, compression profiling,
  hashing, EXIF). OCR / object detection / face regions need a configured
  model and report "not run" otherwise.

## Available processing (local browser engine)

| Analysis | Status |
|----------|--------|
| EXIF metadata | ✅ implemented |
| SHA-256 / MD5 | ✅ implemented |
| Error Level Analysis | ✅ implemented (heuristic, with limitations) |
| Copy-move detection | ✅ block matching (heuristic) |
| Compression analysis | ✅ blockiness + estimated quality (heuristic) |
| Perceptual hash / histogram | ✅ |
| Ground-truth mask metrics (IoU, Dice) | ✅ `maskMetrics()` |
| OCR / object detection / face regions | ❌ needs a configured model |
