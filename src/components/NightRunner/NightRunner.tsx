import { useMemo, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowRight, Check, Eye, MoonStar, NotebookText, RotateCcw, Skull, Sun, Sunrise, Sunset, UserRound, Users, Flame,
  VenetianMask,
} from 'lucide-react'
import { useGameStore } from '@/store/gameStore'
import { useLibraryStore } from '@/store/libraryStore'
import { useInfoStore } from '@/store/infoStore'
import { useUiStore } from '@/store/uiStore'
import { useNightStore } from '@/store/nightStore'
import { buildNightOrder } from '@/lib/nightOrder'
import { resumeIndex } from '@/lib/nightProgress'
import { awaitingExecution } from '@/lib/voteLogic'
import { resolveRoleText } from '@/lib/roleResolution'
import { phaseLabel } from '@/lib/phaseLabel'
import { getTemplateForCharacter, getTemplateById, expandTemplateForGame } from '@/lib/infoResolution'
import { useRolePool, useDemonPlayerId, useMinionPlayerIds } from '@/hooks/useRolePool'
import { Medal } from '@/components/ui/Medal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ClockRing, Seat } from '@/components/Grimoire/Seat'
import type { NightActor, NightStep, RoleBase } from '@/types'

/** Info templates backing the non-character night steps */
const SPECIAL_TEMPLATES: Record<string, string[]> = {
  minioninfo: ['minion_info'],
  demoninfo: ['demon_minions', 'demon_info'],
}

/** What to do on the steps that come without a reminder text */
const SPECIAL_HINTS: Record<string, string> = {
  dusk: 'Ask everyone to close their eyes. Check the Fabled and the Travellers that act at dusk.',
  dawn: 'Wake everyone up, then announce who died during the night.',
}

const SPECIAL_ICONS: Record<string, typeof Sun> = {
  dusk: Sunset, dawn: Sunrise, minioninfo: Users, demoninfo: Flame,
}

function StepCoin({ step, role, size }: Readonly<{ step: NightStep; role: RoleBase | undefined; size: number }>) {
  if (step.type === 'role' && role) return <Medal role={role} size={size} />
  const Icon = SPECIAL_ICONS[step.id] ?? MoonStar
  return (
    <span className="b-phasecoin" style={{ '--coin': `${size}px` } as React.CSSProperties}>
      <Icon size={Math.round(size * 0.46)} />
    </span>
  )
}

/** A step whose every holder is dead: nobody wakes, unless the ability says otherwise */
const isAsleep = (step: NightStep) => !!step.actors?.length && step.actors.every((a) => a.dead)

/** « Lucie, Marc » with the dead struck through and the real character of those who only believe */
function ActorNames({ actors }: Readonly<{ actors: NightActor[] }>) {
  return (
    <>
      {actors.map((a, i) => (
        <span key={a.playerId}>
          {i > 0 && ', '}
          {a.dead ? <s>{a.name}</s> : a.name}
          {a.realRole && ` · ${a.realRole}`}
        </span>
      ))}
    </>
  )
}

/** « Lucie and Marc », names in bold */
function NameList({ actors }: Readonly<{ actors: NightActor[] }>) {
  return (
    <>
      {actors.map((a, i) => (
        <span key={a.playerId}>
          {i > 0 && (i === actors.length - 1 ? ' and ' : ', ')}
          <b>{a.name}</b>
        </span>
      ))}
    </>
  )
}

