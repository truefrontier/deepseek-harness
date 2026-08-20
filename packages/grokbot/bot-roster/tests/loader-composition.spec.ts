import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import Include from '@deepseek-ai/cordis-plugin-include'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import BotRoster from '@deepseek-ai/dsh-bot-roster'

let root: string | undefined
let context: Context | undefined

afterEach(async () => {
  await context?.fiber.dispose()
  context = undefined
  if (root !== undefined) await rm(root, { recursive: true, force: true })
  root = undefined
})

describe('bot-roster real Loader composition through cordis.yml', () => {
  it('loads the roster from the entry config path and creates a Bot end to end', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-roster-loader-'))
    const statePath = join(root, 'grokbot-roster.json')
    const configPath = join(root, 'cordis.yml')
    await writeFile(configPath, [
      "- name: '@deepseek-ai/dsh-bot-roster'",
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
        if (specifier !== '@deepseek-ai/dsh-bot-roster') throw new Error(`unexpected Loader import: ${specifier}`)
        return BotRoster
      },
    } as unknown as NonNullable<typeof ctx.loader.internal>
    await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configPath).href } })
    await ctx.loader.await()
    const bot = await ctx.bots.addBot({ name: 'Alpha', job: 'Teammate' })
    expect(bot.name).toBe('Alpha')
    const stored = JSON.parse(await readFile(statePath, 'utf8')) as { bots: { name: string }[] }
    expect(stored.bots[0]?.name).toBe('Alpha')
    await ctx.fiber.dispose()
    expect(ctx.get('bots')).toBeUndefined()
  }, 30_000)

  it('registers create_bot through a real cordis.yml', async () => {
    root = await mkdtemp(join(tmpdir(), 'dsh-roster-loader-'))
    const statePath = join(root, 'grokbot-roster.json')
    const configPath = join(root, 'cordis.yml')
    await writeFile(configPath, [
      "- name: '@deepseek-ai/dsh-system-prompt'",
      "- name: '@deepseek-ai/dsh-tools'",
      "- name: '@deepseek-ai/dsh-bot-roster'",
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
        if (specifier === '@deepseek-ai/dsh-system-prompt') return SystemPrompt
        if (specifier === '@deepseek-ai/dsh-tools') return ToolRuntime
        if (specifier === '@deepseek-ai/dsh-bot-roster') return BotRoster
        throw new Error(`unexpected Loader import: ${specifier}`)
      },
    } as unknown as NonNullable<typeof ctx.loader.internal>
    await ctx.loader.create({ name: 'cordis:include', config: { path: pathToFileURL(configPath).href } })
    await ctx.loader.await()
    expect(ctx.tools.schemas().some(schema => schema.name === 'create_bot')).toBe(true)
  }, 30_000)
})
