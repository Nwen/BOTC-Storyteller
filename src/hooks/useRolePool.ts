import { useMemo } from 'react'
import { useGameStore } from '@/store/gameStore'
import { useLibraryStore } from '@/store/libraryStore'
import { BASE_ROLES, ROLE_MAP } from '@/lib/scriptImport'
import type { RoleBase } from '@/types'

/** Full character pool for the current game: script roles + custom roles */
export function useRolePool(): RoleBase[] {
  const script = useGameStore((s) => s.script)
  const customRoles = useLibraryStore((s) => s.customRoles)

  return useMemo(() => {
    const pool = new Map<string, RoleBase>()
    for (const r of BASE_ROLES) pool.set(r.id, r)
    for (const r of customRoles) pool.set(r.id, r)
    if (script) {
      for (const r of script.roles) pool.set(r.id, r)
    }
    return [...pool.values()]
  }, [script, customRoles])
}

/** Look up a role from the full pool by id */
export function useRoleById(id: string | null | undefined): RoleBase | null {
  const customRoles = useLibraryStore((s) => s.customRoles)
  return useMemo(() => {
    if (!id) return null
    const custom = customRoles.find((r) => r.id === id)
    if (custom) return custom
    return ROLE_MAP.get(id) ?? null
  }, [id, customRoles])
}

/** Players currently holding a minion-team character (Marionette included), in seat order */
export function useMinionPlayerIds(): string[] {
  const players = useGameStore((s) => s.players)
  const pool = useRolePool()

  return useMemo(() => {
    const minionIds = new Set(pool.filter((r) => r.team === 'minion').map((r) => r.id))
    return [...players]
      .sort((a, b) => a.seatIndex - b.seatIndex)
      .filter((p) => p.roleId && minionIds.has(p.roleId))
      .map((p) => p.id)
  }, [players, pool])
}

/** The player currently holding a demon-team character, if any: the living one when a dead Demon passed it on */
export function useDemonPlayerId(): string | null {
  const players = useGameStore((s) => s.players)
  const pool = useRolePool()

  return useMemo(() => {
    const demonIds = new Set(pool.filter((r) => r.team === 'demon').map((r) => r.id))
    const demons = players.filter((p) => p.roleId && demonIds.has(p.roleId))
    return (demons.find((p) => p.isAlive) ?? demons[0])?.id ?? null
  }, [players, pool])
}

/** The table as the setup sheet counts it: Travellers are players, but not part of the composition */
export function useSeatCounts(): { players: number; travellers: number } {
  const seated = useGameStore((s) => s.players)
  const pool = useRolePool()

  return useMemo(() => {
    const travellerIds = new Set(pool.filter((r) => r.team === 'traveler').map((r) => r.id))
    const travellers = seated.filter((p) => p.roleId && travellerIds.has(p.roleId)).length
    return { players: seated.length - travellers, travellers }
  }, [seated, pool])
}
