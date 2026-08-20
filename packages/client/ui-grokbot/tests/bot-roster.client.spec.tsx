// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import type { SessionId, SessionListState } from '@deepseek-ai/dsh-client-runtime/client'
import { BotRoster, type BotRosterProps } from '../src/client/BotRoster.tsx'
import { en } from '../src/client/locales.ts'
import type { RosterView } from '../src/client/roster-api.ts'

afterEach(cleanup)

const t = makeTranslate(en)

function sessions(over: Partial<SessionListState> = {}): SessionListState {
  return {
    ids: [],
    byId: {},
    current: undefined,
    phase: 'ready',
    subagentsByParent: {},
    jobsBySession: {},
    currentAddress: undefined,
    ...over,
  }
}

function bot(over: Partial<RosterView['bots'][number]> = {}) {
  return {
    id: 'b1', name: 'Alpha', title: '', description: '', job: 'Lead', avatar: '',
    pinned: false, hidden: false, sessionId: 's1',
    ...over,
  }
}

function props(over: Partial<BotRosterProps> & { roster?: RosterView; list?: SessionListState } = {}): BotRosterProps {
  const roster = over.roster ?? { bots: [], groups: [] }
  const list = over.list ?? sessions()
  return {
    wide: true,
    expandSidebar: vi.fn(),
    t,
    useRoster: (select: (value: RosterView) => RosterView) => select(roster),
    useSessions: (select: (value: SessionListState) => SessionListState) => select(list),
    createBot: vi.fn(async () => {}),
    openBot: vi.fn(),
    pinBot: vi.fn(async () => {}),
    hideBot: vi.fn(async () => {}),
    duplicateBot: vi.fn(async () => {}),
    deleteBot: vi.fn(async () => {}),
    createGroup: vi.fn(async () => {}),
    openGroup: vi.fn(),
    deleteGroup: vi.fn(async () => {}),
    openDetails: vi.fn(),
    ...over,
  } as unknown as BotRosterProps
}

