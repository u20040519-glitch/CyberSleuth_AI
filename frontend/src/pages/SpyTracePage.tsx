// =============================================================================
// CYBERSLEUTH AI - SpyTrace AI (Android Package Forensics)
// =============================================================================
// Red cyber-HUD shell around the shared module flow. Every panel on the right
// rail is driven by the real analysis result handed back through onResult —
// with no result captured yet each panel shows an honest empty state instead
// of placeholder rows.
// =============================================================================

import { useMemo, useState } from 'react'
import { Smartphone, AlertTriangle } from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts'
import { ModuleAnalysisPage } from '@/components/ModuleAnalysisPage'

const URL_RE = /https?:\/\/[^\s"']+/g
const IP_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g

const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'info'] as const
const SEVERITY_COLORS = ['#FF2D55', '#F59E0B', '#EAB308', '#38D9FF', '#8957FF']

/** Walk nested objects/arrays collecting every string, bounded in depth. */
function collectStrings(value: unknown, out: string[], depth = 0): void {
  if (depth > 6 || value === null || value === undefined) return
  if (typeof value === 'string') {
    out.push(value)
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out, depth + 1)
    return
  }
  if (typeof value === 'object') {
    for (const item of Object.values(value as Record<string, unknown>)) {
      collectStrings(item, out, depth + 1)
    }
  }
}

/**
 * Real endpoint extraction: scan findings text and metadata for URL/IP
 * patterns, plus any explicitly reported endpoint arrays. Deduped, capped.
 */
function extractEndpoints(result: any): string[] {
  if (!result || typeof result !== 'object') return []

  const seen = new Set<string>()
  const out: string[] = []
  const add = (value: string) => {
    const trimmed = value.trim()
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed)
      out.push(trimmed)
    }
  }
  const addFromText = (text: string) => {
    for (const m of text.match(URL_RE) ?? []) add(m)
    for (const m of text.match(IP_RE) ?? []) add(m)
  }

  const metadata =
    result.metadata && typeof result.metadata === 'object' ? result.metadata : {}

  // Explicitly reported endpoint arrays (strings taken as-is).
  const knownArrays = [
    (metadata as any).endpoints,
    (metadata as any).urls,
    (metadata as any).ips,
    result.embedded_urls,
  ]
  for (const arr of knownArrays) {
    if (Array.isArray(arr)) {
      for (const value of arr) if (typeof value === 'string') add(value)
    }
  }

  // Pattern scan across findings text and the whole metadata tree.
  const texts: string[] = []
  const findings = Array.isArray(result.findings) ? result.findings : []
  for (const finding of findings) {
    if (finding && typeof finding === 'object') {
      if (typeof finding.label === 'string') texts.push(finding.label)
      if (typeof finding.detail === 'string') texts.push(finding.detail)
    }
  }
  collectStrings(metadata, texts)
  for (const text of texts) addFromText(text)

  return out.slice(0, 20)
}

/** Real counts of findings per severity band, only bands with count > 0. */
function severityCounts(result: any): Array<{ name: string; count: number; color: string }> {
  const findings = Array.isArray(result?.findings) ? result.findings : []
  const counts: Record<string, number> = {}
  for (const finding of findings) {
    const raw = String(finding?.severity ?? 'info').toLowerCase()
    const key = (SEVERITY_ORDER as readonly string[]).includes(raw) ? raw : 'info'
    counts[key] = (counts[key] ?? 0) + 1
  }
  return SEVERITY_ORDER.map((name, i) => ({
    name: name.toUpperCase(),
    count: counts[name] ?? 0,
    color: SEVERITY_COLORS[i],
  })).filter((row) => row.count > 0)
}

/** Monospace terminal body: green prompt, cyan keys, red error lines. */
function TerminalBody({ text }: { text: string }) {
  const lines = text.split('\n')
  return (
    <>
      <span className="text-[#22C55E]">&gt; spytrace analyze --static --emit-metadata</span>
      {'\n'}
      {lines.map((line, i) => {
        const isKey = /^\s*"[^"]+"\s*:/.test(line)
        const isError = /"(error|errors|failed|failure|denied|malicious|blocked)"\s*:/i.test(line)
        const cls = isError
          ? 'text-[#FF4D5E]'
          : isKey
            ? 'text-[#38D9FF]'
            : 'text-text-secondary'
        return (
          <span key={i} className={cls}>
            {line}
            {'\n'}
          </span>
        )
      })}
    </>
  )
}

function PanelTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[11px] font-bold uppercase tracking-widest text-white border-b border-[#FF2D55]/40 pb-2 mb-3">
      {children}
    </h3>
  )
}

/** Decorative wireframe globe — no data, no labels, hidden from AT. */
function WireframeGlobe() {
  const pulseDots: Array<{ cx: number; cy: number; delay: number }> = [
    { cx: 74, cy: 68, delay: 0 },
    { cx: 128, cy: 84, delay: 0.6 },
    { cx: 96, cy: 128, delay: 1.2 },
    { cx: 142, cy: 132, delay: 1.8 },
    { cx: 62, cy: 114, delay: 2.4 },
  ]
  return (
    <div className="rounded-xl border border-[#FF2D55]/30 bg-[#0A0C14] p-3 flex justify-center">
      <svg
        viewBox="0 0 200 200"
        className="w-full max-w-[220px] h-auto"
        aria-hidden="true"
        focusable="false"
      >
        <g stroke="#FF2D55" strokeOpacity="0.7" fill="none" strokeWidth="1">
          <circle cx="100" cy="100" r="70" />
          {/* Meridians */}
          <ellipse cx="100" cy="100" rx="46" ry="70" />
          <ellipse cx="100" cy="100" rx="22" ry="70" />
          <line x1="100" y1="30" x2="100" y2="170" />
          {/* Latitudes */}
          <ellipse cx="100" cy="55" rx="59" ry="11" />
          <ellipse cx="100" cy="78" rx="67" ry="13" />
          <ellipse cx="100" cy="122" rx="67" ry="13" />
          <ellipse cx="100" cy="145" rx="59" ry="11" />
        </g>
        {/* Pulsing decorative nodes */}
        {pulseDots.map((dot, i) => (
          <g key={i}>
            <circle cx={dot.cx} cy={dot.cy} r="4" fill="#FF2D55" fillOpacity="0.9">
              <animate
                attributeName="r"
                values="3;9;3"
                dur="2.4s"
                begin={`${dot.delay}s`}
                repeatCount="indefinite"
              />
              <animate
                attributeName="fill-opacity"
                values="0.9;0;0.9"
                dur="2.4s"
                begin={`${dot.delay}s`}
                repeatCount="indefinite"
              />
            </circle>
            <circle cx={dot.cx} cy={dot.cy} r="2.5" fill="#FF6B8A" />
          </g>
        ))}
      </svg>
    </div>
  )
}

