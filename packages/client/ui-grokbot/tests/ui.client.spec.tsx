// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { WatchComputer } from '../src/client/WatchComputer.tsx'
import { BotInspector, type BotInspectorProps } from '../src/client/BotInspector.tsx'
import { GrokbotSessionHeader, type GrokbotSessionHeaderProps, publishBotName } from '../src/client/GrokbotSessionHeader.tsx'
import { PluginsTrigger, ProfileChip, profileNameFromHome, type ProfileChipProps } from '../src/client/Chrome.tsx'
import { BotMark, hueOf, hueStyle, initial } from '../src/client/BotMark.tsx'
import { GroupMark } from '../src/client/GroupMark.tsx'
import { AutoReviewCard, ComputerCard, McpCard, type AutoReviewCardProps, type ComputerCardProps, type McpCardProps } from '../src/client/SettingsCards.tsx'
import { en } from '../src/client/locales.ts'
import type { SettingsScopeSnapshot } from '@deepseek-ai/dsh-client-runtime/client'
import type { AutoReviewView, McpView } from '../src/client/SettingsCards.tsx'
import type { RosterView, RoutineView } from '../src/client/roster-api.ts'

afterEach(cleanup)

const t = makeTranslate(en)

describe('WatchComputer', () => {
  it('refreshes the frame src and captions the Bot screen', () => {
    vi.useFakeTimers()
    render(<WatchComputer t={t} botName="Studio" />)
    expect(screen.getByText("Studio's screen")).toBeDefined()
    const img = screen.getByAltText(en['watch.alt']) as HTMLImageElement
    const first = img.getAttribute('src')
    act(() => { vi.advanceTimersByTime(1500) })
    expect(img.getAttribute('src')).not.toBe(first)
    fireEvent.error(img)
    cleanup()
    render(<WatchComputer t={t} botName="" />)
    expect(screen.getByText(en['inspector.screen'])).toBeDefined()
    vi.useRealTimers()
  })

  it('treats a 1×1 computer frame as empty and a real frame as live', () => {
    render(<WatchComputer t={t} botName="Studio" />)
    const img = screen.getByAltText(en['watch.alt']) as HTMLImageElement
    Object.defineProperty(img, 'naturalWidth', { configurable: true, value: 1 })
    Object.defineProperty(img, 'naturalHeight', { configurable: true, value: 1 })
    fireEvent.load(img)
    expect(img.className).toMatch(/broken/)
    Object.defineProperty(img, 'naturalWidth', { configurable: true, value: 800 })
    Object.defineProperty(img, 'naturalHeight', { configurable: true, value: 500 })
    fireEvent.load(img)
    expect(img.className).not.toMatch(/broken/)
  })
})

function scope<T>(over: Partial<SettingsScopeSnapshot<T>>): SettingsScopeSnapshot<T> {
  return {
    status: 'ready',
    value: undefined,
    base: undefined,
    user: undefined,
    revision: 1,
    writable: true,
    mode: 'host',
    ...over,
  }
}

