/** Bot roster occupying `sidebar.workspaces`. */

import { useState } from 'react'
import type { SessionId, SessionListState } from '@deepseek-ai/dsh-client-runtime/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { Menu } from '@deepseek-ai/dsh-client-ui-primitives'
import { BotMark } from './BotMark.tsx'
import { GroupMark } from './GroupMark.tsx'
import { NS } from './locales.ts'
import { memberBots, type BotView, type GroupView, type RosterView } from './roster-api.ts'
import css from './BotRoster.module.css'

/** Injected roster actions and live snapshot. */
export interface BotRosterInjected {
  hooks: {
    roster: {
      getSnapshot(): RosterView
      subscribe(listener: () => void): () => void
    }
  }
  createBot: (name: string) => Promise<void>
  openBot: (bot: BotView) => void
  pinBot: (bot: BotView) => Promise<void>
  hideBot: (bot: BotView) => Promise<void>
  duplicateBot: (id: string) => Promise<void>
  deleteBot: (id: string) => Promise<void>
  createGroup: (name: string, memberIds: string[]) => Promise<void>
  openGroup: (group: GroupView) => void
  deleteGroup: (id: string) => Promise<void>
  openDetails: () => void
}

/** Props the renderer binds for the sidebar region. */
export type BotRosterProps =
  PropsRuntime<'sidebar.workspaces'>
  & PropsLocale<typeof NS>
  & InjectFace<BotRosterInjected>

type Composer = 'none' | 'menu' | 'bot' | 'group'

type ChatRow =
  | { kind: 'bot'; bot: BotView }
  | { kind: 'group'; group: GroupView }

/**
 * Render the Bot list as a search field, pinned tiles, and chat rows.
 * @param props - owner geometry, locale, sessions, and inject face.
 */
