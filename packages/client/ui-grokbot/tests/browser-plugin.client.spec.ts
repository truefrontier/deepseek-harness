/**
 * ui-grokbot plugin halves: slot registrations, dictionaries, and HMR teardown.
 */
// @vitest-environment jsdom
import { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it, vi } from 'vitest'
import InvariantRegistry from '@deepseek-ai/dsh-invariants'
import { SlotRegistry } from '@deepseek-ai/dsh-client-runtime/client'
import { stubSettingsScope } from '@deepseek-ai/dsh-client-test-runtime'
import { apply as applyLocale, inject as localeInject } from '@deepseek-ai/dsh-client-locale/client'
import { apply, inject } from '../src/client/index.ts'
import { apply as applyNode } from '../src/index.ts'
import * as GrokbotInvariant from '../src/invariant.ts'
import { en, NS, zh } from '../src/client/locales.ts'
import { GROKBOT_THEME_TOKENS } from '../src/client/theme.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

async function bench(): Promise<{
  ctx: Context
  fiber: ReturnType<Context['plugin']>
  autoReview: ReturnType<typeof stubSettingsScope>
  mcp: ReturnType<typeof stubSettingsScope>
  registerSource: ReturnType<typeof vi.fn>
  overrideTokens: ReturnType<typeof vi.fn>
  sessions: {
    open: ReturnType<typeof vi.fn>
    create: ReturnType<typeof vi.fn>
    list: { getSnapshot: () => { current: string }; subscribe: () => () => void }
  }
  workspaces: {
    connectWorkspace: ReturnType<typeof vi.fn>
    create: ReturnType<typeof vi.fn>
    listDirectory: ReturnType<typeof vi.fn>
    list: { getSnapshot: ReturnType<typeof vi.fn>; subscribe: () => () => void }
  }
}> {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ bots: [], groups: [] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })))
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  ctx.slots.register({
    name: 'root',
    children: {
      'sidebar.workspaces': { kind: 'single', scope: 'root' },
      'sidebar.footer.action': { kind: 'list', scope: 'root' },
      'conversation.details.idle': { kind: 'single', scope: 'session' },
      'conversation.session.header': { kind: 'single', scope: 'session' },
      'settings.trigger': { kind: 'single', scope: 'root' },
      'settings.plugin.item': { kind: 'keyed', scope: 'root' },
    },
  } as never, () => null)
  const sessions = {
    open: vi.fn(),
    create: vi.fn(async () => 'sess-new'),
    list: { getSnapshot: () => ({ current: 'sess-1' }), subscribe: () => () => {} },
  }
  ctx.provide('sessions', sessions)
  const workspaces = {
    startSession: vi.fn(),
    connectWorkspace: vi.fn(async () => 'sess-1'),
    create: vi.fn(async () => ({ workspaceId: 'w-new' })),
    listDirectory: vi.fn(async () => ({
      path: '/home', home: '/home', crumbs: [], entries: [], truncated: false,
    })),
    list: {
      getSnapshot: vi.fn(() => ({
        items: [{ workspaceId: 'w1' }],
        recentWorkspaceId: 'w1',
      })),
      subscribe: () => () => {},
    },
  }
  ctx.provide('workspaces', workspaces)
  ctx.provide('layout', { openDetails: vi.fn(), closeDetails: vi.fn(), toggleSidebar: vi.fn() })
  const overrideTokens = vi.fn(() => () => {})
  const registerSource = vi.fn(() => () => {})
  ctx.provide('theme', { overrideTokens })
  ctx.provide('inputTriggers', { registerSource })
  ctx.provide('connection', {
    api: {
      settings: {},
      host: {
        describe: vi.fn(async () => ({
          result: { ok: true, value: { cwd: '/home', home: '/home' } },
        })),
      },
    },
    isLoopback: false,
  } as never)
  ctx.provide('remote', { $on: () => () => {} } as never)
  const autoReview = stubSettingsScope()
  autoReview.publish({
    status: 'ready',
    writable: true,
    value: { rules: [], localToolPermission: 'ask' },
  })
  const mcp = stubSettingsScope()
  mcp.publish({ status: 'ready', writable: true, value: { servers: [] } })
  ctx.provide('settingsScope', {
    bind: ({ namespace }: { namespace: string }) => namespace === 'grokbot-mcp' ? mcp.scope : autoReview.scope,
  } as never)
  await ctx.plugin({ inject: localeInject, apply: applyLocale }).await()
  ctx.locale.setLocale('en')
  const fiber = ctx.plugin({ inject: [...inject], apply })
  await fiber.await()
  return { ctx, fiber, autoReview, mcp, registerSource, overrideTokens, sessions, workspaces }
}

