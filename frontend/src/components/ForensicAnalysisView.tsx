// =============================================================================
// CYBERSLEUTH AI - Forensic Analysis View (measurement-driven)
// =============================================================================
// Every panel is derived from the ACTUAL analysis result for the file on
// screen - nothing is hardcoded per-render:
//   - ELA hot regions are plotted at their real coordinates
//   - copy-move regions come from the block-matching detector
//   - the authenticity indicator is a documented HEURISTIC (never a model
//     score) and says so
//   - luminance histogram, compression and noise values are measured
// Face landmarks / micro-expression / temporal panels were removed because no
// face or video model runs in this build - showing invented numbers there
// would be fabrication.
// =============================================================================

import { AlertTriangle, CheckCircle2, Crosshair, FileWarning, Fingerprint, Info, ScanLine, ShieldAlert } from 'lucide-react'
import type { ReactNode } from 'react'

interface ForensicProps {
  result?: any | null
  imageUrl?: string | null
  imageName?: string
}

function severityOf(finding: any): string {
  return String(finding?.severity || 'info').toLowerCase()
}

/** Documented heuristic - counts real indicators; NOT a model output. */
function heuristicAuthenticity(findings: any[], local: any): { score: number; reasons: string[] } {
  let score = 100
  const reasons: string[] = []
  for (const finding of findings) {
    const severity = severityOf(finding)
    if (['danger', 'critical', 'high', 'error'].includes(severity)) {
      score -= 15
    } else if (['warning', 'medium'].includes(severity)) {
      score -= 8
    }
  }
  if (local) {
    const elaRatio = local.ela?.peakRegion?.mean && local.ela?.meanError
      ? local.ela.peakRegion.mean / local.ela.meanError
      : 0
    if (elaRatio >= 4) { score -= 10; reasons.push(`ELA peak/mean ratio ${Math.round(elaRatio * 10) / 10}x (hot region)`) }
    else if (elaRatio >= 2.5) { score -= 4; reasons.push(`ELA peak/mean ratio ${Math.round(elaRatio * 10) / 10}x`) }
    const cm = Number(local.copyMove?.ratio || 0)
    if (cm >= 2) { score -= 8; reasons.push(`copy-move block ratio ${cm}%`) }
    else if (cm >= 0.5) { score -= 3; reasons.push(`copy-move block ratio ${cm}%`) }
    const blockiness = Number(local.compression?.blockiness || 0)
    if (blockiness > 0.3) { score -= 5; reasons.push(`strong 8x8 JPEG block grid (${blockiness})`) }
  }
  return { score: Math.max(5, Math.min(100, Math.round(score))), reasons }
}

function EvidenceFrame({ src, overlay }: { src?: string | null; overlay?: ReactNode }) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#071215]">
      {src ? (
        <img src={src} alt="Evidence image" className="h-full w-full object-contain" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-[10px] uppercase tracking-widest text-text-secondary/40">
          no image file
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 opacity-20" style={{
        backgroundImage: 'linear-gradient(rgba(34,211,238,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.12) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }} />
      {overlay}
    </div>
  )
}

