/** Sidebar-foot Plugins trigger content and user profile chip. */

import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import { BotMark } from './BotMark.tsx'
import { NS } from './locales.ts'
import css from './Chrome.module.css'

/** Props the renderer binds for the shadowed settings trigger. */
export type PluginsTriggerProps =
  PropsRuntime<'settings.trigger'>
  & PropsLocale<typeof NS>

/** Injected profile label from host.describe home. */
export interface ProfileChipInjected {
  hooks: {
    profile: {
      getSnapshot(): string
      subscribe(listener: () => void): () => void
    }
  }
}

/** Props the renderer binds for the sidebar-foot profile row. */
export type ProfileChipProps =
  PropsRuntime<'sidebar.footer.action'>
  & PropsLocale<typeof NS>
  & InjectFace<ProfileChipInjected>

/**
 * Render a plug glyph plus the Plugins label inside the settings trigger button.
 * @param props - column width and locale.
 */
export function PluginsTrigger({ wide, t }: PluginsTriggerProps) {
  return (
    <>
      <svg width={wide ? 16 : 18} height={wide ? 16 : 18} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M9 2v6M15 2v6M7 8h10v5a5 5 0 0 1-10 0V8ZM12 18v4"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {wide && <span>{t('settings.plugins')}</span>}
    </>
  )
}

/**
 * Render the local user row under Plugins.
 * @param props - column width, locale, and profile inject.
 */
export function ProfileChip(props: ProfileChipProps) {
  const name = props.useProfile(snapshot => snapshot)
  if (name.length === 0) return null
  return (
    <div className={css.profile}>
      <BotMark name={name} size={28} />
      {props.wide && <span className={css.profileName}>{name}</span>}
    </div>
  )
}

/** Basename of a home directory path, or empty when the path is unusable. */
export function profileNameFromHome(home: string): string {
  const parts = home.replace(/[\\/]+$/, '').split(/[\\/]/).filter(part => part.length > 0)
  return parts.at(-1) ?? ''
}
