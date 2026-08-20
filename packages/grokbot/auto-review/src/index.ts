/**
 * Auto Review on `tools/pre-execute`: Require Approval vs Always Allow, plus
 * the local bash/pwsh gate.
 * @module @deepseek-ai/dsh-auto-review
 */

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { installSettingsSection, settingsNamespace } from '@deepseek-ai/dsh-settings'
import type { PreToolDecision } from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-tools'
import { autoReviewDecision, type AutoReviewSettings } from './domain.ts'

export { autoReviewDecision, DEFAULT_AUTO_REVIEW, ruleMatches } from './domain.ts'
export type { AutoReviewRule, AutoReviewSettings, LocalToolPermission } from './domain.ts'

/** Settings namespace. */
export const AUTO_REVIEW_NAMESPACE = settingsNamespace('grokbot-auto-review')

/** Cordis plugin name. */
export const name = 'auto-review'
/** Tool waterfall must exist. */
export const inject = ['tools']

/** Entry configuration. */
export interface Config {
  /** Matching rules. */
  rules: AutoReviewSettings['rules']
  /** Local bash/pwsh gate. */
  localToolPermission: AutoReviewSettings['localToolPermission']
}

const RuleSchema = z.object({
  id: z.string().required(),
  tool: z.string().required(),
  action: z.union([z.const('require'), z.const('always-allow')]).required(),
})

export const Config: z<Config> = z.object({
  rules: z.array(RuleSchema).default([]),
  localToolPermission: z.union([z.const('never'), z.const('ask'), z.const('always')]).default('ask'),
})

const SettingsSchema: z<AutoReviewSettings> = z.object({
  rules: z.array(RuleSchema).default([]),
  localToolPermission: z.union([z.const('never'), z.const('ask'), z.const('always')]).default('ask'),
})

/**
 * Register Auto Review on the tool pre-execute waterfall.
 * @param ctx - host context with tools.
 * @param config - composition defaults.
 */
export function apply(ctx: Context, config: Config): void {
  let source = (): AutoReviewSettings => ({
    rules: config.rules,
    localToolPermission: config.localToolPermission,
  })
  installSettingsSection(ctx, AUTO_REVIEW_NAMESPACE, SettingsSchema, source(), {
    setSource: (current) => { source = current },
    onChange: () => { void source() },
  })
  ctx.on('tools/pre-execute', (exec, next): Promise<PreToolDecision> => {
    const decision = autoReviewDecision(exec.name, source())
    if (decision !== undefined) return Promise.resolve(decision)
    return next()
  })
}
