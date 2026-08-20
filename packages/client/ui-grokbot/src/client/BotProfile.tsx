/** Agent settings form for one Bot: name, title, job, description. */

import { useState } from 'react'
import type { GrokbotKey } from './locales.ts'
import type { BotProfileFields, BotView } from './roster-api.ts'
import css from './BotProfile.module.css'

/** Props for the per-Bot identity editor. */
export interface BotProfileProps {
  /** Bot whose identity fields seed the form. Remount on `bot.id` change. */
  bot: BotView
  /** Locale lookup. */
  t: (key: GrokbotKey) => string
  /** Persist the four identity fields. */
  onSave: (id: string, patch: BotProfileFields) => Promise<void>
}

/**
 * Render name, title, job, and description for one Bot.
 * @param props - Bot snapshot, locale, and save handler.
 */
export function BotProfile(props: BotProfileProps) {
  const { bot, t } = props
  const [name, setName] = useState(bot.name)
  const [title, setTitle] = useState(bot.title)
  const [job, setJob] = useState(bot.job)
  const [description, setDescription] = useState(bot.description)
  const trimmed = name.trim()

  return (
    <section className={css.root} aria-labelledby="grokbot-agent-settings">
      <h2 id="grokbot-agent-settings" className={css.heading}>{t('profile.heading')}</h2>
      <form
        className={css.form}
        onSubmit={(event) => {
          event.preventDefault()
          if (trimmed.length === 0) return
          void props.onSave(bot.id, { name: trimmed, title, job, description })
        }}
      >
        <label>
          {t('profile.name')}
          <input
            value={name}
            onChange={(event) => { setName(event.target.value) }}
            aria-label={t('profile.name')}
          />
        </label>
        <label>
          {t('profile.title')}
          <input
            value={title}
            onChange={(event) => { setTitle(event.target.value) }}
            aria-label={t('profile.title')}
          />
        </label>
        <label>
          {t('profile.job')}
          <input
            value={job}
            onChange={(event) => { setJob(event.target.value) }}
            aria-label={t('profile.job')}
          />
        </label>
        <label>
          {t('profile.description')}
          <textarea
            value={description}
            onChange={(event) => { setDescription(event.target.value) }}
            aria-label={t('profile.description')}
            rows={5}
          />
        </label>
        <button type="submit" disabled={trimmed.length === 0}>{t('profile.save')}</button>
      </form>
    </section>
  )
}
