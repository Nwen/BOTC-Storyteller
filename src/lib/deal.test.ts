import { describe, it, expect } from 'vitest'
import { dealRoles, OUTSIDER_CHANGES } from './deal'
import { ROLE_MAP } from './scriptImport'
import type { RoleBase } from '@/types'

const roles = (...ids: string[]): RoleBase[] => ids.map((id) => {
  const role = ROLE_MAP.get(id)
  if (!role) throw new Error(`unknown character ${id}`)
  return role
})

const TOWNSFOLK = ['washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller', 'undertaker', 'monk', 'ravenkeeper', 'virgin', 'slayer', 'soldier', 'mayor']
const OUTSIDERS = ['butler', 'drunk', 'recluse', 'saint']
const TROUBLE_BREWING = roles(...TOWNSFOLK, ...OUTSIDERS, 'poisoner', 'spy', 'scarletwoman', 'baron', 'imp')

/** A reproducible random source */
function seeded(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

const teams = (dealt: RoleBase[]) => ({
  townsfolk: dealt.filter((r) => r.team === 'townsfolk').length,
  outsiders: dealt.filter((r) => r.team === 'outsider').length,
  minions: dealt.filter((r) => r.team === 'minion').length,
  demons: dealt.filter((r) => r.team === 'demon').length,
})

describe('dealRoles', () => {
  it('deals one character per seat, each once, for every table from 5 to 15', () => {
    for (let seats = 5; seats <= 15; seats++) {
      const deal = dealRoles(TROUBLE_BREWING, seats, seeded(seats))!
      expect(deal.roles).toHaveLength(seats)
      expect(new Set(deal.roles.map((r) => r.id)).size).toBe(seats)
      expect(teams(deal.roles)).toEqual(deal.composition)
    }
  })

  it('has no deal below 5 nor above 15', () => {
    expect(dealRoles(TROUBLE_BREWING, 4)).toBeNull()
    expect(dealRoles(TROUBLE_BREWING, 16)).toBeNull()
  })

  it('adds two Outsiders whenever the Baron is dealt, and only then', () => {
    let withBaron = 0
    for (let seed = 1; seed <= 300; seed++) {
      const deal = dealRoles(TROUBLE_BREWING, 10, seeded(seed))!
      const baron = deal.roles.some((r) => r.id === 'baron')
      if (baron) withBaron++
      expect(deal.composition).toEqual(baron
        ? { townsfolk: 5, outsiders: 2, minions: 2, demons: 1 }
        : { townsfolk: 7, outsiders: 0, minions: 2, demons: 1 })
      expect(deal.changes.map((c) => [c.role.id, c.change])).toEqual(baron ? [['baron', 2]] : [])
    }
    expect(withBaron).toBeGreaterThan(50)
  })

  it('applies the Demon changes: Fang Gu one more, Vigormortis one fewer', () => {
    const good = roles(...TOWNSFOLK, ...OUTSIDERS, 'poisoner')
    expect(dealRoles([...good, ...roles('fanggu')], 8, seeded(1))!.composition.outsiders).toBe(2)
    expect(dealRoles([...good, ...roles('vigormortis')], 8, seeded(1))!.composition.outsiders).toBe(0)
    // Nothing to take away: no negative number of Outsiders
    expect(dealRoles([...good, ...roles('vigormortis')], 7, seeded(1))!.composition).toMatchObject({ townsfolk: 5, outsiders: 0 })
  })

  it('draws one of the changes a Godfather allows', () => {
    const script = [...roles(...TOWNSFOLK, ...OUTSIDERS, 'godfather', 'imp')]
    const seen = new Set<number>()
    for (let seed = 1; seed <= 60; seed++) seen.add(dealRoles(script, 8, seeded(seed))!.composition.outsiders)
    expect([...seen].sort()).toEqual([0, 2])
  })

  it('keeps a good character whose own ability changed the count', () => {
    const script = roles('balloonist', ...TOWNSFOLK.slice(0, 6), ...OUTSIDERS, 'poisoner', 'imp')
    for (let seed = 1; seed <= 200; seed++) {
      const deal = dealRoles(script, 7, seeded(seed))!
      const change = deal.changes.find((c) => c.role.id === 'balloonist')
      expect(deal.roles).toHaveLength(7)
      expect(deal.composition.outsiders).toBe(change?.change ?? 0)
      if (change) expect(deal.roles.map((r) => r.id)).toContain('balloonist')
    }
  })

  it('stops at the Outsiders the script has', () => {
    const script = roles(...TOWNSFOLK, 'butler', 'baron', 'imp')
    const deal = dealRoles(script, 7, seeded(3))!
    expect(deal.composition).toEqual({ townsfolk: 4, outsiders: 1, minions: 1, demons: 1 })
  })

  it('leaves the other setup abilities to the Storyteller, and says which', () => {
    const script = roles(...TOWNSFOLK, 'drunk', 'marionette', 'imp')
    const deal = dealRoles(script, 8, seeded(5))!
    expect(deal.manual.map((r) => r.id).sort()).toEqual(['drunk', 'marionette'])
    expect(deal.changes).toEqual([])
  })

  it('only knows characters that exist', () => {
    for (const id of Object.keys(OUTSIDER_CHANGES)) expect(ROLE_MAP.get(id)?.setup).toBe(true)
  })

  it('deals what it can when the script is too short', () => {
    const deal = dealRoles(roles('washerwoman', 'chef', 'poisoner', 'imp'), 7, seeded(1))!
    expect(deal.roles).toHaveLength(4)
  })
})
