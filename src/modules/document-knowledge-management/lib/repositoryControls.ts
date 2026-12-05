/** Metadata column choices for the Vitis repository. */
export const REPOSITORY_COLUMN_CHOICES = [
  { key: 'document', label: 'Document' },
  { key: 'type', label: 'Type' },
  { key: 'capability', label: 'Capability' },
  { key: 'linked', label: 'Linked project / task' },
  { key: 'owner', label: 'Owner' },
  { key: 'version', label: 'Version' },
  { key: 'status', label: 'Status' },
  { key: 'kb', label: 'KB progress' },
  { key: 'access', label: 'Access' },
] as const

export type RepositoryColumnChoice = (typeof REPOSITORY_COLUMN_CHOICES)[number]['key']

/** Toggle just the supplied visible document IDs; never select records on another page. */
export function toggleDocumentSelection(current: readonly string[], visible: readonly string[]): string[] {
  const next = new Set(current)
  if (visible.every(id => next.has(id))) visible.forEach(id => next.delete(id))
  else visible.forEach(id => next.add(id))
  return [...next]
}

export const REPOSITORY_DEFAULT_HIDDEN: RepositoryColumnChoice[] = ['linked', 'access']
export const REPOSITORY_COLUMN_LIMIT = 7

export interface DkmPageDocument {
  id: string
  title: string
  folder_id?: string | null
  capability_code?: string | null
  document_type_code: string
  category_code: string
  status_code: string
  created_date: string
  updated_date?: string | null
  summary?: string | null
  tags: readonly string[]
  metadata: Record<string, unknown>
  context_links: readonly { link_type_code: string; linked_entity_name?: string | null }[]
}

export const DKM_RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

export function isDkmRecentlyUpdated(doc: DkmPageDocument, observedAt: number) {
  const date = Date.parse(doc.updated_date || doc.created_date)
  return date > observedAt - DKM_RECENT_WINDOW_MS && date <= observedAt
}

export function isDkmWorkLink(code: string) {
  return /^(project|milestone|task|work[-_]item)$/i.test(code)
}

export function matchesDkmDocument(doc: DkmPageDocument, query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return true
  const fields = [
    doc.title, doc.summary, doc.document_type_code, doc.category_code, doc.status_code,
    doc.capability_code, doc.metadata.original_file_name, doc.metadata.owner_name, ...doc.tags,
    ...doc.context_links.map(link => link.linked_entity_name),
  ].filter((value): value is string => typeof value === 'string')
    .map(value => value.toLowerCase().replace(/[_-]/g, ' '))
  return terms.every(term => fields.some(field => field.includes(term.replace(/[_-]/g, ' '))))
}

/** Project only the already authorized document page. Do not enumerate folders or use their IDs as labels. */
export function summarizeDkmPageFolders(documents: readonly DkmPageDocument[]) {
  const folders = new Map<string, { label: string; count: number }>()
  for (const doc of documents) {
    if (typeof doc.folder_id !== 'string' || !doc.folder_id.trim()) continue
    const existing = folders.get(doc.folder_id)
    if (existing) existing.count += 1
    else folders.set(doc.folder_id, { label: `Folder ${folders.size + 1}`, count: 1 })
  }
  return folders
}

export const DKM_GROUP_OPTIONS = [
  { key: 'type', label: 'Type' },
  { key: 'capability', label: 'Capability' },
  { key: 'status', label: 'Status' },
  { key: 'folder', label: 'Folder' },
] as const

export type DkmGroupMode = (typeof DKM_GROUP_OPTIONS)[number]['key']

export function groupDkmRows<T>(rows: readonly T[], labelFor: (row: T) => string) {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const label = labelFor(row)
    const group = groups.get(label)
    if (group) group.push(row)
    else groups.set(label, [row])
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
}

const SUMMARY_FIELDS = [
  'active_templates', 'knowledge_assets', 'linked_artifacts', 'meeting_notes', 'recently_updated', 'library_health',
] as const

export type DkmWorkspaceSummary = Partial<Record<(typeof SUMMARY_FIELDS)[number], number>> & {
  recent_daily_counts?: number[]
}

function count(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

/** Accept optional aggregates from the authorized workspace response, including measured zeros. */
export function readDkmWorkspaceSummary(input: unknown): DkmWorkspaceSummary | undefined {
  if (!input || typeof input !== 'object') return undefined
  const raw = input as Record<string, unknown>
  const summary: DkmWorkspaceSummary = {}
  for (const field of SUMMARY_FIELDS) {
    const value = count(raw[field])
    if (value !== undefined && (field !== 'library_health' || value <= 100)) summary[field] = value
  }
  const days = raw.recent_daily_counts
  if (summary.recently_updated !== undefined && Array.isArray(days) && days.length === 7 &&
      days.every(value => count(value) !== undefined) &&
      days.reduce((sum, value) => sum + value, 0) === summary.recently_updated) {
    summary.recent_daily_counts = days
  }
  return summary
}

export function readDkmKbProgress(input: unknown) {
  if (!input || typeof input !== 'object') return undefined
  const { progress, status } = input as Record<string, unknown>
  if (typeof progress !== 'number' || !Number.isFinite(progress) || progress < 0 || progress > 100 ||
      typeof status !== 'string' || !status.trim()) return undefined
  return { progress, status: status.trim() }
}

export type DkmDocumentList = import('@/lib/api/documentKnowledgeApi').DocumentListResponse & {
  summary?: DkmWorkspaceSummary
}

type DkmMetric = { value: number | null; days: number[] | null; label: string }

export function buildRepositoryMetrics(data: Pick<DkmDocumentList, 'total' | 'summary'> | null): DkmMetric[] {
  const summary = data?.summary
  return [
    { value: data?.total ?? null, days: null, label: 'Selected workspace' },
    { value: summary?.active_templates ?? null, days: null, label: 'Active in this workspace' },
    { value: summary?.knowledge_assets ?? null, days: null, label: 'From knowledge base service' },
    { value: summary?.linked_artifacts ?? null, days: null, label: 'Documents linked to work' },
    { value: summary?.meeting_notes ?? null, days: null, label: 'Notes in this workspace' },
    { value: summary?.recently_updated ?? null, days: summary?.recent_daily_counts ?? null, label: 'Updated in the last 7 days' },
  ]
}
