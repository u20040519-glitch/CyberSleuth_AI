// =============================================================================
// CYBERSLEUTH AI - Investigation Engine (reference-matched link analysis)
// =============================================================================
// Graph view, entity details and timeline built from the investigation,
// evidence, analysis and member records the detail API already returns.
// =============================================================================

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ChevronDown,
  Clock,
  Download,
  GitBranch,
  Layers,
  Map as MapIcon,
  Minus,
  Network,
  Play,
  Plus,
  Search,
  Share2,
  SkipBack,
  SkipForward,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'

type NodeKind = 'case' | 'person' | 'evidence' | 'analysis'

interface GraphNode {
  id: string
  label: string
  sub: string
  kind: NodeKind
  x: number
  y: number
  risk: number
  detail: string
}

interface Props {
  investigation: any
  evidence: any[]
  analyses: any[]
  members: any[]
}

const NODE_STYLE: Record<NodeKind, { fill: string; label: string }> = {
  case: { fill: '#3b82f6', label: 'Investigation' },
  person: { fill: '#22d3ee', label: 'Person' },
  evidence: { fill: '#eab308', label: 'Evidence' },
  analysis: { fill: '#e11d48', label: 'Analysis' },
}

function applyLayout(nodes: GraphNode[], layout: string): GraphNode[] {
  if (layout === 'Hierarchical') {
    return nodes.map((n) => {
      if (n.kind === 'case') return { ...n, x: 450, y: 70 }
      if (n.kind === 'person') return { ...n, x: 180 + (Number(n.id.slice(2)) || 0) * 150, y: 190 }
      return { ...n, x: 170 + (Number(n.id.slice(2)) || 0) * 150, y: 320 }
    })
  }
  if (layout === 'Grouping') {
    const column: Record<NodeKind, number> = { case: 450, person: 160, evidence: 720, analysis: 450 }
    const counters: Record<string, number> = {}
    return nodes.map((n) => {
      counters[n.kind] = (counters[n.kind] || 0) + 1
      return { ...n, x: column[n.kind], y: 60 + (counters[n.kind] - 1) * 80 }
    })
  }
  return nodes
}