describe('settings cards', () => {
  it('edits Auto Review permission and rules', () => {
    const setLocalPermission = vi.fn(async () => {})
    const addRule = vi.fn(async () => {})
    const removeRule = vi.fn(async () => {})
    const snapshot = scope<AutoReviewView>({
      value: {
        localToolPermission: 'ask',
        rules: [
          { id: 'r1', tool: 'bash', action: 'require' },
          { id: 'r2', tool: 'web', action: 'always-allow' },
        ],
      },
    })
    const card: AutoReviewCardProps = {
      t,
      useAutoReview: (select: (value: typeof snapshot) => typeof snapshot) => select(snapshot),
      setLocalPermission,
      addRule,
      removeRule,
    } as unknown as AutoReviewCardProps
    render(<AutoReviewCard {...card} />)
    fireEvent.change(screen.getByLabelText(en['review.local']), { target: { value: 'never' } })
    expect(setLocalPermission).toHaveBeenCalledWith('never')
    fireEvent.click(screen.getAllByText(en['review.remove'])[0]!)
    expect(removeRule).toHaveBeenCalledWith('r1')
    fireEvent.click(screen.getByText(en['review.allow']))
    expect(addRule).toHaveBeenCalledWith('bash', 'always-allow')
    fireEvent.change(screen.getByLabelText(en['review.tool']), { target: { value: 'web' } })
    fireEvent.submit(screen.getByLabelText(en['review.tool']).closest('form')!)
    expect(addRule).toHaveBeenCalledWith('web', 'require')
  })

  it('renders Auto Review loading and unavailable states', () => {
    const loading: AutoReviewCardProps = {
      t,
      useAutoReview: (select: (value: SettingsScopeSnapshot<AutoReviewView>) => SettingsScopeSnapshot<AutoReviewView>) =>
        select(scope({ status: 'loading' })),
    } as unknown as AutoReviewCardProps
    const { rerender } = render(<AutoReviewCard {...loading} />)
    expect(screen.getByText(en['card.loading'])).toBeDefined()
    rerender(<AutoReviewCard {...{
      ...loading,
      useAutoReview: (select: (value: SettingsScopeSnapshot<AutoReviewView>) => SettingsScopeSnapshot<AutoReviewView>) =>
        select(scope({ status: 'unavailable' })),
    } as unknown as AutoReviewCardProps} />)
    expect(screen.getByText(en['card.unavailable'])).toBeDefined()
  })

  it('adds and removes MCP servers', () => {
    const addStdio = vi.fn(async () => {})
    const addHttp = vi.fn(async () => {})
    const removeServer = vi.fn(async () => {})
    const snapshot = scope<McpView>({
      value: { servers: [
        { serverName: 'fs', transport: 'stdio', command: 'npx', url: '' },
        { serverName: 'remote', transport: 'streamable-http', command: '', url: 'https://example.test/mcp' },
      ] },
    })
    render(<McpCard {...{
      t,
      useMcp: (select: (value: typeof snapshot) => typeof snapshot) => select(snapshot),
      addStdio,
      addHttp,
      removeServer,
    } as unknown as McpCardProps} />)
    fireEvent.click(screen.getAllByText(en['mcp.delete'])[0]!)
    expect(removeServer).toHaveBeenCalledWith('fs')
    fireEvent.change(screen.getByLabelText(en['mcp.name']), { target: { value: 'fs2' } })
    fireEvent.change(screen.getByLabelText(en['mcp.command']), { target: { value: 'uvx' } })
    fireEvent.change(screen.getByLabelText(en['mcp.url']), { target: { value: 'https://other.test/mcp' } })
    fireEvent.submit(screen.getByLabelText(en['mcp.name']).closest('form')!)
    expect(addStdio).toHaveBeenCalled()
    fireEvent.submit(screen.getByLabelText(en['mcp.url']).closest('form')!)
    expect(addHttp).toHaveBeenCalled()
  })

  it('renders MCP loading/unavailable and computer recover/reset', () => {
    const mcpLoading: McpCardProps = {
      t,
      useMcp: (select: (value: SettingsScopeSnapshot<McpView>) => SettingsScopeSnapshot<McpView>) =>
        select(scope({ status: 'loading' })),
    } as unknown as McpCardProps
    const { rerender } = render(<McpCard {...mcpLoading} />)
    expect(screen.getByText(en['card.loading'])).toBeDefined()
    rerender(<McpCard {...{
      ...mcpLoading,
      useMcp: (select: (value: SettingsScopeSnapshot<McpView>) => SettingsScopeSnapshot<McpView>) =>
        select(scope({ status: 'unavailable' })),
    } as unknown as McpCardProps} />)
    expect(screen.getByText(en['card.unavailable'])).toBeDefined()
    cleanup()
    const recover = vi.fn(async () => {})
    const reset = vi.fn(async () => {})
    render(<ComputerCard {...{ t, recover, reset } as unknown as ComputerCardProps} />)
    fireEvent.click(screen.getByText(en['computer.recover']))
    fireEvent.click(screen.getByText(en['computer.reset']))
    expect(recover).toHaveBeenCalled()
    expect(reset).toHaveBeenCalled()
  })
})

