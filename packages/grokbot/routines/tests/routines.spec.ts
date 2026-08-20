import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include from '@deepseek-ai/cordis-plugin-include'
import InvariantRegistry from '@deepseek-ai/dsh-invariants'
import RoutineRuntime from '../src/index.ts'
import * as RoutineInvariant from '../src/invariant.ts'

let context: Context | undefined
let root: string | undefined

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  if (root !== undefined) await rm(root, { recursive: true, force: true })
  root = undefined
})

async function tmpState(): Promise<string> {
  return join(await mkdtemp(join(tmpdir(), 'dsh-routines-')), 'routines.json')
}

describe('routine runtime', () => {
  it('skips when no agent is live and delivers a follow-up when one is', async () => {
    const statePath = await tmpState()
    const ctx = new Context()
    context = ctx
    const followup = vi.fn()
    const agents: { id: string; followup: typeof followup }[] = []
    ctx.provide('bots', {
      snapshot: async () => ({ bots: [{ id: 'bot-1', sessionId: 'sess-1' }], groups: [] }),
    })
    ctx.provide('agents', { list: () => agents })
    await ctx.plugin(RoutineRuntime, { statePath })
    const routine = await ctx.routines.add({
      botId: 'bot-1', title: 'Pulse', prompt: 'Check in', kind: 'every', everySeconds: 3600,
    })
    await ctx.routines.fire(routine.id)
    expect((await ctx.routines.snapshot())[0]?.lastRuns[0]?.status).toBe('skipped')
    agents.push({ id: 'sess-1', followup })
    await ctx.routines.fire(routine.id)
    expect(followup).toHaveBeenCalled()
    await ctx.routines.setEnabled(routine.id, false)
    await ctx.routines.removeForBot('bot-1')
    expect(await ctx.routines.snapshot()).toHaveLength(0)
  })

  it('skips when the Bot is missing from the roster or agents have no matching session', async () => {
    const statePath = await tmpState()
    const ctx = new Context()
    context = ctx
    ctx.provide('agents', { list: () => [{ id: 'sess-1', followup: vi.fn() }] })
    await ctx.plugin(RoutineRuntime, { statePath })
    const routine = await ctx.routines.add({
      botId: 'bot-1', title: 'Pulse', prompt: 'Check in', kind: 'every', everySeconds: 3600,
    })
    await ctx.routines.fire(routine.id)
    expect((await ctx.routines.snapshot())[0]?.lastRuns[0]?.status).toBe('skipped')
    await ctx.fiber.dispose()
    const withBots = new Context()
    context = withBots
    withBots.provide('bots', {
      snapshot: async () => ({ bots: [{ id: 'other', sessionId: 'sess-1' }], groups: [] }),
    })
    withBots.provide('agents', { list: () => [{ id: 'sess-1', followup: vi.fn() }] })
    await withBots.plugin(RoutineRuntime, { statePath: await tmpState() })
    const other = await withBots.routines.add({
      botId: 'bot-1', title: 'Pulse', prompt: 'Check in', kind: 'every', everySeconds: 3600,
    })
    await withBots.routines.fire(other.id)
    expect((await withBots.routines.snapshot())[0]?.lastRuns[0]?.status).toBe('skipped')
  })

  it('skips when agents or bots are missing and rejects unknown ids', async () => {
    const statePath = await tmpState()
    const ctx = new Context()
    context = ctx
    await ctx.plugin(RoutineRuntime, { statePath })
    const routine = await ctx.routines.add({
      botId: 'bot-1', title: 'Pulse', prompt: 'Check in', kind: 'every', everySeconds: 3600,
    })
    await ctx.routines.fire(routine.id)
    expect((await ctx.routines.snapshot())[0]?.lastRuns[0]?.status).toBe('skipped')
    await expect(ctx.routines.fire('missing')).rejects.toThrow(/unknown routine/)
    await ctx.fiber.dispose()
    const dir = await mkdtemp(join(tmpdir(), 'dsh-routines-dir-'))
    const broken = new Context()
    context = broken
    await broken.plugin(RoutineRuntime, { statePath: dir })
    await expect(broken.routines.snapshot()).rejects.toThrow()
  })

  it('records an error run when follow-up throws', async () => {
    const statePath = await tmpState()
    const ctx = new Context()
    context = ctx
    ctx.provide('bots', {
      snapshot: async () => ({ bots: [{ id: 'bot-1', sessionId: 'sess-1' }], groups: [] }),
    })
    const followup = vi.fn()
      .mockImplementationOnce(() => { throw 'nope' })
      .mockImplementationOnce(() => { throw new Error('nope') })
    ctx.provide('agents', { list: () => [{ id: 'sess-1', followup }] })
    await ctx.plugin(RoutineRuntime, { statePath })
    const routine = await ctx.routines.add({
      botId: 'bot-1', title: 'Pulse', prompt: 'Check in', kind: 'every', everySeconds: 3600,
    })
    await ctx.routines.fire(routine.id)
    await ctx.routines.fire(routine.id)
    expect((await ctx.routines.snapshot())[0]?.lastRuns.map(run => run.status)).toEqual(['error', 'error'])
  })

  it('registers the empty invariant companion', async () => {
    const ctx = new Context()
    context = ctx
    await ctx.plugin(InvariantRegistry, { enabled: true })
    await expect(ctx.plugin(RoutineInvariant).await()).resolves.toBeDefined()
  })

  it('rearms after the host timer fires', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const statePath = await tmpState()
    const ctx = new Context()
    context = ctx
    const followup = vi.fn()
    ctx.provide('bots', {
      snapshot: async () => ({ bots: [{ id: 'bot-1', sessionId: 'sess-1' }], groups: [] }),
    })
    ctx.provide('agents', { list: () => [{ id: 'sess-1', followup }] })
    await ctx.plugin(RoutineRuntime, { statePath })
    await ctx.routines.add({
      botId: 'bot-1', title: 'Pulse', prompt: 'Check in', kind: 'every', everySeconds: 1,
    })
    await vi.advanceTimersByTimeAsync(1000)
    await Promise.resolve()
    await Promise.resolve()
    expect(followup).toHaveBeenCalled()
    vi.useRealTimers()
  })
})

