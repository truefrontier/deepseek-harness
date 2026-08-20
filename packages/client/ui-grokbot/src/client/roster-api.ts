/**
 * Same-origin HTTP helpers for grokbot Host routes. Pure.
 */

/** One Bot row. */
export interface BotView {
  id: string
  name: string
  title: string
  description: string
  job: string
  avatar: string
  pinned: boolean
  hidden: boolean
  sessionId: string
}

/** Fields PATCH /grokbot/roster/bots/:id accepts. */
export type BotPatch = Partial<Pick<BotView, 'name' | 'title' | 'description' | 'job' | 'avatar' | 'pinned' | 'hidden' | 'sessionId'>>

/** Fields PATCH /grokbot/roster/groups/:id accepts. */
export type GroupPatch = Partial<Pick<GroupView, 'name' | 'title' | 'pinned' | 'hidden' | 'sessionId'>>

/** Identity fields the Agent settings form writes. */
export type BotProfileFields = Pick<BotView, 'name' | 'title' | 'job' | 'description'>

/** Roster row the header and inspector resolve to. */
export type RosterItem =
  | { kind: 'bot'; bot: BotView }
  | { kind: 'group'; group: GroupView }

/**
 * Resolve which Bot or group the session header and inspector should show.
 * Selected id wins, then the row bound to `sessionId`, then any bound Bot,
 * then any bound group.
 * @param roster - live roster.
 * @param sessionId - current conversation session.
 * @param selectedId - Bot or group last opened from the roster, if any.
 * @returns the matching row, or undefined.
 */
export function pickConversation(roster: RosterView, sessionId: string, selectedId = ''): RosterItem | undefined {
  if (selectedId.length > 0) {
    const selectedGroup = roster.groups.find(item => item.id === selectedId)
    if (selectedGroup !== undefined) return { kind: 'group', group: selectedGroup }
    const selectedBot = roster.bots.find(item => item.id === selectedId)
    if (selectedBot !== undefined) return { kind: 'bot', bot: selectedBot }
  }
  const sessionGroup = roster.groups.find(item => item.sessionId === sessionId)
  if (sessionGroup !== undefined) return { kind: 'group', group: sessionGroup }
  const sessionBot = roster.bots.find(item => item.sessionId === sessionId)
  if (sessionBot !== undefined) return { kind: 'bot', bot: sessionBot }
  const boundBot = roster.bots.find(item => item.sessionId.length > 0)
  if (boundBot !== undefined) return { kind: 'bot', bot: boundBot }
  const boundGroup = roster.groups.find(item => item.sessionId.length > 0)
  if (boundGroup !== undefined) return { kind: 'group', group: boundGroup }
  return undefined
}

/**
 * Resolve which Bot Agent settings should show.
 * @param roster - live roster.
 * @param sessionId - current conversation session.
 * @param selectedId - Bot last opened from the roster, if any.
 * @returns the selected Bot, else the session-bound Bot, else any bound Bot.
 */
export function pickBot(roster: RosterView, sessionId: string, selectedId = ''): BotView | undefined {
  const item = pickConversation(roster, sessionId, selectedId)
  return item?.kind === 'bot' ? item.bot : undefined
}

/**
 * Resolve group members that still exist on the roster.
 * @param roster - live roster.
 * @param memberIds - group member ids in roster order.
 * @returns matching Bots, skipping unknown ids.
 */
export function memberBots(roster: RosterView, memberIds: readonly string[]): BotView[] {
  return memberIds.flatMap((id) => {
    const bot = roster.bots.find(item => item.id === id)
    return bot === undefined ? [] : [bot]
  })
}

/** One group row. */
export interface GroupView {
  id: string
  name: string
  title: string
  memberIds: string[]
  pinned: boolean
  hidden: boolean
  sessionId: string
}

/** Roster snapshot. */
export interface RosterView {
  bots: BotView[]
  groups: GroupView[]
}

/** One routine row. */
export interface RoutineView {
  id: string
  botId: string
  title: string
  prompt: string
  enabled: boolean
  kind: string
}

/** Failed Host call. */
export class GrokbotApiError extends Error {
  /**
   * @param message - Host error.
   */
  constructor(message: string) {
    super(message)
    this.name = 'GrokbotApiError'
  }
}

const EMPTY_ROSTER: RosterView = { bots: [], groups: [] }

/**
 * GET /grokbot/roster.
 * @param fetchImpl - fetch.
 * @returns roster snapshot.
 */
export async function fetchRoster(fetchImpl: typeof fetch = fetch): Promise<RosterView> {
  const body = await request('/grokbot/roster', undefined, fetchImpl)
  if (typeof body !== 'object' || body === null) return EMPTY_ROSTER
  const bots = Array.isArray((body as { bots?: unknown }).bots) ? (body as { bots: BotView[] }).bots : []
  const groups = Array.isArray((body as { groups?: unknown }).groups) ? (body as { groups: GroupView[] }).groups : []
  return { bots, groups }
}

/**
 * POST /grokbot/roster/bots.
 * @param name - Bot name.
 * @param fetchImpl - fetch.
 * @returns created Bot.
 */
export async function createBot(name: string, fetchImpl: typeof fetch = fetch): Promise<BotView> {
  return await request('/grokbot/roster/bots', json('POST', { name }), fetchImpl) as BotView
}

