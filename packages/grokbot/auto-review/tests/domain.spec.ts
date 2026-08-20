import { describe, expect, it } from 'vitest'
import { autoReviewDecision, DEFAULT_AUTO_REVIEW, ruleMatches } from '../src/domain.ts'

describe('auto review matching', () => {
  it('lets Require win Always Allow and honors the local-exec gate', () => {
    expect(ruleMatches('*', 'bash')).toBe(true)
    expect(ruleMatches('computer_*', 'computer_use')).toBe(true)
    expect(ruleMatches('bash', 'pwsh')).toBe(false)
    expect(autoReviewDecision('read', DEFAULT_AUTO_REVIEW)).toBeUndefined()
    expect(autoReviewDecision('bash', { ...DEFAULT_AUTO_REVIEW, localToolPermission: 'never' })?.kind).toBe('deny')
    expect(autoReviewDecision('pwsh', { ...DEFAULT_AUTO_REVIEW, localToolPermission: 'ask' })?.kind).toBe('ask')
    expect(autoReviewDecision('bash', { ...DEFAULT_AUTO_REVIEW, localToolPermission: 'always' })).toBeUndefined()
    const rules = [
      { id: '1', tool: 'computer_use', action: 'always-allow' as const },
      { id: '2', tool: 'computer_*', action: 'require' as const },
    ]
    expect(autoReviewDecision('computer_use', { rules, localToolPermission: 'always' })?.kind).toBe('ask')
    expect(autoReviewDecision('web_search', { rules: [{ id: '3', tool: 'web_search', action: 'always-allow' }], localToolPermission: 'always' })?.kind)
      .toBe('allow')
  })
})