export function NightRunner() {
  const { script, players, day, phase, nominations, bluffs, storytellerRoles, startNight, startDawn, startDay } = useGameStore()
  const { editOverrides, locales, activeLocale, customTemplates } = useLibraryStore()
  const openComposer = useInfoStore((s) => s.openComposer)
  const goToPlayerInfo = useUiStore((s) => s.goToPlayerInfo)
  const openPlayer = useUiStore((s) => s.openPlayer)
  const rolePool = useRolePool()
  const demonPlayerId = useDemonPlayerId()
  const minionPlayerIds = useMinionPlayerIds()

  const {
    forDay, nightType, includeAll, currentStepId, currentStep: savedPosition, checked,
    setIncludeAll, setCurrentStep, setChecked, restart, resetForDay,
  } = useNightStore()

  // Progress survives leaving the view; only a new day starts a fresh night
  useEffect(() => {
    if (forDay !== day) resetForDay(day)
  }, [day, forDay, resetForDay])

  const resolvedPool = useMemo(
    () => rolePool.map((r) => {
      const res = resolveRoleText(r, editOverrides, locales, activeLocale)
      return {
        ...r,
        name: res.displayName,
        firstNightReminder: res.displayFirstNightReminder,
        otherNightReminder: res.displayOtherNightReminder,
      }
    }),
    [rolePool, editOverrides, locales, activeLocale],
  )

  const steps: NightStep[] = useMemo(
    () => (script ? buildNightOrder(nightType, script, players, resolvedPool, includeAll, storytellerRoles) : []),
    [nightType, script, players, resolvedPool, includeAll, storytellerRoles],
  )

  const total = steps.length
  // By step id: a character that changes in the middle of the night moves the steps around
  const currentStep = resumeIndex(steps, currentStepId, savedPosition)
  const step = steps[currentStep]

  // Keep what is saved in line with the list: the id of the step once known, and where it stands now.
  // Not for a night about to be started afresh: this would write yesterday's place over the new one.
  useEffect(() => {
    if (forDay !== day || !step) return
    if (step.id !== currentStepId || currentStep !== savedPosition) setCurrentStep(step.id, currentStep)
  }, [forDay, day, step, currentStep, currentStepId, savedPosition, setCurrentStep])
  const role = step?.type === 'role' ? resolvedPool.find((r) => r.id === step.id) : undefined

  // Keep the current step in view in the strip
  const stripRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    stripRef.current?.querySelector('.now')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [currentStep, nightType])

  /** Someone is on the block and the day is about to end without an execution */
  const leftOnBlock = phase === 'day' ? awaitingExecution(nominations, players) : undefined
  const [confirmNight, setConfirmNight] = useState(false)

  /** Toggle the full script without losing the place: the steps done are kept by id */
  const toggleFullScript = (on: boolean) => {
    if (!script) return
    const next = buildNightOrder(nightType, script, players, resolvedPool, on, storytellerRoles)
    const indexOf = (id: string) => next.findIndex((s) => s.id === id)
    // The current step, or if it is hidden now, the next one still listed
    let current = next.length - 1
    for (let i = currentStep; i < steps.length; i++) {
      const j = indexOf(steps[i]!.id)
      if (j >= 0) { current = j; break }
    }
    setIncludeAll(on)
    setCurrentStep(next[current]?.id ?? null, current)
  }

  // The Marionette believes it is good: it sleeps through Minion info, and the other Minions do not learn it
  const marionette = players.find((p) => p.roleId === 'marionette')
  const wokenMinionIds = useMemo(
    () => minionPlayerIds.filter((id) => id !== marionette?.id),
    [minionPlayerIds, marionette],
  )

  /** Who is awake for this step, to light them up on the mini grimoire */
  const awakeIds = useMemo(() => {
    if (!step) return new Set<string>()
    if (step.id === 'minioninfo' || step.wakes === 'minions') return new Set(wokenMinionIds)
    if (step.id === 'demoninfo' || step.wakes === 'demon') return new Set(demonPlayerId ? [demonPlayerId] : [])
    // A note to the Storyteller: the app cannot tell who is woken, if anyone
    if (step.wakes === 'none') return new Set<string>()
    // The dead stay asleep: their seat is not lit
    return new Set((step.actors ?? []).filter((a) => !a.dead).map((a) => a.playerId))
  }, [step, wokenMinionIds, demonPlayerId])

  /**
   * Who the step is about without being woken: the Demon for the Minions, the Minions for the Demon,
   * and the character's own player when the step wakes someone else, or nobody
   */
  const pointedIds = useMemo(() => {
    if (step?.id === 'minioninfo') return new Set(demonPlayerId ? [demonPlayerId] : [])
    if (step?.id === 'demoninfo') return new Set(minionPlayerIds)
    if (step?.wakes) return new Set((step.actors ?? []).filter((a) => !a.dead).map((a) => a.playerId))
    return new Set<string>()
  }, [step, minionPlayerIds, demonPlayerId])

  const onNext = () => {
    if (!step) return
    setChecked((prev) => new Set(prev).add(step.id))
    const nextStep = steps[currentStep + 1]
    if (step.id === 'dusk') {
      // Enters the night phase; the day counter goes up when coming from a
      // previous day (not on the very first night), which calls for the
      // other-nights list. Start it here, past its own Dusk step: left to
      // the effect above, it would reset to Dusk and a second "Night"
      // would move the game on to dawn.
      startNight()
      const newDay = useGameStore.getState().day
      if (newDay !== day) {
        resetForDay(newDay)
        setChecked(new Set(['dusk']))
        setCurrentStep(null, 1)
        return
      }
    } else if (nextStep?.id === 'dawn') {
      startDawn()
    } else if (step.id === 'dawn') {
      // Through the phase cycle, not a bare phase change: the new day starts without yesterday's nominations
      startDay()
    }
    if (nextStep) setCurrentStep(nextStep.id, currentStep + 1)
    else restart()
  }

  /** « Night falls » with someone left on the block asks first */
  const onNextAsked = () => {
    if (step?.id === 'dusk' && leftOnBlock) setConfirmNight(true)
    else onNext()
  }

  if (!script) {
    return (
      <div className="h-full grid place-items-center text-center text-gray-400">
        <div className="flex flex-col items-center gap-3">
          <MoonStar size={52} strokeWidth={1.3} className="text-yellow-400" />
          <p className="font-display text-[30px] text-gray-100">No script loaded</p>
          <p>Pick a script in the Script tab to get the night order.</p>
        </div>
      </div>
    )
  }

  const templates = step
    ? (step.type === 'role'
        ? [getTemplateForCharacter(step.id, customTemplates)]
        : (SPECIAL_TEMPLATES[step.id] ?? []).map((id) => getTemplateById(id, customTemplates))
      ).filter((t) => t !== undefined)
    : []

  const actors = step?.actors ?? []
  const living = actors.filter((a) => !a.dead)
  const dead = actors.filter((a) => a.dead)
  const believers = living.filter((a) => a.realRole)
  // Sheets within reach: whoever is awake, and the dead holders too (to bring one back, to check a reminder)
  const concerned = players.filter((p) => awakeIds.has(p.id) || actors.some((a) => a.playerId === p.id))
  // Woken without holding the step's character: the evil team for Minion info and Demon info,
  // the Demon or the Minions for a step that leaves its own player asleep
  const wokenOthers: NightActor[] = step?.type === 'special' || step?.wakes
    ? players.filter((p) => awakeIds.has(p.id)).map((p) => ({ playerId: p.id, name: p.name, dead: !p.isAlive }))
    : []

  return (
    <div className="b-night h-full grid grid-rows-[auto_minmax(0,1fr)_auto_auto]">
      {/* Steps */}
      <div className="b-strip" ref={stripRef} aria-label={`${phaseLabel("night", day)}: steps`}>
        {steps.map((s, i) => {
          const r = s.type === 'role' ? resolvedPool.find((x) => x.id === s.id) : undefined
          return (
            <button
              key={s.id + String(i)}
              onClick={() => setCurrentStep(s.id, i)}
              className={`${i === currentStep ? 'now' : ''} ${checked.has(s.id) ? 'checked' : ''} ${isAsleep(s) ? 'asleep' : ''}`}
              aria-current={i === currentStep ? 'step' : undefined}
            >
              <StepCoin step={s} role={r} size={30} />
              <b>{s.label}</b>
              <small>{s.actors?.length ? <ActorNames actors={s.actors} /> : s.type === 'special' ? 'Storyteller' : 'Not in play'}</small>
              {isAsleep(s) && <span className="shroud" title="Dead"><Skull size={13} /></span>}
              {checked.has(s.id) && <span className="tick"><Check size={12} strokeWidth={3} /></span>}
            </button>
          )
        })}
      </div>

      {/* Current step */}
      {step ? (
        <section className="b-step">
          <span className="b-eyebrow">Step {currentStep + 1} of {total}</span>
          <div className="b-sthead">
            <StepCoin step={step} role={role} size={76} />
            <div className="min-w-0">
              <h2 className={step.type === 'special' ? 'text-yellow-400' : ''}>{step.label}</h2>
              {step.wakes && living.length > 0 ? (
                <p>
                  {wokenOthers.length > 0 && <>Awake: <NameList actors={wokenOthers} />. </>}
                  <NameList actors={living} /> {living.length === 1 ? 'stays' : 'stay'} asleep.
                </p>
              ) : living.length > 0 || wokenOthers.length > 0 ? (
                <p>Awake: <NameList actors={living.length > 0 ? living : wokenOthers} /></p>
              ) : step.type === 'role' && actors.length === 0 ? (
                <p>Nobody holds this character: pretend to wake someone, or skip.</p>
              ) : null}
            </div>
          </div>

          {dead.length > 0 && (
            <p className="b-nightnote">
              <Skull size={18} />
              <span>
                <NameList actors={dead} /> {dead.length === 1 ? 'is' : 'are'} dead:{' '}
                {step.wakes
                  ? 'read the step all the same, some abilities act once their player has died.'
                  : 'no waking, unless this ability still works when dead.'}
              </span>
            </p>
          )}
          {believers.map((a) => (
            <p key={a.playerId} className="b-nightnote">
              <VenetianMask size={18} />
              <span>
                <b>{a.name}</b> is the {a.realRole} and only believes they are the {step.label}: run the step as
                usual. The ability does nothing, and what you tell them can be false.
              </span>
            </p>
          ))}

          {(step.reminder || SPECIAL_HINTS[step.id]) && (
            <p className="b-instruction">{step.reminder || SPECIAL_HINTS[step.id]}</p>
          )}

          {step.id === 'minioninfo' && (
            <div className="b-box evil">
              <span className="b-eyebrow">Minion info</span>
              Wake the Minions together: they see each other. Point to the Demon, who stays asleep, and
              show {'«\u00a0This is the Demon\u00a0»'}.
              {marionette && (
                <> Leave <b>{marionette.name}</b> asleep: the Marionette believes it is good, and the other Minions do
                  not learn who it is.</>
              )}
            </div>
          )}
          {step.id === 'demoninfo' && (
            <div className="b-box evil">
              <span className="b-eyebrow">Demon info</span>
              Wake the Demon. Point to the Minions, who stay asleep, and show {'«\u00a0These are your Minions\u00a0»'},
              then show 3 good characters that are not in play as bluffs.
              {marionette && (
                <> Then point to <b>{marionette.name}</b> and show the Marionette token.</>
              )}
            </div>
          )}

          {(templates.length > 0 || concerned.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {templates.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => {
                    openComposer({
                      draft: expandTemplateForGame(tpl, { bluffs, demonPlayerId, minionPlayerIds, players }),
                      templateId: tpl.id,
                    })
                    goToPlayerInfo()
                  }}
                  className="b-btn outline small"
                >
                  {templates.length > 1 ? <NotebookText size={17} /> : <Eye size={17} />}
                  {templates.length > 1 ? tpl.label : 'Show info'}
                </button>
              ))}
              {concerned.map((p) => (
                <button key={p.id} className="b-btn ghost small" onClick={() => openPlayer(p.id)} title="Open this player's sheet in the grimoire">
                  <UserRound size={17} />{p.name}
                </button>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="b-step"><p className="b-sub">No step tonight.</p></section>
      )}

      {/* Mini grimoire */}
      <div className="b-mini">
        <div className="b-arena mini b-mini-ring !h-auto rounded-xl" aria-label="Grimoire">
          <ClockRing n={players.length}>
            {players.map((p, i) => (
              <Seat
                key={p.id}
                player={p}
                index={i}
                count={players.length}
                className={awakeIds.has(p.id) ? 'awake' : pointedIds.has(p.id) ? 'pointed' : ''}
                label={null}
                showReminders={false}
                onClick={() => openPlayer(p.id)}
              />
            ))}
          </ClockRing>
        </div>
        <div className="flex flex-col gap-3 min-w-0">
          <ul className="b-legend !border-t-0 !pt-1">
            <li><i className="lg awake" />Awake for this step</li>
            {pointedIds.size > 0 && <li><i className="lg pointed" />{step?.wakes ? 'Stays asleep' : 'Pointed at, asleep'}</li>}
            <li><i className="lg dead" />Dead</li>
            <li className="text-gray-400 text-[13px]">Tap a seat to open its sheet.</li>
          </ul>
          <button
            type="button"
            role="switch"
            aria-checked={includeAll}
            onClick={() => toggleFullScript(!includeAll)}
            className="flex items-center gap-3 text-left text-[14.5px]"
          >
            <span className="b-lever !ml-0 scale-90 origin-left"><span /></span>
            Every script character
          </button>
          <button className="b-link self-start" onClick={restart}><RotateCcw size={16} />Start the night over</button>
        </div>
      </div>

      {/* Back / next */}
      <nav className="b-navbar" aria-label="Night steps">
        <button className="b-btn ghost" onClick={() => setCurrentStep(steps[currentStep - 1]?.id ?? null, currentStep - 1)} disabled={currentStep === 0}>
          <ArrowLeft size={19} />Back
        </button>
        {step && <NextStepButton step={step} nextStepId={steps[currentStep + 1]?.id} onNext={onNextAsked} />}
      </nav>

      <ConfirmDialog
        open={confirmNight}
        title="Night falls without an execution?"
        message={`${leftOnBlock?.name ?? 'Someone'} is on the block and has not been executed. Execute them from the Day tab first, or let the night fall: nobody is executed today.`}
        confirmLabel="Night falls"
        onConfirm={() => { setConfirmNight(false); onNext() }}
        onCancel={() => setConfirmNight(false)}
      />
    </div>
  )
}

function NextStepButton({
  step, nextStepId, onNext,
}: Readonly<{
  step: NightStep
  nextStepId: string | undefined
  onNext: () => void
}>) {
  if (step.id === 'dusk') {
    return <button onClick={onNext} className="b-btn primary grow"><MoonStar size={19} />Night falls</button>
  }
  if (nextStepId === 'dawn') {
    return <button onClick={onNext} className="b-btn primary grow"><Sunrise size={19} />Dawn</button>
  }
  if (step.id === 'dawn') {
    return <button onClick={onNext} className="b-btn brass grow"><Sun size={19} />Start the day</button>
  }
  return (
    <button onClick={onNext} className="b-btn next grow">
      Next: done<ArrowRight size={19} />
    </button>
  )
}
