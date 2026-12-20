// =============================================================================
// CYBERSLEUTH AI - Upload Evidence Page
// =============================================================================
// Premium drag-and-drop intake (master prompt §6): multi-file queue, per-file
// validation, real upload progress (live API) / staged progress (demo), remove
// and retry states. The backend contract is unchanged - files are still sent
// one at a time through evidenceAPI.upload, sequentially.
// =============================================================================

import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, CardHeader } from '@/ui/Card'
import { Button } from '@/ui/Button'
import {
  FileScan,
  ChevronLeft,
  FileImage,
  FileVideo,
  FileAudio,
  FileText,
  FileCode,
  AlertCircle,
  ShieldCheck,
  Upload,
  X,
  CheckCircle2,
  Loader2,
} from 'lucide-react'
import { investigationsAPI, evidenceAPI, DEMO_MODE } from '@/services/api'
import { useNavigate } from 'react-router-dom'
import { cn } from '@/utils/cn'

const supportedTypes = [
  { label: 'Images', ext: 'JPG, JPEG, PNG, TIFF, WEBP', mimes: ['image/'], icon: FileImage },
  { label: 'Videos', ext: 'MP4, MOV', mimes: ['video/'], icon: FileVideo },
  { label: 'Audio', ext: 'WAV, MP3, M4A', mimes: ['audio/'], icon: FileAudio },
  { label: 'Documents', ext: 'PDF, DOCX, TXT', mimes: ['application/pdf', 'text/'], icon: FileText },
  { label: 'Data', ext: 'JSON, CSV, XML', mimes: ['application/json', 'application/xml', 'text/'], icon: FileCode },
  { label: 'Android', ext: 'APK', mimes: ['application/vnd.android.package-archive'], icon: FileCode },
]

const MAX_SIZE_MB = 100

type QueueStatus = 'queued' | 'hashing' | 'uploading' | 'done' | 'error'

interface QueueItem {
  id: string
  file: File
  status: QueueStatus
  progress: number
  hash?: string
  error?: string
  result?: any
}

let seq = 0

