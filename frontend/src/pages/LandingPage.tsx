// =============================================================================
// CYBERSLEUTH AI - Public Landing Page
// =============================================================================
// Premium product homepage (master prompt §4/§5): oversized editorial hero,
// minimal navigation, interactive evidence teaser and honest analysis states.
// The page is public; signed-in visitors are redirected to their dashboard.
// =============================================================================

import { Navigate, Link } from 'react-router-dom'
import { motion, useReducedMotion, useMotionValue, useSpring, useTransform } from 'framer-motion'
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
  ScanLine,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'

// Primary hero visual: the provided neural-brain render, edges feathered so
// it melts into the page background, revolving like a looping 3D video.
export function HeroVisual({ className = '' }: { className?: string }) {
  // Wide, soft feather: the image dissolves into the page background.
  const FEATHER =
    'radial-gradient(ellipse 64% 62% at 50% 50%, #000 34%, rgba(0,0,0,0.82) 52%, rgba(0,0,0,0.45) 70%, rgba(0,0,0,0.15) 84%, transparent 96%)'
  // Vignette painted in the exact page colour so the seams disappear.
  const VIGNETTE =
    'radial-gradient(ellipse 66% 64% at 50% 50%, rgba(8,11,20,0) 38%, rgba(8,11,20,0.45) 64%, rgba(8,11,20,0.85) 86%, rgba(8,11,20,0.96) 100%)'

  return (
    <div className={`relative ${className || 'w-full'}`} aria-hidden="true">
      {/* breathing violet / blue halo */}
      <div className="animate-halo-breathe absolute inset-[14%] rounded-full bg-primary-purple/45 blur-[90px]" />
      <div
        className="animate-halo-breathe absolute inset-[32%] rounded-full bg-primary-blue/30 blur-[65px]"
        style={{ animationDelay: '-4s' }}
      />

      {/* static image, edges fused into the background (no rotation) */}
      <div className="relative aspect-square w-full" style={{ WebkitMaskImage: FEATHER, maskImage: FEATHER }}>
        <img
          src="/brain-hero.jpg"
          alt=""
          className="h-full w-full object-cover"
          style={{ filter: 'drop-shadow(0 24px 60px rgba(137,87,255,0.35)) saturate(1.08)' }}
          decoding="async"
        />
        {/* page-coloured vignette over the image edges */}
        <div className="pointer-events-none absolute inset-0" style={{ background: VIGNETTE }} />
        {/* light sweep travelling across the surface */}
        <div
          className="animate-scan-sweep pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(105deg, transparent 38%, rgba(255,255,255,0.14) 50%, transparent 62%)',
          }}
        />
      </div>

      {/* floating glass shards around the brain */}
      {[
        { top: '6%', left: '4%', size: 16, rotate: 18, delay: '0s', accent: 'border-primary-purple/60 bg-primary-purple/15' },
        { top: '84%', left: '92%', size: 14, rotate: -22, delay: '1.1s', accent: 'border-primary-cyan/50 bg-primary-cyan/10' },
        { top: '-2%', left: '88%', size: 12, rotate: 34, delay: '2.2s', accent: 'border-white/25 bg-white/10' },
      ].map((s, i) => (
        <span
          key={i}
          className={`animate-float-slow absolute hidden rounded-lg border backdrop-blur-sm sm:block ${s.accent}`}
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

// Shared giant-headline style (identical for both weave layers so they align).
const HEADLINE_STYLE = {
  backgroundImage: 'linear-gradient(180deg, #FFFFFF 0%, #EAECF4 42%, #9AA3BA 100%)',
  WebkitBackgroundClip: 'text' as const,
  backgroundClip: 'text' as const,
  color: 'transparent' as const,
  filter: 'drop-shadow(0 12px 40px rgba(137,87,255,0.25))',
}

// Primary hero visual lives in @/components/Brain3D (real Three.js WebGL brain).

export function LandingPage() {
  const { isAuthenticated, isLoading } = useAuth()
  const reduce = useReducedMotion()

  // Pointer-driven parallax tilt for the hero brain (3D feel).
  const pointerX = useMotionValue(0)
  const pointerY = useMotionValue(0)
  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [9, -9]), {
    stiffness: 140,
    damping: 18,
  })
  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [-12, 12]), {
    stiffness: 140,
    damping: 18,
  })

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
            <img
              src="/synora-logo.png"
              alt="Synora AI logo"
              className="h-9 w-9 rounded-xl object-cover shadow-[0_0_18px_rgba(137,87,255,0.5)]"
            />
            <span className="text-[15px] font-bold tracking-tight">
              Synora<span className="text-[#B79CFF]"> AI</span>
              <span className="ml-2 hidden text-[9px] font-semibold uppercase tracking-[0.18em] text-white/45 xl:inline">
                The Cyber Sigil
              </span>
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

        {/* MERGED 3D COMPOSITION:
            layer 1 - headline BEHIND the brain
            layer 2 - brain in the middle (sway + pointer tilt)
            layer 3 - headline copy clipped IN FRONT of the brain (weave) */}
        <motion.div
          {...rise(0.05)}
          onPointerMove={(e) => {
            if (reduce) return
            const r = e.currentTarget.getBoundingClientRect()
            pointerX.set((e.clientX - r.left) / r.width - 0.5)
            pointerY.set((e.clientY - r.top) / r.height - 0.5)
          }}
          onPointerLeave={() => {
            pointerX.set(0)
            pointerY.set(0)
          }}
          className="relative z-10 w-full max-w-[1500px]"
        >
          {/* text zone: its height is exactly the headline */}
          <div className="relative">
            {/* layer 1 - headline behind */}
            <h1
              className="relative z-10 text-center font-display text-[clamp(2.6rem,11.5vw,10rem)] font-extrabold uppercase leading-[0.9] tracking-[-0.02em]"
              style={HEADLINE_STYLE}
            >
              Investigate deeper.
              <br />
              Discover More
            </h1>

            {/* layer 2 - the brain, overlapping the headline */}
            <div className="absolute left-1/2 top-[46%] z-20 w-[min(84vw,640px)] -translate-x-1/2">
              <motion.div
                style={{ rotateX, rotateY, transformPerspective: 1400 }}
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.9, ease: 'easeOut', delay: 0.2 }}
              >
                  <div className="relative z-20">
                    <HeroVisual />
                  </div>
              </motion.div>
            </div>

            {/* layer 3 - headline weave in front of the brain */}
            <h1
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-30 text-center font-display text-[clamp(2.6rem,11.5vw,10rem)] font-extrabold uppercase leading-[0.9] tracking-[-0.02em]"
              style={{
                ...HEADLINE_STYLE,
                clipPath: 'inset(56% 0 0 0)',
                WebkitClipPath: 'inset(56% 0 0 0)',
              }}
            >
              Investigate deeper.
              <br />
              Discover More
            </h1>
          </div>

          {/* reserve the space the brain takes below the headline */}
          <div className="h-[min(72vw,490px)]" aria-hidden="true" />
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
            <img
              src="/synora-logo.png"
              alt="Synora AI logo"
              className="h-8 w-8 rounded-lg object-cover shadow-[0_0_16px_rgba(137,87,255,0.45)]"
            />
            <span className="text-sm font-bold">
              Synora<span className="text-[#B79CFF]"> AI</span>
              <span className="ml-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-white/40">
                The Cyber Sigil
              </span>
            </span>
          </div>
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-xs text-text-secondary" aria-label="Footer">
            {NAV_ITEMS.map((item) => (
              <a key={item.label} href={item.href} className="transition-colors hover:text-text-main">
                {item.label}
              </a>
            ))}
          </nav>
          <p className="text-xs text-text-secondary/70">© 2026 Synora AI · The Cyber Sigil · Digital forensics platform</p>
        </div>
      </footer>
    </div>
  )
}