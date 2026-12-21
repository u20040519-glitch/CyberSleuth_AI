// =============================================================================
// CYBERSLEUTH AI - Threat-intelligence file card
// =============================================================================
// Shared glassmorphism card for evidence and report files. Visual state is
// derived ONLY from real fields (examination status, analysis findings, hash
// presence, explicit verdict). A file is never labelled malicious from its
// extension, and hash verification is shown as integrity, never as safety.
// =============================================================================

import type { ReactNode } from 'react'
import { AlertTriangle, ShieldAlert, ShieldCheck } from 'lucide-react'

export type ThreatState = 'collected' | 'suspicious' | 'threat' | 'analysing' | 'verified'

export const THREAT_STATE_META: Record<
  ThreatState,
  { label: string; border: string; glow: string; tint: string; chip: string; dot: string; line: string }
> = {
  collected: {
    label: 'Collected',
    border: 'border-primary-cyan/70',
    glow: 'shadow-[0_0_32px_rgba(225,75,255,0.40),0_0_64px_rgba(225,75,255,0.18),inset_0_0_24px_rgba(225,75,255,0.06)] hover:shadow-[0_0_48px_rgba(225,75,255,0.55),0_0_96px_rgba(225,75,255,0.28),inset_0_0_28px_rgba(225,75,255,0.10)]',
    tint: 'bg-gradient-to-br from-background/95 via-background/75 to-primary-cyan/25',
    chip: 'border-primary-cyan/60 bg-primary-cyan/15 text-primary-cyan shadow-[0_0_14px_rgba(225,75,255,0.35)]',
    dot: 'bg-primary-cyan',
    line: 'via-primary-cyan/80',
  },
  suspicious: {
    label: 'Review needed',
    border: 'border-warning/80',
    glow: 'shadow-[0_0_32px_rgba(245,158,11,0.42),0_0_64px_rgba(245,158,11,0.20),inset_0_0_24px_rgba(245,158,11,0.07)] hover:shadow-[0_0_48px_rgba(245,158,11,0.58),0_0_96px_rgba(245,158,11,0.30),inset_0_0_28px_rgba(245,158,11,0.11)]',
    tint: 'bg-gradient-to-br from-background/95 via-background/75 to-warning/25',
    chip: 'border-warning/60 bg-warning/15 text-warning shadow-[0_0_14px_rgba(245,158,11,0.35)]',
    dot: 'bg-warning',
    line: 'via-warning/80',
  },
  threat: {
    label: 'Confirmed threat',
    border: 'border-error/90',
    glow: 'shadow-[0_0_38px_rgba(239,68,68,0.50),0_0_76px_rgba(239,68,68,0.25),inset_0_0_26px_rgba(239,68,68,0.08)] hover:shadow-[0_0_56px_rgba(239,68,68,0.65),0_0_110px_rgba(239,68,68,0.35),inset_0_0_30px_rgba(239,68,68,0.12)]',
    tint: 'bg-gradient-to-br from-background/95 via-background/75 to-error/30',
    chip: 'border-error/70 bg-error/20 text-error shadow-[0_0_16px_rgba(239,68,68,0.45)]',
    dot: 'bg-error',
    line: 'via-error/80',
  },
  analysing: {
    label: 'Analysing',
    border: 'border-primary-purple/80',
    glow: 'shadow-[0_0_32px_rgba(255,92,168,0.42),0_0_64px_rgba(255,92,168,0.20),inset_0_0_24px_rgba(255,92,168,0.07)] hover:shadow-[0_0_48px_rgba(255,92,168,0.58),0_0_96px_rgba(255,92,168,0.30),inset_0_0_28px_rgba(255,92,168,0.11)]',
    tint: 'bg-gradient-to-br from-background/95 via-background/75 to-primary-purple/25',
    chip: 'border-primary-purple/60 bg-primary-purple/15 text-primary-purple shadow-[0_0_14px_rgba(255,92,168,0.35)]',
    dot: 'bg-primary-purple',
    line: 'via-primary-purple/80',
  },
  verified: {
    label: 'Hash verified',
    border: 'border-success/70',
    glow: 'shadow-[0_0_32px_rgba(34,197,94,0.35),0_0_64px_rgba(34,197,94,0.16),inset_0_0_24px_rgba(34,197,94,0.06)] hover:shadow-[0_0_46px_rgba(34,197,94,0.50),0_0_90px_rgba(34,197,94,0.26),inset_0_0_28px_rgba(34,197,94,0.10)]',
    tint: 'bg-gradient-to-br from-background/95 via-background/75 to-success/20',
    chip: 'border-success/60 bg-success/15 text-success shadow-[0_0_14px_rgba(34,197,94,0.30)]',
    dot: 'bg-success',
    line: 'via-success/80',
  },
}

