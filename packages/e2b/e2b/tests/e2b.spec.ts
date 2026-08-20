import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mock } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import type { Sandbox as SandboxType } from 'e2b'
import E2BRuntime, {
  e2bControlEnvs,
  FileType,
  SandboxNotFoundError,
  quoteE2BShellArg,
} from '@deepseek-ai/dsh-e2b'
import * as E2BInvariant from '../src/invariant.ts'
import InvariantRegistry from '@deepseek-ai/dsh-invariants'

const sdk = vi.hoisted(() => ({
  create: vi.fn(),
  connect: vi.fn(),
}))

vi.mock('e2b', async (importOriginal) => {
  const actual = await importOriginal<typeof import('e2b')>()
  // The mock replaces only the SDK's static factory surface and is never constructed.
  // oxlint-disable-next-line typescript/no-extraneous-class -- The SDK contract is a class with a static factory.
  class FakeSandbox {
    static create(...args: unknown[]): unknown {
      return sdk.create(...args)
    }

    static connect(...args: unknown[]): unknown {
      return sdk.connect(...args)
    }
  }
  return { ...actual, Sandbox: FakeSandbox }
})

interface SandboxFixture {
  sandbox: SandboxType
  makeDir: ReturnType<typeof vi.fn>
  getInfo: ReturnType<typeof vi.fn>
  run: Mock<RunCommand>
  kill: ReturnType<typeof vi.fn>
}

type RunCommand = (
  command: string,
  options?: { envs?: Record<string, string> },
) => Promise<{ exitCode: number; stdout: string; stderr: string }>

function fakeSandbox(id = 'sandbox-1'): SandboxFixture {
  const makeDir = vi.fn().mockResolvedValue(true)
  const getInfo = vi.fn().mockResolvedValue({ type: FileType.DIR })
  const run = vi.fn<RunCommand>().mockResolvedValue({ exitCode: 0, stdout: '', stderr: '' })
  const kill = vi.fn().mockResolvedValue(undefined)
  const sandbox = {
    sandboxId: id,
    files: { makeDir, getInfo },
    commands: { run },
    kill,
  } as unknown as SandboxType
  return { sandbox, makeDir, getInfo, run, kill }
}

async function persistState(prefix: string, filename: string, contents?: string): Promise<string> {
  const statePath = join(await mkdtemp(join(tmpdir(), prefix)), filename)
  if (contents !== undefined) await writeFile(statePath, contents)
  return statePath
}

beforeEach(() => {
  sdk.create.mockReset()
  sdk.connect.mockReset()
  vi.unstubAllEnvs()
})

