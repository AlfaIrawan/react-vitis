import type { CSSProperties } from 'react'
/** Request explorer's static bottom fade. Apply only to a table scroll viewport, with pb-6 clearance. */
export const tableScrollFadeStyle:CSSProperties={maskImage:'linear-gradient(to bottom, black 0%, black calc(100% - 24px), transparent 100%)'}
export const tableScrollFadeClassName='pb-6'
