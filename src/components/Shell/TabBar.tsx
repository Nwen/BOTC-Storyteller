import { useEffect, useState } from 'react'
import {
  BookOpen, ChevronRight, Ellipsis, Library, Maximize, Minimize, MoonStar, NotebookPen, ScrollText, Share, Sun, Wrench,
} from 'lucide-react'
import { useUiStore } from '@/store/uiStore'
import type { View } from '@/store/uiStore'
import { Modal } from '@/components/ui/Modal'

const TABS: { id: View; label: string; Icon: typeof Sun }[] = [
  { id: 'grimoire', label: 'Grimoire', Icon: BookOpen },
  { id: 'night', label: 'Night', Icon: MoonStar },
  { id: 'day', label: 'Day', Icon: Sun },
  { id: 'script', label: 'Script', Icon: ScrollText },
  { id: 'tools', label: 'Tools', Icon: Wrench },
]

/** Views reached from « More » */
const MORE_VIEWS: View[] = ['library', 'log']

export function TabBar() {
  const view = useUiStore((s) => s.view)
  const setView = useUiStore((s) => s.setView)
  const [moreOpen, setMoreOpen] = useState(false)

  return (
    <nav className="b-tabs" aria-label="Main navigation">
      {TABS.map(({ id, label, Icon }) => (
        <button key={id} className={view === id ? 'on' : ''} aria-current={view === id ? 'page' : undefined} onClick={() => setView(id)}>
          <Icon size={23} strokeWidth={1.7} />
          {label}
        </button>
      ))}
      <button
        className={MORE_VIEWS.includes(view) ? 'on' : ''}
        aria-current={MORE_VIEWS.includes(view) ? 'page' : undefined}
        onClick={() => setMoreOpen(true)}
      >
        <Ellipsis size={23} strokeWidth={1.7} />
        More
      </button>
      <MoreMenu open={moreOpen} onClose={() => setMoreOpen(false)} />
    </nav>
  )
}

function MoreMenu({ open, onClose }: Readonly<{ open: boolean; onClose: () => void }>) {
  const setView = useUiStore((s) => s.setView)
  const go = (v: View) => { setView(v); onClose() }

  return (
    <Modal open={open} onClose={onClose} title="More" className="w-[460px]">
      <div className="b-menu px-6 pb-6 pt-1">
        <button onClick={() => go('library')}>
          <Library size={20} /><span className="grow">Character library</span><ChevronRight size={16} />
        </button>
        <button onClick={() => go('log')}>
          <NotebookPen size={20} /><span className="grow">Game log</span><ChevronRight size={16} />
        </button>
        <FullscreenItem onDone={onClose} />
      </div>
    </Modal>
  )
}

// Safari on iPad only has the prefixed Fullscreen API — and may still refuse the whole page
type WebkitDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void }
type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => void }

const fullscreenElement = () =>
  document.fullscreenElement ?? (document as WebkitDocument).webkitFullscreenElement ?? null

/** Launched from the home screen: no browser bar to hide */
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

function FullscreenItem({ onDone }: Readonly<{ onDone: () => void }>) {
  const [isFullscreen, setIsFullscreen] = useState(() => fullscreenElement() !== null)
  const [tip, setTip] = useState(false)

  useEffect(() => {
    const onChange = () => setIsFullscreen(fullscreenElement() !== null)
    document.addEventListener('fullscreenchange', onChange)
    document.addEventListener('webkitfullscreenchange', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      document.removeEventListener('webkitfullscreenchange', onChange)
    }
  }, [])

  if (isStandalone()) return null

  const toggle = () => {
    const doc = document as WebkitDocument
    if (fullscreenElement()) {
      if (document.exitFullscreen) void document.exitFullscreen()
      else doc.webkitExitFullscreen?.()
      onDone()
      return
    }
    const root = document.documentElement as WebkitElement
    try {
      if (root.requestFullscreen) void root.requestFullscreen().catch(() => {})
      else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen()
      else return setTip(true)   // e.g. iPad / iPhone Safari in mobile mode
    } catch {
      return setTip(true)
    }
    // Some browsers (iPad Safari) accept the call and silently do nothing
    setTimeout(() => { if (fullscreenElement()) onDone(); else setTip(true) }, 600)
  }

  return (
    <>
      <button onClick={toggle}>
        {isFullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
        <span className="grow">{isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}</span>
        <ChevronRight size={16} />
      </button>
      {tip && (
        <div className="rounded-lg border border-gray-700 bg-gray-950 p-3 text-sm text-gray-300 space-y-1.5">
          <p className="font-semibold text-gray-100">Fullscreen isn&rsquo;t available in this browser</p>
          <p>
            On iPad, try in <strong>Safari</strong>: other iOS browsers (Firefox, Chrome…) can&rsquo;t go fullscreen.
          </p>
          <p>
            Or tap <span className="whitespace-nowrap">Share <Share size={14} className="inline -mt-1" /></span> then{' '}
            <strong>Add to Home Screen</strong>, and open the app from its icon: it runs without the browser bar.
          </p>
        </div>
      )}
    </>
  )
}
