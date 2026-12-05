import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildRepositoryMetrics,
  DKM_GROUP_OPTIONS,
  groupDkmRows,
  readDkmWorkspaceSummary,
  readDkmKbProgress,
  isDkmRecentlyUpdated,
  matchesDkmDocument,
  REPOSITORY_COLUMN_CHOICES,
  REPOSITORY_COLUMN_LIMIT,
  REPOSITORY_DEFAULT_HIDDEN,
  summarizeDkmPageFolders,
  toggleDocumentSelection,
} from '../src/modules/document-knowledge-management/lib/repositoryControls.ts'

import { mapDocumentToRepositoryItem } from '../src/modules/document-knowledge-management/lib/documentRepositoryPresentation.ts'

const at = Date.parse('2026-12-05T03:00:00Z')
const doc = (override = {}) => ({
  id: 'doc-1', title: 'Control matrix', folder_id: null, document_type_code: 'policy',
  category_code: 'risk_register', status_code: 'published', created_date: '2026-12-04T08:00:00Z',
  summary: null, metadata: { owner_name: 'QA Owner' }, tags: ['W16'],
  context_links: [{ link_type_code: 'project', linked_entity_name: 'QA Alpha' }],
  ...override,
})

test('seven reference columns are visible by default', () => {
  const keys = REPOSITORY_COLUMN_CHOICES.map(column => column.key).filter(key => !REPOSITORY_DEFAULT_HIDDEN.includes(key))
  assert.deepEqual(keys, ['document', 'type', 'capability', 'owner', 'version', 'status', 'kb'])
  assert.equal(keys.length, REPOSITORY_COLUMN_LIMIT)
})

test('local search uses human labels, tags, owner and context, never raw folder IDs', () => {
  const row = doc({ folder_id: 'private-folder-id' })
  assert.equal(matchesDkmDocument(row, 'RISK register OWNER Alpha W16'), true)
  assert.equal(matchesDkmDocument(row, '   '), true)
  assert.equal(matchesDkmDocument(row, 'private-folder-id'), false)
  assert.equal(matchesDkmDocument(row, 'matrix missing'), false)
})

test('folder cards summarize only current-page links without exposing IDs as labels', () => {
  const folders = summarizeDkmPageFolders([
    doc({ folder_id: 'hidden-a' }), doc({ id: 'doc-2', folder_id: 'hidden-a' }),
    doc({ id: 'doc-3', folder_id: 'hidden-b' }), doc({ id: 'doc-4', folder_id: '   ' }),
  ])
  assert.deepEqual([...folders.values()], [{ label: 'Folder 1', count: 2 }, { label: 'Folder 2', count: 1 }])
})

test('selection only toggles the visible set', () => {
  assert.deepEqual(toggleDocumentSelection(['off-page', 'a'], ['a', 'b']), ['off-page', 'a', 'b'])
  assert.deepEqual(toggleDocumentSelection(['off-page', 'a', 'b'], ['a', 'b']), ['off-page'])
})

test('missing workspace metrics stay unavailable, including recently updated', () => {
  assert.deepEqual(buildRepositoryMetrics(null).map(metric => metric.value), [null, null, null, null, null, null])
  assert.deepEqual(buildRepositoryMetrics({ total: 23 }).map(metric => metric.value), [23, null, null, null, null, null])
})

test('workspace aggregates supply KPI values independently of repository pagination', () => {
  const summary = readDkmWorkspaceSummary({
    active_templates: 0,
    knowledge_assets: 9,
    linked_artifacts: 0,
    meeting_notes: 0,
    recently_updated: 23,
    recent_daily_counts: [0, 3, 2, 7, 0, 1, 10],
    library_health: 75,
  })
  const metrics = buildRepositoryMetrics({ total: 23, summary })
  assert.deepEqual(metrics.map(metric => metric.value), [23, 0, 9, 0, 0, 23])
  assert.equal(summary.library_health, 75)
  assert.deepEqual(metrics[5].days, [0, 3, 2, 7, 0, 1, 10])
})

test('invalid aggregate fields and inconsistent trend data remain unavailable', () => {
  const summary = readDkmWorkspaceSummary({
    active_templates: -1, knowledge_assets: '9', meeting_notes: 0.4, recently_updated: 23,
    recent_daily_counts: [0, 0, 0, 0, 0, 0, 10], library_health: 130,
  })
  assert.deepEqual(summary, { recently_updated: 23 })
  assert.equal(buildRepositoryMetrics({ total: 23, summary })[5].days, null)
  assert.equal(readDkmWorkspaceSummary(null), undefined)
  assert.deepEqual(readDkmWorkspaceSummary({ library_health: 0 }), { library_health: 0 })
})

test('repository grouping follows Tectona options and sorts labels without reordering rows inside each group', () => {
  assert.deepEqual(DKM_GROUP_OPTIONS.map(option => option.label), ['Type', 'Capability', 'Status', 'Folder'])
  const rows = [
    { id: 1, status: 'Draft' }, { id: 2, status: 'Approved' },
    { id: 3, status: 'In Review' }, { id: 4, status: 'Approved' },
  ]
  assert.deepEqual(groupDkmRows(rows, row => row.status).map(([label, group]) =>
    [label, group.map(row => row.id)]), [['Approved', [2, 4]], ['Draft', [1]], ['In Review', [3]]])
  assert.deepEqual(groupDkmRows(rows, () => ''), [['', rows]])
})

test('row type, owner and KB progress use document metadata when present', () => {
  const item = mapDocumentToRepositoryItem(doc({
    access_scope_codes: [],
    metadata: { owner_name: ' system ', original_file_name: 'matrix.pdf', kb_progress: { status: 'Processing', progress: 41 } },
  }), 'QA', at)
  assert.equal(item.type, 'Policy')
  assert.equal(item.fileName, 'matrix.pdf')
  assert.equal(item.owner, 'system')
  assert.deepEqual(item.kbProgress, { status: 'Processing', progress: 41 })
  assert.equal(mapDocumentToRepositoryItem(doc({ metadata: {}, access_scope_codes: [] }), 'QA', at).owner, '—')
  assert.deepEqual(readDkmKbProgress({ status: 'Idle', progress: 0 }), { status: 'Idle', progress: 0 })
  assert.equal(readDkmKbProgress({ status: 'Idle', progress: 101 }), undefined)
  assert.equal(readDkmKbProgress({ progress: 40 }), undefined)
})

test('recent window excludes future, malformed and old timestamps', () => {
  assert.equal(isDkmRecentlyUpdated(doc({ updated_date: '2026-12-06T00:00:00Z' }), at), false)
  assert.equal(isDkmRecentlyUpdated(doc({ updated_date: 'not a date' }), at), false)
  assert.equal(isDkmRecentlyUpdated(doc({ updated_date: '2026-11-01T00:00:00Z' }), at), false)
})
