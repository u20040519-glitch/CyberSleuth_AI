// =============================================================================
// CYBERSLEUTH AI - Public Landing Page
// =============================================================================
// Premium product homepage (master prompt §4/§5): oversized editorial hero,
// minimal navigation, interactive evidence teaser and honest analysis states.
// The page is public; signed-in visitors are redirected to their dashboard.
// =============================================================================

import { Navigate, Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowRight,
  Clock,
  FileBarChart,
  FileScan,
  Fingerprint,
  FolderOpen,
  Layers,
  Network,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'

const NAV_ITEMS = [
  { label: 'Overview', href: '#overview' },
  { label: 'Investigations', href: '#investigations' },
  { label: 'Evidence', href: '#evidence' },
  { label: 'AI Analysis', href: '#analysis' },
  { label: 'Reports', href: '#reports' },
]

const FEATURES = [
  {
    icon: FolderOpen,
    title: 'Case Management',
    text: 'Open investigations, assign priorities and follow every case from intake to closure with a full audit trail.',
    href: '#investigations',
  },
  {
    icon: FileScan,
    title: 'Evidence Vault',
    text: 'Every file is hashed with SHA-256 at intake and stored in an immutable chain-of-custody vault.',
    href: '#evidence',
  },
  {
    icon: Sparkles,
    title: 'AI Analysis',
    text: 'DeepTrace, VoiceProof, SpyTrace and correlation modules turn raw evidence into reviewable findings.',
    href: '#analysis',
  },
  {
    icon: FileBarChart,
    title: 'Forensic Reports',
    text: 'Generate structured reports that separate verified findings from AI-generated hypotheses.',
    href: '#reports',
  },
]

const ANALYSIS_STATES = [
  {
    tone: 'text-success',
    ring: 'border-success/30 bg-success/5',
    dot: 'bg-success',
    title: 'Verified findings',
    text: 'Deterministic results recomputed from the stored evidence — hash matches, metadata, EXIF, timestamps.',
  },
  {
    tone: 'text-primary-purple',
    ring: 'border-primary-purple/30 bg-primary-purple/5',
    dot: 'bg-primary-purple',
    title: 'AI-generated hypotheses',
    text: 'Model-suggested interpretations, always labelled as hypotheses and awaiting investigator review.',
  },
  {
    tone: 'text-text-secondary',
    ring: 'border-border bg-secondary/40',
    dot: 'bg-text-secondary',
    title: 'Pending / unavailable',
    text: 'Analyses that have not run yet are shown as pending — nothing is ever presented as complete by default.',
  },
]

const MODULES = ['DeepTrace', 'VoiceProof', 'SpyTrace', 'CyberSleuth', 'Correlation Engine', 'Reports']

function AICoreVisual() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[520px]" aria-hidden="true">
      {/* Ambient glow */}
      <div className="absolute inset-[12%] rounded-full bg-primary-blue/25 blur-[90px]" />
      <div className="absolute inset-[30%] rounded-full bg-primary-purple/25 blur-[60px]" />

      <svg viewBox="0 0 400 400" className="relative h-full w-full">
        <defs>
          <linearGradient id="coreGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#477BFF" />
            <stop offset="55%" stopColor="#38D9FF" />
            <stop offset="100%" stopColor="#8957FF" />
          </linearGradient>
          <radialGradient id="coreFill" cx="35%" cy="30%">
            <stop offset="0%" stopColor="#38D9FF" stopOpacity="0.9" />
            <stop offset="55%" stopColor="#477BFF" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#080B14" stopOpacity="0.9" />
          </radialGradient>
        </defs>

        {/* Outer dashed orbit */}
        <g className="animate-orbit" style={{ transformOrigin: '200px 200px' }}>
          <circle cx="200" cy="200" r="172" fill="none" stroke="url(#coreGrad)" strokeWidth="1.5" strokeDasharray="6 14" opacity="0.7" />
          <circle cx="200" cy="28" r="5" fill="#38D9FF" />
          <circle cx="372" cy="200" r="4" fill="#8957FF" />
        </g>

        {/* Middle orbit (reverse) */}
        <g className="animate-orbit-reverse" style={{ transformOrigin: '200px 200px' }}>
          <circle cx="200" cy="200" r="132" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
          <circle cx="68" cy="200" r="4.5" fill="#477BFF" />
          <circle cx="293" cy="89" r="3.5" fill="#38D9FF" />
        </g>

        {/* Network links */}
        <g stroke="rgba(56,217,255,0.35)" strokeWidth="1">
          <line x1="200" y1="200" x2="200" y2="28" />
          <line x1="200" y1="200" x2="372" y2="200" />
          <line x1="200" y1="200" x2="68" y2="200" />
          <line x1="200" y1="200" x2="293" y2="89" />
        </g>

        {/* Fingerprint ridges inside the core */}
        <g fill="none" stroke="rgba(247,248,252,0.35)" strokeWidth="1.4" strokeLinecap="round">
          <path d="M168 226 q32 -46 64 0" />
          <path d="M176 234 q24 -34 48 0" />
          <path d="M184 242 q16 -22 32 0" />
          <path d="M160 218 q40 -60 80 0" />
        </g>

        {/* Glowing AI core */}
        <circle cx="200" cy="200" r="78" fill="url(#coreFill)" stroke="url(#coreGrad)" strokeWidth="2" className="animate-glow-breathe" />
        <circle cx="200" cy="200" r="52" fill="none" stroke="rgba(247,248,252,0.25)" strokeWidth="1" />

        {/* Scan sweep across the core */}
        <g clipPath="inset(0 round 999px)">
          <rect x="122" y="168" width="156" height="2.5" fill="#38D9FF" opacity="0.85" className="animate-scan-sweep" />
        </g>

        <text x="200" y="268" textAnchor="middle" fill="rgba(247,248,252,0.75)" fontSize="11" fontFamily="JetBrains Mono, monospace" letterSpacing="4">
          EVIDENCE CORE
        </text>
      </svg>

      {/* Floating particles */}
      {[
        { top: '12%', left: '18%', size: 6, delay: '0s', color: 'bg-primary-cyan' },
        { top: '24%', left: '82%', size: 4, delay: '1.2s', color: 'bg-primary-blue' },
        { top: '70%', left: '10%', size: 5, delay: '0.6s', color: 'bg-primary-purple' },
        { top: '82%', left: '72%', size: 7, delay: '1.8s', color: 'bg-primary-cyan/70' },
        { top: '48%', left: '92%', size: 4, delay: '2.4s', color: 'bg-primary-blue/70' },
        { top: '58%', left: '4%', size: 4, delay: '3s', color: 'bg-primary-purple/70' },
      ].map((p, i) => (
        <span
          key={i}
          className={`animate-float-slow absolute rounded-full ${p.color} opacity-80`}
          style={{ top: p.top, left: p.left, width: p.size, height: p.size, animationDelay: p.delay }}
        />
      ))}
    </div>
  )
}

