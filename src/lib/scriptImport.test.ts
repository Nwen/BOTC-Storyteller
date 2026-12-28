import { describe, it, expect } from 'vitest'
import type { LoadedScript } from '@/types'
import { BASE_SCRIPTS, ROLE_MAP, importScriptJson, refreshScript } from './scriptImport'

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

describe('ids as script files write them', () => {
  const idsOf = (raw: unknown[]) => importScriptJson(raw).script.roles.map((r) => r.id)

  it('reads an official id whatever its case and separators', () => {
    const { script, warnings } = importScriptJson([
      'fortune_teller', { id: 'pit-hag' }, 'Scarlet Woman', 'scarlet_woman_', 'imp', "lil'monsta",
    ])
    expect(warnings).toEqual([])
    expect(script.roles.map((r) => r.id)).toEqual(['fortuneteller', 'pithag', 'scarletwoman', 'scarletwoman', 'imp', 'lilmonsta'])
    // The database's own character, not a homebrew copy
    expect(script.roles[0]).toBe(ROLE_MAP.get('fortuneteller'))
  })

  it('still reads an id that was renamed', () => {
    expect(idsOf(['mephit', 'Mephit'])).toEqual(['mezepheles', 'mezepheles'])
  })

  it('keeps warning about an id that matches nothing', () => {
    const { script, warnings } = importScriptJson(['fortune_teler'])
    expect(script.roles).toEqual([])
    expect(warnings).toEqual(['Unknown character id: "fortune_teler"'])
  })

  it('leaves a homebrew id as it is written', () => {
    const [role] = importScriptJson([{ id: 'bell_ringer-two', name: 'Bell Ringer', team: 'townsfolk', ability: 'Homebrew.' }]).script.roles
    expect(role).toMatchObject({ id: 'bell_ringer-two', custom: true })
  })

  it('reads a rewritten official character under its official id', () => {
    const [role] = importScriptJson([{ id: 'fortune_teller', name: 'Seer', ability: 'Rewritten.' }]).script.roles
    expect(role).toMatchObject({ id: 'fortuneteller', name: 'Seer', team: 'townsfolk', custom: false })
  })

  it('reads the night order and the jinxes the same way', () => {
    const { script } = importScriptJson([
      { id: '_meta', name: 'Old file', firstNight: ['dusk', 'minioninfo', 'fortune_teller', 'dawn'], otherNight: ['dusk', 'pit-hag', 'dawn'] },
      'fortune_teller',
      { id: 'bell_ringer', name: 'Bell Ringer', team: 'townsfolk', ability: 'Homebrew.', jinxes: [{ id: 'pit-hag', reason: 'Not together.' }] },
    ])
    expect(script.meta.name).toBe('Old file')
    expect(script.metaFirstNight).toEqual(['dusk', 'minioninfo', 'fortuneteller', 'dawn'])
    expect(script.metaOtherNight).toEqual(['dusk', 'pithag', 'dawn'])
    expect(script.roles[1]?.jinxes).toEqual({ pithag: 'Not together.' })
  })
})

describe('team of a script entry', () => {
  const teamOf = (entry: Record<string, unknown>) => importScriptJson([entry]).script.roles[0]?.team

  it('reads the official schema\'s « traveller » as the app\'s « traveler »', () => {
    expect(teamOf({ id: 'ferryman', name: 'Ferryman', team: 'traveller', ability: 'Homebrew.' })).toBe('traveler')
    // Also for an entry that rewrites an official character
    expect(teamOf({ id: 'thief', name: 'Thief', team: 'traveller', ability: 'Rewritten.' })).toBe('traveler')
  })

  it('reads a team whatever its case', () => {
    expect(teamOf({ id: 'ferryman', name: 'Ferryman', team: 'Townsfolk', ability: 'Homebrew.' })).toBe('townsfolk')
    expect(teamOf({ id: 'ferryman', name: 'Ferryman', team: 'Traveller', ability: 'Homebrew.' })).toBe('traveler')
  })

  it('keeps the official team of a rewritten character that gives none', () => {
    expect(teamOf({ id: 'thief', name: 'Pickpocket', ability: 'Rewritten.' })).toBe('traveler')
  })

  it('leaves a team it does not know as written', () => {
    expect(teamOf({ id: 'ferryman', name: 'Ferryman', team: 'boatfolk', ability: 'Homebrew.' })).toBe('boatfolk')
  })
})

describe('a homebrew entry with fields of the wrong type', () => {
  const ENTRY = { id: 'ogre2', team: 'demon', image: ['https://x/a.png', 'https://x/b.png'], reminders: 'a', ability: 3 }

  it('keeps what can be shown and says what it left out', () => {
    const { script, warnings } = importScriptJson([{ id: '_meta', name: 'Samedi', author: { nom: 'x' }, firstNight: 'dusk' }, ENTRY])
    expect(script.roles[0]).toMatchObject({ id: 'ogre2', name: 'ogre2', team: 'demon', image: 'https://x/a.png' })
    expect(script.roles[0]!.reminders).toBeUndefined()
    expect(script.meta).toEqual({ name: 'Samedi' })
    expect(warnings).toHaveLength(2)
  })

  it('is repaired in a script an older version saved as it was', () => {
    const saved = { meta: {}, roles: [{ ...ENTRY, custom: true }] } as unknown as LoadedScript
    expect(refreshScript(saved).roles[0]).toEqual({ id: 'ogre2', name: 'ogre2', team: 'demon', image: 'https://x/a.png', custom: true })
  })
})
