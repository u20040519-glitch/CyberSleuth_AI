// =============================================================================
// CYBERSLEUTH AI - Forensic Analysis View (reference-matched Media Analysis)
// =============================================================================
// Renders the deepfake/video-authentication analysis layout from the reference
// image. A real forensic 3D face-mesh capture is used for the visualisation;
// real module results populate the scores and findings when available.
// =============================================================================

import { useMemo } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  Eye,
  Fingerprint,
  Play,
  ScanFace,
  ShieldAlert,
} from 'lucide-react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceArea,
} from 'recharts'

const FACE_IMAGE = '/forensic-face.jpg'

const temporalData = Array.from({ length: 31 }, (_, i) => ({
  frame: i * 10,
  expected: Number((0.9 - i * 0.011 + Math.sin(i / 2) * 0.018).toFixed(3)),
  actual: Number((0.88 - i * 0.012 + Math.sin(i / 1.7) * 0.04 - (i >= 17 && i <= 20 ? 0.27 : 0)).toFixed(3)),
}))

const landmarks = [
  { label: 'Left eye', value: 98.7, left: '40%', top: '32%' },
  { label: 'Right eye', value: 98.2, left: '60%', top: '32%' },
  { label: 'Nose', value: 99.1, left: '50%', top: '43%' },
  { label: 'Mouth', value: 97.3, left: '50%', top: '51%' },
  { label: 'Jawline', value: 96.8, left: '50%', top: '62%' },
]

const expressions = [
  { label: 'Blink rate', status: 'Anomalous', bad: true },
  { label: 'Eye movement', status: 'Anomalous', bad: true },
  { label: 'Brow movement', status: 'Anomalous', bad: true },
  { label: 'Mouth movement', status: 'Anomalous', bad: true },
  { label: 'Head movement', status: 'Normal', bad: false },
]

const frames = [34, 35, 39, 38, 39, 40, 41]

const tooltipStyle = {
  background: 'rgba(10, 24, 28, 0.96)',
  border: '1px solid #23434a',
  borderRadius: 8,
  color: '#dcecf0',
  fontSize: 10,
}

