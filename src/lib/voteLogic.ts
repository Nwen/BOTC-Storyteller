import type { Player, Nomination, VoteChoice } from '@/types'

/** Execution threshold = ceil(livingCount / 2) */
export function executionThreshold(players: Player[]): number {
  const living = players.filter((p) => p.isAlive).length
  return Math.ceil(living / 2)
}

/** Count yes votes for a nomination */
export function countYesVotes(nomination: Nomination, players: Player[]): number {
  let count = 0
  for (const [playerId, choice] of Object.entries(nomination.votes)) {
    if (choice !== 'yes') continue
    const player = players.find((p) => p.id === playerId)
    if (!player) continue
    // Dead players may only vote if ghost vote is available
    if (!player.isAlive && !player.ghostVoteAvailable) continue
    count++
  }
  return count
}

/** Yes votes of a nomination: as counted when its vote closed, the live count while it is open */
export function votesFor(nomination: Nomination, players: Player[]): number {
  return nomination.yesCount ?? countYesVotes(nomination, players)
}

/** Today's « on the block »: who dies at the end of the day if nothing changes */
export interface Block {
  /** The nominee about to be executed, or null (nobody reached the threshold, or a tie for the most) */
  nomination: Nomination | null
  /** Most votes among the closed votes that reached their threshold (0 if none did) */
  votes: number
  /** Nominations tied for the most votes: nobody is on the block */
  tied: Nomination[]
}

/**
 * Among today's closed votes that reached their threshold, the one with the most votes is on the
 * block. A tie for the most takes everyone off it; a later nominee then needs more than that count.
 */
export function onTheBlock(nominations: Nomination[], players: Player[]): Block {
  const qualifying = nominations.filter(
    (n) => n.isResolved && votesFor(n, players) >= (n.threshold ?? executionThreshold(players)),
  )
  const votes = Math.max(0, ...qualifying.map((n) => votesFor(n, players)))
  const leaders = qualifying.filter((n) => votesFor(n, players) === votes)
  return {
    nomination: leaders.length === 1 ? leaders[0]! : null,
    votes,
    tied: leaders.length > 1 ? leaders : [],
  }
}

export type VoteOutcome = 'below' | 'short' | 'tie' | 'block'

/**
 * What a vote with `yes` votes does to the block: not enough votes (below the threshold, or fewer
 * than the block), a tie that takes everyone off the block, or this nominee goes on it.
 */
export function voteOutcome(yes: number, threshold: number, block: Block): VoteOutcome {
  if (yes < threshold) return 'below'
  if (yes < block.votes) return 'short'
  if (yes === block.votes) return 'tie'
  return 'block'
}

/** Players who can vote (alive, or dead with ghost vote) in seating order */
export function eligibleVoters(players: Player[]): Player[] {
  return [...players]
    .sort((a, b) => a.seatIndex - b.seatIndex)
    .filter((p) => p.isAlive || p.ghostVoteAvailable)
}

/** Check if a player can nominate another player today */
export function canNominate(
  nominatorId: string,
  nomineeId: string,
  nominations: Nomination[],
): { allowed: boolean; reason?: string } {
  if (nominations.some((n) => n.nominatorId === nominatorId)) {
    return { allowed: false, reason: 'This player has already nominated today' }
  }
  if (nominations.some((n) => n.nomineeId === nomineeId)) {
    return { allowed: false, reason: 'This player has already been nominated today' }
  }
  return { allowed: true }
}

export function nextVoter(
  players: Player[],
  nominations: Nomination[],
  nominationId: string,
  afterSeatIndex: number,
): Player | null {
  const eligible = eligibleVoters(players)
  const nomination = nominations.find((n) => n.id === nominationId)
  if (!nomination) return null

  const voted = new Set(Object.keys(nomination.votes).filter((id) => nomination.votes[id] !== null))
  return eligible.find((p) => p.seatIndex > afterSeatIndex && !voted.has(p.id)) ?? null
}

export function voteChoiceLabel(choice: VoteChoice): string {
  if (choice === 'yes') return 'Yes'
  if (choice === 'no') return 'No'
  if (choice === 'abstain') return 'Abstain'
  return '—'
}
