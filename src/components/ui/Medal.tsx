import { useState } from 'react'
import { Skull } from 'lucide-react'
import { useGameStore } from '@/store/gameStore'
import { iconCandidates, isPaddedIconUrl, PADDED_ICON_ZOOM } from '@/lib/characterIcons'
import type { Alignment, RoleBase } from '@/types'

interface Props {
  role: RoleBase | null
  /** Diameter in px (or any CSS length); omit to inherit --coin from the parent (circle seats) */
  size?: number | string
  alignment?: Alignment
  dead?: boolean
  /** Turned evil (or good) against its team: dashed ring */
  turned?: boolean
  className?: string
}

/** A character as a gem medal: team-coloured rim, the art inside, a skull when dead */
export function Medal({ role, size, alignment, dead = false, turned = false, className = '' }: Readonly<Props>) {
  const iconSource = useGameStore((s) => s.iconSource)
  const iconBaseUrl = useGameStore((s) => s.iconBaseUrl)
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set())

  const url = role ? iconCandidates(role, iconSource, iconBaseUrl, alignment).find((u) => !failed.has(u)) : undefined
  // Official art sits in a wide margin: a medal crops it closer than a list icon does
  const zoom = url && isPaddedIconUrl(url) ? PADDED_ICON_ZOOM * 1.1 : 1
  const team = role?.team ?? 'none'
  const style = size ? ({ '--coin': typeof size === 'number' ? `${size}px` : size } as React.CSSProperties) : undefined
  const classes = ['b-medal', `t-${team}`, dead && 'dead', className].filter(Boolean).join(' ')

  return (
    <span
      className={classes}
      style={{ ...style, ...(turned ? { outline: '2px dashed #ff6b70aa', outlineOffset: 3 } : null) }}
    >
      {url ? (
        <img
          src={url}
          alt=""
          style={zoom !== 1 ? { transform: `scale(${zoom})` } : undefined}
          onError={() => setFailed((f) => new Set(f).add(url))}
        />
      ) : role ? (
        <span className="initials">{role.name.slice(0, 2).toUpperCase()}</span>
      ) : null}
      {dead && (
        <span className="skull">
          <Skull strokeWidth={1.8} />
        </span>
      )}
    </span>
  )
}
