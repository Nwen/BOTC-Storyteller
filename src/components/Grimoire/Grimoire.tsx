import { useRef, useState } from 'react'
import { Dices, Hand, UserPlus, Users } from 'lucide-react'
import { useGameStore, type DealReport } from '@/store/gameStore'
import { useUiStore } from '@/store/uiStore'
import { useSeatCounts } from '@/hooks/useRolePool'
import { MAX_PLAYERS } from '@/lib/teamComposition'
import type { LoadedScript } from '@/types'
import { TownSquare } from './TownSquare'
import { PlayerDetail } from './PlayerDetail'

export function Grimoire() {
  const players = useGameStore((s) => s.players)
  const selectedId = useUiStore((s) => s.selectedPlayerId)
  const selectPlayer = useUiStore((s) => s.selectPlayer)
  const rolesHidden = useUiStore((s) => s.rolesHidden)
  const selected = rolesHidden ? null : (players.find((p) => p.id === selectedId) ?? null)

  return (
    <div className="b-split h-full flex flex-col overflow-hidden">
      <div className="flex-1 min-h-0 min-w-0">
        {players.length === 0 ? (
          <div className="b-arena grid place-items-center text-center">
            <div className="flex flex-col items-center gap-3 text-gray-400">
              <Users size={52} strokeWidth={1.3} className="text-yellow-400" />
              <p className="font-display text-[30px] text-gray-100">No players yet</p>
              <p>Add the players below, in seating order.</p>
            </div>
          </div>
        ) : (
          <TownSquare players={players} />
        )}
      </div>

      {selected ? (
        <PlayerDetail key={selected.id} player={selected} onClose={() => selectPlayer(null)} />
      ) : (
        <GrimoireDock />
      )}
    </div>
  )
}

/** Under the clock face when no seat is open: add players, deal characters */
function GrimoireDock() {
  const { players, phase, script, addPlayer, randomizeRoles } = useGameStore()
  const rolesHidden = useUiStore((s) => s.rolesHidden)
  const [newName, setNewName] = useState('')
  const [deal, setDeal] = useState<DealReport | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const seats = useSeatCounts()

  const handleAdd = () => {
    const name = newName.trim()
    if (!name) return
    addPlayer(name)
    setNewName('')
    inputRef.current?.focus()
  }

  return (
    <section className="b-dock">
      <div className="flex flex-wrap items-center gap-3">
        <form className="flex gap-2 grow min-w-[260px]" onSubmit={(e) => { e.preventDefault(); handleAdd() }}>
          <input
            ref={inputRef}
            type="text"
            placeholder="Player name…"
            aria-label="New player name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            className="grow min-w-0 rounded-lg bg-gray-950 border border-gray-600 px-3 min-h-[46px] text-[15px] outline-none focus:border-yellow-400"
          />
          <button type="submit" className="b-btn next" disabled={!newName.trim()}>
            <UserPlus size={19} />Add
          </button>
        </form>
        {phase === 'setup' && <RandomButton seats={seats.players} script={script} onRandom={() => setDeal(randomizeRoles())} />}
      </div>
      {phase === 'setup' && deal && <DealNote deal={deal} />}
      {players.length > 0 && (
        <p className="b-sub text-[14px] flex items-center gap-2">
          <Hand size={16} className="text-yellow-400 shrink-0" />
          {rolesHidden
            ? 'Roles are hidden: names only. Tap « Show » at the top to see them again.'
            : 'Tap a seat to open its sheet. Press and hold a seat, then drop it on another one to swap them.'}
        </p>
      )}
    </section>
  )
}

/** What the deal did: the Outsider changes it applied, and what it leaves to the Storyteller */
function DealNote({ deal }: Readonly<{ deal: DealReport }>) {
  const { townsfolk, outsiders, minions, demons } = deal.composition
  const signed = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n)} Outsider${Math.abs(n) === 1 ? '' : 's'}`
  return (
    <p className="b-sub text-[14px]" role="status">
      Dealt {townsfolk} Townsfolk, {outsiders} Outsider{outsiders === 1 ? '' : 's'}, {minions} Minion{minions === 1 ? '' : 's'}, {demons} Demon.
      {deal.changes.map(({ role, change }) => (
        <span key={role.id}> <b className="text-gray-100">{role.name}</b>: {signed(change)}.</span>
      ))}
      {deal.travellers > 0 && <> {deal.travellers} Traveller{deal.travellers === 1 ? '' : 's'} left as seated.</>}
      {deal.manual.length > 0 && (
        <> Setup left to you: <b className="text-orange-300">{deal.manual.map((r) => r.name).join(', ')}</b>.</>
      )}
      {deal.unfilled > 0 && (
        <> <b className="text-orange-300">{deal.unfilled} seat{deal.unfilled === 1 ? '' : 's'} without a character</b>: the script is too short.</>
      )}
    </p>
  )
}

function RandomButton({ seats, script, onRandom }: Readonly<{
  /** Players to deal to: Travellers already seated are not counted */
  seats: number
  script: LoadedScript | null
  onRandom: () => void
}>) {
  const canRandom = script !== null && seats >= 5 && seats <= MAX_PLAYERS
  let title = 'Randomly assign roles by team composition'
  if (script === null) title = 'Load a script first'
  else if (seats < 5) title = 'Need at least 5 players'
  else if (seats > MAX_PLAYERS) title = `No more than ${MAX_PLAYERS} players: give the extra ones a Traveller character first`

  return (
    <button onClick={onRandom} disabled={!canRandom} className="b-btn outline" title={title}>
      <Dices size={19} />Deal at random
    </button>
  )
}
