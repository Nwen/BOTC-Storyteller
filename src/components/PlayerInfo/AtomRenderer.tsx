import { useLibraryStore } from '@/store/libraryStore'
import { useGameStore } from '@/store/gameStore'
import { useResolvedRoles } from '@/hooks/useRoleResolution'
import { useRolePool } from '@/hooks/useRolePool'
import { resolveStatement, resolveYesNo } from '@/lib/infoResolution'
import { TEAM_LABELS } from '@/components/ui/TeamBadge'
import { Medal } from '@/components/ui/Medal'
import { genericTeamIconUrl } from '@/lib/characterIcons'
import type { DraftAtom, Team } from '@/types'

const TONES: Record<string, string> = {
  good: 'tone-good',
  evil: 'tone-evil',
  townsfolk: 'tone-townsfolk',
  outsider: 'tone-outsider',
  minion: 'tone-minion',
  demon: 'tone-demon',
  traveler: 'tone-traveler',
  fabled: 'tone-fabled',
  loric: 'tone-loric',
}

/** 'grouped': full-screen, but sharing the screen with other characters (e.g. bluffs) or a list of names */
type Size = 'preview' | 'full' | 'grouped'

/** Medal diameters; the full-screen card is a size container (cqh / cqw) */
const COIN: Record<Size, number | string> = {
  preview: 56,
  full: 'clamp(120px, min(44cqh, 62cqw), 420px)',
  grouped: 'clamp(90px, min(24cqh, 34cqw), 250px)',
}

/**
 * Statements illustrated with a team's generic icon. Generic on purpose: Minions
 * learn who the Demon is, not which Demon it is.
 */
const STATEMENT_TEAM_ICONS: Record<string, Team> = { the_demon_is: 'demon', these_are_your_minions: 'minion' }

interface Props {
  atom: DraftAtom
  size?: Size
  /** Character atoms: show the ability text under the name (« you are » presentations) */
  showAbility?: boolean
}

export function AtomRenderer({ atom, size = 'full', showAbility = false }: Readonly<Props>) {
  switch (atom.kind) {
    case 'statement': return <StatementAtom atom={atom} size={size} />
    case 'player':    return <PlayerAtom atom={atom} size={size} />
    case 'character': return <CharacterAtom atom={atom} size={size} showAbility={showAbility} />
    case 'team':      return <TeamAtom atom={atom} size={size} />
    case 'yesno':     return <YesNoAtom atom={atom} size={size} />
    case 'number':    return <NumberAtom atom={atom} size={size} />
    case 'free_text': return <FreeTextAtom atom={atom} size={size} />
  }
}

function Placeholder({ text, size }: Readonly<{ text: string; size: Size }>) {
  return (
    <div className={`italic text-gray-500 text-center ${size === 'preview' ? 'text-sm' : 'text-[clamp(22px,4cqw,34px)]'}`}>
      {text}
    </div>
  )
}

function StatementAtom({ atom, size }: Readonly<{ atom: Extract<DraftAtom, { kind: 'statement' }>; size: Size }>) {
  const { locales, activeLocale, customStatements } = useLibraryStore()
  const sm = size === 'preview'
  const text = resolveStatement(atom.key, locales, activeLocale, customStatements)
  const iconTeam = STATEMENT_TEAM_ICONS[atom.key]
  const statement = (
    <div
      className={`font-display text-yellow-400 uppercase text-center text-balance ${
        sm ? 'text-base tracking-wider' : 'text-[clamp(34px,min(8cqw,9cqh),76px)] tracking-[.06em]'
      }`}
    >
      {text}
    </div>
  )
  if (!iconTeam) return statement
  return (
    <div className="flex flex-col items-center gap-[3cqh]">
      <Medal
        role={{ id: iconTeam, name: text, team: iconTeam, image: genericTeamIconUrl(iconTeam) }}
        size={COIN[size]}
      />
      {statement}
    </div>
  )
}

function PlayerAtom({ atom, size }: Readonly<{ atom: Extract<DraftAtom, { kind: 'player' }>; size: Size }>) {
  const { players } = useGameStore()
  const sm = size === 'preview'
  const player = atom.playerId ? players.find((p) => p.id === atom.playerId) : null
  if (!player) return <Placeholder text="[Player]" size={size} />
  const textSize = sm ? 'text-xl' : size === 'grouped' ? 'text-[clamp(34px,min(10cqw,8.5cqh),84px)] leading-tight' : 'text-[clamp(52px,min(13cqw,14cqh),120px)]'
  return (
    <div className={`font-display font-bold text-center text-gray-50 ${textSize}`}>
      {player.name}
      <sup className="text-yellow-400 font-semibold ml-[0.15em] text-[0.4em]">{player.seatIndex + 1}</sup>
    </div>
  )
}

