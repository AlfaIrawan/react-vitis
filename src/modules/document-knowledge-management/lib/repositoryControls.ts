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

type DkmMetric = { value: number | null; days: number[] | null; label: string; scope: string }

/** Never mix page-level measurements with counts or trends for the whole workspace. */
export function buildRepositoryMetrics(total: number | null, snapshot: {
  data: { items: readonly DkmPageDocument[] }
  at: number
} | null): DkmMetric[] {
  const docs = snapshot?.data.items ?? []
  const unavailable = (label: string): DkmMetric => ({ value: null, days: null, label, scope: '—' })
  const measuredPage = (value: number, label: string, days: number[] | null = null): DkmMetric =>
    snapshot ? { value, days, label, scope: 'Page' } : unavailable('Not verified')
  const linked = docs.filter(doc => doc.context_links.some(link => isDkmWorkLink(link.link_type_code)))
  const recent = snapshot ? docs.filter(doc => isDkmRecentlyUpdated(doc, snapshot.at)) : []
  const days = snapshot ? Array.from({ length: 7 }, (_, index) => {
    const end = snapshot.at - (6 - index) * DKM_RECENT_WINDOW_MS / 7
    const start = end - DKM_RECENT_WINDOW_MS / 7
    return recent.filter(doc => {
      const date = Date.parse(doc.updated_date || doc.created_date)
      return date > start && date <= end
    }).length
  }) : null
  return [
    total === null ? unavailable('Not verified') : { value: total, days: total === 0 ? [0, 0, 0, 0, 0, 0, 0] : null, label: 'Selected workspace', scope: 'Total' },
    unavailable('Template service unavailable'),
    unavailable('Knowledge Base unavailable'),
    measuredPage(linked.length, 'Documents linked to work'),
    unavailable('Meeting notes unavailable'),
    measuredPage(recent.length, 'Updated in the last 7 days', days),
  ]
}
