import { Download, MessageSquarePlus } from 'lucide-react'
import { useGameStore } from '@/store/gameStore'
import { phaseLabel } from '@/lib/phaseLabel'

export function GameLog() {
  const { log, addLogEntry } = useGameStore()

  const exportLog = () => {
    const text = log
      .map((e) => `[${phaseLabel(e.phase, e.day)}] ${e.text}`)
      .join('\n')
    const blob = new Blob([text], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = url; a.download = 'botc-game-log.txt'; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="h-full flex flex-col">
      <div className="px-[var(--edge)] py-4 border-b border-gray-700 shrink-0 flex items-center justify-between gap-3">
        <p className="b-sub text-[14.5px]">Newest first.</p>
        <div className="flex gap-2">
          <button
            onClick={() => {
              const text = prompt('Add annotation:')
              if (text?.trim()) addLogEntry('annotation', text.trim())
            }}
            className="b-btn small"
          >
            <MessageSquarePlus size={17} />Note
          </button>
          <button
            onClick={exportLog}
            className="b-btn small"
          >
            <Download size={17} />Export
          </button>
        </div>
      </div>

      <div className="flex-1 scrollable px-[var(--edge)] py-4 space-y-1">
        {log.length === 0 && (
          <p className="text-gray-500 text-sm text-center py-8">No events yet.</p>
        )}
        {[...log].reverse().map((entry) => (
          <div
            key={entry.id}
            className={`flex gap-3 rounded-md px-3 py-2 text-[14.5px] ${kindStyle(entry.kind)}`}
          >
            <span className="text-gray-400 shrink-0 text-xs mt-0.5 w-14">
              {phaseLabel(entry.phase, entry.day)}
            </span>
            <span className="flex-1">{entry.text}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function kindStyle(kind: string): string {
  switch (kind) {
    case 'execution':   return 'bg-team-demon text-red-300'
    case 'player_death': return 'bg-orange-950/60 text-orange-300'
    case 'nomination':  return 'bg-[#2a2420] text-yellow-200'
    case 'phase_change': return 'bg-gray-800 text-gray-400'
    case 'annotation':  return 'bg-cyan-900/40 text-cyan-300'
    default:            return 'bg-gray-800 text-gray-300'
  }
}
