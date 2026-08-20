/** Settings → Plugins cards for grokbot namespaces. */

import { useState } from 'react'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { SettingsScopeSnapshot } from '@deepseek-ai/dsh-client-runtime/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings-plugins/client'
import { NS } from './locales.ts'
import css from './SettingsCards.module.css'

/** Auto Review wire section. */
export interface AutoReviewView {
  rules: { id: string; tool: string; action: 'require' | 'always-allow' }[]
  localToolPermission: 'never' | 'ask' | 'always'
}

/** MCP wire section. */
export interface McpView {
  servers: { serverName: string; transport: 'stdio' | 'streamable-http'; command: string; url: string }[]
}

/** Injected Auto Review card. */
export interface AutoReviewInjected {
  hooks: { autoReview: { getSnapshot(): SettingsScopeSnapshot<AutoReviewView>; subscribe(listener: () => void): () => void } }
  setLocalPermission: (value: AutoReviewView['localToolPermission']) => Promise<void>
  addRule: (tool: string, action: AutoReviewView['rules'][number]['action']) => Promise<void>
  removeRule: (id: string) => Promise<void>
}

/** Injected MCP card. */
export interface McpInjected {
  hooks: { mcp: { getSnapshot(): SettingsScopeSnapshot<McpView>; subscribe(listener: () => void): () => void } }
  addStdio: (serverName: string, command: string) => Promise<void>
  addHttp: (serverName: string, url: string) => Promise<void>
  removeServer: (serverName: string) => Promise<void>
}

/** Injected computer card. */
export interface ComputerInjected {
  recover: () => Promise<void>
  reset: () => Promise<void>
}

/** Auto Review card props. */
export type AutoReviewCardProps =
  PropsRuntime<'settings.plugin.item'>
  & PropsLocale<typeof NS>
  & InjectFace<AutoReviewInjected>

/** MCP card props. */
export type McpCardProps =
  PropsRuntime<'settings.plugin.item'>
  & PropsLocale<typeof NS>
  & InjectFace<McpInjected>

/** Computer card props. */
export type ComputerCardProps =
  PropsRuntime<'settings.plugin.item'>
  & PropsLocale<typeof NS>
  & InjectFace<ComputerInjected>

/**
 * Render Auto Review settings.
 * @param props - locale and inject face.
 */
export function AutoReviewCard(props: AutoReviewCardProps) {
  const { t } = props
  const snapshot = props.useAutoReview(value => value)
  const [tool, setTool] = useState('bash')
  if (snapshot.status === 'loading') return <p className={css.card}>{t('card.loading')}</p>
  if (snapshot.status !== 'ready' || snapshot.value === undefined) {
    return <p className={css.card}>{t('card.unavailable')}</p>
  }
  const value = snapshot.value
  return (
    <section className={css.card}>
      <h3>{t('review.title')}</h3>
      <label className={css.row}>
        {t('review.local')}
        <select
          aria-label={t('review.local')}
          value={value.localToolPermission}
          disabled={!snapshot.writable}
          onChange={(event) => {
            void props.setLocalPermission(event.target.value as AutoReviewView['localToolPermission'])
          }}
        >
          <option value="never">{t('review.never')}</option>
          <option value="ask">{t('review.ask')}</option>
          <option value="always">{t('review.always')}</option>
        </select>
      </label>
      <ul>
        {value.rules.map(rule => (
          <li key={rule.id} className={css.row}>
            <span>{rule.tool} · {rule.action === 'require' ? t('review.require') : t('review.allow')}</span>
            <button type="button" onClick={() => { void props.removeRule(rule.id) }}>{t('review.remove')}</button>
          </li>
        ))}
      </ul>
      <form
        className={css.row}
        onSubmit={(event) => {
          event.preventDefault()
          void props.addRule(tool, 'require')
        }}
      >
        <input
          value={tool}
          onChange={(event) => { setTool(event.target.value) }}
          aria-label={t('review.tool')}
        />
        <button type="submit">{t('review.require')}</button>
        <button type="button" onClick={() => { void props.addRule(tool, 'always-allow') }}>{t('review.allow')}</button>
      </form>
    </section>
  )
}

/**
 * Render MCP server settings.
 * @param props - locale and inject face.
 */
export function McpCard(props: McpCardProps) {
  const { t } = props
  const snapshot = props.useMcp(value => value)
  const [serverName, setServerName] = useState('fs')
  const [command, setCommand] = useState('npx')
  const [url, setUrl] = useState('https://example.test/mcp')
  if (snapshot.status === 'loading') return <p className={css.card}>{t('card.loading')}</p>
  if (snapshot.status !== 'ready' || snapshot.value === undefined) {
    return <p className={css.card}>{t('card.unavailable')}</p>
  }
  return (
    <section className={css.card}>
      <h3>{t('mcp.title')}</h3>
      <ul>
        {snapshot.value.servers.map(server => (
          <li key={server.serverName} className={css.row}>
            <span>{server.serverName} · {server.transport === 'stdio' ? t('mcp.stdio') : t('mcp.http')}</span>
            <button type="button" onClick={() => { void props.removeServer(server.serverName) }}>{t('mcp.delete')}</button>
          </li>
        ))}
      </ul>
      <form
        className={css.row}
        onSubmit={(event) => {
          event.preventDefault()
          void props.addStdio(serverName, command)
        }}
      >
        <input value={serverName} onChange={(event) => { setServerName(event.target.value) }} aria-label={t('mcp.name')} />
        <input value={command} onChange={(event) => { setCommand(event.target.value) }} aria-label={t('mcp.command')} />
        <button type="submit">{t('mcp.add')}</button>
      </form>
      <form
        className={css.row}
        onSubmit={(event) => {
          event.preventDefault()
          void props.addHttp(serverName, url)
        }}
      >
        <input value={url} onChange={(event) => { setUrl(event.target.value) }} aria-label={t('mcp.url')} />
        <button type="submit">{t('mcp.http')}</button>
      </form>
    </section>
  )
}

/**
 * Render Recover / Reset for the shared computer.
 * @param props - locale and inject face.
 */
export function ComputerCard(props: ComputerCardProps) {
  const { t } = props
  return (
    <section className={css.card}>
      <h3>{t('computer.title')}</h3>
      <div className={css.row}>
        <button type="button" onClick={() => { void props.recover() }}>{t('computer.recover')}</button>
        <button type="button" onClick={() => { void props.reset() }}>{t('computer.reset')}</button>
      </div>
    </section>
  )
}
