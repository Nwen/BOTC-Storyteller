import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

interface Props {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  className?: string
}

export function Modal({ open, onClose, title, children, className = '' }: Props) {
  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [open, onClose])

  if (!open) return null

  // Portal: a docked panel (its own stacking context) must not trap the overlay under the app bars
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#03040bcc] backdrop-blur-[3px] p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`bg-gray-900 rounded-[14px] border border-[#8a7355] shadow-[0_22px_90px_#000a] flex flex-col max-h-[90dvh] max-w-full ${className}`}
      >
        {title && (
          <div className="flex items-center justify-between gap-3 pl-6 pr-3 pt-3 pb-2 shrink-0">
            <h2 className="font-display text-[28px]">{title}</h2>
            <button onClick={onClose} className="b-close" aria-label="Close">
              <X size={22} />
            </button>
          </div>
        )}
        <div className="overflow-y-auto flex-1 scrollable">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  )
}
