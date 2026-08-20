/**
 * Auto Review matching: Require Approval wins Always Allow.
 * @module @deepseek-ai/dsh-auto-review/domain
 */

/** One persisted matching rule. */
export interface AutoReviewRule {
  /** Stable id. */
  id: string
  /** Tool name or `*` glob (prefix/suffix/contains). */
  tool: string
  /** Require Approval or Always Allow. */
  action: 'require' | 'always-allow'
}

/** Local bash/pwsh gate. */
export type LocalToolPermission = 'never' | 'ask' | 'always'

/** Auto Review document. */
export interface AutoReviewSettings {
  /** Matching rules, Require wins. */
  rules: AutoReviewRule[]
  /** Gate for local `bash` / `pwsh` tool names. */
  localToolPermission: LocalToolPermission
}

/** Default settings. */
export const DEFAULT_AUTO_REVIEW: AutoReviewSettings = {
  rules: [],
  localToolPermission: 'ask',
}

const LOCAL_TOOLS = new Set(['bash', 'pwsh'])

/**
 * Whether a rule pattern matches a tool name.
 * @param pattern - exact name or a single `*` glob.
 * @param toolName - registered tool name.
 * @returns true when the rule applies.
 */
export function ruleMatches(pattern: string, toolName: string): boolean {
  if (pattern === '*') return true
  if (!pattern.includes('*')) return pattern === toolName
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')
  return new RegExp(`^${escaped}$`).test(toolName)
}

/**
 * Decide Auto Review before the rest of the pre-execute waterfall.
 * @param toolName - the call's tool name.
 * @param settings - current rules and local-exec gate.
 * @returns a decision, or `undefined` to call `next()`.
 */
export function autoReviewDecision(
  toolName: string,
  settings: AutoReviewSettings,
): { kind: 'allow' } | { kind: 'deny'; reason: string } | { kind: 'ask'; reason: string } | undefined {
  if (LOCAL_TOOLS.has(toolName)) {
    if (settings.localToolPermission === 'never') {
      return { kind: 'deny', reason: 'Execution on Local Computer is off' }
    }
    if (settings.localToolPermission === 'ask') {
      return { kind: 'ask', reason: 'Execution on Local Computer requires approval' }
    }
  }
  const matched = settings.rules.filter(rule => ruleMatches(rule.tool, toolName))
  if (matched.some(rule => rule.action === 'require')) {
    return { kind: 'ask', reason: 'Auto Review requires approval' }
  }
  if (matched.some(rule => rule.action === 'always-allow')) {
    return { kind: 'allow' }
  }
  return undefined
}
