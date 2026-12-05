import { ensureFreshSession, getSession } from '@/auth/authService'
import { requireVitisWorkspace, useVitisWorkspace } from '@/auth/vitisWorkspace'
import type { DocumentResponse } from '@/lib/api/documentKnowledgeApi'

import { readDkmWorkspaceSummary, type DkmDocumentList } from './repositoryControls'

const EXPECTED_BASE = '/api/document-knowledge/v1'
const PAGE_SIZES = new Set([5, 10, 15, 25])

export function vitisDkmReadConfigured() {
  return import.meta.env.VITE_VITIS_DKM_READ_ENABLED === 'true' &&
    import.meta.env.VITE_DOCUMENT_KNOWLEDGE_API_URL === EXPECTED_BASE
}

const validStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(item => typeof item === 'string')

function validDocument(value: unknown, workspaceId: string): value is DocumentResponse {
  if (!value || typeof value !== 'object') return false
  const doc = value as Partial<DocumentResponse>
  return typeof doc.workspace_id === 'string' && doc.workspace_id.toLowerCase() === workspaceId.toLowerCase()
    && typeof doc.id === 'string' && Boolean(doc.id)
    && [doc.title, doc.project_id, doc.status_code, doc.document_type_code, doc.category_code, doc.created_date].every(x => typeof x === 'string')
    && typeof doc.current_version_no === 'number'
    && !!doc.metadata && typeof doc.metadata === 'object' && !Array.isArray(doc.metadata)
    && Number.isSafeInteger(doc.version)
    && (doc.updated_date == null || typeof doc.updated_date === 'string')
    && (doc.summary == null || typeof doc.summary === 'string')
    && (doc.capability_code == null || typeof doc.capability_code === 'string')
    && validStrings(doc.tags) && validStrings(doc.access_scope_codes)
    && Array.isArray(doc.context_links) && doc.context_links.every(link =>
      link && typeof link.link_type_code === 'string' && typeof link.linked_entity_id === 'string'
      && (link.linked_entity_name == null || typeof link.linked_entity_name === 'string'))
}

export async function listVitisWorkspaceDocuments(
  requested: string, page: number, signal?: AbortSignal, pageSize = 10,
): Promise<DkmDocumentList> {
  if (!vitisDkmReadConfigured()) throw new Error('Repository service is not configured.')
  const workspaceId = requireVitisWorkspace(requested)
  const subjectId = useVitisWorkspace.getState().subjectId
  if (!Number.isSafeInteger(page) || page < 1 || !PAGE_SIZES.has(pageSize)) throw new Error('Invalid repository page.')
  const session = await ensureFreshSession()
  if (!session?.token || session.user.id !== subjectId || useVitisWorkspace.getState().workspaceId !== workspaceId ||
    requireVitisWorkspace(workspaceId) !== workspaceId) throw new Error('The active Vitis session or workspace changed.')
  const params = new URLSearchParams({ workspace_id: workspaceId, page: String(page), page_size: String(pageSize) })
  const response = await fetch(`${EXPECTED_BASE}/documents?${params}`, {
    signal, method: 'GET', redirect: 'error', cache: 'no-store', credentials: 'omit',
    headers: { Accept: 'application/json', Authorization: `Bearer ${session.token}` },
  })
  if (getSession()?.user.id !== subjectId || useVitisWorkspace.getState().workspaceId !== workspaceId ||
    requireVitisWorkspace(workspaceId) !== workspaceId) throw new Error('The active workspace changed.')
  if (response.status === 401 || response.status === 403) throw new Error('Workspace repository access could not be verified.')
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Workspace documents could not be loaded.')
  const body: Partial<DkmDocumentList> = (await response.json()) ?? {}
  if (!Array.isArray(body.items) || !Number.isSafeInteger(body.total) || typeof body.total !== 'number' ||
    body.page !== page || body.page_size !== pageSize || body.total < body.items.length || body.items.length > pageSize ||
    !body.items.every(item => validDocument(item, workspaceId))) throw new Error('Invalid workspace repository response.')
  if (getSession()?.user.id !== subjectId || useVitisWorkspace.getState().workspaceId !== workspaceId ||
    requireVitisWorkspace(workspaceId) !== workspaceId) throw new Error('The active workspace changed.')
  return { items: body.items, total: body.total, page, page_size: pageSize, summary: readDkmWorkspaceSummary(body.summary) }
}
