/**
 * Named Bot roster (`ctx.bots`): durable Bots and 2–6-member groups, cap 50
 * combined, `create_bot`, persona injection on `agent/session-start`.
 * @module @deepseek-ai/dsh-bot-roster
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-host-webserver'
import {
  botInstructions, createBot, createGroup, deleteBot, deleteGroup, describeCreateBotResult,
  duplicateBot, emptyRoster, findBySession, groupInstructions, parseRoster, RosterError,
  serializeRoster, updateBot, updateGroup, type BotRecord, type CreateBotInput, type CreateGroupInput,
  type GroupRecord, type RosterState, type UpdateBotInput, type UpdateGroupInput,
} from './domain.ts'

export {
  BotId, GROUP_MAX, GROUP_MIN, GroupId, ROSTER_CAP, RosterError, botInstructions,
  createBot, createGroup, deleteBot, deleteGroup, describeCreateBotResult, duplicateBot,
  emptyRoster, findBot, findBySession, findGroup, groupInstructions, parseRoster, rosterSize,
  serializeRoster, updateBot, updateGroup,
} from './domain.ts'
export type {
  BotRecord, CreateBotInput, CreateGroupInput, GroupRecord, RosterState,
  UpdateBotInput, UpdateGroupInput,
} from './domain.ts'

/** Model-facing `create_bot` description. Pinned in the package README. */
export const CREATE_BOT_DESCRIPTION =
  'Create a named teammate Bot on the roster the human uses to open conversations. '
  + 'Set name, title, job, and description in one call. '
  + 'Use this when the human asks to add, hire, or create a teammate, specialist, or agent they can talk to later. '
  + 'Do not delegate that request to a nested specialist: nested specialists stay inside this chat and never appear on the roster.'

/** Plugin configuration. */
export interface Config {
  /** JSON persist path; default `$DSH_HOME/storages/grokbot-roster.json`. */
  statePath?: string
}

interface SchemaResolvedConfig extends Config {
  statePath: string
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    bots: BotRoster
  }
}

/**
 * Durable Bot roster. Hide does not pause routines; delete drops that Bot's
 * session binding and group membership, not the shared computer.
 */
export class BotRoster extends Service {
  static Config: z<Config> = z.object({
    statePath: z.string().default(dshHomePath('storages', 'grokbot-roster.json')),
  })

  private state: RosterState = emptyRoster()
  private readonly statePath: string
  private ready: Promise<void>

