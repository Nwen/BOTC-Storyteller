import { Check } from 'lucide-react'
import { useMemo } from 'react'
import { Modal } from '@/components/ui/Modal'
import { CharacterIcon } from '@/components/ui/CharacterIcon'
import { useGameStore } from '@/store/gameStore'
import { useLibraryStore } from '@/store/libraryStore'
import { resolveRoleText } from '@/lib/roleResolution'
import { MAX_BLUFFS, bluffChoices } from '@/lib/bluffs'

interface Props {
  open: boolean
  onClose: () => void
}

export function BluffPicker({ open, onClose }: Props) {
  const { script, players, bluffs, addBluff, removeBluff } = useGameStore()
  const { editOverrides, locales, activeLocale } = useLibraryStore()

  // Good-team roles in the script that are not currently assigned to any player
  const bluffable = useMemo(() => bluffChoices(script, players), [script, players])
  const full = bluffs.length >= MAX_BLUFFS

  if (!script) return null

  return (
    <Modal open={open} onClose={onClose} title="Choose demon bluffs" className="w-[420px] max-w-full">
      <div className="p-4 space-y-3">
        <p className="text-xs text-gray-500">
          Showing good-team characters in the script that are <em>not</em> currently in play.
          Tap to toggle. {bluffs.length} of {MAX_BLUFFS} chosen{full ? ': remove one to pick another.' : '.'}
        </p>
        {bluffable.length === 0 && (
          <p className="text-sm text-gray-600 py-4 text-center">
            No available bluff characters — all good-team script roles are in play.
          </p>
        )}
        <div className="space-y-1">
          {bluffable.map(({ role, believedBy }) => {
            const res = resolveRoleText(role, editOverrides, locales, activeLocale)
            const selected = bluffs.includes(role.id)
            return (
              <button
                key={role.id}
                onClick={() => (selected ? removeBluff(role.id) : addBluff(role.id))}
                disabled={full && !selected}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors disabled:opacity-40 ${
                  selected
                    ? 'bg-[#2a2420] border border-yellow-500'
                    : 'bg-gray-800 hover:bg-gray-700 border border-transparent'
                }`}
              >
                <CharacterIcon role={role} size={36} className="shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium">{res.displayName}</p>
                  {believedBy.length > 0 ? (
                    <p className="text-xs text-orange-300">{believedBy.join(', ')} thinks they are this character: a risky bluff.</p>
                  ) : (
                    <p className="text-xs text-gray-500 truncate">{res.displayAbility}</p>
                  )}
                </div>
                {selected && (
                  <Check size={20} className="shrink-0 text-yellow-400" />
                )}
              </button>
            )
          })}
        </div>
      </div>
    </Modal>
  )
}
