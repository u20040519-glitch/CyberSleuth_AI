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
  ArrowUpRight,
  ChevronDown,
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

export function EvidenceSphere({ className = '' }: { className?: string }) {
  return (
    <div
      className={`relative mx-auto aspect-square ${className || 'w-[min(74vw,460px)]'}`}
      style={{ perspective: '1000px' }}
      aria-hidden="true"
    >
      {/* Ambient violet / blue nebula behind the orb */}
      <div className="absolute inset-[4%] rounded-full bg-primary-purple/45 blur-[70px]" />
      <div className="absolute inset-[26%] rounded-full bg-primary-blue/35 blur-[45px]" />

      {/* 3D orbit rings (perspective-tilted ellipses) */}
      <div className="absolute inset-0 animate-orbit">
        <div
          className="absolute inset-[1%] rounded-full border border-dashed border-primary-purple/70"
          style={{ transform: 'rotateX(74deg) rotateZ(14deg)' }}
        />
        <span className="absolute left-1/2 top-[1%] h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#C4AEFF] shadow-[0_0_14px_#8957FF]" />
      </div>
      <div className="absolute inset-0 animate-orbit-reverse">
        <div
          className="absolute inset-[9%] rounded-full border border-primary-cyan/45"
          style={{ transform: 'rotateX(66deg) rotateZ(-26deg)' }}
        />
        <span className="absolute left-[9%] top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-cyan shadow-[0_0_12px_#38D9FF]" />
      </div>

      {/* The orb itself */}
      <div
        className="absolute inset-[15%] overflow-hidden rounded-full"
        style={{
          background:
            'radial-gradient(circle at 32% 26%, #D3C3FF 0%, #9D7BFF 22%, #6D4DE8 46%, #33207E 72%, #120B33 100%)',
          boxShadow:
            'inset -24px -32px 70px rgba(0,0,0,0.82), inset 12px 14px 40px rgba(255,255,255,0.16), 0 0 110px rgba(137,87,255,0.55), 0 34px 70px rgba(0,0,0,0.65)',
        }}
      >
        {/* Fingerprint ridges + circuit traces */}
        <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full">
          <g fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2.6" strokeLinecap="round">
            <path d="M52 122 q48 -82 96 0" />
            <path d="M62 134 q38 -64 76 0" />
            <path d="M72 146 q28 -46 56 0" />
            <path d="M82 158 q18 -28 36 0" />
          </g>
          <g fill="none" stroke="rgba(56,217,255,0.75)" strokeWidth="1.6">
            <path d="M34 66 h36 l12 12 h30" />
            <path d="M166 92 h-28 l-10 -10 h-26" />
            <path d="M50 172 h44" />
          </g>
          <g fill="#38D9FF">
            <circle cx="112" cy="78" r="3.2" />
            <circle cx="130" cy="82" r="3.2" />
            <circle cx="94" cy="172" r="3.2" />
          </g>
          <g fill="rgba(255,255,255,0.85)">
            <circle cx="34" cy="66" r="2.6" />
            <circle cx="166" cy="92" r="2.6" />
          </g>
        </svg>

        {/* Scan sweep */}
        <div className="animate-scan-sweep absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-transparent via-white/30 to-transparent" />

        {/* Terminator shadow (bottom-right darkness = 3D volume) */}
        <div
          className="absolute inset-0 rounded-full"
          style={{ background: 'radial-gradient(circle at 74% 80%, rgba(0,0,0,0.6) 0%, transparent 55%)' }}
        />
        {/* Specular highlight (top-left) */}
        <div
          className="absolute inset-0 rounded-full"
          style={{ background: 'radial-gradient(circle at 30% 22%, rgba(255,255,255,0.35) 0%, transparent 32%)' }}
        />
      </div>

      {/* Inner rim light */}
      <div
        className="absolute inset-[15%] rounded-full"
        style={{ boxShadow: 'inset 7px 9px 26px rgba(255,255,255,0.16)' }}
      />

      {/* Floating glass shards */}
      {[
        { top: '10%', left: '78%', size: 18, rotate: 18, delay: '0s', accent: 'border-primary-purple/60 bg-primary-purple/15' },
        { top: '72%', left: '8%', size: 15, rotate: -22, delay: '1.1s', accent: 'border-primary-cyan/50 bg-primary-cyan/10' },
        { top: '84%', left: '76%', size: 13, rotate: 34, delay: '2.2s', accent: 'border-white/25 bg-white/10' },
        { top: '26%', left: '4%', size: 12, rotate: -12, delay: '1.6s', accent: 'border-primary-blue/50 bg-primary-blue/10' },
      ].map((s, i) => (
        <span
          key={i}
          className={`animate-float-slow absolute rounded-lg border backdrop-blur-sm ${s.accent}`}
          style={{
            top: s.top,
            left: s.left,
            width: s.size,
            height: s.size,
            transform: `rotate(${s.rotate}deg)`,
            animationDelay: s.delay,
          }}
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
      <header className="fixed inset-x-0 top-0 z-50 flex justify-center px-3 pt-3 sm:px-4 sm:pt-4">
        <div className="flex w-full max-w-6xl items-center justify-between gap-3 rounded-full border border-white/10 bg-black/70 py-1.5 pl-4 pr-1.5 shadow-[0_8px_40px_rgba(0,0,0,0.55)] backdrop-blur-xl sm:pl-5 sm:pr-2">
          <a href="#top" className="flex shrink-0 items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-primary-purple to-primary-blue text-white shadow-[0_0_20px_rgba(137,87,255,0.55)]">
              <Network size={17} />
            </span>
            <span className="text-[15px] font-bold tracking-tight">
              CyberSleuth<span className="text-[#B79CFF]"> AI</span>
            </span>
          </a>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="rounded-full px-3.5 py-2 text-[13px] font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              to={isAuthenticated ? '/investigator' : '/login'}
              className="hidden rounded-full px-3.5 py-2 text-[13px] font-medium text-white/75 transition-colors hover:bg-white/10 hover:text-white sm:block"
            >
              {isAuthenticated ? 'Dashboard' : 'Sign In'}
            </Link>
            <Link
              to={primaryCta}
              className="group flex items-center gap-2 rounded-full bg-gradient-to-r from-primary-purple to-[#6C4BE8] py-1.5 pl-4 pr-1.5 text-[13px] font-semibold text-white shadow-[0_0_24px_rgba(137,87,255,0.45)] transition-all hover:shadow-[0_0_36px_rgba(137,87,255,0.75)]"
            >
              Start Investigation
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/25 transition-transform duration-300 group-hover:rotate-45">
                <ArrowUpRight size={14} />
              </span>
            </Link>
          </div>
        </div>
      </header>

      {/* --------------------------------------------------------------- hero */}
      <section
        id="top"
        className="relative flex min-h-[100svh] flex-col items-center overflow-hidden px-4 pb-16 pt-32 sm:pt-36"
      >
        {/* backdrop: faint grid + violet nebula */}
        <div className="hero-grid pointer-events-none absolute inset-0 opacity-50" />
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[75vmin] w-[75vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-purple/25 blur-[140px]" />
        <div className="pointer-events-none absolute -left-24 top-1/3 h-64 w-64 rounded-full bg-primary-blue/15 blur-[110px]" />

        {/* decorative outlined squares (capish accents) */}
        <div className="pointer-events-none absolute right-[5%] top-[14%] hidden h-24 w-24 rounded-3xl border border-primary-purple/40 bg-primary-purple/5 lg:block" />
        <div className="pointer-events-none absolute left-[3%] top-[44%] hidden h-20 w-20 rounded-3xl border border-white/10 bg-white/5 lg:block" />
        <div className="pointer-events-none absolute bottom-[26%] right-[7%] hidden h-16 w-16 rounded-2xl border border-primary-blue/40 bg-primary-blue/5 lg:block" />

        {/* GIANT headline sitting BEHIND the 3D object */}
        <motion.h1
          {...rise(0.05)}
          className="relative z-10 w-full max-w-[1500px] text-center font-display text-[clamp(2.6rem,11.5vw,10rem)] font-extrabold uppercase leading-[0.9] tracking-[-0.02em]"
          style={{
            backgroundImage: 'linear-gradient(180deg, #FFFFFF 0%, #EAECF4 42%, #9AA3BA 100%)',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
            filter: 'drop-shadow(0 12px 40px rgba(137,87,255,0.25))',
          }}
        >
          Beyond the
          <br />
          Digital Evidence.
        </motion.h1>

        {/* 3D evidence sphere overlapping the headline */}
        <motion.div
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 30 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 1, ease: 'easeOut', delay: 0.25 }}
          className="relative z-20 -mt-[13vw] sm:-mt-[11vw]"
        >
          <EvidenceSphere />
        </motion.div>

        {/* supporting copy + CTAs */}
        <motion.div {...rise(0.35)} className="relative z-30 mt-10 flex max-w-2xl flex-col items-center text-center">
          <p className="text-base leading-relaxed text-text-secondary md:text-lg">
            An intelligent digital forensics platform that transforms complex digital evidence into actionable
            intelligence.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link
              to={primaryCta}
              className="group flex items-center gap-2.5 rounded-full bg-gradient-to-r from-primary-purple to-[#6C4BE8] px-7 py-3.5 text-sm font-semibold text-white shadow-[0_0_30px_rgba(137,87,255,0.5)] transition-all hover:shadow-[0_0_44px_rgba(137,87,255,0.8)]"
            >
              Start Investigation
              <ScanLine size={16} />
            </Link>
            <a
              href="#overview"
              className="flex items-center gap-2.5 rounded-full border border-white/15 bg-white/5 px-7 py-3.5 text-sm font-semibold text-white backdrop-blur transition-colors hover:border-primary-purple/60 hover:bg-primary-purple/10"
            >
              Explore Platform
              <ChevronDown size={16} />
            </a>
          </div>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-text-secondary">
            <span className="flex items-center gap-1.5"><ShieldCheck size={14} className="text-success" /> SHA-256 chain of custody</span>
            <span className="flex items-center gap-1.5"><Layers size={14} className="text-primary-cyan" /> 16 connected modules</span>
            <span className="flex items-center gap-1.5"><Fingerprint size={14} className="text-primary-purple" /> Role-based access</span>
          </div>
        </motion.div>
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