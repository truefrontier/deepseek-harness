/** Watch computer frame used by the grokbot inspector. */

import { useEffect, useState } from 'react'
import { type GrokbotKey } from './locales.ts'
import css from './WatchComputer.module.css'

/** Visible Watch computer controls. */
export interface WatchComputerProps {
  t: (key: GrokbotKey) => string
  botName: string
}

/**
 * Render the live PNG frame and the Bot's screen caption.
 * @param props - locale and Bot label.
 */
export function WatchComputer(props: WatchComputerProps) {
  const { t, botName } = props
  const [tick, setTick] = useState(0)
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    const timer = setInterval(() => { setTick(value => value + 1) }, 1500)
    return () => { clearInterval(timer) }
  }, [])
  const caption = botName.length > 0
    ? t('inspector.namedScreen').replace('{name}', botName)
    : t('inspector.screen')
  return (
    <div className={css.watch}>
      <div className={css.stage}>
        <img
          className={broken ? `${css.frame} ${css.broken}` : css.frame}
          src={`/grokbot/computer/frame?t=${String(tick)}`}
          alt={t('watch.alt')}
          onLoad={(event) => {
            const image = event.currentTarget
            setBroken(image.naturalWidth <= 2 || image.naturalHeight <= 2)
          }}
          onError={() => { setBroken(true) }}
        />
      </div>
      <p className={css.caption}>{caption}</p>
    </div>
  )
}
