/**
 * Grokbot browser half: Bot roster, Watch computer, settings cards, @Bots, theme.
 */
import type { ClientContext, SessionId, SettingsScope, SettingsScopeSnapshot, WorkspaceId } from '@deepseek-ai/dsh-client-runtime/client'
import type { HostObservable } from '@deepseek-ai/dsh-client-ui-slots'
import type { InputTriggerServiceContract, InputTriggerSource } from '@deepseek-ai/dsh-client-ui-input-trigger/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-theme/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings-plugins/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import chromeCss from './chrome.css?inline'
import { BotRoster } from './BotRoster.tsx'
import { BotInspector } from './BotInspector.tsx'
import { GrokbotSessionHeader } from './GrokbotSessionHeader.tsx'
import { PluginsTrigger, ProfileChip, profileNameFromHome } from './Chrome.tsx'
import { AutoReviewCard, ComputerCard, McpCard, type AutoReviewView, type McpView } from './SettingsCards.tsx'
import { en, NS, zh, type GrokbotKey } from './locales.ts'
import { GROKBOT_THEME_TOKENS } from './theme.ts'
import {
  createBot, createGroup, createRoutine, deleteBot, deleteGroup, deleteRoutine,
  duplicateBot, fetchRoster, fetchRoutines, patchBot, patchGroup, recoverComputer, resetComputer,
  runRoutine, setComputerTakeover, type BotProfileFields, type RosterView, type RoutineView,
} from './roster-api.ts'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Grokbot roster, watch, and settings copy. */
    grokbot: GrokbotKey
  }
}

/** Required services. */
export const inject = ['slots', 'locale', 'inputTriggers', 'theme', 'settingsScope', 'sessions', 'workspaces', 'layout', 'connection']

