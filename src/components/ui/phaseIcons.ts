import { Hourglass, MoonStar, Sun, Sunrise, Sunset } from 'lucide-react'
import type { GamePhase } from '@/types'

/** One icon per phase: the header's phase pill and the centre of the clock face */
export const PHASE_ICONS: Record<GamePhase, typeof Sun> = {
  setup: Hourglass, night: MoonStar, dawn: Sunrise, day: Sun, dusk: Sunset,
}
