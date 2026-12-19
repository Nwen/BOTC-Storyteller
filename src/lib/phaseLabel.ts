import type { GamePhase } from '@/types'

const NAMES: Record<GamePhase, string> = {
  setup: 'Setup',
  night: 'Night',
  dawn: 'Dawn',
  day: 'Day',
  dusk: 'Dusk',
}

/**
 * The game's `day` counter starts at 0 and only goes up when a night begins
 * after a dusk, so it is 0 for the whole first night and first day. Players
 * count from 1: Night 1, Day 1, Dusk 1, Night 2…
 */
export function phaseLabel(phase: GamePhase, day: number): string {
  return phase === 'setup' ? NAMES.setup : `${NAMES[phase]} ${day + 1}`
}
