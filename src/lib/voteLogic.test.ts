import { describe, it, expect } from 'vitest'
import {
  executionThreshold, countYesVotes, onTheBlock, voteOutcome, awaitingExecution,
  eligibleVoters, canNominate, canCallExile, exileThreshold, thresholdFor, votersFor,
} from './voteLogic'
import type { Player, Nomination } from '@/types'

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 'p1', name: 'Alice', seatIndex: 0, roleId: null,
    alignment: 'good', isAlive: true, ghostVoteAvailable: true,
    reminders: [], notes: '',
    ...overrides,
  }
}

const PLAYERS: Player[] = [
  makePlayer({ id: 'p1', name: 'Alice', seatIndex: 0 }),
  makePlayer({ id: 'p2', name: 'Bob', seatIndex: 1 }),
  makePlayer({ id: 'p3', name: 'Carol', seatIndex: 2 }),
  makePlayer({ id: 'p4', name: 'Dave', seatIndex: 3, isAlive: false, ghostVoteAvailable: true }),
  makePlayer({ id: 'p5', name: 'Eve', seatIndex: 4, isAlive: false, ghostVoteAvailable: false }),
]

describe('executionThreshold', () => {
  it('ceil(living/2)', () => {
    expect(executionThreshold(PLAYERS)).toBe(2) // 3 alive → ceil(3/2)=2
  })
  it('5 alive → 3', () => {
    const players = Array.from({ length: 5 }, (_, i) =>
      makePlayer({ id: `p${i}`, seatIndex: i }),
    )
    expect(executionThreshold(players)).toBe(3)
  })
})

describe('countYesVotes', () => {
  it('counts yes votes from alive players', () => {
    const nom: Nomination = {
      id: 'n1', nominatorId: 'p1', nomineeId: 'p2',
      votes: { p1: 'yes', p2: 'no', p3: 'yes', p4: 'yes', p5: 'yes' },
      isResolved: false, executed: false,
    }
    // p5 has spent ghost vote → should not count
    expect(countYesVotes(nom, PLAYERS)).toBe(3) // p1, p3 (alive), p4 (ghost available)
  })
})

describe('eligibleVoters', () => {
  it('includes alive players and dead with ghost vote, sorted by seat', () => {
    const eligible = eligibleVoters(PLAYERS)
    expect(eligible.map((p) => p.id)).toEqual(['p1', 'p2', 'p3', 'p4'])
    // p5 is dead with spent ghost vote — excluded
  })
})

describe('canNominate', () => {
  const nominations: Nomination[] = [
    { id: 'n1', nominatorId: 'p1', nomineeId: 'p2', votes: {}, isResolved: false, executed: false },
  ]
  it('blocks duplicate nominator', () => {
    expect(canNominate('p1', 'p3', nominations).allowed).toBe(false)
  })
  it('blocks duplicate nominee', () => {
    expect(canNominate('p3', 'p2', nominations).allowed).toBe(false)
  })
  it('allows fresh nomination', () => {
    expect(canNominate('p3', 'p4', nominations).allowed).toBe(true)
  })
})

/** A closed vote with `yes` votes, against a threshold of 2 (the 3 living players of PLAYERS) */
function closed(id: string, nomineeId: string, yes: number, extra: Partial<Nomination> = {}): Nomination {
  return {
    id, nominatorId: 'p1', nomineeId, votes: {}, isResolved: true, executed: false,
    yesCount: yes, threshold: 2, ...extra,
  }
}

describe('onTheBlock', () => {
  it('puts a nominee who reached the threshold on the block', () => {
    const block = onTheBlock([closed('n1', 'p2', 2)], PLAYERS)
    expect(block.nomination?.id).toBe('n1')
    expect(block.votes).toBe(2)
  })
  it('leaves nobody on the block below the threshold', () => {
    const block = onTheBlock([closed('n1', 'p2', 1)], PLAYERS)
    expect(block.nomination).toBeNull()
    expect(block.votes).toBe(0)
  })
  it('replaces the block with a nominee who gets more votes', () => {
    const block = onTheBlock([closed('n1', 'p2', 2), closed('n2', 'p3', 3)], PLAYERS)
    expect(block.nomination?.id).toBe('n2')
  })
  it('keeps the block when a later nominee gets fewer votes', () => {
    const block = onTheBlock([closed('n1', 'p2', 3), closed('n2', 'p3', 2)], PLAYERS)
    expect(block.nomination?.id).toBe('n1')
  })
  it('takes everyone off the block on a tie, and the next nominee must beat it', () => {
    const tie = onTheBlock([closed('n1', 'p2', 3), closed('n2', 'p3', 3)], PLAYERS)
    expect(tie.nomination).toBeNull()
    expect(tie.tied.map((n) => n.id)).toEqual(['n1', 'n2'])
    expect(voteOutcome(3, 2, tie)).toBe('tie')
    expect(voteOutcome(4, 2, tie)).toBe('block')
    const after = onTheBlock([closed('n1', 'p2', 3), closed('n2', 'p3', 3), closed('n3', 'p1', 4)], PLAYERS)
    expect(after.nomination?.id).toBe('n3')
  })
  it('ignores open votes', () => {
    const open = closed('n1', 'p2', 3, { isResolved: false })
    expect(onTheBlock([open], PLAYERS).nomination).toBeNull()
  })
  it('uses the counts frozen when the vote closed', () => {
    // Live, p1 and p3 vote yes (2), but only 1 was counted when it closed
    const nom = closed('n1', 'p2', 1, { votes: { p1: 'yes', p3: 'yes' } })
    expect(onTheBlock([nom], PLAYERS).nomination).toBeNull()
  })
})

