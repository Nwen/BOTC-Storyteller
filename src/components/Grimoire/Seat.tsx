import type { CSSProperties, HTMLAttributes, ReactNode, Ref } from 'react'
import { Axe, Star, Vote } from 'lucide-react'
import { useRoleById } from '@/hooks/useRolePool'
import { useLibraryStore } from '@/store/libraryStore'
import { resolveRoleText } from '@/lib/roleResolution'
import { CharacterIcon } from '@/components/ui/CharacterIcon'
import { Medal } from '@/components/ui/Medal'
import type { Player, ReminderToken, RoleBase, Team } from '@/types'

const EVIL_TEAMS = new Set<Team>(['minion', 'demon'])

/** Colour of a character as seen in the grimoire: its team, unless the player changed sides */
export function toneFor(role: RoleBase | null, alignment: Player['alignment']): string {
  if (!role) return 'none'
  const naturallyEvil = EVIL_TEAMS.has(role.team)
  if (alignment === 'evil' && !naturallyEvil && role.team !== 'traveler') return 'minion'
  if (alignment === 'good' && naturallyEvil) return 'townsfolk'
  return role.team
}

/** True when the player is on the other side than their character's team */
export function isTurned(role: RoleBase | null, alignment: Player['alignment']): boolean {
  if (!role || alignment === 'unknown' || role.team === 'traveler') return false
  return EVIL_TEAMS.has(role.team) !== (alignment === 'evil')
}

/** Position of seat i of n on the ring, clockwise from the top (percent of the ring box) */
export function seatPosition(i: number, n: number): CSSProperties {
  const angle = -Math.PI / 2 + (2 * Math.PI * i) / n
  return { left: `${50 + 50 * Math.cos(angle)}%`, top: `${50 + 50 * Math.sin(angle)}%` }
}

/** Axe on the seat of the player on the block */
export function BlockMark() {
  return <span className="b-blockmark" title="On the block"><Axe size={15} /></span>
}

/** The clock face the seats sit on */
export function ClockRing({ n, children }: Readonly<{ n: number; children: ReactNode }>) {
  return (
    <div className="b-ring">
      <div className="b-clockring"><div className="ticks" /></div>
      {[0, 90, 180, 270].map((deg) => {
        const a = (deg - 90) * (Math.PI / 180)
        return <i key={deg} className="b-spark" style={{ left: `${50 + 45 * Math.cos(a)}%`, top: `${50 + 45 * Math.sin(a)}%` }} />
      })}
      {n > 0 && children}
    </div>
  )
}

interface SeatProps {
  player: Player
  index: number
  count: number
  /** Extra state classes: sel, over, awake, nominee, picked… */
  className?: string
  /** Second line under the name; defaults to the character's name */
  label?: ReactNode
  labelClassName?: string
  /** Hide the character art (e.g. the table may glance at the screen) */
  hideRole?: boolean
  showReminders?: boolean
  /** Drawn over the medal: pick numbers, vote badges… */
  overlay?: ReactNode
  onClick?: () => void
  ariaLabel?: string
  rootRef?: Ref<HTMLDivElement>
  rootProps?: HTMLAttributes<HTMLDivElement>
  style?: CSSProperties
}

/** A player on the clock face: medal, seat number, ghost vote, reminders, name and character */
export function Seat({
  player, index, count, className = '', label, labelClassName, hideRole = false, showReminders = true,
  overlay, onClick, ariaLabel, rootRef, rootProps, style,
}: Readonly<SeatProps>) {
  const role = useRoleById(player.roleId)
  const { editOverrides, locales, activeLocale } = useLibraryStore()
  const resolved = role ? resolveRoleText(role, editOverrides, locales, activeLocale) : null
  const tone = toneFor(role, player.alignment)
  const reminders = showReminders ? player.reminders : []
  const extra = reminders.length > 3 ? reminders.length - 2 : 0
  const shown = extra ? reminders.slice(0, 2) : reminders

  return (
    <div
      ref={rootRef}
      className={`b-seat ${className}`}
      style={{ ...seatPosition(index, count), ...style }}
      {...rootProps}
    >
      <button
        type="button"
        className="b-coin"
        onClick={(e) => { e.stopPropagation(); onClick?.() }}
        aria-label={ariaLabel ?? `${player.name}${resolved && !hideRole ? `, ${resolved.displayName}` : ''}${player.isAlive ? '' : ', dead'}`}
      >
        <Medal
          role={hideRole ? null : role}
          alignment={player.alignment}
          dead={!player.isAlive}
          turned={!hideRole && isTurned(role, player.alignment)}
        />
        <span className="b-index">{player.seatIndex + 1}</span>
        {!player.isAlive && player.ghostVoteAvailable && (
          <span className="b-ghost" title="Ghost vote available"><Vote size={13} strokeWidth={2.4} /></span>
        )}
        {shown.length > 0 && !hideRole && (
          <span className="b-badges">
            {shown.map((token) => <ReminderBadge key={token.id} token={token} />)}
            {extra > 0 && <span className="b-badge">+{extra}</span>}
          </span>
        )}
        {overlay}
      </button>
      <span className="name">{player.name}</span>
      {label !== undefined ? (
        label && <span className={`job ${labelClassName ?? ''}`}>{label}</span>
      ) : (
        !hideRole && resolved && <span className={`job tone-${tone}`}>{resolved.displayName}</span>
      )}
    </div>
  )
}

function ReminderBadge({ token }: Readonly<{ token: ReminderToken }>) {
  const role = useRoleById(token.roleId === '_custom' ? null : token.roleId)
  return (
    <span className="b-badge" title={token.label}>
      {role ? <CharacterIcon role={role} size={24} /> : <Star size={13} />}
    </span>
  )
}
