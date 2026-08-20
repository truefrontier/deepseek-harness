/**
 * Model-facing `computer_use` plus a live PNG frame that never logs keystrokes.
 * @module @deepseek-ai/dsh-computer-use
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { installSettingsSection, settingsNamespace } from '@deepseek-ai/dsh-settings'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-e2b'
import {
  ComputerUseError, describeComputerUseResult, parseComputerUseArgs,
  type ComputerUseArgs, type DesktopComputer,
} from './domain.ts'

export {
  ComputerUseError, describeComputerUseResult, parseComputerUseArgs,
} from './domain.ts'
export type { ComputerAction, ComputerUseArgs, DesktopComputer } from './domain.ts'

/** Settings namespace for Recover / Reset / takeover. */
export const COMPUTER_SETTINGS_NAMESPACE = settingsNamespace('grokbot-computer')

/** Plugin configuration. */
export interface Config {
  /** Reserved for later desktop-template selection. */
  template?: string
}

interface ComputerSettings {
  template: string
}

const ComputerSettingsSchema: z<ComputerSettings> = z.object({
  template: z.string().default('desktop'),
})

declare module '@deepseek-ai/cordis' {
  interface Context {
    computerUse: ComputerUseRuntime
  }
}

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47])
const EMPTY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

/**
 * Shared desktop control: one `computer_use` tool, takeover, and `/grokbot/computer/frame`.
 */
export class ComputerUseRuntime extends Service {
  static Config: z<Config> = z.object({
    template: z.string().default('desktop'),
  })

  /** True while a human owns the desktop; tools refuse and HTTP still streams frames. */
  takeover: boolean = false
  private desktop: DesktopComputer
  private frame: Buffer = EMPTY_PNG
  private settings: () => ComputerSettings

  /**
   * @param ctx - host context.
   * @param config - unused template placeholder.
   */
  constructor(ctx: Context, config: Config) {
    super(ctx, 'computerUse')
    const template = (config as { template: string }).template
    this.settings = () => ({ template })
    void this.settings()
    this.desktop = e2bDesktop(ctx)
    installSettingsSection(ctx, COMPUTER_SETTINGS_NAMESPACE, ComputerSettingsSchema, {
      template,
    }, {
      setSource: (current) => { this.settings = current },
      onChange: () => { void this.settings() },
    })
    ctx.inject(['tools'], (toolCtx) => {
      const dispose = toolCtx.tools.register(defineTool({
        name: 'computer_use',
        description:
          'Control the shared Agent Computer desktop. Actions: screenshot, click, type, scroll, wait. '
          + 'Do not type passwords or 2FA codes — ask the human to take over.',
        parameters: {
          action: {
            type: 'string',
            required: true,
            enum: ['screenshot', 'click', 'type', 'scroll', 'wait'],
            description: 'Desktop action to run.',
          },
          x: { type: 'number', description: 'X coordinate for click or scroll.' },
          y: { type: 'number', description: 'Y coordinate for click or scroll.' },
          button: {
            type: 'string',
            enum: ['left', 'right', 'middle'],
            description: 'Mouse button for click (default left).',
          },
          text: { type: 'string', description: 'Characters to type. Never include secrets.' },
          deltaX: { type: 'number', description: 'Horizontal scroll delta.' },
          deltaY: { type: 'number', description: 'Vertical scroll delta.' },
          durationMs: { type: 'integer', description: 'Wait duration in milliseconds.' },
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
          const result = await this.run(parseComputerUseArgs(raw))
          return { result }
        },
        presentCall: args => ({
          card: 'generic',
          title: `Computer: ${args.action}`,
          kind: 'other',
          rawInput: args,
        }),
      }))
      toolCtx.effect(() => dispose, 'computer-use tool')
    })
    ctx.inject(['webServer'], (httpCtx) => {
      httpCtx.effect(
        () => httpCtx.webServer.register({
          kind: 'prefix',
          path: '/grokbot/computer',
          handler: (req, res) => { void this.handleHttp(req, res) },
        }),
        'computer-use http',
      )
    })
  }

  /**
   * Replace the desktop driver (tests and alternate providers).
   * @param desktop - next driver.
   */
  setDesktop(desktop: DesktopComputer): void {
    this.desktop = desktop
  }

