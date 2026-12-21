import { useMemo } from 'react'
import { useGameStore } from '@/store/gameStore'
import { useLibraryStore } from '@/store/libraryStore'
import { jinxesAmong, isJinxInPlay } from '@/lib/jinxes'
import { resolveRoleText } from '@/lib/roleResolution'
import { ROLE_MAP } from '@/lib/scriptImport'
import { CharacterIcon } from './CharacterIcon'
import type { ResolvedRole, RoleBase } from '@/types'

export interface ShownJinx {
  a: ResolvedRole
  b: ResolvedRole
  reason: string
  /** Both characters are held by a player */
  inPlay: boolean
}

/**
 * Jinxes of the current game: between the script's characters, and with a character in play
 * from outside the script. The ones in play come first.
 */
export function useGameJinxes(): ShownJinx[] {
  const script = useGameStore((s) => s.script)
  const players = useGameStore((s) => s.players)
  const editOverrides = useLibraryStore((s) => s.editOverrides)
  const locales = useLibraryStore((s) => s.locales)
  const activeLocale = useLibraryStore((s) => s.activeLocale)

  return useMemo(() => {
    if (!script) return []
    const held = new Set(players.map((p) => p.roleId).filter((id): id is string => !!id))
    const offScript = [...held]
      .filter((id) => !script.roles.some((r) => r.id === id))
      .map((id) => ROLE_MAP.get(id))
      .filter((r): r is RoleBase => r !== undefined)
    const resolve = (r: RoleBase) => resolveRoleText(r, editOverrides, locales, activeLocale)

    return jinxesAmong([...script.roles, ...offScript])
      .map((j) => ({ a: resolve(j.a), b: resolve(j.b), reason: j.reason, inPlay: isJinxInPlay(j, held) }))
      .sort((x, y) => Number(y.inPlay) - Number(x.inPlay))
  }, [script, players, editOverrides, locales, activeLocale])
}

export function JinxList({ jinxes }: Readonly<{ jinxes: ShownJinx[] }>) {
  return (
    <ul className="space-y-2">
      {jinxes.map((j) => (
        <li key={`${j.a.id}|${j.b.id}`} className={`b-box !flex-row items-start gap-3 ${j.inPlay ? 'warn' : ''}`}>
          <span className="flex shrink-0 -space-x-2 pt-0.5">
            <CharacterIcon role={j.a} size={34} />
            <CharacterIcon role={j.b} size={34} />
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-2 flex-wrap">
              <b>{j.a.displayName} &amp; {j.b.displayName}</b>
              {j.inPlay && <span className="b-tag !py-0.5">Both in play</span>}
            </span>
            <span className="block text-gray-400 text-[14px] leading-snug">{j.reason}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