/**
 * PATCH /grokbot/roster/bots/:id.
 * @param id - Bot id.
 * @param patch - fields.
 * @param fetchImpl - fetch.
 * @returns the updated Bot.
 */
export async function patchBot(
  id: string,
  patch: BotPatch,
  fetchImpl: typeof fetch = fetch,
): Promise<BotView> {
  return await request(`/grokbot/roster/bots/${encodeURIComponent(id)}`, json('PATCH', patch), fetchImpl) as BotView
}

/**
 * POST duplicate.
 * @param id - source Bot.
 * @param fetchImpl - fetch.
 * @returns the copy.
 */
export async function duplicateBot(id: string, fetchImpl: typeof fetch = fetch): Promise<BotView> {
  return await request(
    `/grokbot/roster/bots/${encodeURIComponent(id)}/duplicate`,
    { method: 'POST' },
    fetchImpl,
  ) as BotView
}

/**
 * DELETE a Bot.
 * @param id - Bot id.
 * @param fetchImpl - fetch.
 */
export async function deleteBot(id: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  await request(`/grokbot/roster/bots/${encodeURIComponent(id)}`, { method: 'DELETE' }, fetchImpl)
}

/**
 * POST a group.
 * @param name - group name.
 * @param memberIds - 2–6 Bot ids.
 * @param fetchImpl - fetch.
 * @returns the created group.
 */
export async function createGroup(
  name: string,
  memberIds: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<GroupView> {
  return await request('/grokbot/roster/groups', json('POST', { name, memberIds }), fetchImpl) as GroupView
}

/**
 * PATCH /grokbot/roster/groups/:id.
 * @param id - group id.
 * @param patch - fields.
 * @param fetchImpl - fetch.
 * @returns the updated group.
 */
export async function patchGroup(
  id: string,
  patch: GroupPatch,
  fetchImpl: typeof fetch = fetch,
): Promise<GroupView> {
  return await request(`/grokbot/roster/groups/${encodeURIComponent(id)}`, json('PATCH', patch), fetchImpl) as GroupView
}

/**
 * DELETE a group.
 * @param id - group id.
 * @param fetchImpl - fetch.
 */
export async function deleteGroup(id: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  await request(`/grokbot/roster/groups/${encodeURIComponent(id)}`, { method: 'DELETE' }, fetchImpl)
}

/**
 * GET routines.
 * @param fetchImpl - fetch.
 * @returns routine rows.
 */
export async function fetchRoutines(fetchImpl: typeof fetch = fetch): Promise<RoutineView[]> {
  const body = await request('/grokbot/routines', undefined, fetchImpl)
  return Array.isArray(body) ? body as RoutineView[] : []
}

/**
 * POST an interval routine.
 * @param input - create fields.
 * @param fetchImpl - fetch.
 * @returns the created routine.
 */
export async function createRoutine(
  input: { botId: string; title: string; prompt: string; everySeconds: number },
  fetchImpl: typeof fetch = fetch,
): Promise<RoutineView> {
  return await request('/grokbot/routines', json('POST', { ...input, kind: 'every' }), fetchImpl) as RoutineView
}

/**
 * POST test-run.
 * @param id - routine id.
 * @param fetchImpl - fetch.
 */
export async function runRoutine(id: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  await request(`/grokbot/routines/${encodeURIComponent(id)}/run`, { method: 'POST' }, fetchImpl)
}

/**
 * DELETE a routine.
 * @param id - routine id.
 * @param fetchImpl - fetch.
 */
export async function deleteRoutine(id: string, fetchImpl: typeof fetch = fetch): Promise<void> {
  await request(`/grokbot/routines/${encodeURIComponent(id)}`, { method: 'DELETE' }, fetchImpl)
}

/**
 * POST takeover.
 * @param active - takeover flag.
 * @param fetchImpl - fetch.
 */
export async function setComputerTakeover(active: boolean, fetchImpl: typeof fetch = fetch): Promise<void> {
  await request('/grokbot/computer/takeover', json('POST', { active }), fetchImpl)
}

/**
 * POST recover.
 * @param fetchImpl - fetch.
 */
export async function recoverComputer(fetchImpl: typeof fetch = fetch): Promise<void> {
  await request('/grokbot/computer/recover', { method: 'POST' }, fetchImpl)
}

/**
 * POST reset.
 * @param fetchImpl - fetch.
 */
export async function resetComputer(fetchImpl: typeof fetch = fetch): Promise<void> {
  await request('/grokbot/computer/reset', { method: 'POST' }, fetchImpl)
}

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
}

async function request(path: string, init: RequestInit | undefined, fetchImpl: typeof fetch): Promise<unknown> {
  const response = await fetchImpl(path, init)
  if (response.status === 204) return undefined
  const text = await response.text()
  let body: unknown
  if (text.length === 0) body = undefined
  else {
    try {
      body = JSON.parse(text) as unknown
    } catch {
      body = text
    }
  }
  if (!response.ok) {
    const message = typeof body === 'object' && body !== null && 'error' in body
      ? String(body.error)
      : `HTTP ${String(response.status)}`
    throw new GrokbotApiError(message)
  }
  return body
}
