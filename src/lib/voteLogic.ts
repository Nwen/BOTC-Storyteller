import type { Player, Nomination, VoteChoice } from '@/types'

/** Execution threshold = ceil(livingCount / 2) */
export function executionThreshold(players: Player[]): number {
  const living = players.filter((p) => p.isAlive).length
  return Math.ceil(living / 2)
}

/** A nomination for execution: not an exile call, not an execution without a vote */
export const isNomination = (n: Nomination): boolean => !n.kind
export const isExile = (n: Nomination): boolean => n.kind === 'exile'

/** An exile needs the support of half of all the players, dead ones and Travellers included */
export function exileThreshold(players: Player[]): number {
  return Math.ceil(players.length / 2)
}

/** What this vote needs: half of the living for an execution, half of everyone for an exile */
export function thresholdFor(nomination: Nomination, players: Player[]): number {
  return isExile(nomination) ? exileThreshold(players) : executionThreshold(players)
}

/**
 * Count yes votes for a nomination, with the Storyteller's correction.
 * For an exile: everyone who supports it, dead or alive, vote token or not.
 */
export function countYesVotes(nomination: Nomination, players: Player[]): number {
  let count = 0
  for (const [playerId, choice] of Object.entries(nomination.votes)) {
    if (choice !== 'yes') continue
    const player = players.find((p) => p.id === playerId)
    if (!player) continue
    // Dead players may only vote if ghost vote is available
    if (!isExile(nomination) && !player.isAlive && !player.ghostVoteAvailable) continue
    count++
  }
  return Math.max(0, count + (nomination.adjust ?? 0))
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
    (n) => isNomination(n) && n.isResolved && votesFor(n, players) >= (n.threshold ?? executionThreshold(players)),
  )
  const votes = Math.max(0, ...qualifying.map((n) => votesFor(n, players)))
  const leaders = qualifying.filter((n) => votesFor(n, players) === votes)
  return {
    nomination: leaders.length === 1 ? leaders[0]! : null,
    votes,
    tied: leaders.length > 1 ? leaders : [],
  }
}

/** Who is on the block while nobody has been executed today: ending the day now lets them go */
export function awaitingExecution(nominations: Nomination[], players: Player[]): Player | undefined {
  if (nominations.some((n) => n.executed)) return undefined
  const nomineeId = onTheBlock(nominations, players).nomination?.nomineeId
  return players.find((p) => p.id === nomineeId)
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

/** Who has a say in this vote: for an exile, every player */
export function votersFor(nomination: Nomination, players: Player[]): Player[] {
  return isExile(nomination) ? [...players].sort((a, b) => a.seatIndex - b.seatIndex) : eligibleVoters(players)
}

/**
 * Check if a player can nominate another player today (themself included).
 * Exile calls and executions without a vote are not nominations: they do not count here.
 */
export function canNominate(
  nominatorId: string,
  nomineeId: string,
  nominations: Nomination[],
): { allowed: boolean; reason?: string } {
  const today = nominations.filter(isNomination)
  if (today.some((n) => n.nominatorId === nominatorId)) {
    return { allowed: false, reason: 'This player has already nominated today' }
  }
  if (today.some((n) => n.nomineeId === nomineeId)) {
    return { allowed: false, reason: 'This player has already been nominated today' }
  }
  return { allowed: true }
}

/** Each Traveller can be called to be exiled once per day */
export function canCallExile(travellerId: string, nominations: Nomination[]): boolean {
  return !nominations.some((n) => isExile(n) && n.nomineeId === travellerId)
}

export function nextVoter(
  players: Player[],
  nominations: Nomination[],
  nominationId: string,
  afterSeatIndex: number,
): Player | null {
  const nomination = nominations.find((n) => n.id === nominationId)
  if (!nomination) return null
  const eligible = votersFor(nomination, players)

  const voted = new Set(Object.keys(nomination.votes).filter((id) => nomination.votes[id] !== null))
  return eligible.find((p) => p.seatIndex > afterSeatIndex && !voted.has(p.id)) ?? null
}

export function voteChoiceLabel(choice: VoteChoice): string {
  if (choice === 'yes') return 'Yes'
  if (choice === 'no') return 'No'
  if (choice === 'abstain') return 'Abstain'
  return '—'
}
