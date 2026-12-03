export interface DocumentFolder {
  id: string
  name: string
  description: string | null
  parent_id: string | null
  owner_id: string
  workspace_id: string | null
  is_system?: boolean
  folder_kind?: string | null
  document_count: number
  children_count: number
  created_date: string
  updated_date: string | null
}
