import { useCallback, useState } from 'react'
import {
  DndContext,
  type DragEndEvent,
  type DragStartEvent,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { Users } from 'lucide-react'
import { useGameStore } from '@/store/gameStore'
import { useUiStore } from '@/store/uiStore'
import { executionThreshold, onTheBlock } from '@/lib/voteLogic'
import { phaseLabel } from '@/lib/phaseLabel'
import { PHASE_ICONS } from '@/components/ui/phaseIcons'
import { BluffButton } from './BluffButton'
import { StorytellerRoles } from './StorytellerRoles'
import { BlockMark, ClockRing, Seat } from './Seat'
import type { Player } from '@/types'

/** The grimoire's clock face: seats you can tap to open a sheet, or press and hold to swap */
export function TownSquare({ players }: Readonly<{ players: Player[] }>) {
  const reorderPlayers = useGameStore((s) => s.reorderPlayers)
  const selectedId = useUiStore((s) => s.selectedPlayerId)
  const selectPlayer = useUiStore((s) => s.selectPlayer)
  const rolesHidden = useUiStore((s) => s.rolesHidden)
  const [draggingId, setDraggingId] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  )

  const handleDragStart = useCallback((event: DragStartEvent) => setDraggingId(String(event.active.id)), [])

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setDraggingId(null)
      const { active, over } = event
      if (!over || active.id === over.id) return
      const ids = players.map((p) => p.id)
      const aIdx = ids.indexOf(String(active.id))
      const bIdx = ids.indexOf(String(over.id))
      if (aIdx < 0 || bIdx < 0) return
      ;[ids[aIdx], ids[bIdx]] = [ids[bIdx]!, ids[aIdx]!]
      reorderPlayers(ids)
    },
    [players, reorderPlayers],
  )

  const phase = useGameStore((s) => s.phase)
  const nominations = useGameStore((s) => s.nominations)
  const day = useGameStore((s) => s.day)
  const PhaseIcon = PHASE_ICONS[phase]

  const n = players.length
  const living = players.filter((p) => p.isAlive).length
  const threshold = executionThreshold(players)
  // Yesterday's votes stay until the next day starts: the block only means something by day
  const blockNom = phase === 'day' || phase === 'dusk' ? onTheBlock(nominations, players).nomination : null
  const blockId = blockNom && !nominations.some((n) => n.executed) ? blockNom.nomineeId : null

  return (
    <div className={`b-arena ${n >= 13 ? 'crowd' : ''}`} onClick={() => selectPlayer(null)}>
      <div className="b-corner left" onClick={(e) => e.stopPropagation()}>
        <StorytellerRoles />
      </div>
      <div className="b-corner right">
        <span className="b-stats"><Users size={18} /><span><b>{living}</b>/{n} alive</span></span>
      </div>
      {!rolesHidden && (
        <div className="b-corner right bottom" onClick={(e) => e.stopPropagation()}>
          <BluffButton />
        </div>
      )}

      <ClockRing n={n}>
        <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={() => setDraggingId(null)}>
          {players.map((player, i) => (
            <DraggableSeat
              key={player.id}
              player={player}
              index={i}
              count={n}
              selected={!rolesHidden && player.id === selectedId}
              dragging={player.id === draggingId}
              hideRole={rolesHidden}
              onBlock={player.id === blockId}
              onSelect={() => { if (!rolesHidden) selectPlayer(player.id === selectedId ? null : player.id) }}
            />
          ))}
        </DndContext>
      </ClockRing>

      <div className="b-hub b-phasehub">
        <div className="b-ornament"><PhaseIcon /></div>
        <h2>{phaseLabel(phase, day)}</h2>
        <p>{threshold} {threshold === 1 ? 'vote' : 'votes'} to execute</p>
      </div>
    </div>
  )
}

function DraggableSeat({
  player, index, count, selected, dragging, hideRole, onBlock, onSelect,
}: Readonly<{
  player: Player; index: number; count: number; selected: boolean; dragging: boolean; hideRole: boolean; onBlock: boolean
  onSelect: () => void
}>) {
  const { attributes, listeners, setNodeRef: setDragRef, transform } = useDraggable({ id: player.id })
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id: player.id })
  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      setDragRef(node)
      setDropRef(node)
    },
    [setDragRef, setDropRef],
  )

  const classes = [onBlock && 'on-block', selected && 'sel', isOver && !dragging && 'over', dragging && 'dragging'].filter(Boolean).join(' ')

  return (
    <Seat
      player={player}
      index={index}
      count={count}
      className={classes}
      hideRole={hideRole}
      overlay={onBlock ? <BlockMark /> : undefined}
      onClick={onSelect}
      rootRef={setRef}
      rootProps={{ ...attributes, ...listeners, role: undefined, tabIndex: undefined }}
      style={{
        zIndex: dragging ? 50 : selected ? 3 : undefined,
        translate: transform ? `${transform.x}px ${transform.y}px` : undefined,
        transition: dragging ? 'none' : 'left .3s ease, top .3s ease',
      }}
    />
  )
}
