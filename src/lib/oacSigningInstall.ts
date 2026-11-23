/**
 * AWS Dev only: wrap window.fetch once so same-origin POST/PUT/PATCH to an OAC-signed prefix
 * (VITE_OAC_SIGNED_PATH_PREFIXES, e.g. /api) carry x-amz-content-sha256. No-op when the env var is
 * empty, so every other environment behaves exactly as before. Imported first in main.tsx.
 */
import { oacContentSha256, parseOacSignedPathPrefixes } from './oacSigning'

const PREFIXES = parseOacSignedPathPrefixes(import.meta.env.VITE_OAC_SIGNED_PATH_PREFIXES as string | undefined)

if (typeof window !== 'undefined' && PREFIXES.length > 0 && !(window as unknown as { __oacFetch?: boolean }).__oacFetch) {
  ;(window as unknown as { __oacFetch?: boolean }).__oacFetch = true
  const nativeFetch = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      if (input instanceof Request) {
        const method = (init?.method ?? input.method).toUpperCase()
        if (['POST', 'PUT', 'PATCH'].includes(method) && init?.body === undefined) {
          const buf = await input.clone().arrayBuffer()
          const digest = await oacContentSha256(input.url, { method, body: buf }, PREFIXES)
          if (digest) {
            const headers = new Headers(input.headers)
            if (!headers.has('x-amz-content-sha256')) headers.set('x-amz-content-sha256', digest)
            return nativeFetch(new Request(input, { headers }), init)
          }
        }
        return nativeFetch(input, init)
      }
      const digest = await oacContentSha256(input, init, PREFIXES)
      if (digest) {
        const headers = new Headers(init?.headers)
        if (!headers.has('x-amz-content-sha256')) headers.set('x-amz-content-sha256', digest)
        return nativeFetch(input, { ...(init ?? {}), headers })
      }
    } catch {
      // fall through to the unsigned request
    }
    return nativeFetch(input, init)
  }
}