function inspector(over: {
  roster?: RosterView
  routines?: RoutineView[]
  sessionId?: string
  useTakeover?: (select: (value: boolean) => boolean) => boolean
  useSelectedBot?: (select: (value: string) => string) => string
} = {}): BotInspectorProps {
  const roster = over.roster ?? { bots: [], groups: [] }
  const routines = over.routines ?? []
  return {
    t,
    sessionId: 's1',
    useRoster: (select: (value: RosterView) => RosterView) => select(roster),
    useRoutines: (select: (value: RoutineView[]) => RoutineView[]) => select(routines),
    useTakeover: (select: (value: boolean) => boolean) => select(false),
    setTakeover: vi.fn(async () => {}),
    addRoutine: vi.fn(async () => {}),
    runRoutine: vi.fn(async () => {}),
    deleteRoutine: vi.fn(async () => {}),
    recover: vi.fn(async () => {}),
    reset: vi.fn(async () => {}),
    updateBot: vi.fn(async () => {}),
    openDetails: vi.fn(),
    closeDetails: vi.fn(),
    useSelectedBot: (select: (value: string) => string) => select(''),
    ...over,
  } as unknown as BotInspectorProps
}

describe('BotInspector', () => {
  it('opens details, recovers, and creates then runs a routine', () => {
    const view = inspector({
      roster: { bots: [{
        id: 'b1', name: 'Studio', title: '', description: '', job: '', avatar: '',
        pinned: false, hidden: false, sessionId: 's1',
      }], groups: [] },
      routines: [{ id: 'r1', botId: 'b1', title: 'Pulse', prompt: 'hi', enabled: true, kind: 'every' }],
    })
    render(<BotInspector {...view} />)
    expect(view.openDetails).toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText(en['computer.menu']))
    fireEvent.click(screen.getByText(en['watch.takeover']))
    expect(view.setTakeover).toHaveBeenCalledWith(true)
    fireEvent.click(screen.getByLabelText(en['computer.menu']))
    fireEvent.click(screen.getByText(en['computer.recover']))
    expect(view.recover).toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText(en['computer.menu']))
    fireEvent.click(screen.getByText(en['computer.reset']))
    expect(view.reset).toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText(en['watch.hide']))
    expect(view.closeDetails).toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText(en['profile.name']), { target: { value: 'Lead' } })
    fireEvent.change(screen.getByLabelText(en['profile.title']), { target: { value: 'IC' } })
    fireEvent.change(screen.getByLabelText(en['profile.job']), { target: { value: 'Scout' } })
    fireEvent.change(screen.getByLabelText(en['profile.description']), { target: { value: 'Own recruiting.' } })
    fireEvent.click(screen.getByText(en['profile.save']))
    expect(view.updateBot).toHaveBeenCalledWith('b1', {
      name: 'Lead', title: 'IC', job: 'Scout', description: 'Own recruiting.',
    })
    fireEvent.change(screen.getByLabelText(en['profile.name']), { target: { value: '   ' } })
    fireEvent.submit(screen.getByLabelText(en['profile.name']).closest('form')!)
    expect(view.updateBot).toHaveBeenCalledTimes(1)
    fireEvent.change(screen.getByLabelText(en['routines.title']), { target: { value: 'Pulse' } })
    fireEvent.change(screen.getByLabelText(en['routines.prompt']), { target: { value: 'hi' } })
    fireEvent.submit(screen.getByLabelText(en['routines.title']).closest('form')!)
    expect(view.addRoutine).toHaveBeenCalled()
    fireEvent.click(screen.getByText(en['routines.run']))
    fireEvent.click(screen.getByText(en['routines.delete']))
    expect(view.runRoutine).toHaveBeenCalled()
    expect(view.deleteRoutine).toHaveBeenCalled()
  })

  it('shows the empty routine state and starts create', () => {
    const view = inspector({
      roster: { bots: [{
        id: 'b1', name: 'Studio', title: '', description: '', job: '', avatar: '',
        pinned: false, hidden: false, sessionId: 's1',
      }], groups: [] },
    })
    render(<BotInspector {...view} />)
    expect(screen.getByText(en['routines.empty'])).toBeDefined()
    expect(screen.getByText(en['routines.title'])).toBeDefined()
    fireEvent.click(screen.getByText(en['routines.create']))
    fireEvent.submit(screen.getByLabelText(en['routines.title']).closest('form')!)
    expect(view.addRoutine).toHaveBeenCalled()
  })

  it('resumes a taken-over computer', () => {
    const view = inspector({
      roster: { bots: [{
        id: 'b1', name: 'Studio', title: '', description: '', job: '', avatar: '',
        pinned: false, hidden: false, sessionId: 's1',
      }], groups: [] },
      useTakeover: (select: (value: boolean) => boolean) => select(true),
    })
    render(<BotInspector {...view} />)
    fireEvent.click(screen.getByLabelText(en['computer.menu']))
    fireEvent.click(screen.getByText(en['watch.resume']))
    expect(view.setTakeover).toHaveBeenCalledWith(false)
  })

  it('renders without a matching Bot', () => {
    render(<BotInspector {...inspector()} />)
    expect(screen.getByText(en['routines.empty'])).toBeDefined()
    expect(screen.queryByText(en['routines.create'])).toBeNull()
    expect(screen.queryByText(en['profile.heading'])).toBeNull()
  })

  it('falls back to a Bot that already has a session', () => {
    render(<BotInspector {...inspector({
      sessionId: 'missing',
      roster: { bots: [{
        id: 'b1', name: 'Studio', title: '', description: '', job: '', avatar: '',
        pinned: false, hidden: false, sessionId: 's2',
      }], groups: [] },
    })} />)
    expect(screen.getByText("Studio's screen")).toBeDefined()
  })

  it('prefers the roster-selected Bot when several share a session', () => {
    render(<BotInspector {...inspector({
      roster: { bots: [
        {
          id: 'b1', name: 'Studio', title: '', description: '', job: '', avatar: '',
          pinned: false, hidden: false, sessionId: 's1',
        },
        {
          id: 'b2', name: 'Testing', title: '', description: '', job: '', avatar: '',
          pinned: false, hidden: false, sessionId: 's1',
        },
      ], groups: [] },
      useSelectedBot: (select: (value: string) => string) => select('b2'),
    })} />)
    expect(screen.getByDisplayValue('Testing')).toBeDefined()
  })

  it('hides Agent settings and routines for a group chat', () => {
    render(<BotInspector {...inspector({
      roster: {
        bots: [{
          id: 'b1', name: 'Studio', title: '', description: '', job: '', avatar: '',
          pinned: false, hidden: false, sessionId: 's1',
        }],
        groups: [{
          id: 'g1', name: 'Pair', title: '', memberIds: ['b1'], pinned: false, hidden: false, sessionId: 'sg',
        }],
      },
      useSelectedBot: (select: (value: string) => string) => select('g1'),
    })} />)
    expect(screen.queryByText(en['profile.heading'])).toBeNull()
    expect(screen.queryByText(en['routines.title'])).toBeNull()
    expect(screen.getByText("Pair's screen")).toBeDefined()
  })
})

