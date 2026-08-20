import { describe, expect, it, vi } from 'vitest'
import {
  GrokbotApiError, createBot, createGroup, createRoutine, deleteBot, deleteGroup,
  deleteRoutine, duplicateBot, fetchRoster, fetchRoutines, memberBots, patchBot, patchGroup, pickBot,
  pickConversation, recoverComputer, resetComputer, runRoutine, setComputerTakeover,
  type BotView, type GroupView, type RosterView,
} from '../src/client/roster-api.ts'

function json(status: number, body: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('grokbot roster API', () => {
  it('reads and mutates roster, routines, and computer routes', async () => {
    const fetchImpl = vi.fn(async (path: string, init?: RequestInit) => {
      const url = path
      const method = init?.method ?? 'GET'
      if (url === '/grokbot/roster' && method === 'GET') return json(200, { bots: [{ id: 'b' }], groups: [] })
      if (url === '/grokbot/roster/bots' && method === 'POST') return json(201, { id: 'n', name: 'N' })
      if (url.endsWith('/duplicate')) return json(201, { id: 'c' })
      if (url.includes('/bots/') && method === 'PATCH') return json(200, { id: 'b', pinned: true })
      if (url.includes('/bots/') && method === 'DELETE') return new Response(null, { status: 204 })
      if (url === '/grokbot/roster/groups' && method === 'POST') return json(201, { id: 'g' })
      if (url.includes('/groups/') && method === 'PATCH') return json(200, { id: 'g', sessionId: 's' })
      if (url.includes('/groups/') && method === 'DELETE') return new Response(null, { status: 204 })
      if (url === '/grokbot/routines' && method === 'GET') return json(200, [{ id: 'r' }])
      if (url === '/grokbot/routines' && method === 'POST') return json(201, { id: 'r2' })
      if (url.endsWith('/run')) return json(200, { ok: true })
      if (url.includes('/routines/') && method === 'DELETE') return new Response(null, { status: 204 })
      if (url.endsWith('/takeover')) return json(200, { takeover: true })
      if (url.endsWith('/recover') || url.endsWith('/reset')) return json(200, { ok: true })
      return json(404, { error: 'missing' })
    }) as unknown as typeof fetch
    expect((await fetchRoster(fetchImpl)).bots).toHaveLength(1)
    expect((await createBot('N', fetchImpl)).name).toBe('N')
    expect((await patchBot('b', { pinned: true }, fetchImpl)).pinned).toBe(true)
    expect((await patchBot('b', { name: 'Lead', title: 'IC', job: 'Scout', description: 'Own recruiting.' }, fetchImpl)).pinned).toBe(true)
    expect((await duplicateBot('b', fetchImpl)).id).toBe('c')
    await deleteBot('b', fetchImpl)
    expect((await createGroup('Pair', ['a', 'b'], fetchImpl)).id).toBe('g')
    expect((await patchGroup('g', { sessionId: 's' }, fetchImpl)).sessionId).toBe('s')
    await deleteGroup('g', fetchImpl)
    expect(await fetchRoutines(fetchImpl)).toHaveLength(1)
    expect((await createRoutine({ botId: 'b', title: 'T', prompt: 'P', everySeconds: 60 }, fetchImpl)).id).toBe('r2')
    await runRoutine('r', fetchImpl)
    await deleteRoutine('r', fetchImpl)
    await setComputerTakeover(true, fetchImpl)
    await recoverComputer(fetchImpl)
    await resetComputer(fetchImpl)
  })

  it('picks the selected Bot before the session-bound one', () => {
    const studio: BotView = {
      id: 'b1', name: 'Studio', title: '', description: '', job: '', avatar: '',
      pinned: false, hidden: false, sessionId: 's1',
    }
    const testing: BotView = {
      id: 'b2', name: 'Testing', title: '', description: '', job: '', avatar: '',
      pinned: false, hidden: false, sessionId: 's1',
    }
    const roster: RosterView = { bots: [studio, testing], groups: [] }
    expect(pickBot(roster, 's1', 'b2')?.name).toBe('Testing')
    expect(pickBot(roster, 's1')?.name).toBe('Studio')
    expect(pickBot({ bots: [testing], groups: [] }, 'missing')?.name).toBe('Testing')
    expect(pickBot({ bots: [], groups: [] }, 's1')).toBeUndefined()
    expect(memberBots(roster, ['b2', 'missing']).map(item => item.id)).toEqual(['b2'])
  })

  it('picks a selected or bound group before falling back to a Bot', () => {
    const studio: BotView = {
      id: 'b1', name: 'Studio', title: '', description: '', job: '', avatar: '',
      pinned: false, hidden: false, sessionId: 's1',
    }
    const pair: GroupView = {
      id: 'g1', name: 'Pair', title: '', memberIds: ['b1'], pinned: false, hidden: false, sessionId: 'sg',
    }
    const roster: RosterView = { bots: [studio], groups: [pair] }
    expect(pickConversation(roster, 's1', 'g1')?.kind).toBe('group')
    expect(pickConversation(roster, 'sg')?.kind).toBe('group')
    expect(pickConversation(roster, 's1', 'missing')?.kind).toBe('bot')
    expect(pickConversation({ bots: [], groups: [pair] }, 'missing')?.kind).toBe('group')
    expect(pickConversation({ bots: [], groups: [] }, 's1')).toBeUndefined()
    expect(pickBot(roster, 's1', 'g1')).toBeUndefined()
  })

  it('tolerates empty and malformed success bodies and surfaces Host errors', async () => {
    expect(await fetchRoster(async () => json(200, null))).toEqual({ bots: [], groups: [] })
    expect(await fetchRoster(async () => json(200, { bots: 1, groups: 1 }))).toEqual({ bots: [], groups: [] })
    expect(await fetchRoutines(async () => json(200, {}))).toEqual([])
    await expect(createBot('x', async () => json(400, { error: 'name' }))).rejects.toThrow(GrokbotApiError)
    await expect(createBot('x', async () => new Response('nope', { status: 500 }))).rejects.toThrow(/HTTP 500/)
    await expect(createBot('x', async () => new Response('', { status: 503 }))).rejects.toThrow(/HTTP 503/)
  })
})
