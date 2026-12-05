import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import {
  ArrowDownToLine, Bot, ChevronLeft, ChevronRight, BrainCircuit, ClipboardList, FileStack, FileText, Filter, FolderOpen, FolderPlus, MoreHorizontal,
  ArrowRightLeft, Eye, FileClock, GitBranch, History, Home, LayoutGrid, LayoutList, Link2, Lock, Mic, PanelLeft, Plus, RefreshCw, Search, Signal, Sparkles, StickyNote, Trash2, Upload, X,
} from 'lucide-react'
import { useMobileLayout } from '@/hooks/useMobileLayout'
import { useWorkspaceDrawerFocus } from '../lib/useDkmDrawerFocus'
import { useVitisWorkspace } from '@/auth/vitisWorkspace'
import { getSession } from '@/auth/authService'
import { Card } from '@/components/ui/card'
import {
  computeWorkspaceMainPanelViewportHeightPx,
  workspaceDockedContentInsetClass, workspaceMainColumnClass, workspaceMainPanelViewportHeightStyle,
  workspaceNavInnerClass, workspaceNavMenuScrollClass,
} from '@/lib/workspaceNavLayout'
import {
  enterpriseCyanGradientActionButtonClass, enterpriseIndigoGradientActionButtonClass,
  enterprisePrimarySolidButtonClass, enterpriseSecondaryButtonClass, registerServicePrimaryButtonClass,
} from '@/lib/enterpriseButtonClasses'
import { visualPxToLayoutPx } from '@/lib/uiScale'
import { Badge } from '@/components/ui/badge'
import { Breadcrumb } from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { EnterpriseGroupByControl } from '@/components/enterprise/EnterpriseGroupByControl'
import { EnterpriseColumnVisibilityControl } from '@/components/enterprise/EnterpriseColumnVisibilityControl'
import { useEnterpriseSortableColumns } from '@/components/enterprise/useEnterpriseSortableColumns'
import { EnterpriseSelectionToggle } from '@/components/enterprise/EnterpriseSelectionToggle'
import { PageHeader } from '@/components/layout/PageHeader'
import { EnterpriseNavIconRail } from '@/components/enterprise/EnterpriseNavIconRail'
import { vitisDkmReadConfigured, listVitisWorkspaceDocuments } from '../lib/vitisDocumentBrowse'
import type { DocumentResponse } from '@/lib/api/documentKnowledgeApi'
import { cn } from '@/lib/utils'
import { DocumentRepositoryExplorerView } from '../components/DocumentRepositoryExplorerView'
import { DocumentRepositoryPaginationControls, DocumentRepositoryTableView, type RepositoryColumnKey } from '../components/DocumentRepositoryTableView'
import { RepositoryViewModeSwitch, type RepositoryLayoutMode } from '../components/RepositoryViewModeSwitch'
import { humanizeCode, mapDocumentToRepositoryItem, statusBadgeClass, UNIDENTIFIED_PROJECT_LABEL } from '../lib/documentRepositoryPresentation'
import {
  buildRepositoryMetrics, DKM_GROUP_OPTIONS, isDkmRecentlyUpdated, isDkmWorkLink, matchesDkmDocument, REPOSITORY_COLUMN_CHOICES,
  type DkmDocumentList, type DkmGroupMode,
  REPOSITORY_COLUMN_LIMIT, REPOSITORY_DEFAULT_HIDDEN, summarizeDkmPageFolders, toggleDocumentSelection,
} from '../lib/repositoryControls'

const NAV = [
  { id: 'overview', group: 'Command Center', label: 'Knowledge intelligence dashboard', icon: Sparkles },
  { id: 'repository', group: 'Control Library', label: 'Document Repository', icon: LayoutList },
  { id: 'knowledge', group: 'Control Library', label: 'Knowledge Base integration', icon: BrainCircuit },
  { id: 'templates', group: 'Control Library', label: 'Templates & reuse', icon: FileStack },
  { id: 'explainers', group: 'Control Library', label: 'Explainer assistants', icon: Bot },
  { id: 'versioning', group: 'Assurance & Traceability', label: 'Version lineage', icon: GitBranch },
  { id: 'artifacts', group: 'Assurance & Traceability', label: 'Artifact linking', icon: Link2 },
  { id: 'meetings', group: 'Assurance & Traceability', label: 'Meeting notes', icon: StickyNote },
  { id: 'activity', group: 'Assurance & Traceability', label: 'Activity & audit', icon: ClipboardList },
] as const
const GROUPS = ['Command Center', 'Control Library', 'Assurance & Traceability'] as const
type Panel = (typeof NAV)[number]['id']
type View = RepositoryLayoutMode
const SURFACE = 'liquid-glass-enterprise-panel flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-blue-300 ring-2 ring-blue-100 dark:border-blue-800/70 dark:ring-blue-900/50'
const VIEW_LABELS = { folders: 'Folder card view', split: 'Split folder view' }
const noop = () => undefined
const KPI_DESTINATION: Panel[] = ['repository', 'templates', 'knowledge', 'artifacts', 'meetings', 'repository']

const KPI = [
  { name: 'Total Documents', icon: FileText, tone: 'from-slate-50/85 via-white/90 to-sky-50/75', empty: 'No documents yet', stroke: '#0ea5e9' },
  { name: 'Active Templates', icon: FileStack, tone: 'from-indigo-50/70 via-white/90 to-violet-50/70', empty: 'No templates yet', stroke: '#6366f1' },
  { name: 'Knowledge Assets', icon: BrainCircuit, tone: 'from-emerald-50/70 via-white/90 to-cyan-50/70', empty: 'No KB entries yet', stroke: '#10b981' },
  { name: 'Linked Artifacts', icon: Link2, tone: 'from-rose-50/70 via-white/90 to-amber-50/70', empty: 'No linked artifacts yet', stroke: '#f59e0b' },
  { name: 'Meeting Notes', icon: StickyNote, tone: 'from-orange-50/70 via-white/90 to-yellow-50/70', empty: 'No meeting notes yet', stroke: '#a855f7' },
  { name: 'Recently Updated', icon: FileClock, tone: 'from-cyan-50/70 via-white/90 to-blue-50/70', empty: 'No updates in the last 7 days', stroke: '#06b6d4' },
] as const

const NAV_HINTS: Record<Panel, [string, string]> = {
  overview: ['Command', 'Volume, health, and distribution signals for the governed corpus.'],
  repository: ['Core', 'Structured catalog with filters, lineage hints, and quick actions.'],
  knowledge: ['KB', 'LLM context entries backed by the knowledge base.'],
  templates: ['Master', 'Master template library from Document Knowledge — create, preview, and use governed templates.'],
  explainers: ['Assistant', 'Knowledge-only assistants bound to governed folders/documents — no credit or SSO tooling.'],
  versioning: ['Version', 'Timeline of file revisions per document — view, compare, and restore.'],
  artifacts: ['Trace', 'See which documents evidence project, milestone, or task work.'],
  meetings: ['Notes', 'Decisions, follow-ups, and attached evidence from delivery meetings.'],
  activity: ['Audit', 'Recent operations across upload, link, reuse, and restore.'],
}
const HEADER_CONTROL = 'flex size-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-background hover:text-foreground hover:shadow-sm disabled:opacity-40'
const HEADER_ACTIVE = 'bg-background text-foreground shadow-sm ring-1 ring-border/50'

/** Intents supplied by a workspace-authorized backend integration once its flows are available. */
export interface RepositoryActionHandlers {
  upload?: (workspaceId: string, autoGenerateKb: boolean) => void
  supportsAutoGenerateKb?: boolean
  createFolder?: (workspaceId: string) => void
  view?: (workspaceId: string, documentId: string) => void
  requestDelete?: (workspaceId: string, documentId: string) => void
}

export function VitisDocumentKnowledgePage({ actions }: { actions?: RepositoryActionHandlers } = {}) {
  const workspaceId = useVitisWorkspace(state => state.subjectId === getSession()?.user.id && state.workspaceIds.includes(state.workspaceId) ? state.workspaceId : '')
  const subjectId = useVitisWorkspace(state => state.subjectId)
  // A new workspace or subject invalidates every in-memory page snapshot and UI selection.
  return <ScopedVitisDocumentKnowledgePage key={JSON.stringify([subjectId, workspaceId])}
    workspaceId={workspaceId} subjectId={subjectId} actions={actions} />
}

