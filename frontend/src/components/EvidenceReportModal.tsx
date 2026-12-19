// =============================================================================
// CYBERSLEUTH AI - Per-evidence examination report
// =============================================================================

import { useMemo } from 'react'
import { AlertTriangle, CheckCircle2, Clock3, Download, Printer, X } from 'lucide-react'
import { buildEvidenceReport, reportToText } from '@/utils/analysisReport'

interface Props {
  evidence: any
  result: any | null
  investigation?: any
  onClose: () => void
}

export function EvidenceReportModal({ evidence, result, investigation, onClose }: Props) {
  const report = useMemo(
    () => buildEvidenceReport(evidence, result, investigation),
    [evidence, result, investigation],
  )

  const download = () => {
    const blob = new Blob([reportToText(report)], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${report.reference}.txt`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const tone = report.verdict === 'indicators' ? 'warning' : report.verdict === 'no-indicators' ? 'success' : 'info'

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 md:p-8" onMouseDown={onClose}>
      <div className="w-full max-w-3xl overflow-hidden rounded-xl border border-border bg-card shadow-cyber" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-secondary/30 px-5 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary-cyan">Forensic examination report</p>
            <h2 className="mt-1 text-lg font-bold text-text-main">{report.evidence.filename}</h2>
            <p className="mt-1 font-mono text-[10px] text-text-secondary/70">{report.reference} · generated {new Date(report.generatedAt).toLocaleString()}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => window.print()} className="btn-secondary text-[11px]"><Printer size={13} /> Print</button>
            <button onClick={download} className="btn-primary text-[11px]"><Download size={13} /> Download</button>
            <button onClick={onClose} className="rounded-lg p-2 text-text-secondary hover:bg-secondary hover:text-text-main" aria-label="Close report"><X size={16} /></button>
          </div>
        </div>

        <div className="space-y-5 p-5">
          <div className={`flex items-center gap-3 rounded-lg border px-4 py-3 ${
            tone === 'warning' ? 'border-warning/40 bg-warning/10' : tone === 'success' ? 'border-success/40 bg-success/10' : 'border-border bg-secondary/30'
          }`}>
            {tone === 'warning' ? <AlertTriangle size={18} className="text-warning" /> : tone === 'success' ? <CheckCircle2 size={18} className="text-success" /> : <Clock3 size={18} className="text-text-secondary" />}
            <div>
              <p className={`text-xs font-bold ${tone === 'warning' ? 'text-warning' : tone === 'success' ? 'text-success' : 'text-text-main'}`}>
                {report.verdict === 'indicators'
                  ? 'Manipulation indicators present'
                  : report.verdict === 'no-indicators'
                    ? 'No high-severity indicators recorded'
                    : 'Awaiting analysis'}
              </p>
              <p className="text-[11px] text-text-secondary">
                {report.confidence !== null
                  ? `Module confidence ${(report.confidence * 100).toFixed(1)}% · ${report.findings.length} observation(s)`
                  : `${report.findings.length} observation(s) recorded`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-secondary/20 p-4 text-[11px] md:grid-cols-4">
            {[
              ['Type', report.evidence.type],
              ['Size', report.evidence.size],
              ['Status', report.evidence.status],
              ['Case', report.evidence.caseId],
              ['Received', report.evidence.uploadedAt],
              ['SHA-256', report.evidence.hash ? `${report.evidence.hash.slice(0, 16)}…` : 'not recorded'],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-[9px] uppercase tracking-wide text-text-secondary/60">{label}</p>
                <p className="mt-0.5 truncate font-mono text-text-main" title={String(value)}>{value}</p>
              </div>
            ))}
          </div>

          {report.findings.length > 0 && (
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-secondary">Observed findings</h3>
              <div className="overflow-hidden rounded-lg border border-border">
                <table className="data-table w-full">
                  <thead>
                    <tr><th>Observation</th><th>Severity</th><th>Method</th></tr>
                  </thead>
                  <tbody>
                    {report.findings.map((f, i) => (
                      <tr key={i}>
                        <td>
                          <p className="text-xs font-medium text-text-main">{f.label}</p>
                          <p className="text-[10px] text-text-secondary">{f.detail}</p>
                        </td>
                        <td className={`text-[10px] font-semibold uppercase ${['critical', 'high', 'error'].includes(f.severity.toLowerCase()) ? 'text-warning' : 'text-success'}`}>{f.severity}</td>
                        <td className="text-[10px] text-text-secondary">{f.method}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <div className="space-y-4">
            {report.sections.map((s) => (
              <section key={s.title}>
                <h3 className="mb-1 text-xs font-semibold text-primary-cyan">{s.title}</h3>
                <p className="text-[12px] leading-relaxed text-text-secondary">{s.body}</p>
              </section>
            ))}
          </div>

          <p className="border-t border-border/70 pt-3 text-[10px] text-text-secondary/60">
            Prepared from the evidence record and the analysis result held in this workspace. Examiner review is required.
          </p>
        </div>
      </div>
    </div>
  )
}
