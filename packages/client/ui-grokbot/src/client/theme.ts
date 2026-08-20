/** Grok-like chrome: light chat sidebar, dark user bubbles, hidden stock brand. */

import type { ThemeTokenOverrides } from '@deepseek-ai/dsh-client-ui-theme/client'

/** Token layer applied while the grokbot client plugin is mounted. */
export const GROKBOT_THEME_TOKENS: ThemeTokenOverrides = {
  '--dsw-alias-bg-base': { light: '#ffffff', dark: '#0a0a0a' },
  '--dsw-alias-bg-layer-1': { light: '#ffffff', dark: '#141414' },
  '--dsw-alias-bg-layer-2': { light: '#f3f3f4', dark: '#1c1c1c' },
  '--dsw-specific-sidebar-fill': { light: '#f3f3f4', dark: '#1c1c1c' },
  '--dsw-alias-brand-primary': { light: '#111111', dark: '#f4f4f5' },
  '--dsw-alias-label-primary': { light: '#111111', dark: '#f4f4f5' },
  '--dsw-alias-label-secondary': { light: '#6b6b70', dark: '#a1a1aa' },
  '--dsw-alias-border-l1': { light: '#e8e8ea', dark: '#27272a' },
  '--dsw-specific-bubble': { light: '#111111', dark: '#f4f4f5' },
  '--dsw-specific-bubble-label': { light: '#ffffff', dark: '#111111' },
  '--dsh-sidebar-brand-display': { light: 'none', dark: 'none' },
  '--dsh-sidebar-new-session-display': { light: 'none', dark: 'none' },
  '--dsh-sidebar-collapsed-rail-mark-display': { light: 'none', dark: 'none' },
  '--dsh-sidebar-collapsed-panel-icon-display': { light: 'inline', dark: 'inline' },
  '--dsh-session-header-utilities-display': { light: 'none', dark: 'none' },
}
