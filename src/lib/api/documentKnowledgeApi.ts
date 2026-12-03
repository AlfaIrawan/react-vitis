export interface DocumentContextLinkResponse {
  id: string
  link_type_code: string
  linked_entity_id: string
  linked_entity_name?: string | null
}

export interface DocumentResponse {
  id: string
  project_id: string
  workspace_id?: string | null
  title: string
  summary?: string | null
  document_type_code: string
  category_code: string
  capability_code?: string | null
  status_code: string
  template_id?: string | null
  folder_id?: string | null
  current_version_no: number
  metadata: Record<string, unknown>
  version: number
  tags: string[]
  access_scope_codes: string[]
  context_links: DocumentContextLinkResponse[]
  created_date: string
  updated_date?: string | null
  /** Present on some payloads (e.g. index snapshot); list endpoints usually omit it. */
  content?: string | null
}

export interface DocumentListResponse {
  items: DocumentResponse[]
  total: number
  page: number
  page_size: number
}
