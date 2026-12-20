import { useState } from 'react'
import { Plus, VenetianMask } from 'lucide-react'
import { useGameStore } from '@/store/gameStore'
import { useLibraryStore } from '@/store/libraryStore'
import { resolveRoleText } from '@/lib/roleResolution'
import { useRolePool } from '@/hooks/useRolePool'
import { Medal } from '@/components/ui/Medal'
import { BluffPicker } from './BluffPicker'

/** Shown in the centre of the clock face: the Demon bluffs, tap to change them */
export function BluffDisplay() {
  const { script, bluffs } = useGameStore()
  const { editOverrides, locales, activeLocale } = useLibraryStore()
  const pool = useRolePool()
  const [showPicker, setShowPicker] = useState(false)

  if (!script) return null

  const bluffRoles = bluffs
    .map((id) => pool.find((r) => r.id === id))
    .filter((r): r is NonNullable<typeof r> => r !== undefined)

  return (
    <>
      <button className={`b-hubbtn ${bluffRoles.length ? '' : 'empty'}`} onClick={() => setShowPicker(true)} aria-label={bluffRoles.length ? 'Demon bluffs: change' : 'Demon bluffs: choose'}>
        <span className="b-eyebrow"><VenetianMask size={16} />Demon bluffs</span>
        <span className="b-hub-bluffs">
          {bluffRoles.map((role) => {
            const res = resolveRoleText(role, editOverrides, locales, activeLocale)
            return (
              <span key={role.id}>
                <Medal role={role} size="clamp(44px, min(8.4cqw, 9cqh), 70px)" />
                <small>{res.displayName}</small>
              </span>
            )
          })}
          {bluffRoles.length === 0 && (
            <span className="b-hub-add"><Plus strokeWidth={1.6} /></span>
          )}
        </span>
      </button>

      <BluffPicker open={showPicker} onClose={() => setShowPicker(false)} />
    </>
  )
}