function acceptsType(file: File): boolean {
  // Files without a MIME type are passed through - the backend validates them.
  if (!file.type) return true
  return supportedTypes.some((t) =>
    t.mimes.some((m) => (m.endsWith('/') ? file.type.startsWith(m) : file.type === m)),
  )
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

async function hashFile(file: File): Promise<string | undefined> {
  try {
    const buf = await file.arrayBuffer()
    const digest = await crypto.subtle.digest('SHA-256', buf)
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  } catch {
    return undefined
  }
}

export function UploadEvidencePage() {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [dragging, setDragging] = useState(false)
  const [investigations, setInvestigations] = useState<any[]>([])
  const [investigationId, setInvestigationId] = useState('')
  const [uploading, setUploading] = useState(false)
  const [pageError, setPageError] = useState<string | null>(null)

  useEffect(() => {
    investigationsAPI
      .list()
      .then((res) => setInvestigations(res.data || []))
      .catch(() => setPageError('Investigations could not be loaded.'))
  }, [])

  const addFiles = (files: FileList | File[]) => {
    const next: QueueItem[] = []
    Array.from(files).forEach((f) => {
      const tooBig = f.size > MAX_SIZE_MB * 1024 * 1024
      const wrongType = !acceptsType(f)
      next.push({
        id: `q${++seq}`,
        file: f,
        status: 'error',
        progress: 0,
        error: tooBig
          ? `Exceeds the ${MAX_SIZE_MB} MB limit`
          : wrongType
            ? `Unsupported type${f.type ? ` (${f.type})` : ''}`
            : undefined,
      })
      if (!tooBig && !wrongType) {
        const item = next[next.length - 1]
        item.status = 'hashing'
        hashFile(f).then((hash) => {
          setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, hash, status: 'queued' } : q)))
        })
      }
    })
    setQueue((prev) => [...prev, ...next])
  }

  const removeItem = (id: string) => {
    if (uploading) return
    setQueue((prev) => prev.filter((q) => q.id !== id))
  }

  const clearAll = () => {
    if (uploading) return
    setQueue([])
  }

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (uploading) return
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files)
  }

  const validItems = queue.filter((q) => q.status === 'queued' || q.status === 'error' || q.status === 'done')
  const pendingItems = queue.filter((q) => q.status === 'queued' || q.status === 'hashing')
  const doneItems = queue.filter((q) => q.status === 'done')

  const handleUpload = async () => {
    if (pendingItems.length === 0 || !investigationId || uploading) return
    setUploading(true)
    setPageError(null)

    for (const item of queue.filter((q) => q.status === 'queued')) {
      setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'uploading', progress: 4, error: undefined } : q)))

      // Staged progress for demo mode; live mode reports real XHR progress.
      let staged = 4
      const timer = DEMO_MODE
        ? window.setInterval(() => {
            staged = Math.min(90, staged + 12)
            setQueue((prev) => prev.map((q) => (q.id === item.id && q.status === 'uploading' ? { ...q, progress: staged } : q)))
          }, 120)
        : null

      try {
        const res = await evidenceAPI.upload(item.file, investigationId, (pct) => {
          setQueue((prev) => prev.map((q) => (q.id === item.id && q.status === 'uploading' ? { ...q, progress: pct } : q)))
        })
        if (timer) window.clearInterval(timer)
        setQueue((prev) =>
          prev.map((q) => (q.id === item.id ? { ...q, status: 'done', progress: 100, result: res.data } : q)),
        )
      } catch (err: any) {
        if (timer) window.clearInterval(timer)
        const detail = err?.response?.data?.detail
        setQueue((prev) =>
          prev.map((q) =>
            q.id === item.id
              ? { ...q, status: 'error', progress: 0, error: typeof detail === 'string' ? detail : 'Upload failed — see server log' }
              : q,
          ),
        )
      }
    }
    setUploading(false)
  }

  const allDone = doneItems.length > 0 && pendingItems.length === 0 && !uploading

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <button
          onClick={() => navigate(-1)}
          className="text-text-secondary/60 hover:text-text-main lg:hidden"
          aria-label="Back"
        >
          <ChevronLeft size={20} />
        </button>
        <div>
          <h2 className="font-display text-2xl font-bold text-text-main md:text-3xl">Upload Evidence</h2>
          <p className="mt-1 text-sm text-text-secondary">
            Secure intake with SHA-256 hashing and chain-of-custody tracking.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* ------------------------------------------------------------ intake */}
        <div className="space-y-4 lg:col-span-1">
          <Card>
            <CardHeader title="Evidence Intake" />
            <div className="space-y-4">
              {/* Drop zone */}
              <div
                onDragOver={(e) => { e.preventDefault(); if (!uploading) setDragging(true) }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
                onClick={() => !uploading && inputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click() } }}
                aria-label="Drop digital evidence or browse files"
                className={cn(
                  'relative cursor-pointer rounded-xl border-2 border-dashed px-6 py-8 text-center transition-all',
                  dragging
                    ? 'border-primary-cyan bg-primary-cyan/10 shadow-glow-cyan'
                    : 'border-border hover:border-primary-cyan/50 hover:bg-secondary/30',
                  uploading && 'pointer-events-none opacity-60',
                )}
              >
                <input
                  ref={inputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) addFiles(e.target.files)
                    e.target.value = ''
                  }}
                  aria-label="Choose evidence files"
                />
                <div className="flex flex-col items-center gap-3">
                  <span
                    className={cn(
                      'flex h-14 w-14 items-center justify-center rounded-2xl border transition-colors',
                      dragging ? 'border-primary-cyan bg-primary-cyan/15 text-primary-cyan' : 'border-border bg-secondary text-text-secondary',
                    )}
                  >
                    <Upload size={26} />
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold uppercase tracking-wide text-text-main">
                      Drop your digital evidence
                    </p>
                    <p className="mt-1 text-xs text-text-secondary">
                      Upload files to begin your investigation.
                    </p>
                  </div>
                  <span className="btn-primary !px-4 !py-2 text-xs">
                    <FileScan size={14} /> Browse Evidence
                  </span>
                </div>
              </div>

              {/* Investigation select */}
              <div className="space-y-2">
                <label className="label" htmlFor="upload-investigation">
                  Investigation <span className="text-error">*</span>
                </label>
                <select
                  id="upload-investigation"
                  className="input"
                  value={investigationId}
                  onChange={(e) => setInvestigationId(e.target.value)}
                  required
                  disabled={uploading}
                >
                  <option value="">Select an investigation…</option>
                  {investigations.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.case_id} — {inv.title}
                    </option>
                  ))}
                </select>
              </div>

              {pageError && (
                <div className="flex items-start gap-2 rounded-lg border border-error/20 bg-error/10 p-2.5 text-xs text-error">
                  <AlertCircle size={14} className="mt-0.5 shrink-0" />
                  {pageError}
                </div>
              )}

              {/* Queue */}
              {queue.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                      Queue · {queue.length} file{queue.length > 1 ? 's' : ''}
                    </span>
                    <button
                      onClick={clearAll}
                      disabled={uploading}
                      className="text-[11px] text-text-secondary hover:text-error disabled:opacity-40"
                    >
                      Clear all
                    </button>
                  </div>

                  <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {queue.map((item) => (
                      <li key={item.id} className="rounded-lg border border-border bg-secondary/50 p-2.5">
                        <div className="flex items-start gap-2.5">
                          <span
                            className={cn(
                              'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border',
                              item.status === 'done'
                                ? 'border-success/40 bg-success/10 text-success'
                                : item.status === 'error'
                                  ? 'border-error/40 bg-error/10 text-error'
                                  : 'border-primary-cyan/30 bg-primary-cyan/10 text-primary-cyan',
                            )}
                          >
                            {item.status === 'done' ? (
                              <CheckCircle2 size={14} />
                            ) : item.status === 'error' ? (
                              <AlertCircle size={14} />
                            ) : item.status === 'uploading' || item.status === 'hashing' ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <FileScan size={14} />
                            )}
                          </span>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-text-main" title={item.file.name}>
                              {item.file.name}
                            </p>
                            <p className="mt-0.5 text-[10px] text-text-secondary">
                              {formatSize(item.file.size)}
                              {item.hash ? (
                                <span className="ml-1.5 font-mono text-[9px] text-text-secondary/70" title={item.hash}>
                                  · {item.hash.slice(0, 12)}…
                                </span>
                              ) : item.status === 'hashing' ? ' · hashing…' : ''}
                            </p>

                            {item.error && <p className="mt-1 text-[10px] text-error">{item.error}</p>}

                            {(item.status === 'uploading' || item.status === 'done') && (
                              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-background">
                                <div
                                  className={cn(
                                    'h-full rounded-full transition-all duration-300',
                                    item.status === 'done' ? 'bg-success' : 'bg-gradient-to-r from-primary-blue to-primary-cyan',
                                  )}
                                  style={{ width: `${item.progress}%` }}
                                />
                              </div>
                            )}
                          </div>

                          {!uploading && (
                            <button
                              onClick={() => removeItem(item.id)}
                              className="rounded p-1 text-text-secondary hover:bg-error/10 hover:text-error"
                              aria-label={`Remove ${item.file.name}`}
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <Button
                variant="primary"
                onClick={handleUpload}
                disabled={pendingItems.length === 0 || !investigationId || uploading}
                className="w-full"
              >
                {uploading ? (
                  <span className="flex items-center gap-2">
                    <Loader2 size={15} className="animate-spin" />
                    Uploading {pendingItems.length} file{pendingItems.length > 1 ? 's' : ''}…
                  </span>
                ) : allDone ? (
                  <span className="flex items-center gap-2 text-success">
                    <ShieldCheck size={16} /> {doneItems.length} uploaded & verified
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <Upload size={16} /> Upload {pendingItems.length > 0 ? `${pendingItems.length} ` : ''}Evidence
                  </span>
                )}
              </Button>
            </div>
          </Card>
        </div>

        {/* ---------------------------------------------------------- side info */}
        <div className="space-y-4 lg:col-span-2">
          {allDone ? (
            <Card>
              <CardHeader title="Upload Complete" />
              <div className="space-y-4">
                <div className="rounded-lg border border-success/20 bg-success/5 p-4">
                  <p className="flex items-center gap-2 text-sm font-semibold text-success">
                    <ShieldCheck size={16} /> {doneItems.length} file{doneItems.length > 1 ? 's' : ''} stored and hash-verified
                  </p>
                  <p className="mt-2 text-xs text-text-secondary">
                    The originals are in the immutable bucket; forensic modules will process copies only.
                  </p>
                </div>

                <ul className="space-y-2">
                  {doneItems.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/50 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-text-main">{item.file.name}</p>
                        <p className="mt-0.5 break-all font-mono text-[10px] text-text-secondary">
                          SHA-256: {item.result?.sha256_hash || item.hash || '—'}
                        </p>
                      </div>
                      <span className="badge badge-success shrink-0">{item.result?.status || 'uploaded'}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap gap-3">
                  <Button variant="primary" asChild>
                    <Link to={`/investigations/${investigationId}`}>Open Investigation</Link>
                  </Button>
                  <Button variant="secondary" asChild>
                    <Link to="/evidence">Evidence Vault</Link>
                  </Button>
                  <Button variant="cyan" asChild>
                    <Link to="/deeptrace">Analyze with DeepTrace</Link>
                  </Button>
                </div>
              </div>
            </Card>
          ) : (
            <Card>
              <CardHeader title="Supported File Types" />
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {supportedTypes.map((t) => (
                  <div key={t.label} className="flex items-center gap-3 rounded-lg border border-border bg-secondary p-3">
                    <t.icon size={16} className="text-primary-cyan" />
                    <div className="min-w-0">
                      <p className="text-sm text-text-main">{t.label}</p>
                      <p className="truncate text-xs text-text-secondary/70">{t.ext}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-5 rounded-lg border border-border/50 bg-secondary/50 p-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-secondary/70">
                  Integrity &amp; Custody
                </p>
                <ul className="list-inside list-disc space-y-1 text-xs text-text-secondary">
                  <li>SHA-256 computed on upload; the stored object is re-hashed and compared</li>
                  <li>Original file stored in the immutable originals bucket (never rewritten)</li>
                  <li>Append-only chain-of-custody event created automatically</li>
                  <li>Forensic modules process copies, never the original</li>
                </ul>
              </div>

              {validItems.length > 0 && (
                <div className="mt-4 rounded-lg border border-primary-cyan/20 bg-primary-cyan/5 p-4 text-xs text-text-secondary">
                  <span className="font-semibold text-primary-cyan">{validItems.length} file(s)</span> ready —
                  select an investigation, then press Upload Evidence.
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}