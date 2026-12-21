import { useState } from 'react'
import { Eye, Pencil, VenetianMask } from 'lucide-react'
import { useGameStore } from '@/store/gameStore'
import { useLibraryStore } from '@/store/libraryStore'
import { useInfoStore } from '@/store/infoStore'
import { resolveRoleText } from '@/lib/roleResolution'
import { compositionToLogText } from '@/lib/infoResolution'
import { useRolePool } from '@/hooks/useRolePool'
import { Medal } from '@/components/ui/Medal'
import { Modal } from '@/components/ui/Modal'
import { BluffPicker } from './BluffPicker'
import type { DraftAtom } from '@/types'

/**
 * Corner button of the clock face: the Demon bluffs stay hidden until needed.
 * With none chosen it opens the picker; otherwise a sheet with the three, to change or show them.
 */
export function BluffButton() {
  const { script, bluffs, players, addLogEntry } = useGameStore()
  const { editOverrides, locales, activeLocale } = useLibraryStore()
  const presentDraft = useInfoStore((s) => s.presentDraft)
  const pool = useRolePool()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)

  if (!script) return null

  const bluffRoles = bluffs
    .map((id) => pool.find((r) => r.id === id))
    .filter((r): r is NonNullable<typeof r> => r !== undefined)
  const demons = players.filter((p) => p.roleId && pool.find((r) => r.id === p.roleId)?.team === 'demon')

  const showTo = (name: string) => {
    const draft: DraftAtom[] = [
      { kind: 'statement', key: 'demon_bluffs' },
      ...bluffs.map((roleId): DraftAtom => ({ kind: 'character', roleId })),
    ]
    setSheetOpen(false)
    presentDraft(draft, `For ${name}`)
    const roleName = (id: string) => pool.find((r) => r.id === id)?.name ?? id
    addLogEntry('info_reveal', `Showed info to ${name}: ${compositionToLogText(draft, players, roleName)}`)
  }

  return (
    <>
      <button
        className="b-btn outline small b-bluffbtn"
        onClick={() => (bluffRoles.length ? setSheetOpen(true) : setPickerOpen(true))}
        aria-label={bluffRoles.length ? `Demon bluffs: ${bluffRoles.length} chosen` : 'Demon bluffs: choose'}
      >
        <VenetianMask size={18} />Bluffs
        <span className="b-count">{bluffRoles.length}/3</span>
      </button>

      <Modal open={sheetOpen} onClose={() => setSheetOpen(false)} title="Demon bluffs" className="w-[460px] max-w-full">
        <div className="p-5 space-y-5">
          <div className="b-hub-bluffs">
            {bluffRoles.map((role) => {
              const res = resolveRoleText(role, editOverrides, locales, activeLocale)
              return (
                <span key={role.id}>
                  <Medal role={role} size={72} />
                  <small>{res.displayName}</small>
                </span>
              )
            })}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button className="b-btn outline small" onClick={() => { setSheetOpen(false); setPickerOpen(true) }}>
              <Pencil size={16} />Change
            </button>
            {demons.map((d) => (
              <button key={d.id} className="b-btn primary small" onClick={() => showTo(d.name)}>
                <Eye size={18} />Show to {d.name}
              </button>
            ))}
          </div>
        </div>
      </Modal>

      <BluffPicker open={pickerOpen} onClose={() => setPickerOpen(false)} />
    </>
  )
}
