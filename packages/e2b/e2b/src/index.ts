/**
 * Shared ownership of one E2B sandbox. Capability adapters await the same SDK
 * handle, so filesystem and process operations inhabit one remote Linux world.
 * @module @deepseek-ai/dsh-e2b
 */

import { randomUUID } from 'node:crypto'
import { posix } from 'node:path'
import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import { FileType, Sandbox, SandboxNotFoundError } from 'e2b'
import {
  clearPersistedSandbox, readPersistedSandbox, writePersistedSandbox,
} from './persist.ts'

export {
  CommandExitError,
  FileNotFoundError,
  FileType,
  Sandbox,
  SandboxNotFoundError,
} from 'e2b'
export type { CommandHandle, CommandResult, EntryInfo } from 'e2b'
export {
  clearPersistedSandbox, parsePersistedSandbox, readPersistedSandbox,
  serializePersistedSandbox, writePersistedSandbox,
} from './persist.ts'
export type { PersistedSandbox } from './persist.ts'

/**
 * Quote one opaque argument for the SDK's unavoidable `/bin/bash -l -c` layer.
 * @param value - Exact argument value to preserve.
 * @returns A single shell word with no interpolation.
 */
export function quoteE2BShellArg(value: string): string {
  return `'${value.replaceAll('\'', "'\"'\"'")}'`
}

/**
 * Isolate E2B's hard-coded login shell behind a fresh randomized home path.
 * @param overrides - Additional environment entries for the internal command.
 * @returns A fresh mutable map that the E2B SDK may extend.
 */
export function e2bControlEnvs(
  overrides: Readonly<Record<string, string>> = {},
): Record<string, string> {
  return { ...overrides, HOME: `/.dsh-e2b-control-${randomUUID()}` }
}

/** Configuration for the shared E2B sandbox owner. */
export interface Config {
  /** API key; omission reads `E2B_API_KEY`. It is never forwarded into the sandbox. */
  apiKey?: string
  /** Shared remote working directory, created before adapters receive the sandbox. */
  cwd?: string
  /** E2B sandbox lifetime in milliseconds; expiry always deletes the sandbox. */
  timeoutMs?: number
  /**
   * Keep the sandbox id across host disposal so a later process can reconnect.
   * Missing keys do not fail plugin load; {@link E2BRuntime.getSandbox} still
   * requires a key.
   */
  persist?: boolean
  /** JSON file holding `{ sandboxId }` when {@link Config.persist} is true. */
  statePath?: string
}

interface ResolvedConfig {
  apiKey: string
  cwd: string
  timeoutMs: number
  persist: boolean
  statePath: string
}

interface SchemaResolvedConfig extends Config {
  cwd: string
  timeoutMs: number
  persist: boolean
  statePath: string
}

/** Minimal static surface used so persist tests can mock `Sandbox.connect`. */
interface SandboxFactory {
  create(opts: {
    apiKey: string
    timeoutMs: number
    secure: boolean
    lifecycle: { onTimeout: 'kill' }
  }): Promise<Sandbox>
  connect(sandboxId: string, opts: { apiKey: string; timeoutMs: number }): Promise<Sandbox>
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    e2b: E2BRuntime
  }
}

/**
 * Creates one lazily consumable E2B SDK handle and deletes the sandbox at
 * timeout or disposal unless {@link Config.persist} is true. Creation begins at
 * plugin construction when an API key is present; adapters await
 * {@link getSandbox} before their first operation.
 */
export class E2BRuntime extends Service {
  static Config: z<Config> = z.object({
    apiKey: z.string(),
    cwd: z.string().default('/home/user/workspace'),
    timeoutMs: z.number().default(300_000),
    persist: z.boolean().default(false),
    statePath: z.string().default(dshHomePath('storages', 'e2b-sandbox.json')),
  })

  /** Validated remote working directory shared by provider adapters. */
  readonly cwd: string
  /** Remote directory reserved for adapter-owned process and terminal state. */
  readonly runtimeRoot: string
  /** Whether disposal leaves the remote sandbox for a later reconnect. */
  readonly persist: boolean

  private readonly config: ResolvedConfig
  private handle: Promise<Sandbox>
  private disposed = false

  constructor(ctx: Context, config: Config) {
    super(ctx, 'e2b')
    // Schemastery fills these fields before construction; the type does not encode that step.
    const resolved = config as SchemaResolvedConfig
    const apiKey = config.apiKey ?? process.env.E2B_API_KEY
    this.config = {
      apiKey: apiKey ?? '',
      cwd: resolved.cwd,
      timeoutMs: resolved.timeoutMs,
      persist: resolved.persist,
      statePath: resolved.statePath,
    }
    this.validate()
    this.cwd = this.config.cwd
    this.runtimeRoot = posix.join(this.cwd, '.dsh-e2b')
    this.persist = this.config.persist
    this.handle = this.beginOpen()
    // A deployment may load the owner before any adapter uses it. Keep a
    // failed eager connection observed; getSandbox() still returns the error.
    void this.handle.catch(() => {})

    ctx.effect(() => async () => {
      this.disposed = true
      if (this.config.persist) return
      let sandbox: Sandbox
      try {
        sandbox = await this.handle
      } catch (_sandboxSetupFailure) {
        // open() either acquired no sandbox or already made the POC's one rollback attempt.
        return
      }
      try {
        await sandbox.kill()
      } catch (error: unknown) {
        if (!(error instanceof SandboxNotFoundError)) throw error
      }
    }, 'e2b sandbox teardown')
  }

