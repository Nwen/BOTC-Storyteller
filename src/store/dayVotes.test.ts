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
import { BASE_SCRIPTS, ROLE_MAP } from '@/lib/scriptImport'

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

describe('alignment of a player who gets another character', () => {
  const ana = () => game().players.find((p) => p.name === 'Ana')!

  beforeEach(() => {
    game().newGame()
    for (const name of ['Ana', 'Ben', 'Cid', 'Dee', 'Eli']) game().addPlayer(name)
  })

  it('follows the character while roles are handed out, also after a deal', () => {
    game().loadScript(BASE_SCRIPTS['tb']!)
    game().randomizeRoles()
    const dealt = game().players.find((p) => p.alignment === 'good')!
    game().setPlayerRole(dealt.id, 'imp')
    expect(game().players.find((p) => p.id === dealt.id)).toMatchObject({ roleId: 'imp', alignment: 'unknown' })
  })

  it('keeps an alignment set on purpose during setup', () => {
    game().setPlayerRole(id('Ana'), 'chef')
    game().setPlayerAlignment(id('Ana'), 'evil')
    game().setPlayerRole(id('Ana'), 'empath')
    expect(ana().alignment).toBe('evil')
  })

  it('does not change once the game runs: a good player made the Demon is a good Demon', () => {
    game().setPlayerRole(id('Ana'), 'chef')
    game().setPlayerRole(id('Ben'), 'poisoner')
    game().startNight()
    game().setPlayerRole(id('Ana'), 'imp')
    expect(ana()).toMatchObject({ roleId: 'imp', alignment: 'good' })
    // A Minion taking over the Demon stays evil
    game().setPlayerRole(id('Ben'), 'imp')
    expect(game().players.find((p) => p.name === 'Ben')).toMatchObject({ roleId: 'imp', alignment: 'evil' })
    // The Storyteller's call stays: the ability may say they turn evil
    game().setPlayerAlignment(id('Ana'), 'evil')
    game().setPlayerRole(id('Ana'), 'chef')
    expect(ana()).toMatchObject({ roleId: 'chef', alignment: 'evil' })
  })

  it('follows the first character given to a seat that had none, even mid-game', () => {
    game().startNight()
    game().setPlayerRole(id('Ana'), 'imp')
    expect(ana().alignment).toBe('unknown')
  })

  it('is left alone when the same character is picked again', () => {
    game().setPlayerRole(id('Ana'), 'chef')
    game().startNight()
    game().setPlayerRole(id('Ana'), 'chef')
    expect(ana().alignment).toBe('unknown')
  })
})

describe('exile of a Traveller', () => {
  beforeEach(() => {
    game().newGame()
    for (const name of ['Ana', 'Ben', 'Cid', 'Dee', 'Eli', 'Fay']) game().addPlayer(name)
    game().setPlayerRole(id('Fay'), 'thief')
    game().startDay()
  })

  /** Call for Fay's exile and have these players support it */
  function exile(by: string, supporters: string[]) {
    game().callExile(id(by), id('Fay'))
    const all = game().nominations
    const call = all[all.length - 1]!
    supporters.forEach((name) => game().recordVote(call.id, id(name), 'yes'))
    game().closeVote(call.id)
    return game().nominations.find((n) => n.id === call.id)!
  }

  it('succeeds with half of all the players, dead supporters keeping their vote token', () => {
    game().killPlayer(id('Ana'))
    game().killPlayer(id('Ben'))
    const call = exile('Ana', ['Ana', 'Ben', 'Cid'])
    expect(call).toMatchObject({ kind: 'exile', isResolved: true, yesCount: 3, threshold: 3, exiled: true, executed: false })
    expect(game().players.find((p) => p.name === 'Fay')?.isAlive).toBe(false)
    expect(game().players.filter((p) => !p.ghostVoteAvailable)).toEqual([])
    expect(game().log.slice(-2).map((e) => e.text)).toEqual(['Fay is exiled (3 of 6 players)', 'Fay died'])
  })

  it('fails below half, and the Traveller lives', () => {
    const call = exile('Ana', ['Ana', 'Ben'])
    expect(call).toMatchObject({ exiled: false, yesCount: 2, threshold: 3 })
    expect(game().players.find((p) => p.name === 'Fay')?.isAlive).toBe(true)
    expect(lastLog()).toBe('Exile of Fay fails: 2, 3 needed')
  })

  it('is neither the nomination of the day nor its execution', () => {
    exile('Ana', ['Ana', 'Ben', 'Cid'])
    expect(blockName()).toBeNull()
    // Ana called the exile and can still nominate; an execution can still happen
    game().executeNominee(vote('Ana', 'Ben', 3))
    expect(game().players.find((p) => p.name === 'Ben')?.isAlive).toBe(false)
  })
})