/**
 * Register grokbot UI contributions.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ui-grokbot: dictionaries')
  ctx.effect(
    () => ctx.theme.overrideTokens('@deepseek-ai/dsh-client-ui-grokbot', GROKBOT_THEME_TOKENS),
    'ui-grokbot: theme',
  )
  ctx.effect(() => {
    /* v8 ignore next -- node plugin-bench has no document; the web fiber always does. */
    if (typeof document === 'undefined') return () => {}
    document.documentElement.dataset.grokbot = ''
    const tag = document.createElement('style')
    tag.dataset.plugin = '@deepseek-ai/dsh-client-ui-grokbot'
    tag.dataset.pluginCss = 'chrome'
    tag.textContent = chromeCss
    document.head.appendChild(tag)
    return () => {
      tag.remove()
      delete document.documentElement.dataset.grokbot
      delete document.documentElement.dataset.grokbotName
    }
  }, 'ui-grokbot: chrome')

  const rosterPoll = pollSource(fetchRoster, { bots: [], groups: [] }, 2000)
  const routinePoll = pollSource(fetchRoutines, [] as RoutineView[], 4000)
  ctx.effect(() => rosterPoll.dispose, 'ui-grokbot: roster poll')
  ctx.effect(() => routinePoll.dispose, 'ui-grokbot: routine poll')

  const takeover = flagSource(false)
  const selectedBot = textSource('')
  ctx.slots.inject('sidebar.workspaces', () => ctx.slots.register({
    name: 'sidebar.workspaces',
    locale: NS,
    inject: () => ({
      hooks: { roster: rosterPoll.source },
      createBot: async (name: string) => {
        const bot = await createBot(name)
        selectedBot.set(bot.id)
        await bindOwner(ctx, { kind: 'bot', id: bot.id })
        await rosterPoll.refresh()
      },
      openBot: (bot: { id: string; sessionId: string }) => {
        selectedBot.set(bot.id)
        openBound(ctx, { kind: 'bot', id: bot.id, sessionId: bot.sessionId }, rosterPoll)
      },
      pinBot: async (bot: { id: string; pinned: boolean }) => {
        await patchBot(bot.id, { pinned: !bot.pinned })
        await rosterPoll.refresh()
      },
      hideBot: async (bot: { id: string; hidden: boolean }) => {
        await patchBot(bot.id, { hidden: !bot.hidden })
        await rosterPoll.refresh()
      },
      duplicateBot: async (id: string) => {
        await duplicateBot(id)
        await rosterPoll.refresh()
      },
      deleteBot: async (id: string) => {
        await deleteBot(id)
        await rosterPoll.refresh()
      },
      createGroup: async (name: string, memberIds: string[]) => {
        const group = await createGroup(name, memberIds)
        selectedBot.set(group.id)
        await bindOwner(ctx, { kind: 'group', id: group.id })
        await rosterPoll.refresh()
      },
      openGroup: (group: { id: string; sessionId: string }) => {
        selectedBot.set(group.id)
        openBound(ctx, { kind: 'group', id: group.id, sessionId: group.sessionId }, rosterPoll)
      },
      deleteGroup: async (id: string) => {
        await deleteGroup(id)
        await rosterPoll.refresh()
      },
      openDetails: () => { ctx.layout.openDetails() },
    }),
  }, BotRoster))

  ctx.slots.inject('conversation.details.idle', () => ctx.slots.register({
    name: 'conversation.details.idle',
    locale: NS,
    inject: () => ({
      hooks: { roster: rosterPoll.source, routines: routinePoll.source, takeover: takeover.source, selectedBot: selectedBot.source },
      setTakeover: async (active: boolean) => {
        await setComputerTakeover(active)
        takeover.set(active)
      },
      addRoutine: async (botId: string, title: string, prompt: string) => {
        await createRoutine({ botId, title, prompt, everySeconds: 3600 })
        await routinePoll.refresh()
      },
      runRoutine: async (id: string) => { await runRoutine(id) },
      deleteRoutine: async (id: string) => {
        await deleteRoutine(id)
        await routinePoll.refresh()
      },
      recover: () => recoverComputer(),
      reset: () => resetComputer(),
      updateBot: async (id: string, patch: BotProfileFields) => {
        await patchBot(id, patch)
        await rosterPoll.refresh()
      },
      openDetails: () => { ctx.layout.openDetails() },
      closeDetails: () => { ctx.layout.closeDetails() },
    }),
  }, BotInspector))

  ctx.slots.inject('conversation.session.header', () => ctx.slots.register({
    name: 'conversation.session.header',
    locale: NS,
    priority: -1,
    inject: () => ({ hooks: { roster: rosterPoll.source, selectedBot: selectedBot.source } }),
  }, GrokbotSessionHeader))

  const profile = textSource('')
  ctx.effect(() => {
    void hostApi(ctx).describe({}).then((response) => {
      /* v8 ignore next -- Host describe failures leave the profile chip empty. */
      if (!response.result.ok) return
      profile.set(profileNameFromHome(response.result.value.home))
    })
    return () => {}
  }, 'ui-grokbot: profile')
  ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
    name: 'sidebar.footer.action',
    id: 'grokbot-profile',
    order: 100,
    locale: NS,
    inject: () => ({ hooks: { profile: profile.source } }),
  }, ProfileChip))

  ctx.slots.inject('settings.trigger', () => ctx.slots.register({
    name: 'settings.trigger',
    locale: NS,
    priority: -1,
  }, PluginsTrigger))

  const autoReview = ctx.settingsScope.bind<AutoReviewView>({ namespace: 'grokbot-auto-review' })
  const mcp = ctx.settingsScope.bind<McpView>({ namespace: 'grokbot-mcp' })
  ctx.slots.inject('settings.plugin.item', function* () {
    yield ctx.slots.register({
      name: 'settings.plugin.item',
      key: 'grokbot-auto-review',
      locale: NS,
      inject: () => autoReviewInject(autoReview),
    }, AutoReviewCard)
    yield ctx.slots.register({
      name: 'settings.plugin.item',
      key: 'grokbot-mcp',
      locale: NS,
      inject: () => mcpInject(mcp),
    }, McpCard)
    yield ctx.slots.register({
      name: 'settings.plugin.item',
      key: 'grokbot-computer',
      locale: NS,
      inject: () => ({
        recover: () => recoverComputer(),
        reset: () => resetComputer(),
      }),
    }, ComputerCard)
  })

  const inputTriggers = ctx.get('inputTriggers') as InputTriggerServiceContract
  const source: InputTriggerSource = {
    trigger: '@',
    name: 'bots',
    order: 3,
    candidates(_session, { query, signal }) {
      const roster = rosterPoll.source.getSnapshot()
      if (signal.aborted) return Promise.resolve([])
      const needle = query.toLowerCase()
      return Promise.resolve(
        roster.bots
          .filter(bot => !bot.hidden && bot.name.toLowerCase().startsWith(needle))
          .map(bot => ({ name: bot.name, description: bot.job || bot.title, section: 'Bots' })),
      )
    },
    lexicon() {
      return rosterPoll.source.getSnapshot().bots.filter(bot => !bot.hidden).map(bot => bot.name)
    },
    onPick({ candidate }) {
      return { text: `@${candidate.name} ` }
    },
  }
  ctx.effect(() => inputTriggers.registerSource(source), 'ui-grokbot: @bots')
}

function openBound(
  ctx: ClientContext,
  owner: { kind: 'bot' | 'group'; id: string; sessionId: string },
  rosterPoll: { source: HostObservable<RosterView>; refresh: () => Promise<void> },
): void {
  const roster = rosterPoll.source.getSnapshot()
  if (owner.sessionId.length === 0 || sessionClaimed(roster, owner.id, owner.sessionId)) {
    void bindOwner(ctx, { kind: owner.kind, id: owner.id }).then(() => rosterPoll.refresh())
  } else {
    ctx.sessions.open(owner.sessionId as SessionId)
  }
}

function sessionClaimed(roster: RosterView, ownerId: string, sessionId: string): boolean {
  return roster.bots.some(bot => bot.id !== ownerId && bot.sessionId === sessionId)
    || roster.groups.some(group => group.id !== ownerId && group.sessionId === sessionId)
}

