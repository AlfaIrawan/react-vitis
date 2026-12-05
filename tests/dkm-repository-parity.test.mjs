import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildRepositoryMetrics,
  isDkmRecentlyUpdated,
  matchesDkmDocument,
  REPOSITORY_COLUMN_CHOICES,
  REPOSITORY_COLUMN_LIMIT,
  REPOSITORY_DEFAULT_HIDDEN,
  summarizeDkmPageFolders,
  toggleDocumentSelection,
} from '../src/modules/document-knowledge-management/lib/repositoryControls.ts'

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

test('unavailable metrics never become fabricated zero counts', () => {
  assert.deepEqual(buildRepositoryMetrics(null, null).map(metric => metric.value), [null, null, null, null, null, null])
  assert.deepEqual(buildRepositoryMetrics(0, { data: { items: [] }, at }).map(metric => metric.value), [0, null, null, 0, null, 0])
})

test('workspace total stays distinct from page links and recent activity', () => {
  const items = [doc(), doc({ id: 'doc-2', context_links: [{ link_type_code: 'workspace' }], created_date: '2026-11-01T00:00:00Z' })]
  const metrics = buildRepositoryMetrics(42, { data: { items }, at })
  assert.deepEqual(metrics.map(metric => metric.value), [42, null, null, 1, null, 1])
  assert.equal(metrics[0].scope, 'Total')
  assert.equal(metrics[3].scope, 'Page')
  assert.equal(metrics[5].days.reduce((sum, n) => sum + n), 1)
})

test('recent window excludes future, malformed and old timestamps', () => {
  assert.equal(isDkmRecentlyUpdated(doc({ updated_date: '2026-12-06T00:00:00Z' }), at), false)
  assert.equal(isDkmRecentlyUpdated(doc({ updated_date: 'not a date' }), at), false)
  assert.equal(isDkmRecentlyUpdated(doc({ updated_date: '2026-11-01T00:00:00Z' }), at), false)
})