function ScopedVitisDocumentKnowledgePage({ workspaceId, subjectId, actions }: {
  workspaceId: string; subjectId: string; actions?: RepositoryActionHandlers
}) {
  const [panel, setPanel] = useState<Panel>('repository')
  const [drill, setDrill] = useState<{ workspace: string; subject: string; cutoff: number } | null>(null)
  const choosePanel = (next: Panel) => { setDrill(null); setPanel(next); setPanelSearch('') }
  const mobile = useMobileLayout()
  const [navOverride, setNavOverride] = useState<boolean | null>(null)
  const collapsed = navOverride ?? mobile
  // Dock DKM locally without modifying the app-wide sidebar preference.
  const navDocked = !mobile
  const compactItems = false
  const navSimpleList = false
  const ultraItems = false
  const navWidthVariant = 'compact' as const
  const [showNav, setShowNav] = useState(true)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const insetRail = showNav && navDocked
  const [showKpi, setShowKpi] = useState(true)
  const [showFilters, setShowFilters] = useState(true)
  const panelRef = useRef<HTMLElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const layoutRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)
  const [panelHeight, setPanelHeight] = useState<number | null>(null)

  // Follow the same viewport/footer calculation as the shared design; fit the navigation
  // to the full right column, including the independent Search & Filters panel.
  useLayoutEffect(() => {
    if (mobile) return
    const measure = () => {
      const section = panelRef.current
      if (!section) return
      setPanelHeight(visualPxToLayoutPx(computeWorkspaceMainPanelViewportHeightPx(section.getBoundingClientRect().top)))
    }
    measure()
    const frame = window.requestAnimationFrame(measure)
    const mainBody = mainRef.current?.closest('.app-page-content')
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    for (const el of [mainBody, headerRef.current, layoutRef.current, mainRef.current, panelRef.current]) {
      if (el) observer?.observe(el)
    }
    window.addEventListener('resize', measure)
    return () => {
      window.cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [mobile, navDocked, navWidthVariant, collapsed, showNav, showKpi, showFilters, panel, workspaceId])

  const [pageSnapshot, setPageSnapshot] = useState<{ subject: string; workspace: string; data: DkmDocumentList; at: number } | null>(null)
  const reportPage = useCallback((workspace: string, data: DkmDocumentList | null, at: number) => {
    setPageSnapshot(current => data ? { subject: subjectId, workspace, data, at }
      : current?.subject === subjectId && current.workspace === workspace ? null : current)
  }, [subjectId])
  const current = NAV.find(item => item.id === panel) ?? NAV[1]
  const selectedWorkspace = workspaceId || null
  const authorizedSnapshot = pageSnapshot !== null && pageSnapshot.subject === subjectId && pageSnapshot.workspace === selectedWorkspace && vitisDkmReadConfigured()
    ? pageSnapshot : null
  const authorizedPage = authorizedSnapshot?.data ?? null
  const visiblePanelHeight = mobile ? null : panelHeight
  const [panelSearch, setPanelSearch] = useState('')
  const metrics = buildRepositoryMetrics(authorizedPage)
  const libraryHealth = authorizedPage?.summary?.library_health
  const recentCutoff = drill !== null && drill.workspace === selectedWorkspace && drill.subject === subjectId ? drill.cutoff : null
  const openKpi = (index: number) => {
    choosePanel(KPI_DESTINATION[index])
    if (index === 5 && selectedWorkspace && authorizedSnapshot) setDrill({ workspace: selectedWorkspace, subject: subjectId, cutoff: authorizedSnapshot.at })
  }
  return (
    <div className={cn('min-h-0 pb-0', mobile
      ? 'space-y-3 [&_button:not([role=switch])]:min-h-[44px] [&_button:not([role=switch])]:min-w-[44px]'
      : 'space-y-6')}>
      <div ref={headerRef} className={cn(mobile ? 'space-y-3' : 'space-y-6', workspaceDockedContentInsetClass(insetRail, collapsed, navWidthVariant))}>
      {!mobile && <Breadcrumb items={[{ label: 'Document & Knowledge Management' }]} />}
      <div className={cn('min-w-0', mobile ? 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1' : 'flex items-start justify-between gap-3')}>
        {mobile ? <h1 className="min-w-0 text-2xl font-bold leading-tight text-foreground">Document &amp; Knowledge Management</h1>
          : <PageHeader title="Document & Knowledge Management" description="Organize documents, templates, knowledge assets, and reusable content linked to projects and work execution" />}
        <div className={cn('flex min-w-0 items-center gap-2', mobile ? 'contents' : 'shrink-0')}>
          <DkmHeaderTools mobile={mobile}><div role="group" aria-label="Document workspace controls" className={cn('flex shrink-0 flex-nowrap items-center gap-2 rounded-xl border border-border/60 p-1.5 shadow-sm', mobile ? 'bg-background' : 'bg-muted/30')}>
          <button type="button" className={cn(HEADER_CONTROL, showKpi && HEADER_ACTIVE)} aria-pressed={showKpi}
            aria-label={showKpi ? 'Hide KPI cards' : 'Show KPI cards'} onClick={() => setShowKpi(v => !v)}>
            <LayoutGrid className="size-5" aria-hidden="true" />
          </button>
          <button type="button" className={cn(HEADER_CONTROL, showNav && HEADER_ACTIVE)} aria-pressed={showNav}
            aria-label={showNav ? 'Hide enterprise navigation' : 'Show enterprise navigation'} onClick={() => { setMobileNavOpen(false); setShowNav(v => !v) }}>
            <PanelLeft className="size-5" aria-hidden="true" />
          </button>
          <button type="button" className={cn(HEADER_CONTROL, showFilters && panel !== 'overview' && HEADER_ACTIVE)}
            aria-pressed={showFilters && panel !== 'overview'} aria-controls={showFilters && panel !== 'overview' ? 'dkm-search-filters' : undefined} disabled={panel === 'overview'}
            aria-label={showFilters ? 'Hide filters' : 'Show filters'} onClick={() => setShowFilters(v => !v)}>
            <Filter className="size-5" aria-hidden="true" />
          </button>
          <button type="button" className={HEADER_CONTROL} disabled aria-label="Export library unavailable" title="Export library is not connected in Vitis">
            <ArrowDownToLine className="size-5" aria-hidden="true" />
          </button>
        </div></DkmHeaderTools></div>
      </div>
      {showKpi && <div role={mobile ? 'region' : undefined} aria-label={mobile ? 'Knowledge KPI cards' : undefined}
        className={cn('min-w-0', mobile
          ? 'flex w-full max-w-full snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-1'
          : 'grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-6')}>
        {KPI.map(({ name, icon: Icon, tone, stroke, empty }, index) => {
          const metric = metrics[index]
          return (
          <button key={name} type="button" onClick={() => openKpi(index)} className={cn('group text-left', mobile ? 'w-[calc(50%_-_6px)] min-w-[160px] shrink-0 snap-start' : 'min-w-0')}>
            <Card className={cn('relative overflow-hidden rounded-2xl border border-white/40 bg-gradient-to-br p-4 ring-1 ring-black/[0.04] shadow-[0_14px_40px_rgba(15,23,42,0.10)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_56px_rgba(15,23,42,0.14)] dark:!bg-none dark:bg-card', mobile && 'p-3', tone)}>
              <div className="pointer-events-none absolute -bottom-4 -right-3 rounded-full bg-white/60 p-3 opacity-[0.08] transition-transform group-hover:scale-110" aria-hidden="true"><Icon className="size-8" /></div>
              <div className="text-xs text-muted-foreground">{name}</div>
              <div className={cn('mt-1 flex items-center gap-3 text-2xl font-bold leading-none tabular-nums', mobile ? 'h-7' : 'h-10')}>
                <span>{metric.value?.toLocaleString() ?? <span aria-label="Unavailable">—</span>}</span>
                <DkmMetricSparkline points={metric.days} color={stroke} />
              </div>
              <div className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
                <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{metric.value === null ? 'Data unavailable' : metric.value === 0 ? empty : metric.label}</span>
              </div>
            </Card>
          </button>
        )})}
      </div>}
      </div>
      <div ref={layoutRef} className={cn('relative min-w-0',
        mobile && 'flex flex-col gap-2')}>
        {showNav && mobile && (
          <button type="button" aria-haspopup="dialog" aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen(true)}
            className="liquid-glass-enterprise-panel flex min-h-[44px] min-w-0 items-center gap-2 rounded-xl border border-border/60 px-3 text-left text-sm">
            <PanelLeft className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{current.label}</span>
            <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
          </button>
        )}
        {showNav && mobile && mobileNavOpen && <MobileDkmNavigation panel={panel}
          onClose={() => setMobileNavOpen(false)} onSelect={next => { choosePanel(next); setMobileNavOpen(false) }} />}
        {showNav && !mobile && createPortal(
        <aside data-dkm-desktop-rail className={cn('fixed bottom-0 left-0 top-12 z-30 flex min-h-0 flex-col pr-1',
          collapsed ? 'w-[56px]' : 'w-[260px]')}>
        <nav aria-label="Document workspace navigation" className={cn(workspaceNavInnerClass(true, false, collapsed), 'h-full max-h-full min-w-0 rounded-l-none rounded-r-2xl')}>
          <div className={cn('flex shrink-0 items-center', !mobile || !collapsed ? 'mb-3' : undefined, collapsed ? 'justify-center' : 'justify-between')}>
            {!collapsed && <span className="px-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Enterprise Navigation</span>}
            <Button type="button" size="icon" variant="ghost" className={cn('shrink-0 rounded-xl border border-border/70 bg-background/75 shadow-sm', collapsed ? 'size-8 rounded-full' : 'size-9')}
              aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} aria-expanded={!collapsed} onClick={() => setNavOverride(!collapsed)}>
              {collapsed ? <ChevronRight className="size-4" aria-hidden="true" /> : <ChevronLeft className="size-5" aria-hidden="true" />}
            </Button>
          </div>
          {!collapsed && (mobile || !navSimpleList) && <div className="mb-4 shrink-0 overflow-hidden rounded-2xl border border-slate-200/80 bg-[radial-gradient(circle_at_top_left,rgba(59,130,246,0.18),transparent_38%),linear-gradient(160deg,rgba(15,23,42,0.96),rgba(30,41,59,0.94))] p-4 text-white shadow-[0_18px_44px_rgba(15,23,42,0.24)]">
            <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-100/80">Knowledge Workspace</div>
            <div className="mt-1.5 text-sm font-semibold leading-snug">Governed library, KB context, and delivery traceability</div>
          </div>}
          <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-1.5', collapsed && workspaceNavMenuScrollClass())}>
            {collapsed ? <EnterpriseNavIconRail<Panel> items={[...NAV]} activeId={panel} onSelect={choosePanel}
              className={mobile ? 'flex-row flex-wrap overflow-visible' : undefined} /> : (
              <div className={ultraItems ? 'space-y-1.5' : compactItems ? 'space-y-2' : 'space-y-4'}>
                {GROUPS.map(group => <div className="space-y-1.5" key={group}>
                  {!compactItems && <div className="px-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{group}</div>}
                  {NAV.filter(item => item.group === group).map(({ id, label, icon: Icon }) => {
                    const [badge, description] = NAV_HINTS[id]
                    const active = panel === id
                    return <button type="button" key={id} aria-current={active ? 'page' : undefined} title={label} onClick={() => choosePanel(id)}
                      className={cn('group relative flex w-full gap-3 overflow-hidden border text-left transition-all duration-200',
                        mobile ? 'items-start rounded-[20px] px-3.5 py-3'
                          : compactItems ? cn('items-center px-3', ultraItems ? 'rounded-[14px] py-1.5' : 'rounded-[18px] py-2.5')
                            : 'items-start rounded-[20px] px-3 py-2',
                        active ? 'border-slate-300/90 bg-[linear-gradient(145deg,rgba(255,255,255,0.98),rgba(241,245,249,0.92))] shadow-[0_12px_30px_rgba(15,23,42,0.10)] dark:border-slate-700 dark:!bg-none dark:bg-slate-900'
                          : 'border-transparent bg-white/55 hover:border-slate-200/80 hover:bg-white/90 dark:bg-background/55 dark:hover:bg-muted')}>
                      {active && <span className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-gradient-to-b from-sky-500 via-blue-600 to-indigo-600" aria-hidden="true" />}
                      <span className={cn('relative flex shrink-0 items-center justify-center rounded-2xl border', compactItems ? 'size-9' : 'size-11',
                        active ? 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300' : 'border-border/80 bg-muted/50 text-muted-foreground')}>
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn('flex justify-between', mobile ? 'flex-wrap items-start gap-1' : 'min-w-0 items-center gap-1.5')}>
                          <span className={cn('text-sm font-semibold leading-snug', !mobile && 'min-w-0 truncate')}>{label}</span>
                          {!compactItems && <span className={cn('shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider', active ? 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300' : 'bg-muted text-muted-foreground')}>{badge}</span>}
                        </span>
                        {!compactItems && <span className={cn('mt-1 text-[11px] leading-4 text-muted-foreground', mobile ? 'block' : 'line-clamp-3')}>{description}</span>}
                      </span>
                    </button>
                  })}
                </div>)}
              </div>
            )}
          </div>
          {!collapsed && (mobile || !navSimpleList) && <div className="mt-4 shrink-0 rounded-2xl border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-900 dark:bg-blue-950/50">
            <div className="flex items-center gap-2 text-sm font-semibold text-blue-800 dark:text-blue-200">
              <Signal className="size-4" aria-hidden="true" /> Library health
            </div>
            <div className="mt-3 flex items-start gap-3">
              <span className="shrink-0 text-3xl font-bold leading-none tabular-nums text-foreground">
                {libraryHealth === undefined ? <span aria-label="Unavailable">—</span> : `${libraryHealth}%`}
              </span>
              <p className="min-w-0 flex-1 text-[10px] leading-snug text-muted-foreground">
                {libraryHealth === undefined ? 'Data unavailable' : 'Metadata, linkage, and version policy composite for this workspace snapshot.'}
              </p>
            </div>
            <div className="mt-3 h-2 rounded-full bg-blue-100 dark:bg-blue-900/50" aria-hidden="true">
              {libraryHealth !== undefined && <div className="h-full rounded-full bg-blue-600" style={{ width: `${libraryHealth}%` }} />}
            </div>
          </div>}
        </nav>
        </aside>, document.body)}
        <main ref={mainRef} className={cn('flex min-h-0 min-w-0 w-full flex-col self-stretch', workspaceMainColumnClass(insetRail, collapsed, navWidthVariant))}>
          {panel === 'repository' ? (
            <Repository key={JSON.stringify([subjectId, selectedWorkspace])} recentCutoff={recentCutoff} clearDrill={() => setDrill(null)} workspaceId={selectedWorkspace} actions={actions}
              showFilters={showFilters} reportPage={reportPage} panelRef={panelRef} panelHeight={visiblePanelHeight} />
          ) : (
            <>
              {panel !== 'overview' && showFilters && <SearchFilters label="Search and filters" mobile={mobile} searchOnly={!PANEL_ACTIONS[panel]}>
                <SearchField label={`Search ${current.label}`} placeholder={PANEL_SEARCH[panel]} mobile={mobile}
                  disabled={authorizedPage === null || (panel !== 'versioning' && panel !== 'artifacts')}
                  value={panelSearch} onChange={setPanelSearch} />
                <UnavailablePanelActions panel={panel} />
              </SearchFilters>}
              <DkmPanel panelRef={panelRef} panelHeight={visiblePanelHeight} id={panel} mobile={mobile} title={PANEL_TITLE[panel] ?? current.label}
                icon={<current.icon className="size-5" />} description={PANEL_DESCRIPTION[panel] ?? NAV_HINTS[panel][1]}
                headerBadge={panel === 'activity' && !mobile ? <Badge variant="outline" className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">Not connected</Badge> : undefined}
                auditDesktopToolbar={panel === 'activity' && !mobile}
                right={panel === 'templates' || panel === 'activity' ? mobile ? (
                  <MobileRepositoryPager page={1} pageSize={10} onPageChange={noop} onPageSizeChange={noop} />
                ) : (
                  <DocumentRepositoryPaginationControls page={1} pageSize={10} totalCount={0} unavailable
                    unavailableLabel="Showing 0-0 of 0" onPageChange={noop} onPageSizeChange={noop} />
                ) : undefined}>
                <DkmSupportingPanel key={JSON.stringify([subjectId, selectedWorkspace, panel])} panel={panel}
                  mobile={mobile} snapshot={authorizedPage} observedAt={authorizedSnapshot?.at ?? 0} search={panelSearch} openRepository={() => choosePanel('repository')} />
              </DkmPanel>
            </>
          )}
        </main>
      </div>
    </div>
  )
}

function DkmMetricSparkline({ points, color }: { points: number[] | null; color: string }) {
  const gradient = useId()
  const max = Math.max(1, ...(points ?? []))
  const intervals = Math.max(1, (points?.length ?? 0) - 1)
  const path = points?.map((value, index) =>
    `${index === 0 ? 'M' : 'L'} ${index * 96 / intervals} ${23 - value / max * 19}`).join(' ')
  return <svg viewBox="0 0 96 27" preserveAspectRatio="none" className="ml-auto h-full min-w-0 flex-1" role="img"
    aria-label={path ? 'Measured repository activity' : 'Historical data unavailable'}>
    <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stopColor={color} stopOpacity=".32" />
      <stop offset="100%" stopColor={color} stopOpacity=".03" />
    </linearGradient></defs>
    {path ? <><path d={`${path} L 96 27 L 0 27 Z`} fill={`url(#${gradient})`} />
      <path d={path} stroke={color} strokeWidth="1.8" vectorEffect="non-scaling-stroke" fill="none" /></>
      : <path d="M 0 23 H 96" stroke={color} strokeOpacity=".45" strokeWidth="1.2" fill="none" />}
  </svg>
}

function DkmHeaderTools({ mobile, children, label = 'Document workspace controls', align = 'end' }: {
  mobile: boolean; children: ReactNode; label?: string; align?: 'start' | 'end'
}) {
  if (!mobile) return children
  return (
    <details className="relative z-20" onKeyDown={event => {
      if (event.key !== 'Escape' || event.defaultPrevented || !event.currentTarget.open) return
      event.preventDefault()
      event.currentTarget.open = false
      event.currentTarget.querySelector('summary')?.focus()
    }}>
      <summary aria-label={label} className="flex min-h-[44px] min-w-[44px] list-none cursor-pointer items-center justify-center rounded-xl border border-border bg-background">
        <MoreHorizontal className="size-5" aria-hidden="true" />
      </summary>
      <div className={cn('absolute top-full mt-1', align === 'start' ? 'left-0' : 'right-0')}>{children}</div>
    </details>
  )
}

function MobileDkmNavigation({ panel, onClose, onSelect }: { panel: Panel; onClose: () => void; onSelect: (id: Panel) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const node = ref.current
    if (node && !node.open) node.showModal()
    return () => {
      if (node?.open) node.close()
      if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true })
    }
  }, [])
  return <dialog ref={ref} aria-labelledby="dkm-mobile-nav-title"
    className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-[min(22rem,75vw)] max-w-full overflow-y-auto border-l border-border bg-background p-4 text-foreground shadow-xl backdrop:bg-black/40"
    onCancel={event => { event.preventDefault(); onClose() }}
    onClick={event => {
      if (event.target !== event.currentTarget) return
      const rect = event.currentTarget.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right) onClose()
    }}>
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 id="dkm-mobile-nav-title" className="text-base font-semibold">Document navigation</h2>
      <Button variant="ghost" size="icon" className="min-h-[44px] min-w-[44px]" onClick={onClose} aria-label="Close navigation"><X className="size-4" /></Button>
    </div>
    <nav className="space-y-1" aria-label="Document workspace navigation">
      {NAV.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" onClick={() => onSelect(id)} aria-current={panel === id ? 'page' : undefined}
            className={cn('flex min-h-[44px] w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm',
              panel === id ? 'bg-accent font-semibold text-accent-foreground' : 'hover:bg-muted')}>
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">{label}</span>
          </button>
      ))}
    </nav>
  </dialog>
}

const PANEL_TITLE: Partial<Record<Panel, string>> = {
  templates: 'Templates & reusable content',
  activity: 'Activity & Audit',
}
const PANEL_DESCRIPTION: Partial<Record<Panel, string>> = {
  overview: 'Chart-driven control tower for content health, distribution, lifecycle, and linkage signals.',
  templates: 'Structured template library with category folders, sorting, and quick preview context.',
  versioning: 'Pick a document, then follow its file-revision timeline — current at the top, older revisions below.',
  artifacts: 'Answer one question: which document is evidence for which project, milestone, or task?',
  meetings: 'Turn delivery conversations into decisions, follow-ups, and evidence — not a freeform notepad.',
}
const PANEL_SEARCH: Partial<Record<Panel, string>> = {
  knowledge: 'Search reference, category, workspace, source...',
  artifacts: 'Search document, work item, project, owner, or link type...',
  meetings: 'Search meeting, decision, follow-up, project, or reference...',
}

function SearchField({ label, placeholder, disabled, value = '', mobile, onChange }: {
  label: string
  placeholder?: string
  disabled?: boolean
  value?: string
  mobile: boolean
  onChange?: (text: string) => void
}) {
  return <div className="relative w-full min-w-0">
    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
    <Input type="search" aria-label={label} placeholder={placeholder ?? 'Search document, template, project, task, owner, or keyword'}
      disabled={disabled} value={value} onChange={event => onChange?.(event.target.value)} className={cn('h-10 w-full pl-9', mobile && 'min-h-[44px]')} />
  </div>
}

const PANEL_ACTIONS: Partial<Record<Panel, ReadonlyArray<{
  label: string
  icon: typeof Plus
  tone?: 'solid' | 'indigo'
}>>> = {
  knowledge: [{ label: 'Add knowledge entry', icon: Plus, tone: 'solid' }],
  templates: [{ label: 'Upload template', icon: Upload }, { label: 'New template', icon: Plus, tone: 'indigo' }],
  explainers: [{ label: 'New assistant', icon: Plus }],
  versioning: [{ label: 'Compare', icon: ArrowRightLeft }],
  artifacts: [{ label: 'Link to work', icon: Link2 }],
  meetings: [{ label: 'New note', icon: Plus }, { label: 'Voice record', icon: Mic, tone: 'indigo' }],
}

function UnavailablePanelActions({ panel }: { panel: Panel }) {
  const actions = PANEL_ACTIONS[panel]
  if (!actions) return null
  return <div className="relative flex flex-wrap items-center gap-2 pt-3 sm:gap-3">
    <ToolbarDivider />
    {actions.map(({ label, icon: Icon, tone }) => <button type="button" key={label} disabled
      title={`${label} is not connected in Vitis`}
      className={cn(
        tone === 'indigo' ? enterpriseIndigoGradientActionButtonClass() : tone === 'solid' ? enterprisePrimarySolidButtonClass() : enterpriseCyanGradientActionButtonClass(),
        'disabled:cursor-not-allowed disabled:opacity-50',
      )}>
      <Icon className="size-4" strokeWidth={2.25} aria-hidden="true" /> {label}
    </button>)}
    {panel === 'templates' && <div className="inline-flex items-center gap-2 rounded-xl border border-border/50 bg-background/70 px-3 py-2">
      <Switch checked={false} disabled aria-label="Show draft templates only" />
      <div className="leading-tight">
        <p className="text-[11px] font-semibold text-foreground">Draft only</p>
        <p className="text-[10px] text-muted-foreground">Show only master templates still in draft status</p>
      </div>
    </div>}
  </div>
}

function ToolbarDivider() {
  return <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-[linear-gradient(90deg,transparent_0%,hsl(var(--border)/0.2)_18%,hsl(var(--border)/0.75)_50%,hsl(var(--border)/0.2)_82%,transparent_100%)]" />
}

function SearchFilters({ children, label, mobile, searchOnly = false }: {
  children: ReactNode
  label: string
  mobile: boolean
  searchOnly?: boolean
}) {
  return <section id="dkm-search-filters" aria-label={label}
    style={mobile ? undefined : { minHeight: 'calc(58px / var(--ui-scale, 1))' }}
    className={cn(
      !mobile && searchOnly && 'flex flex-col justify-center',
      'liquid-glass-enterprise-panel mb-0 w-full min-w-0 shrink-0 space-y-3 overflow-visible rounded-2xl p-4',
      'border border-white/40 dark:border-white/10',
      'ring-1 ring-black/[0.04] dark:ring-white/[0.06]',
      'shadow-[0_16px_44px_rgba(15,23,42,0.10)] dark:shadow-[0_18px_52px_rgba(0,0,0,0.35)]',
      'bg-gradient-to-br from-white/70 via-background/75 to-slate-50/70 dark:from-slate-900/45 dark:via-background/40 dark:to-slate-950/20',
      mobile && 'space-y-2 p-3',
    )}>{children}</section>
}

function DkmPanel({ id, title, description, icon, headerBadge, right, auditDesktopToolbar, panelRef, panelHeight, mobile, children }: {
  id: Panel
  title: string
  description: string
  icon: ReactNode
  headerBadge?: ReactNode
  right?: ReactNode
  auditDesktopToolbar?: boolean
  mobile: boolean
  panelRef: Ref<HTMLElement>
  panelHeight: number | null
  children: ReactNode
}) {
  // The Audit row targets 58 visual pixels after the desktop shell's root zoom.
  return <section id={id} ref={panelRef} aria-labelledby={`dkm-${id}-heading`} className={SURFACE}
    style={workspaceMainPanelViewportHeightStyle(panelHeight)}>
    <div className="flex h-full min-h-0 w-full flex-col">
      <div className={cn('flex min-h-0 min-w-0 flex-1 flex-col gap-3', mobile ? 'p-3' : 'p-4 lg:p-5')}>
        <header data-dkm-toolbar={id}
          className={cn('flex min-w-0 shrink-0 flex-col gap-3',
            !mobile && 'lg:flex-row lg:items-end lg:justify-between', auditDesktopToolbar && 'lg:items-center')}
          style={auditDesktopToolbar ? { minHeight: 'calc(58px / var(--ui-scale, 1))' } : undefined}>
          <div>
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-foreground" aria-hidden="true">{icon}</span>
              <h2 id={`dkm-${id}-heading`} className="text-lg font-semibold text-foreground">{title}</h2>
              {headerBadge}
            </div>
            <p className={cn('mt-0.5 max-w-2xl text-[11px] text-muted-foreground', mobile && 'sr-only')}>{description}</p>
          </div>
          {right && <div className={cn('flex min-w-0 max-w-full items-center gap-3 text-xs text-muted-foreground',
            mobile ? 'flex-wrap' : 'overflow-x-auto whitespace-nowrap scrollbar-hide')}>{right}</div>}
        </header>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto rounded-xl overscroll-contain scrollbar-hide">{children}</div>
      </div>
    </div>
  </section>
}

function stringMetadata(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function Repository({ workspaceId, actions, showFilters, panelRef, panelHeight, recentCutoff, clearDrill, reportPage }: {
  workspaceId: string | null
  actions?: RepositoryActionHandlers
  showFilters: boolean
  panelRef: Ref<HTMLElement>
  panelHeight: number | null
  reportPage: (workspace: string, data: DkmDocumentList | null, at: number) => void
  recentCutoff: number | null
  clearDrill: () => void
}) {
  const configured = vitisDkmReadConfigured()
  const canLoad = configured && Boolean(workspaceId)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ request: string; data?: DkmDocumentList; at?: number; error?: string }>()
  const [view, setView] = useState<View>('folders')
  const [query, setQuery] = useState('')
  const mobile = useMobileLayout()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedRows, setSelectedRows] = useState<string[]>([])
  const [selectionMode, setSelectionMode] = useState(false)
  const [detailTab, setDetailTab] = useState(0)
  const columns = useEnterpriseSortableColumns<RepositoryColumnKey>({
    initialOrder: REPOSITORY_COLUMN_CHOICES.map(column => column.key),
    initialHiddenColumns: REPOSITORY_DEFAULT_HIDDEN,
    pinnedFirstKey: 'document',
    maxVisibleColumns: REPOSITORY_COLUMN_LIMIT,
    hasSelectionColumn: selectionMode,
  })
  const resetColumns = () => {
    for (const { key } of REPOSITORY_COLUMN_CHOICES) {
      if (columns.hiddenColumns.has(key) !== REPOSITORY_DEFAULT_HIDDEN.includes(key)) columns.toggleColumnVisibility(key)
    }
  }
  const [group, setGroup] = useState<DkmGroupMode | null>(null)
  const [autoGenerateKb, setAutoGenerateKb] = useState(false)
  const [folder, setFolder] = useState<string | null>(null)
  const request = `${page}:${pageSize}:${attempt}`

  useEffect(() => {
    if (!canLoad || !workspaceId) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setState({ request, error: 'The document service did not respond in time.' })
      controller.abort()
    }, 30_000)
    listVitisWorkspaceDocuments(workspaceId, page, controller.signal, pageSize).then(
      data => { if (!controller.signal.aborted) setState({ request, data, at: Date.now() }) },
      error => {
        if (!controller.signal.aborted) setState({ request, error: error instanceof Error ? error.message : 'Workspace documents could not be loaded.' })
      },
    ).finally(() => window.clearTimeout(timer))
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [canLoad, workspaceId, page, pageSize, request])

  const data = state?.request === request ? state.data : undefined
  const error = state?.request === request ? state.error : undefined
  const observedAt = state?.request === request ? state.at ?? 0 : 0
  useEffect(() => {
    if (workspaceId && (data || error)) reportPage(workspaceId, data ?? null, observedAt)
  }, [workspaceId, data, error, observedAt, reportPage])
  const documents = useMemo(() => data?.items ?? [], [data])
  const visible = useMemo(() => documents.filter(doc =>
    (!folder || doc.folder_id === folder)
    && (recentCutoff === null || isDkmRecentlyUpdated(doc, recentCutoff))
    && matchesDkmDocument(doc, query)), [documents, query, recentCutoff, folder])
  const selected = visible.find(doc => doc.id === selectedId)
  const items = visible.map(doc => mapDocumentToRepositoryItem(doc, '—', observedAt))
  const scopedAction = <Args extends unknown[]>(handler?: (workspaceId: string, ...args: Args) => void) =>
    canLoad && data && workspaceId && handler ? (...args: Args) => {
      const workspace = useVitisWorkspace.getState()
      if (workspace.workspaceId === workspaceId && workspace.subjectId === getSession()?.user.id &&
          workspace.workspaceIds.includes(workspaceId)) handler(workspaceId, ...args)
    } : undefined
  const upload = scopedAction(actions?.upload)
  const createFolder = scopedAction(actions?.createFolder)
  const viewFile = scopedAction(actions?.view)
  const requestDelete = scopedAction(actions?.requestDelete)
  const autoGenerateAvailable = Boolean(upload && actions?.supportsAutoGenerateKb)
  const clearSelection = () => { setSelectedId(null); setSelectedRows([]) }
  const openDocument = (id: string, tab = 0) => { setDetailTab(tab); setSelectedId(id) }
  const refresher = () => { clearSelection(); setAttempt(value => value + 1) }
  const changeView = (next: View) => { clearSelection(); setView(next) }
  const changeGroup = (next: DkmGroupMode | null) => { clearSelection(); setGroup(next) }
  const toggleRow = (id: string) => setSelectedRows(current => toggleDocumentSelection(current, [id]))
  const toggleVisible = (ids: string[]) => setSelectedRows(current => toggleDocumentSelection(current, ids))
  const selection = selectionMode ? { selectedIds: selectedRows, onToggleRowSelection: toggleRow, onToggleAllVisible: toggleVisible } : undefined
  const selectedCount = visible.filter(doc => selectedRows.includes(doc.id)).length
  const folders = summarizeDkmPageFolders(documents)
  const folderLabel = (id: string | null | undefined) => id ? folders.get(id)?.label ?? 'Folder unavailable' : 'Root'
  const groupLabel = (item: (typeof items)[number]) => group === 'status' ? item.status
    : group === 'capability' ? item.capability
      : group === 'folder' ? folderLabel(item.folderId) : group === 'type' ? item.type : ''
  const pageChange = (next: number) => { clearSelection(); setFolder(null); setPage(next) }
  const sizeChange = (next: number) => { setPageSize(next); pageChange(1) }
  const explorer = <DocumentRepositoryExplorerView key={group ?? 'ungrouped'} folders={[]} documents={items.map(item => {
    const doc = visible.find(value => value.id === item.id)
    return { id: item.id, name: item.name, fileName: item.fileName, verifiedFileName: stringMetadata(doc?.metadata.original_file_name), owner: item.owner === '—' ? undefined : item.owner, updatedAt: item.updatedAt, groupLabel: groupLabel(item) }
  })} selectedDocumentId={selectedId} dropTargetFolderId={null} onOpenFolder={noop} onOpenDocument={openDocument}
    onFolderContextMenu={noop} onDocumentContextMenu={noop} onFolderDragOver={noop} onFolderDragLeave={noop} onFolderDrop={noop}
    groupByLabel={group !== null} groupMode={group ?? undefined} groupHeading={DKM_GROUP_OPTIONS.find(option => option.key === group)?.label} showSelection={selectionMode} {...selection} />

  const emptyArea = (reason: string) => <EmptyDropArea compact={mobile} title={reason}
    description="Uploads are not available for this repository." />
  const detailsTable = (loading = false, emptyContent?: ReactNode) => (
    <DocumentRepositoryTableView items={loading || emptyContent ? [] : items} columns={columns} groupBy={group} groupLabel={groupLabel}
      loading={loading} emptyContent={emptyContent} selection={selection} kbProgressUnavailable
      onDocumentClick={item => openDocument(item.id)}
      onVersionClick={item => openDocument(item.id, 1)} showTags={false} />
  )
  const disconnectedContent = () => view === 'explorer' ? emptyArea('No documents available') : (
    <div className="min-w-0">
      <div className="overflow-x-auto">
        {detailsTable(false, mobile ? <span className="sr-only">No documents available</span> : emptyArea('No documents available'))}
      </div>
      {mobile && emptyArea('No documents available')}
    </div>
  )
  return (
    <>
      {showFilters && <SearchFilters label="Search and filters" mobile={mobile}>
        <SearchField label="Search documents on this page" disabled={!data} value={query} mobile={mobile}
          onChange={value => { setQuery(value); clearSelection() }} />
        <div className={cn('relative w-full pt-3', mobile && 'pt-2')}>
          <ToolbarDivider />
          <div className={cn('w-full gap-2',
            mobile ? 'flex flex-col items-stretch' : 'grid items-center sm:gap-3 lg:grid-cols-[minmax(0,1fr)_auto]')}>
            <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
              <button type="button" disabled={!upload} onClick={upload ? () => upload(autoGenerateAvailable && autoGenerateKb) : undefined} className={cn(registerServicePrimaryButtonClass(), 'group inline-flex shrink-0 items-center justify-center whitespace-nowrap bg-blue-600 text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-50')}
                title={!upload ? 'Upload is not connected in Vitis' : undefined}>
                <Upload className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" /> Upload documents
              </button>
              <button type="button" disabled={!createFolder} onClick={createFolder} className={cn(enterpriseSecondaryButtonClass(), 'group shadow-none disabled:cursor-not-allowed disabled:opacity-50')}
                title={!createFolder ? 'Folder creation is not connected in Vitis' : undefined}>
                <FolderPlus className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" /> New folder
              </button>
              <div className={cn('inline-flex h-10 max-w-full items-center gap-2', mobile && 'h-auto min-h-[44px]')}>
                <Switch checked={autoGenerateAvailable && autoGenerateKb} disabled={!autoGenerateAvailable} onCheckedChange={setAutoGenerateKb} aria-label="Auto-generate KB after upload"
                  className={mobile ? 'relative h-[44px] w-[44px] border-0 bg-transparent px-1 before:pointer-events-none before:absolute before:inset-x-0 before:inset-y-3 before:rounded-full before:bg-input data-[state=unchecked]:bg-transparent [&>span]:relative' : undefined} />
                <div className="min-w-0 leading-tight">
                  <p className="text-[11px] font-semibold text-foreground">Auto-generate KB</p>
                  {!mobile && <p className="truncate text-[10px] text-muted-foreground">{autoGenerateAvailable ? 'Generate a KB summary after upload' : 'Not connected in Vitis'}</p>}
                </div>
              </div>
            </div>
            <div className={cn('flex shrink-0 items-center gap-2',
              mobile ? 'min-h-10 flex-wrap [&>div:first-child]:h-auto' : 'h-10 lg:justify-end')}>
              <RepositoryViewModeSwitch value={view} labels={VIEW_LABELS} onChange={changeView} />
            </div>
          </div>
        </div>
      </SearchFilters>}
      <DkmPanel id="repository" title="Document repository" panelRef={panelRef} panelHeight={panelHeight} mobile={mobile}
        icon={<FileStack className="size-5" />}
        description="Structured repository view with sorting, grouping, bulk actions, and quick preview context."
        right={<div role="group" aria-label="Repository display options" className={cn('flex min-w-0 flex-wrap items-center gap-3', !mobile && 'lg:flex-nowrap lg:justify-end')}>
          <DkmHeaderTools mobile={mobile} label="Repository view and selection options" align="start">
          <div className={mobile ? 'flex w-64 max-w-[calc(100vw-80px)] flex-wrap items-center gap-2 rounded-xl border border-border bg-background p-2 shadow-xl [&>button[role=switch]]:min-h-[44px]' : 'contents'}>
          {mobile ? <label className="flex w-full items-center gap-2 text-xs text-muted-foreground">
            <span className="shrink-0">Group by</span>
            <select className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-sm text-foreground disabled:opacity-50"
              disabled={!data} value={group ?? ''}
              onChange={event => {
                changeGroup(DKM_GROUP_OPTIONS.find(option => option.key === event.target.value)?.key ?? null)
                const menu = event.currentTarget.closest('details')
                if (menu) {
                  menu.open = false
                  menu.querySelector('summary')?.focus({ preventScroll: true })
                }
              }}>
              <option value="">None</option>
              {DKM_GROUP_OPTIONS.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
            </select>
          </label> : <EnterpriseGroupByControl options={DKM_GROUP_OPTIONS} disabled={!data} value={group} onChange={changeGroup} />}
          {data && <EnterpriseSelectionToggle checked={selectionMode} onChange={checked => { setSelectionMode(checked); setSelectedRows([]) }} />}
          {view !== 'explorer' && <EnterpriseColumnVisibilityControl
            columns={REPOSITORY_COLUMN_CHOICES} hidden={columns.hiddenColumns} visibleCount={columns.visibleColumnOrder.length}
            onToggle={key => { if (key !== 'document' && columns.canShowColumn(key)) columns.toggleColumnVisibility(key) }}
            onShowAll={resetColumns} showAllLabel="Reset default columns" canEnable={columns.canShowColumn}
            limitReachedMessage="Maximum 7 columns shown at once — hide one to show another." />}
          </div></DkmHeaderTools>
          {!mobile && <DocumentRepositoryPaginationControls page={page} pageSize={pageSize} totalCount={data?.total ?? 0}
            unavailable={!data} unavailableLabel="Showing 0-0 of 0" onPageChange={pageChange}
            onPageSizeChange={sizeChange} />}
          {mobile && <MobileRepositoryPager page={page} pageSize={pageSize} total={data?.total}
            onPageChange={pageChange}
            onPageSizeChange={sizeChange} />}
        </div>}>
      {!configured ? <RepositoryUnavailable reason="Repository service is not configured." mobile={mobile}>
        {view === 'folders' && <RepositoryFolderStrip folders={new Map()} active={null} onSelect={noop} />}
        {disconnectedContent()}
      </RepositoryUnavailable>
        : !workspaceId ? <RepositoryState icon={<FolderOpen className="size-6" />} title="Select one workspace"
          description="Use the workspace selector above. The repository does not combine documents across workspaces." />
        : error ? <RepositoryUnavailable reason={error} retry={refresher} mobile={mobile}>
          {disconnectedContent()}
        </RepositoryUnavailable>
        : !data ? view === 'explorer'
          ? <RepositoryState icon={<RefreshCw className="size-6 animate-spin" />} title="Loading documents" description="Checking this page in the selected workspace." />
          : detailsTable(true)
        : <>
          <div className="flex min-h-12 flex-wrap items-center gap-2 px-1 py-2 text-sm">
            <nav aria-label="Repository location" className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <button type="button" aria-current={folder === null ? 'page' : undefined}
                onClick={() => { setFolder(null); clearSelection() }} className={cn('inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 font-medium text-foreground hover:bg-muted', mobile && 'min-h-[44px]')}>
                <Home className="size-3.5 shrink-0" aria-hidden="true" /> Home
              </button>
              {folder && <><span aria-hidden="true">/</span><span aria-current="page" className="truncate">{folderLabel(folder)}</span></>}
            </nav>
          </div>
          <RepositoryFolderStrip folders={folders} active={folder} compact={view !== 'folders'} onSelect={value => { clearSelection(); setFolder(value) }} />
          {recentCutoff !== null && <div className="flex flex-wrap items-center gap-2 border-b border-border/60 px-4 py-2 text-xs">
            <Badge variant="outline">Updated in the last 7 days · current page only</Badge>
            <Button type="button" variant="ghost" size="sm" onClick={() => { clearSelection(); clearDrill() }}>Clear recent filter</Button>
          </div>}
          {selectionMode && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border/60 px-4 py-2 text-xs text-muted-foreground">
            <span role="status">{selectedCount} selected on this page</span>
            <Button type="button" size="sm" variant="ghost" className="h-7" onClick={() => setSelectedRows([])} disabled={!selectedCount}>Clear selection</Button>
            <Button type="button" variant="outline" size="sm" disabled title="Bulk move is not connected">Move selected</Button>
            <Button type="button" variant="outline" size="sm" disabled title="Bulk deletion is not connected">Delete selected</Button>
          </div>}
          <div className="min-w-0 flex-1 overflow-auto">
            {view === 'explorer' ? explorer
              : <div className={cn('grid min-w-0 gap-2', view === 'split' && !mobile && 'grid-cols-[minmax(0,1fr)_280px]')}>
                <div className="min-w-0 overflow-x-auto">
                  {detailsTable(false, visible.length === 0
                    ? mobile ? <span className="sr-only">No matching documents</span>
                      : emptyArea(documents.length ? 'No matching documents on this page' : 'No documents in this folder')
                    : undefined)}
                </div>
                {mobile && visible.length === 0 && emptyArea(documents.length ? 'No matching documents on this page' : 'No documents in this folder')}
                {view === 'split' && <aside aria-label="Document details" className={cn('min-w-0 border-t border-border/70 p-4', !mobile && 'border-l border-t-0')}>{selected
                  ? <><DocumentProperties doc={selected} /><Button type="button" size="sm" variant="outline" className="mt-3" onClick={() => { setView('folders'); openDocument(selected.id) }}>Open document detail</Button></>
                  : <p className="text-sm text-muted-foreground">Select a document to inspect its metadata.</p>}</aside>}
              </div>}
          </div>
          {selected && (view !== 'split' || detailTab === 1) && <MetadataDrawer key={`${selected.id}:${detailTab}`} doc={selected} observedAt={observedAt} initialTab={detailTab} close={() => setSelectedId(null)}
            onView={viewFile ? () => viewFile(selected.id) : undefined}
            onRequestDelete={requestDelete ? () => requestDelete(selected.id) : undefined} />}
        </>}
      </DkmPanel>
    </>
  )
}

/** Folder counts are limited to the authorized document page. */
function RepositoryFolderStrip({ folders, active, compact, onSelect }: {
  folders: ReturnType<typeof summarizeDkmPageFolders>; active: string | null; compact?: boolean; onSelect: (id: string | null) => void
}) {
  const strip = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })
  const measureEdges = useCallback(() => {
    const node = strip.current
    if (!node) return
    const start = node.scrollLeft < 1
    const end = node.scrollLeft + node.clientWidth >= node.scrollWidth - 1
    setEdges(current => current.start === start && current.end === end ? current : { start, end })
  }, [])
  useLayoutEffect(() => {
    measureEdges()
    const node = strip.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measureEdges)
    observer.observe(node)
    return () => observer.disconnect()
  }, [folders.size, compact, measureEdges])
  const scrollFolders = (direction: number) => {
    const node = strip.current
    node?.scrollBy({ left: direction * node.clientWidth })
  }
  const card = 'relative flex shrink-0 snap-start items-center gap-1.5 rounded-lg border px-2.5 text-left text-xs font-semibold shadow-sm'
  const tab = 'absolute -top-1.5 left-1.5 h-3 w-10 rounded-t-md border border-b-0'
  return <section aria-label="Folders and Samples" className="flex min-w-0 shrink-0 items-center gap-2">
    {!compact && <Button type="button" variant="outline" size="icon" disabled={edges.start}
      aria-label="Previous folders" className="size-9 shrink-0 rounded-xl" onClick={() => scrollFolders(-1)}>
      <ChevronLeft className="size-4" aria-hidden />
    </Button>}
    <div ref={strip} onScroll={measureEdges}
      className="flex min-w-0 flex-1 snap-x items-stretch gap-3 overflow-x-auto overscroll-x-contain pb-4 pt-3 scrollbar-hide">
      <button type="button" disabled title="Samples library is not connected" className={cn(card,
        'border-orange-300 bg-gradient-to-b from-orange-100 to-orange-200 text-slate-900 dark:border-amber-600 dark:from-amber-900 dark:to-amber-950 dark:text-amber-50',
        compact ? 'min-h-[44px]' : 'h-[64px] w-[112px]')}>
        {!compact && <span aria-hidden className={cn(tab, 'border-orange-300 bg-orange-100 dark:border-amber-600 dark:bg-amber-900')} />}
        <Lock className="size-3 shrink-0 opacity-60" aria-hidden /> Samples
      </button>
      {[...folders].map(([id, folder]) => <button key={id} type="button" onClick={() => onSelect(active === id ? null : id)}
        className={cn(card, 'border-sky-300 bg-gradient-to-b from-sky-50 to-sky-100 text-slate-900 hover:brightness-95 dark:border-sky-700 dark:from-sky-900 dark:to-sky-950 dark:text-sky-50',
          compact ? 'min-h-[44px]' : 'h-[64px] w-[112px]', active === id && 'ring-2 ring-inset ring-sky-500')}
        aria-pressed={active === id}>
        {!compact && <span aria-hidden className={cn(tab, 'border-sky-300 bg-sky-50 dark:border-sky-700 dark:bg-sky-900')} />}
        <FolderOpen className="size-3.5 shrink-0" aria-hidden />
        <span className="min-w-0 truncate">{folder.label}
          {!compact && <span className="block text-[10px] font-normal opacity-75">{folder.count} on this page</span>}</span>
      </button>)}
    </div>
    {!compact && <Button type="button" variant="outline" size="icon" disabled={edges.end}
      aria-label="Next folders" className="size-9 shrink-0 rounded-xl" onClick={() => scrollFolders(1)}>
      <ChevronRight className="size-4" aria-hidden />
    </Button>}
  </section>
}

