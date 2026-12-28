import { Component, useState } from 'react'
import { useGameStore } from '@/store/gameStore'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

/** Keeps a way out when a screen breaks: without it React removes the whole page, at every start */
export class ErrorBoundary extends Component<{ children: React.ReactNode }, { error: unknown }> {
  state = { error: null }

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? 'Unknown error' }
  }

  render() {
    if (this.state.error === null) return this.props.children
    return <Rescue error={this.state.error} retry={() => this.setState({ error: null })} />
  }
}

function Rescue({ error, retry }: Readonly<{ error: unknown; retry: () => void }>) {
  const script = useGameStore((s) => s.script)
  const newGame = useGameStore((s) => s.newGame)
  const [confirming, setConfirming] = useState(false)

  return (
    <div role="alert" className="scrollable h-full px-[var(--edge)] py-8 space-y-4">
      <h2 className="font-display text-[26px]">This screen could not open</h2>
      <p className="b-sub text-[15px] max-w-prose">
        The game is still saved on this device. If this began after you loaded a script, take the script out:
        players and their characters stay.
      </p>
      <div className="flex flex-wrap gap-2">
        <button onClick={retry} className="b-btn next">Try again</button>
        {script && (
          <button onClick={() => { useGameStore.setState({ script: null }); retry() }} className="b-btn">
            Remove the script
          </button>
        )}
        <button onClick={() => setConfirming(true)} className="b-btn danger">Full reset</button>
      </div>
      <p className="b-sub text-[13px]">{String(error)}</p>
      <ConfirmDialog
        open={confirming}
        onCancel={() => setConfirming(false)}
        onConfirm={() => { newGame(); retry() }}
        title="New game"
        message="Reset everything? All players, assignments, and logs will be cleared."
        confirmLabel="Reset"
        danger
      />
    </div>
  )
}
