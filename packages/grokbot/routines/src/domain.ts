/**
 * Bot-owned calendar and interval routines. Pure.
 * @module @deepseek-ai/dsh-routines/domain
 */

import { randomUUID } from 'node:crypto'

/** One routine id. */
export type RoutineId = string & { readonly __brand: 'RoutineId' }

/**
 * Brand a routine id.
 * @param id - raw id.
 * @returns the branded id.
 */
export function RoutineId(id: string): RoutineId {
  return id as RoutineId
}

/** One recorded run. */
export interface RoutineRun {
  /** Unix ms. */
  at: number
  /** Outcome. */
  status: 'ok' | 'skipped' | 'error'
  /** Skip/error detail. */
  detail: string
}

/** One Bot-owned routine. */
export interface RoutineRecord {
  /** Stable id. */
  id: RoutineId
  /** Owning Bot id. */
  botId: string
  /** Display title. */
  title: string
  /** Prompt delivered to the Bot. */
  prompt: string
  /** Whether the host timer is armed. */
  enabled: boolean
  /** IANA timezone name (display / calendar). */
  timezone: string
  /** Schedule kind. */
  kind: 'at' | 'every'
  /** Calendar fire (weekday 0–6, hour, minute) when kind is `at`. */
  weekday: number
  /** Hour 0–23 when kind is `at`. */
  hour: number
  /** Minute 0–59 when kind is `at`. */
  minute: number
  /** Interval seconds when kind is `every`. */
  everySeconds: number
  /** Last 20 runs, newest last. */
  lastRuns: RoutineRun[]
}

/** Create input. */
export interface CreateRoutineInput {
  /** Owning Bot. */
  botId: string
  /** Title. */
  title: string
  /** Prompt. */
  prompt: string
  /** Timezone. */
  timezone?: string
  /** `at` or `every`. */
  kind: 'at' | 'every'
  /** Weekday 0–6. */
  weekday?: number
  /** Hour 0–23. */
  hour?: number
  /** Minute 0–59. */
  minute?: number
  /** Interval seconds. */
  everySeconds?: number
}

/** Cap per Bot. */
export const ROUTINES_PER_BOT = 50
/** Retained run history. */
export const ROUTINE_RUN_CAP = 20

/** Rejected routine mutation. */
export class RoutineError extends Error {
  /**
   * @param message - why the mutation failed.
   */
  constructor(message: string) {
    super(message)
    this.name = 'RoutineError'
  }
}

/**
 * Parse a persist body.
 * @param raw - UTF-8 JSON.
 * @returns routines, or empty on malformation.
 */
export function parseRoutines(raw: string): RoutineRecord[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) return []
  return parsed.flatMap(parseOne)
}

/**
 * Serialize routines.
 * @param routines - records.
 * @returns JSON with a trailing newline.
 */
export function serializeRoutines(routines: readonly RoutineRecord[]): string {
  return `${JSON.stringify(routines)}\n`
}

/**
 * Create a routine.
 * @param current - existing records.
 * @param input - create fields.
 * @returns next list and the record.
 */
export function createRoutine(
  current: readonly RoutineRecord[],
  input: CreateRoutineInput,
): { routines: RoutineRecord[]; routine: RoutineRecord } {
  const botId = input.botId.trim()
  const title = input.title.trim()
  const prompt = input.prompt.trim()
  if (botId.length === 0) throw new RoutineError('botId must be a non-empty string')
  if (title.length === 0) throw new RoutineError('title must be a non-empty string')
  if (prompt.length === 0) throw new RoutineError('prompt must be a non-empty string')
  const owned = current.filter(item => item.botId === botId)
  if (owned.length >= ROUTINES_PER_BOT) {
    throw new RoutineError(`each Bot may own at most ${String(ROUTINES_PER_BOT)} routines`)
  }
  const routine: RoutineRecord = {
    id: RoutineId(randomUUID()),
    botId,
    title,
    prompt,
    enabled: true,
    timezone: (input.timezone ?? 'UTC').trim() || 'UTC',
    kind: input.kind,
    weekday: 0,
    hour: 0,
    minute: 0,
    everySeconds: 0,
    lastRuns: [],
  }
  if (input.kind === 'at') {
    routine.weekday = requireInt(input.weekday, 'weekday', 0, 6)
    routine.hour = requireInt(input.hour, 'hour', 0, 23)
    routine.minute = requireInt(input.minute, 'minute', 0, 59)
  } else {
    const every = input.everySeconds ?? 0
    if (!Number.isFinite(every) || every < 1) throw new RoutineError('everySeconds must be a positive number')
    routine.everySeconds = every
  }
  return { routines: [...current, routine], routine }
}