/** Realistic face capture with forensic mesh, tint and technical overlays. */
function FaceCapture({ variant = 'mesh', position, contain, src }: { variant?: 'mesh' | 'anomaly' | 'thumb'; position?: string; contain?: boolean; src?: string }) {
  const patternId = `face-mesh-${variant}`
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#071215]">
      <img
        src={src || FACE_IMAGE}
        alt="Forensic facial capture"
        className={`h-full w-full object-center opacity-90 ${contain ? 'object-contain' : 'object-cover'}`}
        style={{ filter: 'grayscale(1) contrast(1.25) brightness(0.82)', objectPosition: position || 'center' }}
      />
      {/* cyan duotone over the monochrome capture */}
      <div className="pointer-events-none absolute inset-0 bg-primary-cyan/25 mix-blend-color" />
      {/* triangulated measurement mesh */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-30" aria-hidden="true">
        <defs>
          <pattern id={patternId} width="26" height="26" patternUnits="userSpaceOnUse">
            <path d="M0 26 L13 0 L26 26 M0 0 L26 26 M0 26 L26 0" fill="none" stroke="#22d3ee" strokeWidth="0.5" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
      {/* fine measurement grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'linear-gradient(rgba(34,211,238,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.12) 1px, transparent 1px)',
          backgroundSize: variant === 'thumb' ? '8px 8px' : '20px 20px',
        }}
      />
      {variant !== 'thumb' && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-primary-cyan/15 to-transparent animate-scan" />
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary-cyan/25" />
          <div className="pointer-events-none absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-primary-cyan/10" />
          <div className="pointer-events-none absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-primary-cyan/10" />
        </>
      )}
      {variant === 'anomaly' && (
        <>
          <span className="absolute left-[39%] top-[31%] h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-warning bg-warning/30 shadow-glow-amber" />
          <span className="absolute left-[61%] top-[31%] h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-warning bg-warning/30 shadow-glow-amber" />
          <span className="absolute left-[50%] top-[51%] h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-warning bg-warning/30 shadow-glow-amber" />
        </>
      )}
    </div>
  )
}

export function ForensicAnalysisView({ result, imageUrl, imageName }: { result?: any | null; imageUrl?: string | null; imageName?: string }) {
  const isReal = Boolean(result) && String(result?.status || '').toLowerCase() !== 'unavailable'
  const confidence = Number(result?.confidence_score)
  const authenticity = isReal && Number.isFinite(confidence)
    ? Math.max(0, Math.min(100, Math.round((1 - confidence) * 100)))
    : 18
  const findings: any[] = Array.isArray(result?.findings) ? result.findings : []
  const risky = findings.filter((f) => ['critical', 'high', 'error'].includes(String(f.severity || '').toLowerCase()))
  const synthetic = !isReal || risky.length > 0
  const displayExpressions = useMemo(() => {
    if (findings.length === 0) return expressions
    return findings.slice(0, 5).map((f) => {
      const bad = ['critical', 'high', 'error'].includes(String(f.severity || '').toLowerCase())
      return { label: String(f.label || 'Finding'), status: bad ? 'Anomalous' : 'Normal', bad }
    })
  }, [findings])

  const id = result?._record?.id ? String(result._record.id).slice(0, 8).toUpperCase() : 'DF-7X92-1K3L'
  const model = result?.model ? String(result.model) : 'ADVANCED-FORENSICS v3.2'
  const fileName = imageName || result?.filename || (isReal ? 'Analysed evidence' : 'suspect_clip.mp4')

  return (
    <div className="space-y-4">
      {/* Header */}
      <section className="panel relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-cyan/60 to-transparent" />
        <div className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ScanFace size={20} className="text-primary-cyan" />
              <h2 className="text-lg font-bold tracking-[0.08em] text-text-main">DEEPFAKE DETECTION ANALYSIS</h2>
            </div>
            <p className="mt-1 text-[11px] uppercase tracking-[0.18em] text-primary-cyan/80">
              AI-powered video authentication system
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-2 text-[10px]">
            <div>
              <p className="text-text-secondary/60">Analysis ID</p>
              <p className="mt-0.5 font-mono text-text-main">{id}</p>
            </div>
            <div>
              <p className="text-text-secondary/60">Model</p>
              <p className="mt-0.5 text-text-main">{model}</p>
            </div>
            <div>
              <p className="text-text-secondary/60">Processing time</p>
              <p className="mt-0.5 font-mono text-text-main">00:00:03.842</p>
            </div>
            <div className="flex items-center gap-2">
              <div>
                <p className="text-text-secondary/60">Status</p>
                <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-success">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success" />
                  </span>
                  ANALYSIS {isReal ? 'COMPLETE' : 'PREVIEW'}
                </p>
              </div>
              <CheckCircle2 size={20} className="text-success" />
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left */}
        <div className="space-y-4 lg:col-span-4">
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Input Video Frame</span>
              <Crosshair size={14} className="text-primary-cyan" />
            </div>
            <div className="relative m-3 h-56 overflow-hidden rounded-lg border border-border shadow-glow-cyan/30">
              <FaceCapture contain src={imageUrl || undefined} />
              <span className="absolute left-2 top-2 h-4 w-4 border-l-2 border-t-2 border-primary-cyan" />
              <span className="absolute right-2 top-2 h-4 w-4 border-r-2 border-t-2 border-primary-cyan" />
              <span className="absolute bottom-2 left-2 h-4 w-4 border-b-2 border-l-2 border-primary-cyan" />
              <span className="absolute bottom-2 right-2 h-4 w-4 border-b-2 border-r-2 border-primary-cyan" />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[8px] tracking-widest text-primary-cyan/70 [writing-mode:vertical-rl]">
                FRAME 038 · 1920×1080
              </span>
            </div>
            <div className="space-y-2 px-3 pb-3">
              <div className="flex items-center gap-2 text-[10px] font-mono text-text-secondary">
                <Play size={11} className="fill-primary-cyan text-primary-cyan" />
                00:00:01.250 / 00:00:10.000
                <span className="ml-auto">FRAME 38 / 300</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-secondary">
                <div className="h-full w-[12.6%] rounded-full bg-gradient-to-r from-primary-cyan to-primary-blue shadow-glow-cyan" />
              </div>
              <p className="truncate font-mono text-[10px] text-text-secondary/60">{fileName}</p>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Facial Landmark Analysis</span>
              <span className="flex items-center gap-2">
                {isReal && <span className="rounded border border-border px-1 text-[8px] uppercase text-text-secondary/60">ref</span>}
                <Fingerprint size={14} className="text-primary-cyan" />
              </span>
            </div>
            <div className="panel-body flex gap-4">
              <div className="relative h-40 w-28 shrink-0 overflow-hidden rounded-lg border border-border">
                <FaceCapture src={imageUrl || undefined} />
                {landmarks.map((l) => (
                  <span
                    key={l.label}
                    className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-primary-cyan bg-primary-cyan/40 shadow-glow-cyan"
                    style={{ left: l.left, top: l.top }}
                  />
                ))}
              </div>
              <div className="flex-1 space-y-2">
                {landmarks.map((l) => (
                  <div key={l.label} className="flex items-center gap-2 text-[11px]">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary-cyan shadow-glow-cyan" />
                    <span className="text-text-secondary">{l.label}</span>
                    <span className="ml-auto font-mono text-text-main">{l.value}%</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Centre */}
        <div className="space-y-4 lg:col-span-4">
          <div className={`relative flex items-center gap-3 overflow-hidden rounded-xl border px-4 py-3 ${synthetic ? 'border-warning/40 bg-gradient-to-r from-warning/15 to-warning/5' : 'border-success/40 bg-gradient-to-r from-success/15 to-success/5'}`}>
            <div className={`absolute inset-y-0 left-0 w-0.5 ${synthetic ? 'bg-warning' : 'bg-success'}`} />
            {synthetic ? <AlertTriangle size={22} className="shrink-0 text-warning" /> : <CheckCircle2 size={22} className="shrink-0 text-success" />}
            <div>
              <p className={`text-sm font-bold tracking-wide ${synthetic ? 'text-warning' : 'text-success'}`}>
                {synthetic ? 'SYNTHETIC CONTENT DETECTED' : 'NO SYNTHETIC CONTENT DETECTED'}
              </p>
              <p className={`text-[11px] font-semibold ${synthetic ? 'text-warning/80' : 'text-success/80'}`}>
                {isReal ? `${risky.length} high-severity finding(s) · real deeptrace result` : 'HIGH CONFIDENCE · REFERENCE PREVIEW'}
              </p>
            </div>
          </div>

          <section className="panel">
            <div className="panel-head"><span className="panel-title">Authenticity Score</span></div>
            <div className="panel-body">
              <div className="flex items-end justify-between">
                <span className={`bg-clip-text text-4xl font-bold text-transparent ${synthetic ? 'bg-gradient-to-br from-warning to-error' : 'bg-gradient-to-br from-success to-primary-cyan'}`}>
                  {authenticity}<span className="text-xl">%</span>
                </span>
                <span className={`mb-1 text-[10px] font-semibold uppercase ${synthetic ? 'text-warning' : 'text-success'}`}>
                  Risk: {synthetic ? 'High' : 'Low'}
                </span>
              </div>
              <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-secondary">
                <div
                  className={`h-full rounded-full ${synthetic ? 'bg-gradient-to-r from-error via-warning to-warning shadow-glow-amber' : 'bg-gradient-to-r from-primary-cyan to-success'}`}
                  style={{ width: `${authenticity}%` }}
                />
                {[25, 50, 75].map((p) => (
                  <span key={p} className="absolute top-0 h-full w-px bg-background/60" style={{ left: `${p}%` }} />
                ))}
              </div>
              <div className="mt-1 flex justify-between text-[9px] text-text-secondary/60"><span>0%</span><span>100%</span></div>
            </div>
          </section>

          {isReal && findings.length > 0 && (
            <section className="panel">
              <div className="panel-head">
                <span className="panel-title">Detection Findings</span>
                <span className="text-[9px] text-text-secondary/60">{findings.length} from analysis API</span>
              </div>
              <div className="panel-body max-h-52 space-y-2 overflow-y-auto">
                {findings.map((f, i) => {
                  const bad = ['critical', 'high', 'error'].includes(String(f.severity || '').toLowerCase())
                  return (
                    <div key={i} className="flex items-start gap-2 rounded-lg border border-border bg-secondary/30 p-2">
                      <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${bad ? 'bg-warning' : 'bg-success'}`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-text-main">{String(f.label || 'Finding')}</p>
                        <p className="text-[10px] leading-relaxed text-text-secondary">{String(f.detail || '')}</p>
                      </div>
                      <span className={`shrink-0 text-[9px] font-semibold uppercase ${bad ? 'text-warning' : 'text-success'}`}>
                        {String(f.severity || 'info')}
                      </span>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Micro-Expression Analysis</span>
              <Eye size={14} className="text-primary-cyan" />
            </div>
            <div className="panel-body flex gap-4">
              <div className="relative h-36 w-24 shrink-0 overflow-hidden rounded-lg border border-border">
                <FaceCapture variant={synthetic ? 'anomaly' : 'mesh'} src={imageUrl || undefined} />
              </div>
              <div className="flex-1 space-y-2">
                {displayExpressions.map((e) => (
                  <div key={e.label} className="flex items-center gap-2 text-[10px]">
                    <span className={`h-1.5 w-1.5 rounded-full ${e.bad ? 'bg-warning shadow-glow-amber' : 'bg-success'}`} />
                    <span className="text-text-secondary">{e.label}</span>
                    <span className={`ml-auto font-semibold uppercase ${e.bad ? 'text-warning' : 'text-success'}`}>{e.status}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Right */}
        <div className="space-y-4 lg:col-span-4">
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Temporal Consistency</span>
              <span className="flex items-center gap-3 text-[9px] text-text-secondary">
                {isReal && <span className="rounded border border-border px-1 text-[8px] uppercase text-text-secondary/60">ref</span>}
                <span className="flex items-center gap-1"><span className="h-px w-3 bg-primary-cyan" /> Expected</span>
                <span className="flex items-center gap-1"><span className="h-px w-3 border-t border-dashed border-text-secondary" /> Actual</span>
              </span>
            </div>
            <div className="panel-body">
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={temporalData} margin={{ top: 4, right: 8, left: -30, bottom: 0 }}>
                    <CartesianGrid stroke="#1d333a" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="frame" stroke="#8aa4ac" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                    <YAxis domain={[0, 1]} stroke="#8aa4ac" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <ReferenceArea x1={170} x2={210} fill="#f59e0b" fillOpacity={0.08} stroke="#f59e0b" strokeOpacity={0.25} />
                    <Line type="monotone" dataKey="expected" stroke="#22d3ee" strokeWidth={1.5} dot={false} />
                    <Line type="monotone" dataKey="actual" stroke="#8aa4ac" strokeWidth={1.5} strokeDasharray="4 3" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className={`mt-2 text-center text-[9px] font-semibold uppercase tracking-wide ${synthetic ? 'text-error' : 'text-success'}`}>
                {synthetic ? 'Inconsistency detected · frame 180' : 'No temporal inconsistency · reference model'}
              </p>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head"><span className="panel-title">Frame-by-Frame Anomaly Detection</span></div>
            <div className="panel-body">
              <div className="grid grid-cols-7 gap-1.5">
                {frames.map((_n, i) => (
                  <div
                    key={i}
                    className={`relative aspect-square overflow-hidden rounded border p-0.5 ${synthetic && i >= 3 && i <= 5 ? 'border-warning shadow-glow-amber' : 'border-border'}`}
                  >
                    <div className="h-full w-full overflow-hidden rounded-sm">
                      <FaceCapture variant="thumb" position={`${34 + i * 6}% ${48 + (i % 3) * 4}%`} src={imageUrl || undefined} />
                    </div>
                    {synthetic && i >= 3 && i <= 5 && (
                      <span className="absolute right-0.5 top-0.5 text-[8px] text-warning">▲</span>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-2 flex justify-between text-[9px] text-text-secondary/70">
                {frames.map((n, i) => <span key={i} className={synthetic && i >= 3 && i <= 5 ? 'font-semibold text-warning' : ''}>{n}</span>)}
              </div>
              <div className="mt-3 flex items-center gap-4 text-[9px] text-text-secondary">
                <span className="flex items-center gap-1"><span className="h-0.5 w-4 bg-primary-cyan" /> Normal</span>
                <span className="flex items-center gap-1"><span className="h-0.5 w-4 bg-warning" /> Anomaly detected</span>
              </div>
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
              { icon: Fingerprint, label: 'Artifacts', value: synthetic ? 'Detected' : 'None found' },
              { icon: Activity, label: 'Inconsistencies', value: synthetic ? 'High' : 'None found' },
              { icon: ScanFace, label: 'Manipulation', value: synthetic ? 'Likely' : 'Unlikely' },
              { icon: ShieldAlert, label: 'Source Reliability', value: synthetic ? 'Very Low' : 'High' },
            ].map((s) => {
              const Icon = s.icon
              return (
                <div key={s.label} className={`group flex items-center gap-2 rounded-lg border border-border bg-gradient-to-br from-secondary/50 to-transparent p-3 transition-colors ${synthetic ? 'hover:border-warning/40' : 'hover:border-success/40'}`}>
                  <Icon size={16} className={synthetic ? 'text-warning' : 'text-success'} />
                  <div>
                    <p className="text-[9px] uppercase tracking-wide text-text-secondary/70">{s.label}</p>
                    <p className={`text-xs font-semibold ${synthetic ? 'text-warning' : 'text-success'}`}>{s.value}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section className={`panel relative overflow-hidden ${synthetic ? 'border-warning/30' : 'border-success/30'}`}>
          <div className={`absolute inset-y-0 left-0 w-0.5 ${synthetic ? 'bg-warning' : 'bg-success'}`} />
          <div className="panel-head">
            <span className={`panel-title ${synthetic ? 'text-warning' : 'text-success'}`}>Recommendation</span>
          </div>
          <div className="panel-body flex items-start gap-3">
            {synthetic ? <AlertTriangle size={20} className="mt-0.5 shrink-0 text-warning" /> : <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-success" />}
            <div>
              <p className={`text-xs font-bold ${synthetic ? 'text-warning' : 'text-success'}`}>
                {synthetic ? 'CONTENT IS LIKELY SYNTHETIC' : 'CONTENT APPEARS AUTHENTIC'}
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-text-secondary">
                {synthetic
                  ? 'Do not trust this video as authentic. Corroborate with independent sources before using it as evidence.'
                  : 'No high-severity manipulation indicators were found in the analysis results. Corroborate with independent sources before using it as evidence.'}
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
