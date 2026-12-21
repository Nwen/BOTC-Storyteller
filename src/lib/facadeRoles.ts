import type { Team } from '@/types'

/** What a façade is picked from: the teams it belongs to, and whether it is a character nobody holds */
interface FacadeRule {
  teams: Team[]
  notInPlay: boolean
}

/**
 * Characters whose player believes they are someone else. The grimoire keeps the
 * believed ("façade") character on the player separately from their real role, so
 * that a "YOU ARE …" reveal follows the façade.
 */
const FACADE_RULES: Record<string, FacadeRule> = {
  // A Townsfolk that is not in play
  drunk: { teams: ['townsfolk'], notInPlay: true },
  // A good character that is not in play
  marionette: { teams: ['townsfolk', 'outsider'], notInPlay: true },
  // A Demon, as a rule the one in play
  lunatic: { teams: ['demon'], notInPlay: false },
}

export const FACADE_ROLE_IDS = new Set(Object.keys(FACADE_RULES))

/**
 * Façades lived at night too: a Drunk or a Marionette wakes when the character they
 * believe they are wakes, and gets its info sheet. Not the Lunatic, who has a night
 * step of its own (before the Demon) and its own sheet of made-up bluffs.
 */
const ACTS_AS_FACADE = new Set(['drunk', 'marionette'])

export function hasFacade(roleId: string | null | undefined): boolean {
  return !!roleId && FACADE_ROLE_IDS.has(roleId)
}

/** The teams and the in-play rule for this character's façade, if it has one */
export function facadeRule(roleId: string | null | undefined): FacadeRule | undefined {
  return roleId ? FACADE_RULES[roleId] : undefined
}

/** The character this player should be shown as — the façade when there is one. */
export function shownRoleId(
  roleId: string | null | undefined,
  facadeRoleId: string | null | undefined,
): string | null {
  if (hasFacade(roleId)) return facadeRoleId ?? null
  return roleId ?? null
}

/** The character whose night step and info sheet this player takes on top of their own, if any */
export function actedFacadeId(
  roleId: string | null | undefined,
  facadeRoleId: string | null | undefined,
): string | null {
  return roleId && ACTS_AS_FACADE.has(roleId) ? facadeRoleId ?? null : null
}
