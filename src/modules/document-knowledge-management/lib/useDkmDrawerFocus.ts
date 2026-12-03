import { useEffect, type RefObject } from 'react'

const TAB_STOP = 'a[href], button, input, select, textarea, [tabindex]'

export function useWorkspaceDrawerFocus(
  drawerRef: RefObject<HTMLDivElement | null>,
  open: boolean,
  modal = false,
) {
  useEffect(() => {
    const drawer = drawerRef.current
    if (!open || !drawer) return

    const doc = drawer.ownerDocument
    const opener = doc.activeElement
    drawer.focus({ preventScroll: true })

    const trapTab = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || event.defaultPrevented) return
      const stops = Array.from(drawer.querySelectorAll<HTMLElement>(TAB_STOP)).filter(
        (element) =>
          element.tabIndex >= 0 &&
          !element.matches(':disabled') &&
          element.getClientRects().length > 0 &&
          !element.closest('[inert], [aria-hidden="true"]'),
      )
      const first = stops[0]
      const last = stops.at(-1)
      const focused = doc.activeElement
      const wrapBackward = event.shiftKey && (focused === first || focused === drawer)
      if (!first || focused === drawer || wrapBackward || (!event.shiftKey && focused === last)) {
        event.preventDefault()
        const next = wrapBackward ? last : first
        next?.focus()
      }
    }

    if (modal) drawer.addEventListener('keydown', trapTab)
    return () => {
      if (modal) drawer.removeEventListener('keydown', trapTab)
      const focused = doc.activeElement
      if (opener instanceof HTMLElement && opener.isConnected && (drawer.contains(focused) || focused === doc.body)) {
        opener.focus({ preventScroll: true })
      }
    }
  }, [drawerRef, modal, open])
}
