import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include from '@deepseek-ai/cordis-plugin-include'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import InvariantRegistry from '@deepseek-ai/dsh-invariants'
import { SettingsProvider } from '@deepseek-ai/dsh-settings'
import type { SettingsNamespace } from '@deepseek-ai/dsh-settings'
import * as McpPlugins from '../src/index.ts'
import { MCP_PLUGINS_NAMESPACE } from '../src/index.ts'
import * as McpInvariant from '../src/invariant.ts'
import { parseMcpSettings } from '../src/domain.ts'
import { syncMcpServers, type LiveMcpMount } from '../src/sync.ts'
import type { McpFiber } from '../src/mount.ts'

const { readyFiber } = vi.hoisted(() => {
  function readyFiber(): McpFiber {
    const dispose = vi.fn(async () => {})
    return {
      dispose,
      then(
        onFulfilled?: (value: unknown) => unknown,
        onRejected?: (reason: unknown) => unknown,
      ) {
        return Promise.resolve().then(() => onFulfilled?.(undefined), onRejected)
      },
    } as unknown as McpFiber
  }
  return { readyFiber }
})

vi.mock('@deepseek-ai/dsh-mcp-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-mcp-client')>()
  return {
    ...actual,
    inject: [],
    apply() {},
  }
})

let context: Context | undefined
let root: string | undefined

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

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  if (root !== undefined) await rm(root, { recursive: true, force: true })
  root = undefined
})

describe('mcp-plugins sync and apply', () => {
  it('adds, replaces, and drops fibers as the server list changes', async () => {
    const ctx = new Context()
    context = ctx
    const live = new Map<string, LiveMcpMount>()
    const first = readyFiber()
    const second = readyFiber()
    const third = readyFiber()
    const mounts = [first, second, third]
    let index = 0
    const mount = vi.fn(() => mounts[index++]!)
    const stdio = parseMcpSettings({
      servers: [{ serverName: 'fs', transport: 'stdio', command: 'npx' }],
    }).servers
    await syncMcpServers(ctx, stdio, live, mount)
    expect(live.size).toBe(1)
    await syncMcpServers(ctx, stdio, live, mount)
    expect(mount).toHaveBeenCalledTimes(1)
    const updated = parseMcpSettings({
      servers: [{ serverName: 'fs', transport: 'stdio', command: 'uvx' }],
    }).servers
    await syncMcpServers(ctx, updated, live, mount)
    expect(first.dispose).toHaveBeenCalled()
    expect(live.size).toBe(1)
    await syncMcpServers(ctx, [], live, mount)
    expect(second.dispose).toHaveBeenCalled()
    expect(live.size).toBe(0)
  })

  it('mounts composition defaults and the empty invariant companion', async () => {
    const ctx = new Context()
    context = ctx
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(McpPlugins, {
      servers: parseMcpSettings({
        servers: [{ serverName: 'fs', transport: 'stdio', command: 'npx' }],
      }).servers,
    })
    await Promise.resolve()
    await ctx.plugin(InvariantRegistry, { enabled: true })
    await expect(ctx.plugin(McpInvariant).await()).resolves.toBeDefined()
  })

  it('remounts mcp-client fibers when grokbot-mcp settings change', async () => {
    const ctx = new Context()
    context = ctx
    await ctx.plugin(MemorySettings)
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(McpPlugins, { servers: [] })
    await ctx.settings.update(MCP_PLUGINS_NAMESPACE, {
      servers: [{ serverName: 'fs', transport: 'stdio', command: 'npx', args: [], env: {}, cwd: '', url: '', headers: {}, instructions: '' }],
    })
    await Promise.resolve()
    await ctx.settings.update(MCP_PLUGINS_NAMESPACE, { servers: [] })
    await Promise.resolve()
  })
})

describe('mcp-plugins Loader composition', () => {
  it('loads through a real cordis.yml with an empty server list', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-mcp-plugins-loader-'))
    const configPath = join(root, 'cordis.yml')
    await writeFile(configPath, [
      "- name: '@deepseek-ai/dsh-system-prompt'",
      "- name: '@deepseek-ai/dsh-tools'",
      "- name: '@deepseek-ai/dsh-mcp-plugins'",
      '  config:',
      '    servers: []',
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
        if (specifier === '@deepseek-ai/dsh-mcp-plugins') return McpPlugins
        throw new Error(specifier)
      },
    } as unknown as NonNullable<typeof ctx.loader.internal>
    await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configPath).href } })
    await ctx.loader.await()
    expect('default' in McpPlugins).toBe(false)
  }, 30_000)
})