export function SpyTracePage() {
  const [result, setResult] = useState<any | null>(null)

  const endpoints = useMemo(() => extractEndpoints(result), [result])
  const severityData = useMemo(() => severityCounts(result), [result])

  // Derived straight from the captured result: no result yet = READY,
  // a captured result = COMPLETE. (The shared page does not expose its
  // in-flight flag, so no "ANALYZING" state is claimed here.)
  const status: 'READY' | 'COMPLETE' = result ? 'COMPLETE' : 'READY'
  const statusCls = result
    ? 'border-[#22C55E]/50 text-[#22C55E]'
    : 'border-[#38D9FF]/40 text-[#38D9FF]'

  const terminalText = result
    ? JSON.stringify(result?.metadata ?? result?.summary ?? {}, null, 2)
    : null

  return (
    <div className="rounded-[28px] border-2 border-[#FF2D55]/60 shadow-[0_0_30px_rgba(255,45,85,0.25)] bg-[#070911] p-3 sm:p-4">
      {/* Top HUD header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-2 sm:px-3 py-3 mb-4 rounded-2xl border border-[#FF2D55]/30 bg-[#0A0C14]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#FF2D55]/50 bg-[#FF2D55]/10">
            <Smartphone size={18} className="text-[#FF4D5E]" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold uppercase tracking-widest text-white">SpyTrace AI</p>
            <p className="text-[11px] text-text-secondary truncate">
              Android Package Forensics · static analysis
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-widest ${statusCls}`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {status}
        </span>
      </div>

      {/* Main grid: shared module flow + red HUD rail */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-4">
        {/* Left: the real analysis flow (props unchanged) */}
        <div className="min-w-0">
          <ModuleAnalysisPage
            module="spytrace"
            title="SpyTrace AI"
            tagline="Android package forensics. Static analysis only: manifest, permissions, signing certificate and embedded network endpoints."
            purpose="Identify stalkerware-like behaviour in sideloaded Android packages."
            outputs="Package identity, signature analysis, stalkerware risk band, exported components, embedded URLs/IPs, cert timeline."
            misuseWarning="The package is never executed or installed. Risk bands are heuristics for investigator review, not a verdict of malice."
            acceptedMimes={['application/vnd.android.package-archive', 'application/zip', 'application/octet-stream']}
            acceptLabel="APK"
            accentIcon={Smartphone}
            accentColor="text-primary-cyan"
            runButtonLabel="Run Forensic Analysis"
            onResult={(r) => setResult(r)}
          />
        </div>

        {/* Right: red HUD rail */}
        <div className="space-y-4 min-w-0">
          {/* a) Infected nodes — real embedded endpoints */}
          <div className="rounded-xl border border-[#FF2D55]/30 bg-[#0A0C14] p-3">
            <PanelTitle>Infected Nodes</PanelTitle>
            {!result ? (
              <p className="py-1.5 text-[11px] text-text-secondary/60">Awaiting analysis…</p>
            ) : endpoints.length === 0 ? (
              <p className="py-1.5 text-[11px] text-text-secondary/60">No embedded endpoints reported</p>
            ) : (
              <div className="max-h-52 overflow-y-auto pr-1">
                {endpoints.map((endpoint) => (
                  <div
                    key={endpoint}
                    className="flex items-center justify-between gap-2 border-b border-[#FF2D55]/10 py-1.5 text-[11px] font-mono text-text-main hover:bg-[#FF2D55]/5"
                  >
                    <span className="truncate">{endpoint}</span>
                    <AlertTriangle size={12} className="shrink-0 text-[#FF4D5E]" />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* b) Decorative wireframe globe */}
          <WireframeGlobe />

          {/* c) Command & control terminal — real output */}
          <div className="overflow-hidden rounded-xl border border-[#FF2D55]/30">
            <div className="flex items-center gap-2 border-b border-[#FF2D55]/30 bg-[#0A0C14] px-3 py-2">
              <span className="h-2 w-2 rounded-full bg-[#FF4D5E]" />
              <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
              <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
              <span className="ml-1 font-mono text-[10px] text-text-secondary">spytrace@synora</span>
            </div>
            <pre className="max-h-56 overflow-auto bg-[#05070D] p-3 font-mono text-[10px] leading-relaxed">
              {terminalText === null ? (
                <span className="text-[#22C55E]">&gt; awaiting package analysis…</span>
              ) : (
                <TerminalBody text={terminalText} />
              )}
            </pre>
          </div>

          {/* d) Threat level — real severity counts */}
          <div className="rounded-xl border border-[#FF2D55]/30 bg-[#0A0C14] p-3">
            <PanelTitle>Threat Level</PanelTitle>
            {severityData.length === 0 ? (
              <p className="py-1.5 text-[11px] text-text-secondary/60">
                {result ? 'No severity-coded findings reported' : 'Awaiting analysis…'}
              </p>
            ) : (
              <div className="h-[120px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={severityData}
                    margin={{ top: 4, right: 4, bottom: 0, left: -24 }}
                  >
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 9, fill: '#8A93A6' }}
                      axisLine={{ stroke: '#FF2D55', strokeOpacity: 0.5 }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 9, fill: '#8A93A6' }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(255,45,85,0.08)' }}
                      contentStyle={{
                        background: '#05070D',
                        border: '1px solid rgba(255,45,85,0.4)',
                        borderRadius: 8,
                        fontSize: 11,
                        color: '#E6E9F2',
                      }}
                      labelStyle={{ color: '#FFFFFF', fontSize: 10 }}
                    />
                    <Bar dataKey="count" radius={[3, 3, 0, 0]}>
                      {severityData.map((row) => (
                        <Cell key={row.name} fill={row.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
