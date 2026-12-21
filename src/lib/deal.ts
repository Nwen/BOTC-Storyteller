import type { RoleBase, TeamComposition } from '@/types'
import { getTeamComposition } from './teamComposition'

/**
 * Characters that change the number of Outsiders by themselves, with the changes their
 * ability allows: one is drawn when the character is dealt. The other setup abilities
 * (Marionette next to the Demon, Kazali, Legion, Huntsman's Damsel…) need the Storyteller.
 */
export const OUTSIDER_CHANGES: Record<string, number[]> = {
  baron: [2],
  fanggu: [1],
  vigormortis: [-1],
  godfather: [-1, 1],
  balloonist: [0, 1],
  hermit: [0, -1],
}

export interface Deal {
  /** One character per seat, in random order. Shorter than the seats when the script runs out of characters. */
  roles: RoleBase[]
  /** What was dealt, after the changes */
  composition: TeamComposition
  /** The Outsider changes applied, by the character that caused them */
  changes: { role: RoleBase; change: number }[]
  /** Dealt characters whose setup ability is left to the Storyteller */
  manual: RoleBase[]
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/**
 * Deal the script's characters to `seats` players (Travellers not counted): the setup sheet's
 * numbers, then the Outsider changes of the characters dealt. Null when the sheet has no line
 * for this many players.
 */
export function dealRoles(scriptRoles: RoleBase[], seats: number, random: () => number = Math.random): Deal | null {
  const base = getTeamComposition(seats)
  if (!base) return null

  const pool = (team: RoleBase['team']) => shuffled(scriptRoles.filter((r) => r.team === team), random)
  const demons = pool('demon').slice(0, base.demons)
  const minions = pool('minion').slice(0, base.minions)
  const townsfolkPool = pool('townsfolk')
  const outsiderPool = pool('outsider')
  const goodSeats = seats - demons.length - minions.length

  const changes: Deal['changes'] = []
  const settled = new Set<string>()
  let wanted = base.outsiders
  const settle = (role: RoleBase) => {
    const options = OUTSIDER_CHANGES[role.id]
    if (!options || settled.has(role.id)) return
    settled.add(role.id)
    const change = options[Math.floor(random() * options.length)]!
    wanted += change
    changes.push({ role, change })
  }
  ;[...demons, ...minions].forEach(settle)

  // A good character that changes the count stays in the deal: it goes to the front of its pool
  const pin = (from: RoleBase[], role: RoleBase) => {
    from.splice(from.indexOf(role), 1)
    from.unshift(role)
  }
  const pinned = (from: RoleBase[]) => from.filter((r) => settled.has(r.id)).length

  let outsiders: RoleBase[] = []
  let townsfolk: RoleBase[] = []
  for (;;) {
    const most = Math.min(outsiderPool.length, goodSeats - pinned(townsfolkPool))
    const count = Math.max(pinned(outsiderPool), Math.min(wanted, most))
    outsiders = outsiderPool.slice(0, count)
    townsfolk = townsfolkPool.slice(0, goodSeats - count)
    // One at a time: each change redraws the line between Townsfolk and Outsiders
    const next = [...outsiders, ...townsfolk].find((r) => OUTSIDER_CHANGES[r.id] && !settled.has(r.id))
    if (!next) break
    settle(next)
    pin(next.team === 'outsider' ? outsiderPool : townsfolkPool, next)
  }

  const dealt = [...townsfolk, ...outsiders, ...minions, ...demons]
  return {
    roles: shuffled(dealt, random),
    composition: {
      townsfolk: townsfolk.length,
      outsiders: outsiders.length,
      minions: minions.length,
      demons: demons.length,
    },
    changes,
    manual: dealt.filter((r) => r.setup && !OUTSIDER_CHANGES[r.id]),
  }
}
