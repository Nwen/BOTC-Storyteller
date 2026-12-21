import type { GamePhase, Player, Team } from '@/types'

export interface EndgameHint {
  id: 'demon-dead' | 'scarlet-woman' | 'two-alive' | 'mayor'
  /** The team the situation favours; « note » when the game goes on */
  side: 'good' | 'evil' | 'note'
  /** Stands alone on the notice strip */
  title: string
  detail: string
  /** Abilities in play that change the outcome */
  notes: string[]
}

interface Table {
  players: Player[]
  teamOf: (roleId: string) => Team | undefined
  /** A character's name as shown in the app */
  roleName: (roleId: string) => string
  phase: GamePhase
  /** Someone was executed today */
  executedToday: boolean
}

/**
 * What the grimoire says about the end of the game, for the Storyteller to check: a reminder,
 * not a ruling. It reads who is alive and which character they hold, nothing else: drunkenness,
 * poison and most abilities are left to the Storyteller.
 */
export function endgameHint({ players, teamOf, roleName, phase, executedToday }: Table): EndgameHint | null {
  if (phase === 'setup') return null

  const team = (p: Player) => (p.roleId ? teamOf(p.roleId) : undefined)
  const alive = players.filter((p) => p.isAlive)
  // Travellers are not counted for evil's two-player win, nor for the Scarlet Woman
  const counted = alive.filter((p) => team(p) !== 'traveler')
  const demons = players.filter((p) => team(p) === 'demon')
  const holder = (roleId: string) => alive.find((p) => p.roleId === roleId)

  if (demons.length > 0 && demons.every((p) => !p.isAlive)) {
    const scarletWoman = holder('scarletwoman')
    // « 5 or more players alive » is counted just before the Demon died: 4 or more are left
    if (scarletWoman && counted.length >= 4) {
      return {
        id: 'scarlet-woman',
        side: 'note',
        title: `${roleName('scarletwoman')}: ${scarletWoman.name} becomes the Demon`,
        detail:
          `Five or more players were alive when the Demon died (Travellers are not counted). If ${scarletWoman.name}, `
          + `the ${roleName('scarletwoman')}, is sober and healthy, give them the Demon's character: the game goes on.`,
        notes: [],
      }
    }
    const notes: string[] = []
    if (scarletWoman) {
      notes.push(`${roleName('scarletwoman')}: fewer than five players were alive when the Demon died, ${scarletWoman.name} does not take over.`)
    }
    if (holder('mastermind')) {
      notes.push(`${roleName('mastermind')} alive: if the Demon died by execution, play for one more day.`)
    }
    if (holder('eviltwin')) {
      notes.push(`${roleName('eviltwin')} alive: good cannot win while both twins live.`)
    }
    return {
      id: 'demon-dead',
      side: 'good',
      title: 'No Demon alive: good wins',
      detail: 'The game ends as soon as the Demon dies, unless an ability says otherwise.',
      notes,
    }
  }

  if (counted.length <= 2 && players.length > 2) {
    return {
      id: 'two-alive',
      side: 'evil',
      title: counted.length === 2 ? 'Two players left alive: evil wins' : 'Fewer than two players alive: evil wins',
      detail: 'Evil wins when just two players are left alive. Travellers are not counted.',
      notes: [],
    }
  }

  const mayor = holder('mayor')
  // The Mayor's win is checked at the end of a day: Travellers count among the three
  if (mayor && alive.length === 3 && (phase === 'day' || phase === 'dusk') && !executedToday) {
    return {
      id: 'mayor',
      side: 'good',
      title: `${roleName('mayor')}: good wins if nobody is executed today`,
      detail:
        `Three players are alive. If the day ends without an execution, good wins, as long as ${mayor.name} is sober `
        + 'and healthy. Travellers count among the three, and an exile is not an execution.',
      notes: [],
    }
  }

  return null
}
