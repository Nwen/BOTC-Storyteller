import { useState } from 'react'
import { Axe, Eye, EyeOff } from 'lucide-react'
import { PHASE_ICONS } from '@/components/ui/phaseIcons'
import { useGameStore } from '@/store/gameStore'
import { useNightStore } from '@/store/nightStore'
import { useUiStore } from '@/store/uiStore'
import type { View, ToolsTab } from '@/store/uiStore'
import { phaseLabel } from '@/lib/phaseLabel'
import { onTheBlock } from '@/lib/voteLogic'
import { BatCrest } from '@/components/ui/Glyphs'
import { Modal } from '@/components/ui/Modal'
import type { GamePhase } from '@/types'

const TITLES: Record<View, string> = {
  grimoire: 'Grimoire',
  night: 'Night',
  day: 'Day',
  script: 'Script',
  tools: 'Tools',
  library: 'Characters',
  log: 'Game log',
}

const TOOLS_LABELS: Record<ToolsTab, string> = {
  info: 'Player info', bluffs: 'Demon bluffs', setup: 'Setup', config: 'Settings', notes: 'Notes',
}


/** What the phase pill moves on to */
export function nextPhaseLabel(phase: GamePhase, day: number): string {
  switch (phase) {
    case 'setup': return phaseLabel('night', day)
    case 'night': return 'Dawn'
    case 'dawn': return 'Day'
    case 'day': return 'Dusk'
    case 'dusk': return phaseLabel('night', day + 1)
  }
}

export function AppHeader() {
  const view = useUiStore((s) => s.view)
  const toolsTab = useUiStore((s) => s.toolsTab)
  const rolesHidden = useUiStore((s) => s.rolesHidden)
  const setRolesHidden = useUiStore((s) => s.setRolesHidden)
  const { phase, day, script, players } = useGameStore()
  const { nightType, setNightType, setCurrentStep, setChecked } = useNightStore()

  let sub = ''
  if (view === 'grimoire' || view === 'script') sub = script?.meta.name ?? (script ? 'Custom script' : 'No script loaded')
  if (view === 'tools') sub = TOOLS_LABELS[toolsTab]

  const PhaseIcon = PHASE_ICONS[phase]

  return (
    <header className="b-bar">
      <BatCrest />
      <h1>{TITLES[view]}</h1>
      {sub && <span className="script">{sub}</span>}
      {view === 'night' && (
        <div className="b-seg" role="group" aria-label="Night sheet">
          {(['first', 'other'] as const).map((t) => (
            <button
              key={t}
              aria-pressed={nightType === t}
              onClick={() => { setNightType(t); setCurrentStep(0); setChecked(new Set()) }}
              className="!min-h-[36px] !px-3 !text-[14px]"
            >
              {t === 'first' ? 'First night' : 'Other nights'}
            </button>
          ))}
        </div>
      )}
      <PhaseButton phase={phase} day={day} icon={<PhaseIcon size={18} />} />
      {/* Only the clock faces show characters at a glance */}
      {(view === 'grimoire' || view === 'day') && (
        <button
          className={`b-btn ${rolesHidden ? 'brass' : 'outline'} !min-h-[42px] !px-3.5 shrink-0`}
          onClick={() => setRolesHidden(!rolesHidden)}
          disabled={players.length === 0}
          aria-pressed={rolesHidden}
          title={rolesHidden ? 'Show roles & alignment' : 'Hide roles & alignment'}
        >
          {rolesHidden ? <Eye size={19} /> : <EyeOff size={19} />}
          <span>{rolesHidden ? 'Show' : 'Hide'}</span>
        </button>
      )}
    </header>
  )
}

function PhaseButton({ phase, day, icon }: Readonly<{ phase: GamePhase; day: number; icon: React.ReactNode }>) {
  const advancePhase = useGameStore((s) => s.advancePhase)
  const nominations = useGameStore((s) => s.nominations)
  const players = useGameStore((s) => s.players)
  // Someone still on the block when the day ends: the Storyteller may have forgotten the execution
  const blockNom = phase === 'day' && !nominations.some((n) => n.executed) ? onTheBlock(nominations, players).nomination : null
  const blockName = blockNom ? players.find((p) => p.id === blockNom.nomineeId)?.name : undefined
  const [asking, setAsking] = useState(false)
  const next = nextPhaseLabel(phase, day)
  const label = phaseLabel(phase, day)

  return (
    <>
      <button className="b-phase" onClick={() => setAsking(true)} aria-label={`${label}, move on to ${next}`}>
        {icon}
        <b>{label}</b>
        <small className="max-[720px]:hidden">next: {next}</small>
      </button>
      <Modal open={asking} onClose={() => setAsking(false)} title={`Move on to ${next}?`} className="w-[440px]">
        <div className="px-6 pb-6 pt-1 flex flex-col gap-4">
          {blockName && (
            <p className="b-blockrow"><Axe size={20} className="shrink-0" /><span className="flex-1 min-w-0"><b>{blockName}</b> is on the block and has not been executed. Execute them from the Day tab first.</span></p>
          )}
          <p className="text-gray-300">
            {phase === 'day'
              ? 'Nominations are closed at dusk. The night starts from the Night tab.'
              : phase === 'night'
                ? 'The deaths of the night are announced at dawn.'
                : phase === 'setup'
                  ? 'The first night starts. Check the roles and the Demon bluffs first.'
                  : `The game moves on to ${next}.`}
          </p>
          <button className="b-btn primary wide" onClick={() => { advancePhase(); setAsking(false) }}>
            Move on to {next}
          </button>
          <button className="b-btn ghost wide" onClick={() => setAsking(false)}>Cancel</button>
        </div>
      </Modal>
    </>
  )
}
