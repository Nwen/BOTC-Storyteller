import { useMemo, useState } from 'react'
import { ChevronRight, Flag, Info } from 'lucide-react'
import { useGameStore } from '@/store/gameStore'
import { useLibraryStore } from '@/store/libraryStore'
import { useRolePool } from '@/hooks/useRolePool'
import { resolveRoleText } from '@/lib/roleResolution'
import { endgameHint, type EndgameHint } from '@/lib/endgame'
import { Modal } from './Modal'

const BOX_TONE: Record<EndgameHint['side'], string> = { good: '', evil: 'evil', note: 'warn' }

/** What the grimoire says about the end of the game, for the current table */
function useEndgameHint(): EndgameHint | null {
  const players = useGameStore((s) => s.players)
  const phase = useGameStore((s) => s.phase)
  const nominations = useGameStore((s) => s.nominations)
  const editOverrides = useLibraryStore((s) => s.editOverrides)
  const locales = useLibraryStore((s) => s.locales)
  const activeLocale = useLibraryStore((s) => s.activeLocale)
  const pool = useRolePool()

  return useMemo(() => {
    const byId = new Map(pool.map((r) => [r.id, r]))
    return endgameHint({
      players,
      phase,
      executedToday: nominations.some((n) => n.executed),
      teamOf: (id) => byId.get(id)?.team,
      roleName: (id) => {
        const role = byId.get(id)
        return role ? resolveRoleText(role, editOverrides, locales, activeLocale).displayName : id
      },
    })
  }, [players, phase, nominations, pool, editOverrides, locales, activeLocale])
}

/**
 * A strip under the header when the game may be over, or when an ability is about to decide it
 * (Scarlet Woman, Mayor). It names characters: leave it out while the roles are hidden.
 */
export function EndgameNotice() {
  const hint = useEndgameHint()
  const [open, setOpen] = useState(false)
  if (!hint) return null

  return (
    <>
      <button className={`b-endgame ${hint.side}`} onClick={() => setOpen(true)}>
        <Flag size={17} /><b>{hint.title}</b><span>Details</span><ChevronRight size={17} />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="End of the game?" className="w-[460px]">
        <div className="px-6 pb-6 pt-1 flex flex-col gap-3.5">
          <div className={`b-box ${BOX_TONE[hint.side]}`}>
            <b>{hint.title}</b>
            <span className="text-gray-300">{hint.detail}</span>
          </div>
          {hint.notes.map((note) => (
            <p key={note} className="b-nightnote"><Info size={17} /><span>{note}</span></p>
          ))}
          <p className="text-[13.5px] text-gray-400">
            A reminder, not a ruling: the app only reads who is alive and which character they hold.
          </p>
          <button className="b-btn ghost wide" onClick={() => setOpen(false)}>Close</button>
        </div>
      </Modal>
    </>
  )
}
