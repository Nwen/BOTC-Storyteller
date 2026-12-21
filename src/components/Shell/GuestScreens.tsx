import { useEffect } from 'react'
import { ArrowLeft, LockKeyhole, LockKeyholeOpen } from 'lucide-react'
import { useUiStore } from '@/store/uiStore'
import { useSettingsStore } from '@/store/settingsStore'
import { BatCrest } from '@/components/ui/Glyphs'

/** Absorb back navigation and keyboard shortcuts while players hold the tablet */
function useKiosk(active: boolean) {
  useEffect(() => {
    if (!active) return
    history.pushState(null, '', location.href)
    const onPopState = () => history.pushState(null, '', location.href)
    const onKeyDown = (e: KeyboardEvent) => { if (e.key !== 'Tab') e.preventDefault() }
    globalThis.addEventListener('popstate', onPopState)
    globalThis.addEventListener('keydown', onKeyDown)
    return () => {
      globalThis.removeEventListener('popstate', onPopState)
      globalThis.removeEventListener('keydown', onKeyDown)
    }
  }, [active])
}

/** « For the Storyteller »: shown once the players are done, before the grimoire opens again */
export function LockScreen() {
  const lock = useUiStore((s) => s.lock)
  const unlock = useUiStore((s) => s.unlock)
  const resume = useUiStore((s) => s.resume)
  const keepLocked = useUiStore((s) => s.keepLocked)
  const lockAfterReveal = useSettingsStore((s) => s.lockAfterReveal)
  useKiosk(lock !== 'none')
  if (lock === 'none') return null
  const confirm = lock === 'confirm'

  return (
    <main className="b-scene" role="dialog" aria-modal="true" aria-label="Grimoire closed">
      <article className="b-locked">
        <BatCrest />
        <div className="b-eyebrow"><LockKeyhole size={20} />Grimoire closed</div>
        <h1>{confirm ? 'Open the grimoire?' : 'For the Storyteller'}</h1>
        <p>{confirm ? 'Characters and private notes will be shown again.' : 'Hand the tablet back to the Storyteller.'}</p>
        {confirm ? (
          <>
            <button className="b-btn primary wide" onClick={resume}>
              <LockKeyholeOpen size={22} />Yes, open the grimoire
            </button>
            {lockAfterReveal && (
              <button className="b-btn ghost wide" onClick={keepLocked}>
                <ArrowLeft size={20} />Back to the neutral screen
              </button>
            )}
          </>
        ) : (
          <button className="b-btn primary wide" onClick={unlock}>
            <LockKeyholeOpen size={22} />I&rsquo;m the Storyteller
          </button>
        )}
      </article>
    </main>
  )
}