describe('GrokbotSessionHeader', () => {
  it('titles the current Bot and publishes its name', () => {
    const roster: RosterView = {
      bots: [{
        id: 'b1', name: 'Studio', title: '', description: '', job: '', avatar: '',
        pinned: false, hidden: false, sessionId: 's1',
      }],
      groups: [],
    }
    render(<GrokbotSessionHeader {...{
      sessionId: 's1',
      t,
      useRoster: (select: (value: RosterView) => RosterView) => select(roster),
      useSelectedBot: (select: (value: string) => string) => select(''),
    } as unknown as GrokbotSessionHeaderProps} />)
    expect(screen.getByText('Studio')).toBeDefined()
    expect(document.documentElement.dataset.grokbotName).toBe('Studio')
    cleanup()
    expect(document.documentElement.dataset.grokbotName).toBeUndefined()
  })

  it('falls back to any bound Bot and stays empty without one', () => {
    const roster: RosterView = {
      bots: [{
        id: 'b1', name: 'Studio', title: '', description: '', job: '', avatar: '',
        pinned: false, hidden: false, sessionId: 's2',
      }],
      groups: [],
    }
    const { rerender } = render(<GrokbotSessionHeader {...{
      sessionId: 'missing',
      t,
      useRoster: (select: (value: RosterView) => RosterView) => select(roster),
      useSelectedBot: (select: (value: string) => string) => select(''),
    } as unknown as GrokbotSessionHeaderProps} />)
    expect(screen.getByText('Studio')).toBeDefined()
    rerender(<GrokbotSessionHeader {...{
      sessionId: 'missing',
      t,
      useRoster: (select: (value: RosterView) => RosterView) => select({ bots: [], groups: [] }),
      useSelectedBot: (select: (value: string) => string) => select(''),
    } as unknown as GrokbotSessionHeaderProps} />)
    expect(screen.queryByText('Studio')).toBeNull()
  })

  it('titles a group with stacked member marks', () => {
    const roster: RosterView = {
      bots: [{
        id: 'b1', name: 'Studio', title: '', description: '', job: '', avatar: '',
        pinned: false, hidden: false, sessionId: 's1',
      }, {
        id: 'b2', name: 'Testing', title: '', description: '', job: '', avatar: '',
        pinned: false, hidden: false, sessionId: '',
      }],
      groups: [{
        id: 'g1', name: 'Pair', title: '', memberIds: ['b1', 'b2'], pinned: false, hidden: false, sessionId: 'sg',
      }],
    }
    render(<GrokbotSessionHeader {...{
      sessionId: 'sg',
      t,
      useRoster: (select: (value: RosterView) => RosterView) => select(roster),
      useSelectedBot: (select: (value: string) => string) => select('g1'),
    } as unknown as GrokbotSessionHeaderProps} />)
    expect(screen.getByText('Pair')).toBeDefined()
    expect(document.documentElement.dataset.grokbotName).toBe('Pair')
  })
})

