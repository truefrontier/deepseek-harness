/** Colored blob mark used on pins, roster rows, the session header, and profile. */

import type { CSSProperties } from 'react'
import css from './BotMark.module.css'

/** Hash a Bot name into a stable hue. */
export function hueOf(name: string): number {
  let hash = 0
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) | 0
  return Math.abs(hash) % 360
}

/** Inline hue custom property for seats that paint their own fill. */
export function hueStyle(name: string): CSSProperties {
  return { ['--grokbot-avatar-hue']: String(hueOf(name)) } as CSSProperties
}

/** First grapheme used on the collapsed rail. */
export function initial(name: string): string {
  return name.slice(0, 1).toUpperCase() || '?'
}

/** Blob path variants so neighboring pins are not identical silhouettes. */
const BLOBS = [
  'M16.2 4.1c3.9-.5 8.3 1 10.4 4.4 2.3 3.6 1.8 8.5-.8 11.6-2.4 2.9-6.6 4.6-10.6 4.2-4.1-.4-8-2.8-9.5-6.6C3.9 13.6 4.8 8.6 8.1 6.1c2.4-1.9 5.2-2.6 8.1-2z',
  'M15.4 3.6c4.4-.2 8.8 2.2 10.2 6.2 1.4 4 .2 8.8-3.2 11.4-3.4 2.6-8.2 2.6-11.6 0C7.4 18.8 5.6 14 6.6 9.8 7.6 5.6 11.2 3.8 15.4 3.6z',
  'M17.1 3.8c3.6.4 7.4 2.8 8.6 6.4 1.3 3.8.2 8.2-2.8 10.8-3.1 2.7-7.6 3.4-11.2 1.6C7.9 20.8 5.4 16.8 5.6 12.6 5.8 8.2 8.8 4.8 12.8 4c1.5-.3 3-.3 4.3-.2z',
] as const

/**
 * Render a colored blob, optionally on a rounded tile.
 * @param props.name - Bot or profile label (drives hue).
 * @param props.size - square edge in pixels.
 * @param props.tile - colored rounded square behind a white blob.
 */
export function BotMark(props: { name: string; size: number; tile?: boolean }) {
  const index = hueOf(props.name) % BLOBS.length
  const blob = index === 1 ? BLOBS[1] : index === 2 ? BLOBS[2] : BLOBS[0]
  return (
    <span
      className={props.tile === true ? css.tile : css.mark}
      style={{ width: props.size, height: props.size, ...hueStyle(props.name) }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" width={props.tile === true ? props.size * 0.62 : props.size} height={props.tile === true ? props.size * 0.62 : props.size}>
        <path d={blob} />
      </svg>
    </span>
  )
}