describe('execution without a vote', () => {
  beforeEach(() => {
    game().newGame()
    for (const name of ['Ana', 'Ben', 'Cid', 'Dee', 'Eli', 'Fay']) game().addPlayer(name)
    game().startDay()
  })

  it('is the execution of the day: the block is closed after it', () => {
    const onBen = vote('Ana', 'Ben', 3)
    game().executePlayer(id('Ana')) // Ben was the Virgin
    expect(game().players.find((p) => p.name === 'Ana')?.isAlive).toBe(false)
    expect(lastLog()).toBe('Ana was executed without a vote')
    game().executeNominee(onBen)
    expect(game().players.find((p) => p.name === 'Ben')?.isAlive).toBe(true)
    game().executePlayer(id('Cid'))
    expect(game().players.find((p) => p.name === 'Cid')?.isAlive).toBe(true)
  })

  it('is forgotten the next day', () => {
    game().executePlayer(id('Ana'))
    game().startNight(); game().startDawn(); game().startDay()
    expect(game().nominations).toEqual([])
  })

  it('of a dead player still counts, and they do not die twice', () => {
    game().killPlayer(id('Ana'))
    game().executePlayer(id('Ana'))
    expect(game().log.filter((e) => e.text === 'Ana died')).toHaveLength(1)
    expect(lastLog()).toBe('Ana was executed without a vote (already dead)')
    expect(game().nominations.some((n) => n.executed)).toBe(true)
  })
})

describe('corrected vote count', () => {
  beforeEach(() => {
    game().newGame()
    for (const name of ['Ana', 'Ben', 'Cid', 'Dee', 'Eli', 'Fay']) game().addPlayer(name)
  })

  it('is frozen with the vote: a Bureaucrat vote worth three puts the nominee on the block', () => {
    game().addNomination(id('Ana'), id('Ben'))
    const nom = game().nominations[0]!
    game().recordVote(nom.id, id('Cid'), 'yes')
    game().adjustVote(nom.id, 1)
    game().adjustVote(nom.id, 1)
    game().closeVote(nom.id)
    expect(game().nominations[0]).toMatchObject({ yesCount: 3, threshold: 3, adjust: 2 })
    expect(blockName()).toBe('Ben')
    // Too late once the vote is closed
    game().adjustVote(nom.id, -3)
    expect(game().nominations[0]?.adjust).toBe(2)
  })
})

describe('back from the dead', () => {
  beforeEach(() => {
    game().newGame()
    game().addPlayer('Ana')
  })

  it('gives the vote token back', () => {
    game().killPlayer(id('Ana'))
    game().spendGhostVote(id('Ana'))
    game().revivePlayer(id('Ana'))
    game().killPlayer(id('Ana'))
    expect(game().players[0]).toMatchObject({ isAlive: false, ghostVoteAvailable: true })
  })
})

describe('bluffs', () => {
  beforeEach(() => {
    game().newGame()
    game().addPlayer('Ana')
  })

  it('stop at three', () => {
    for (const roleId of ['chef', 'empath', 'monk', 'mayor', 'chef']) game().addBluff(roleId)
    expect(game().bluffs).toEqual(['chef', 'empath', 'monk'])
  })

  it('lose a character that a player gets', () => {
    for (const roleId of ['chef', 'empath', 'monk']) game().addBluff(roleId)
    game().setPlayerRole(id('Ana'), 'empath')
    expect(game().bluffs).toEqual(['chef', 'monk'])
  })
})

describe('deal at random', () => {
  const TB = ['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'undertaker', 'monk',
    'ravenkeeper', 'virgin', 'slayer', 'soldier', 'mayor', 'butler', 'drunk', 'recluse', 'saint',
    'poisoner', 'spy', 'scarletwoman', 'baron', 'imp']

  beforeEach(() => {
    game().newGame()
    game().loadScript({ meta: { name: 'TB' }, roles: TB.map((roleId) => ROLE_MAP.get(roleId)!) })
  })

  const seatPlayers = (n: number) => { for (let i = 0; i < n; i++) game().addPlayer(`P${i}`) }
  const teamOf = (roleId: string | null) => (roleId ? ROLE_MAP.get(roleId)?.team : undefined)

  it('leaves a seated Traveller alone and deals for the others', () => {
    seatPlayers(8)
    game().setPlayerRole(id('P3'), 'thief')
    const report = game().randomizeRoles()!
    expect(report.travellers).toBe(1)
    expect(game().players.find((p) => p.name === 'P3')?.roleId).toBe('thief')
    const dealt = game().players.filter((p) => p.name !== 'P3')
    expect(dealt.every((p) => p.roleId && teamOf(p.roleId) !== 'traveler')).toBe(true)
    // Seven players: one Minion, one Demon
    expect(dealt.filter((p) => teamOf(p.roleId) === 'minion')).toHaveLength(1)
    expect(dealt.filter((p) => teamOf(p.roleId) === 'demon')).toHaveLength(1)
  })

  it('does nothing above 15 players', () => {
    seatPlayers(16)
    expect(game().randomizeRoles()).toBeNull()
    expect(game().players.every((p) => p.roleId === null)).toBe(true)
  })

  it('drops the bluffs of the previous deal', () => {
    seatPlayers(7)
    game().randomizeRoles()
    game().addBluff('mayor')
    game().randomizeRoles()
    expect(game().bluffs).toEqual([])
  })
})
