import { describe, it, expect } from 'vitest'
import { alignmentAfterRoleChange, naturalAlignment } from './alignment'

describe('naturalAlignment', () => {
  it('is good for Townsfolk and Outsiders, evil for Minions and Demons', () => {
    expect(naturalAlignment('townsfolk')).toBe('good')
    expect(naturalAlignment('outsider')).toBe('good')
    expect(naturalAlignment('minion')).toBe('evil')
    expect(naturalAlignment('demon')).toBe('evil')
  })

  it('is not set by the character for a Traveller, a Fabled, or an empty seat', () => {
    expect(naturalAlignment('traveler')).toBeNull()
    expect(naturalAlignment('fabled')).toBeNull()
    expect(naturalAlignment(undefined)).toBeNull()
  })
})

describe('alignmentAfterRoleChange', () => {
  describe('once the game runs', () => {
    it('writes down what the old character implied: a Townsfolk made the Demon is a good Demon', () => {
      expect(alignmentAfterRoleChange('unknown', 'townsfolk', true)).toBe('good')
      expect(alignmentAfterRoleChange('unknown', 'minion', true)).toBe('evil')
    })

    it('keeps an alignment the Storyteller had set', () => {
      expect(alignmentAfterRoleChange('evil', 'townsfolk', true)).toBe('evil')
      expect(alignmentAfterRoleChange('good', 'demon', true)).toBe('good')
    })

    it('has nothing to write down for a seat without a character, or a Traveller left undecided', () => {
      expect(alignmentAfterRoleChange('unknown', undefined, true)).toBe('unknown')
      expect(alignmentAfterRoleChange('unknown', 'traveler', true)).toBe('unknown')
    })
  })

  describe('while characters are handed out', () => {
    it('follows the new character', () => {
      expect(alignmentAfterRoleChange('unknown', 'townsfolk', false)).toBe('unknown')
      // What a deal writes: it only said what the character implied
      expect(alignmentAfterRoleChange('good', 'townsfolk', false)).toBe('unknown')
      expect(alignmentAfterRoleChange('evil', 'demon', false)).toBe('unknown')
    })

    it('keeps a deliberate choice: an evil Townsfolk, an evil Traveller', () => {
      expect(alignmentAfterRoleChange('evil', 'townsfolk', false)).toBe('evil')
      expect(alignmentAfterRoleChange('evil', 'traveler', false)).toBe('evil')
    })
  })
})