function CharacterAtom({
  atom,
  size,
  showAbility,
}: Readonly<{ atom: Extract<DraftAtom, { kind: 'character' }>; size: Size; showAbility: boolean }>) {
  const allRoles = useResolvedRoles(useRolePool())
  const sm = size === 'preview'
  const role = atom.roleId ? allRoles.find((r) => r.id === atom.roleId) : null
  if (!role) return <Placeholder text="[Character]" size={size} />
  const ability = showAbility && !sm ? role.displayAbility : ''
  const nameSize = sm
    ? 'text-base'
    : size === 'grouped'
      ? 'text-[clamp(26px,min(5.4cqw,6cqh),48px)]'
      : ability
        ? 'text-[clamp(38px,min(9cqw,9cqh),84px)]'
        : 'text-[clamp(44px,min(11cqw,11cqh),100px)]'
  return (
    <div className={`flex flex-col items-center ${sm ? 'gap-2' : 'gap-[2.4cqh]'}`}>
      <Medal role={role} size={ability ? 'clamp(110px, min(34cqh, 52cqw), 340px)' : COIN[size]} />
      <span className={`font-display font-bold text-center text-gray-50 text-balance ${nameSize}`}>
        {role.displayName}
      </span>
      {ability && (
        <p className="max-w-[32ch] text-center text-gray-200 leading-[1.45] text-[clamp(18px,min(3.6cqw,3.6cqh),32px)] text-pretty">
          {ability}
        </p>
      )}
    </div>
  )
}

function TeamAtom({ atom, size }: Readonly<{ atom: Extract<DraftAtom, { kind: 'team' }>; size: Size }>) {
  const { locales, activeLocale } = useLibraryStore()
  const sm = size === 'preview'
  if (!atom.value) return <Placeholder text="[Team]" size={size} />
  const teamNames = locales[activeLocale]?.teams
  const label = (teamNames?.[atom.value] ?? TEAM_LABELS[atom.value as Team] ?? atom.value).toUpperCase()
  const iconTeam: Team = atom.value === 'good' ? 'townsfolk' : atom.value === 'evil' ? 'demon' : atom.value
  return (
    <div className="flex flex-col items-center gap-[2.4cqh]">
      <Medal
        role={{ id: atom.value, name: label, team: iconTeam, image: genericTeamIconUrl(atom.value) }}
        size={sm ? 56 : COIN.full}
      />
      <div
        className={`font-display font-bold uppercase text-center leading-none tracking-[.04em] ${TONES[atom.value] ?? ''} ${
          sm ? 'text-xl' : 'text-[clamp(52px,min(13cqw,13cqh),120px)]'
        }`}
      >
        {label}
      </div>
    </div>
  )
}

function YesNoAtom({ atom, size }: Readonly<{ atom: Extract<DraftAtom, { kind: 'yesno' }>; size: Size }>) {
  const { locales, activeLocale } = useLibraryStore()
  const sm = size === 'preview'
  const text = resolveYesNo(atom.value, locales, activeLocale)
  return (
    <div
      className={`font-display font-bold text-center leading-none ${atom.value ? 'text-[#a6d9c4]' : 'text-orange-400'} ${
        sm ? 'text-3xl' : 'text-[clamp(110px,min(30cqw,40cqh),300px)]'
      }`}
    >
      {text}
    </div>
  )
}

function NumberAtom({ atom, size }: Readonly<{ atom: Extract<DraftAtom, { kind: 'number' }>; size: Size }>) {
  const sm = size === 'preview'
  return (
    <div
      className={`font-display font-bold text-yellow-400 text-center leading-none ${
        sm ? 'text-4xl' : 'text-[clamp(140px,min(42cqw,56cqh),420px)]'
      }`}
    >
      {atom.value}
    </div>
  )
}

function FreeTextAtom({ atom, size }: Readonly<{ atom: Extract<DraftAtom, { kind: 'free_text' }>; size: Size }>) {
  const sm = size === 'preview'
  return (
    <div
      className={`font-display font-semibold text-gray-50 text-center leading-snug text-balance ${
        sm ? 'text-base' : 'text-[clamp(36px,min(8cqw,9cqh),76px)]'
      }`}
    >
      {atom.text || <span className="italic text-gray-500">[Free text]</span>}
    </div>
  )
}