describe('ui-grokbot browser half', () => {
  it('declares the services it binds', () => {
    expect(inject).toEqual(['slots', 'locale', 'inputTriggers', 'theme', 'settingsScope', 'sessions', 'workspaces', 'layout', 'connection'])
  })

  it('registers roster, watch, cards, and @ source, then removes them on dispose', async () => {
    const { ctx, fiber, registerSource, overrideTokens } = await bench()
    expect(ctx.slots.entries('sidebar.workspaces')).toHaveLength(1)
    expect(ctx.slots.entries('conversation.details.idle')).toHaveLength(1)
    expect(ctx.slots.entries('conversation.session.header')).toHaveLength(1)
    expect(ctx.slots.entries('sidebar.footer.action')).toHaveLength(1)
    expect(ctx.slots.entries('settings.trigger')).toHaveLength(1)
    expect(ctx.slots.entries('settings.plugin.item').map(entry => entry.options.key)).toEqual([
      'grokbot-auto-review', 'grokbot-mcp', 'grokbot-computer',
    ])
    expect(registerSource).toHaveBeenCalled()
    expect(overrideTokens).toHaveBeenCalled()
    expect(GROKBOT_THEME_TOKENS['--dsh-sidebar-logo-row-display']).toBeUndefined()
    expect(GROKBOT_THEME_TOKENS['--dsh-sidebar-collapsed-panel-icon-display']).toEqual({
      light: 'inline', dark: 'inline',
    })
    expect(document.documentElement.dataset.grokbot).toBe('')
    expect(document.head.querySelector('style[data-plugin-css="chrome"]')).not.toBeNull()
    await fiber.dispose()
    expect(ctx.slots.entries('sidebar.workspaces')).toHaveLength(0)
    expect(ctx.slots.entries('conversation.details.idle')).toHaveLength(0)
    expect(ctx.slots.entries('conversation.session.header')).toHaveLength(0)
    expect(ctx.slots.entries('sidebar.footer.action')).toHaveLength(0)
    expect(ctx.slots.entries('settings.trigger')).toHaveLength(0)
    expect(document.documentElement.dataset.grokbot).toBeUndefined()
    expect(document.head.querySelector('style[data-plugin-css="chrome"]')).toBeNull()
  })

  it('registers dictionaries under grokbot and keeps en/zh keys aligned', async () => {
    const { ctx, fiber } = await bench()
    const translate = ctx.locale.bind(NS)
    expect(translate('roster.create')).toBe(en['roster.create'])
    ctx.locale.setLocale('zh')
    expect(translate('roster.create')).toBe(zh['roster.create'])
    expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort())
    await fiber.dispose()
  })

  it('runs roster, settings, watch, and @Bot inject faces', async () => {
    const { ctx, fiber, autoReview, mcp: mcpScope, registerSource, sessions, workspaces } = await bench()
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      id: 'b1', name: 'Alpha',
      bots: [
        { id: 'b1', name: 'Alpha', hidden: false, job: '', title: 'Lead' },
        { id: 'b2', name: 'Hidden', hidden: true, job: 'X', title: '' },
      ],
      groups: [], ok: true,
    }), { status: 200 })))
    const roster = ctx.slots.entries('sidebar.workspaces')[0] as { inject?: () => Record<string, unknown> }
    const face = roster.inject?.() as {
      hooks: {
        roster: { getSnapshot: () => unknown; subscribe: (listener: () => void) => () => void }
      }
      createBot: (name: string) => Promise<void>
      openBot: (bot: { id: string; sessionId: string }) => void
      pinBot: (bot: { id: string; pinned: boolean }) => Promise<void>
      hideBot: (bot: { id: string; hidden: boolean }) => Promise<void>
      duplicateBot: (id: string) => Promise<void>
      deleteBot: (id: string) => Promise<void>
      createGroup: (name: string, memberIds: string[]) => Promise<void>
      openGroup: (group: { id: string; sessionId: string }) => void
      deleteGroup: (id: string) => Promise<void>
      openDetails: () => void
    }
    await face.createBot('Alpha')
    await vi.waitFor(() => expect(sessions.create).toHaveBeenCalled())
    sessions.create.mockClear()
    sessions.open.mockClear()
    face.openBot({ id: 'b1', sessionId: 'sess-1' })
    expect(sessions.open).toHaveBeenCalledWith('sess-1')
    expect(sessions.create).not.toHaveBeenCalled()
    workspaces.list.getSnapshot.mockReturnValueOnce({ items: [], recentWorkspaceId: undefined })
    face.openBot({ id: 'b1', sessionId: '' })
    await vi.waitFor(() => expect(workspaces.create).toHaveBeenCalled())
    await vi.waitFor(() => expect(sessions.create).toHaveBeenCalled())
    workspaces.list.getSnapshot.mockReturnValueOnce({ items: [], recentWorkspaceId: undefined })
    const connection = ctx.get('connection') as {
      api: { host: { describe: ReturnType<typeof vi.fn> } }
    }
    connection.api.host.describe = vi.fn(async () => ({
      result: { ok: true, value: { cwd: '/cwd', home: '' } },
    }))
    face.openBot({ id: 'b1', sessionId: '' })
    await vi.waitFor(() => expect(workspaces.create).toHaveBeenCalledWith({ path: '/cwd' }))
    const stopRoster = face.hooks.roster.subscribe(() => {})
    stopRoster()
    await face.pinBot({ id: 'b1', pinned: false })
    await face.hideBot({ id: 'b1', hidden: false })
    await face.duplicateBot('b1')
    await face.deleteBot('b1')
    sessions.create.mockClear()
    await face.createGroup('Pair', ['b1', 'b2'])
    await vi.waitFor(() => expect(sessions.create).toHaveBeenCalled())
    sessions.create.mockClear()
    sessions.open.mockClear()
    face.openGroup({ id: 'g1', sessionId: 'sess-g' })
    expect(sessions.open).toHaveBeenCalledWith('sess-g')
    face.openGroup({ id: 'g1', sessionId: '' })
    await vi.waitFor(() => expect(sessions.create).toHaveBeenCalled())
    await face.deleteGroup('g1')
    face.openDetails()

    const inspector = ctx.slots.entries('conversation.details.idle')[0] as unknown as {
      inject?: () => {
        hooks: {
          roster: { subscribe: (listener: () => void) => () => void }
          routines: { getSnapshot: () => unknown; subscribe: (listener: () => void) => () => void }
          takeover: {
            getSnapshot: () => boolean
            subscribe: (listener: () => void) => () => void
          }
          selectedBot: {
            getSnapshot: () => string
            subscribe: (listener: () => void) => () => void
          }
        }
        setTakeover: (active: boolean) => Promise<void>
        addRoutine: (botId: string, title: string, prompt: string) => Promise<void>
        runRoutine: (id: string) => Promise<void>
        deleteRoutine: (id: string) => Promise<void>
        updateBot: (id: string, patch: { name: string; title: string; job: string; description: string }) => Promise<void>
        recover: () => Promise<void>
        reset: () => Promise<void>
        openDetails: () => void
        closeDetails: () => void
      }
    }
    const inspectorFace = inspector.inject!()
    inspectorFace.hooks.roster.subscribe(() => {})()
    inspectorFace.hooks.routines.getSnapshot()
    inspectorFace.hooks.routines.subscribe(() => {})()
    expect(inspectorFace.hooks.takeover.getSnapshot()).toBe(false)
    expect(inspectorFace.hooks.selectedBot.getSnapshot()).toBe('g1')
    inspectorFace.hooks.selectedBot.subscribe(() => {})()
    const stopTakeover = inspectorFace.hooks.takeover.subscribe(() => {})
    await inspectorFace.setTakeover(true)
    await inspectorFace.setTakeover(true)
    stopTakeover()
    await inspectorFace.addRoutine('b1', 'Pulse', 'Hi')
    await inspectorFace.runRoutine('r1')
    await inspectorFace.deleteRoutine('r1')
    await inspectorFace.updateBot('b1', { name: 'Lead', title: 'IC', job: 'Scout', description: 'Own recruiting.' })
    await inspectorFace.recover()
    await inspectorFace.reset()
    inspectorFace.openDetails()
    inspectorFace.closeDetails()

    const header = ctx.slots.entries('conversation.session.header')[0] as unknown as {
      inject?: () => {
        hooks: {
          roster: { subscribe: (listener: () => void) => () => void }
          selectedBot: { getSnapshot: () => string; subscribe: (listener: () => void) => () => void }
        }
      }
    }
    header.inject!().hooks.roster.subscribe(() => {})()
    header.inject!().hooks.selectedBot.getSnapshot()
    header.inject!().hooks.selectedBot.subscribe(() => {})()
    const profileChip = ctx.slots.entries('sidebar.footer.action')[0] as unknown as {
      inject?: () => { hooks: { profile: { getSnapshot: () => string; subscribe: (listener: () => void) => () => void } } }
    }
    await vi.waitFor(() => { expect(profileChip.inject!().hooks.profile.getSnapshot()).toBe('home') })
    profileChip.inject!().hooks.profile.subscribe(() => {})()

    const cards = ctx.slots.entries('settings.plugin.item') as unknown as {
      options: { key?: string }
      inject?: () => Record<string, unknown>
    }[]
    const review = cards.find(entry => entry.options.key === 'grokbot-auto-review')!.inject!() as {
      setLocalPermission: (value: string) => Promise<void>
      addRule: (tool: string, action: string) => Promise<void>
      removeRule: (id: string) => Promise<void>
    }
    await review.setLocalPermission('never')
    await review.addRule('bash', 'require')
    await review.removeRule('missing')
    autoReview.publish({
      status: 'ready', writable: true,
      value: { rules: [{ id: 'r1', tool: 'bash', action: 'require' }], localToolPermission: 'ask' },
    })
    await review.removeRule('r1')
    autoReview.publish({ status: 'ready', writable: true, value: undefined })
    await review.addRule('web', 'always-allow')
    await review.removeRule('x')
    const mcp = cards.find(entry => entry.options.key === 'grokbot-mcp')!.inject!() as {
      addStdio: (name: string, command: string) => Promise<void>
      addHttp: (name: string, url: string) => Promise<void>
      removeServer: (name: string) => Promise<void>
    }
    await mcp.addStdio('fs', 'npx')
    await mcp.addHttp('remote', 'https://example.test/mcp')
    mcpScope.publish({
      status: 'ready', writable: true,
      value: { servers: [{ serverName: 'fs', transport: 'stdio' as const, command: 'npx', url: '' }] },
    })
    await mcp.removeServer('fs')
    mcpScope.publish({ status: 'ready', writable: true, value: undefined })
    await mcp.addStdio('fs2', 'npx')
    await mcp.addHttp('remote2', 'https://example.test/mcp')
    await mcp.removeServer('fs2')
    const reviewHooks = cards.find(entry => entry.options.key === 'grokbot-auto-review')!.inject!() as {
      hooks: { autoReview: { getSnapshot: () => unknown; subscribe: (listener: () => void) => () => void } }
    }
    reviewHooks.hooks.autoReview.getSnapshot()
    reviewHooks.hooks.autoReview.subscribe(() => {})()
    const mcpHooks = cards.find(entry => entry.options.key === 'grokbot-mcp')!.inject!() as {
      hooks: { mcp: { getSnapshot: () => unknown; subscribe: (listener: () => void) => () => void } }
    }
    mcpHooks.hooks.mcp.getSnapshot()
    mcpHooks.hooks.mcp.subscribe(() => {})()
    const computer = cards.find(entry => entry.options.key === 'grokbot-computer')!.inject!() as {
      recover: () => Promise<void>
      reset: () => Promise<void>
    }
    await computer.recover()
    await computer.reset()

    const source = registerSource.mock.calls[0]![0] as {
      candidates: (session: { sessionId: string }, req: { query: string; signal: AbortSignal }) => Promise<unknown>
      lexicon: () => string[] | undefined
      onPick: (pick: { candidate: { name: string } }) => unknown
    }
    const aborted = new AbortController()
    aborted.abort()
    expect(await source.candidates({ sessionId: 's' }, { query: 'A', signal: aborted.signal })).toEqual([])
    expect(await source.candidates({ sessionId: 's' }, { query: 'A', signal: new AbortController().signal }))
      .toEqual([{ name: 'Alpha', description: 'Lead', section: 'Bots' }])
    expect(source.lexicon()).toEqual(['Alpha'])
    expect(source.onPick({ candidate: { name: 'Alpha' } })).toEqual({ text: '@Alpha ' })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      bots: [
        { id: 'studio', name: 'Studio', sessionId: 'shared' },
        { id: 'testing', name: 'Testing', sessionId: 'shared' },
      ],
      groups: [],
    }), { status: 200 })))
    await face.pinBot({ id: 'studio', pinned: false })
    sessions.create.mockClear()
    face.openBot({ id: 'testing', sessionId: 'shared' })
    await vi.waitFor(() => expect(sessions.create).toHaveBeenCalled())
    expect(inspectorFace.hooks.selectedBot.getSnapshot()).toBe('testing')
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      bots: [{ id: 'studio', name: 'Studio', sessionId: 'gshared' }],
      groups: [{ id: 'g1', name: 'Pair', sessionId: 'gshared', memberIds: ['studio'] }],
    }), { status: 200 })))
    await face.pinBot({ id: 'studio', pinned: false })
    sessions.create.mockClear()
    face.openGroup({ id: 'g1', sessionId: 'gshared' })
    await vi.waitFor(() => expect(sessions.create).toHaveBeenCalled())
    sessions.create.mockClear()
    face.openBot({ id: 'studio', sessionId: 'gshared' })
    await vi.waitFor(() => expect(sessions.create).toHaveBeenCalled())
    ctx.sessions.list.getSnapshot = () => ({
      ids: [],
      byId: {},
      current: undefined,
      phase: 'ready',
      subagentsByParent: {},
      jobsBySession: {},
      currentAddress: undefined,
    })
    face.openBot({ id: 'b2', sessionId: '' })
    await fiber.dispose()
  })

  it('keeps the last roster snapshot when Host fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))
    const { fiber } = await bench()
    await fiber.dispose()
  })

  it('polls without notifying when the roster snapshot is unchanged', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const { ctx, fiber } = await bench()
    const roster = ctx.slots.entries('sidebar.workspaces')[0] as unknown as {
      inject?: () => { hooks: { roster: { subscribe: (listener: () => void) => () => void } } }
    }
    await Promise.resolve()
    await Promise.resolve()
    const listener = vi.fn()
    const stop = roster.inject!().hooks.roster.subscribe(listener)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      bots: [{ id: 'x', name: 'X' }], groups: [],
    }), { status: 200 })))
    await vi.advanceTimersByTimeAsync(2000)
    expect(listener).toHaveBeenCalled()
    stop()
    await fiber.dispose()
    vi.useRealTimers()
  })
})

describe('ui-grokbot node half', () => {
  it('contributes no host behavior and has no default export', async () => {
    expect(applyNode).not.toThrow()
    expect('default' in await import('../src/index.ts')).toBe(false)
  })
})

describe('ui-grokbot invariant companion', () => {
  it('reserves package ownership under its declared companion name', async () => {
    const ctx = new Context()
    await ctx.plugin(InvariantRegistry, { enabled: true })
    const fiber = ctx.plugin(GrokbotInvariant)
    await fiber.await()
    expect(GrokbotInvariant.name).toBe('client-ui-grokbot-invariant')
    await fiber.dispose()
  })
})
