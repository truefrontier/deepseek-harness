import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { CallId, createUserMessage } from '@deepseek-ai/dsh-llm'
import type { Agent } from '@deepseek-ai/dsh-agent'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import BotRoster, { CREATE_BOT_DESCRIPTION, RosterError } from '../src/index.ts'
import * as RosterInvariant from '../src/invariant.ts'
import InvariantRegistry from '@deepseek-ai/dsh-invariants'

let context: Context | undefined

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
})

async function tmpState(): Promise<string> {
  return join(await mkdtemp(join(tmpdir(), 'dsh-roster-')), 'grokbot-roster.json')
}

describe('bot roster service', () => {
  it('persists Bots and groups and injects persona on session-start', async () => {
    const statePath = await tmpState()
    const ctx = new Context()
    context = ctx
    await ctx.plugin(BotRoster, { statePath })
    const alpha = await ctx.bots.addBot({ name: 'Alpha', job: 'Research', description: 'Finds facts' })
    const beta = await ctx.bots.addBot({ name: 'Beta' })
    await ctx.bots.patchBot(alpha.id, { sessionId: 'sess-alpha' })
    const group = await ctx.bots.addGroup({ name: 'Pair', memberIds: [alpha.id, beta.id] })
    await ctx.bots.patchGroup(group.id, { sessionId: 'sess-group' })
    await ctx.bots.duplicate(beta.id)
    const snapshot = await ctx.bots.snapshot()
    expect(snapshot.bots).toHaveLength(3)
    expect(snapshot.groups).toHaveLength(1)

    const injected: string[] = []
    const agent = {
      id: 'sess-alpha',
      inject: (message: ReturnType<typeof createUserMessage>) => {
        injected.push(message.content.map(block => 'text' in block ? block.text : '').join(''))
      },
    } as unknown as Agent
    ctx.emit('agent/session-start', { agent, source: 'startup' })
    expect(injected[0]).toContain('You are Alpha.')
    injected.length = 0
    ctx.emit('agent/session-start', {
      agent: { ...agent, id: 'sess-group' } as unknown as Agent,
      source: 'startup',
    })
    expect(injected[0]).toContain('group chat')
    ctx.emit('agent/session-start', { agent: { ...agent, id: 'nobody' } as unknown as Agent, source: 'startup' })
    expect(injected).toHaveLength(1)

    await ctx.bots.removeBot(beta.id)
    expect((await ctx.bots.snapshot()).groups).toHaveLength(0)
  })

  it('loads an existing file and treats a missing file as empty', async () => {
    const statePath = await tmpState()
    await mkdir(join(statePath, '..'), { recursive: true })
    await writeFile(statePath, '{"bots":[{"id":"a","name":"Saved"}],"groups":[]}\n')
    const ctx = new Context()
    context = ctx
    await ctx.plugin(BotRoster, { statePath })
    expect((await ctx.bots.snapshot()).bots[0]?.name).toBe('Saved')
  })

  it('surfaces a persist-file read failure that is not a missing file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-roster-dir-'))
    const ctx = new Context()
    context = ctx
    await ctx.plugin(BotRoster, { statePath: dir })
    await expect(ctx.bots.snapshot()).rejects.toThrow()
  })

  it('registers an empty invariant companion', async () => {
    const ctx = new Context()
    context = ctx
    await ctx.plugin(InvariantRegistry, { enabled: true })
    await expect(ctx.plugin(RosterInvariant).await()).resolves.toBeDefined()
  })
})

