/**
 * Pure roster mutations: cap, duplicate-without-history, hide vs delete.
 * @module @deepseek-ai/dsh-bot-roster/domain
 */

import { randomUUID } from 'node:crypto'
import type {
  BotId as BotIdBrand, BotRecord, CreateBotInput, CreateGroupInput, GroupId as GroupIdBrand, GroupRecord,
  RosterState, UpdateBotInput, UpdateGroupInput,
} from './types.ts'

/** Branded Bot id. */
export type BotId = BotIdBrand
/** Branded group id. */
export type GroupId = GroupIdBrand
export type { BotRecord, CreateBotInput, CreateGroupInput, GroupRecord, RosterState, UpdateBotInput, UpdateGroupInput } from './types.ts'

/**
 * Brand a Bot id.
 * @param id - raw id.
 * @returns the branded id.
 */
export function BotId(id: string): BotId {
  return id as BotId
}

/**
 * Brand a group id.
 * @param id - raw id.
 * @returns the branded id.
 */
export function GroupId(id: string): GroupId {
  return id as GroupId
}

/** Combined Bots + groups cap. */
export const ROSTER_CAP = 50
/** Smallest group. */
export const GROUP_MIN = 2
/** Largest group. */
export const GROUP_MAX = 6

/** Rejected roster mutation. */
export class RosterError extends Error {
  /**
   * @param message - why the mutation failed.
   */
  constructor(message: string) {
    super(message)
    this.name = 'RosterError'
  }
}

/**
 * Empty roster.
 * @returns a new empty state.
 */
export function emptyRoster(): RosterState {
  return { bots: [], groups: [] }
}

/**
 * Combined occupancy.
 * @param state - roster.
 * @returns bots plus groups.
 */
export function rosterSize(state: RosterState): number {
  return state.bots.length + state.groups.length
}

/**
 * Parse a persist file; malformed bodies become empty.
 * @param raw - UTF-8 contents.
 * @returns a roster, or empty when the file cannot name one.
 */
