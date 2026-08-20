/**
 * Parse and describe computer_use actions. Pure.
 * @module @deepseek-ai/dsh-computer-use/domain
 */

import type { ComputerAction, ComputerUseArgs } from './types.ts'

export type { ComputerAction, ComputerUseArgs, DesktopComputer } from './types.ts'

/** Rejected computer_use arguments. */
export class ComputerUseError extends Error {
  /**
   * @param message - why the call failed.
   */
  constructor(message: string) {
    super(message)
    this.name = 'ComputerUseError'
  }
}

const ACTIONS = new Set<ComputerAction>(['screenshot', 'click', 'type', 'scroll', 'wait'])

/**
 * Narrow unknown tool arguments.
 * @param raw - model-supplied object.
 * @returns canonical args.
 */
export function parseComputerUseArgs(raw: unknown): ComputerUseArgs {
  if (typeof raw !== 'object' || raw === null) throw new ComputerUseError('computer_use arguments must be an object')
  const action = (raw as { action?: unknown }).action
  if (typeof action !== 'string' || !ACTIONS.has(action as ComputerAction)) {
    throw new ComputerUseError('action must be screenshot, click, type, scroll, or wait')
  }
  if (action === 'screenshot') return { action: 'screenshot' }
  if (action === 'click') {
    const x = optionalNumber(raw, 'x')
    const y = optionalNumber(raw, 'y')
    if (x === undefined || y === undefined) throw new ComputerUseError('click requires x and y')
    const button = (raw as { button?: unknown }).button
    if (button === undefined) return { action: 'click', x, y }
    if (button !== 'left' && button !== 'right' && button !== 'middle') {
      throw new ComputerUseError('button must be left, right, or middle')
    }
    return { action: 'click', x, y, button }
  }
  if (action === 'type') {
    const text = (raw as { text?: unknown }).text
    if (typeof text !== 'string' || text.length === 0) {
      if (text !== undefined && typeof text !== 'string') throw new ComputerUseError('text must be a string')
      throw new ComputerUseError('type requires text')
    }
    return { action: 'type', text }
  }
  if (action === 'scroll') {
    const x = optionalNumber(raw, 'x')
    const y = optionalNumber(raw, 'y')
    if (x === undefined || y === undefined) throw new ComputerUseError('scroll requires x and y')
    const deltaX = optionalNumber(raw, 'deltaX')
    const deltaY = optionalNumber(raw, 'deltaY')
    return {
      action: 'scroll',
      x,
      y,
      ...deltaX === undefined ? {} : { deltaX },
      ...deltaY === undefined ? {} : { deltaY },
    }
  }
  const durationMs = optionalNumber(raw, 'durationMs')
  if (durationMs === undefined || durationMs < 0) {
    throw new ComputerUseError('wait requires a non-negative durationMs')
  }
  return { action: 'wait', durationMs }
}

/**
 * One-line model-facing result without secrets or pixels.
 * @param args - executed action.
 * @param extra - optional screenshot size.
 * @returns acknowledgement.
 */
export function describeComputerUseResult(args: ComputerUseArgs, extra?: { width?: number; height?: number }): string {
  switch (args.action) {
    case 'screenshot':
      return extra?.width !== undefined && extra.height !== undefined
        ? `Captured a screenshot (${String(extra.width)}×${String(extra.height)}). Watch the live frame; pixels stay off the session log.`
        : 'Captured a screenshot. Watch the live frame; pixels stay off the session log.'
    case 'click':
      return `Clicked ${args.button ?? 'left'} at ${String(args.x)},${String(args.y)}.`
    case 'type':
      return `Typed ${String(args.text.length)} characters.`
    case 'scroll':
      return `Scrolled at ${String(args.x)},${String(args.y)}.`
    case 'wait':
      return `Waited ${String(args.durationMs)} ms.`
  }
}

function optionalNumber(raw: object, key: string): number | undefined {
  const value = (raw as Record<string, unknown>)[key]
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new ComputerUseError(`${key} must be a finite number`)
  return value
}