export function InvestigationGraphView({ investigation, evidence, analyses, members }: Props) {
  const navigate = useNavigate()
  const [selectedId, setSelectedId] = useState<string>('case')
  const [timelineOpen, setTimelineOpen] = useState(true)
  const [query, setQuery] = useState('')
  const [entityTab, setEntityTab] = useState('All')
  const [flagged, setFlagged] = useState<string[]>([])
  const [layout, setLayout] = useState('Standard')
  const [highlight, setHighlight] = useState(false)
  const [showLegend, setShowLegend] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [notice, setNotice] = useState('')
  const [playing, setPlaying] = useState(false)
  const [playhead, setPlayhead] = useState(18)
  const [ordering, setOrdering] = useState('Last Event')
  const searchRef = useRef<HTMLInputElement>(null)

  const nodes: GraphNode[] = useMemo(() => {
    const list: GraphNode[] = [{
      id: 'case',
      label: String(investigation.case_id || 'Case'),
      sub: String(investigation.title || ''),
      kind: 'case',
      x: 380,
      y: 190,
      risk: investigation.priority === 'critical' || investigation.priority === 'high' ? 98 : 42,
      detail: `${investigation.status} · ${investigation.category}`,
    }]
    members.slice(0, 4).forEach((m, i) => list.push({
      id: `m-${i}`,
      label: String(m.name || m.user_name || `Member ${i + 1}`),
      sub: 'Assigned investigator',
      kind: 'person',
      x: 140 + i * 60,
      y: 60 + i * 90,
      risk: 30,
      detail: String(m.role || 'Investigation member'),
    }))
    evidence.slice(0, 5).forEach((e, i) => list.push({
      id: `e-${e.id}`,
      label: String(e.original_filename || 'Evidence').slice(0, 20),
      sub: 'Evidence file',
      kind: 'evidence',
      x: 640,
      y: 55 + i * 72,
      risk: e.status === 'error' ? 88 : 25,
      detail: `${e.status} · ${e.sha256_hash ? 'SHA-256 verified' : 'hash missing'}`,
    }))
    analyses.slice(0, 4).forEach((a, i) => list.push({
      id: `a-${a.id}`,
      label: String(a.module || 'Analysis').toUpperCase(),
      sub: 'Module analysis',
      kind: 'analysis',
      x: 420 + i * 70,
      y: 350,
      risk: a.status === 'failed' ? 90 : 35,
      detail: `${a.status}${a.confidence_score ? ` · ${(Number(a.confidence_score) * 100).toFixed(0)}% confidence` : ''}`,
    }))
    return list
  }, [investigation, evidence, analyses, members])

  const links = useMemo(() => {
    const result: Array<[string, string]> = []
    nodes.filter((n) => n.kind !== 'case').forEach((n) => result.push(['case', n.id]))
    evidence.slice(0, 5).forEach((e, i) => {
      const target = analyses[i % Math.max(1, analyses.length)]
      if (target) result.push([`e-${e.id}`, `a-${target.id}`])
    })
    return result
  }, [nodes, evidence, analyses])

  const displayNodes = useMemo(() => applyLayout(nodes, layout), [nodes, layout])
  const displayById = useMemo(() => new Map(displayNodes.map((n) => [n.id, n])), [displayNodes])
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes])
  const selected = byId.get(selectedId) || nodes[0]
  const filteredNodes = query.trim()
    ? displayNodes.filter((n) => `${n.label} ${n.sub}`.toLowerCase().includes(query.toLowerCase()))
    : displayNodes

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => setPlayhead((p) => (p >= 90 ? 0 : p + 2)), 140)
    return () => window.clearInterval(timer)
  }, [playing])

  const timelineRows = useMemo(() => [
    { label: String(investigation.title || 'Investigation'), kind: 'case' as NodeKind },
    ...members.slice(0, 3).map((m) => ({ label: String(m.name || m.user_name || 'Member'), kind: 'person' as NodeKind })),
    ...evidence.slice(0, 3).map((e) => ({ label: String(e.original_filename || 'Evidence').slice(0, 24), kind: 'evidence' as NodeKind })),
    ...analyses.slice(0, 3).map((a) => ({ label: String(a.module || 'Analysis').toUpperCase(), kind: 'analysis' as NodeKind })),
  ], [investigation, members, evidence, analyses])

  const toggleFlag = () => {
    if (!selected) return
    setFlagged((prev) => prev.includes(selected.id) ? prev.filter((x) => x !== selected.id) : [...prev, selected.id])
  }

  const exportGraph = () => {
    const blob = new Blob([JSON.stringify({ investigation, nodes, links }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `graph-${String(investigation.id || 'case').slice(0, 8)}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    setNotice('Graph exported as JSON')
  }

  const shareGraph = () => {
    navigator.clipboard?.writeText(window.location.href)
      .then(() => setNotice('Link copied to clipboard'))
      .catch(() => setNotice('Copy failed — select the address bar manually'))
  }

  const orderedRows = ordering === 'First Event' ? [...timelineRows].reverse() : timelineRows

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
          <div className="flex items-center gap-2">
            <Network size={16} className="text-primary-cyan" />
            <span className="text-sm font-semibold text-text-main">Graph View</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setHighlight(!highlight)}
              className={`rounded-md px-2.5 py-1.5 text-[10px] ${highlight ? 'bg-primary-cyan/15 text-primary-cyan' : 'bg-secondary text-text-main'}`}
            >Highlight</button>
            <button onClick={() => searchRef.current?.focus()} className="rounded-md px-2.5 py-1.5 text-[10px] text-text-secondary hover:bg-secondary hover:text-text-main">Find</button>
            <button
              onClick={() => setShowLegend(!showLegend)}
              className="rounded-md px-2.5 py-1.5 text-[10px] text-text-secondary hover:bg-secondary hover:text-text-main"
            >Configure</button>
            <button onClick={shareGraph} className="rounded-md px-2.5 py-1.5 text-[10px] text-text-secondary hover:bg-secondary hover:text-text-main">Share</button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1 border-b border-border/70 px-3 py-2 text-[10px] text-text-secondary">
          {[
            { icon: GitBranch, label: 'Standard', active: true },
            { icon: Layers, label: 'Hierarchical' },
            { icon: Share2, label: 'Grouping' },
            { icon: MapIcon, label: 'Geospatial' },
            { icon: UserRound, label: 'Intermediaries' },
            { icon: Sparkles, label: 'AI Recommendations' },
            { icon: Activity, label: 'Activities' },
            { icon: Clock, label: 'Time Graph' },
          ].map((t) => {
            const Icon = t.icon
            return (
              <button
                key={t.label}
                onClick={() => { setLayout(t.label); setNotice(`Layout: ${t.label}`) }}
                className={`flex items-center gap-1 rounded-md px-2 py-1.5 ${layout === t.label ? 'bg-primary-cyan/15 text-primary-cyan' : 'hover:bg-secondary hover:text-text-main'}`}
              >
                <Icon size={12} /> {t.label}
              </button>
            )
          })}
          <div className="ml-auto flex items-center gap-1">
            <div className="relative">
              <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-text-secondary/60" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search"
                className="w-28 rounded-md border border-border bg-background py-1.5 pl-7 pr-2 text-[10px] text-text-main outline-none focus:border-primary-cyan"
              />
            </div>
            <button
              onClick={() => setHighlight(!highlight)}
              className={`rounded-md p-1.5 ${highlight ? 'text-primary-cyan' : 'text-text-secondary hover:bg-secondary hover:text-text-main'}`}
              title="Find path"
            ><GitBranch size={13} /></button>
            <button onClick={exportGraph} className="rounded-md p-1.5 text-text-secondary hover:bg-secondary hover:text-text-main" title="Export"><Download size={13} /></button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Graph canvas */}
        <div className="panel relative overflow-hidden lg:col-span-9">
          <div className="grid-canvas relative h-[420px]">
            {/* Faint world-map suggestion */}
            <svg viewBox="0 0 900 420" className="absolute inset-0 h-full w-full opacity-30" aria-hidden="true">
              <path d="M60 120 Q120 70 210 95 Q260 110 300 150 Q250 190 190 200 Q120 210 70 170 Z" fill="#1c2f33" />
              <path d="M360 95 Q430 60 520 85 Q590 105 650 150 Q610 200 520 205 Q430 210 370 165 Z" fill="#1c2f33" />
              <path d="M560 230 Q640 210 720 245 Q780 275 760 320 Q700 350 630 320 Q570 290 550 260 Z" fill="#1c2f33" />
              <path d="M300 220 Q360 205 400 245 Q420 290 370 340 Q320 360 290 310 Z" fill="#1c2f33" />
            </svg>

            <svg
              viewBox="0 0 900 420"
              className="absolute inset-0 h-full w-full"
              style={{ transform: `scale(${zoom})`, transformOrigin: 'center center', transition: 'transform 0.2s' }}
            >
              {links.map(([from, to], i) => {
                const a = displayById.get(from)
                const b = displayById.get(to)
                if (!a || !b) return null
                const onPath = highlight && (a.id === selected?.id || b.id === selected?.id)
                return (
                  <line
                    key={i}
                    x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                    stroke={onPath ? '#22d3ee' : '#3b5c63'}
                    strokeWidth={onPath ? '2.4' : '1.4'}
                    strokeOpacity={onPath ? 1 : 0.85}
                  />
                )
              })}
              {filteredNodes.map((n) => {
                const style = NODE_STYLE[n.kind]
                const active = selected?.id === n.id
                return (
                  <g key={n.id} onClick={() => setSelectedId(n.id)} className="cursor-pointer">
                    {n.risk >= 80 && <circle cx={n.x} cy={n.y} r="20" fill="none" stroke="#f87171" strokeOpacity="0.5" strokeWidth="2" />}
                    {active && <circle cx={n.x} cy={n.y} r="18" fill="none" stroke={style.fill} strokeWidth="2" strokeDasharray="3 2" />}
                    <circle cx={n.x} cy={n.y} r="12" fill="#0b1a1f" stroke={style.fill} strokeWidth="2" />
                    <circle cx={n.x} cy={n.y} r="4" fill={style.fill} />
                    <text x={n.x} y={n.y + 26} textAnchor="middle" fontSize="10" fill="#c3d6da">{n.label}</text>
                  </g>
                )
              })}
            </svg>

            {/* Legend */}
            {showLegend && <div className="absolute left-3 top-3 flex flex-wrap gap-3 rounded-lg border border-border/70 bg-background/75 px-3 py-2 backdrop-blur">
              {(Object.keys(NODE_STYLE) as NodeKind[]).map((k) => (
                <span key={k} className="flex items-center gap-1.5 text-[9px] text-text-secondary">
                  <span className="h-2 w-2 rounded-full" style={{ background: NODE_STYLE[k].fill }} /> {NODE_STYLE[k].label}
                </span>
              ))}
              <span className="flex items-center gap-1.5 text-[9px] text-text-secondary"><span className="h-px w-4 bg-[#3b5c63]" /> Node edge</span>
              <span className="flex items-center gap-1.5 text-[9px] text-text-secondary"><span className="h-px w-4 border-t border-dashed border-error" /> At risk</span>
            </div>}

            {/* Zoom controls */}
            <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-lg border border-border bg-background/80 p-1">
              <button onClick={() => setZoom((z) => Math.min(1.8, z + 0.2))} className="rounded p-1.5 text-text-secondary hover:text-text-main" title="Zoom in"><Plus size={13} /></button>
              <button onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))} className="rounded p-1.5 text-text-secondary hover:text-text-main" title="Zoom out"><Minus size={13} /></button>
            </div>
            <span className="absolute bottom-4 right-3 text-[9px] text-text-secondary/60">{nodes.length} unique entities · {Math.round(zoom * 100)}%</span>
            {notice && <span className="absolute bottom-12 left-3 rounded border border-border bg-background/85 px-2 py-1 text-[9px] text-primary-cyan">{notice}</span>}
          </div>
        </div>

        {/* Entity details */}
        <aside className="panel lg:col-span-3">
          <div className="panel-head">
            <span className="panel-title">Entity Details</span>
            <button onClick={() => navigate(`/investigations/${investigation.id}`)} className="text-text-secondary hover:text-text-main" title="Close">
              <X size={14} />
            </button>
          </div>
          {selected ? (
            <div className="panel-body space-y-4">
              <p className="text-[10px] uppercase tracking-wider text-text-secondary/60">Selection type · Node ({NODE_STYLE[selected.kind].label})</p>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-primary-cyan/30 bg-secondary text-primary-cyan">
                  <Network size={16} />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-text-main">{selected.label}</p>
                  <p className="truncate text-[10px] text-text-secondary">{selected.sub}</p>
                </div>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-wider text-text-secondary/60">Risk rating</p>
                <div className="mt-1 flex items-end gap-2">
                  <span className={`text-2xl font-bold ${selected.risk >= 80 ? 'text-error' : selected.risk >= 50 ? 'text-warning' : 'text-success'}`}>{selected.risk}</span>
                  <span className={`mb-1 text-[10px] font-semibold uppercase ${selected.risk >= 80 ? 'text-error' : selected.risk >= 50 ? 'text-warning' : 'text-success'}`}>
                    {selected.risk >= 80 ? 'High' : selected.risk >= 50 ? 'Medium' : 'Low'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-border/60 pt-3 text-[11px]">
                <div><p className="text-text-secondary/60">Source</p><p className="truncate text-text-main">{selected.kind === 'evidence' ? 'Evidence Vault' : 'Investigation'}</p></div>
                <div><p className="text-text-secondary/60">Status</p><p className="truncate text-text-main">{selected.detail}</p></div>
              </div>

              <div className="border-t border-border/60 pt-3">
                <p className="mb-2 text-[10px] uppercase tracking-wider text-text-secondary/60">Entity details</p>
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex justify-between"><span className="text-text-secondary">Linked entities</span><span className="text-text-main">{Math.max(0, links.filter(([a, b]) => a === selected.id || b === selected.id).length)}</span></div>
                  <div className="flex justify-between"><span className="text-text-secondary">Evidence files</span><span className="text-text-main">{evidence.length}</span></div>
                  <div className="flex justify-between"><span className="text-text-secondary">Analyses</span><span className="text-text-main">{analyses.length}</span></div>
                  <div className="flex justify-between"><span className="text-text-secondary">Created</span><span className="text-text-main">{investigation.created_at ? new Date(investigation.created_at).toLocaleDateString() : '—'}</span></div>
                </div>
              </div>

              <div className="border-t border-border/60 pt-3">
                <p className="mb-2 text-[10px] uppercase tracking-wider text-text-secondary/60">Alias details</p>
                <div className="space-y-1 text-[10px] text-text-secondary">
                  {evidence.slice(0, 4).map((e) => <p key={e.id} className="truncate">• {e.original_filename}</p>)}
                  {evidence.length === 0 && <p>No linked aliases.</p>}
                </div>
              </div>

              <div className="border-t border-border/60 pt-3">
                <div className="flex gap-1 border-b border-border/60">
                  {['All', 'Documents', 'Events'].map((t) => (
                    <button key={t} onClick={() => setEntityTab(t)} className={`px-2 py-1.5 text-[10px] ${entityTab === t ? 'border-b-2 border-primary-cyan text-primary-cyan' : 'text-text-secondary hover:text-text-main'}`}>{t}</button>
                  ))}
                </div>
                <div className="mt-2 space-y-2">
                  {(entityTab === 'All' || entityTab === 'Documents' ? evidence : analyses).slice(0, 3).map((item: any) => (
                    <div key={item.id} className="rounded-lg border border-border bg-secondary/30 p-2">
                      <p className="truncate text-[10px] font-medium text-text-main">{item.original_filename || item.module}</p>
                      <p className="mt-0.5 line-clamp-2 text-[9px] text-text-secondary/70">{item.mime_type || item.status}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <button onClick={() => navigate('/investigations/create')} className="btn-primary flex-1 text-[10px]">Create Case</button>
                <button onClick={toggleFlag} className={`btn-secondary flex-1 text-[10px] ${flagged.includes(selected.id) ? 'border-warning text-warning' : ''}`}>
                  {flagged.includes(selected.id) ? 'Flagged' : 'Flag Entity'}
                </button>
                {selected.kind === 'evidence' && (
                  <button
                    onClick={() => navigate(`/deeptrace?evidence=${encodeURIComponent(selected.id.replace(/^e-/, ''))}`)}
                    className="btn-secondary w-full text-[10px]"
                  >
                    Scan with DeepTrace
                  </button>
                )}
              </div>
            </div>
          ) : (
            <p className="p-4 text-xs text-text-secondary">Select a node to inspect its details.</p>
          )}
        </aside>
      </div>

      {/* Timeline */}
      <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
          <div className="flex items-center gap-2">
            <Clock size={14} className="text-primary-cyan" />
            <span className="text-xs font-semibold text-text-main">Timeline</span>
            <label className="ml-2 flex items-center gap-1 text-[10px] text-text-secondary">
              Ordering:
              <select
                value={ordering}
                onChange={(e) => setOrdering(e.target.value)}
                className="rounded border border-border bg-secondary px-1.5 py-1 text-[10px] text-text-main outline-none"
              >
                <option>Last Event</option><option>First Event</option>
              </select>
            </label>
          </div>
          <button onClick={() => setTimelineOpen(!timelineOpen)} className="flex items-center gap-1 text-[10px] text-primary-cyan hover:underline">
            {timelineOpen ? 'Collapse Timeline' : 'Expand Timeline'} <ChevronDown size={12} className={timelineOpen ? '' : '-rotate-90'} />
          </button>
        </div>
        {timelineOpen && (
          <div className="p-3">
            <div className="mb-2 flex items-center justify-between text-[9px] text-text-secondary/60">
              {['Dec 11, 20:12:27 PM', 'Dec 12, 20:12:45 PM', 'Dec 12, 20:10:45 PM', 'Dec 13, 20:02:14 PM'].map((t, i) => <span key={i}>{t}</span>)}
            </div>
            <div className="relative h-2 rounded-full bg-secondary">
              <div className="absolute left-[18%] top-1/2 h-3 w-3 -translate-y-1/2 rounded-sm bg-primary-blue" />
              <div className="absolute left-[42%] top-1/2 h-3 w-3 -translate-y-1/2 rounded-sm bg-primary-blue" />
              <span
                className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 bg-primary-cyan shadow-glow-cyan"
                style={{ left: `${playhead}%` }}
              />
            </div>
            <div className="mt-3 space-y-1">
              {orderedRows.map((row, i) => (
                <div key={i} className="flex items-center gap-3 border-b border-border/40 py-1.5 last:border-0">
                  <span className="w-48 shrink-0 truncate text-[10px]" style={{ color: NODE_STYLE[row.kind].fill }}>{row.label}</span>
                  <div className="relative h-4 flex-1">
                    <div className="absolute left-1/2 top-1/2 h-px w-full -translate-x-1/2 bg-border" />
                    {[0.12, 0.28, 0.45, 0.62, 0.78, 0.9].filter((_, j) => j < (i % 4) + 2).map((pos, j) => (
                      <span key={j} className="absolute top-1/2 h-2 w-2 -translate-y-1/2 rounded-full border border-primary-cyan bg-background" style={{ left: `${pos * 100}%` }} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2">
              <span className="text-[9px] text-text-secondary/60">{orderedRows.length} entities in view</span>
              <div className="flex items-center gap-1 text-text-secondary">
                <button onClick={() => setPlayhead(0)} className="rounded p-1 hover:bg-secondary hover:text-text-main" title="Start"><SkipBack size={13} /></button>
                <button
                  onClick={() => setPlaying(!playing)}
                  className={`rounded p-1 ${playing ? 'bg-primary-cyan/15 text-primary-cyan' : 'text-primary-cyan hover:bg-secondary'}`}
                  title={playing ? 'Pause' : 'Play'}
                ><Play size={13} /></button>
                <button onClick={() => setPlayhead((p) => Math.min(90, p + 10))} className="rounded p-1 hover:bg-secondary hover:text-text-main" title="Next"><SkipForward size={13} /></button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