function MobileRepositoryPager({ page, pageSize, total, onPageChange, onPageSizeChange }: {
  page: number; pageSize: number; total?: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
}) {
  const pages = Math.max(1, Math.ceil((total ?? 0) / pageSize))
  const unavailable = total === undefined
  return <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs" aria-label="Repository pagination">
    <Button type="button" variant="outline" size="sm" disabled={unavailable || page <= 1}
      onClick={() => onPageChange(page - 1)}>Previous</Button>
    <span className="shrink-0 tabular-nums" role="status">{unavailable ? '—' : `${page} / ${pages}`}</span>
    <Button type="button" variant="outline" size="sm" disabled={unavailable || page >= pages}
      onClick={() => onPageChange(page + 1)}>Next</Button>
    {!unavailable && <Select aria-label="Rows per page" className="min-h-[44px] w-[64px] text-xs" value={String(pageSize)}
      onChange={event => onPageSizeChange(Number(event.target.value))}>
      {[5, 10, 15, 25].map(value => <option key={value} value={value}>{value}</option>)}
    </Select>}
  </div>
}

function DkmWarning({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200">
      <p role="status">{children}</p>
      {action}
    </div>
  )
}

function EmptyDropArea({ title, description, compact = false }: {
  title: string
  description: string
  compact?: boolean
}) {
  // This is a visual empty state only. Vitis does not offer file writes here.
  return (
    <div className={cn('flex w-full flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-border/50 px-4 text-center',
      compact ? 'min-h-[88px] py-2.5' : 'min-h-40 py-8')}
      onDragOver={event => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'none'
      }}
      onDrop={event => {
        if (event.dataTransfer.types.includes('Files')) event.preventDefault()
      }}>
      <Upload className={cn('text-muted-foreground/60', compact ? 'mb-1 h-5 w-5' : 'mb-3 h-8 w-8')} strokeWidth={1.75} aria-hidden="true" />
      <p className="text-sm font-medium text-muted-foreground">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground/80">{description}</p>
    </div>
  )
}

