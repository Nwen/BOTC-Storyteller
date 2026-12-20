import { useMemo, useState } from 'react'
import { ArrowRight, Axe, Check, Gavel, Hand, Sun, Undo2, Users, X } from 'lucide-react'
import { useGameStore } from '@/store/gameStore'
import { useUiStore } from '@/store/uiStore'
import {
  type Block, canNominate, countYesVotes, eligibleVoters, executionThreshold, onTheBlock, voteOutcome, votesFor,
} from '@/lib/voteLogic'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { BlockMark, ClockRing, Seat } from '@/components/Grimoire/Seat'
import type { Nomination, Player, VoteChoice } from '@/types'

/** Voters in voting order: clockwise from the seat after the nominee, ending with the nominee */
function votingOrder(players: Player[], nominee: Player | undefined): Player[] {
  const eligible = new Set(eligibleVoters(players).map((p) => p.id))
  const start = nominee ? players.indexOf(nominee) + 1 : 0
  return players.map((_, k) => players[(start + k) % players.length]!).filter((p) => eligible.has(p.id))
}

export function DayPhase() {
  const { players, nominations, phase, addNomination, recordVote, closeVote, executeNominee } = useGameStore()
  const rolesHidden = useUiStore((s) => s.rolesHidden)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [nominatorId, setNominatorId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmExecute, setConfirmExecute] = useState(false)

  const canVote = phase === 'day' || phase === 'dusk'
  const threshold = executionThreshold(players)
  const living = players.filter((p) => p.isAlive).length
  const executedToday = nominations.find((n) => n.executed)
  const executedPlayer = executedToday ? players.find((p) => p.id === executedToday.nomineeId) : undefined
  const block = onTheBlock(nominations, players)
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? '?'
  const onBlock = canVote && !executedToday && block.nomination ? players.find((p) => p.id === block.nomination!.nomineeId) : undefined

  const active = nominations.find((n) => n.id === activeId && !n.isResolved) ?? null
  const nominee = active ? players.find((p) => p.id === active.nomineeId) : undefined
  const nominator = active ? players.find((p) => p.id === active.nominatorId) : undefined
  const order = useMemo(() => (active ? votingOrder(players, nominee) : []), [active, players, nominee])
  const choiceOf = (id: string): VoteChoice => (active?.votes[id] as VoteChoice | undefined) ?? null
  const current = order.find((p) => choiceOf(p.id) === null) ?? null
  const yes = active ? countYesVotes(active, players) : 0

  /** Clockwise angle of the hand, unwrapped past the nominee so it never swings back */
  const handDeg = (() => {
    if (!active || !current || !nominee) return null
    const n = players.length
    const from = players.indexOf(nominee)
    let at = players.indexOf(current)
    if (at <= from) at += n
    return -90 + (360 * at) / n
  })()

  const tapSeat = (p: Player) => {
    setError(null)
    if (active) {
      if (!order.includes(p)) return setError(`${p.name} has no vote left.`)
      const now = choiceOf(p.id)
      recordVote(active.id, p.id, now === null ? 'yes' : now === 'yes' ? 'no' : null)
      return
    }
    if (!canVote) return setError('Nominations open during the day.')
    if (executedToday) return setError('There was an execution today: the day can end.')
    if (!nominatorId) {
      if (!p.isAlive) return setError('Dead players cannot nominate.')
      if (nominations.some((n) => n.nominatorId === p.id)) return setError(`${p.name} has already nominated today.`)
      setNominatorId(p.id)
      return
    }
    if (p.id === nominatorId) { setNominatorId(null); return }
    const check = canNominate(nominatorId, p.id, nominations)
    if (!check.allowed) return setError(check.reason ?? 'Cannot nominate.')
    addNomination(nominatorId, p.id)
    const all = useGameStore.getState().nominations
    const added = all[all.length - 1]
    setNominatorId(null)
    if (added) setActiveId(added.id)
  }

  const vote = (choice: 'yes' | 'no') => {
    if (active && current) recordVote(active.id, current.id, choice)
  }

  /** Back: clear the last vote given, in voting order */
  const undo = () => {
    if (!active) return
    const last = [...order].reverse().find((p) => choiceOf(p.id) !== null)
    if (last) recordVote(active.id, last.id, null)
  }

  /** Votes not given count as no */
  const close = () => {
    if (!active) return
    closeVote(active.id)
    setActiveId(null)
  }

  const execute = () => {
    if (block.nomination) executeNominee(block.nomination.id)
    setConfirmExecute(false)
  }

  if (players.length === 0) {
    return (
      <div className="h-full grid place-items-center text-center text-gray-400">
        <div className="flex flex-col items-center gap-3">
          <Sun size={52} strokeWidth={1.3} className="text-yellow-400" />
          <p className="font-display text-[30px] text-gray-100">No players yet</p>
          <p>Seat the players in the Grimoire first.</p>
        </div>
      </div>
    )
  }

  const pendingNominator = players.find((p) => p.id === nominatorId)
  const outcome = active ? voteOutcome(yes, threshold, block) : null
  const up = handDeg !== null && Math.sin((handDeg * Math.PI) / 180) > 0.2

  return (
    <div className="b-split h-full flex flex-col overflow-hidden">
      <div className={`b-arena flex-1 min-h-0 min-w-0 ${players.length >= 13 ? 'crowd' : ''}`}>
        <div className="b-corner right flex flex-col items-end">
          <span className="b-stats"><Users size={18} /><span><b>{living}</b>/{players.length} alive</span></span>
          <span className="b-stats"><Gavel size={18} /><span><b>{threshold}</b> to execute</span></span>
        </div>

        <ClockRing n={players.length}>
          {handDeg !== null && (
            <>
              <i className="b-hand" style={{ '--deg': `${handDeg}deg` } as React.CSSProperties} />
              <i className="b-pivot" />
            </>
          )}
          {players.map((p, i) => {
            const choice = choiceOf(p.id)
            const voter = order.includes(p)
            const blocked = p.id === onBlock?.id
            let cls = blocked ? 'on-block' : ''
            let label: React.ReactNode
            let labelCls = ''
            if (active) {
              if (p.id === active.nomineeId) cls = 'nominee'
              else if (p.id === active.nominatorId) cls = 'nominator'
              if (current?.id === p.id) cls += ' turn'
              if (!voter) { label = 'No vote'; labelCls = 'vtag-muted' }
              else if (choice === 'yes') { label = 'Hand up'; labelCls = 'vtag-yes' }
              else if (choice === 'no') { label = 'No'; labelCls = 'vtag-no' }
              else if (current?.id === p.id) { label = 'To vote'; labelCls = 'vtag-now' }
              else if (!p.isAlive) { label = 'Ghost vote'; labelCls = 'vtag-muted' }
              else label = null
              if (p.id === active.nomineeId && choice === null) { label = 'Nominee'; labelCls = 'vtag-nom' }
            } else {
              if (p.id === nominatorId) cls = 'nominator'
              const wasNominated = nominations.some((n) => n.nomineeId === p.id)
              const hasNominated = nominations.some((n) => n.nominatorId === p.id)
              if (blocked) { label = 'On the block'; labelCls = 'vtag-block' }
              else if (wasNominated) { label = 'Nominated'; labelCls = 'vtag-nom' }
              else if (hasNominated) { label = 'Has nominated'; labelCls = 'vtag-muted' }
            }
            return (
              <Seat
                key={p.id}
                player={p}
                index={i}
                count={players.length}
                className={cls}
                label={label}
                labelClassName={labelCls}
                showReminders={false}
                hideRole={rolesHidden}
                onClick={() => tapSeat(p)}
                overlay={
                  <>
                    {active && choice && (
                      <span className={`b-vbadge ${choice}`}>{choice === 'yes' ? <Hand size={16} /> : <X size={16} />}</span>
                    )}
                    {blocked && <BlockMark />}
                  </>
                }
              />
            )
          })}
        </ClockRing>

        <div className={`b-hub day ${up ? 'up' : ''}`}>
          {active && nominee ? (
            <>
              <span className="b-eyebrow">Vote on {nominee.name}</span>
              <small>
                {current ? <><b className="text-gray-50">{current.name}</b> votes</> : 'Everyone has voted'}
              </small>
            </>
          ) : executedPlayer ? (
            <>
              <span className="b-eyebrow">Execution done</span>
              <small>The day can end: move on to dusk with the phase button.</small>
            </>
          ) : onBlock ? (
            <>
              <span className="b-eyebrow !text-[#ff8f96]"><Axe size={15} />On the block</span>
              <small>
                <b className="text-gray-50">{onBlock.name}</b>, {block.votes} votes: executed at the end of the day,
                unless someone gets more.
              </small>
            </>
          ) : (
            <>
              <span className="b-eyebrow">{canVote && block.tied.length > 0 ? `Tie at ${block.votes}: nobody on the block` : 'Nominations'}</span>
              <small>
                {!canVote ? 'Nominations open during the day.'
                  : pendingNominator ? <>Who does <b className="text-gray-50">{pendingNominator.name}</b> nominate?</>
                  : 'Tap who nominates, then who is nominated.'}
              </small>
            </>
          )}
        </div>
      </div>

      <section className="b-dock">
        {error && <p className="text-orange-400 text-[14.5px]" role="alert">{error}</p>}

        {active && nominee && nominator ? (
          <>
            <div className="b-votegrid grid grid-cols-2 gap-4 max-[620px]:grid-cols-1">
              <div className="b-vcount">
                <span className="b-eyebrow">{nominator.name} <ArrowRight size={15} /> {nominee.name}</span>
                <div className="b-vcnum"><span>{yes}</span><small>of {threshold} needed</small></div>
                <div className="b-bars" aria-hidden="true">
                  {Array.from({ length: Math.max(threshold, yes) }, (_, k) => <i key={k} className={k < yes ? 'on' : ''} />)}
                </div>
                {outcome && <OutcomeLine outcome={outcome} threshold={threshold} block={block} nameOf={nameOf} />}
              </div>
              <div className="flex flex-col gap-2.5">
                <span className="b-eyebrow">{current ? `${current.name}${current.isAlive ? '' : ' (ghost vote)'}` : 'All votes in'}</span>
                <div className="b-seg big" role="group" aria-label="Vote">
                  <button onClick={() => vote('yes')} disabled={!current}><Hand size={20} />Hand up</button>
                  <button onClick={() => vote('no')} disabled={!current}><X size={20} />No</button>
                </div>
                <div className="flex gap-2">
                  <button className="b-btn ghost small" onClick={undo}><Undo2 size={17} />Back</button>
                  <button className="b-btn ghost small" onClick={() => setActiveId(null)}>Leave the vote open</button>
                </div>
              </div>
            </div>
            <button
              className={`b-btn ${current ? '' : 'primary'} wide`}
              onClick={close}
              title={current ? 'Players who have not voted count as no' : undefined}
            >
              <Check size={19} />{current ? 'Close the vote now' : 'Close the vote'}
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="b-eyebrow mr-1">Today</span>
              {nominations.length === 0 && <span className="b-sub text-[14.5px]">No nomination yet.</span>}
              {nominations.map((nom) => (
                <NominationChip key={nom.id} nomination={nom} players={players} block={block} onOpen={() => { setError(null); setActiveId(nom.id) }} />
              ))}
              {pendingNominator && (
                <button className="b-btn ghost small ml-auto" onClick={() => setNominatorId(null)}>
                  <X size={16} />Cancel
                </button>
              )}
            </div>
            {executedPlayer ? (
              <p className="b-sub text-[14.5px]">
                Executed: <b className="text-gray-50">{executedPlayer.name}</b>. Only one execution per day.
              </p>
            ) : onBlock ? (
              <div className="b-blockrow">
                <Axe size={20} className="shrink-0" />
                <span className="grow">On the block: <b>{onBlock.name}</b> · {block.votes} votes</span>
                <button className="b-btn primary small" onClick={() => setConfirmExecute(true)}>
                  <Gavel size={18} />Execute {onBlock.name}
                </button>
              </div>
            ) : block.tied.length > 0 ? (
              <p className="b-sub text-[14.5px]">
                Tie at {block.votes} votes ({block.tied.map((n) => nameOf(n.nomineeId)).join(', ')}): nobody is on the block.
              </p>
            ) : null}
          </>
        )}
      </section>

      <ConfirmDialog
        open={confirmExecute}
        title={`Execute ${onBlock?.name ?? ''}?`}
        message={`${onBlock?.name ?? ''} is on the block with ${block.votes} votes. They die, and the day can end.`}
        confirmLabel="Execute"
        danger
        onConfirm={execute}
        onCancel={() => setConfirmExecute(false)}
      />
    </div>
  )
}

