/** Idle details column: Agent settings, Watch computer, and Bot-owned routines. */

import { useEffect, useState } from 'react'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { BotProfile } from './BotProfile.tsx'
import { NS } from './locales.ts'
import { pickConversation, type BotProfileFields, type RosterView, type RoutineView } from './roster-api.ts'
import { WatchComputer } from './WatchComputer.tsx'
import css from './BotInspector.module.css'

/** Injected inspector actions and live snapshots. */
export interface BotInspectorInjected {
  hooks: {
    roster: {
      getSnapshot(): RosterView
      subscribe(listener: () => void): () => void
    }
    routines: {
      getSnapshot(): RoutineView[]
      subscribe(listener: () => void): () => void
    }
    takeover: {
      getSnapshot(): boolean
      subscribe(listener: () => void): () => void
    }
    selectedBot: {
      getSnapshot(): string
      subscribe(listener: () => void): () => void
    }
  }
  setTakeover: (active: boolean) => Promise<void>
  addRoutine: (botId: string, title: string, prompt: string) => Promise<void>
  runRoutine: (id: string) => Promise<void>
  deleteRoutine: (id: string) => Promise<void>
  recover: () => Promise<void>
  reset: () => Promise<void>
  updateBot: (id: string, patch: BotProfileFields) => Promise<void>
  openDetails: () => void
  closeDetails: () => void
}

/** Props the renderer binds for the idle details seat. */
export type BotInspectorProps =
  PropsRuntime<'conversation.details.idle'>
  & PropsLocale<typeof NS>
  & InjectFace<BotInspectorInjected>

/**
 * Render Agent settings, the shared computer preview, and the current Bot's routines.
 * @param props - session kit, locale, and inject face.
 */
export function BotInspector(props: BotInspectorProps) {
  const { t, sessionId } = props
  const roster = props.useRoster(snapshot => snapshot)
  const routines = props.useRoutines(snapshot => snapshot)
  const takeover = props.useTakeover(snapshot => snapshot)
  const selectedId = props.useSelectedBot(id => id)
  const [title, setTitle] = useState('Check in')
  const [prompt, setPrompt] = useState('Follow up on open work.')
  const [creating, setCreating] = useState(false)
  const [menu, setMenu] = useState(false)
  const item = pickConversation(roster, sessionId, selectedId)
  const bot = item?.kind === 'bot' ? item.bot : undefined
  const group = item?.kind === 'group' ? item.group : undefined
  const botRoutines = bot === undefined ? [] : routines.filter(routine => routine.botId === bot.id)
  const idle = bot === undefined || (botRoutines.length === 0 && !creating)

  useEffect(() => { props.openDetails() }, [props.openDetails, sessionId])

  return (
    <div className={css.root}>
      <div className={css.header}>
        <button type="button" className={css.icon} aria-label={t('computer.menu')} onClick={() => { setMenu(open => !open) }}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="8" cy="8" r="2.1" stroke="currentColor" strokeWidth="1.4" />
            <path d="M8 2.2v1.4M8 12.4v1.4M2.2 8h1.4M12.4 8h1.4M3.9 3.9l1 1M11.1 11.1l1 1M3.9 12.1l1-1M11.1 4.9l1-1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </button>
        <button type="button" className={css.icon} aria-label={t('watch.hide')} onClick={() => { props.closeDetails() }}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="2.5" y="3.5" width="11" height="9" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
            <path d="M6.5 3.5v9M9.5 3.5v9" stroke="currentColor" strokeWidth="1.4" />
          </svg>
        </button>
      </div>
      {menu && (
        <div className={css.menu}>
          <button type="button" onClick={() => { void props.setTakeover(!takeover); setMenu(false) }}>
            {takeover ? t('watch.resume') : t('watch.takeover')}
          </button>
          <button type="button" onClick={() => { void props.recover(); setMenu(false) }}>{t('computer.recover')}</button>
          <button type="button" onClick={() => { void props.reset(); setMenu(false) }}>{t('computer.reset')}</button>
        </div>
      )}
      {bot !== undefined && (
        <BotProfile key={bot.id} bot={bot} t={t} onSave={props.updateBot} />
      )}
      <WatchComputer t={t} botName={bot?.name ?? group?.name ?? ''} />
      {group === undefined && (
        <section className={css.routines}>
          <h2 className={css.title}>{t('routines.title')}</h2>
          {idle || bot === undefined ? (
            <>
              <p className={css.empty}>{t('routines.empty')}</p>
              {bot !== undefined && (
                <button type="button" className={css.create} onClick={() => { setCreating(true) }}>
                  {t('routines.create')}
                </button>
              )}
            </>
          ) : (
            <>
              <form
                className={css.form}
                onSubmit={(event) => {
                  event.preventDefault()
                  void props.addRoutine(bot.id, title, prompt).then(() => { setCreating(false) })
                }}
              >
                <input value={title} onChange={(event) => { setTitle(event.target.value) }} aria-label={t('routines.title')} />
                <input value={prompt} onChange={(event) => { setPrompt(event.target.value) }} aria-label={t('routines.prompt')} />
                <button type="submit">{t('routines.add')}</button>
              </form>
              <ul className={css.list}>
                {botRoutines.map(routine => (
                  <li key={routine.id}>
                    <span>{routine.title}</span>
                    <button type="button" onClick={() => { void props.runRoutine(routine.id) }}>{t('routines.run')}</button>
                    <button type="button" onClick={() => { void props.deleteRoutine(routine.id) }}>{t('routines.delete')}</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
    </div>
  )
}
