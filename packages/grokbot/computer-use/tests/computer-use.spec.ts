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
import { CallId } from '@deepseek-ai/dsh-llm'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import InvariantRegistry from '@deepseek-ai/dsh-invariants'
import { SettingsProvider } from '@deepseek-ai/dsh-settings'
import type { SettingsNamespace } from '@deepseek-ai/dsh-settings'
import ComputerUseRuntime, { COMPUTER_SETTINGS_NAMESPACE, ComputerUseError } from '../src/index.ts'
import * as ComputerInvariant from '../src/invariant.ts'
import type { DesktopComputer } from '../src/domain.ts'

let context: Context | undefined
let root: string | undefined

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  if (root !== undefined) await rm(root, { recursive: true, force: true })
  root = undefined
})

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

class MemorySettings extends SettingsProvider {
  doc: Record<string, unknown> = {}
  get writable(): boolean { return true }
  protected load(): Promise<Record<string, unknown>> {
    return Promise.resolve(structuredClone(this.doc))
  }
  protected persist(ns: SettingsNamespace, section: Record<string, unknown>): Promise<void> {
    this.doc = { ...this.doc, [ns]: structuredClone(section) }
    return Promise.resolve()
  }
}

function mockDesktop(overrides: Partial<DesktopComputer> = {}): DesktopComputer & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    async screenshot() { calls.push('screenshot'); return PNG },
    async click(x, y, button) { calls.push(`click:${String(x)},${String(y)},${button}`) },
    async type(text) { calls.push(`type:${text}`) },
    async scroll(x, y, dx, dy) { calls.push(`scroll:${String(x)},${String(y)},${String(dx)},${String(dy)}`) },
    async wait(ms) { calls.push(`wait:${String(ms)}`) },
    ...overrides,
  }
}

describe('computer-use runtime', () => {
  it('runs each action, stores a live frame, and pauses during takeover', async () => {
    const ctx = new Context()
    context = ctx
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(ComputerUseRuntime)
    const desktop = mockDesktop()
    ctx.computerUse.setDesktop(desktop)
    expect(await ctx.computerUse.run({ action: 'screenshot' })).toContain('1×1')
    ctx.computerUse.setDesktop(mockDesktop({
      screenshot: async () => Buffer.from([0, 1, 2]),
    }))
    expect(await ctx.computerUse.run({ action: 'screenshot' })).not.toContain('×')
    expect(await ctx.computerUse.run({ action: 'click', x: 1, y: 1, button: 'left' })).toContain('left')
    expect(ctx.tools.get('computer_use')?.presentCall?.({ action: 'click' })?.title).toBe('Computer: click')
    expect(await ctx.computerUse.run({ action: 'scroll', x: 1, y: 1 })).toContain('Scrolled')
    expect(await ctx.computerUse.run({ action: 'type', text: 'hi' })).toContain('Typed 2')
    expect(await ctx.computerUse.run({ action: 'scroll', x: 1, y: 1, deltaX: 0, deltaY: 1 })).toContain('Scrolled')
    expect(await ctx.computerUse.run({ action: 'wait', durationMs: 0 })).toContain('Waited 0')
    ctx.computerUse.setTakeover(true)
    await expect(ctx.computerUse.run({ action: 'screenshot' })).rejects.toThrow(/takeover/)
    ctx.computerUse.setTakeover(false)
    const result = await ctx.tools.execute({
      signal: new AbortController().signal,
      callId: CallId('cu'),
      name: 'computer_use',
      arguments: { action: 'screenshot' },
    })
    expect(result.isError).toBe(false)
    expect(desktop.calls.filter(call => call === 'screenshot')).toHaveLength(1)
  })

  it('registers the empty invariant companion', async () => {
    const ctx = new Context()
    context = ctx
    await ctx.plugin(InvariantRegistry, { enabled: true })
    await expect(ctx.plugin(ComputerInvariant).await()).resolves.toBeDefined()
  })

  it('applies grokbot-computer settings updates', async () => {
    const ctx = new Context()
    context = ctx
    await ctx.plugin(MemorySettings)
    await ctx.plugin(ComputerUseRuntime)
    await ctx.settings.update(COMPUTER_SETTINGS_NAMESPACE, { template: 'desktop' })
  })
})

