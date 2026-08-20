/** Stacked member marks that distinguish a group chat from a single Bot. */

import { BotMark } from './BotMark.tsx'
import css from './GroupMark.module.css'

/**
 * Render overlapping Bot blobs in a shared well.
 * One name falls back to a single BotMark; more than three names keep three
 * blobs and a +N count.
 * @param props.names - member names in roster order.
 * @param props.size - square edge in pixels.
 */
export function GroupMark(props: { names: readonly string[]; size: number }) {
  const names = props.names.filter(name => name.trim().length > 0)
  if (names.length <= 1) return <BotMark name={names[0] ?? '?'} size={props.size} />
  const shown = names.slice(0, 3)
  const extra = names.length - shown.length
  const piece = Math.round(props.size * (shown.length === 2 ? 0.7 : 0.55))
  return (
    <span className={css.cluster} style={{ width: props.size, height: props.size }} aria-hidden="true">
      {shown.map((name, index) => (
        <span
          key={`${name}-${String(index)}`}
          className={css.seat}
          data-count={shown.length}
          data-i={index}
        >
          <BotMark name={name} size={piece} />
        </span>
      ))}
      {extra > 0 && (
        <span className={css.extra} style={{ fontSize: Math.max(9, Math.round(props.size * 0.28)) }}>
          {`+${String(extra)}`}
        </span>
      )}
    </span>
  )
}