  /**
   * Run one action against the live desktop.
   * @param args - canonical action.
   * @returns model-facing acknowledgement.
   */
  async run(args: ComputerUseArgs): Promise<string> {
    if (this.takeover) {
      throw new ComputerUseError('human takeover is active; desktop input is paused for the model')
    }
    switch (args.action) {
      case 'screenshot': {
        const png = await this.desktop.screenshot()
        this.frame = png
        return describeComputerUseResult(args, pngSize(png))
      }
      case 'click':
        await this.desktop.click(args.x, args.y, args.button ?? 'left')
        return describeComputerUseResult(args)
      case 'type':
        await this.desktop.type(args.text)
        return describeComputerUseResult(args)
      case 'scroll':
        await this.desktop.scroll(args.x, args.y, args.deltaX ?? 0, args.deltaY ?? 0)
        return describeComputerUseResult(args)
      case 'wait':
        await this.desktop.wait(args.durationMs)
        return describeComputerUseResult(args)
    }
  }

  /**
   * Pause model desktop control. Human input must use the live frame, not chat.
   * @param active - takeover flag.
   */
  setTakeover(active: boolean): void {
    this.takeover = active
  }

  private async handleHttp(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://grokbot.local')
    const method = req.method ?? 'GET'
    try {
      if (method === 'GET' && url.pathname === '/grokbot/computer/frame') {
        res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' })
        res.end(this.frame)
        return
      }
      if (method === 'POST' && url.pathname === '/grokbot/computer/takeover') {
        const body = await readJson(req)
        this.setTakeover((body as { active?: unknown }).active === true)
        sendJson(res, 200, { takeover: this.takeover })
        return
      }
      if (method === 'POST' && url.pathname === '/grokbot/computer/recover') {
        const e2b = this.ctx.get('e2b')
        if (e2b === undefined) throw new ComputerUseError('configure the e2b sandbox to recover')
        await e2b.recover()
        sendJson(res, 200, { ok: true })
        return
      }
      if (method === 'POST' && url.pathname === '/grokbot/computer/reset') {
        const e2b = this.ctx.get('e2b')
        if (e2b === undefined) throw new ComputerUseError('configure the e2b sandbox to reset')
        await e2b.reset()
        sendJson(res, 200, { ok: true })
        return
      }
      sendJson(res, 404, { error: 'not found' })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error)
      sendJson(res, error instanceof ComputerUseError ? 400 : 500, { error: message })
    }
  }
}

export default ComputerUseRuntime

function e2bDesktop(ctx: Context): DesktopComputer {
  return {
    async screenshot() {
      const sandbox = await requireSandbox(ctx)
      const shot = sandbox.screenshot
      if (shot === undefined) throw new ComputerUseError('this sandbox has no desktop screenshot')
      return Buffer.from(await shot.call(sandbox))
    },
    async click(x, y, button) {
      await runDesktop(ctx, `xdotool mousemove ${String(x)} ${String(y)} click ${buttonCode(button)}`)
    },
    async type(text) {
      await runDesktop(ctx, `xdotool type --delay 12 -- ${shellQuote(text)}`)
    },
    async scroll(x, y, deltaX, deltaY) {
      const button = deltaY < 0 || deltaX < 0 ? 4 : 5
      await runDesktop(ctx, `xdotool mousemove ${String(x)} ${String(y)} click ${String(button)}`)
    },
    async wait(durationMs) {
      await new Promise<void>((resolve) => { setTimeout(resolve, durationMs) })
    },
  }
}

async function requireSandbox(ctx: Context): Promise<{
  commands: { run: (command: string) => Promise<unknown> }
  screenshot?: () => Promise<Uint8Array>
}> {
  const e2b = ctx.get('e2b')
  if (e2b === undefined) throw new ComputerUseError('computer_use needs ctx.e2b')
  return await e2b.getSandbox()
}

async function runDesktop(ctx: Context, command: string): Promise<void> {
  const sandbox = await requireSandbox(ctx)
  await sandbox.commands.run(command)
}

function buttonCode(button: 'left' | 'right' | 'middle'): number {
  if (button === 'right') return 3
  if (button === 'middle') return 2
  return 1
}

function shellQuote(value: string): string {
  return `'${value.replaceAll('\'', "'\"'\"'")}'`
}

function pngSize(png: Buffer): { width?: number; height?: number } {
  if (png.length < 24 || !png.subarray(0, 4).equals(PNG_HEADER)) return {}
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) }
}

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
