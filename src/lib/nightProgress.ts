import type { NightStep } from '@/types'

/**
 * Where the night stands in `steps`. The list is rebuilt from the grimoire, and a character
 * that changes during the night (Pit-Hag, Kazali choosing its Minions, an Imp passing on)
 * adds, removes and moves steps: the place is kept by step id, not by position.
 *
 * `position` is where that step was: it is used while the id is not known yet, and when the
 * step has left the list, where the step that followed it now stands.
 */
export function resumeIndex(steps: readonly Pick<NightStep, 'id'>[], stepId: string | null, position: number): number {
  const at = stepId === null ? -1 : steps.findIndex((s) => s.id === stepId)
  if (at >= 0) return at
  return Math.max(0, Math.min(position, steps.length - 1))
}