function RepositoryUnavailable({ reason, retry, mobile, children }: {
  reason: string; retry?: () => void; mobile: boolean; children: ReactNode
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <DkmWarning action={retry ? <Button type="button" variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={retry}>Try again</Button> : undefined}>
        {reason}
      </DkmWarning>
      <nav aria-label="Repository location" className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
        <span aria-current="page" className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium text-foreground', mobile && 'min-h-[44px] min-w-[44px]')}>
          <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Home
        </span>
      </nav>
      <div className="min-w-0 flex-1 overflow-x-auto">{children}</div>
    </div>
  )
}

const DKM_UNAVAILABLE_REASON: Record<Exclude<Panel, 'repository'>, string> = {
  overview: 'Knowledge dashboard metrics are not connected in Vitis.',
  knowledge: 'Unable to reach the Knowledge Base. The panel stays empty until the connection is available.',
  templates: 'Failed to load master templates: the template service is not connected in Vitis.',
  explainers: 'Unable to load explainer assistants: the assistant service is not connected in Vitis.',
  versioning: 'The document revision timeline is not connected in Vitis.',
  artifacts: 'The work-link service is not connected in Vitis.',
  meetings: 'Unable to load meeting notes: the meeting notes service is not connected in Vitis.',
  activity: 'The document activity and audit stream is not connected in Vitis.',
}