  /**
   * @param ctx - host context.
   * @param config - persist path.
   */
  constructor(ctx: Context, config: Config) {
    super(ctx, 'bots')
    this.statePath = (config as SchemaResolvedConfig).statePath
    this.ready = this.load()
    void this.ready.catch(() => {})
    ctx.on('agent/session-start', ({ agent }) => { this.injectPersona(agent) })
    ctx.inject(['tools'], (toolCtx) => {
      const dispose = toolCtx.tools.register(defineTool({
        name: 'create_bot',
        description: CREATE_BOT_DESCRIPTION,
        parameters: {
          name: {
            type: 'string',
            required: true,
            description: 'Display name.',
          },
          title: {
            type: 'string',
            description: 'Short roster title. Defaults to name.',
          },
          job: {
            type: 'string',
            description: "One-line role. Becomes Job: on that Bot's next session start.",
          },
          description: {
            type: 'string',
            description: 'Standing instructions for that Bot, injected on its next session start.',
          },
        },
        output: {
          schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
              result: { type: 'string', required: true },
            },
          },
          render: (_args, value) => [{ type: 'text', text: value.result }],
        },
        execute: async (raw) => {
          const bot = await this.addBot({
            name: raw.name,
            ...optionalString(raw, 'title'),
            ...optionalString(raw, 'job'),
            ...optionalString(raw, 'description'),
          })
          const snapshot = await this.snapshot()
          return {
            result: describeCreateBotResult(
              bot,
              snapshot.bots.filter(item => !item.hidden).map(item => item.name),
            ),
          }
        },
        presentCall: args => ({
          card: 'generic',
          title: `Create Bot: ${args.name}`,
          kind: 'other',
          rawInput: args,
        }),
      }))
      toolCtx.effect(() => dispose, 'bot-roster create_bot')
    })
    ctx.inject(['webServer'], (httpCtx) => {
      httpCtx.effect(
        () => httpCtx.webServer.register({
          kind: 'prefix',
          path: '/grokbot/roster',
          handler: (req, res) => { void this.handleHttp(req, res) },
        }),
        'bot-roster http',
      )
    })
  }

  /**
   * Snapshot the roster after the persist file loads.
   * @returns the current state.
   */
  async snapshot(): Promise<RosterState> {
    await this.ready
    return this.state
  }

  /**
   * Create a Bot.
   * @param input - identity fields.
   * @returns the created Bot.
   */
  async addBot(input: CreateBotInput): Promise<BotRecord> {
    await this.ready
    const result = createBot(this.state, input, Date.now())
    this.state = result.state
    await this.persist()
    return result.bot
  }

  /**
   * Duplicate a Bot without session history.
   * @param id - source Bot.
   * @returns the copy.
   */
  async duplicate(id: string): Promise<BotRecord> {
    await this.ready
    const result = duplicateBot(this.state, id, Date.now())
    this.state = result.state
    await this.persist()
    return result.bot
  }

  /**
   * Patch a Bot.
   * @param id - Bot id.
   * @param patch - fields to change.
   * @returns the updated Bot.
   */
  async patchBot(id: string, patch: UpdateBotInput): Promise<BotRecord> {
    await this.ready
    const result = updateBot(this.state, id, patch)
    this.state = result.state
    await this.persist()
    return result.bot
  }

  /**
   * Delete a Bot.
   * @param id - Bot id.
   */
  async removeBot(id: string): Promise<void> {
    await this.ready
    this.state = deleteBot(this.state, id)
    await this.persist()
  }

  /**
   * Create a group.
   * @param input - name and members.
   * @returns the group.
   */
  async addGroup(input: CreateGroupInput): Promise<GroupRecord> {
    await this.ready
    const result = createGroup(this.state, input, Date.now())
    this.state = result.state
    await this.persist()
    return result.group
  }

  /**
   * Patch a group.
   * @param id - group id.
   * @param patch - fields to change.
   * @returns the updated group.
   */
  async patchGroup(id: string, patch: UpdateGroupInput): Promise<GroupRecord> {
    await this.ready
    const result = updateGroup(this.state, id, patch)
    this.state = result.state
    await this.persist()
    return result.group
  }

  /**
   * Delete a group.
   * @param id - group id.
   */
  async removeGroup(id: string): Promise<void> {
    await this.ready
    this.state = deleteGroup(this.state, id)
    await this.persist()
  }

  private injectPersona(agent: Agent): void {
    const bound = findBySession(this.state, agent.id)
    if (bound === undefined) return
    const text = bound.kind === 'bot'
      ? botInstructions(bound.bot)
      : groupInstructions(this.state, bound.group)
    agent.inject(createUserMessage({
      content: [{ type: 'text', text }],
      source: { kind: 'plugin', plugin: 'bot-roster', form: 'instructions' },
    }))
  }

  private async load(): Promise<void> {
    let raw: string
    try {
      raw = await readFile(this.statePath, 'utf8')
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        this.state = emptyRoster()
        return
      }
      throw error
    }
    this.state = parseRoster(raw)
  }

  private async persist(): Promise<void> {
    await mkdir(dirname(this.statePath), { recursive: true })
    await writeFile(this.statePath, serializeRoster(this.state), 'utf8')
  }

  private async handleHttp(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      await this.ready
      const url = new URL(req.url ?? '/', 'http://grokbot.local')
      const path = url.pathname
      const method = req.method ?? 'GET'
      if (method === 'GET' && path === '/grokbot/roster') {
        sendJson(res, 200, this.state)
        return
      }
      const body = method === 'GET' || method === 'DELETE' ? {} : await readJson(req)
      const botMatch = /^\/grokbot\/roster\/bots\/([^/]+)(?:\/(duplicate))?$/.exec(path)
      const groupMatch = /^\/grokbot\/roster\/groups\/([^/]+)$/.exec(path)
      if (method === 'POST' && path === '/grokbot/roster/bots') {
        sendJson(res, 201, await this.addBot(asCreateBot(body)))
        return
      }
      if (botMatch !== null) {
        const captured = botMatch[1]
        /* v8 ignore next 4 -- `([^/]+)` always captures when exec succeeds */
        if (captured === undefined) {
          sendJson(res, 404, { error: 'not found' })
          return
        }
        const id = decodeURIComponent(captured)
        if (botMatch[2] === 'duplicate' && method === 'POST') {
          sendJson(res, 201, await this.duplicate(id))
          return
        }
        if (method === 'PATCH') {
          sendJson(res, 200, await this.patchBot(id, asUpdateBot(body)))
          return
        }
        if (method === 'DELETE') {
          await this.removeBot(id)
          res.writeHead(204)
          res.end()
          return
        }
      }
      if (method === 'POST' && path === '/grokbot/roster/groups') {
        sendJson(res, 201, await this.addGroup(asCreateGroup(body)))
        return
      }
      if (groupMatch !== null) {
        const captured = groupMatch[1]
        /* v8 ignore next 4 -- `([^/]+)` always captures when exec succeeds */
        if (captured === undefined) {
          sendJson(res, 404, { error: 'not found' })
          return
        }
        const id = decodeURIComponent(captured)
        if (method === 'PATCH') {
          sendJson(res, 200, await this.patchGroup(id, asUpdateGroup(body)))
          return
        }
        if (method === 'DELETE') {
          await this.removeGroup(id)
          res.writeHead(204)
          res.end()
          return
        }
      }
      sendJson(res, 404, { error: 'not found' })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error)
      const status = error instanceof RosterError ? 400 : 500
      sendJson(res, status, { error: message })
    }
  }
}