export function BotRoster(props: BotRosterProps) {
  const { t, wide } = props
  const roster = props.useRoster(snapshot => snapshot)
  const sessions = props.useSessions(snapshot => snapshot)
  const [query, setQuery] = useState('')
  const [composer, setComposer] = useState<Composer>('none')
  const [name, setName] = useState('')
  const [groupName, setGroupName] = useState('')
  const [memberIds, setMemberIds] = useState<string[]>([])
  const [menuId, setMenuId] = useState<string | undefined>(undefined)
  const current = sessions.current
  const visible = roster.bots.filter(bot => !bot.hidden)
  const pinned = visible.filter(bot => bot.pinned).slice(0, 3)
  const needle = query.trim().toLowerCase()
  const listedBots = roster.bots.filter(bot => matches(bot.name, bot.job, bot.title, needle))
  const listedGroups = roster.groups.filter(group => !group.hidden && matches(group.name, group.title, '', needle))
  const chats = sortChats([
    ...listedBots.map((bot): ChatRow => ({ kind: 'bot', bot })),
    ...listedGroups.map((group): ChatRow => ({ kind: 'group', group })),
  ], sessions)
  const rail = [
    ...visible.map((bot): ChatRow => ({ kind: 'bot', bot })),
    ...roster.groups.filter(group => !group.hidden).map((group): ChatRow => ({ kind: 'group', group })),
  ]

  if (!wide) {
    return (
      <div className={css.rail}>
        {rail.map((row) => {
          if (row.kind === 'bot') {
            return (
              <button
                key={row.bot.id}
                type="button"
                className={css.initial}
                onClick={() => { props.openBot(row.bot) }}
                aria-label={row.bot.name}
              >
                <BotMark name={row.bot.name} size={28} />
              </button>
            )
          }
          return (
            <button
              key={row.group.id}
              type="button"
              className={css.railItem}
              onClick={() => { props.openGroup(row.group) }}
              aria-label={row.group.name}
            >
              <GroupMark names={memberBots(roster, row.group.memberIds).map(bot => bot.name)} size={28} />
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div className={css.root}>
      <div className={css.toolbar}>
        <label className={css.search}>
          <span className={css.searchIcon} aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
              <circle cx="7" cy="7" r="5.25" stroke="currentColor" strokeWidth="1.5" />
              <path d="M11 11.5L14 14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </span>
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setComposer('none')
            }}
            placeholder={t('roster.search')}
            aria-label={t('roster.search')}
          />
        </label>
        <button
          type="button"
          className={css.add}
          aria-label={t('roster.new')}
          aria-expanded={composer !== 'none'}
          onClick={() => {
            setComposer(current => current === 'none' ? 'menu' : current === 'menu' ? 'none' : 'menu')
          }}
        >
          +
        </button>
      </div>
      {composer === 'menu' && (
        <div className={css.menu}>
          <button type="button" onClick={() => { setComposer('bot') }}>{t('roster.create')}</button>
          <button type="button" onClick={() => { setComposer('group') }}>{t('roster.createGroup')}</button>
        </div>
      )}
      {composer === 'bot' && (
        <form
          className={css.compose}
          onSubmit={(event) => {
            event.preventDefault()
            const next = name.trim()
            if (next.length === 0) return
            void props.createBot(next).then(() => { setName(''); setComposer('none') })
          }}
        >
          <input
            value={name}
            onChange={(event) => { setName(event.target.value) }}
            placeholder={t('roster.name')}
            aria-label={t('roster.name')}
          />
          <button type="submit">{t('roster.create')}</button>
        </form>
      )}
      {composer === 'group' && (
        <form
          className={css.compose}
          onSubmit={(event) => {
            event.preventDefault()
            if (groupName.trim().length === 0 || memberIds.length < 2) return
            void props.createGroup(groupName.trim(), memberIds).then(() => {
              setGroupName('')
              setMemberIds([])
              setComposer('none')
            })
          }}
        >
          <input
            value={groupName}
            onChange={(event) => { setGroupName(event.target.value) }}
            placeholder={t('roster.groupName')}
            aria-label={t('roster.groupName')}
          />
          <fieldset className={css.members} aria-label={t('roster.members')}>
            {visible.map(bot => (
              <label key={bot.id}>
                <input
                  type="checkbox"
                  checked={memberIds.includes(bot.id)}
                  onChange={() => { setMemberIds(currentIds => toggle(currentIds, bot.id)) }}
                />
                <BotMark name={bot.name} size={20} />
                {bot.name}
              </label>
            ))}
          </fieldset>
          <button type="submit">{t('roster.createGroup')}</button>
        </form>
      )}
      {pinned.length > 0 && needle.length === 0 && (
        <div className={css.pins}>
          {pinned.map(bot => (
            <button
              key={bot.id}
              type="button"
              className={css.pin}
              onClick={() => { props.openBot(bot) }}
            >
              <BotMark name={bot.name} size={56} tile />
              <span className={css.pinName}>{bot.name}</span>
            </button>
          ))}
        </div>
      )}
      {chats.length === 0 ? (
        <p className={css.empty}>{needle.length > 0 ? t('roster.noMatches') : t('roster.empty')}</p>
      ) : (
        <ul className={css.list}>
          {chats.map((row) => {
            if (row.kind === 'bot') {
              const bot = row.bot
              return (
                <BotRow
                  key={bot.id}
                  bot={bot}
                  active={bot.sessionId.length > 0 && bot.sessionId === current}
                  hidden={bot.hidden}
                  stamp={formatStamp(sessionStamp(sessions, bot.sessionId), Date.now(), t('roster.yesterday'))}
                  preview={bot.job || (bot.title !== bot.name ? bot.title : '') || bot.description || t('roster.preview')}
                  menuOpen={menuId === bot.id}
                  t={t}
                  onOpen={() => { setMenuId(undefined); props.openBot(bot) }}
                  onMenu={() => { setMenuId(currentId => currentId === bot.id ? undefined : bot.id) }}
                  onMenuClose={() => { setMenuId(undefined) }}
                  onEditProfile={() => {
                    setMenuId(undefined)
                    props.openBot(bot)
                    props.openDetails()
                  }}
                  onPin={() => { void props.pinBot(bot); setMenuId(undefined) }}
                  onHide={() => { void props.hideBot(bot); setMenuId(undefined) }}
                  onDuplicate={() => { void props.duplicateBot(bot.id); setMenuId(undefined) }}
                  onDelete={() => { void props.deleteBot(bot.id); setMenuId(undefined) }}
                />
              )
            }
            const group = row.group
            const members = memberBots(roster, group.memberIds)
            return (
              <GroupRow
                key={group.id}
                group={group}
                names={members.map(bot => bot.name)}
                active={group.sessionId.length > 0 && group.sessionId === current}
                stamp={formatStamp(sessionStamp(sessions, group.sessionId), Date.now(), t('roster.yesterday'))}
                preview={members.map(bot => bot.name).join(', ') || t('roster.groups')}
                menuOpen={menuId === group.id}
                t={t}
                onOpen={() => { setMenuId(undefined); props.openGroup(group) }}
                onMenu={() => { setMenuId(currentId => currentId === group.id ? undefined : group.id) }}
                onMenuClose={() => { setMenuId(undefined) }}
                onDelete={() => { void props.deleteGroup(group.id); setMenuId(undefined) }}
              />
            )
          })}
        </ul>
      )}
    </div>
  )
}

function BotRow(props: {
  bot: BotView
  active: boolean
  hidden: boolean
  stamp: string
  preview: string
  menuOpen: boolean
  t: BotRosterProps['t']
  onOpen: () => void
  onMenu: () => void
  onMenuClose: () => void
  onEditProfile: () => void
  onPin: () => void
  onHide: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const { bot, t } = props
  return (
    <li className={classNames(css.row, props.active ? css.active : '', props.hidden ? css.hidden : '')}>
      <button type="button" className={css.rowMain} onClick={props.onOpen} aria-label={bot.name}>
        <BotMark name={bot.name} size={40} />
        <span className={css.meta}>
          <span className={css.headline}>
            <span className={css.rowTitle}>{bot.name}</span>
            {props.stamp.length > 0 && <span className={css.stamp}>{props.stamp}</span>}
          </span>
          <span className={css.preview}>{props.preview}</span>
        </span>
      </button>
      <Menu
        open={props.menuOpen}
        onClose={props.onMenuClose}
        align="end"
        portal
        items={[
          { id: 'profile', label: t('roster.editProfile') },
          { id: 'pin', label: bot.pinned ? t('roster.unpin') : t('roster.pin') },
          { id: 'hide', label: bot.hidden ? t('roster.show') : t('roster.hide') },
          { id: 'duplicate', label: t('roster.duplicate') },
          { id: 'delete', label: t('roster.delete'), danger: true },
        ]}
        onSelect={(id) => {
          if (id === 'profile') props.onEditProfile()
          else if (id === 'pin') props.onPin()
          else if (id === 'hide') props.onHide()
          else if (id === 'duplicate') props.onDuplicate()
          else props.onDelete()
        }}
        anchor={(
          <button
            type="button"
            className={css.more}
            aria-label={t('roster.more')}
            aria-expanded={props.menuOpen}
            onClick={(event) => { event.stopPropagation(); props.onMenu() }}
          >
            ⋯
          </button>
        )}
      />
    </li>
  )
}

function GroupRow(props: {
  group: GroupView
  names: readonly string[]
  active: boolean
  stamp: string
  preview: string
  menuOpen: boolean
  t: BotRosterProps['t']
  onOpen: () => void
  onMenu: () => void
  onMenuClose: () => void
  onDelete: () => void
}) {
  const { group, t } = props
  return (
    <li className={classNames(css.row, props.active ? css.active : '')}>
      <button type="button" className={css.rowMain} onClick={props.onOpen} aria-label={group.name}>
        <GroupMark names={props.names} size={40} />
        <span className={css.meta}>
          <span className={css.headline}>
            <span className={css.rowTitle}>{group.name}</span>
            {props.stamp.length > 0 && <span className={css.stamp}>{props.stamp}</span>}
          </span>
          <span className={css.preview}>{props.preview}</span>
        </span>
      </button>
      <Menu
        open={props.menuOpen}
        onClose={props.onMenuClose}
        align="end"
        portal
        items={[{ id: 'delete', label: t('roster.delete'), danger: true }]}
        onSelect={() => { props.onDelete() }}
        anchor={(
          <button
            type="button"
            className={css.more}
            aria-label={t('roster.groupActions')}
            aria-expanded={props.menuOpen}
            onClick={(event) => { event.stopPropagation(); props.onMenu() }}
          >
            ⋯
          </button>
        )}
      />
    </li>
  )
}

function matches(name: string, job: string, title: string, needle: string): boolean {
  if (needle.length === 0) return true
  return name.toLowerCase().includes(needle)
    || job.toLowerCase().includes(needle)
    || title.toLowerCase().includes(needle)
}

function toggle(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]
}

function sessionStamp(sessions: SessionListState, sessionId: string): number {
  if (sessionId.length === 0) return 0
  return sessions.byId[sessionId as SessionId]?.updatedAt ?? 0
}

function sortChats(rows: ChatRow[], sessions: SessionListState): ChatRow[] {
  return [...rows].sort((left, right) => chatStamp(right, sessions) - chatStamp(left, sessions))
}

function chatStamp(row: ChatRow, sessions: SessionListState): number {
  return sessionStamp(sessions, row.kind === 'bot' ? row.bot.sessionId : row.group.sessionId)
}

function classNames(...parts: Array<string | undefined>): string {
  return parts.filter((item): item is string => item !== undefined && item.length > 0).join(' ')
}

function formatStamp(updatedAt: number, now: number, yesterday: string): string {
  if (updatedAt <= 0) return ''
  const date = new Date(updatedAt)
  const today = new Date(now)
  if (date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate()) {
    return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  }
  const prior = new Date(now - 86_400_000)
  if (date.getFullYear() === prior.getFullYear() && date.getMonth() === prior.getMonth() && date.getDate() === prior.getDate()) {
    return yesterday
  }
  if (updatedAt >= now - 6 * 86_400_000) return date.toLocaleDateString(undefined, { weekday: 'long' })
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
