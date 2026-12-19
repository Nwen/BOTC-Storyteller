import { useEffect } from 'react'
import { ArrowLeft, Hand, LockKeyhole, LockKeyholeOpen, Skull, X } from 'lucide-react'
import { useGameStore } from '@/store/gameStore'
import { useUiStore } from '@/store/uiStore'
import { useSettingsStore } from '@/store/settingsStore'
import { executionThreshold } from '@/lib/voteLogic'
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

/** What the table may see: who is alive, and how many votes an execution needs. No roles. */
export function TableView() {
  const open = useUiStore((s) => s.publicView)
  const concealFromPlayers = useUiStore((s) => s.concealFromPlayers)
  const players = useGameStore((s) => s.players)
  useKiosk(open)
  if (!open) return null

  const seated = [...players].sort((a, b) => a.seatIndex - b.seatIndex)
  const alive = seated.filter((p) => p.isAlive).length
  const dead = seated.length - alive
  const rows = Math.ceil(seated.length / 2)

  return (
    <div className="b-exhibit" role="dialog" aria-modal="true" aria-label="Table view">
      <div className="b-extools">
        <button className="b-exbtn close" onClick={concealFromPlayers} aria-label="Hide" title="Hide">
          <X size={28} />
        </button>
      </div>
      <section className="b-card">
        <div className="b-address"><span />Table view<span /></div>
        <div className="min-h-0 flex flex-col gap-[clamp(14px,2.4dvh,28px)]">
          <div className="text-center">
            <h1 className="font-display text-[clamp(40px,7vw,72px)]">
              <b className="text-yellow-400">{executionThreshold(players)}</b> votes
            </h1>
            <h2 className="font-display text-[clamp(22px,3.6vw,34px)] text-gray-300">to execute</h2>
            <p className="mt-2 text-gray-400 text-[clamp(15px,2.2vw,20px)]">
              {alive} alive · {dead} dead
            </p>
          </div>
          <div
            className="grid grid-flow-col gap-x-[clamp(16px,4vw,40px)] gap-y-1 min-h-0 overflow-auto"
            style={{ gridTemplateRows: `repeat(${rows}, minmax(0, auto))`, gridTemplateColumns: '1fr 1fr' }}
          >
            {seated.map((p, i) => (
              <div
                key={p.id}
                className={`flex items-center gap-3 border-b border-gray-700 py-[clamp(6px,1dvh,12px)] text-left ${p.isAlive ? '' : 'text-gray-500'}`}
              >
                <span className="w-8 text-gray-400 tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                <strong className={`grow truncate text-[clamp(18px,2.6vw,26px)] font-semibold ${p.isAlive ? '' : 'line-through decoration-1'}`}>
                  {p.name}
                </strong>
                {!p.isAlive && (
                  <span className="inline-flex items-center gap-1.5 text-gray-300" aria-label="Dead">
                    <Skull size={24} />
                    {p.ghostVoteAvailable && <span className="text-xs text-yellow-400">vote</span>}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
      <div className="b-tapcue"><Hand size={22} />Tap to hide</div>
      <button className="b-veil" onClick={concealFromPlayers} aria-label="Hide the table view" />
    </div>
  )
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
