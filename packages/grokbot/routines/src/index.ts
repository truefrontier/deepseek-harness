/**
 * Bot-owned routines: calendar `at`+weekday and `every` seconds. Host timers
 * while `dsh` is up; skip-no-agent when the Bot has no live session.
 * @module @deepseek-ai/dsh-routines
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import { boundContextSummary, createUserMessage } from '@deepseek-ai/dsh-llm'
import type {} from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-bot-roster'
import {
  appendRun, createRoutine, delayUntilNext, deleteRoutine, deleteRoutinesForBot,
  parseRoutines, RoutineError, RoutineId, serializeRoutines, setRoutineEnabled,
  type CreateRoutineInput, type RoutineRecord,
} from './domain.ts'

export {
  ROUTINE_RUN_CAP, ROUTINES_PER_BOT, RoutineError, RoutineId, appendRun, createRoutine,
  delayUntilNext, deleteRoutine, deleteRoutinesForBot, parseRoutines, serializeRoutines,
  setRoutineEnabled,
} from './domain.ts'
export type { CreateRoutineInput, RoutineRecord, RoutineRun } from './domain.ts'

/** Plugin configuration. */
export interface Config {
  /** Persist path. */
  statePath?: string
}

interface SchemaResolvedConfig extends Config {
  statePath: string
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    routines: RoutineRuntime
  }
}

const MAX_DELAY = 2_147_483_647

/**
 * Host-timer routine table keyed by Bot.
 */
export class RoutineRuntime extends Service {
  static Config: z<Config> = z.object({
    statePath: z.string().default(dshHomePath('storages', 'grokbot-routines.json')),
  })

  private routines: RoutineRecord[] = []
  private readonly statePath: string
  private readonly timers = new Map<RoutineId, ReturnType<typeof setTimeout>>()
  private ready: Promise<void>

  /**
   * @param ctx - host context.
   * @param config - persist path.
   */
  constructor(ctx: Context, config: Config) {
    super(ctx, 'routines')
    this.statePath = (config as SchemaResolvedConfig).statePath
    this.ready = this.load().then(() => { this.armAll() })
    void this.ready.catch(() => {})
    ctx.effect(() => () => { this.clearTimers() }, 'routines timers')
    ctx.inject(['webServer'], (httpCtx) => {
      httpCtx.effect(
        () => httpCtx.webServer.register({
          kind: 'prefix',
          path: '/grokbot/routines',
          handler: (req, res) => { void this.handleHttp(req, res) },
        }),
        'routines http',
      )
    })
  }

  /**
   * Snapshot after load.
   * @returns current routines.
   */
  async snapshot(): Promise<RoutineRecord[]> {
    await this.ready
    return this.routines
  }

  /**
   * Create a routine and arm its timer.
   * @param input - create fields.
   * @returns the record.
   */
  async add(input: CreateRoutineInput): Promise<RoutineRecord> {
    await this.ready
    const result = createRoutine(this.routines, input)
    this.routines = result.routines
    await this.persist()
    this.arm(result.routine)
    return result.routine
  }

  /**
   * Pause or resume.
   * @param id - routine id.
   * @param enabled - next flag.
   */
  async setEnabled(id: string, enabled: boolean): Promise<void> {
    await this.ready
    this.routines = setRoutineEnabled(this.routines, id, enabled)
    await this.persist()
    this.armAll()
  }

  /**
   * Delete one routine.
   * @param id - routine id.
   */
  async remove(id: string): Promise<void> {
    await this.ready
    this.routines = deleteRoutine(this.routines, id)
    await this.persist()
    this.armAll()
  }

  /**
   * Drop routines for a deleted Bot.
   * @param botId - owner.
   */
  async removeForBot(botId: string): Promise<void> {
    await this.ready
    this.routines = deleteRoutinesForBot(this.routines, botId)
    await this.persist()
    this.armAll()
  }

  /**
   * Test-run now (also used by the host timer).
   * @param id - routine id.
   */
  async fire(id: string): Promise<void> {
    await this.ready
    const routine = this.routines.find(item => item.id === id)
    if (routine === undefined) throw new RoutineError(`unknown routine ${JSON.stringify(id)}`)
    const agent = await this.liveAgent(routine.botId)
    if (agent === undefined) {
      this.routines = appendRun(this.routines, id, {
        at: Date.now(), status: 'skipped', detail: 'no-agent',
      })
      await this.persist()
      return
    }
    try {
      agent.followup(createUserMessage({
        content: [{ type: 'text', text: routine.prompt }],
        source: {
          kind: 'plugin',
          plugin: 'routines',
          form: 'notice',
          summary: boundContextSummary(routine.title),
        },
      }))
      this.routines = appendRun(this.routines, id, { at: Date.now(), status: 'ok', detail: '' })
    } catch (error: unknown) {
      const detail = error instanceof Error ? error.message : String(error)
      this.routines = appendRun(this.routines, id, { at: Date.now(), status: 'error', detail })
    }
    await this.persist()
  }