describe('awaitingExecution', () => {
  it('is the player on the block while nobody has been executed', () => {
    expect(awaitingExecution([closed('n1', 'p2', 2)], PLAYERS)?.name).toBe('Bob')
  })
  it('is nobody when the block is empty or tied', () => {
    expect(awaitingExecution([], PLAYERS)).toBeUndefined()
    expect(awaitingExecution([closed('n1', 'p2', 1)], PLAYERS)).toBeUndefined()
    expect(awaitingExecution([closed('n1', 'p2', 2), closed('n2', 'p3', 2)], PLAYERS)).toBeUndefined()
  })
  it('is nobody once today\'s execution has happened', () => {
    expect(awaitingExecution([{ ...closed('n1', 'p2', 2), executed: true }], PLAYERS)).toBeUndefined()
    // An execution without a vote is today's execution too
    const direct: Nomination = { ...closed('n2', 'p3', 0), kind: 'direct', nominatorId: '', executed: true }
    expect(awaitingExecution([closed('n1', 'p2', 2), direct], PLAYERS)).toBeUndefined()
  })
})

describe('voteOutcome', () => {
  const none = onTheBlock([], PLAYERS)
  const three = onTheBlock([closed('n1', 'p2', 3)], PLAYERS)
  it('below the threshold', () => expect(voteOutcome(1, 2, none)).toBe('below'))
  it('first to reach the threshold', () => expect(voteOutcome(2, 2, none)).toBe('block'))
  it('fewer votes than the block', () => expect(voteOutcome(2, 2, three)).toBe('short'))
  it('as many votes as the block', () => expect(voteOutcome(3, 2, three)).toBe('tie'))
  it('more votes than the block', () => expect(voteOutcome(4, 2, three)).toBe('block'))
})

// ─── Exile, executions without a vote, corrected counts ──────────────────────

describe('exile', () => {
  const call = (overrides: Partial<Nomination> = {}): Nomination => ({
    id: 'x1', kind: 'exile', nominatorId: 'p4', nomineeId: 'p3', votes: {}, isResolved: false, executed: false,
    ...overrides,
  })

  it('needs half of all the players, the dead included', () => {
    expect(exileThreshold(PLAYERS)).toBe(3) // 5 players, 3 alive
    expect(thresholdFor(call(), PLAYERS)).toBe(3)
    expect(thresholdFor({ ...call(), kind: undefined }, PLAYERS)).toBe(2)
  })

  it('counts every supporter, even a dead player without a vote token', () => {
    const votes = { p1: 'yes', p4: 'yes', p5: 'yes', p2: 'no' } as const
    expect(countYesVotes(call({ votes }), PLAYERS)).toBe(3)
    // The same hands in a vote for execution: Eve has no vote left
    expect(countYesVotes(call({ votes, kind: undefined }), PLAYERS)).toBe(2)
    expect(votersFor(call(), PLAYERS).map((p) => p.name)).toEqual(['Alice', 'Bob', 'Carol', 'Dave', 'Eve'])
  })

  it('is not a nomination: caller and Traveller can still nominate and be nominated', () => {
    const today = [call({ nominatorId: 'p1', nomineeId: 'p2', isResolved: true })]
    expect(canNominate('p1', 'p2', today).allowed).toBe(true)
  })

  it('never goes on the block, whatever its support', () => {
    const exiled = call({ isResolved: true, yesCount: 5, threshold: 3, exiled: true })
    expect(onTheBlock([exiled], PLAYERS)).toMatchObject({ nomination: null, votes: 0 })
  })

  it('can be called once per Traveller per day', () => {
    expect(canCallExile('p3', [])).toBe(true)
    expect(canCallExile('p3', [call({ isResolved: true })])).toBe(false)
    expect(canCallExile('p2', [call({ isResolved: true })])).toBe(true)
    // A nomination of the same player is something else
    expect(canCallExile('p3', [call({ kind: undefined })])).toBe(true)
  })
})

describe('self-nomination', () => {
  it('is allowed', () => {
    expect(canNominate('p1', 'p1', []).allowed).toBe(true)
  })
})

describe('an execution without a vote', () => {
  const direct: Nomination = {
    id: 'd1', kind: 'direct', nominatorId: '', nomineeId: 'p2', votes: {}, isResolved: true, executed: true,
  }

  it('is neither a nomination nor on the block', () => {
    expect(canNominate('p1', 'p2', [direct]).allowed).toBe(true)
    expect(onTheBlock([direct], PLAYERS).nomination).toBeNull()
  })
})

describe('corrected count', () => {
  const nom = (adjust: number): Nomination => ({
    id: 'n1', nominatorId: 'p1', nomineeId: 'p2', votes: { p1: 'yes', p3: 'yes' }, isResolved: false, executed: false, adjust,
  })

  it('adds to the hands (Bureaucrat) or takes from them (Thief), never below zero', () => {
    expect(countYesVotes(nom(2), PLAYERS)).toBe(4)
    expect(countYesVotes(nom(-2), PLAYERS)).toBe(0)
    expect(countYesVotes(nom(-5), PLAYERS)).toBe(0)
  })
})
