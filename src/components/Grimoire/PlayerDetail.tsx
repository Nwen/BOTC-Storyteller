import { useMemo, useState } from 'react'
import {
  ArrowRight, Eye, Heart, Info, NotebookText, Pencil, Plus, Skull, Star, Trash2, VenetianMask, Vote, X,
} from 'lucide-react'
import { useGameStore } from '@/store/gameStore'
import { useLibraryStore } from '@/store/libraryStore'
import { useInfoStore } from '@/store/infoStore'
import { useUiStore } from '@/store/uiStore'
import { useRoleById, useRolePool } from '@/hooks/useRolePool'
import { resolveRoleText } from '@/lib/roleResolution'
import { naturalAlignment } from '@/lib/alignment'
import { actedFacadeId, facadeRule, hasFacade, shownRoleId } from '@/lib/facadeRoles'
import { getTemplateForCharacter, expandTemplate, compositionToLogText } from '@/lib/infoResolution'
import { CharacterIcon } from '@/components/ui/CharacterIcon'
import { Medal } from '@/components/ui/Medal'
import { HaloGlyph, HornsGlyph } from '@/components/ui/Glyphs'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useTeamLabel } from '@/components/ui/TeamBadge'
import { CharacterPicker } from './CharacterPicker'
import { ReminderPicker } from './ReminderPicker'
import { isTurned, toneFor } from './Seat'
import type { Alignment, DraftAtom, Player } from '@/types'

interface Props {
  player: Player
  onClose: () => void
}