async function bindOwner(ctx: ClientContext, owner: { kind: 'bot' | 'group'; id: string }): Promise<void> {
  const sessionId = await ensureSession(ctx)
  if (owner.kind === 'bot') await patchBot(owner.id, { sessionId })
  else await patchGroup(owner.id, { sessionId })
}

async function ensureSession(ctx: ClientContext): Promise<SessionId> {
  const list = ctx.workspaces.list.getSnapshot()
  let workspaceId = list.recentWorkspaceId ?? list.items[0]?.workspaceId
  if (workspaceId === undefined) {
    const response = await hostApi(ctx).describe({})
    /* v8 ignore next 3 -- Host describe failures abort Bot session bind. */
    if (!response.result.ok) {
      throw new Error(response.result.error.message)
    }
    const created = await ctx.workspaces.create({ path: response.result.value.home || response.result.value.cwd })
    workspaceId = created.workspaceId
  }
  const sessionId = await mintSession(ctx, workspaceId)
  ctx.sessions.open(sessionId)
  return sessionId
}

/**
 * Mint a Session through the runtime create that is not on the ISessions face.
 * Binding a Bot or group cannot use `connectWorkspace`, which reuses the workspace blank session.
 * @param ctx - client root context.
 * @param workspaceId - workspace the new Session belongs to.
 * @returns the minted session id.
 */
function mintSession(ctx: ClientContext, workspaceId: WorkspaceId): Promise<SessionId> {
  return (ctx.sessions as ClientContext['sessions'] & {
    create(opts: { workspaceId: WorkspaceId }): Promise<SessionId>
  }).create({ workspaceId })
}

function hostApi(ctx: ClientContext): {
  describe(payload: object): Promise<{
    result:
      | { ok: true; value: { home: string; cwd: string } }
      | { ok: false; error: { message: string } }
  }>
} {
  return (ctx.get('connection') as {
    api: {
      host: {
        describe(payload: object): Promise<{
          result:
            | { ok: true; value: { home: string; cwd: string } }
            | { ok: false; error: { message: string } }
        }>
      }
    }
  }).api.host
}

function autoReviewInject(scope: SettingsScope<AutoReviewView>) {
  return {
    hooks: { autoReview: scopeSource(scope) },
    setLocalPermission: (value: AutoReviewView['localToolPermission']) => scope.set('localToolPermission', value),
    addRule: (tool: string, action: AutoReviewView['rules'][number]['action']) => {
      const current = scope.getSnapshot().value?.rules ?? []
      return scope.set('rules', [...current, { id: `rule-${String(Date.now())}`, tool, action }])
    },
    removeRule: (id: string) => {
      const current = scope.getSnapshot().value?.rules ?? []
      return scope.set('rules', current.filter(rule => rule.id !== id))
    },
  }
}

function mcpInject(scope: SettingsScope<McpView>) {
  return {
    hooks: { mcp: scopeSource(scope) },
    addStdio: (serverName: string, command: string) => {
      const servers = scope.getSnapshot().value?.servers ?? []
      return scope.set('servers', [...servers, { serverName, transport: 'stdio' as const, command, url: '' }])
    },
    addHttp: (serverName: string, url: string) => {
      const servers = scope.getSnapshot().value?.servers ?? []
      return scope.set('servers', [...servers, { serverName, transport: 'streamable-http' as const, command: '', url }])
    },
    removeServer: (serverName: string) => {
      const servers = scope.getSnapshot().value?.servers ?? []
      return scope.set('servers', servers.filter(server => server.serverName !== serverName))
    },
  }
}

function scopeSource<T>(scope: SettingsScope<T>): HostObservable<SettingsScopeSnapshot<T>> {
  return {
    getSnapshot: () => scope.getSnapshot(),
    subscribe: listener => scope.subscribe(listener),
  }
}

function pollSource<T>(read: () => Promise<T>, fallback: T, intervalMs: number): {
  source: HostObservable<T>
  refresh: () => Promise<void>
  dispose: () => void
} {
  let snapshot = fallback
  const listeners = new Set<() => void>()
  const refresh = async () => {
    try {
      const next = await read()
      const changed = JSON.stringify(next) !== JSON.stringify(snapshot)
      snapshot = next
      if (changed) {
        for (const listener of listeners) listener()
      }
    } catch {
      // Keep the last good snapshot when the Host is briefly unreachable.
    }
  }
  void refresh()
  const timer = setInterval(() => { void refresh() }, intervalMs)
  return {
    source: {
      getSnapshot: () => snapshot,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
    refresh,
    dispose: () => { clearInterval(timer) },
  }
}

function flagSource(initial: boolean): {
  source: HostObservable<boolean>
  set: (value: boolean) => void
} {
  return textSource(initial)
}

function textSource<T>(initial: T): {
  source: HostObservable<T>
  set: (value: T) => void
} {
  let snapshot = initial
  const listeners = new Set<() => void>()
  return {
    source: {
      getSnapshot: () => snapshot,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    },
    set: (value) => {
      if (value === snapshot) return
      snapshot = value
      for (const listener of listeners) listener()
    },
  }
}
