import { describe, it, expect, beforeEach, vi } from 'vitest'

// The stores only persist when window.localStorage exists: give Node an in-memory
// one before they are imported (vi.hoisted runs ahead of the imports below).
vi.hoisted(() => {
  const data = new Map<string, string>()
  const storage: Storage = {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, String(v)) },
    removeItem: (k) => { data.delete(k) },
    clear: () => data.clear(),
    key: (i) => [...data.keys()][i] ?? null,
    get length() { return data.size },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
  Object.defineProperty(globalThis, 'window', { value: globalThis, configurable: true })
})

import { useGameStore } from './gameStore'
import { useNightStore } from './nightStore'
import { phaseLabel } from '@/lib/phaseLabel'

const label = () => {
  const { phase, day } = useGameStore.getState()
  return phaseLabel(phase, day)
}

describe('phase labels', () => {
  beforeEach(() => useGameStore.getState().newGame())

  it('count nights and days from 1, as players do', () => {
    const labels = [label()]
    for (let i = 0; i < 6; i++) {
      useGameStore.getState().advancePhase()
      labels.push(label())
    }
    expect(labels).toEqual(['Setup', 'Night 1', 'Dawn 1', 'Day 1', 'Dusk 1', 'Night 2', 'Dawn 2'])
  })

  it('name the new phase in the log', () => {
    const advance = useGameStore.getState().advancePhase
    advance(); advance(); advance()
    const texts = useGameStore.getState().log.map((e) => e.text)
    expect(texts).toEqual(['Phase: Night 1', 'Phase: Dawn 1', 'Phase: Day 1'])
  })
})

describe('saved game', () => {
  beforeEach(() => useGameStore.getState().newGame())

  const saved = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null')?.state

  it('keeps the phase and the day, so a reload does not go back to setup', async () => {
    const advance = useGameStore.getState().advancePhase
    for (let i = 0; i < 7; i++) advance() // Day 2
    expect(saved('botc-game')).toMatchObject({ phase: 'day', day: 1 })

    useGameStore.setState({ phase: 'setup', day: 0 }, false)
    localStorage.setItem('botc-game', JSON.stringify({ state: { ...saved('botc-game'), phase: 'day', day: 1 }, version: 1 }))
    await useGameStore.persist.rehydrate()
    expect(label()).toBe('Day 2')
  })

  it('keeps the night runner progress, checked steps included', async () => {
    const night = useNightStore.getState()
    night.resetForDay(1)
    night.setCurrentStep('imp', 4)
    night.setChecked(new Set(['dusk', 'poisoner', 'monk', 'scarletwoman']))
    expect(saved('botc-night')).toEqual({
      forDay: 1, nightType: 'other', includeAll: false,
      currentStepId: 'imp', currentStep: 4, checked: ['dusk', 'poisoner', 'monk', 'scarletwoman'],
    })

    // What a reload does: the saved copy replaces the in-memory one
    const copy = localStorage.getItem('botc-night')!
    night.resetForDay(0)
    localStorage.setItem('botc-night', copy)
    await useNightStore.persist.rehydrate()
    expect(useNightStore.getState()).toMatchObject({ forDay: 1, nightType: 'other', currentStepId: 'imp', currentStep: 4 })
    expect(useNightStore.getState().checked).toEqual(new Set(['dusk', 'poisoner', 'monk', 'scarletwoman']))
  })

  it('reads a night saved by position: the place is kept, the ticks are not', async () => {
    localStorage.setItem('botc-night', JSON.stringify({
      state: { forDay: 2, nightType: 'other', includeAll: false, currentStep: 3, checked: [0, 1, 2] },
      version: 0,
    }))
    await useNightStore.persist.rehydrate()
    expect(useNightStore.getState()).toMatchObject({ forDay: 2, currentStepId: null, currentStep: 3 })
    expect(useNightStore.getState().checked).toEqual(new Set())
  })

  it('starts the night over', () => {
    const night = useNightStore.getState()
    night.setCurrentStep('imp', 4)
    night.setChecked(new Set(['dusk']))
    night.restart()
    expect(useNightStore.getState()).toMatchObject({ currentStepId: null, currentStep: 0 })
    expect(useNightStore.getState().checked.size).toBe(0)
  })
})

describe('what players must not see', () => {
  it('stays hidden when the iPad reopens the app', async () => {
    const reopen = async () => {
      vi.resetModules()
      return import('./uiStore')
    }
    const { setFlag } = await reopen()
    setFlag('botc-hidden', true)
    setFlag('botc-guest', true)
    expect((await reopen()).useUiStore.getState()).toMatchObject({ rolesHidden: true, lock: 'locked' })
    setFlag('botc-hidden', false)
    setFlag('botc-guest', false)
    expect((await reopen()).useUiStore.getState()).toMatchObject({ rolesHidden: false, lock: 'none' })
  })
})

describe('seats', () => {
  it('are numbered again when someone leaves: no number twice', () => {
    const game = useGameStore.getState
    game().newGame()
    for (const name of ['Ana', 'Bo', 'Cy', 'Di']) game().addPlayer(name)
    game().removePlayer(game().players[1]!.id)
    game().addPlayer('Eli')
    expect(game().players.map((p) => [p.name, p.seatIndex])).toEqual([['Ana', 0], ['Cy', 1], ['Di', 2], ['Eli', 3]])
  })
})

describe('startNight', () => {
  beforeEach(() => useGameStore.getState().newGame())

  it('starts the first night from setup', () => {
    useGameStore.getState().startNight()
    expect(label()).toBe('Night 1')
  })

  it('goes on to the next night from the day, and does nothing during a night', () => {
    const { advancePhase, startNight } = useGameStore.getState()
    startNight(); advancePhase(); advancePhase() // Day 1
    startNight()
    expect(label()).toBe('Night 2')
    startNight()
    expect(label()).toBe('Night 2')
  })
})
