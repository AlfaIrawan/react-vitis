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
