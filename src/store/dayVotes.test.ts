import { describe, it, expect, beforeEach, vi } from 'vitest'

// Same in-memory localStorage as phaseState.test.ts, set before the stores load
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
import { onTheBlock } from '@/lib/voteLogic'

const game = () => useGameStore.getState()
const id = (name: string) => game().players.find((p) => p.name === name)!.id

/** Nominate, have the first `yes` players vote yes, and close the vote */
function vote(by: string, on: string, yes: number) {
  game().addNomination(id(by), id(on))
  const all = game().nominations
  const nom = all[all.length - 1]!
  game().players.slice(0, yes).forEach((p) => game().recordVote(nom.id, p.id, 'yes'))
  game().closeVote(nom.id)
  return nom.id
}

const lastLog = () => { const log = game().log; return log[log.length - 1]?.text }

const blockName = () => {
  const nom = onTheBlock(game().nominations, game().players).nomination
  return nom ? game().players.find((p) => p.id === nom.nomineeId)!.name : null
}

describe('day votes', () => {
  beforeEach(() => {
    game().newGame()
    for (const name of ['Ana', 'Ben', 'Cid', 'Dee', 'Eli', 'Fay']) game().addPlayer(name)
  })

  it('freeze the count and threshold when the vote closes', () => {
    const n = vote('Ana', 'Ben', 3)
    expect(game().nominations.find((x) => x.id === n)).toMatchObject({ isResolved: true, yesCount: 3, threshold: 3 })
  })

  it('put the nominee with the most votes on the block, a tie takes everyone off', () => {
    vote('Ana', 'Ben', 3)
    expect(blockName()).toBe('Ben')
    vote('Cid', 'Dee', 4)
    expect(blockName()).toBe('Dee')
    vote('Eli', 'Fay', 4)
    expect(blockName()).toBeNull()
    expect(lastLog()).toBe('Fay: 4 votes, tie: nobody is on the block')
  })

  it('spend the ghost vote of a dead player who raised their hand, and only theirs', () => {
    game().killPlayer(id('Ana'))
    game().killPlayer(id('Ben'))
    game().addNomination(id('Cid'), id('Dee'))
    const all = game().nominations
    const nom = all[all.length - 1]!
    game().recordVote(nom.id, id('Ana'), 'yes')
    game().recordVote(nom.id, id('Ben'), 'no')
    game().recordVote(nom.id, id('Cid'), 'yes')
    game().closeVote(nom.id)
    const ghost = (name: string) => game().players.find((p) => p.name === name)?.ghostVoteAvailable
    expect(ghost('Ana')).toBe(false)
    expect(ghost('Ben')).toBe(true)
    // Counted before it was spent
    expect(game().nominations.find((n) => n.id === nom.id)?.yesCount).toBe(2)
    expect(lastLog()).toBe('Ghost vote used: Ana')
  })

  it('execute the nominee on the block, once a day', () => {
    const first = vote('Ana', 'Ben', 3)
    game().executeNominee(first)
    expect(game().players.find((p) => p.name === 'Ben')?.isAlive).toBe(false)
    expect(lastLog()).toBe('Ben was executed')
    const second = vote('Cid', 'Dee', 5)
    game().executeNominee(second)
    expect(game().players.find((p) => p.name === 'Dee')?.isAlive).toBe(true)
  })
})

describe('from the night runner to the next day', () => {
  beforeEach(() => {
    game().newGame()
    for (const name of ['Ana', 'Ben', 'Cid', 'Dee', 'Eli', 'Fay']) game().addPlayer(name)
  })

  /** What the Night tab does: « Night falls », « Dawn », « Start the day » */
  const runNight = () => { game().startNight(); game().startDawn(); game().startDay() }

  it('starts each day without the nominations of the day before', () => {
    runNight()
    game().executeNominee(vote('Ana', 'Ben', 3))
    expect(game().nominations.some((n) => n.executed)).toBe(true)
    runNight()
    expect(game()).toMatchObject({ phase: 'day', day: 1, nominations: [] })
  })

  it('logs dawn and day like the phase button does', () => {
    runNight()
    runNight()
    expect(game().log.filter((e) => e.kind === 'phase_change').map((e) => e.text)).toEqual([
      'Phase: Night 1', 'Phase: Dawn 1', 'Phase: Day 1', 'Phase: Dusk 1', 'Phase: Night 2', 'Phase: Dawn 2', 'Phase: Day 2',
    ])
  })

  it('leaves the day alone when the night steps are only browsed', () => {
    runNight()
    vote('Ana', 'Ben', 3)
    game().startDawn()
    game().startDay()
    expect(game()).toMatchObject({ phase: 'day', day: 0 })
    expect(game().nominations).toHaveLength(1)
  })

  it('starts the day from the night too, when the dawn step was skipped', () => {
    game().startNight()
    game().startDay()
    expect(game()).toMatchObject({ phase: 'day', day: 0 })
  })
})

describe('façade', () => {
  beforeEach(() => {
    game().newGame()
    game().addPlayer('Ana')
  })

  it('goes when the player gets another character', () => {
    game().setPlayerRole(id('Ana'), 'drunk')
    game().setPlayerFacadeRole(id('Ana'), 'washerwoman')
    game().setPlayerRole(id('Ana'), 'drunk')
    expect(game().players[0]?.facadeRoleId).toBe('washerwoman')
    game().setPlayerRole(id('Ana'), 'lunatic')
    expect(game().players[0]?.facadeRoleId).toBeNull()
  })
})