/** The open seat's sheet, docked under the clock face */
export function PlayerDetail({ player, onClose }: Readonly<Props>) {
  const {
    renamePlayer, removePlayer, setPlayerRole, setPlayerAlignment,
    killPlayer, revivePlayer, spendGhostVote, restoreGhostVote,
    addReminderToken, removeReminderToken, setPlayerFacadeRole,
    addLogEntry, players, bluffs, phase,
  } = useGameStore()
  const gameStarted = phase !== 'setup'

  const { editOverrides, locales, activeLocale, customTemplates } = useLibraryStore()
  const openComposer = useInfoStore((s) => s.openComposer)
  const presentDraft = useInfoStore((s) => s.presentDraft)
  const goToPlayerInfo = useUiStore((s) => s.goToPlayerInfo)
  const selectPlayer = useUiStore((s) => s.selectPlayer)
  const role = useRoleById(player.roleId)
  const resolved = role ? resolveRoleText(role, editOverrides, locales, activeLocale) : null
  const rolePool = useRolePool()
  const teamLabel = useTeamLabel(role?.team ?? 'townsfolk')

  // What the player believes they are: the façade for a Drunk, a Marionette or a Lunatic, their real role otherwise
  const perceivedId = shownRoleId(player.roleId, player.facadeRoleId)
  const perceivedRole = useRoleById(perceivedId)
  const perceivedResolved = perceivedRole
    ? resolveRoleText(perceivedRole, editOverrides, locales, activeLocale)
    : null
  // The info sheet follows the façade only when it is lived at night (not the Lunatic's Demon)
  const infoRoleId = actedFacadeId(player.roleId, player.facadeRoleId) ?? player.roleId
  const template = infoRoleId ? getTemplateForCharacter(infoRoleId, customTemplates) : undefined
  const facade = facadeRule(player.roleId)

  const [showPicker, setShowPicker] = useState(false)
  const [showFacadePicker, setShowFacadePicker] = useState(false)
  const [showReminder, setShowReminder] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameValue, setNameValue] = useState(player.name)
  const takenRoleIds = useMemo(
    () => new Set(players.flatMap((p) => (p.roleId ? [p.roleId] : []))),
    [players],
  )

  /** This character's reminders lying on other players (« Poisoned → Lucie ») */
  const placed = useMemo(
    () =>
      player.roleId
        ? players.flatMap((p) =>
            p.id === player.id ? [] : p.reminders.filter((r) => r.roleId === player.roleId).map((r) => ({ token: r, target: p })),
          )
        : [],
    [players, player.id, player.roleId],
  )

  /** Tap the lit side again to go back to « unknown » (follows the character's team) */
  const toggleAlignment = (side: Exclude<Alignment, 'unknown'>) =>
    setPlayerAlignment(player.id, player.alignment === side ? 'unknown' : side)

  /**
   * In a running game a new character leaves the alignment as it was. When the new character is
   * from the other side, say so: some abilities change both, and only the Storyteller knows.
   */
  const [keptSide, setKeptSide] = useState<'good' | 'evil' | null>(null)
  const changeRole = (roleId: string | null) => {
    const before = player.alignment === 'unknown' ? naturalAlignment(role?.team) : player.alignment
    const after = naturalAlignment(rolePool.find((r) => r.id === roleId)?.team)
    setPlayerRole(player.id, roleId)
    setKeptSide(gameStarted && roleId !== player.roleId && before && after && before !== after ? before : null)
  }

  /** Show "YOU ARE <character>" to the player straight away, without the composer */
  const showYouAre = () => {
    if (!perceivedId) {
      setShowFacadePicker(true)
      return
    }
    const draft: DraftAtom[] = [
      { kind: 'statement', key: 'you_are' },
      { kind: 'character', roleId: perceivedId },
    ]
    presentDraft(draft, `For ${player.name}`)
    addLogEntry('info_reveal', `Showed info to ${player.name}: ${compositionToLogText(draft, players, () => perceivedRole?.name ?? perceivedId)}`)
  }

  /** Show the Demon bluffs to the player straight away, without the composer */
  const showBluffs = () => {
    const draft: DraftAtom[] = [
      { kind: 'statement', key: 'demon_bluffs' },
      ...bluffs.map((roleId): DraftAtom => ({ kind: 'character', roleId })),
    ]
    presentDraft(draft, `For ${player.name}`)
    const roleName = (id: string) => rolePool.find((r) => r.id === id)?.name ?? id
    addLogEntry('info_reveal', `Showed info to ${player.name}: ${compositionToLogText(draft, players, roleName)}`)
  }

  const showsBluffs = role?.team === 'demon'

  /** Load this character's info template into the composer and jump to it */
  const prepareInfo = () => {
    if (!template) return
    openComposer({ draft: expandTemplate(template), templateId: template.id })
    goToPlayerInfo()
  }

  const commitName = () => {
    renamePlayer(player.id, nameValue.trim() || player.name)
    setEditingName(false)
  }

  const tone = toneFor(role, player.alignment)
  const turned = isTurned(role, player.alignment)

  return (
    <section className="b-dock max-h-[52%] overflow-auto" aria-label={`Sheet of ${player.name}`}>
      {/* Who */}
      <div className="flex items-start gap-4">
        <button onClick={() => setShowPicker(true)} className="relative shrink-0" aria-label="Change character">
          <Medal role={role} size={68} alignment={player.alignment} dead={!player.isAlive} turned={turned} />
          <span className="b-index">{player.seatIndex + 1}</span>
        </button>
        <div className="min-w-0 grow">
          {editingName ? (
            <input
              autoFocus
              aria-label="Player name"
              value={nameValue}
              onChange={(e) => setNameValue(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitName()
                if (e.key === 'Escape') { setNameValue(player.name); setEditingName(false) }
              }}
              className="w-full max-w-[360px] bg-gray-950 rounded-md px-2 py-1 font-display text-[28px] outline-none border border-yellow-400"
            />
          ) : (
            <button className="group flex items-center gap-2 max-w-full" onClick={() => setEditingName(true)} title="Rename">
              <h2 className="font-display text-[30px] truncate">{player.name}</h2>
              <Pencil size={15} className="text-gray-500 group-hover:text-yellow-400 shrink-0" />
            </button>
          )}
          <button onClick={() => setShowPicker(true)} className="flex items-baseline gap-2 flex-wrap text-left">
            {resolved && role ? (
              <>
                <b className={`text-[17px] tone-${tone}`}>{resolved.displayName}</b>
                <span className="text-[13px] text-gray-400">
                  {teamLabel}{turned ? (player.alignment === 'evil' ? ' · turned evil' : ' · turned good') : ''}
                </span>
              </>
            ) : (
              <span className="b-link !min-h-0 !p-0"><Plus size={16} />Assign a character</span>
            )}
          </button>
          {resolved && (
            <p className="text-[14px] text-gray-300 leading-snug mt-1 line-clamp-2" title={resolved.displayAbility}>
              {resolved.displayAbility}
            </p>
          )}
        </div>
        <button className="b-close -mt-1 -mr-2" onClick={onClose} aria-label="Close the sheet">
          <X size={22} />
        </button>
      </div>

      {/* State and actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="b-seg" role="group" aria-label="Alive or dead">
          <button aria-pressed={player.isAlive} onClick={() => !player.isAlive && revivePlayer(player.id)}>
            <Heart size={17} />Alive
          </button>
          <button aria-pressed={!player.isAlive} onClick={() => player.isAlive && killPlayer(player.id)}>
            <Skull size={17} />Dead
          </button>
        </div>
        <div className="b-seg camp" role="group" aria-label="Alignment">
          <button className="good" aria-pressed={player.alignment === 'good'} aria-label="Good" title="Good" onClick={() => toggleAlignment('good')}>
            <HaloGlyph size={26} />
          </button>
          <button className="evil" aria-pressed={player.alignment === 'evil'} aria-label="Evil" title="Evil" onClick={() => toggleAlignment('evil')}>
            <HornsGlyph size={26} />
          </button>
        </div>
        {!player.isAlive && (
          <button
            className={`b-btn small ${player.ghostVoteAvailable ? 'brass' : 'ghost'}`}
            onClick={() => (player.ghostVoteAvailable ? spendGhostVote(player.id) : restoreGhostVote(player.id))}
            title={player.ghostVoteAvailable ? 'Tap once the vote is used' : 'Tap to give the vote back'}
          >
            <Vote size={17} />{player.ghostVoteAvailable ? 'Ghost vote' : 'Vote used'}
          </button>
        )}
        <span className="grow" />
        <button
          onClick={showYouAre}
          disabled={!player.roleId}
          className="b-btn primary small"
          title={perceivedResolved ? `Show « ${perceivedResolved.displayName} » to ${player.name}` : 'Pick the façade character first'}
        >
          <Eye size={18} />Show role
        </button>
        {/* Not the Lunatic: its made-up bluffs come from the lunatic_info template */}
        {showsBluffs && (
          <button
            onClick={showBluffs}
            disabled={bluffs.length === 0}
            className="b-btn outline small"
            title={bluffs.length > 0 ? 'Show the Demon bluffs' : 'Set the Demon bluffs first'}
          >
            <VenetianMask size={18} />Bluffs
          </button>
        )}
        {template && (
          <button onClick={prepareInfo} className="b-btn outline small" title={`Info sheet: ${template.label}`}>
            <NotebookText size={18} />Info
          </button>
        )}
      </div>

      {keptSide && player.alignment === keptSide && (
        <p className="b-nightnote" role="status">
          <Info size={17} />
          <span>
            Still <b>{keptSide}</b>: a new character does not change the alignment.
            If the ability says it does, set it with the buttons above.
          </span>
        </p>
      )}

      {/* Façade: what a Drunk or a Marionette believes they are */}
      {hasFacade(player.roleId) && (
        <div className="flex items-center gap-3 flex-wrap">
          <span className="b-eyebrow">Thinks they are</span>
          <button onClick={() => setShowFacadePicker(true)} className="b-chip static !cursor-pointer !border-dashed">
            {perceivedResolved && perceivedRole ? (
              <><CharacterIcon role={perceivedRole} size={26} /><span>{perceivedResolved.displayName}</span></>
            ) : (
              <span>Pick the façade character…</span>
            )}
          </button>
        </div>
      )}

      {/* Reminders */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="b-eyebrow mr-1">Reminders</span>
        {player.reminders.map((token) => {
          const sourceRole = token.roleId !== '_custom' ? rolePool.find((r) => r.id === token.roleId) : undefined
          const evil = sourceRole?.team === 'minion' || sourceRole?.team === 'demon'
          return (
            <button
              key={token.id}
              onClick={() => removeReminderToken(player.id, token.id)}
              className={`b-chip ${evil ? 'evil' : ''} !pl-1.5`}
              title="Tap to remove"
            >
              {sourceRole ? <CharacterIcon role={sourceRole} size={28} /> : <Star size={18} className="mx-1" />}
              <span>{token.label}</span>
              <X size={15} className="x" />
            </button>
          )
        })}
        {placed.map(({ token, target }) => (
          <button
            key={token.id}
            onClick={() => selectPlayer(target.id)}
            className="b-chip static !cursor-pointer"
            title={`Open ${target.name}'s sheet`}
          >
            <span>{token.label}</span>
            <ArrowRight size={17} className="shrink-0 text-yellow-400" />
            <span>{target.name}</span>
          </button>
        ))}
        <button onClick={() => setShowReminder(true)} className="b-chip add">
          <Plus size={16} /><span>Reminder</span>
        </button>
        <span className="grow" />
        <button onClick={() => setConfirmRemove(true)} className="b-link !text-orange-400 !text-[14px]">
          <Trash2 size={16} />Remove seat
        </button>
      </div>

      <CharacterPicker
        open={showPicker}
        onClose={() => setShowPicker(false)}
        onSelect={(id) => changeRole(id || null)}
        currentRoleId={player.roleId}
      />
      <CharacterPicker
        open={showFacadePicker}
        onClose={() => setShowFacadePicker(false)}
        onSelect={(id) => setPlayerFacadeRole(player.id, id || null)}
        currentRoleId={player.facadeRoleId ?? null}
        takenRoleIds={facade?.notInPlay ? takenRoleIds : undefined}
        preferredTeams={facade?.teams}
        title={`${player.name} thinks they are…`}
      />
      <ReminderPicker
        open={showReminder}
        onClose={() => setShowReminder(false)}
        onSelect={(roleId, label) =>
          addReminderToken(player.id, { roleId, label, custom: roleId === '_custom' })
        }
      />
      <ConfirmDialog
        open={confirmRemove}
        title={`Remove ${player.name}?`}
        message="The seat, its character and its reminders leave the game."
        confirmLabel="Remove"
        danger
        onConfirm={() => { removePlayer(player.id); setConfirmRemove(false); onClose() }}
        onCancel={() => setConfirmRemove(false)}
      />
    </section>
  )
}
