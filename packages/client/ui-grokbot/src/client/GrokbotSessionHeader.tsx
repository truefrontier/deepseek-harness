/** Session header chrome: Bot blob + name, no DSH tabs or workspace crumbs. */

import { useEffect } from 'react'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { BotMark } from './BotMark.tsx'
import { GroupMark } from './GroupMark.tsx'
import { NS } from './locales.ts'
import { memberBots, pickConversation, type RosterView } from './roster-api.ts'
import css from './GrokbotSessionHeader.module.css'

/** Injected roster snapshot used to title the current session. */
export interface GrokbotSessionHeaderInjected {
  hooks: {
    roster: {
      getSnapshot(): RosterView
      subscribe(listener: () => void): () => void
    }
    selectedBot: {
      getSnapshot(): string
      subscribe(listener: () => void): () => void
    }
  }
}

/** Props the renderer binds for the shadowed session header. */
export type GrokbotSessionHeaderProps =
  PropsRuntime<'conversation.session.header'>
  & PropsLocale<typeof NS>
  & InjectFace<GrokbotSessionHeaderInjected>

/** Publish the current Bot name so the composer can say "Message {name}". */
export function publishBotName(name: string): void {
  if (name.length === 0) delete document.documentElement.dataset.grokbotName
  else document.documentElement.dataset.grokbotName = name
  document.documentElement.dispatchEvent(new Event('grokbot-name'))
}

/**
 * Render the Bot identity strip above the transcript.
 * @param props - session kit, locale, and roster inject.
 */
export function GrokbotSessionHeader(props: GrokbotSessionHeaderProps) {
  const roster = props.useRoster(snapshot => snapshot)
  const selectedId = props.useSelectedBot(id => id)
  const item = pickConversation(roster, props.sessionId, selectedId)
  const name = item?.kind === 'bot' ? item.bot.name : item?.kind === 'group' ? item.group.name : ''
  const memberNames = item?.kind === 'group' ? memberBots(roster, item.group.memberIds).map(bot => bot.name) : []

  useEffect(() => {
    publishBotName(name)
    return () => { publishBotName('') }
  }, [name])

  return (
    <header className={css.header}>
      {name.length > 0 && (
        <>
          {item?.kind === 'group'
            ? <GroupMark names={memberNames} size={32} />
            : <BotMark name={name} size={32} />}
          <span className={css.title}>{name}</span>
        </>
      )}
    </header>
  )
}