  private async liveAgent(botId: string): Promise<{ followup: (message: ReturnType<typeof createUserMessage>) => void } | undefined> {
    const bots = this.ctx.get('bots')
    const agents = this.ctx.get('agents')
    if (agents === undefined) return undefined
    let sessionId = ''
    if (bots !== undefined) {
      const snapshot = await bots.snapshot()
      sessionId = snapshot.bots.find(bot => bot.id === botId)?.sessionId ?? ''
    }
    if (sessionId.length === 0) return undefined
    return agents.list().find(agent => agent.id === sessionId)
  }

  private armAll(): void {
    const live = new Set(this.routines.map(routine => routine.id))
    for (const [id, timer] of this.timers) {
      if (!live.has(id)) {
        clearTimeout(timer)
        this.timers.delete(id)
      }
    }
    for (const routine of this.routines) this.arm(routine)
  }

  private arm(routine: RoutineRecord): void {
    const existing = this.timers.get(routine.id)
    if (existing !== undefined) {
      clearTimeout(existing)
      this.timers.delete(routine.id)
    }
    if (!routine.enabled) return
    const delay = Math.min(MAX_DELAY, delayUntilNext(routine, Date.now()))
    const timer = setTimeout(() => {
      void this.fire(routine.id).finally(() => { this.arm(routine) })
    }, delay)
    this.timers.set(routine.id, timer)
  }

  private clearTimers(): void {
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
  }

  private async load(): Promise<void> {
    try {
      this.routines = parseRoutines(await readFile(this.statePath, 'utf8'))
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        this.routines = []
        return
      }
      throw error
    }
  }

  private async persist(): Promise<void> {
    await mkdir(dirname(this.statePath), { recursive: true })
    await writeFile(this.statePath, serializeRoutines(this.routines), 'utf8')
  }

  private async handleHttp(req: IncomingMessage, res: ServerResponse): Promise<void> {
    try {
      await this.ready
      const url = new URL(req.url ?? '/', 'http://grokbot.local')
      const method = req.method ?? 'GET'
      if (method === 'GET' && url.pathname === '/grokbot/routines') {
        sendJson(res, 200, this.routines)
        return
      }
      if (method === 'POST' && url.pathname === '/grokbot/routines') {
        const body = await readJson(req)
        sendJson(res, 201, await this.add(asCreate(body)))
        return
      }
      const match = /^\/grokbot\/routines\/([^/]+)(?:\/(run|enable|disable))?$/.exec(url.pathname)
      if (match === null) {
        sendJson(res, 404, { error: 'not found' })
        return
      }
      const captured = match[1]
      /* v8 ignore next 4 -- `([^/]+)` always captures when exec succeeds */
      if (captured === undefined) {
        sendJson(res, 404, { error: 'not found' })
        return
      }
      const id = decodeURIComponent(captured)
      if (method === 'POST' && match[2] === 'run') {
        await this.fire(id)
        sendJson(res, 200, { ok: true })
        return
      }
      if (method === 'POST' && match[2] === 'enable') {
        await this.setEnabled(id, true)
        sendJson(res, 200, { ok: true })
        return
      }
      if (method === 'POST' && match[2] === 'disable') {
        await this.setEnabled(id, false)
        sendJson(res, 200, { ok: true })
        return
      }
      if (method === 'DELETE' && match[2] === undefined) {
        await this.remove(id)
        res.writeHead(204)
        res.end()
        return
      }
      sendJson(res, 404, { error: 'not found' })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error)
      sendJson(res, error instanceof RoutineError ? 400 : 500, { error: message })
    }
  }
}

export default RoutineRuntime

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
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

function asCreate(body: unknown): CreateRoutineInput {
  if (typeof body !== 'object' || body === null) throw new RoutineError('JSON object required')
  const record = body as Record<string, unknown>
  if (typeof record.botId !== 'string' || typeof record.title !== 'string' || typeof record.prompt !== 'string') {
    throw new RoutineError('botId, title, and prompt are required strings')
  }
  if (record.kind !== 'at' && record.kind !== 'every') throw new RoutineError('kind must be at or every')
  return {
    botId: record.botId,
    title: record.title,
    prompt: record.prompt,
    kind: record.kind,
    ...typeof record.timezone === 'string' ? { timezone: record.timezone } : {},
    ...typeof record.weekday === 'number' ? { weekday: record.weekday } : {},
    ...typeof record.hour === 'number' ? { hour: record.hour } : {},
    ...typeof record.minute === 'number' ? { minute: record.minute } : {},
    ...typeof record.everySeconds === 'number' ? { everySeconds: record.everySeconds } : {},
  }
}