export function parseRoster(raw: string): RosterState {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch {
    return emptyRoster()
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return emptyRoster()
  const bots = Array.isArray((parsed as { bots?: unknown }).bots)
    ? (parsed as { bots: unknown[] }).bots.flatMap(parseBot)
    : []
  const groups = Array.isArray((parsed as { groups?: unknown }).groups)
    ? (parsed as { groups: unknown[] }).groups.flatMap(parseGroup)
    : []
  return { bots, groups }
}

/**
 * Encode one roster document.
 * @param state - roster.
 * @returns JSON with a trailing newline.
 */
export function serializeRoster(state: RosterState): string {
  return `${JSON.stringify({ bots: state.bots, groups: state.groups })}\n`
}

/**
 * Create a Bot.
 * @param state - current roster.
 * @param input - identity fields.
 * @param now - unix ms.
 * @returns the next roster and the created Bot.
 */
export function createBot(
  state: RosterState,
  input: CreateBotInput,
  now: number,
): { state: RosterState; bot: BotRecord } {
  const name = trimRequired(input.name, 'name')
  if (rosterSize(state) >= ROSTER_CAP) {
    throw new RosterError(`roster cap is ${String(ROSTER_CAP)} Bots and groups combined`)
  }
  const bot: BotRecord = {
    id: BotId(randomUUID()),
    name,
    title: trimOptional(input.title) || name,
    description: trimOptional(input.description),
    job: trimOptional(input.job),
    avatar: trimOptional(input.avatar),
    pinned: false,
    hidden: false,
    sessionId: '',
    createdAt: now,
  }
  return { state: { bots: [...state.bots, bot], groups: state.groups }, bot }
}

/**
 * Duplicate a Bot without its session history.
 * @param state - current roster.
 * @param id - source Bot.
 * @param now - unix ms.
 * @returns the next roster and the copy.
 */
export function duplicateBot(
  state: RosterState,
  id: string,
  now: number,
): { state: RosterState; bot: BotRecord } {
  const source = requireBot(state, id)
  if (rosterSize(state) >= ROSTER_CAP) {
    throw new RosterError(`roster cap is ${String(ROSTER_CAP)} Bots and groups combined`)
  }
  const bot: BotRecord = {
    ...source,
    id: BotId(randomUUID()),
    name: `${source.name} copy`,
    title: source.title === source.name ? `${source.name} copy` : source.title,
    sessionId: '',
    createdAt: now,
    hidden: false,
  }
  return { state: { bots: [...state.bots, bot], groups: state.groups }, bot }
}

/**
 * Patch a Bot.
 * @param state - current roster.
 * @param id - Bot id.
 * @param patch - fields to change.
 * @returns the next roster and the updated Bot.
 */
export function updateBot(
  state: RosterState,
  id: string,
  patch: UpdateBotInput,
): { state: RosterState; bot: BotRecord } {
  const current = requireBot(state, id)
  const name = patch.name !== undefined ? trimRequired(patch.name, 'name') : current.name
  const bot: BotRecord = {
    ...current,
    name,
    title: patch.title !== undefined ? (trimOptional(patch.title) || name) : current.title,
    description: patch.description !== undefined ? trimOptional(patch.description) : current.description,
    job: patch.job !== undefined ? trimOptional(patch.job) : current.job,
    avatar: patch.avatar !== undefined ? trimOptional(patch.avatar) : current.avatar,
    pinned: patch.pinned ?? current.pinned,
    hidden: patch.hidden ?? current.hidden,
    sessionId: patch.sessionId !== undefined ? trimOptional(patch.sessionId) : current.sessionId,
  }
  return {
    state: { bots: state.bots.map(item => item.id === current.id ? bot : item), groups: state.groups },
    bot,
  }
}

/**
 * Delete a Bot and drop it from groups. Does not touch the shared computer.
 * @param state - current roster.
 * @param id - Bot id.
 * @returns the next roster.
 */
export function deleteBot(state: RosterState, id: string): RosterState {
  const current = requireBot(state, id)
  const bots = state.bots.filter(item => item.id !== current.id)
  const groups = state.groups.flatMap((group) => {
    const memberIds = group.memberIds.filter(member => member !== current.id)
    if (memberIds.length < GROUP_MIN) return []
    return [{ ...group, memberIds }]
  })
  return { bots, groups }
}

/**
 * Create a group of 2–6 Bots.
 * @param state - current roster.
 * @param input - name and members.
 * @param now - unix ms.
 * @returns the next roster and the group.
 */
export function createGroup(
  state: RosterState,
  input: CreateGroupInput,
  now: number,
): { state: RosterState; group: GroupRecord } {
  const name = trimRequired(input.name, 'name')
  if (rosterSize(state) >= ROSTER_CAP) {
    throw new RosterError(`roster cap is ${String(ROSTER_CAP)} Bots and groups combined`)
  }
  const memberIds = uniqueMembers(state, input.memberIds)
  const group: GroupRecord = {
    id: GroupId(randomUUID()),
    name,
    title: trimOptional(input.title) || name,
    memberIds,
    pinned: false,
    hidden: false,
    sessionId: '',
    createdAt: now,
  }
  return { state: { bots: state.bots, groups: [...state.groups, group] }, group }
}

/**
 * Patch a group.
 * @param state - current roster.
 * @param id - group id.
 * @param patch - fields to change.
 * @returns the next roster and the updated group.
 */
export function updateGroup(
  state: RosterState,
  id: string,
  patch: UpdateGroupInput,
): { state: RosterState; group: GroupRecord } {
  const current = requireGroup(state, id)
  const name = patch.name !== undefined ? trimRequired(patch.name, 'name') : current.name
  const group: GroupRecord = {
    ...current,
    name,
    title: patch.title !== undefined ? (trimOptional(patch.title) || name) : current.title,
    memberIds: patch.memberIds !== undefined ? uniqueMembers(state, patch.memberIds) : current.memberIds,
    pinned: patch.pinned ?? current.pinned,
    hidden: patch.hidden ?? current.hidden,
    sessionId: patch.sessionId !== undefined ? trimOptional(patch.sessionId) : current.sessionId,
  }
  return {
    state: { bots: state.bots, groups: state.groups.map(item => item.id === current.id ? group : item) },
    group,
  }
}

/**
 * Delete a group. Member Bots stay.
 * @param state - current roster.
 * @param id - group id.
 * @returns the next roster.
 */
export function deleteGroup(state: RosterState, id: string): RosterState {
  const current = requireGroup(state, id)
  return { bots: state.bots, groups: state.groups.filter(item => item.id !== current.id) }
}

/**
 * Look up a Bot by id.
 * @param state - roster.
 * @param id - Bot id.
 * @returns the Bot, or undefined.
 */
export function findBot(state: RosterState, id: string): BotRecord | undefined {
  return state.bots.find(item => item.id === id)
}

/**
 * Look up a group by id.
 * @param state - roster.
 * @param id - group id.
 * @returns the group, or undefined.
 */
export function findGroup(state: RosterState, id: string): GroupRecord | undefined {
  return state.groups.find(item => item.id === id)
}

/**
 * Find the Bot or group bound to a session.
 * @param state - roster.
 * @param sessionId - live session id.
 * @returns the bound record, or undefined.
 */
export function findBySession(
  state: RosterState,
  sessionId: string,
): { kind: 'bot'; bot: BotRecord } | { kind: 'group'; group: GroupRecord } | undefined {
  if (sessionId.length === 0) return undefined
  const bot = state.bots.find(item => item.sessionId === sessionId)
  if (bot !== undefined) return { kind: 'bot', bot }
  const group = state.groups.find(item => item.sessionId === sessionId)
  if (group !== undefined) return { kind: 'group', group }
  return undefined
}

/**
 * Model-facing instructions for one Bot.
 * @param bot - Bot record.
 * @returns instruction text.
 */
export function botInstructions(bot: BotRecord): string {
  const lines = [`You are ${bot.name}.`]
  if (bot.job.length > 0) lines.push(`Job: ${bot.job}`)
  if (bot.description.length > 0) lines.push(bot.description)
  return lines.join('\n')
}

/**
 * Model-facing acknowledgement after creating a Bot.
 * @param bot - created Bot.
 * @param visibleNames - current visible Bot names, including the new one.
 * @returns one result line.
 */
export function describeCreateBotResult(bot: BotRecord, visibleNames: readonly string[]): string {
  return `Created ${bot.name} on the roster. Visible Bots: ${visibleNames.join(', ')}.`
}

/**
 * Model-facing instructions for a group chat.
 * @param state - roster.
 * @param group - group record.
 * @returns instruction text.
 */
export function groupInstructions(state: RosterState, group: GroupRecord): string {
  const members = group.memberIds
    .map(id => findBot(state, id))
    .filter((bot): bot is BotRecord => bot !== undefined)
    .map(bot => botInstructions(bot))
  return [
    `This is a group chat titled ${group.title}. Address teammates by name. Members:`,
    ...members,
  ].join('\n\n')
}

function trimRequired(value: string, field: string): string {
  const trimmed = value.trim()
  if (trimmed.length === 0) throw new RosterError(`${field} must be a non-empty string`)
  return trimmed
}

function trimOptional(value: string | undefined): string {
  return value?.trim() ?? ''
}

function requireBot(state: RosterState, id: string): BotRecord {
  const bot = findBot(state, id)
  if (bot === undefined) throw new RosterError(`unknown Bot ${JSON.stringify(id)}`)
  return bot
}

function requireGroup(state: RosterState, id: string): GroupRecord {
  const group = findGroup(state, id)
  if (group === undefined) throw new RosterError(`unknown group ${JSON.stringify(id)}`)
  return group
}

function uniqueMembers(state: RosterState, ids: readonly string[]): BotId[] {
  const seen = new Set<string>()
  const memberIds: BotId[] = []
  for (const id of ids) {
    const bot = requireBot(state, id)
    if (seen.has(bot.id)) throw new RosterError(`duplicate group member ${JSON.stringify(bot.id)}`)
    seen.add(bot.id)
    memberIds.push(bot.id)
  }
  if (memberIds.length < GROUP_MIN || memberIds.length > GROUP_MAX) {
    throw new RosterError(`a group must have ${String(GROUP_MIN)}–${String(GROUP_MAX)} Bots`)
  }
  return memberIds
}

function parseBot(value: unknown): BotRecord[] {
  if (typeof value !== 'object' || value === null) return []
  const record = value as Record<string, unknown>
  if (typeof record.id !== 'string' || record.id.length === 0) return []
  if (typeof record.name !== 'string' || record.name.trim().length === 0) return []
  return [{
    id: BotId(record.id),
    name: record.name,
    title: typeof record.title === 'string' ? record.title : record.name,
    description: typeof record.description === 'string' ? record.description : '',
    job: typeof record.job === 'string' ? record.job : '',
    avatar: typeof record.avatar === 'string' ? record.avatar : '',
    pinned: record.pinned === true,
    hidden: record.hidden === true,
    sessionId: typeof record.sessionId === 'string' ? record.sessionId : '',
    createdAt: typeof record.createdAt === 'number' && Number.isFinite(record.createdAt) ? record.createdAt : 0,
  }]
}

function parseGroup(value: unknown): GroupRecord[] {
  if (typeof value !== 'object' || value === null) return []
  const record = value as Record<string, unknown>
  if (typeof record.id !== 'string') return []
  if (record.id.length === 0) return []
  if (typeof record.name !== 'string') return []
  if (record.name.trim().length === 0) return []
  if (!Array.isArray(record.memberIds)) return []
  const memberIds = record.memberIds.filter((id): id is string => typeof id === 'string' && id.length > 0).map(BotId)
  if (memberIds.length < GROUP_MIN || memberIds.length > GROUP_MAX) return []
  return [{
    id: GroupId(record.id),
    name: record.name,
    title: typeof record.title === 'string' ? record.title : record.name,
    memberIds,
    pinned: record.pinned === true,
    hidden: record.hidden === true,
    sessionId: typeof record.sessionId === 'string' ? record.sessionId : '',
    createdAt: typeof record.createdAt === 'number' && Number.isFinite(record.createdAt) ? record.createdAt : 0,
  }]
}