describe('routines HTTP and loader', () => {
  it('serves CRUD and test-run over /grokbot/routines', async () => {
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
    await ctx.plugin(RoutineRuntime, { statePath })
    const origin = `http://127.0.0.1:${String(port)}`
    const created = await fetch(`${origin}/grokbot/routines`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ botId: 'b', title: 'Pulse', prompt: 'hi', kind: 'every', everySeconds: 3600 }),
    })
    expect(created.status).toBe(201)
    const id = ((await created.json()) as { id: string }).id
    expect((await fetch(`${origin}/grokbot/routines`)).status).toBe(200)
    expect((await fetch(`${origin}/grokbot/routines/${id}/run`, { method: 'POST' })).status).toBe(200)
    expect((await fetch(`${origin}/grokbot/routines/${id}/disable`, { method: 'POST' })).status).toBe(200)
    expect((await fetch(`${origin}/grokbot/routines/${id}/enable`, { method: 'POST' })).status).toBe(200)
    expect((await fetch(`${origin}/grokbot/routines/${id}`, { method: 'DELETE' })).status).toBe(204)
    expect((await fetch(`${origin}/grokbot/routines/nope`)).status).toBe(404)
    expect((await fetch(`${origin}/grokbot/routines`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    })).status).toBe(400)
    expect((await fetch(`${origin}/grokbot/routines`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{',
    })).status).toBe(500)
    expect((await fetch(`${origin}/grokbot/routines`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        botId: 'b', title: 'Calendar', prompt: 'hi', kind: 'at',
        timezone: 'UTC', weekday: 1, hour: 9, minute: 30,
      }),
    })).status).toBe(201)
    expect((await fetch(`${origin}/grokbot/routines/missing/run`, { method: 'POST' })).status).toBe(400)
    expect((await fetch(`${origin}/grokbot/routines/${id}/nope`, { method: 'POST' })).status).toBe(404)
    expect((await fetch(`${origin}/grokbot/routines`, { method: 'POST' })).status).toBe(400)
    expect((await fetch(`${origin}/grokbot/routines`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: 'null',
    })).status).toBe(400)
    expect((await fetch(`${origin}/grokbot/routines`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ botId: 'b', title: 't', prompt: 'p', kind: 'nope' }),
    })).status).toBe(400)
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error)
          return
        }
        resolve()
      })
    })
  }, 30_000)

  it('treats a missing URL or method as GET /', async () => {
    const ctx = new Context()
    context = ctx
    let handler!: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void
    ctx.provide('webServer', {
      register: (route: { handler: typeof handler }) => {
        handler = route.handler
        return () => {}
      },
    })
    await ctx.plugin(RoutineRuntime, { statePath: await tmpState() })
    let status = 0
    const res = {
      writeHead(next: number) { status = next },
      end() {},
    } as unknown as import('node:http').ServerResponse
    handler(Readable.from([]) as unknown as import('node:http').IncomingMessage, res)
    await vi.waitFor(() => { expect(status).toBe(404) })
    const post = Readable.from(['{"botId":"b","title":"t","prompt":"p","kind":"every","everySeconds":2}']) as unknown as import('node:http').IncomingMessage
    post.url = '/grokbot/routines'
    post.method = 'POST'
    handler(post, res)
    await vi.waitFor(() => { expect(status).toBe(201) })
    const bad = Readable.from([1]) as unknown as import('node:http').IncomingMessage
    bad.url = '/grokbot/routines'
    bad.method = 'POST'
    handler(bad, res)
    await vi.waitFor(() => { expect(status).toBe(500) })
    const boom = Readable.from([]) as unknown as import('node:http').IncomingMessage
    boom.url = '/grokbot/routines'
    boom.method = 'POST'
    boom[Symbol.asyncIterator] = async function* () { throw 'boom' }
    handler(boom, res)
    await vi.waitFor(() => { expect(status).toBe(500) })
  })

  it('loads through a real cordis.yml', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-routines-loader-'))
    const statePath = join(root, 'routines.json')
    const configPath = join(root, 'cordis.yml')
    await writeFile(configPath, [
      "- name: '@deepseek-ai/dsh-routines'",
      '  config:',
      `    statePath: ${JSON.stringify(statePath)}`,
      '',
    ].join('\n'))
    const ctx = new Context()
    context = ctx
    ctx.baseUrl = pathToFileURL(root).href + '/'
    await ctx.plugin(Loader)
    ctx.loader.builtins.include = Include
    ctx.loader.internal = {
      version: 'v2',
      async import(specifier: string) {
        if (specifier !== '@deepseek-ai/dsh-routines') throw new Error(specifier)
        return RoutineRuntime
      },
    } as unknown as NonNullable<typeof ctx.loader.internal>
    await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configPath).href } })
    await ctx.loader.await()
    const routine = await ctx.routines.add({
      botId: 'b', title: 'Pulse', prompt: 'hi', kind: 'every', everySeconds: 3600,
    })
    expect(routine.title).toBe('Pulse')
  }, 30_000)
})
