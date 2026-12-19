# UI Redesign — reference-matched

The four reference images were used as the only visual references. Mapping follows the
actual image content (image 2 is the Evidence Items table, image 4 is the link graph):

| Image | Page | Route |
| --- | --- | --- |
| 1 | Dashboard / Incidents Management | `/dashboard` |
| 2 | Evidence Vault / Evidence Items | `/evidence` |
| 3 | Media Analysis / Deepfake Detection | `/deeptrace` |
| 4 | Investigation Engine / link analysis + timeline | `/investigations/:id` |

## Files changed (all under `frontend/`)

| File | Change |
| --- | --- |
| `tailwind.config.js` | Palette switched to CSS variables; dark charcoal / teal / cyan with amber + red alert tones. |
| `index.html` | Theme colour updated. |
| `src/index.css` | Dark and light theme variables, panel/data-table/grid utilities, scrollbars. |
| `src/components/layout/Sidebar.tsx` | Grouped full sidebar (desktop), collapsible icon strip, mobile drawer, theme toggle, user footer. All existing routes preserved. |
| `src/components/layout/TopNav.tsx` | Filter chips, working Ctrl/Cmd+K search over pages/cases/evidence, notification centre from real records, profile menu, refresh. |
| `src/components/layout/Layout.tsx` | Offset content for the fixed sidebar at both widths. |
| `src/pages/DashboardPage.tsx` | Health gauge, AI insight, threat attribution bar chart, SVG network topology, KPI strip, threat feed table, volume charts. Values derived from dashboard stats, investigations and evidence. |
| `src/pages/EvidenceVaultPage.tsx` | Evidence Items table with expandable detail rows, toolbar, filters, download, **View Report** (per-evidence) and **Scan with DeepTrace** (navigates to `/deeptrace?evidence=<id>` and auto-scans). |
| `src/components/ForensicAnalysisView.tsx` | Deepfake-analysis view: shows the scanned image with cyan duotone, triangulated mesh, landmark and anomaly overlays and animated scanline. Verdict, authenticity score, findings, summary and recommendation come from the real analysis result; reference-only panels are tagged `REF`. |
| `frontend/public/forensic-face.jpg` | Realistic portrait used for the facial visualisation (replaces the cartoon SVG face). |
| `src/pages/DeepTracePage.tsx` | Scan bar: choose an investigation plus an uploaded evidence image, or pick a local image file. It uploads the file, shows that exact image in the analysis view, calls the real `deeptrace` analysis API and loads the result. Also accepts `/deeptrace?evidence=<id>` so scanning can be launched from any page. View Report button. Existing Run Analysis tab retained. |
| `src/utils/analysisReport.ts` | Builds a human-written-style examination report from the evidence record and the real analysis result (item, integrity, observations, assessment, recommendation, limitations). No invented conclusions. |
| `src/components/EvidenceReportModal.tsx` | Per-evidence report viewer with print and download (`.txt`). |
| `src/components/ModuleAnalysisPage.tsx` | Added optional `onResult` callback so real analysis results feed the reference view. |
| `src/components/InvestigationGraphView.tsx` | Link-analysis graph, entity details panel and timeline from real records. Working controls: layout switch, highlight/find path, search, legend toggle, share, JSON export, zoom, timeline order, play/pause/step and "Scan with DeepTrace" on evidence nodes. |
| `src/pages/InvestigationDetailPage.tsx` | Tabs between Graph View (reference) and the existing Case Details. |

## Not changed

Backend, API, auth, routes, database/data layer and all other pages are untouched.

## Verification

A portable Node 20.20.2 runtime was used to install dependencies and build the project:
- `npm run build` → **passed** (`tsc -b`, Vite build and postbuild all completed, exit code 0).
- Runtime smoke test in Chromium (demo mode) on `/dashboard`, `/evidence`, `/deeptrace`
  and an investigation detail page → **zero console errors**, all four reference layouts
  rendered correctly.

To rebuild on your own machine (Node 18+):

```bash
cd frontend
npm install
npm run build
npm run dev
```

The original project is still available at `C:\Users\Nona\Downloads\cybersleuth-ai-local`.