function DkmEmptyTable({ columns, children, caption }: { columns: readonly string[]; children: ReactNode; caption?: string }) {
  return (
    <div className="min-w-0 overflow-x-auto rounded-xl border border-border/40 bg-background/80">
      <table className="w-full table-fixed border-collapse text-left">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="border-b border-border/40 bg-muted/50 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          <tr>{columns.map(column => <th key={column} scope="col" className="break-words px-2 py-2.5">{column}</th>)}</tr>
        </thead>
        <tbody>
          <tr><td colSpan={columns.length} className="min-w-0 p-0">{children}</td></tr>
        </tbody>
      </table>
    </div>
  )
}

function UnavailableBody({ title, description, icon, align = 'center' }: {
  title: string; description: string; icon?: ReactNode; align?: 'center' | 'left'
}) {
  return <div role="status" className={cn('flex min-h-24 flex-col gap-2 px-4 py-4',
    align === 'center' ? 'items-center justify-center text-center' : 'items-start')}>
    {icon}
    <p className="text-sm font-medium text-foreground/80">{title}</p>
    <p className="text-xs text-muted-foreground">{description}</p>
  </div>
}

const PAGE_TABS = {
  knowledge: ['Knowledge entries', 'Documents requiring indexing'],
  templates: ['Master templates', 'Draft templates'],
  explainers: ['Assistants', 'Linked knowledge'],
  meetings: ['Meeting notes', 'Transcripts'],
  activity: ['Activity', 'Audit'],
} as const

