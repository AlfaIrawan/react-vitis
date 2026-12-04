import { useEffect, useState } from 'react'
import { Layers3 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ensureFreshSession, getSession } from '@/auth/authService'
import { useVitisWorkspace } from '@/auth/vitisWorkspace'
import { authenticatedResourceFetch } from '@/lib/api/authenticatedResourceFetch'

export function VitisWorkspaceSelector({ variant = 'default', mobile = false, enabled = true, onWorkspaceNameChange }: {
  variant?: 'default' | 'dkm'
  mobile?: boolean
  enabled?: boolean
  onWorkspaceNameChange?: (name: string | null) => void
} = {}) {
  const { workspaceId, workspaceIds, select, setMemberships } = useVitisWorkspace()
  const subject = getSession()?.user.id ?? ''
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(enabled)
  const verifiedWorkspaceIds = useVitisWorkspace(state => state.subjectId === subject ? state.workspaceIds : null)
  const [reload, setReload] = useState(0)
  const [names, setNames] = useState<{ subject: string; byId: Map<string, string> } | null>(null)
  const currentNames = enabled && names?.subject === subject ? names.byId : undefined
  const selectedName = verifiedWorkspaceIds?.includes(workspaceId) ? currentNames?.get(workspaceId) ?? null : null

  useEffect(() => {
    onWorkspaceNameChange?.(selectedName)
  }, [onWorkspaceNameChange, selectedName])
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    const controller = new AbortController()
    const load = async () => {
      setLoading(true); setError(''); setNames(null)
      try {
        const appId = (import.meta.env.VITE_VITIS_AUTHZ_APP_ID as string | undefined)?.trim()
        if (!appId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(appId)) throw new Error('Administrator setup required: configure VITE_VITIS_AUTHZ_APP_ID to the Vitis WAC application UUID.')
        const session = await ensureFreshSession()
        if (!session || session.user.id !== subject) throw new Error('Sign in again to load workspace memberships.')
        const base = ((import.meta.env.VITE_WORKSPACE_ACCESS_CONTROL_API_URL as string | undefined)?.trim() || '/api/workspace-access-control').replace(/\/$/, '')
        const response = await authenticatedResourceFetch(`${base}/v1/apps/${encodeURIComponent(appId)}/subjects/${encodeURIComponent(subject)}/memberships?active_only=true`, { signal: controller.signal })
        if (!response.ok) throw new Error('Workspace access could not be verified. Ask your administrator to check Vitis membership and service configuration.')
        const body = await response.json() as { items?: { app_id: string; subject_id: string; workspace_id: string; status_code: string }[] }
        if (!Array.isArray(body.items)) throw new Error('Invalid workspace membership response.')
        const ids = [...new Set(body.items.filter(item => item.app_id === appId && item.subject_id === subject && item.status_code === 'active').map(item => item.workspace_id).filter(id => typeof id === 'string' && id.trim()))]
        if (cancelled || getSession()?.user.id !== subject) return
        setMemberships(subject, ids)
        if (variant === 'dkm') {
          setLoading(false)
          const workspaceOrgBase = ((import.meta.env.VITE_WORKSPACE_ORG_API_URL as string | undefined)?.trim()
            || '/api/workspace-org').replace(/\/$/, '')
          if (!workspaceOrgBase.startsWith('/') || workspaceOrgBase.startsWith('//')
            || new URL(workspaceOrgBase, window.location.origin).origin !== window.location.origin) return

          const headers = new Headers()
          if (session.token) headers.set('Authorization', `Bearer ${session.token}`)
          const byId = new Map<string, string>()
          let next = 0
          const loadName = async () => {
            while (next < ids.length && !controller.signal.aborted && getSession()?.user.id === subject) {
              const id = ids[next++]
              try {
                const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)])
                const result = await fetch(`${workspaceOrgBase}/v1/workspaces/${encodeURIComponent(id)}`, {
                  credentials: 'same-origin', headers, signal,
                })
                if (!result.ok) continue
                const workspace = await result.json() as { id?: unknown; name?: unknown }
                if (workspace.id === id && typeof workspace.name === 'string' && workspace.name.trim()) {
                  byId.set(id, workspace.name.trim())
                  if (!controller.signal.aborted && getSession()?.user.id === subject) setNames({ subject, byId: new Map(byId) })
                }
              } catch {
                // Names only decorate already verified memberships; leave this option unnamed.
              }
            }
          }
          await Promise.all(Array.from({ length: Math.min(4, ids.length) }, loadName))
        }
      } catch (err) {
        if (!cancelled && getSession()?.user.id === subject) { setMemberships(subject, []); setError(err instanceof Error ? err.message : 'Unable to verify workspace access.') }
      } finally { if (!cancelled) setLoading(false) }
    }
    void load()
    return () => { cancelled = true; controller.abort() }
  }, [subject, reload, setMemberships, enabled, variant])
  if (variant === 'dkm') {
    const available = enabled && !loading && !error && (verifiedWorkspaceIds?.length ?? 0) > 0
    return <div className="min-w-0">
      <label className={cn('inline-flex max-w-full items-center gap-2 rounded-xl border border-border/60 bg-background/80 px-3 shadow-sm',
        mobile ? 'min-h-[44px] w-full' : 'h-8 min-h-8')}>
        <Layers3 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Workspace</span>
        <select className={cn('min-w-0 max-w-[185px] bg-transparent text-xs font-medium disabled:opacity-60', mobile && 'min-h-[44px] w-full max-w-none')}
          aria-label="Workspace" disabled={!available}
          value={available && verifiedWorkspaceIds?.includes(workspaceId) ? workspaceId : ''}
          onChange={event => select(event.target.value)}>
          <option value="">{loading ? 'Loading workspaces…' : available ? 'Select workspace' : 'Workspace unavailable'}</option>
          {available && verifiedWorkspaceIds?.map((id, index) => <option key={id} value={id}>{currentNames?.get(id) ?? `Workspace ${index + 1} (name unavailable)`}</option>)}
        </select>
      </label>
      {enabled && error && <p className={cn('max-w-[210px] truncate text-[10px] text-muted-foreground', mobile ? 'mt-0.5' : 'absolute mt-1 rounded-md border bg-background px-2 py-1 shadow')} role="status" title={error}>
        Workspace access could not be verified.{' '}
        <button type="button" className="text-primary underline" onClick={() => setReload(value => value + 1)}>Retry</button>
      </p>}
    </div>
  }
  return <section className="space-y-2 rounded-lg border border-border bg-card p-3 text-sm">
    <label className="block">Authorized workspace
      <select aria-label="Authorized workspace" className="mt-1 w-full rounded border border-border bg-background px-3 py-2" value={workspaceId} disabled={loading} onChange={event => select(event.target.value)}>
        <option value="">Select an existing workspace</option>
        {workspaceIds.map(id => <option key={id} value={id}>{id}</option>)}
      </select>
    </label>
    {loading ? <p role="status">Verifying workspace memberships…</p> : error ? <p role="alert">{error}</p> : !workspaceIds.length ? <p>No active Vitis workspace memberships. Ask your administrator to grant access to an existing workspace.</p> : <p>Only your active Vitis memberships are listed. Application access does not create workspace membership.</p>}
    <button type="button" disabled={loading} onClick={() => setReload(value => value + 1)} className="text-primary hover:underline">Refresh memberships</button>
  </section>
}