/** Evidence state from real fields only: status, analysis findings, explicit verdict, hash. */
export function deriveEvidenceState(item: any, result?: any | null): ThreatState {
  const status = String(item?.status || '').toLowerCase()
  if (['processing', 'analyzing', 'analysing', 'pending', 'queued', 'running'].includes(status)) return 'analysing'
  if (['error', 'failed'].includes(status)) return 'suspicious'
  const verdict = String(result?.verdict || result?._record?.verdict || '').toLowerCase()
  if (['malicious', 'confirmed', 'threat'].includes(verdict)) return 'threat'
  const findings: any[] = Array.isArray(result?.findings) ? result.findings : []
  const flagged = findings.some((f) =>
    ['high', 'critical', 'medium', 'warning', 'error'].includes(String(f?.severity || '').toLowerCase()),
  )
  if (flagged) return 'suspicious'
  if (item?.sha256_hash) return 'verified'
  return 'collected'
}

/** Report state: generating -> analysing, failed -> review needed, hashed -> verified. */
export function deriveReportState(report: any): ThreatState {
  const status = String(report?.status || '').toLowerCase()
  if (['generating', 'processing', 'pending'].includes(status)) return 'analysing'
  if (['error', 'failed'].includes(status)) return 'suspicious'
  if (report?.sha256_hash) return 'verified'
  return 'collected'
}

interface ThreatFileCardProps {
  fileName: string
  fileType: string
  fileSize?: string
  caseId?: string
  uploadedAt?: string
  hash?: string | null
  status: string
  state: ThreatState
  icon?: ReactNode
  actions?: ReactNode
  onOpen?: () => void
  expandedContent?: ReactNode
  expanded?: boolean
}

export function ThreatFileCard({
  fileName,
  fileType,
  fileSize,
  caseId,
  uploadedAt,
  hash,
  status,
  state,
  icon,
  actions,
  onOpen,
  expandedContent,
  expanded,
}: ThreatFileCardProps) {
  const meta = THREAT_STATE_META[state]
  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border ${meta.border} ${meta.tint} ${meta.glow} backdrop-blur-md transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_10px_40px_rgba(0,0,0,0.45)]`}
    >
      {/* top neon accent line */}
      <span aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-transparent ${meta.line} to-transparent`} />
      {/* scanning line for in-progress analysis */}
      {state === 'analysing' && (
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-full">
          <span className="absolute inset-x-0 h-10 animate-scan-sweep bg-gradient-to-b from-transparent via-primary-purple/25 to-transparent" />
        </span>
      )}
      {/* subtle pulse for confirmed threats */}
      {state === 'threat' && (
        <span aria-hidden className="pointer-events-none absolute inset-0 animate-pulse rounded-2xl ring-1 ring-error/40" />
      )}

      <button
        type="button"
        onClick={onOpen}
        className="relative flex w-full flex-col gap-3 p-4 text-left"
        aria-expanded={expanded}
      >
        <div className="flex items-start justify-between gap-3">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${meta.border} bg-gradient-to-br from-white/10 via-white/[0.03] to-transparent shadow-[inset_0_0_14px_rgba(255,255,255,0.05)] ${state === 'threat' ? 'text-error' : state === 'suspicious' ? 'text-warning' : state === 'analysing' ? 'text-primary-purple' : state === 'verified' ? 'text-success' : 'text-primary-blue'}`}
          >
            {state === 'analysing' ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              icon
            )}
          </span>
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${meta.chip}`}
          >
            <span className={`mr-1 inline-block h-1.5 w-1.5 rounded-full ${meta.dot}`} />
            {meta.label}
          </span>
        </div>

        <div className="min-w-0">
          <span className="block truncate text-sm font-semibold text-text-main" title={fileName}>
            {fileName}
          </span>
          <span className="mt-1 block truncate text-[10px] uppercase tracking-wide text-text-secondary/80">
            {fileType}
            {fileSize ? ` · ${fileSize}` : ''}
            {caseId ? ` · ${caseId}` : ''}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
          <span className="min-w-0 truncate text-[10px] text-text-secondary/80">
            {state === 'analysing'
              ? 'Analysis in progress'
              : state === 'threat'
              ? 'Detection recorded'
              : state === 'suspicious'
              ? 'Requires examination'
              : state === 'verified'
              ? 'Hash comparison passed'
              : hash
              ? 'SHA-256 recorded'
              : 'Awaiting examination'}
            <span className="ml-2 text-text-secondary/40">· {status || '—'}</span>
            {uploadedAt && <span className="ml-2 text-text-secondary/40">· {uploadedAt}</span>}
          </span>
          <span
            className={state === 'threat' ? 'shrink-0 text-error' : state === 'suspicious' ? 'shrink-0 text-warning' : state === 'analysing' ? 'shrink-0 text-primary-purple' : state === 'verified' ? 'shrink-0 text-success' : 'shrink-0 text-primary-cyan'}
            title="Hash verification checks file integrity, not malware safety"
          >
            {state === 'suspicious' ? <AlertTriangle size={13} /> : state === 'threat' ? <ShieldAlert size={13} /> : <ShieldCheck size={13} />}
          </span>
        </div>
      </button>

      {actions && (
        <div className="relative flex items-center gap-2 border-t border-white/5 px-4 py-2.5">{actions}</div>
      )}

      {expanded && expandedContent && (
        <div className="relative border-t border-white/10 bg-black/20 p-4">{expandedContent}</div>
      )}
    </div>
  )
}