export function LandingPage() {
  const { isAuthenticated, isLoading } = useAuth()
  const reduce = useReducedMotion()

  // Signed-in visitors belong in the product, not on the marketing page.
  if (!isLoading && isAuthenticated) {
    return <Navigate to="/investigator" replace />
  }

  const rise = (delay = 0) => ({
    initial: reduce ? { opacity: 0 } : { opacity: 0, y: 26 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: '-80px' },
    transition: { duration: 0.65, ease: 'easeOut' as const, delay },
  })

  const primaryCta = isAuthenticated ? '/investigator' : '/register'
  const evidenceCta = isAuthenticated ? '/evidence/upload' : '/login'

  return (
    <div className="min-h-screen overflow-x-hidden bg-background text-text-main">
      {/* ---------------------------------------------------------------- nav */}
      <header className="fixed inset-x-0 top-0 z-50 border-b border-border bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary-cyan/30 bg-primary-cyan/10 text-primary-cyan shadow-glow-cyan">
              <Network size={19} />
            </span>
            <span className="text-[15px] font-bold tracking-tight">
              CyberSleuth<span className="text-primary-cyan"> AI</span>
            </span>
          </a>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="rounded-lg px-3 py-2 text-[13px] text-text-secondary transition-colors hover:bg-secondary/70 hover:text-text-main"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to={isAuthenticated ? '/investigator' : '/login'}
              className="hidden rounded-lg px-3 py-2 text-[13px] text-text-secondary transition-colors hover:text-text-main sm:block"
            >
              {isAuthenticated ? 'Dashboard' : 'Sign In'}
            </Link>
            <Link to={primaryCta} className="btn-primary !px-4 !py-2 text-[13px]">
              Start Investigation
            </Link>
          </div>
        </div>
      </header>

      {/* --------------------------------------------------------------- hero */}
      <section id="top" className="relative overflow-hidden pb-16 pt-28 md:pb-24 md:pt-36">
        <div className="hero-grid pointer-events-none absolute inset-0" />
        <div className="pointer-events-none absolute -left-40 top-0 h-[480px] w-[480px] rounded-full bg-primary-blue/15 blur-[120px]" />
        <div className="pointer-events-none absolute -right-40 top-40 h-[420px] w-[420px] rounded-full bg-primary-purple/15 blur-[120px]" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-8 lg:px-8">
          <div>
            <motion.div {...rise(0)} className="inline-flex items-center gap-2 rounded-full border border-primary-cyan/30 bg-primary-cyan/5 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-primary-cyan">
              <span className="h-1.5 w-1.5 animate-glow-breathe rounded-full bg-primary-cyan" />
              AI-Powered Digital Forensics
            </motion.div>

            <motion.h1
              {...rise(0.08)}
              className="mt-6 font-display text-[clamp(2.5rem,7vw,5.25rem)] font-extrabold leading-[0.98] tracking-tight"
            >
              SEE BEYOND THE
              <br />
              <span className="text-gradient">DIGITAL EVIDENCE.</span>
            </motion.h1>

            <motion.p {...rise(0.16)} className="mt-6 max-w-xl text-base leading-relaxed text-text-secondary md:text-lg">
              An intelligent digital forensics platform that transforms complex digital evidence into actionable intelligence.
            </motion.p>

            <motion.div {...rise(0.24)} className="mt-9 flex flex-wrap items-center gap-4">
              <Link to={primaryCta} className="btn-primary !px-7 !py-3.5 text-sm">
                Start Investigation
                <ScanLine size={16} />
              </Link>
              <a href="#overview" className="btn !px-7 !py-3.5 border border-border bg-transparent text-sm text-text-main transition-colors hover:border-primary-cyan/50 hover:text-primary-cyan">
                Explore Platform
              </a>
            </motion.div>

            <motion.div {...rise(0.32)} className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-xs text-text-secondary">
              <span className="flex items-center gap-1.5"><ShieldCheck size={14} className="text-success" /> SHA-256 chain of custody</span>
              <span className="flex items-center gap-1.5"><Layers size={14} className="text-primary-cyan" /> 16 connected modules</span>
              <span className="flex items-center gap-1.5"><Fingerprint size={14} className="text-primary-purple" /> Role-based access</span>
            </motion.div>
          </div>

          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
          >
            <AICoreVisual />
          </motion.div>
        </div>
      </section>

      {/* ------------------------------------------------------------ overview */}
      <section id="overview" className="scroll-mt-20 border-t border-border/60 py-16 md:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div {...rise()} className="max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-cyan">Overview</p>
            <h2 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight md:text-5xl">
              One platform. The complete investigation lifecycle.
            </h2>
            <p className="mt-4 text-text-secondary md:text-lg">
              Collect evidence, run forensic analysis, review AI-assisted findings and export defensible reports — without ever leaving the chain of custody.
            </p>
          </motion.div>

          <div className="mt-10 grid gap-4 sm:grid-cols-3">
            {[
              { step: '01', title: 'Collect', text: 'Drag-and-drop evidence into an immutable, hashed vault.' },
              { step: '02', title: 'Analyze', text: 'Run forensic modules that separate facts from hypotheses.' },
              { step: '03', title: 'Report', text: 'Export structured findings with timestamps and risk classes.' },
            ].map((s, i) => (
              <motion.div key={s.step} {...rise(i * 0.08)} className="panel p-6 transition-colors hover:border-primary-cyan/40">
                <span className="font-display text-sm font-bold text-primary-cyan">{s.step}</span>
                <h3 className="mt-3 font-display text-lg font-bold">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-text-secondary">{s.text}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------ investigations */}
      <section id="investigations" className="scroll-mt-20 border-t border-border/60 py-16 md:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div {...rise()} className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-cyan">Investigations</p>
              <h2 className="mt-4 font-display text-3xl font-bold tracking-tight md:text-4xl">
                Built for investigators, supervised by design.
              </h2>
            </div>
            <Link to={primaryCta} className="text-sm text-primary-cyan hover:underline">
              Open the workspace →
            </Link>
          </motion.div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((f, i) => (
              <motion.a
                key={f.title}
                href={f.href}
                {...rise(i * 0.07)}
                className="group panel flex flex-col p-6 transition-all hover:-translate-y-1 hover:border-primary-cyan/40"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary-cyan/25 bg-primary-cyan/10 text-primary-cyan transition-colors group-hover:bg-primary-cyan/20">
                  <f.icon size={20} />
                </span>
                <h3 className="mt-4 font-display text-base font-bold">{f.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-text-secondary">{f.text}</p>
                <span className="mt-4 flex items-center gap-1 text-xs text-primary-cyan opacity-0 transition-opacity group-hover:opacity-100">
                  Learn more <ScanLine size={12} />
                </span>
              </motion.a>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- evidence */}
      <section id="evidence" className="scroll-mt-20 border-t border-border/60 py-16 md:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <motion.div {...rise()}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-cyan">Evidence</p>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight md:text-5xl">
              DROP YOUR DIGITAL EVIDENCE
            </h2>
            <p className="mt-4 max-w-lg text-text-secondary md:text-lg">
              Upload files to begin your investigation. Every file is validated, hashed with SHA-256 and recorded in an append-only custody log before analysis starts.
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-text-secondary">
              {[
                'Images, video, audio, documents, data and APK files',
                'Client-side SHA-256 preview, server-side verification',
                'Originals stored immutably — modules process copies only',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <ShieldCheck size={16} className="mt-0.5 shrink-0 text-success" />
                  {line}
                </li>
              ))}
            </ul>
            <Link to={evidenceCta} className="btn-primary mt-8 !px-7 !py-3.5 text-sm">
              <Upload size={16} /> Browse Evidence
            </Link>
          </motion.div>

          {/* Drop-zone visual */}
          <motion.div {...rise(0.1)} className="relative">
            <div className="relative overflow-hidden rounded-2xl border-2 border-dashed border-primary-cyan/40 bg-secondary/40 p-10 text-center transition-colors hover:border-primary-cyan/70">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-primary-cyan/15 to-transparent animate-scan-sweep" />
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-primary-cyan/30 bg-primary-cyan/10 text-primary-cyan shadow-glow-cyan">
                <Upload size={28} />
              </span>
              <p className="mt-5 font-display text-lg font-bold">Drag files here</p>
              <p className="mt-1 text-sm text-text-secondary">or use Browse Evidence to open the secure uploader</p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {['JPG', 'PNG', 'MP4', 'WAV', 'PDF', 'JSON', 'APK'].map((ext) => (
                  <span key={ext} className="rounded-full border border-border bg-background/70 px-2.5 py-1 font-mono text-[10px] text-text-secondary">
                    {ext}
                  </span>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ------------------------------------------------------------- analysis */}
      <section id="analysis" className="scroll-mt-20 border-t border-border/60 py-16 md:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <motion.div {...rise()} className="max-w-3xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-cyan">AI Analysis</p>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight md:text-5xl">
              Analysis you can defend in court.
            </h2>
            <p className="mt-4 text-text-secondary md:text-lg">
              Every result is labelled by its evidential weight. The interface never blurs the line between what is proven, what is suggested and what has not been analysed yet.
            </p>
          </motion.div>

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {ANALYSIS_STATES.map((s, i) => (
              <motion.div key={s.title} {...rise(i * 0.08)} className={`rounded-2xl border p-6 ${s.ring}`}>
                <span className={`mb-4 flex h-2.5 w-2.5 rounded-full ${s.dot}`} />
                <h3 className={`font-display text-base font-bold ${s.tone}`}>{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-text-secondary">{s.text}</p>
              </motion.div>
            ))}
          </div>

          <motion.div {...rise(0.16)} className="mt-8 flex flex-wrap gap-2">
            {MODULES.map((m) => (
              <span key={m} className="flex items-center gap-1.5 rounded-full border border-border bg-secondary/50 px-3.5 py-1.5 text-xs text-text-secondary">
                <Sparkles size={12} className="text-primary-purple" /> {m}
              </span>
            ))}
          </motion.div>
        </div>
      </section>

      {/* -------------------------------------------------------------- reports */}
      <section id="reports" className="scroll-mt-20 border-t border-border/60 py-16 md:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <motion.div {...rise()} className="order-2 lg:order-1">
            {/* Report mock */}
            <div className="panel overflow-hidden">
              <div className="flex items-center justify-between border-b border-border px-5 py-4">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <FileBarChart size={16} className="text-primary-cyan" /> Forensic Report — CASE-2026-014
                </span>
                <span className="badge badge-success">Final</span>
              </div>
              <div className="space-y-3 p-5">
                {[
                  { label: 'Evidence inventory', value: '14 items · SHA-256 verified', tone: 'text-success' },
                  { label: 'Verified findings', value: '9 deterministic results', tone: 'text-success' },
                  { label: 'AI hypotheses', value: '3 awaiting review', tone: 'text-primary-purple' },
                  { label: 'Risk classification', value: 'High — metadata anomaly', tone: 'text-warning' },
                  { label: 'Export', value: 'PDF · CSV · JSON', tone: 'text-text-secondary' },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between rounded-lg bg-secondary/50 px-3.5 py-2.5 text-sm">
                    <span className="text-text-secondary">{row.label}</span>
                    <span className={`font-medium ${row.tone}`}>{row.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>

          <motion.div {...rise(0.08)} className="order-1 lg:order-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-primary-cyan">Reports</p>
            <h2 className="mt-4 font-display text-3xl font-bold tracking-tight md:text-5xl">
              Reports that reflect exactly what was analysed.
            </h2>
            <p className="mt-4 text-text-secondary md:text-lg">
              Investigation summary, evidence inventory, analysis results, findings, risk classification and timestamps — generated from real records, never from assumptions.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {[
                { icon: Clock, text: 'Timestamped evidence and analysis events' },
                { icon: ShieldCheck, text: 'Hash-verified inventory section' },
                { icon: Layers, text: 'Findings split by evidential weight' },
                { icon: ScanLine, text: 'Export where the project supports it' },
              ].map((b) => (
                <span key={b.text} className="flex items-start gap-2.5 text-sm text-text-secondary">
                  <b.icon size={16} className="mt-0.5 shrink-0 text-primary-cyan" />
                  {b.text}
                </span>
              ))}
            </div>
            <Link to={primaryCta} className="btn-primary mt-8 !px-7 !py-3.5 text-sm">
              View Reports <ArrowRight size={16} />
            </Link>
          </motion.div>
        </div>
      </section>

      {/* ------------------------------------------------------------- final CTA */}
      <section className="relative overflow-hidden border-t border-border/60 py-20 md:py-28">
        <div className="pointer-events-none absolute inset-0 hero-grid opacity-70" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-blue/20 blur-[100px]" />
        <motion.div {...rise()} className="relative mx-auto max-w-3xl px-4 text-center sm:px-6">
          <h2 className="font-display text-3xl font-extrabold tracking-tight md:text-5xl">
            Start your first investigation today.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-text-secondary md:text-lg">
            Sign in to the command center or create an account — the demo workspace loads instantly with a fully seeded case.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-4">
            <Link to={primaryCta} className="btn-primary !px-8 !py-3.5 text-sm">
              Start Investigation <ArrowRight size={16} />
            </Link>
            <Link to={isAuthenticated ? '/investigator' : '/login'} className="btn !px-8 !py-3.5 border border-border bg-transparent text-sm text-text-main hover:border-primary-cyan/50 hover:text-primary-cyan">
              {isAuthenticated ? 'Open Dashboard' : 'Sign In'}
            </Link>
          </div>
        </motion.div>
      </section>

      {/* --------------------------------------------------------------- footer */}
      <footer className="border-t border-border/60 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:px-6 md:flex-row lg:px-8">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-primary-cyan/30 bg-primary-cyan/10 text-primary-cyan">
              <Network size={16} />
            </span>
            <span className="text-sm font-bold">
              CyberSleuth<span className="text-primary-cyan"> AI</span>
            </span>
          </div>
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-text-secondary" aria-label="Footer">
            {NAV_ITEMS.map((item) => (
              <a key={item.label} href={item.href} className="transition-colors hover:text-text-main">
                {item.label}
              </a>
            ))}
          </nav>
          <p className="text-xs text-text-secondary/70">© 2026 CyberSleuth AI · Digital forensics platform</p>
        </div>
      </footer>
    </div>
  )
}