import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include from '@deepseek-ai/cordis-plugin-include'
import { CallId } from '@deepseek-ai/dsh-llm'
import { defineTool } from '@deepseek-ai/dsh-tools'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import InvariantRegistry from '@deepseek-ai/dsh-invariants'
import { SettingsProvider } from '@deepseek-ai/dsh-settings'
import type { SettingsNamespace } from '@deepseek-ai/dsh-settings'
import * as AutoReview from '../src/index.ts'
import { AUTO_REVIEW_NAMESPACE } from '../src/index.ts'
import * as AutoReviewInvariant from '../src/invariant.ts'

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

function ping() {
  return defineTool({
    name: 'ping',
    description: 'Ping.',
    parameters: {},
    output: {
      schema: { type: 'object', additionalProperties: false, properties: { ok: { type: 'boolean', required: true } } },
      render: () => [{ type: 'text', text: 'ok' }],
    },
    execute: () => Promise.resolve({ ok: true }),
  })
}

describe('auto-review plugin', () => {
  it('asks on a Require rule through the real tool pipeline', async () => {
    const ctx = new Context()
    context = ctx
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(AutoReview, {
      rules: [{ id: 'r', tool: 'ping', action: 'require' }],
      localToolPermission: 'always',
    })
    ctx.tools.register(ping())
    const result = await ctx.tools.execute({
      signal: new AbortController().signal,
      callId: CallId('ping'),
      name: 'ping',
      arguments: {},
    })
    expect(result.isError).toBe(true)
    expect(result.content.map(block => 'text' in block ? block.text : '').join('')).toMatch(/approval/i)
  })

  it('allows an unmatched tool through next()', async () => {
    const ctx = new Context()
    context = ctx
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(AutoReview, { rules: [], localToolPermission: 'always' })
    ctx.tools.register(ping())
    const result = await ctx.tools.execute({
      signal: new AbortController().signal,
      callId: CallId('ping-ok'),
      name: 'ping',
      arguments: {},
    })
    expect(result.isError).toBe(false)
  })

  it('registers the empty invariant companion', async () => {
    const ctx = new Context()
    context = ctx
    await ctx.plugin(InvariantRegistry, { enabled: true })
    await expect(ctx.plugin(AutoReviewInvariant).await()).resolves.toBeDefined()
  })

  it('reloads Auto Review from settings updates', async () => {
    const ctx = new Context()
    context = ctx
    await ctx.plugin(MemorySettings)
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await ctx.plugin(AutoReview, { rules: [], localToolPermission: 'always' })
    ctx.tools.register(ping())
    await ctx.settings.update(AUTO_REVIEW_NAMESPACE, {
      localToolPermission: 'never',
      rules: [{ id: 'r', tool: 'ping', action: 'always-allow' }],
    })
    const result = await ctx.tools.execute({
      signal: new AbortController().signal,
      callId: CallId('ping-settings'),
      name: 'ping',
      arguments: {},
    })
    expect(result.isError).toBe(false)
  })
})

describe('auto-review Loader composition', () => {
  it('loads rules from cordis.yml', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-ar-loader-'))
    const configPath = join(root, 'cordis.yml')
    await writeFile(configPath, [
      "- name: '@deepseek-ai/dsh-system-prompt'",
      "- name: '@deepseek-ai/dsh-tools'",
      "- name: '@deepseek-ai/dsh-auto-review'",
      '  config:',
      '    localToolPermission: never',
      '    rules: []',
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
        if (specifier === '@deepseek-ai/dsh-auto-review') return AutoReview
        throw new Error(`unexpected ${specifier}`)
      },
    } as unknown as NonNullable<typeof ctx.loader.internal>
    await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configPath).href } })
    await ctx.loader.await()
    expect('default' in AutoReview).toBe(false)
    ctx.tools.register(defineTool({
      name: 'bash',
      description: 'Local shell.',
      parameters: {},
      output: {
        schema: { type: 'object', additionalProperties: false, properties: { ok: { type: 'boolean', required: true } } },
        render: () => [{ type: 'text', text: 'ok' }],
      },
      execute: () => Promise.resolve({ ok: true }),
    }))
    const result = await ctx.tools.execute({
      signal: new AbortController().signal,
      callId: CallId('bash'),
      name: 'bash',
      arguments: {},
    })
    expect(result.isError).toBe(true)
  }, 30_000)
})
