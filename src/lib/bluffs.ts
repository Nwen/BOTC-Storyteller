import type { LoadedScript, Player, RoleBase } from '@/types'
import { actedFacadeId } from './facadeRoles'

/** The Demon is shown three characters */
export const MAX_BLUFFS = 3

export interface BluffChoice {
  role: RoleBase
  /** Players who believe they are this character (a Drunk, a Marionette): a risky bluff */
  believedBy: string[]
}

/** Good characters of the script that no player holds: what the Demon can be given as bluffs */
export function bluffChoices(script: LoadedScript | null, players: Player[]): BluffChoice[] {
  if (!script) return []
  const inPlay = new Set(players.map((p) => p.roleId))
  return script.roles
    .filter((r) => (r.team === 'townsfolk' || r.team === 'outsider') && !inPlay.has(r.id))
    .map((role) => ({
      role,
      believedBy: players
        .filter((p) => actedFacadeId(p.roleId, p.facadeRoleId) === role.id)
        .map((p) => p.name),
    }))
}
