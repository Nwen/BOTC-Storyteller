import { Sparkles } from 'lucide-react'
import { useState, useMemo } from 'react'
import { Modal } from '@/components/ui/Modal'
import { CharacterIcon } from '@/components/ui/CharacterIcon'
import { useGameStore } from '@/store/gameStore'
import { useLibraryStore } from '@/store/libraryStore'
import { resolveRoleText } from '@/lib/roleResolution'
import { BASE_ROLES } from '@/lib/scriptImport'
import type { RoleBase, Team } from '@/types'

// No Fabled / Loric: those are the Storyteller's (see StorytellerRoles), never a player's
const TEAM_ORDER: Team[] = ['townsfolk', 'outsider', 'minion', 'demon', 'traveler']

interface Props {
  open: boolean
  onClose: () => void
  onSelect: (roleId: string) => void
  currentRoleId?: string | null
  /** Characters already held by a player: listed last in each team and greyed out (still selectable) */
  takenRoleIds?: ReadonlySet<string>
  /** The teams this pick is expected from: listed first, the other teams greyed out (still selectable) */
  preferredTeams?: Team[]
  /** Heading of the picker, when it is not the player's own character being picked */
  title?: string
}

export function CharacterPicker({ open, onClose, onSelect, currentRoleId, takenRoleIds, preferredTeams, title = 'Assign Character' }: Props) {
  const [search, setSearch] = useState('')
  const script = useGameStore((s) => s.script)
  const customRoles = useLibraryStore((s) => s.customRoles)
  const editOverrides = useLibraryStore((s) => s.editOverrides)
  const locales = useLibraryStore((s) => s.locales)
  const activeLocale = useLibraryStore((s) => s.activeLocale)

  const pool: RoleBase[] = useMemo(() => {
    const map = new Map<string, RoleBase>()
    for (const r of BASE_ROLES) map.set(r.id, r)
    for (const r of customRoles) map.set(r.id, r)
    if (script) {
      for (const r of script.roles) map.set(r.id, r)
    }
    return [...map.values()]
  }, [script, customRoles])

  const resolved = useMemo(
    () => pool.map((r) => resolveRoleText(r, editOverrides, locales, activeLocale)),
    [pool, editOverrides, locales, activeLocale],
  )

  // Prefer script roles; if no script, show all
  const filtered = resolved.filter((r) => {
    if (search) {
      return r.displayName.toLowerCase().includes(search.toLowerCase())
    }
    if (script) {
      return script.roles.some((sr) => sr.id === r.id) || r.custom
    }
    return true
  })

  const isPreferred = (team: Team) => !preferredTeams || preferredTeams.includes(team)
  const teamOrder = [...TEAM_ORDER.filter(isPreferred), ...TEAM_ORDER.filter((t) => !isPreferred(t))]
  const byTeam = teamOrder.map((team) => ({
    team,
    roles: filtered
      .filter((r) => r.team === team)
      // stable sort: available characters first, keeping the original order within each group
      .sort((a, b) => Number(!!takenRoleIds?.has(a.id)) - Number(!!takenRoleIds?.has(b.id))),
  })).filter((g) => g.roles.length > 0)

  return (
    <Modal open={open} onClose={onClose} title={title} className="w-[480px] max-w-full">
      <div className="px-4 pt-3 pb-2 border-b border-gray-700 sticky top-0 bg-gray-900 z-10">
        <input
          autoFocus
          type="text"
          placeholder="Search…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full bg-gray-800 rounded-sm px-3 py-2 text-sm outline-hidden border border-gray-700 focus:border-yellow-400"
        />
        {currentRoleId && (
          <button
            onClick={() => { onSelect(''); onClose() }}
            className="mt-2 text-xs text-red-400 hover:text-red-300"
          >
            Clear character
          </button>
        )}
      </div>

      <div className="p-4 space-y-4">
        {byTeam.map(({ team, roles }) => (
          <div key={team} className={isPreferred(team) ? '' : 'opacity-40'}>
            <p className={`text-xs font-semibold uppercase tracking-wide mb-1.5 team-${team}`}>{team}</p>
            <div className="grid grid-cols-2 gap-1">
              {roles.map((role) => (
                <button
                  key={role.id}
                  onClick={() => { onSelect(role.id); onClose() }}
                  className={`flex items-center gap-2 rounded-lg p-2 text-left transition-colors
                    ${currentRoleId === role.id ? 'bg-[#2a2420] border border-yellow-500' : 'bg-gray-800 hover:bg-gray-700 border border-transparent'}
                    ${takenRoleIds?.has(role.id) && currentRoleId !== role.id ? 'opacity-40' : ''}
                  `}
                  title={takenRoleIds?.has(role.id) ? 'Already assigned to a player' : undefined}
                >
                  <CharacterIcon role={role} size={32} className="shrink-0" />
                  <span className="text-sm font-medium truncate">{role.displayName}</span>
                  {role.custom && <Sparkles size={13} className="text-gray-400 shrink-0" aria-label="Custom" />}
                </button>
              ))}
            </div>
          </div>
        ))}
        {byTeam.length === 0 && (
          <p className="text-center text-gray-500 py-8">No characters found.</p>
        )}
      </div>
    </Modal>
  )
}
