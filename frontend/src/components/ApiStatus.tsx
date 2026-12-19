// =============================================================================
// CYBERSLEUTH AI - API status indicator (compact, no pop-ups)
// =============================================================================
// Shows whether the backend actually answers. Designed to be compact and
// non-intrusive - no modals, no pop-up boxes, just a small inline indicator.
// Also exports the `useNotification` toast hook used by the pages.
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Check, AlertTriangle, Info, X } from 'lucide-react'
import { resolveApiBase } from '@/services/runtimeConfig'

type Status = 'checking' | 'online' | 'offline' | 'demo'

export function ApiStatus() {
  const [status, setStatus] = useState<Status>('checking')
  const isDemo =
    ((import.meta as any).env.VITE_DEMO_MODE ?? '').toString().toLowerCase() === 'true'

  const check = useCallback(async () => {
    if (isDemo) {
      setStatus('demo')
      return
    }
    setStatus('checking')
    try {
      const resolved = await resolveApiBase()
      // The resolver falls back to the first candidate when nothing answers,
      // so the health request is repeated here to be certain.
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 6000)
      const response = await fetch(`${resolved}/health`, {
        cache: 'no-store',
        signal: controller.signal,
      })
      clearTimeout(timer)
      setStatus(response.ok ? 'online' : 'offline')
    } catch {
      setStatus('offline')
    }
  }, [isDemo])

  useEffect(() => {
    check()
    if (isDemo) return
    const timer = setInterval(check, 30000)
    return () => clearInterval(timer)
  }, [check, isDemo])

  // Compact styling - no modals, no pop-up boxes
  const tone =
    status === 'online'
      ? 'text-success border-success/20 bg-success/10'
      : status === 'offline'
        ? 'text-error border-error/30 bg-error/10'
        : status === 'demo'
          ? 'text-primary-cyan border-primary-blue/30 bg-primary-blue/10'
          : 'text-text-secondary/70 border-white/10 bg-white/5'

  const icon =
    status === 'online' ? (
      <Check size={12} />
    ) : status === 'offline' ? (
      <AlertTriangle size={12} />
    ) : status === 'demo' ? (
      <Check size={12} />
    ) : (
      <Loader2 size={12} className="animate-spin" />
    )

  const label =
    status === 'online'
      ? 'Connected'
      : status === 'offline'
        ? 'Disconnected'
        : status === 'demo'
          ? 'Demo mode'
          : 'Checking…'

  return (
    <div
      className={`mb-3 flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs ${tone}`}
      role="status"
    >
      {icon}
      <span className="truncate">{label}</span>
      {status === 'offline' && (
        <button
          type="button"
          onClick={check}
          className="ml-auto shrink-0 underline underline-offset-2 opacity-70 hover:opacity-100"
        >
          retry
        </button>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Notification toasts (used by the dashboard and analysis pages)
// ---------------------------------------------------------------------------
type ToastKind = 'info' | 'success' | 'warning' | 'error'

type Toast = {
  id: number
  kind: ToastKind
  message: string
}

let toastId = 0
let listeners: Array<(toasts: Toast[]) => void> = []
let toasts: Toast[] = []

function pushToast(kind: ToastKind, message: string) {
  const id = ++toastId
  toasts = [...toasts, { id, kind, message }]
  listeners.forEach((fn) => fn(toasts))
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id)
    listeners.forEach((fn) => fn(toasts))
  }, 4000)
}

export function useNotification() {
  const [items, setItems] = useState<Toast[]>(toasts)

  useEffect(() => {
    listeners.push(setItems)
    return () => {
      listeners = listeners.filter((fn) => fn !== setItems)
    }
  }, [])

  return {
    showInfo: (message: string) => pushToast('info', message),
    showSuccess: (message: string) => pushToast('success', message),
    showWarning: (message: string) => pushToast('warning', message),
    showError: (message: string) => pushToast('error', message),
    dismiss: (id: number) => {
      toasts = toasts.filter((t) => t.id !== id)
      listeners.forEach((fn) => fn(toasts))
    },
    toasts: items,
  }
}

// Renders the toast stack. Mount once inside the app layout.
export function NotificationHost() {
  const { toasts: items, dismiss } = useNotification()
  if (items.length === 0) return null
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2">
      {items.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs shadow-lg backdrop-blur ${
            t.kind === 'success'
              ? 'border-success/30 bg-success/10 text-success'
              : t.kind === 'error'
                ? 'border-error/30 bg-error/10 text-error'
                : t.kind === 'warning'
                  ? 'border-warning/30 bg-warning/10 text-warning'
                  : 'border-primary-cyan/30 bg-primary-cyan/10 text-primary-cyan'
          }`}
        >
          {t.kind === 'success' ? (
            <Check size={14} className="mt-0.5 shrink-0" />
          ) : t.kind === 'error' ? (
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          ) : t.kind === 'warning' ? (
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          ) : (
            <Info size={14} className="mt-0.5 shrink-0" />
          )}
          <span className="min-w-0 flex-1">{t.message}</span>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            className="shrink-0 opacity-60 hover:opacity-100"
            aria-label="Dismiss"
          >
            <X size={12} />
          </button>
        </div>
      ))}
    </div>
  )
}