describe('sidebar chrome', () => {
  it('labels Plugins in the wide trigger and hides the word on the rail', () => {
    const unusedHook = (() => { throw new Error('unused') }) as never
    const kit = { useSessions: unusedHook, useWorkspaces: unusedHook }
    const { rerender } = render(<PluginsTrigger {...kit} wide t={t} />)
    expect(screen.getByText(en['settings.plugins'])).toBeDefined()
    rerender(<PluginsTrigger {...kit} wide={false} t={t} />)
    expect(screen.queryByText(en['settings.plugins'])).toBeNull()
  })

  it('renders a profile chip from the home basename', () => {
    expect(profileNameFromHome('/Users/kk')).toBe('kk')
    expect(profileNameFromHome('/Users/kk/')).toBe('kk')
    expect(profileNameFromHome('C:\\Users\\kk')).toBe('kk')
    expect(profileNameFromHome('')).toBe('')
    render(<ProfileChip {...{
      wide: true,
      t,
      useProfile: (select: (value: string) => string) => select('Kevin'),
    } as unknown as ProfileChipProps} />)
    expect(screen.getByText('Kevin')).toBeDefined()
    cleanup()
    const { container } = render(<ProfileChip {...{
      wide: false,
      t,
      useProfile: (select: (value: string) => string) => select(''),
    } as unknown as ProfileChipProps} />)
    expect(container.firstChild).toBeNull()
  })

  it('paints blob marks for a name', () => {
    expect(initial('')).toBe('?')
    expect(hueOf('Studio')).toBeGreaterThanOrEqual(0)
    expect(hueStyle('Studio')['--grokbot-avatar-hue' as never]).toBeDefined()
    render(<BotMark name="Studio" size={40} tile />)
    render(<GroupMark names={[]} size={24} />)
    render(<GroupMark names={['Studio']} size={24} />)
    render(<GroupMark names={['Studio', 'Testing']} size={32} />)
    render(<GroupMark names={['A', 'B', 'C']} size={40} />)
    render(<GroupMark names={['A', 'B', 'C', 'D']} size={40} />)
    expect(screen.getByText('+1')).toBeDefined()
    publishBotName('Studio')
    expect(document.documentElement.dataset.grokbotName).toBe('Studio')
    publishBotName('')
    expect(document.documentElement.dataset.grokbotName).toBeUndefined()
  })
})
