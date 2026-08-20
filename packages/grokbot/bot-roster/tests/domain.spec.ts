import { describe, expect, it } from 'vitest'
import {
  BotId, GROUP_MAX, GROUP_MIN, GroupId, ROSTER_CAP, RosterError, botInstructions,
  createBot, createGroup, deleteBot, deleteGroup, describeCreateBotResult, duplicateBot, emptyRoster,
  findBot, findBySession, findGroup, groupInstructions, parseRoster, rosterSize,
  serializeRoster, updateBot, updateGroup,
} from '../src/domain.ts'

function seed() {
  const first = createBot(emptyRoster(), { name: 'Alpha', job: 'Research', description: 'Finds facts' }, 1)
  const second = createBot(first.state, { name: 'Beta', title: 'Ops' }, 2)
  return { first: first.bot, second: second.bot, state: second.state }
}

describe('roster domain', () => {
  it('creates, serializes, and parses Bots', () => {
    const { first, state } = seed()
    expect(first.name).toBe('Alpha')
    expect(first.title).toBe('Alpha')
    expect(first.sessionId).toBe('')
    expect(rosterSize(state)).toBe(2)
    const roundtrip = parseRoster(serializeRoster(state))
    expect(roundtrip.bots.map(bot => bot.name)).toEqual(['Alpha', 'Beta'])
    expect(findBot(roundtrip, first.id)?.job).toBe('Research')
  })

  it('rejects empty names and the combined cap', () => {
    expect(() => createBot(emptyRoster(), { name: '  ' }, 0)).toThrow(RosterError)
    let state = emptyRoster()
    for (let index = 0; index < ROSTER_CAP; index++) {
      state = createBot(state, { name: `Bot ${String(index)}` }, index).state
    }
    expect(() => createBot(state, { name: 'overflow' }, 99)).toThrow(/cap/)
    const last = state.bots[0]!
    expect(() => duplicateBot(state, last.id, 100)).toThrow(/cap/)
    expect(() => createGroup(state, { name: 'Pair', memberIds: [state.bots[0]!.id, state.bots[1]!.id] }, 101))
      .toThrow(/cap/)
  })

  it('duplicates without session history and updates pin/hide/session', () => {
    const { first, state } = seed()
    const patched = updateBot(state, first.id, {
      description: 'Notes', job: 'Ops', avatar: 'a.png', pinned: false, hidden: false,
    })
    expect(patched.bot.description).toBe('Notes')
    expect(patched.bot.job).toBe('Ops')
    expect(patched.bot.avatar).toBe('a.png')
    expect(patched.bot.pinned).toBe(false)
    const bound = updateBot(patched.state, first.id, { sessionId: 'sess-1', pinned: true })
    const copy = duplicateBot(bound.state, first.id, 9)
    expect(copy.bot.sessionId).toBe('')
    expect(copy.bot.name).toBe('Alpha copy')
    expect(copy.bot.id).not.toBe(first.id)
    const hidden = updateBot(copy.state, copy.bot.id, { hidden: true, title: '  ', name: 'Gamma' })
    expect(hidden.bot.hidden).toBe(true)
    expect(hidden.bot.title).toBe('Gamma')
    expect(() => updateBot(hidden.state, 'missing', {})).toThrow(/unknown Bot/)
  })

  it('creates groups of 2–6, rejects duplicates, and drops undersized groups on member delete', () => {
    const { first, second, state } = seed()
    expect(() => createGroup(state, { name: 'Pair', memberIds: [first.id] }, 3)).toThrow(/2–6/)
    expect(() => createGroup(state, { name: 'Pair', memberIds: [first.id, first.id] }, 3)).toThrow(/duplicate/)
    expect(() => createGroup(state, { name: 'Pair', memberIds: [first.id, 'nope'] }, 3)).toThrow(/unknown Bot/)
    const group = createGroup(state, { name: 'Pair', memberIds: [first.id, second.id] }, 3)
    expect(group.group.memberIds).toEqual([first.id, second.id])
    expect(findGroup(group.state, group.group.id)?.title).toBe('Pair')
    const patched = updateGroup(group.state, group.group.id, { title: 'Desk', pinned: true, sessionId: 'g1' })
    expect(patched.group.title).toBe('Desk')
    expect(patched.group.sessionId).toBe('g1')
    const afterDelete = deleteBot(patched.state, second.id)
    expect(afterDelete.groups).toHaveLength(0)
    expect(afterDelete.bots).toHaveLength(1)
  })

  it('keeps a group when leftover members still meet the minimum', () => {
    let state = emptyRoster()
    const bots = []
    for (const name of ['A', 'B', 'C']) {
      const created = createBot(state, { name }, 1)
      state = created.state
      bots.push(created.bot)
    }
    const group = createGroup(state, { name: 'Trio', memberIds: bots.map(bot => bot.id) }, 2)
    const next = deleteBot(group.state, bots[2]!.id)
    expect(next.groups[0]?.memberIds).toEqual([bots[0]!.id, bots[1]!.id])
    const gone = deleteGroup(next, group.group.id)
    expect(gone.groups).toHaveLength(0)
    expect(gone.bots).toHaveLength(2)
    expect(() => deleteGroup(gone, group.group.id)).toThrow(/unknown group/)
  })

  it('rejects a group larger than the max', () => {
    let state = emptyRoster()
    const ids: string[] = []
    for (let index = 0; index < GROUP_MAX + 1; index++) {
      const created = createBot(state, { name: `M${String(index)}` }, index)
      state = created.state
      ids.push(created.bot.id)
    }
    expect(() => createGroup(state, { name: 'Crowd', memberIds: ids }, 1)).toThrow(/2–6/)
    expect(GROUP_MIN).toBe(2)
  })

  it('finds bound sessions and renders instructions', () => {
    const { first, second, state } = seed()
    const withSession = updateBot(state, first.id, { sessionId: 's-bot' }).state
    const group = createGroup(withSession, { name: 'Pair', memberIds: [first.id, second.id] }, 3)
    const grouped = updateGroup(group.state, group.group.id, { sessionId: 's-group' }).state
    expect(findBySession(grouped, '')).toBeUndefined()
    expect(findBySession(grouped, 'missing')).toBeUndefined()
    expect(findBySession(grouped, 's-bot')?.kind).toBe('bot')
    expect(findBySession(grouped, 's-group')?.kind).toBe('group')
    expect(botInstructions(first)).toContain('Job: Research')
    expect(groupInstructions(grouped, group.group)).toContain('You are Alpha.')
    expect(botInstructions(second)).toBe('You are Beta.')
  })

  it('treats malformed persist bodies as empty', () => {
    expect(parseRoster('{')).toEqual(emptyRoster())
    expect(parseRoster('[]')).toEqual(emptyRoster())
    expect(parseRoster('null')).toEqual(emptyRoster())
    expect(parseRoster('{"bots":[null,{"id":"","name":"x"},{"id":"a","name":"Ok","pinned":true,"hidden":true}]}').bots)
      .toEqual([{
        id: BotId('a'), name: 'Ok', title: 'Ok', description: '', job: '', avatar: '',
        pinned: true, hidden: true, sessionId: '', createdAt: 0,
      }])
    expect(parseRoster('{"groups":[{"id":"g","name":"G","memberIds":["a","b"]}]}').groups[0]?.id)
      .toBe(GroupId('g'))
    expect(parseRoster('{"groups":[{"id":"g","name":"G","memberIds":["a"]}]}').groups).toEqual([])
    expect(parseRoster('{"bots":[{"id":"x","name":"  "}]}').bots).toEqual([])
    expect(parseRoster('{"bots":[{"id":"b","name":"Ok","title":"Lead","description":"d","job":"j","avatar":"a","sessionId":"s","createdAt":4}]}').bots[0])
      .toMatchObject({ title: 'Lead', description: 'd', job: 'j', avatar: 'a', sessionId: 's', createdAt: 4 })
    expect(parseRoster('{"groups":[{"id":"g","name":"  ","memberIds":["a","b"]}]}').groups).toEqual([])
    expect(parseRoster('{"groups":[1,null]}').groups).toEqual([])
    expect(parseRoster('{"groups":[{"id":1,"name":"G","memberIds":["a","b"]}]}').groups).toEqual([])
    expect(parseRoster('{"groups":[{"id":"","name":"G","memberIds":["a","b"]}]}').groups).toEqual([])
    expect(parseRoster('{"groups":[{"id":"g","name":"G"}]}').groups).toEqual([])
    expect(parseRoster('{"groups":[{"id":"g","name":1,"memberIds":["a","b"]}]}').groups).toEqual([])
    expect(parseRoster('{"groups":[{"id":"g"}]}').groups).toEqual([])
    expect(parseRoster('{"groups":[{"id":"g","name":"G","memberIds":["a","b","c","d","e","f","g"]}]}').groups).toEqual([])
    expect(parseRoster('{"groups":[{"id":"g","name":"G","memberIds":[1,"a","b"],"title":"Desk","pinned":true,"hidden":true,"sessionId":"s","createdAt":9}]}').groups[0])
      .toMatchObject({ title: 'Desk', pinned: true, hidden: true, sessionId: 's', createdAt: 9, memberIds: ['a', 'b'] })
  })

  it('clears sessionId with an empty string patch and preserves a custom duplicate title', () => {
    const { first, second, state } = seed()
    const bound = updateBot(state, first.id, { sessionId: 'live', title: 'Lead' })
    const cleared = updateBot(bound.state, first.id, { sessionId: '  ' })
    expect(cleared.bot.sessionId).toBe('')
    const copy = duplicateBot(cleared.state, first.id, 9)
    expect(copy.bot.title).toBe('Lead')
    const made = createGroup(copy.state, { name: 'Pair', memberIds: [first.id, second.id], title: '  ' }, 5)
    expect(made.group.title).toBe('Pair')
    const third = createBot(made.state, { name: 'Gamma' }, 6)
    const secondGroup = createGroup(third.state, { name: 'Other', memberIds: [second.id, third.bot.id] }, 7)
    const blankTitle = updateGroup(secondGroup.state, made.group.id, { title: '  ' })
    expect(blankTitle.group.title).toBe('Pair')
    expect(blankTitle.state.groups).toHaveLength(2)
    const renamed = updateGroup(blankTitle.state, blankTitle.group.id, {
      name: 'Desk', memberIds: [first.id, second.id], hidden: true, sessionId: '',
    })
    expect(renamed.group.name).toBe('Desk')
    expect(renamed.group.hidden).toBe(true)
    expect(renamed.group.sessionId).toBe('')
    expect(findBot(emptyRoster(), first.id)).toBeUndefined()
    expect(findGroup(emptyRoster(), made.group.id)).toBeUndefined()
  })

  it('describes a created Bot against the visible roster names', () => {
    const { first, state } = seed()
    expect(describeCreateBotResult(first, state.bots.map(bot => bot.name)))
      .toBe('Created Alpha on the roster. Visible Bots: Alpha, Beta.')
  })
})