export default BotRoster

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(payload)
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(requestChunk(chunk))
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (raw.length === 0) return {}
  return JSON.parse(raw) as unknown
}

function requestChunk(chunk: unknown): Buffer {
  if (typeof chunk === 'string') return Buffer.from(chunk)
  if (chunk instanceof Uint8Array) return Buffer.from(chunk)
  throw new TypeError('request body chunk must be a string or Uint8Array')
}

function asCreateBot(body: unknown): CreateBotInput {
  if (typeof body !== 'object' || body === null) throw new RosterError('JSON object required')
  const name = (body as { name?: unknown }).name
  if (typeof name !== 'string') throw new RosterError('name must be a non-empty string')
  return {
    name,
    ...stringField(body, 'title'),
    ...stringField(body, 'description'),
    ...stringField(body, 'job'),
    ...stringField(body, 'avatar'),
  }
}

function asUpdateBot(body: unknown): UpdateBotInput {
  if (typeof body !== 'object' || body === null) throw new RosterError('JSON object required')
  return {
    ...stringField(body, 'name'),
    ...stringField(body, 'title'),
    ...stringField(body, 'description'),
    ...stringField(body, 'job'),
    ...stringField(body, 'avatar'),
    ...boolField(body, 'pinned'),
    ...boolField(body, 'hidden'),
    ...stringField(body, 'sessionId'),
  }
}

function asCreateGroup(body: unknown): CreateGroupInput {
  if (typeof body !== 'object' || body === null) throw new RosterError('JSON object required')
  const name = (body as { name?: unknown }).name
  const memberIds = (body as { memberIds?: unknown }).memberIds
  if (typeof name !== 'string') throw new RosterError('name must be a non-empty string')
  if (!Array.isArray(memberIds) || !memberIds.every(id => typeof id === 'string')) {
    throw new RosterError('memberIds must be an array of Bot ids')
  }
  return { name, memberIds, ...stringField(body, 'title') }
}

function asUpdateGroup(body: unknown): UpdateGroupInput {
  if (typeof body !== 'object' || body === null) throw new RosterError('JSON object required')
  const memberIds = (body as { memberIds?: unknown }).memberIds
  return {
    ...stringField(body, 'name'),
    ...stringField(body, 'title'),
    ...memberIds === undefined ? {} : {
      memberIds: Array.isArray(memberIds) && memberIds.every(id => typeof id === 'string')
        ? memberIds
        : (() => { throw new RosterError('memberIds must be an array of Bot ids') })(),
    },
    ...boolField(body, 'pinned'),
    ...boolField(body, 'hidden'),
    ...stringField(body, 'sessionId'),
  }
}

function stringField(body: object, key: string): Record<string, string> {
  const value = (body as Record<string, unknown>)[key]
  if (value === undefined) return {}
  if (typeof value !== 'string') throw new RosterError(`${key} must be a string`)
  return { [key]: value }
}

function boolField(body: object, key: string): Record<string, boolean> {
  const value = (body as Record<string, unknown>)[key]
  if (value === undefined) return {}
  if (typeof value !== 'boolean') throw new RosterError(`${key} must be a boolean`)
  return { [key]: value }
}

function optionalString(
  body: { title?: string; job?: string; description?: string },
  key: 'title' | 'job' | 'description',
): Record<string, string> {
  const value = body[key]
  if (value === undefined) return {}
  return { [key]: value }
}