const PANEL_COLUMNS = {
  knowledge: ['Knowledge entry', 'Source', 'Status', 'Updated'],
  templates: ['Template', 'Type', 'Version', 'Status'],
  explainers: ['Assistant', 'Knowledge sources', 'Status'],
  meetings: ['Meeting', 'Context', 'Outcomes', 'Date'],
  activity: ['Action', 'Document', 'Actor', 'Timestamp'],
} as const

function DkmSupportingPanel({ panel, mobile, snapshot, observedAt, search, openRepository }: {
  panel: Exclude<Panel, 'repository'>; mobile: boolean
  snapshot: DkmDocumentList | null; observedAt: number; search: string; openRepository: () => void
}) {
  const [tab, setTab] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const pageDocuments = snapshot?.items ?? []
  const docs = (panel === 'versioning' || panel === 'artifacts')
    ? pageDocuments.filter(doc => matchesDkmDocument(doc, search)) : pageDocuments
  const current = docs.find(doc => doc.id === selected)
  const statusCounts = new Map<string, number>()
  for (const doc of docs) {
    const status = humanizeCode(doc.status_code) || 'Unspecified'
    statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1)
  }
  const pageLabel = snapshot ? `Repository page ${snapshot.page} · ${docs.length} validated documents` : 'No repository page loaded in this workspace'
  const links = docs.flatMap(doc => doc.context_links.filter(link => isDkmWorkLink(link.link_type_code)).map(link => ({ doc, link })))
  const hasTabs = panel !== 'overview' && panel !== 'artifacts' && panel !== 'versioning'

  return <div className="flex min-h-0 flex-1 flex-col gap-3">
    <DkmWarning>{DKM_UNAVAILABLE_REASON[panel]}</DkmWarning>
    {(panel === 'overview' || panel === 'versioning' || panel === 'artifacts') && (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/55 bg-background/60 px-3 py-2 text-xs text-muted-foreground">
        <span>{pageLabel}</span><Button type="button" size="sm" variant="outline" onClick={openRepository}>Open Document Repository</Button>
      </div>
    )}
    {hasTabs && <>
      <div aria-label="Panel views" role="group" className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border/50 bg-background/70 p-1.5">
        {PAGE_TABS[panel].map((name, index) => <Button key={name} type="button" size="sm" variant={index === tab ? 'secondary' : 'ghost'}
          aria-pressed={index === tab} onClick={() => setTab(index)}>{name}</Button>)}
      </div>
      {panel === 'knowledge' ? <div className="space-y-3">
          <div className="rounded-xl border border-border/60 bg-background/70 px-4 py-3 text-sm text-muted-foreground">
            {tab === 0 ? 'No knowledge base entries to show while the service is unavailable.'
              : 'Indexing status is unavailable while the Knowledge Base is disconnected.'}
          </div>
          <DkmEmptyTable columns={tab === 0 ? PANEL_COLUMNS.knowledge : ['Document', 'Indexing status', 'Updated']} caption={PAGE_TABS.knowledge[tab]}>
            <UnavailableBody align="left" title={tab === 0 ? 'No knowledge entries found for current filters.' : 'No indexing information available.'}
              description="Results will appear once the Knowledge Base is connected." />
          </DkmEmptyTable>
        </div>
        : panel === 'templates' ? <DkmEmptyTable columns={PANEL_COLUMNS.templates} caption={PAGE_TABS.templates[tab]}>
          <EmptyDropArea compact={mobile} title={tab === 0 ? 'No master templates to display' : 'No draft templates to display'}
            description="Template listing and upload require a connected service." />
        </DkmEmptyTable>
        : panel === 'activity' ? <div className="flex min-h-52 flex-1 items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-border/60 bg-card/85 shadow-lg backdrop-blur-md">
            <UnavailableBody title={tab === 0 ? 'No activity to display' : 'No audit events to display'}
              description="The activity and audit feed is not connected."
              icon={<ClipboardList className="size-7 text-muted-foreground" aria-hidden />} />
          </div>
        </div>
        : panel === 'meetings' ? <div className={cn('grid min-w-0 gap-3', !mobile && 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)]')}>
          <DkmEmptyTable columns={tab === 0 ? PANEL_COLUMNS.meetings : ['Transcript', 'Meeting', 'Date']} caption={PAGE_TABS.meetings[tab]}>
            <UnavailableBody title={tab === 0 ? 'No meeting notes to display' : 'No transcripts to display'}
              description="The meeting notes service is not connected." icon={<StickyNote className="size-6 text-muted-foreground" aria-hidden />} />
          </DkmEmptyTable>
          <div className="rounded-xl border border-border/50 bg-background/70 px-4 py-5">
            <h3 className="text-sm font-semibold">Meeting detail</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {['Summary', 'Decisions', 'Follow-ups', 'References'].map(label =>
                <Badge key={label} variant="outline">{label}</Badge>)}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">Meeting details will appear here after a note is selected.</p>
          </div>
        </div>
        : <DkmEmptyTable columns={tab === 0 ? PANEL_COLUMNS.explainers : ['Knowledge source', 'Assistant', 'Status']} caption={PAGE_TABS.explainers[tab]}>
          <UnavailableBody title={tab === 0 ? 'No assistants to display' : 'No linked knowledge to display'}
            description="Connect the explainer service to manage assistants and their knowledge sources."
            icon={<Bot className="size-6 text-muted-foreground" aria-hidden />} />
        </DkmEmptyTable>}
    </>}
    {panel === 'versioning' && <div className={cn('flex min-h-40 flex-1 gap-3', mobile && 'flex-col')}>
      <div className={cn('flex shrink-0 flex-col overflow-hidden rounded-xl border border-border/40 bg-muted/25', mobile ? 'w-full' : 'w-[300px] max-w-[40%]')}>
        <div className="border-b border-border/40 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Documents on loaded page</div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {docs.length ? docs.map(doc => <Button key={doc.id} type="button" size="sm" variant={selected === doc.id ? 'secondary' : 'ghost'}
            aria-pressed={selected === doc.id} className="w-full justify-start" onClick={() => setSelected(doc.id)}>
            <FileText className="size-4 shrink-0" aria-hidden /><span className="truncate">{doc.title}</span>
          </Button>) : <p className="px-3 py-6 text-center text-xs text-muted-foreground">No loaded documents to display.</p>}
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 rounded-xl border border-border/40 p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><History className="size-4" aria-hidden />Revision timeline</h3>
        {current && <MetadataRows rows={[[ 'Document', current.title ], [ 'Current version', current.current_version_no ], ['Last updated', formatMetadataDate(current.updated_date)]]} />}
        <p className="text-xs text-muted-foreground">Previous revisions and comparisons are unavailable. Current version is repository metadata only.</p>
        <div className="flex flex-wrap gap-2">{current && <Button type="button" size="sm" variant="outline" onClick={() => setDetailsOpen(true)}>View document detail</Button>}
          <Button type="button" size="sm" variant="outline" disabled>Compare revisions</Button><Button type="button" size="sm" variant="outline" disabled>Restore version</Button></div>
      </div>
    </div>}
    {panel === 'artifacts' && <>
      <p className="rounded-xl border border-sky-200/70 bg-sky-50/70 px-3 py-2.5 text-[11px] text-sky-950 dark:border-sky-900 dark:bg-sky-950/35 dark:text-sky-200">
        <strong>Document ↔ work.</strong> Review the project, milestone, and task links available in the loaded repository page.
      </p>
      {links.length ? <div className={cn('grid min-w-0 gap-3', !mobile && 'grid-cols-[minmax(0,1fr)_minmax(0,0.6fr)]')}>
        <div className="min-w-0 overflow-x-auto rounded-xl border border-border/50 bg-background/70">
          <table className="w-full border-collapse text-left text-xs">
            <caption className="sr-only">Work links in authorized document metadata</caption>
            <thead className="border-b bg-muted/45 text-xs text-muted-foreground">
              <tr>{['Document', 'Linked to', 'Link type', 'Updated'].map(name => <th scope="col" key={name} className="p-2">{name}</th>)}</tr>
            </thead>
            <tbody>{links.map(({ doc, link }, index) => <tr key={JSON.stringify([doc.id, index])} className={cn('border-b border-border/50', selected === doc.id && 'bg-primary/5')}>
              <td className="break-words px-2"><button type="button" className="min-h-[44px] py-1.5 text-left font-semibold hover:underline"
                aria-pressed={selected === doc.id} onClick={() => { setDetailsOpen(false); setSelected(doc.id) }}>{doc.title}</button></td>
              <td className="break-words p-2">{link.linked_entity_name || 'Name unavailable'}</td>
              <td className="p-2">{humanizeCode(link.link_type_code)}</td>
              <td className="p-2">{formatMetadataDate(doc.updated_date || doc.created_date)}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="rounded-xl border border-border/50 bg-background/70 p-4">
          <h3 className="text-sm font-semibold">Linked document</h3>
          {current ? <><div className="mt-3"><DocumentProperties doc={current} /></div>
            <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => setDetailsOpen(true)}>Open document detail</Button>
          </> : <p className="mt-3 text-xs text-muted-foreground">Select a work link to inspect its document.</p>}
        </div>
      </div> : <DkmEmptyTable columns={['Document', 'Linked to', 'Link type', 'Updated']} caption="Work links">
        <UnavailableBody title="No work links in this filter" description="Only links from the loaded repository page can be displayed."
          icon={<Link2 className="size-6 text-muted-foreground" aria-hidden />} />
      </DkmEmptyTable>}
    </>}
    {detailsOpen && current && <MetadataDrawer key={current.id} doc={current} observedAt={observedAt}
      initialTab={panel === 'versioning' ? 1 : 0} close={() => setDetailsOpen(false)} />}
    {panel === 'overview' && <div className={cn('grid flex-1 gap-3', mobile ? 'grid-cols-1' : 'grid-cols-2')}>
      <Card className="min-h-24 rounded-xl border-border/40 bg-background/60 p-4">
        <h3 className="text-sm font-semibold">Document status on this page</h3>
        {statusCounts.size ? <div className="mt-3 space-y-2">
          <div className="h-32 w-full min-w-0" aria-hidden>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={[...statusCounts].map(([name, count]) => ({ name, count }))}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis allowDecimals={false} width={24} tick={{ fontSize: 10 }} />
                <Bar dataKey="count" fill="#0284c7" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <dl className="flex flex-wrap gap-1.5 text-xs">{[...statusCounts].map(([status, count]) =>
            <div key={status} className="flex gap-1 rounded-full border border-border px-2 py-1"><dt>{status}</dt><dd className="font-semibold">{count}</dd></div>)}</dl>
        </div> : <p className="mt-2 text-xs text-muted-foreground">No page data available</p>}
      </Card>
      {['Readiness signal across governance dimensions', 'Asset composition by content type',
        'Where knowledge drops off in usage', 'Growth signals over time', 'Underutilized knowledge detection', 'Linked vs not linked by type'].map(title => (
        <Card key={title} className="min-h-20 rounded-xl border-border/40 bg-background/60 p-4">
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="mt-2 text-xs text-muted-foreground">Workspace metric unavailable</p>
        </Card>
      ))}
    </div>}
  </div>
}

