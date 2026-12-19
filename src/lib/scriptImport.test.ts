import { describe, it, expect } from 'vitest'
import { BASE_SCRIPTS, ROLE_MAP, importScriptJson } from './scriptImport'

// Official base scripts, team by team, as printed by The Pandemonium Institute.
const OFFICIAL: Record<string, { edition: string; townsfolk: string[]; outsider: string[]; minion: string[]; demon: string[] }> = {
  tb: {
    edition: 'tb',
    townsfolk: [
      'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'fortuneteller',
      'undertaker', 'monk', 'ravenkeeper', 'virgin', 'slayer', 'soldier', 'mayor',
    ],
    outsider: ['butler', 'drunk', 'recluse', 'saint'],
    minion: ['poisoner', 'spy', 'scarletwoman', 'baron'],
    demon: ['imp'],
  },
  sv: {
    edition: 'snv',
    townsfolk: [
      'clockmaker', 'dreamer', 'snakecharmer', 'mathematician', 'flowergirl', 'towncrier',
      'oracle', 'savant', 'seamstress', 'philosopher', 'artist', 'juggler', 'sage',
    ],
    outsider: ['mutant', 'sweetheart', 'barber', 'klutz'],
    minion: ['eviltwin', 'witch', 'cerenovus', 'pithag'],
    demon: ['fanggu', 'vigormortis', 'nodashii', 'vortox'],
  },
  bmr: {
    edition: 'bmr',
    townsfolk: [
      'grandmother', 'sailor', 'chambermaid', 'exorcist', 'innkeeper', 'gambler', 'gossip',
      'courtier', 'professor', 'minstrel', 'tealady', 'pacifist', 'fool',
    ],
    outsider: ['tinker', 'moonchild', 'goon', 'lunatic'],
    minion: ['godfather', 'devilsadvocate', 'assassin', 'mastermind'],
    demon: ['zombuul', 'pukka', 'shabaloth', 'po'],
  },
}

const ids = (key: string) => BASE_SCRIPTS[key]!.roles.map((r) => r.id)

describe('BASE_SCRIPTS', () => {
  it('lists the Town Crier on Sects & Violets', () => {
    expect(ids('sv')).toContain('towncrier')
  })

  it('offers exactly the three base scripts', () => {
    expect(Object.keys(BASE_SCRIPTS).sort()).toEqual(['bmr', 'sv', 'tb'])
  })

  describe.each(Object.entries(OFFICIAL))('%s', (key, official) => {
    it('has the official composition', () => {
      const roles = BASE_SCRIPTS[key]!.roles
      const count = (team: string) => roles.filter((r) => r.team === team).length
      expect({
        townsfolk: count('townsfolk'),
        outsider: count('outsider'),
        minion: count('minion'),
        demon: count('demon'),
        total: roles.length,
      }).toEqual({
        townsfolk: 13,
        outsider: 4,
        minion: 4,
        demon: official.demon.length,
        total: 21 + official.demon.length,
      })
    })

    it('lists the official characters, team by team', () => {
      expect(ids(key)).toEqual([
        ...official.townsfolk, ...official.outsider, ...official.minion, ...official.demon,
      ])
    })

    it('only holds characters of its own edition, without duplicates', () => {
      const roles = BASE_SCRIPTS[key]!.roles
      expect(roles.every((r) => r.edition === official.edition)).toBe(true)
      expect(new Set(ids(key)).size).toBe(roles.length)
    })

    it('resolves every character id through the database and a JSON import', () => {
      for (const id of ids(key)) expect(ROLE_MAP.has(id), id).toBe(true)
      const { script, warnings } = importScriptJson(ids(key))
      expect(warnings).toEqual([])
      expect(script.roles.map((r) => r.id)).toEqual(ids(key))
    })
  })
})
