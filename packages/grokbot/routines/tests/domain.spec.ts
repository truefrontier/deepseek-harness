import { describe, expect, it } from 'vitest'
import {
  ROUTINE_RUN_CAP, ROUTINES_PER_BOT, RoutineError, appendRun, createRoutine,
  delayUntilNext, deleteRoutine, deleteRoutinesForBot, parseRoutines, serializeRoutines,
  setRoutineEnabled,
} from '../src/domain.ts'

describe('routines domain', () => {
  it('creates calendar and interval routines and retains the last 20 runs', () => {
    const at = createRoutine([], {
      botId: 'b1', title: 'Morning', prompt: 'Check mail', kind: 'at', weekday: 1, hour: 9, minute: 30,
    })
    expect(at.routine.kind).toBe('at')
    const every = createRoutine(at.routines, {
      botId: 'b1', title: 'Pulse', prompt: 'Ping', kind: 'every', everySeconds: 60, timezone: '  ',
    })
    expect(every.routine.timezone).toBe('UTC')
    let routines = every.routines
    for (let index = 0; index < ROUTINE_RUN_CAP + 2; index++) {
      routines = appendRun(routines, at.routine.id, { at: index, status: 'ok', detail: '' })
    }
    expect(routines.find(item => item.id === at.routine.id)?.lastRuns).toHaveLength(ROUTINE_RUN_CAP)
    routines = setRoutineEnabled(routines, every.routine.id, false)
    expect(routines.find(item => item.id === every.routine.id)?.enabled).toBe(false)
    routines = deleteRoutine(routines, every.routine.id)
    expect(routines).toHaveLength(1)
    expect(deleteRoutinesForBot(routines, 'b1')).toHaveLength(0)
  })

  it('rejects bad input and the per-Bot cap', () => {
    expect(() => createRoutine([], { botId: ' ', title: 't', prompt: 'p', kind: 'every', everySeconds: 1 }))
      .toThrow(RoutineError)
    expect(() => createRoutine([], { botId: 'b', title: ' ', prompt: 'p', kind: 'every', everySeconds: 1 }))
      .toThrow(/title/)
    expect(() => createRoutine([], { botId: 'b', title: 't', prompt: ' ', kind: 'every', everySeconds: 1 }))
      .toThrow(/prompt/)
    expect(() => createRoutine([], { botId: 'b', title: 't', prompt: 'p', kind: 'every' }))
      .toThrow(/everySeconds/)
    expect(createRoutine([], {
      botId: 'b', title: 't', prompt: 'p', kind: 'every', everySeconds: 2, timezone: 'America/Chicago',
    }).routine.timezone).toBe('America/Chicago')
    expect(() => createRoutine([], { botId: 'b', title: 't', prompt: 'p', kind: 'at' }))
      .toThrow(/weekday/)
    let routines = [] as ReturnType<typeof createRoutine>['routines']
    for (let index = 0; index < ROUTINES_PER_BOT; index++) {
      routines = createRoutine(routines, {
        botId: 'b', title: `R${String(index)}`, prompt: 'p', kind: 'every', everySeconds: 1,
      }).routines
    }
    expect(() => createRoutine(routines, { botId: 'b', title: 'x', prompt: 'p', kind: 'every', everySeconds: 1 }))
      .toThrow(/50/)
    expect(() => deleteRoutine([], 'missing')).toThrow(/unknown/)
  })

  it('computes the next delay and parses persist files', () => {
    const now = new Date(2026, 7, 19, 15, 0, 0).getTime()
    const weekday = new Date(now).getDay()
    const later = createRoutine([], {
      botId: 'b', title: 'Later', prompt: 'p', kind: 'at', weekday, hour: 16, minute: 0,
    }).routine
    expect(delayUntilNext(later, now)).toBeGreaterThan(0)
    const earlier = createRoutine([], {
      botId: 'b', title: 'Earlier', prompt: 'p', kind: 'at', weekday, hour: 14, minute: 0,
    }).routine
    expect(delayUntilNext(earlier, now)).toBeGreaterThan(3_600_000)
    expect(delayUntilNext(createRoutine([], {
      botId: 'b', title: 'Pulse', prompt: 'p', kind: 'every', everySeconds: 5,
    }).routine, now)).toBe(5000)
    expect(parseRoutines('{')).toEqual([])
    expect(parseRoutines('{}')).toEqual([])
    const stored = parseRoutines(serializeRoutines([later]))
    expect(stored[0]?.title).toBe('Later')
    expect(parseRoutines('[{"id":"x","botId":"b","title":"T","kind":"every","lastRuns":[null,{"at":1,"status":"ok"}]}]')[0]?.lastRuns)
      .toHaveLength(1)
    expect(parseRoutines('[{"id":"x","botId":"b","title":"T","kind":"at","prompt":"p","enabled":false,"timezone":"UTC","weekday":1,"hour":2,"minute":3,"everySeconds":0,"lastRuns":[{"at":1,"status":"error","detail":"x"},{"at":2,"status":"skipped"},{"status":"ok"}]}]')[0])
      .toMatchObject({ kind: 'at', enabled: false, weekday: 1, hour: 2, minute: 3, lastRuns: [
        { at: 1, status: 'error', detail: 'x' },
        { at: 2, status: 'skipped', detail: '' },
      ] })
    expect(parseRoutines('[1,null,{"id":"x","botId":"b"},{"id":"x","botId":"b","title":"T","kind":"every"},{"id":"x","botId":"b","title":"T","kind":"nope"}]')).toEqual([
      expect.objectContaining({ title: 'T', kind: 'every', lastRuns: [] }),
    ])
    expect(parseRoutines('[{"id":"x","botId":"b","title":"T","kind":"every","lastRuns":[{"at":1,"status":"nope"}]}]')[0]?.lastRuns)
      .toEqual([])
  })
})