describe('BotRoster', () => {
  it('creates a Bot from the + menu and runs pin/hide/duplicate/delete', async () => {
    const createBot = vi.fn(async () => {})
    const view = props({
      createBot,
      roster: {
        bots: [bot({ pinned: true })],
        groups: [{ id: 'g1', name: 'Pair', title: '', memberIds: ['b1', 'b2'], pinned: false, hidden: false, sessionId: '' }],
      },
      list: sessions({
        ids: ['s1' as SessionId],
        current: 's1' as SessionId,
        byId: { ['s1' as SessionId]: { id: 's1' as SessionId, displayTitle: 'Alpha', running: false, blank: false, updatedAt: Date.now() } },
      }),
    })
    render(<BotRoster {...view} />)
    fireEvent.click(screen.getByLabelText(en['roster.new']))
    fireEvent.click(screen.getByText(en['roster.create']))
    fireEvent.change(screen.getByLabelText(en['roster.name']), { target: { value: 'Beta' } })
    fireEvent.submit(screen.getByLabelText(en['roster.name']).closest('form')!)
    expect(createBot).toHaveBeenCalledWith('Beta')
    fireEvent.click(screen.getByLabelText(en['roster.more']))
    expect(screen.getByRole('menu').parentElement).toBe(document.body)
    fireEvent.click(screen.getByText(en['roster.editProfile']))
    expect(view.openBot).toHaveBeenCalled()
    expect(view.openDetails).toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText(en['roster.more']))
    fireEvent.click(screen.getByLabelText(en['roster.more']))
    fireEvent.click(screen.getByText('Lead'))
    fireEvent.click(screen.getByLabelText(en['roster.more']))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    fireEvent.click(screen.getByLabelText(en['roster.more']))
    fireEvent.click(screen.getByText(en['roster.unpin']))
    expect(view.pinBot).toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText(en['roster.more']))
    fireEvent.click(screen.getByText(en['roster.hide']))
    expect(view.hideBot).toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText(en['roster.more']))
    fireEvent.click(screen.getByText(en['roster.duplicate']))
    expect(view.duplicateBot).toHaveBeenCalledWith('b1')
    fireEvent.click(screen.getByLabelText(en['roster.more']))
    fireEvent.click(screen.getByText(en['roster.delete']))
    expect(view.deleteBot).toHaveBeenCalledWith('b1')
    fireEvent.click(screen.getAllByText('Alpha')[0]!)
    expect(view.openBot).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Pair' }))
    expect(view.openGroup).toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText(en['roster.groupActions']))
    fireEvent.click(screen.getByText(en['roster.delete']))
    expect(view.deleteGroup).toHaveBeenCalledWith('g1')
  })

  it('creates a group from member checkboxes and renders the collapsed rail', () => {
    const createGroup = vi.fn(async () => {})
    const openGroup = vi.fn()
    const alpha = bot()
    const beta = bot({ id: 'b2', name: 'Beta', sessionId: '' })
    const pair = {
      id: 'g1', name: 'Pair', title: '', memberIds: ['b1', 'b2'], pinned: false, hidden: false, sessionId: 'sg',
    }
    const { rerender } = render(<BotRoster {...props({
      createGroup,
      openGroup,
      roster: { bots: [alpha, beta], groups: [] },
    })} />)
    fireEvent.click(screen.getByLabelText(en['roster.new']))
    fireEvent.click(screen.getByText(en['roster.createGroup']))
    fireEvent.change(screen.getByLabelText(en['roster.groupName']), { target: { value: 'Pair' } })
    const boxes = screen.getByLabelText(en['roster.members']).querySelectorAll('input')
    fireEvent.click(boxes[0]!)
    fireEvent.click(boxes[1]!)
    fireEvent.click(boxes[0]!)
    fireEvent.click(boxes[0]!)
    fireEvent.submit(screen.getByLabelText(en['roster.groupName']).closest('form')!)
    expect(createGroup).toHaveBeenCalledWith('Pair', ['b2', 'b1'])
    rerender(<BotRoster {...props({
      openGroup,
      roster: { bots: [alpha, beta], groups: [pair] },
      list: sessions({
        ids: ['sg' as SessionId],
        current: 'sg' as SessionId,
        byId: { ['sg' as SessionId]: { id: 'sg' as SessionId, displayTitle: 'Pair', running: false, blank: false, updatedAt: Date.now() } },
      }),
    })} />)
    expect(screen.getByText('Alpha, Beta')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Pair' }))
    expect(openGroup).toHaveBeenCalled()
    rerender(<BotRoster {...props({
      wide: false,
      openGroup,
      roster: { bots: [{ ...alpha, hidden: true }, beta], groups: [pair] },
    })} />)
    fireEvent.click(screen.getByLabelText('Beta'))
    fireEvent.click(screen.getByLabelText('Pair'))
    expect(openGroup).toHaveBeenCalledTimes(2)
    rerender(<BotRoster {...props({
      roster: {
        bots: [
          alpha,
          beta,
          bot({ id: 'b3', name: 'Gamma', sessionId: '' }),
          bot({ id: 'b4', name: 'Delta', sessionId: '' }),
        ],
        groups: [{ ...pair, memberIds: ['b1', 'b2', 'b3', 'b4', 'gone'] }],
      },
    })} />)
    expect(screen.getByText('+1')).toBeDefined()
    rerender(<BotRoster {...props({
      roster: {
        bots: [alpha, beta],
        groups: [pair, { ...pair, id: 'g2', name: 'Secret', hidden: true }],
      },
    })} />)
    expect(screen.queryByRole('button', { name: 'Secret' })).toBeNull()
    fireEvent.click(screen.getByLabelText(en['roster.groupActions']))
    fireEvent.click(screen.getByLabelText(en['roster.groupActions']))
    fireEvent.click(screen.getByLabelText(en['roster.groupActions']))
    fireEvent.keyDown(document, { key: 'Escape' })
    fireEvent.click(screen.getByLabelText(en['roster.groupActions']))
    fireEvent.click(screen.getByText(en['roster.delete']))
  })

  it('pins an unpinned Bot, shows a hidden Bot, and opens a pinned tile', () => {
    const pinBot = vi.fn(async () => {})
    const hideBot = vi.fn(async () => {})
    const openBot = vi.fn()
    render(<BotRoster {...props({
      pinBot,
      hideBot,
      openBot,
      roster: { bots: [
        bot({ pinned: true, job: '' }),
        bot({ id: 'b2', name: 'Hidden', pinned: false, hidden: true, sessionId: '' }),
      ], groups: [] },
    })} />)
    fireEvent.click(screen.getAllByText('Alpha')[0]!)
    expect(openBot).toHaveBeenCalled()
    fireEvent.click(screen.getAllByLabelText(en['roster.more'])[1]!)
    fireEvent.click(screen.getByText(en['roster.show']))
    expect(hideBot).toHaveBeenCalled()
    fireEvent.click(screen.getAllByLabelText(en['roster.more'])[0]!)
    fireEvent.click(screen.getByText(en['roster.unpin']))
    expect(pinBot).toHaveBeenCalled()
  })

  it('ignores blank create submissions, searches, and shows empty copy', () => {
    const createBot = vi.fn(async () => {})
    const createGroup = vi.fn(async () => {})
    const { rerender } = render(<BotRoster {...props({ createBot, createGroup })} />)
    expect(screen.getByText(en['roster.empty'])).toBeDefined()
    fireEvent.click(screen.getByLabelText(en['roster.new']))
    fireEvent.click(screen.getByLabelText(en['roster.new']))
    fireEvent.click(screen.getByLabelText(en['roster.new']))
    fireEvent.click(screen.getByText(en['roster.create']))
    fireEvent.submit(screen.getByLabelText(en['roster.name']).closest('form')!)
    expect(createBot).not.toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText(en['roster.new']))
    fireEvent.click(screen.getByText(en['roster.createGroup']))
    fireEvent.submit(screen.getByLabelText(en['roster.groupName']).closest('form')!)
    expect(createGroup).not.toHaveBeenCalled()
    rerender(<BotRoster {...props({
      createBot,
      roster: { bots: [bot({ job: '', title: 'Scout', description: '' })], groups: [] },
    })} />)
    expect(screen.getByText('Scout')).toBeDefined()
    rerender(<BotRoster {...props({
      createBot,
      roster: { bots: [bot({ job: '', title: 'Alpha' })], groups: [] },
    })} />)
    fireEvent.change(screen.getByLabelText(en['roster.search']), { target: { value: 'zzz' } })
    expect(screen.getByText(en['roster.noMatches'])).toBeDefined()
    fireEvent.change(screen.getByLabelText(en['roster.search']), { target: { value: 'alpha' } })
    expect(screen.getByText('Alpha')).toBeDefined()
    expect(screen.getByText(en['roster.preview'])).toBeDefined()
    rerender(<BotRoster {...props({
      roster: {
        bots: [bot()],
        groups: [{ id: 'g1', name: 'Desk', title: 'War room', memberIds: ['missing'], pinned: false, hidden: false, sessionId: '' }],
      },
    })} />)
    fireEvent.change(screen.getByLabelText(en['roster.search']), { target: { value: 'war' } })
    expect(screen.getByRole('button', { name: 'Desk' })).toBeDefined()
    expect(screen.getByText(en['roster.groups'])).toBeDefined()
  })

  it('formats recent, yesterday, weekday, and older stamps', () => {
    const now = Date.now()
    render(<BotRoster {...props({
      roster: { bots: [
        bot({ id: 'b1', name: 'Today', sessionId: 's1' }),
        bot({ id: 'b2', name: 'Yest', sessionId: 's2' }),
        bot({ id: 'b3', name: 'Week', sessionId: 's3' }),
        bot({ id: 'b4', name: 'Old', sessionId: 's4' }),
        bot({ id: 'b5', name: 'Empty', sessionId: '' }),
        bot({ id: 'b6', name: 'Missing', sessionId: 'gone' }),
      ], groups: [] },
      list: sessions({
        byId: {
          ['s1' as SessionId]: { id: 's1' as SessionId, displayTitle: 't', running: false, blank: false, updatedAt: now },
          ['s2' as SessionId]: { id: 's2' as SessionId, displayTitle: 'y', running: false, blank: false, updatedAt: now - 86_400_000 },
          ['s3' as SessionId]: { id: 's3' as SessionId, displayTitle: 'w', running: false, blank: false, updatedAt: now - 2 * 86_400_000 },
          ['s4' as SessionId]: { id: 's4' as SessionId, displayTitle: 'o', running: false, blank: false, updatedAt: now - 30 * 86_400_000 },
        },
      }),
    })} />)
    expect(screen.getByText('Today')).toBeDefined()
    expect(screen.getByText(en['roster.yesterday'])).toBeDefined()
    expect(screen.getByText('Empty')).toBeDefined()
  })
})