describe('E2BRuntime', () => {
  it('gives each SDK login shell a fresh non-overridable control home', () => {
    const first = e2bControlEnvs({ HOME: '/hostile', NPM_TOKEN: '' })
    const second = e2bControlEnvs()

    expect(first.HOME).toMatch(/^\/\.dsh-e2b-control-/)
    expect(first).toEqual({ HOME: first.HOME, NPM_TOKEN: '' })
    expect(first.HOME).not.toBe(second.HOME)
  })

  it('creates one protected shared sandbox and kills it on default disposal', async () => {
    const fixture = fakeSandbox()
    sdk.create.mockResolvedValue(fixture.sandbox)
    const ctx = new Context()
    const fiber = await ctx.plugin(E2BRuntime, { apiKey: 'test-key' })

    const service = ctx.e2b
    await expect(service.getSandbox()).resolves.toBe(fixture.sandbox)
    expect(service.cwd).toBe('/home/user/workspace')
    expect(service.runtimeRoot).toBe('/home/user/workspace/.dsh-e2b')
    expect(sdk.create).toHaveBeenCalledWith({
      apiKey: 'test-key',
      timeoutMs: 300_000,
      secure: true,
      lifecycle: { onTimeout: 'kill' },
    })
    expect(fixture.makeDir).toHaveBeenNthCalledWith(1, '/home/user/workspace')
    expect(fixture.makeDir).toHaveBeenNthCalledWith(2, '/home/user/workspace/.dsh-e2b')
    expect(fixture.getInfo).toHaveBeenCalledWith('/home/user/workspace/.dsh-e2b')
    const runOptions = fixture.run.mock.calls[0]?.[1]
    expect(runOptions?.envs?.HOME).toMatch(/^\/\.dsh-e2b-control-/)
    expect(fixture.run).toHaveBeenCalledWith(
      "chmod 700 -- '/home/user/workspace/.dsh-e2b'",
      { envs: { HOME: runOptions?.envs?.HOME } },
    )

    await fiber.dispose()
    expect(fixture.kill).toHaveBeenCalledOnce()
    await expect(service.getSandbox()).rejects.toThrow(/disposing/)
  })

  it('rejects handle acquisition when disposal starts during setup', async () => {
    const fixture = fakeSandbox()
    const opening = Promise.withResolvers<SandboxType>()
    sdk.create.mockReturnValue(opening.promise)
    const ctx = new Context()
    const fiber = await ctx.plugin(E2BRuntime, { apiKey: 'test-key' })

    const acquisition = ctx.e2b.getSandbox()
    const disposing = fiber.dispose()
    opening.resolve(fixture.sandbox)

    await expect(acquisition).rejects.toThrow(/disposing/)
    await expect(disposing).resolves.toBeUndefined()
    expect(fixture.kill).toHaveBeenCalledOnce()
  })

  it('reads the key from the environment and honors the configured cwd and lifetime', async () => {
    vi.stubEnv('E2B_API_KEY', 'environment-key')
    const fixture = fakeSandbox('configured-sandbox')
    sdk.create.mockResolvedValue(fixture.sandbox)
    const ctx = new Context()
    const fiber = await ctx.plugin(E2BRuntime, {
      cwd: '/workspace/project',
      timeoutMs: 60_000,
    })
    await ctx.e2b.getSandbox()

    expect(sdk.create).toHaveBeenCalledWith({
      apiKey: 'environment-key',
      timeoutMs: 60_000,
      secure: true,
      lifecycle: { onTimeout: 'kill' },
    })
    expect(ctx.e2b.cwd).toBe('/workspace/project')
    await fiber.dispose()
    expect(fixture.kill).toHaveBeenCalledOnce()
  })

  it('accepts a missing sandbox when disposal itself requests deletion', async () => {
    const fixture = fakeSandbox()
    fixture.kill.mockRejectedValue(new SandboxNotFoundError('already deleted'))
    sdk.create.mockResolvedValue(fixture.sandbox)
    const ctx = new Context()
    const errors: unknown[] = []
    ctx.logger.error = ((error: unknown) => { errors.push(error) }) as typeof ctx.logger.error
    const fiber = await ctx.plugin(E2BRuntime, { apiKey: 'test-key' })
    await ctx.e2b.getSandbox()

    await fiber.dispose()
    expect(fixture.kill).toHaveBeenCalledOnce()
    expect(errors).toEqual([])
  })

  it('does not classify other disposal failures as an already-gone sandbox', async () => {
    const fixture = fakeSandbox()
    const failure = new Error('disposition unknown')
    fixture.kill.mockRejectedValue(failure)
    sdk.create.mockResolvedValue(fixture.sandbox)
    const ctx = new Context()
    const errors: unknown[] = []
    ctx.logger.error = ((error: unknown) => { errors.push(error) }) as typeof ctx.logger.error
    const fiber = await ctx.plugin(E2BRuntime, { apiKey: 'test-key' })
    await ctx.e2b.getSandbox()
    await expect(fiber.dispose()).resolves.toBeUndefined()
    expect(fixture.kill).toHaveBeenCalledOnce()
    expect(errors).toContain(failure)
  })

  it('kills a newly created sandbox when remote directory setup fails', async () => {
    const fixture = fakeSandbox()
    fixture.makeDir.mockRejectedValueOnce(new Error('setup failed'))
    sdk.create.mockResolvedValue(fixture.sandbox)
    const ctx = new Context()
    const fiber = await ctx.plugin(E2BRuntime, { apiKey: 'test-key' })

    await expect(ctx.e2b.getSandbox()).rejects.toThrow('setup failed')
    expect(fixture.kill).toHaveBeenCalledOnce()
    await fiber.dispose()
  })

  it('preserves the setup failure after its one rollback attempt fails', async () => {
    const fixture = fakeSandbox()
    fixture.run.mockRejectedValueOnce(new Error('chmod failed'))
    fixture.kill.mockRejectedValueOnce(new Error('cleanup failed'))
    sdk.create.mockResolvedValue(fixture.sandbox)
    const ctx = new Context()
    const fiber = await ctx.plugin(E2BRuntime, { apiKey: 'test-key' })
    await expect(ctx.e2b.getSandbox()).rejects.toThrow('chmod failed')
    expect(fixture.kill).toHaveBeenCalledOnce()

    await fiber.dispose()
    expect(fixture.kill).toHaveBeenCalledOnce()
  })

  it.each([
    ['symbolic link', { type: FileType.DIR, symlinkTarget: '/tmp/redirected' }],
    ['regular file', { type: FileType.FILE }],
  ])('rejects a reserved runtime root that is a %s', async (_label, info) => {
    const fixture = fakeSandbox()
    fixture.getInfo.mockResolvedValueOnce(info)
    sdk.create.mockResolvedValue(fixture.sandbox)
    const ctx = new Context()
    await ctx.plugin(E2BRuntime, { apiKey: 'test-key' })

    await expect(ctx.e2b.getSandbox()).rejects.toThrow('runtime root must be a real directory')
    expect(fixture.run).not.toHaveBeenCalled()
    expect(fixture.kill).toHaveBeenCalledOnce()
  })

  it.each([
    [{ apiKey: '' }, /configure apiKey/],
    [{ apiKey: 'x', cwd: 'relative' }, /absolute Linux path/],
    [{ apiKey: 'x', timeoutMs: 0 }, /positive finite/],
  ] as const)('fails self-contained configuration before opening E2B: %j', async (config, message) => {
    vi.stubEnv('E2B_API_KEY', '')
    const ctx = new Context()
    await expect(ctx.plugin(E2BRuntime, config)).rejects.toThrow(message)
    expect(sdk.create).not.toHaveBeenCalled()
  })

  it('persist reconnects from the stored id and skips kill on disposal', async () => {
    const fixture = fakeSandbox('persisted')
    const created = fakeSandbox('created')
    sdk.connect.mockResolvedValue(fixture.sandbox)
    sdk.create.mockResolvedValue(created.sandbox)
    const statePath = await persistState('dsh-e2b-state-', 'e2b-sandbox.json', '{"sandboxId":"persisted"}\n')
    const ctx = new Context()
    const fiber = await ctx.plugin(E2BRuntime, {
      apiKey: 'test-key', persist: true, statePath,
    })
    await expect(ctx.e2b.getSandbox()).resolves.toBe(fixture.sandbox)
    expect(sdk.connect).toHaveBeenCalledWith('persisted', {
      apiKey: 'test-key', timeoutMs: 300_000,
    })
    expect(sdk.create).not.toHaveBeenCalled()
    expect(ctx.e2b.persist).toBe(true)
    await fiber.dispose()
    expect(fixture.kill).not.toHaveBeenCalled()
  })

  it('persist recover reconnects and reset replaces the live handle', async () => {
    const created = fakeSandbox('new-1')
    const recovered = fakeSandbox('new-2')
    const reset = fakeSandbox('new-3')
    sdk.connect.mockResolvedValue(recovered.sandbox)
    sdk.create.mockResolvedValueOnce(created.sandbox).mockResolvedValueOnce(reset.sandbox)
    const statePath = await persistState('dsh-e2b-reset-', 'state.json')
    const ctx = new Context()
    await ctx.plugin(E2BRuntime, { apiKey: 'test-key', persist: true, statePath })
    await expect(ctx.e2b.getSandbox()).resolves.toBe(created.sandbox)
    await expect(ctx.e2b.recover()).resolves.toBe(recovered.sandbox)
    await expect(ctx.e2b.reset()).resolves.toBe(reset.sandbox)
    expect(recovered.kill).toHaveBeenCalled()
  })

  it('persist creates when the stored sandbox is already gone', async () => {
    const missing = new SandboxNotFoundError('gone')
    const created = fakeSandbox('replacement')
    sdk.connect.mockRejectedValue(missing)
    sdk.create.mockResolvedValue(created.sandbox)
    const statePath = await persistState('dsh-e2b-stale-', 'state.json', '{"sandboxId":"stale"}\n')
    const ctx = new Context()
    await ctx.plugin(E2BRuntime, { apiKey: 'test-key', persist: true, statePath })
    await expect(ctx.e2b.getSandbox()).resolves.toBe(created.sandbox)
    expect(sdk.connect).toHaveBeenCalledWith('stale', {
      apiKey: 'test-key', timeoutMs: 300_000,
    })
  })

  it('persist without a key loads and fails at getSandbox', async () => {
    const original = process.env.E2B_API_KEY
    delete process.env.E2B_API_KEY
    try {
      const ctx = new Context()
      const fiber = await ctx.plugin(E2BRuntime, { persist: true })
      const service = ctx.e2b
      await expect(service.getSandbox()).rejects.toThrow(/configure apiKey/)
      await expect(service.recover()).rejects.toThrow(/configure apiKey/)
      await expect(service.reset()).rejects.toThrow(/configure apiKey/)
      await fiber.dispose()
      expect(sdk.create).not.toHaveBeenCalled()
      await expect(service.recover()).rejects.toThrow(/disposing/)
      await expect(service.reset()).rejects.toThrow(/disposing/)
    } finally {
      if (original === undefined) delete process.env.E2B_API_KEY
      else process.env.E2B_API_KEY = original
    }
  })

  it('persist surfaces a connect failure that is not an already-gone sandbox', async () => {
    const failure = new Error('network')
    sdk.connect.mockRejectedValue(failure)
    const statePath = await persistState('dsh-e2b-connect-', 'e2b-sandbox.json', '{"sandboxId":"persisted"}\n')
    const ctx = new Context()
    const fiber = await ctx.plugin(E2BRuntime, { apiKey: 'test-key', persist: true, statePath })
    await expect(ctx.e2b.getSandbox()).rejects.toThrow('network')
    await fiber.dispose()
  })

  it('reset accepts an already-gone sandbox then creates a replacement', async () => {
    const live = fakeSandbox('live')
    const next = fakeSandbox('next')
    live.kill.mockRejectedValue(new SandboxNotFoundError('gone'))
    sdk.create.mockResolvedValueOnce(live.sandbox).mockResolvedValue(next.sandbox)
    const statePath = await persistState('dsh-e2b-gone-', 'state.json')
    const ctx = new Context()
    await ctx.plugin(E2BRuntime, { apiKey: 'test-key', persist: true, statePath })
    await ctx.e2b.getSandbox()
    await expect(ctx.e2b.reset()).resolves.toBe(next.sandbox)
  })

  it('reset does not swallow an unexpected kill failure', async () => {
    const live = fakeSandbox('live')
    const failure = new Error('kill failed')
    live.kill.mockRejectedValue(failure)
    sdk.create.mockResolvedValue(live.sandbox)
    const statePath = await persistState('dsh-e2b-kill-', 'state.json')
    const ctx = new Context()
    await ctx.plugin(E2BRuntime, { apiKey: 'test-key', persist: true, statePath })
    await ctx.e2b.getSandbox()
    await expect(ctx.e2b.reset()).rejects.toThrow('kill failed')
  })

  it('requires a key when both config and the environment omit it', async () => {
    const original = process.env.E2B_API_KEY
    delete process.env.E2B_API_KEY
    try {
      const ctx = new Context()
      await expect(ctx.plugin(E2BRuntime, {})).rejects.toThrow(/configure apiKey/)
    } finally {
      if (original === undefined) delete process.env.E2B_API_KEY
      else process.env.E2B_API_KEY = original
    }
  })
})

describe('E2B helpers and invariant companion', () => {
  it('quotes opaque shell arguments without interpolation', () => {
    expect(quoteE2BShellArg("a'b $HOME")).toBe("'a'\"'\"'b $HOME'")
  })

  it('registers the package-owned empty invariant installer', async () => {
    const ctx = new Context()
    await ctx.plugin(InvariantRegistry, { enabled: true })
    const fiber = await ctx.plugin(E2BInvariant).await()
    await fiber.dispose()
  })
})
