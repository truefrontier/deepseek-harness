import { describe, expect, it } from 'vitest'
import {
  ComputerUseError, describeComputerUseResult, parseComputerUseArgs,
} from '../src/domain.ts'

describe('computer_use arguments', () => {
  it('accepts each action and rejects incomplete or unknown input', () => {
    expect(parseComputerUseArgs({ action: 'screenshot' }).action).toBe('screenshot')
    expect(parseComputerUseArgs({ action: 'click', x: 1, y: 2, button: 'right' })).toMatchObject({ button: 'right' })
    expect(parseComputerUseArgs({ action: 'type', text: 'hi' })).toEqual({ action: 'type', text: 'hi' })
    expect(parseComputerUseArgs({ action: 'scroll', x: 1, y: 2, deltaX: 3, deltaY: -4 })).toEqual({
      action: 'scroll', x: 1, y: 2, deltaX: 3, deltaY: -4,
    })
    expect(parseComputerUseArgs({ action: 'scroll', x: 1, y: 2 })).toEqual({ action: 'scroll', x: 1, y: 2 })
    expect(parseComputerUseArgs({ action: 'click', x: 1, y: 2 }).action).toBe('click')
    expect(parseComputerUseArgs({ action: 'scroll', x: 1, y: 2, deltaX: 3 })).toEqual({
      action: 'scroll', x: 1, y: 2, deltaX: 3,
    })
    expect(parseComputerUseArgs({ action: 'scroll', x: 1, y: 2, deltaY: -4 })).toEqual({
      action: 'scroll', x: 1, y: 2, deltaY: -4,
    })
    expect(() => parseComputerUseArgs({ action: 'type' })).toThrow(/type requires/)
    expect(parseComputerUseArgs({ action: 'wait', durationMs: 0 })).toEqual({ action: 'wait', durationMs: 0 })
    expect(() => parseComputerUseArgs(null)).toThrow(ComputerUseError)
    expect(() => parseComputerUseArgs({ action: 'nope' })).toThrow(/action must/)
    expect(() => parseComputerUseArgs({ action: 'click' })).toThrow(/click requires/)
    expect(() => parseComputerUseArgs({ action: 'type', text: '' })).toThrow(/type requires/)
    expect(() => parseComputerUseArgs({ action: 'type', text: 1 })).toThrow(/text must/)
    expect(() => parseComputerUseArgs({ action: 'scroll', x: 1 })).toThrow(/scroll requires/)
    expect(() => parseComputerUseArgs({ action: 'wait' })).toThrow(/wait requires/)
    expect(() => parseComputerUseArgs({ action: 'wait', durationMs: -1 })).toThrow(/wait requires/)
    expect(() => parseComputerUseArgs({ action: 'click', x: 1, y: 2, button: 'up' })).toThrow(/button/)
    expect(() => parseComputerUseArgs({ action: 'click', x: '1', y: 2 })).toThrow(/x must/)
  })

  it('describes results without echoing secrets', () => {
    expect(describeComputerUseResult({ action: 'screenshot' })).toContain('Watch the live frame')
    expect(describeComputerUseResult({ action: 'screenshot' }, { width: 10 })).toContain('Watch the live frame')
    expect(describeComputerUseResult({ action: 'type', text: '' })).toBe('Typed 0 characters.')
    expect(describeComputerUseResult({ action: 'click', x: 1, y: 2 })).toContain('1,2')
    expect(describeComputerUseResult({ action: 'type', text: 'secret' })).toBe('Typed 6 characters.')
    expect(describeComputerUseResult({ action: 'scroll', x: 3, y: 4 })).toContain('3,4')
    expect(describeComputerUseResult({ action: 'wait', durationMs: 5 })).toContain('5 ms')
  })
})
