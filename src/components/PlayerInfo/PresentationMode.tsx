import { useEffect, useState } from 'react'
import { Hand, RotateCw, X } from 'lucide-react'
import { useInfoStore } from '@/store/infoStore'
import { useSettingsStore } from '@/store/settingsStore'
import { useUiStore } from '@/store/uiStore'
import { AtomRenderer } from './AtomRenderer'
import type { DraftAtom } from '@/types'

/** « You are X »: a player is being shown their own character */
export function isRolePresentation(draft: DraftAtom[]): boolean {
  const characters = draft.filter((a) => a.kind === 'character')
  return characters.length === 1 && draft.some((a) => a.kind === 'statement' && a.key === 'you_are')
}

export function PresentationMode() {
  const { isPresenting, draft, recipient, endPresentation, closeComposer } = useInfoStore()
  const showRoleAbility = useSettingsStore((s) => s.showRoleAbility)
  const concealFromPlayers = useUiStore((s) => s.concealFromPlayers)
  const [rotated, setRotated] = useState(false)

  // Kiosk lock: absorb back navigation and keyboard shortcuts
  useEffect(() => {
    if (!isPresenting) return
    history.pushState(null, '', location.href)
    const onPopState = () => history.pushState(null, '', location.href)
    const onKeyDown = (e: KeyboardEvent) => e.preventDefault()
    globalThis.addEventListener('popstate', onPopState)
    globalThis.addEventListener('keydown', onKeyDown)
    return () => {
      globalThis.removeEventListener('popstate', onPopState)
      globalThis.removeEventListener('keydown', onKeyDown)
    }
  }, [isPresenting])

  useEffect(() => {
    if (isPresenting) setRotated(false)
  }, [isPresenting])

  const handleClose = () => {
    endPresentation()
    closeComposer()
    concealFromPlayers()
  }

  if (!isPresenting) return null

  const showAbility = showRoleAbility && isRolePresentation(draft)

  return (
    <div className="b-exhibit" role="dialog" aria-modal="true" aria-label="Information for a player">
      <div className="b-extools">
        <button className="b-exbtn" onClick={() => setRotated((r) => !r)} aria-label="Turn the card around" title="Turn around">
          <RotateCw size={26} />
        </button>
        <button className="b-exbtn close" onClick={handleClose} aria-label="Hide" title="Hide">
          <X size={28} />
        </button>
      </div>

      <section onClick={handleClose} className={`b-card ${rotated ? 'turned' : ''} ${recipient ? '' : '!grid-rows-[minmax(0,1fr)]'}`}>
        {recipient && (
          <div className="b-address"><span />{recipient}<span /></div>
        )}
        <div className="b-maininfo">
          {/* min-height + centring: when the info is taller than the card it starts
              at the top and scrolls, instead of losing its first lines */}
          <div className="inner">
            {groupAtoms(draft).map((group, i, groups) =>
              group.atoms.length === 1 ? (
                // Above several names, the picture leaves them the room
                <AtomRenderer key={group.start} atom={group.atoms[0]!} size={isNames(groups[i + 1]) ? 'grouped' : 'full'} showAbility={showAbility} />
              ) : isNames(group) ? (
                <div key={group.start} className="flex flex-col gap-[1.5cqh]">
                  {group.atoms.map((atom, i) => (
                    <AtomRenderer key={i} atom={atom} size="grouped" />
                  ))}
                </div>
              ) : (
                <div key={group.start} className="b-triangle">
                  {group.atoms.map((atom, i) => (
                    <AtomRenderer key={i} atom={atom} size="grouped" />
                  ))}
                </div>
              ),
            )}
          </div>
        </div>
      </section>

      <div className="b-tapcue"><Hand size={22} />Tap to hide</div>
      <button className="b-veil" onClick={handleClose} aria-label="Hide the information" />
    </div>
  )
}

interface AtomGroup { start: number; atoms: DraftAtom[] }

/** Several players in a row: a list of names */
const isNames = (group?: AtomGroup) => !!group && group.atoms.length > 1 && group.atoms[0]!.kind === 'player'

/** Consecutive characters (e.g. the three Demon bluffs) are laid out together, as a triangle; consecutive players, as a list */
function groupAtoms(atoms: DraftAtom[]): AtomGroup[] {
  const groups: AtomGroup[] = []
  atoms.forEach((atom, i) => {
    const last = groups[groups.length - 1]
    if ((atom.kind === 'character' || atom.kind === 'player') && last?.atoms[0]?.kind === atom.kind) last.atoms.push(atom)
    else groups.push({ start: i, atoms: [atom] })
  })
  return groups
}