function RepositoryState({ icon, title, description }: { icon: ReactNode; title: string; description: string }) {
  return <div className="flex min-h-36 flex-1 flex-col items-center justify-center gap-2 px-6 py-8 text-center">
    <span className="mb-1 rounded-2xl border border-border bg-muted/50 p-3 text-muted-foreground" aria-hidden="true">{icon}</span>
    <div role="status"><h3 className="font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p></div>
  </div>
}

function DocumentProperties({ doc }: { doc: DocumentResponse }) {
  const values = [
    ['Type', humanizeCode(doc.document_type_code)], ['Category', humanizeCode(doc.category_code)],
    ['Status', humanizeCode(doc.status_code)], ['Current version', doc.current_version_no ?? '—'],
    ['Last updated', doc.updated_date || doc.created_date || '—'],
  ]
  return <>
    <h3 className="break-words font-semibold">{doc.title}</h3>
    <p className="mt-2 text-sm text-muted-foreground">{doc.summary || 'No summary has been provided.'}</p>
    <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
      {values.map(([label, value]) => <div className="contents" key={label}><dt className="text-muted-foreground">{label}</dt><dd className="break-words">{value}</dd></div>)}
    </dl>
    <p className="mt-4 text-xs text-muted-foreground">File preview and download are not connected.</p>
  </>
}