describe('bot roster HTTP', () => {
  it('serves roster CRUD over /grokbot/roster', async () => {
    const statePath = await tmpState()
    const ctx = new Context()
    context = ctx
    const server = createServer()
    await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve) })
    const port = (server.address() as { port: number }).port
    const routes = new Map<string, (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void>()
    ctx.provide('webServer', {
      register: (route: { path: string; handler: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void }) => {
        routes.set(route.path, route.handler)
        server.on('request', (req, res) => {
          const url = new URL(req.url ?? '/', 'http://127.0.0.1')
          if (url.pathname === route.path || url.pathname.startsWith(`${route.path}/`)) {
            route.handler(req, res)
          }
        })
        return () => { routes.delete(route.path) }
      },
    })
    await ctx.plugin(BotRoster, { statePath })
    const origin = `http://127.0.0.1:${String(port)}`
    const json = async (path: string, init?: RequestInit) => {
      const response = await fetch(`${origin}${path}`, init)
      const text = await response.text()
      return { status: response.status, body: text.length === 0 ? undefined : JSON.parse(text) as unknown }
    }
    expect((await json('/grokbot/roster')).status).toBe(200)
    const created = await json('/grokbot/roster/bots', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Alpha' }),
    })
    expect(created.status).toBe(201)
    const id = (created.body as { id: string }).id
    const other = await json('/grokbot/roster/bots', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Beta' }),
    })
    const otherId = (other.body as { id: string }).id
    expect((await json(`/grokbot/roster/bots/${id}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pinned: true }),
    })).status).toBe(200)
    expect((await json(`/grokbot/roster/bots/${id}/duplicate`, { method: 'POST' })).status).toBe(201)
    const group = await json('/grokbot/roster/groups', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Pair', memberIds: [id, otherId] }),
    })
    expect(group.status).toBe(201)
    const groupId = (group.body as { id: string }).id
    expect((await json(`/grokbot/roster/groups/${groupId}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hidden: true, memberIds: [id, otherId], name: 'Pair', title: 'Desk' }),
    })).status).toBe(200)
    expect((await json(`/grokbot/roster/groups/${groupId}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pinned: false }),
    })).status).toBe(200)
    expect((await json(`/grokbot/roster/groups/${groupId}`, { method: 'PUT' })).status).toBe(404)
    expect((await json(`/grokbot/roster/groups/${groupId}`, { method: 'DELETE' })).status).toBe(204)
    expect((await json(`/grokbot/roster/bots/${id}`, { method: 'DELETE' })).status).toBe(204)
    expect((await json('/grokbot/roster/nope')).status).toBe(404)
    expect((await json('/grokbot/roster/bots', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({}),
    })).status).toBe(400)
    expect((await json('/grokbot/roster/bots', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{',
    })).status).toBe(500)
    expect((await json('/grokbot/roster/groups', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'x', memberIds: [1] }),
    })).status).toBe(400)
    expect((await json(`/grokbot/roster/groups/${otherId}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ memberIds: [1] }),
    })).status).toBe(400)
    expect((await json('/grokbot/roster/bots', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 1 }),
    })).status).toBe(400)
    expect((await json('/grokbot/roster/groups', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '[]',
    })).status).toBe(400)
    expect((await json('/grokbot/roster/bots', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: 'null',
    })).status).toBe(400)
    expect((await json(`/grokbot/roster/bots/${otherId}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 1 }),
    })).status).toBe(400)
    expect((await json(`/grokbot/roster/bots/${otherId}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pinned: 'yes' }),
    })).status).toBe(400)
    expect((await json(`/grokbot/roster/bots/${otherId}`, { method: 'PUT' })).status).toBe(404)
    expect((await json(`/grokbot/roster/bots/${otherId}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: 'null',
    })).status).toBe(400)
    expect((await json(`/grokbot/roster/groups/${otherId}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: 'null',
    })).status).toBe(400)
    expect((await json('/grokbot/roster/groups', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: 'null',
    })).status).toBe(400)
    expect((await json(`/grokbot/roster/bots/${otherId}`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Lead', description: 'd', job: 'j', avatar: 'a', sessionId: 's' }),
    })).status).toBe(200)
    expect((await json('/grokbot/roster/groups', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Named', memberIds: [id, otherId], title: 'Desk' }),
    })).status).toBe(400)
    expect((await json('/grokbot/roster/bots', { method: 'POST' })).status).toBe(400)
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error)
          return
        }
        resolve()
      })
    })
    expect(RosterError).toBeDefined()
    vi.unstubAllGlobals()
  }, 30_000)

  it('creates a Bot with title, job, and description over HTTP', async () => {
    const statePath = await tmpState()
    const ctx = new Context()
    context = ctx
    const server = createServer()
    await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve) })
    const port = (server.address() as { port: number }).port
    ctx.provide('webServer', {
      register: (route: { path: string; handler: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void }) => {
        server.on('request', (req, res) => {
          const url = new URL(req.url ?? '/', 'http://127.0.0.1')
          if (url.pathname === route.path || url.pathname.startsWith(`${route.path}/`)) route.handler(req, res)
        })
        return () => {}
      },
    })
    await ctx.plugin(BotRoster, { statePath })
    const origin = `http://127.0.0.1:${String(port)}`
    const response = await fetch(`${origin}/grokbot/roster/bots`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Rails',
        title: 'Rails specialist',
        job: 'Rails engineer',
        description: 'Owns models, migrations, Hotwire, and RSpec.',
        avatar: 'a.png',
      }),
    })
    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({
      name: 'Rails',
      title: 'Rails specialist',
      job: 'Rails engineer',
      description: 'Owns models, migrations, Hotwire, and RSpec.',
      avatar: 'a.png',
    })
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error)
          return
        }
        resolve()
      })
    })
  })

  it('treats a missing URL or method as GET /', async () => {
    const statePath = await tmpState()
    const ctx = new Context()
    context = ctx
    let handler!: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void
    ctx.provide('webServer', {
      register: (route: { handler: typeof handler }) => {
        handler = route.handler
        return () => {}
      },
    })
    await ctx.plugin(BotRoster, { statePath })
    let status = 0
    const res = {
      writeHead(next: number) { status = next },
      end() {},
    } as unknown as import('node:http').ServerResponse
    handler(Readable.from([]) as unknown as import('node:http').IncomingMessage, res)
    await vi.waitFor(() => { expect(status).toBe(404) })
    status = 0
    const post = Readable.from(['{"name":"Zed"}']) as unknown as import('node:http').IncomingMessage
    post.url = '/grokbot/roster/bots'
    post.method = 'POST'
    handler(post, res)
    await vi.waitFor(() => { expect(status).toBe(201) })
    const bad = Readable.from([1]) as unknown as import('node:http').IncomingMessage
    bad.url = '/grokbot/roster/bots'
    bad.method = 'POST'
    handler(bad, res)
    await vi.waitFor(() => { expect(status).toBe(500) })
    const boom = Readable.from([]) as unknown as import('node:http').IncomingMessage
    boom.url = '/grokbot/roster/bots'
    boom.method = 'POST'
    boom[Symbol.asyncIterator] = async function* () { throw 'boom' }
    handler(boom, res)
    await vi.waitFor(() => { expect(status).toBe(500) })
  })
})