/**
 * Enable or pause a routine. Hide-on-roster does not call this.
 * @param current - records.
 * @param id - routine id.
 * @param enabled - next flag.
 * @returns next list.
 */
export function setRoutineEnabled(
  current: readonly RoutineRecord[],
  id: string,
  enabled: boolean,
): RoutineRecord[] {
  return mapRoutine(current, id, routine => ({ ...routine, enabled }))
}

/**
 * Delete a routine.
 * @param current - records.
 * @param id - routine id.
 * @returns next list.
 */
export function deleteRoutine(current: readonly RoutineRecord[], id: string): RoutineRecord[] {
  requireRoutine(current, id)
  return current.filter(item => item.id !== id)
}

/**
 * Drop every routine owned by a Bot (called when that Bot is deleted).
 * @param current - records.
 * @param botId - owner.
 * @returns next list.
 */
export function deleteRoutinesForBot(current: readonly RoutineRecord[], botId: string): RoutineRecord[] {
  return current.filter(item => item.botId !== botId)
}

/**
 * Append a run, keeping the last 20.
 * @param current - records.
 * @param id - routine id.
 * @param run - outcome.
 * @returns next list.
 */
export function appendRun(
  current: readonly RoutineRecord[],
  id: string,
  run: RoutineRun,
): RoutineRecord[] {
  return mapRoutine(current, id, (routine) => {
    const lastRuns = [...routine.lastRuns, run].slice(-ROUTINE_RUN_CAP)
    return { ...routine, lastRuns }
  })
}

/**
 * Milliseconds until the next fire from `now`.
 * @param routine - schedule.
 * @param now - unix ms.
 * @returns delay ms, at least 0.
 */
export function delayUntilNext(routine: RoutineRecord, now: number): number {
  if (routine.kind === 'every') return Math.max(1, routine.everySeconds * 1000)
  const date = new Date(now)
  const next = new Date(date)
  next.setSeconds(0, 0)
  next.setHours(routine.hour, routine.minute, 0, 0)
  const dayDelta = (routine.weekday - date.getDay() + 7) % 7
  next.setDate(date.getDate() + dayDelta)
  if (next.getTime() <= now) next.setDate(next.getDate() + 7)
  return Math.max(1, next.getTime() - now)
}

function requireInt(value: number | undefined, field: string, min: number, max: number): number {
  if (value === undefined || !Number.isInteger(value) || value < min || value > max) {
    throw new RoutineError(`${field} must be an integer ${String(min)}–${String(max)}`)
  }
  return value
}

function requireRoutine(current: readonly RoutineRecord[], id: string): RoutineRecord {
  const routine = current.find(item => item.id === id)
  if (routine === undefined) throw new RoutineError(`unknown routine ${JSON.stringify(id)}`)
  return routine
}

function mapRoutine(
  current: readonly RoutineRecord[],
  id: string,
  map: (routine: RoutineRecord) => RoutineRecord,
): RoutineRecord[] {
  const currentRecord = requireRoutine(current, id)
  return current.map(item => item.id === currentRecord.id ? map(item) : item)
}

function parseOne(value: unknown): RoutineRecord[] {
  if (typeof value !== 'object' || value === null) return []
  const record = value as Record<string, unknown>
  if (typeof record.id !== 'string' || typeof record.botId !== 'string' || typeof record.title !== 'string') return []
  if (record.kind !== 'at' && record.kind !== 'every') return []
  return [{
    id: RoutineId(record.id),
    botId: record.botId,
    title: record.title,
    prompt: typeof record.prompt === 'string' ? record.prompt : '',
    enabled: record.enabled !== false,
    timezone: typeof record.timezone === 'string' ? record.timezone : 'UTC',
    kind: record.kind,
    weekday: typeof record.weekday === 'number' ? record.weekday : 0,
    hour: typeof record.hour === 'number' ? record.hour : 0,
    minute: typeof record.minute === 'number' ? record.minute : 0,
    everySeconds: typeof record.everySeconds === 'number' ? record.everySeconds : 0,
    lastRuns: Array.isArray(record.lastRuns) ? record.lastRuns.flatMap(parseRun) : [],
  }]
}

function parseRun(value: unknown): RoutineRun[] {
  if (typeof value !== 'object' || value === null) return []
  const record = value as Record<string, unknown>
  if (typeof record.at !== 'number') return []
  if (record.status !== 'ok' && record.status !== 'skipped' && record.status !== 'error') return []
  return [{ at: record.at, status: record.status, detail: typeof record.detail === 'string' ? record.detail : '' }]
}
