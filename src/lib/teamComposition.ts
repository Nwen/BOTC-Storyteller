import type { TeamComposition } from '@/types'

/** The setup sheet stops at 15 players: anyone beyond that plays a Traveller */
export const MAX_PLAYERS = 15

const TABLE: Record<number, TeamComposition> = {
  5:  { townsfolk: 3, outsiders: 0, minions: 1, demons: 1 },
  6:  { townsfolk: 3, outsiders: 1, minions: 1, demons: 1 },
  7:  { townsfolk: 5, outsiders: 0, minions: 1, demons: 1 },
  8:  { townsfolk: 5, outsiders: 1, minions: 1, demons: 1 },
  9:  { townsfolk: 5, outsiders: 2, minions: 1, demons: 1 },
  10: { townsfolk: 7, outsiders: 0, minions: 2, demons: 1 },
  11: { townsfolk: 7, outsiders: 1, minions: 2, demons: 1 },
  12: { townsfolk: 7, outsiders: 2, minions: 2, demons: 1 },
  13: { townsfolk: 9, outsiders: 0, minions: 3, demons: 1 },
  14: { townsfolk: 9, outsiders: 1, minions: 3, demons: 1 },
  15: { townsfolk: 9, outsiders: 2, minions: 3, demons: 1 },
}

/** Composition for this many players, Travellers not counted. Null below 5 and above 15. */
export function getTeamComposition(playerCount: number): TeamComposition | null {
  return TABLE[playerCount] ?? null
}

export function getAllCompositions(): Array<{ players: number } & TeamComposition> {
  return Object.entries(TABLE).map(([players, comp]) => ({ players: Number(players), ...comp }))
}
