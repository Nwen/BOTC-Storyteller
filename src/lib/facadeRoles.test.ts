import { describe, it, expect } from 'vitest'
import { actedFacadeId, facadeRule, hasFacade, shownRoleId } from './facadeRoles'
import { ROLE_MAP } from './scriptImport'

describe('façade roles', () => {
  it('are all in roles.json', () => {
    for (const id of ['drunk', 'marionette', 'lunatic']) {
      expect(hasFacade(id)).toBe(true)
      expect(ROLE_MAP.has(id)).toBe(true)
    }
    expect(hasFacade('imp')).toBe(false)
    expect(hasFacade(null)).toBe(false)
  })

  it('show the believed character, never the real one', () => {
    expect(shownRoleId('drunk', 'washerwoman')).toBe('washerwoman')
    expect(shownRoleId('lunatic', 'imp')).toBe('imp')
    // Not picked yet: nothing to show, rather than « YOU ARE Lunatic »
    expect(shownRoleId('lunatic', null)).toBeNull()
    expect(shownRoleId('marionette', undefined)).toBeNull()
    expect(shownRoleId('imp', null)).toBe('imp')
  })

  it('are lived at night by the Drunk and the Marionette, not by the Lunatic', () => {
    expect(actedFacadeId('drunk', 'empath')).toBe('empath')
    expect(actedFacadeId('marionette', 'monk')).toBe('monk')
    expect(actedFacadeId('lunatic', 'imp')).toBeNull()
    expect(actedFacadeId('empath', null)).toBeNull()
  })

  it('say what the façade is picked from', () => {
    expect(facadeRule('drunk')).toEqual({ teams: ['townsfolk'], notInPlay: true })
    expect(facadeRule('marionette')).toEqual({ teams: ['townsfolk', 'outsider'], notInPlay: true })
    expect(facadeRule('lunatic')).toEqual({ teams: ['demon'], notInPlay: false })
    expect(facadeRule('imp')).toBeUndefined()
  })
})