export function ForensicAnalysisView({ result, imageUrl, imageName }: ForensicProps) {
  const local = result?.local_scan ?? null
  const findings: any[] = Array.isArray(result?.findings) ? result.findings : []
  const limitations: string[] = Array.isArray(result?.limitations) ? result.limitations : []
  const isReal = Boolean(result) && String(result?.status || '').toLowerCase() !== 'unavailable'
  const dimensions = String(local?.dimensions || result?.dimensions || '')
  const [width, height] = dimensions.split('x').map((value) => Number(value))
  const hasGeometry = Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > 0
  const { score, reasons } = heuristicAuthenticity(findings, local)
  const warningFindings = findings.filter((f) => ['warning', 'medium'].includes(severityOf(f)))
  const dangerFindings = findings.filter((f) => ['danger', 'critical', 'high', 'error'].includes(severityOf(f)))
  const fileName = imageName || result?.filename || 'evidence'
  const histogram: number[] = Array.isArray(local?.histogram?.bins) ? local.histogram.bins : []
  const histogramMax = Math.max(1, ...histogram)
  const elseRegions: { x: number; y: number; mean: number }[] = Array.isArray(local?.ela?.regions) ? local.ela.regions : []
  const copyRegions: any[] = Array.isArray(local?.copyMove?.regions) ? local.copyMove.regions : []
  const hash = String(local?.sha256 || result?.sha256 || '')
  const shortHash = /^[0-9a-f]{64}$/i.test(hash) ? `${hash.slice(0, 20)}…` : 'not recorded'
  const risk = score >= 70 ? 'Low' : score >= 40 ? 'Moderate' : 'High'
  const metrics: { label: string; value: string }[] = [
    { label: 'ELA mean error', value: local?.ela ? String(local.ela.meanError) : 'not measured' },
    { label: 'ELA max error', value: local?.ela ? String(local.ela.maxError) : 'not measured' },
    { label: 'Copy-move ratio', value: local?.copyMove ? `${local.copyMove.ratio}%` : 'not measured' },
    { label: 'Estimated quality', value: local?.compression ? String(local.compression.estimatedQuality) : 'not measured' },
    { label: 'Blockiness', value: local?.compression ? String(local.compression.blockiness) : 'not measured' },
    { label: 'dHash', value: local?.dHash || 'not measured' },
  ]

  return (
    <div className="space-y-4">
      {/* Header */}
      <section className="panel relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-cyan/60 to-transparent" />
        <div className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ScanLine size={20} className="text-primary-cyan" />
              <h2 className="text-lg font-bold tracking-[0.08em] text-text-main">IMAGE FORENSIC ANALYSIS</h2>
            </div>
            <p className="mt-1 text-[11px] uppercase tracking-[0.18em] text-primary-cyan/80">
              Measurement-based manipulation review · no face or deepfake model bundled
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-2 text-[10px]">
            <div>
              <p className="text-text-secondary/60">Evidence</p>
              <p className="mt-0.5 max-w-[180px] truncate font-mono text-text-main" title={fileName}>{fileName}</p>
            </div>
            <div>
              <p className="text-text-secondary/60">Dimensions</p>
              <p className="mt-0.5 font-mono text-text-main">{dimensions || 'not measured'}</p>
            </div>
            <div>
              <p className="text-text-secondary/60">SHA-256</p>
              <p className="mt-0.5 font-mono text-text-main" title={hash}>{shortHash}</p>
            </div>
            <div className="flex items-center gap-2">
              <div>
                <p className="text-text-secondary/60">Status</p>
                <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-success">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success" />
                  </span>
                  {isReal ? 'ANALYSIS COMPLETE' : 'NOT ANALYSED'}
                </p>
              </div>
              <CheckCircle2 size={20} className="text-success" />
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left column */}
        <div className="space-y-4 lg:col-span-4">
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Input Image</span>
              <Crosshair size={14} className="text-primary-cyan" />
            </div>
            <div className="relative m-3 h-56 overflow-hidden rounded-lg border border-border shadow-glow-cyan/30">
              <EvidenceFrame
                src={imageUrl || undefined}
                overlay={
                  hasGeometry && elseRegions.length > 0 ? (
                    <>
                      {elseRegions.map((region, i) => (
                        <span
                          key={i}
                          className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-warning bg-warning/30 shadow-glow-amber"
                          style={{ left: `${(region.x / width) * 100}%`, top: `${(region.y / height) * 100}%` }}
                          title={`ELA region (${region.x},${region.y}) mean ${region.mean}`}
                        />
                      ))}
                    </>
                  ) : null
                }
              />
              <span className="absolute left-2 top-2 h-4 w-4 border-l-2 border-t-2 border-primary-cyan" />
              <span className="absolute right-2 top-2 h-4 w-4 border-r-2 border-t-2 border-primary-cyan" />
              <span className="absolute bottom-2 left-2 h-4 w-4 border-b-2 border-l-2 border-primary-cyan" />
              <span className="absolute bottom-2 right-2 h-4 w-4 border-b-2 border-r-2 border-primary-cyan" />
            </div>
            <div className="space-y-1.5 px-3 pb-3 text-[10px] text-text-secondary">
              <p className="flex justify-between"><span>MIME</span><span className="font-mono text-text-main">{String(result?.mime || local?.mime || 'unknown')}</span></p>
              <p className="flex justify-between"><span>File size</span><span className="font-mono text-text-main">{local?.size ? `${(Number(local.size) / 1024).toFixed(1)} KiB` : 'not measured'}</span></p>
              <p className="flex justify-between"><span>MD5</span><span className="font-mono text-text-main">{local?.md5 ? String(local.md5).slice(0, 16) + '…' : 'not measured'}</span></p>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">ELA Hot Regions</span>
              <Fingerprint size={14} className="text-primary-cyan" />
            </div>
            <div className="panel-body space-y-2">
              {elseRegions.length === 0 ? (
                <p className="text-[11px] text-text-secondary/60">No hot region measured (run an analysis with a file present).</p>
              ) : (
                elseRegions.map((region, i) => (
                  <div key={i} className="flex items-center gap-2 rounded border border-border bg-secondary/30 px-2 py-1.5 text-[10px]">
                    <span className="h-1.5 w-1.5 rounded-full bg-warning" />
                    <span className="text-text-secondary">Region #{i + 1}</span>
                    <span className="ml-auto font-mono text-text-main">x={region.x} y={region.y}</span>
                    <span className="font-mono text-warning">mean {region.mean}</span>
                  </div>
                ))
              )}
              <p className="pt-1 text-[9px] leading-relaxed text-text-secondary/50">
                Hot regions are recompression-error peaks - an indicator for review, not proof of editing.
              </p>
            </div>
          </section>
        </div>

        {/* Centre column */}
        <div className="space-y-4 lg:col-span-4">
          <div className={`relative flex items-center gap-3 overflow-hidden rounded-xl border px-4 py-3 ${dangerFindings.length > 0 ? 'border-error/40 bg-gradient-to-r from-error/15 to-error/5' : warningFindings.length > 0 ? 'border-warning/40 bg-gradient-to-r from-warning/15 to-warning/5' : 'border-success/40 bg-gradient-to-r from-success/15 to-success/5'}`}>
            <div className={`absolute inset-y-0 left-0 w-0.5 ${dangerFindings.length > 0 ? 'bg-error' : warningFindings.length > 0 ? 'bg-warning' : 'bg-success'}`} />
            {dangerFindings.length + warningFindings.length > 0 ? <AlertTriangle size={22} className={`shrink-0 ${dangerFindings.length > 0 ? 'text-error' : 'text-warning'}`} /> : <CheckCircle2 size={22} className="shrink-0 text-success" />}
            <div>
              <p className={`text-sm font-bold tracking-wide ${dangerFindings.length > 0 ? 'text-error' : warningFindings.length > 0 ? 'text-warning' : 'text-success'}`}>
                {dangerFindings.length > 0 ? 'HIGH-SEVERITY INDICATORS FOUND' : warningFindings.length > 0 ? 'REVIEW INDICATORS FOUND' : 'NO STRONG MANIPULATION INDICATORS'}
              </p>
              <p className="text-[11px] font-semibold text-text-secondary/80">
                {findings.length} finding(s): {dangerFindings.length} high, {warningFindings.length} warning · measured on the actual bytes
              </p>
            </div>
          </div>

          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Authenticity Indicator (heuristic)</span>
            </div>
            <div className="panel-body">
              <div className="flex items-end justify-between">
                <span className={`bg-clip-text text-4xl font-bold text-transparent ${score >= 70 ? 'bg-gradient-to-br from-success to-primary-cyan' : score >= 40 ? 'bg-gradient-to-br from-warning to-warning' : 'bg-gradient-to-br from-error to-warning'}`}>
                  {score}<span className="text-xl">%</span>
                </span>
                <span className={`mb-1 text-[10px] font-semibold uppercase ${score >= 70 ? 'text-success' : score >= 40 ? 'text-warning' : 'text-error'}`}>
                  Risk: {risk}
                </span>
              </div>
              <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-secondary">
                <div
                  className={`h-full rounded-full ${score >= 70 ? 'bg-gradient-to-r from-primary-cyan to-success' : score >= 40 ? 'bg-gradient-to-r from-warning to-warning' : 'bg-gradient-to-r from-error via-warning to-warning'}`}
                  style={{ width: `${score}%` }}
                />
                {[25, 50, 75].map((p) => (
                  <span key={p} className="absolute top-0 h-full w-px bg-background/60" style={{ left: `${p}%` }} />
                ))}
              </div>
              <p className="mt-2 text-[9px] leading-relaxed text-text-secondary/60">
                Heuristic: starts at 100 and subtracts for each measured indicator (severity counts, ELA peak, copy-move ratio, block grid). It is NOT a calibrated deepfake model score.
              </p>
              {reasons.length > 0 && (
                <ul className="mt-1.5 space-y-0.5">
                  {reasons.map((reason, i) => (
                    <li key={i} className="text-[9px] text-warning/80">- {reason}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Detection Findings</span>
              <span className="text-[9px] text-text-secondary/60">{findings.length} finding(s)</span>
            </div>
            <div className="panel-body max-h-72 space-y-2 overflow-y-auto">
              {findings.length === 0 ? (
                <p className="text-[11px] text-text-secondary/60">No findings were returned.</p>
              ) : (
                findings.map((f, i) => {
                  const bad = ['critical', 'high', 'error', 'danger'].includes(severityOf(f))
                  return (
                    <div key={i} className="flex items-start gap-2 rounded-lg border border-border bg-secondary/30 p-2">
                      <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${bad ? 'bg-warning' : severityOf(f) === 'warning' ? 'bg-warning/60' : 'bg-success'}`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-text-main">{String(f.label || 'Finding')}</p>
                        <p className="text-[10px] leading-relaxed text-text-secondary">{String(f.detail || '')}</p>
                      </div>
                      <span className={`shrink-0 text-[9px] font-semibold uppercase ${bad ? 'text-error' : severityOf(f) === 'warning' ? 'text-warning' : 'text-success'}`}>
                        {String(f.severity || 'info')}
                      </span>
                    </div>
                  )
                })
              )}
            </div>
          </section>
        </div>

        {/* Right column */}
        <div className="space-y-4 lg:col-span-4">
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Luminance Histogram</span>
              <span className="text-[9px] text-text-secondary">mean {local?.histogram?.mean ?? 'not measured'}/255</span>
            </div>
            <div className="panel-body">
              {histogram.length === 0 ? (
                <p className="text-[11px] text-text-secondary/60">Not measured - no image file was available.</p>
              ) : (
                <div className="flex h-40 items-end gap-1">
                  {histogram.map((count, i) => (
                    <div key={i} className="flex-1 rounded-t bg-gradient-to-t from-primary-cyan/40 to-primary-cyan" style={{ height: `${Math.max(2, (count / histogramMax) * 100)}%` }} title={`bin ${i}: ${count}`} />
                  ))}
                </div>
              )}
              <p className="mt-2 text-center text-[9px] text-text-secondary/60">
                16-bin luma distribution from the actual pixels · no temporal model runs on a still image
              </p>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head"><span className="panel-title">Copy-Move Regions</span></div>
            <div className="panel-body space-y-1.5">
              {copyRegions.length === 0 ? (
                <p className="text-[11px] text-text-secondary/60">No repeated block region above threshold.</p>
              ) : (
                copyRegions.slice(0, 6).map((region: any, i: number) => (
                  <div key={i} className="flex items-center gap-2 rounded border border-border bg-secondary/30 px-2 py-1 text-[10px]">
                    <span className="h-1.5 w-1.5 rounded-full bg-warning" />
                    <span className="text-text-secondary">#{i + 1}</span>
                    <span className="ml-auto font-mono text-text-main">({region.x1},{region.y1})-({region.x2},{region.y2})</span>
                    <span className="font-mono text-warning">score {region.score}</span>
                  </div>
                ))
              )}
              <p className="pt-1 text-[9px] leading-relaxed text-text-secondary/50">
                Verified duplicate block pairs · repeated textures also match.
              </p>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head"><span className="panel-title">Compression &amp; Noise Profile</span></div>
            <div className="panel-body grid grid-cols-2 gap-2">
              {metrics.map((metric) => (
                <div key={metric.label} className="rounded-lg border border-border bg-secondary/30 p-2">
                  <p className="text-[8px] uppercase tracking-wide text-text-secondary/60">{metric.label}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-text-main">{metric.value}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <section className="panel lg:col-span-2">
          <div className="panel-head"><span className="panel-title">Detection Summary</span></div>
          <div className="panel-body grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { icon: Fingerprint, label: 'Artifacts', value: `${dangerFindings.length + warningFindings.length} indicator(s)` },
              { icon: ScanLine, label: 'Inconsistencies', value: dangerFindings.length > 0 ? 'High' : warningFindings.length > 0 ? 'Review' : 'None found' },
              { icon: ShieldAlert, label: 'Manipulation', value: dangerFindings.length > 0 ? 'Likely' : warningFindings.length > 0 ? 'Possible' : 'Unlikely' },
              { icon: FileWarning, label: 'Source reliability', value: 'Not determinable' },
            ].map((stat) => {
              const Icon = stat.icon
              const warn = stat.value !== 'None found' && stat.value !== 'Unlikely' && stat.value !== 'Not determinable'
              return (
                <div key={stat.label} className="flex items-center gap-2 rounded-lg border border-border bg-gradient-to-br from-secondary/50 to-transparent p-3">
                  <Icon size={16} className={warn ? 'text-warning' : 'text-success'} />
                  <div>
                    <p className="text-[9px] uppercase tracking-wide text-text-secondary/70">{stat.label}</p>
                    <p className={`text-xs font-semibold ${warn ? 'text-warning' : 'text-success'}`}>{stat.value}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section className="panel relative overflow-hidden border-warning/30">
          <div className="absolute inset-y-0 left-0 w-0.5 bg-warning" />
          <div className="panel-head">
            <span className="panel-title text-warning">Recommendation</span>
          </div>
          <div className="panel-body flex items-start gap-3">
            <Info size={20} className="mt-0.5 shrink-0 text-warning" />
            <div>
              <p className="text-xs font-bold text-warning">CORROBORATE BEFORE RELYING ON THIS FILE</p>
              <p className="mt-1 text-[11px] leading-relaxed text-text-secondary">
                Measurements flag areas for review; they can neither prove nor rule out manipulation. Corroborate with independent sources before using this file as evidence.
              </p>
            </div>
          </div>
        </section>
      </div>

      {limitations.length > 0 && (
        <section className="panel">
          <div className="panel-head"><span className="panel-title">Limitations</span></div>
          <div className="panel-body space-y-1">
            {limitations.map((limitation, i) => (
              <p key={i} className="flex items-start gap-2 text-[11px] text-text-secondary">
                <Info size={11} className="mt-0.5 shrink-0 text-warning" /> {limitation}
              </p>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