/** What the vote under way does to the block */
function OutcomeLine({ outcome, threshold, block, nameOf }: Readonly<{
  outcome: ReturnType<typeof voteOutcome>; threshold: number; block: Block; nameOf: (id: string) => string
}>) {
  const holder = block.nomination ? nameOf(block.nomination.nomineeId) : null
  const text = {
    below: `Below the threshold of ${threshold}`,
    short: holder ? `${holder} stays on the block (${block.votes})` : `Needs more than ${block.votes} to break the tie`,
    tie: holder ? `Tie with ${holder}: nobody on the block` : `Tie at ${block.votes}: still nobody on the block`,
    block: holder ? `Takes ${holder}'s place on the block` : 'Goes on the block',
  }[outcome]
  return (
    <small className={`text-[13.5px] flex items-center gap-1.5 ${outcome === 'block' ? 'text-[#ff8f96] font-semibold' : 'b-sub'}`}>
      {outcome === 'block' && <Axe size={14} />}{text}
    </small>
  )
}

function NominationChip({ nomination, players, block, onOpen }: Readonly<{
  nomination: Nomination; players: Player[]; block: Block; onOpen: () => void
}>) {
  const by = players.find((p) => p.id === nomination.nominatorId)
  const on = players.find((p) => p.id === nomination.nomineeId)
  const yes = votesFor(nomination, players)
  const onBlock = block.nomination?.id === nomination.id
  const status = !nomination.isResolved ? 'vote open'
    : nomination.executed ? 'executed'
    : onBlock ? 'on the block'
    : block.tied.includes(nomination) ? 'tie'
    : yes >= (nomination.threshold ?? executionThreshold(players)) ? 'off the block'
    : 'not enough'
  return (
    <button
      className={`b-chip ${nomination.executed || onBlock ? 'evil' : 'static'} ${nomination.isResolved ? '' : '!cursor-pointer !border-yellow-600'}`}
      onClick={nomination.isResolved ? undefined : onOpen}
      disabled={nomination.isResolved}
      title={nomination.isResolved ? undefined : 'Resume this vote'}
    >
      <span>{by?.name ?? '?'}</span>
      <ArrowRight size={16} className="shrink-0 text-yellow-400" />
      <span>{on?.name ?? '?'}</span>
      <small>· {yes} · {status}</small>
    </button>
  )
}