describe('create_bot tool', () => {
  it('persists name, title, job, and description and lists visible Bots', async () => {
    const statePath = await tmpState()
    const ctx = new Context()
    context = ctx
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(BotRoster, { statePath })
    expect(ctx.tools.get('create_bot')?.description).toBe(CREATE_BOT_DESCRIPTION)
    expect(ctx.tools.get('create_bot')?.presentCall?.({ name: 'Rails' })?.title).toBe('Create Bot: Rails')
    const created = await ctx.tools.execute({
      signal: new AbortController().signal,
      callId: CallId('create-bot'),
      name: 'create_bot',
      arguments: {
        name: 'Rails',
        title: 'Rails specialist',
        job: 'Rails engineer',
        description: 'Owns models, migrations, Hotwire, and RSpec.',
      },
    })
    expect(created.isError).toBe(false)
    if (created.isError) throw new Error('expected create_bot to succeed')
    expect(created.value).toEqual({
      result: 'Created Rails on the roster. Visible Bots: Rails.',
    })
    const snapshot = await ctx.bots.snapshot()
    expect(snapshot.bots[0]).toMatchObject({
      name: 'Rails',
      title: 'Rails specialist',
      job: 'Rails engineer',
      description: 'Owns models, migrations, Hotwire, and RSpec.',
      sessionId: '',
    })
    await ctx.bots.patchBot(snapshot.bots[0]!.id, { hidden: true })
    const namedOnly = await ctx.tools.execute({
      signal: new AbortController().signal,
      callId: CallId('create-bot-name'),
      name: 'create_bot',
      arguments: { name: 'Studio' },
    })
    expect(namedOnly.isError).toBe(false)
    if (namedOnly.isError) throw new Error('expected create_bot to succeed')
    expect(namedOnly.value).toEqual({
      result: 'Created Studio on the roster. Visible Bots: Studio.',
    })
    const blank = await ctx.tools.execute({
      signal: new AbortController().signal,
      callId: CallId('create-bot-blank'),
      name: 'create_bot',
      arguments: { name: '  ' },
    })
    expect(blank.isError).toBe(true)
  })
})