describe('computer-use HTTP and e2b desktop', () => {
  it('serves the live PNG and recover/reset/takeover routes', async () => {
    const ctx = new Context()
    context = ctx
    const recover = vi.fn(async () => ({}))
    const reset = vi.fn(async () => ({}))
    ctx.provide('e2b', { recover, reset, getSandbox: async () => ({ screenshot: async () => PNG, commands: { run: vi.fn() } }) })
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
    await ctx.plugin(ComputerUseRuntime)
    ctx.computerUse.setDesktop(mockDesktop())
    await ctx.computerUse.run({ action: 'screenshot' })
    const origin = `http://127.0.0.1:${String(port)}`
    const frame = await fetch(`${origin}/grokbot/computer/frame`)
    expect(frame.headers.get('content-type')).toBe('image/png')
    expect((await frame.arrayBuffer()).byteLength).toBeGreaterThan(0)
    expect((await fetch(`${origin}/grokbot/computer/takeover`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ active: true }),
    })).status).toBe(200)
    expect(ctx.computerUse.takeover).toBe(true)
    expect((await fetch(`${origin}/grokbot/computer/recover`, { method: 'POST' })).status).toBe(200)
    expect((await fetch(`${origin}/grokbot/computer/reset`, { method: 'POST' })).status).toBe(200)
    expect((await fetch(`${origin}/grokbot/computer/nope`)).status).toBe(404)
    expect((await fetch(`${origin}/grokbot/computer/takeover`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{',
    })).status).toBe(500)
    expect((await fetch(`${origin}/grokbot/computer/takeover`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    })).status).toBe(200)
    expect(ctx.computerUse.takeover).toBe(false)
    expect(recover).toHaveBeenCalled()
    expect(reset).toHaveBeenCalled()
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

  it('drives the default e2b desktop and fails loud without a sandbox', async () => {
    const ctx = new Context()
    context = ctx
    const run = vi.fn(async () => ({}))
    ctx.provide('e2b', {
      getSandbox: async () => ({ screenshot: async () => Uint8Array.from(PNG), commands: { run } }),
    })
    await ctx.plugin(ComputerUseRuntime)
    expect(await ctx.computerUse.run({ action: 'screenshot' })).toContain('screenshot')
    expect(await ctx.computerUse.run({ action: 'click', x: 1, y: 2, button: 'middle' })).toContain('Clicked')
    expect(await ctx.computerUse.run({ action: 'click', x: 1, y: 2, button: 'right' })).toContain('right')
    expect(await ctx.computerUse.run({ action: 'click', x: 1, y: 2 })).toContain('left')
    expect(await ctx.computerUse.run({ action: 'type', text: "a'b" })).toContain('Typed')
    expect(await ctx.computerUse.run({ action: 'scroll', x: 1, y: 1, deltaY: -1 })).toContain('Scrolled')
    expect(await ctx.computerUse.run({ action: 'scroll', x: 1, y: 1, deltaY: 1 })).toContain('Scrolled')
    expect(await ctx.computerUse.run({ action: 'wait', durationMs: 0 })).toContain('Waited')
    expect(run).toHaveBeenCalled()

    const noShot = new Context()
    context = noShot
    noShot.provide('e2b', { getSandbox: async () => ({ commands: { run: vi.fn() } }) })
    await noShot.plugin(ComputerUseRuntime)
    await expect(noShot.computerUse.run({ action: 'screenshot' })).rejects.toThrow(/no desktop screenshot/)

    const bare = new Context()
    context = bare
    await bare.plugin(ComputerUseRuntime)
    await expect(bare.computerUse.run({ action: 'screenshot' })).rejects.toThrow(/ctx.e2b/)
    await expect(bare.computerUse.run({ action: 'click', x: 1, y: 1 })).rejects.toThrow(/ctx.e2b/)
  })

  it('rejects recover/reset when e2b is absent', async () => {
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
    await ctx.plugin(ComputerUseRuntime)
    const origin = `http://127.0.0.1:${String(port)}`
    const emptyFrame = await fetch(`${origin}/grokbot/computer/frame`)
    expect(emptyFrame.status).toBe(200)
    expect(emptyFrame.headers.get('content-type')).toBe('image/png')
    expect((await fetch(`${origin}/grokbot/computer/recover`, { method: 'POST' })).status).toBe(400)
    expect((await fetch(`${origin}/grokbot/computer/reset`, { method: 'POST' })).status).toBe(400)
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error)
          return
        }
        resolve()
      })
    })
    expect(ComputerUseError).toBeDefined()
  }, 30_000)

  it('maps non-domain recover failures to HTTP 500', async () => {
    const ctx = new Context()
    context = ctx
    ctx.provide('e2b', { recover: async () => { throw 'boom' }, reset: async () => ({}) })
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
    await ctx.plugin(ComputerUseRuntime)
    const origin = `http://127.0.0.1:${String(port)}`
    expect((await fetch(`${origin}/grokbot/computer/takeover`, { method: 'POST' })).status).toBe(200)
    expect((await fetch(`${origin}/grokbot/computer/recover`, { method: 'POST' })).status).toBe(500)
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

  it('treats a missing URL or method as GET / and accepts string request chunks', async () => {
    const ctx = new Context()
    context = ctx
    let handler!: (req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void
    ctx.provide('webServer', {
      register: (route: { handler: typeof handler }) => {
        handler = route.handler
        return () => {}
      },
    })
    await ctx.plugin(ComputerUseRuntime)
    const collect = () => {
      let status = 0
      let body = ''
      const res = {
        writeHead(next: number) { status = next },
        end(chunk?: string | Buffer) { body = chunk === undefined ? '' : String(chunk) },
      }
      return { res: res as unknown as import('node:http').ServerResponse, status: () => status, body: () => body }
    }
    const missing = collect()
    const missingReq = Readable.from([]) as unknown as import('node:http').IncomingMessage
    handler(missingReq, missing.res)
    await vi.waitFor(() => { expect(missing.status()).toBe(404) })
    const stringBody = collect()
    const req = Readable.from(['{"active":true}']) as unknown as import('node:http').IncomingMessage
    req.url = '/grokbot/computer/takeover'
    req.method = 'POST'
    handler(req, stringBody.res)
    await vi.waitFor(() => { expect(stringBody.status()).toBe(200) })
    expect(ctx.computerUse.takeover).toBe(true)
    const bad = collect()
    const badReq = Readable.from([1]) as unknown as import('node:http').IncomingMessage
    badReq.url = '/grokbot/computer/takeover'
    badReq.method = 'POST'
    handler(badReq, bad.res)
    await vi.waitFor(() => { expect(bad.status()).toBe(500) })
  })
})

describe('computer-use Loader composition', () => {
  it('registers computer_use through a real cordis.yml', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-cu-loader-'))
    const configPath = join(root, 'cordis.yml')
    await writeFile(configPath, [
      "- name: '@deepseek-ai/dsh-system-prompt'",
      "- name: '@deepseek-ai/dsh-tools'",
      "- name: '@deepseek-ai/dsh-computer-use'",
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
        if (specifier === '@deepseek-ai/dsh-system-prompt') return SystemPrompt
        if (specifier === '@deepseek-ai/dsh-tools') return ToolRuntime
        if (specifier === '@deepseek-ai/dsh-computer-use') return ComputerUseRuntime
        throw new Error(`unexpected Loader import: ${specifier}`)
      },
    } as unknown as NonNullable<typeof ctx.loader.internal>
    await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configPath).href } })
    await ctx.loader.await()
    expect(ctx.tools.schemas().some(schema => schema.name === 'computer_use')).toBe(true)
  }, 30_000)
})
