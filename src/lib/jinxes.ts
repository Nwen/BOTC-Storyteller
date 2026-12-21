import type { RoleBase } from '@/types'
import { ROLE_MAP } from './scriptImport'

/** Two characters whose abilities need a ruling when both are on the script */
export interface Jinx {
  /** In the order of the list they were looked up in */
  a: RoleBase
  b: RoleBase
  reason: string
}

/**
 * What a character declares: the official jinxes of its id, and its own (homebrew, or a
 * script that words one differently). A pair is declared on one of its two characters only.
 */
function declared(role: RoleBase): Record<string, string> {
  return { ...ROLE_MAP.get(role.id)?.jinxes, ...role.jinxes }
}

/** Every jinx between two characters of the list, each pair once, in list order */
export function jinxesAmong(roles: RoleBase[]): Jinx[] {
  const index = new Map<string, number>()
  roles.forEach((r, i) => { if (!index.has(r.id)) index.set(r.id, i) })

  const found = new Map<string, Jinx & { order: [number, number] }>()
  for (const role of roles) {
    const i = index.get(role.id)!
    for (const [otherId, reason] of Object.entries(declared(role))) {
      const j = index.get(otherId)
      if (j === undefined || j === i) continue
      const order: [number, number] = i < j ? [i, j] : [j, i]
      const key = order.join('|')
      if (!found.has(key)) found.set(key, { a: roles[order[0]]!, b: roles[order[1]]!, reason, order })
    }
  }
  return [...found.values()]
    .sort((x, y) => x.order[0] - y.order[0] || x.order[1] - y.order[1])
    .map(({ a, b, reason }) => ({ a, b, reason }))
}

/** Whether both characters of a jinx are held by a player right now */
export function isJinxInPlay(jinx: Jinx, heldIds: ReadonlySet<string>): boolean {
  return heldIds.has(jinx.a.id) && heldIds.has(jinx.b.id)
}
