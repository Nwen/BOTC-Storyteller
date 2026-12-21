import type { Alignment, Team } from '@/types'

/** The side a character comes with. A Traveller gets theirs from the Storyteller; Fabled and Loric have none */
export function naturalAlignment(team: Team | undefined): 'good' | 'evil' | null {
  if (team === 'townsfolk' || team === 'outsider') return 'good'
  if (team === 'minion' || team === 'demon') return 'evil'
  return null
}

/**
 * The alignment of a player who gets another character.
 *
 * Before the game starts, characters are still being handed out: an alignment that only said
 * what the old character implied is dropped, and follows the new one.
 *
 * Once the game runs, a new character does not change the alignment (Pit-Hag, Barber): what
 * the old character implied is written down, and stays until the Storyteller changes it, for
 * the abilities that say so (« becomes an evil Demon », « swap characters & alignments »).
 */
export function alignmentAfterRoleChange(
  current: Alignment,
  previousTeam: Team | undefined,
  gameStarted: boolean,
): Alignment {
  const implied = naturalAlignment(previousTeam)
  if (gameStarted) return current === 'unknown' ? implied ?? 'unknown' : current
  return current === implied ? 'unknown' : current
}
