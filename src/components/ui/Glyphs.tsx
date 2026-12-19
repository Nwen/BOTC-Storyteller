/** Drawings that Lucide does not have, in its stroke style (24×24, round caps) */

interface GlyphProps {
  size?: number
  className?: string
}

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

/** Good: a head with a halo */
export function HaloGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={className} {...stroke}>
      <ellipse cx="12" cy="4.4" rx="6.6" ry="2.3" />
      <circle cx="12" cy="15" r="6.2" />
    </svg>
  )
}

/** Evil: a head with horns */
export function HornsGlyph({ size = 24, className }: GlyphProps) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={className} {...stroke}>
      <circle cx="12" cy="15" r="6.2" />
      <path d="M7.9 10.4 5 2.8l5.6 5.9M16.1 10.4 19 2.8l-5.6 5.9" />
    </svg>
  )
}

/** The bat crest of the « Grimoire du beffroi » */
export function BatCrest({ className = 'bat' }: { className?: string }) {
  return (
    <svg className={className} aria-hidden="true" viewBox="0 0 120 86">
      <g stroke="#dcbc82" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path fill="#651a31" d="M56 31Q39 9 2 10Q19 22 14 42Q29 36 33 55Q48 48 60 79Q72 48 87 55Q91 36 106 42Q101 22 118 10Q81 9 64 31L68 16L60 23L52 16Z" />
        <path fill="none" d="M5 11Q43 18 54 46Q31 22 14 42M115 11Q77 18 66 46Q89 22 106 42M33 55Q36 39 48 42M87 55Q84 39 72 42" />
        <path fill="#171520" d="M60 25L75 42L60 72L45 42Z" />
        <path fill="#cf3e58" d="M60 31L68 43L60 59L52 43Z" />
      </g>
      <path fill="#ffe5ae" d="M60 2L62 8L68 10L62 12L60 18L58 12L52 10L58 8Z" />
    </svg>
  )
}