const metadataTabs = [
  { label: 'Detail', hint: 'Metadata + context', icon: FileText },
  { label: 'Version', hint: 'Timeline & updates', icon: History },
  { label: 'Activity', hint: 'Recent operations', icon: FileClock },
] as const
const metadataDate = new Intl.DateTimeFormat('en-US', {
  month: '2-digit', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
})

function formatMetadataDate(value?: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? '—' : metadataDate.format(date)
}

function MetadataSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-border dark:bg-muted/25">
    <h3 className="text-sm font-semibold text-foreground">{title}</h3>
    {children}
  </section>
}

function MetadataRows({ rows }: { rows: Array<[string, ReactNode]> }) {
  return <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 text-xs">
    {rows.map(([label, value]) => <div key={label} className="contents">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium text-foreground">{value}</dd>
    </div>)}
  </dl>
}

function MetadataDrawer({ doc, close, initialTab, observedAt, onView, onRequestDelete }: {
  doc: DocumentResponse; close: () => void; initialTab: number; observedAt: number
  onView?: () => void; onRequestDelete?: () => void
}) {
  const mobile = useMobileLayout()
  const ref = useRef<HTMLDivElement>(null)
  const tabRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const [tab, setTab] = useState(initialTab)
  const item = mapDocumentToRepositoryItem({
    ...doc, tags: doc.tags ?? [], context_links: doc.context_links ?? [], access_scope_codes: doc.access_scope_codes ?? [],
  }, '—', observedAt)
  const neutralChip = 'max-w-full break-words rounded-full border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-600 dark:border-border dark:bg-muted dark:text-muted-foreground'
  const [visible, setVisible] = useState(false)
  const closeTimer = useRef<number | undefined>(undefined)
  useWorkspaceDrawerFocus(ref, true)
  useEffect(() => {
    let second = 0
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => { if (closeTimer.current === undefined) setVisible(true) }) })
    return () => {
      cancelAnimationFrame(first)
      cancelAnimationFrame(second)
      window.clearTimeout(closeTimer.current)
    }
  }, [])
  const dismiss = () => {
    if (closeTimer.current !== undefined) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      close()
      return
    }
    setVisible(false)
    closeTimer.current = window.setTimeout(close, 300)
  }
  return createPortal(<div
    ref={ref} role="dialog" aria-label="Document details" aria-describedby={id + '-description'} tabIndex={-1}
    onKeyDown={event => {
      if (event.key === 'Escape' && !event.defaultPrevented) {
        event.preventDefault()
        event.stopPropagation()
        dismiss()
      }
    }}
    className={cn('fixed right-0 top-0 z-[1100] flex max-w-[92vw] flex-col border-l border-border bg-background/95 text-foreground shadow-2xl backdrop-blur-xl outline-none transition-transform duration-300 motion-reduce:transition-none',
      mobile ? 'h-dvh w-[92vw]' : 'h-screen w-[460px]', visible ? 'translate-x-0' : 'translate-x-full')}
  >
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4 backdrop-blur-sm">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-xl font-semibold"><FileText className="size-5 shrink-0 text-primary" aria-hidden />Document Detail</h2>
        <p id={id + '-description'} className="mt-1 text-sm text-muted-foreground">View repository metadata, linked knowledge context, version history, and activity trail.</p>
      </div>
      <Button variant="ghost" size="icon" className={cn('shrink-0', mobile && 'min-h-[44px] min-w-[44px]')} aria-label="Close document details" onClick={dismiss}><X className="size-5" aria-hidden /></Button>
    </header>
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 scrollbar-hide">
      <div className="space-y-2">
        <h3 className="break-words text-lg font-semibold">{doc.title}</h3>
        <p className="break-words text-xs text-muted-foreground">{item.category} · {!item.project || item.project === '—' || item.project === UNIDENTIFIED_PROJECT_LABEL ? 'Unassigned project' : item.project} · Version {item.version} · {item.status}</p>
      </div>
      <div ref={tabRef} role="tablist" aria-label="Document detail sections"
        className="relative grid min-h-[66px] grid-cols-3 gap-1.5 overflow-hidden rounded-2xl border border-slate-300/70 bg-[linear-gradient(145deg,rgba(255,255,255,0.95),rgba(241,246,252,0.88))] p-1.5 shadow-[0_16px_36px_-24px_rgba(15,23,42,0.72)] ring-1 ring-white/55 backdrop-blur-sm dark:border-slate-700/70 dark:bg-[linear-gradient(145deg,rgba(20,27,36,0.96),rgba(29,38,50,0.92))] dark:ring-white/10"
        onKeyDown={event => {
          const index = Number((event.target as HTMLElement | null)?.closest<HTMLElement>('[data-dkm-tab]')?.dataset.dkmTab)
          if (!Number.isInteger(index)) return
          const next = event.key === 'ArrowRight' ? (index + 1) % metadataTabs.length
            : event.key === 'ArrowLeft' ? (index + metadataTabs.length - 1) % metadataTabs.length
              : event.key === 'Home' ? 0 : event.key === 'End' ? metadataTabs.length - 1 : -1
          if (next < 0) return
          event.preventDefault()
          setTab(next)
          tabRef.current?.querySelector<HTMLElement>(`[data-dkm-tab="${next}"]`)?.focus()
        }}>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-[radial-gradient(circle_at_top,rgba(148,163,184,0.25),transparent_65%)]" aria-hidden="true" />
        {metadataTabs.map(({ label, hint, icon: Icon }, index) => <button type="button" role="tab" key={label} id={id + '-tab-' + index}
          aria-selected={tab === index} aria-controls={id + '-panel-' + index} tabIndex={tab === index ? 0 : -1} data-dkm-tab={index}
          className={cn('relative min-h-[54px] min-w-0 rounded-lg border px-2.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            tab === index ? 'border-slate-200 bg-gradient-to-br from-white to-slate-50 text-slate-900 shadow-sm dark:border-slate-500/60 dark:from-slate-700 dark:to-slate-800 dark:text-slate-50'
              : 'border-transparent text-slate-600 hover:bg-white/35 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/35 dark:hover:text-slate-100')}
          onClick={() => setTab(index)}>
          <span className="mb-0.5 flex min-w-0 items-center gap-1"><Icon className="size-3 shrink-0" aria-hidden="true" />
            <span className="truncate text-[10px] font-semibold uppercase tracking-[0.12em]">{label}</span>
          </span>
          <span className="block truncate text-[9px] opacity-75">{hint}</span>
        </button>)}
      </div>
      {metadataTabs.map(({ label }, index) => <div role="tabpanel" key={label} id={id + '-panel-' + index}
        aria-labelledby={id + '-tab-' + index} hidden={index !== tab} tabIndex={index === tab ? 0 : -1}>
        {index === 0 ? <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline" className={cn('rounded-full px-3 py-1 text-[11px] font-medium', statusBadgeClass(item.status))}>{item.status}</Badge>
            <Badge variant="outline" className={neutralChip}>{humanizeCode(doc.document_type_code) || item.type}</Badge>
            {!!doc.access_scope_codes?.length && <Badge variant="outline" className={neutralChip}>{item.accessScope}</Badge>}
          </div>
          <MetadataSection title="Document information">
            <MetadataRows rows={[
              ['Category', item.category],
              ['Linked project', !item.project || item.project === '—' || item.project === UNIDENTIFIED_PROJECT_LABEL ? 'Unassigned project' : item.project],
              ['Linked task', item.linkedTask === '-' ? '—' : item.linkedTask],
              ['Owner', !item.owner || item.owner === 'system' ? '—' : item.owner],
              ['Version', item.version],
            ]} />
          </MetadataSection>
          <MetadataSection title="Related dates">
            <MetadataRows rows={[
              ['Repository updated', formatMetadataDate(doc.updated_date)],
              ['Repository created', formatMetadataDate(doc.created_date)],
            ]} />
          </MetadataSection>
          <section><h3 className="text-sm font-semibold">Summary</h3>
            <p className="mt-2 break-words text-xs leading-6 text-muted-foreground">{doc.summary || 'No summary has been provided.'}</p>
          </section>
          <section><h3 className="text-sm font-semibold">Tags</h3>
            {doc.tags?.length ? <div className="mt-2 flex flex-wrap gap-2">{doc.tags.map((tag, index) => <Badge className={neutralChip} key={index} variant="outline">{tag}</Badge>)}</div>
              : <p className="mt-2 text-xs text-muted-foreground">No tags.</p>}
          </section>
        </div> : index === 1 ? <div className="space-y-3">
          <MetadataSection title="Current version">
            <MetadataRows rows={[[ 'Version', item.version ], ['Updated', formatMetadataDate(doc.updated_date)]]} />
          </MetadataSection>
          <MetadataSection title="Revision timeline">
            <p className="text-xs text-muted-foreground">Version history is unavailable.</p>
            <div className="mt-2 flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled>Compare</Button>
              <Button type="button" size="sm" variant="outline" disabled>Restore</Button></div>
          </MetadataSection>
        </div> : <MetadataSection title="Activity & audit">
          <p className="text-xs text-muted-foreground">The audit feed is unavailable. Repository dates are not an audit trail.</p>
          <MetadataRows rows={[[ 'Created', formatMetadataDate(doc.created_date) ], ['Updated', formatMetadataDate(doc.updated_date)]]} />
        </MetadataSection>}
      </div>)}
    </div>
    <footer className={cn('shrink-0 space-y-2 border-t border-border bg-background/95 px-5 py-4 backdrop-blur-sm',
      mobile && 'pb-[max(1rem,env(safe-area-inset-bottom))]')}>
      {!onView && !onRequestDelete && <p className="text-xs text-muted-foreground">File preview and deletion are not connected.</p>}
      <div className="flex w-full items-stretch gap-3">
        <Button type="button" variant="outline" disabled={!onView} onClick={onView} className={cn('h-10 min-w-0 flex-1 justify-center gap-2 rounded-xl px-2', mobile && 'min-h-[44px] whitespace-normal leading-tight')}><Eye className="size-4 shrink-0" aria-hidden="true" />View Document</Button>
        <Button type="button" variant="destructive" disabled={!onRequestDelete} onClick={onRequestDelete} className={cn('h-10 min-w-0 flex-1 justify-center gap-2 rounded-xl px-2', mobile && 'min-h-[44px] whitespace-normal leading-tight')}><Trash2 className="size-4 shrink-0" aria-hidden="true" />Delete Document</Button>
      </div>
    </footer>
  </div>, document.body)
}