  /**
   * Return the shared live SDK handle.
   * @returns the created sandbox after the configured cwd exists.
   * @throws when E2B rejects creation or the service is disposing.
   */
  async getSandbox(): Promise<Sandbox> {
    if (this.disposed) throw new Error('E2B sandbox service is disposing')
    if (this.config.apiKey.length === 0) {
      throw new Error('dsh-e2b: configure apiKey or set E2B_API_KEY')
    }
    const sandbox = await this.handle
    // Disposal can race the awaited sandbox readiness despite the synchronous precheck.
    // oxlint-disable-next-line typescript/no-unnecessary-condition -- Awaiting readiness yields to disposal.
    if (this.disposed) throw new Error('E2B sandbox service is disposing')
    return sandbox
  }

  /**
   * Reconnect using the persist file, or create a sandbox when none is stored.
   * @returns the live SDK handle after reconnect.
   */
  async recover(): Promise<Sandbox> {
    if (this.disposed) throw new Error('E2B sandbox service is disposing')
    this.handle = this.open()
    void this.handle.catch(() => {})
    return this.getSandbox()
  }

  /**
   * Delete the live sandbox (if any), drop the persist file, and create a new one.
   * @returns the replacement SDK handle.
   */
  async reset(): Promise<Sandbox> {
    if (this.disposed) throw new Error('E2B sandbox service is disposing')
    let sandbox: Sandbox | undefined
    try {
      sandbox = await this.handle
    } catch {
      sandbox = undefined
    }
    if (sandbox !== undefined) {
      try {
        await sandbox.kill()
      } catch (error: unknown) {
        if (!(error instanceof SandboxNotFoundError)) throw error
      }
    }
    await clearPersistedSandbox(this.config.statePath)
    this.handle = this.open()
    void this.handle.catch(() => {})
    return this.getSandbox()
  }

  private validate(): void {
    if (!this.config.persist && this.config.apiKey.length === 0) {
      throw new Error('dsh-e2b: configure apiKey or set E2B_API_KEY')
    }
    if (!posix.isAbsolute(this.config.cwd)) {
      throw new Error(`dsh-e2b: cwd must be an absolute Linux path: ${this.config.cwd}`)
    }
    if (!Number.isFinite(this.config.timeoutMs) || this.config.timeoutMs <= 0) {
      throw new Error('dsh-e2b: timeoutMs must be a positive finite number')
    }
  }

  private beginOpen(): Promise<Sandbox> {
    if (this.config.persist && this.config.apiKey.length === 0) {
      return Promise.reject(new Error('dsh-e2b: configure apiKey or set E2B_API_KEY'))
    }
    return this.open()
  }

  private async open(): Promise<Sandbox> {
    if (this.config.apiKey.length === 0) {
      throw new Error('dsh-e2b: configure apiKey or set E2B_API_KEY')
    }
    const factory = Sandbox as unknown as SandboxFactory
    let sandbox: Sandbox | undefined
    if (this.config.persist) {
      const stored = await readPersistedSandbox(this.config.statePath)
      if (stored !== undefined) {
        try {
          sandbox = await factory.connect(stored.sandboxId, {
            apiKey: this.config.apiKey,
            timeoutMs: this.config.timeoutMs,
          })
        } catch (error: unknown) {
          if (!(error instanceof SandboxNotFoundError)) throw error
        }
      }
    }
    if (sandbox === undefined) {
      sandbox = await factory.create({
        apiKey: this.config.apiKey,
        timeoutMs: this.config.timeoutMs,
        secure: true,
        lifecycle: { onTimeout: 'kill' },
      })
    }
    try {
      await sandbox.files.makeDir(this.cwd)
      await sandbox.files.makeDir(this.runtimeRoot)
      const runtimeRoot = await sandbox.files.getInfo(this.runtimeRoot)
      if (runtimeRoot.type !== FileType.DIR || runtimeRoot.symlinkTarget !== undefined) {
        throw new Error(`dsh-e2b: runtime root must be a real directory: ${this.runtimeRoot}`)
      }
      await sandbox.commands.run(
        `chmod 700 -- ${quoteE2BShellArg(this.runtimeRoot)}`,
        { envs: e2bControlEnvs() },
      )
      if (this.config.persist) {
        await writePersistedSandbox(this.config.statePath, { sandboxId: sandbox.sandboxId })
      }
      return sandbox
    } catch (error: unknown) {
      try {
        await sandbox.kill()
      } catch (_sandboxSetupRollbackFailure) {
        // TODO(e2b-setup-rollback): Add retry state only if a real double failure
        // outlives E2B's configured sandbox timeout.
      }
      throw error
    }
  }
}

export default E2BRuntime
