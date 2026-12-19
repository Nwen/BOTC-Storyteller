import { Modal } from './Modal'

interface Props {
  open: boolean
  onConfirm: () => void
  onCancel: () => void
  title?: string
  message: string
  confirmLabel?: string
  danger?: boolean
}

export function ConfirmDialog({
  open, onConfirm, onCancel, title = 'Confirm', message, confirmLabel = 'Confirm', danger = false,
}: Props) {
  return (
    <Modal open={open} onClose={onCancel} title={title} className="w-[420px]">
      <div className="p-5 space-y-4">
        <p className="text-gray-300">{message}</p>
        <div className="flex gap-3 justify-end">
          <button onClick={onCancel} className="b-btn ghost">
            Cancel
          </button>
          <button onClick={onConfirm} className={`b-btn ${danger ? 'primary' : 'next'}`}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  )
}
