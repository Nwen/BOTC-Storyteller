import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { BASE_ROLES, ROLE_MAP, parseScriptFile } from './scriptImport'
import { iconCandidates } from './characterIcons'
import { buildNightOrder } from './nightOrder'
import type { LoadedScript, Team } from '@/types'

/** Experimental / Carousel characters added from the official roles.json (2026-12) */
const ADDED: Record<string, Team> = {
  steward: 'townsfolk', knight: 'townsfolk', shugenja: 'townsfolk', highpriestess: 'townsfolk',
  villageidiot: 'townsfolk', alsaahir: 'townsfolk', princess: 'townsfolk', banshee: 'townsfolk',
  hermit: 'outsider', ogre: 'outsider', plaguedoctor: 'outsider', hatter: 'outsider', zealot: 'outsider',
  harpy: 'minion', wizard: 'minion', xaan: 'minion', wraith: 'minion', summoner: 'minion',
  vizier: 'minion', organgrinder: 'minion', boffin: 'minion',
  yaggababble: 'demon', ojo: 'demon', kazali: 'demon', lordoftyphon: 'demon',
  cacklejack: 'traveler', gnome: 'traveler',
}
const ADDED_IDS = Object.keys(ADDED)

const OFF = 'https://release.botc.app/resources/characters/'

function script(ids: string[]): LoadedScript {
  return { meta: {}, roles: ids.map((id) => ROLE_MAP.get(id)!) }
}

/** Role steps of a night, every script character treated as in play */
function nightIds(night: 'first' | 'other', ids: string[]): string[] {
  return buildNightOrder(night, script(ids), [], BASE_ROLES, true)
    .filter((s) => s.type === 'role')
    .map((s) => s.id)
}

describe('Carousel characters added to roles.json', () => {
  it('are all in the bundled database with their team and text', () => {
    expect(ADDED_IDS).toHaveLength(27)
    for (const id of ADDED_IDS) {
      const role = ROLE_MAP.get(id)
      expect(role, id).toBeDefined()
      expect(role!.team, id).toBe(ADDED[id])
      expect(role!.edition, id).toBe('carousel')
      expect(role!.name, id).not.toBe('')
      expect(role!.ability, id).not.toBe('')
    }
  })

  it('import from a script without "Unknown character id"', () => {
    const json = JSON.stringify([
      { id: '_meta', name: 'Carousel test', author: 'vitest' },
      ...ADDED_IDS.slice(0, 13),
      ...ADDED_IDS.slice(13).map((id) => ({ id })),
    ])
    const { script, warnings } = parseScriptFile(json)
    expect(warnings).toEqual([])
    expect(script.roles.map((r) => r.id)).toEqual(ADDED_IDS)
    expect(script.roles.every((r) => !r.custom)).toBe(true)
  })

  it('have official art', () => {
    expect(iconCandidates(ROLE_MAP.get('steward')!, 'official', '')[0]).toBe(`${OFF}carousel/steward_g.webp`)
    expect(iconCandidates(ROLE_MAP.get('kazali')!, 'official', '')[0]).toBe(`${OFF}carousel/kazali_e.webp`)
    expect(iconCandidates(ROLE_MAP.get('gnome')!, 'official', '')[0]).toBe(`${OFF}carousel/gnome.webp`)
  })

  it('wake only when they have a night reminder, without the official app placeholders', () => {
    for (const id of ADDED_IDS) {
      const role = ROLE_MAP.get(id)!
      expect((role.firstNight ?? 0) > 0, `${id} first night`).toBe(!!role.firstNightReminder)
      expect((role.otherNight ?? 0) > 0, `${id} other nights`).toBe(!!role.otherNightReminder)
      expect(`${role.firstNightReminder} ${role.otherNightReminder}`, id).not.toContain(':reminder:')
    }
  })

  it('take their place in the official first-night order', () => {
    expect(
      nightIds('first', ['vizier', 'highpriestess', 'steward', 'washerwoman', 'harpy', 'poisoner',
        'xaan', 'summoner', 'snitch', 'boffin', 'kazali', 'lordoftyphon', 'wraith']),
    ).toEqual(['wraith', 'lordoftyphon', 'kazali', 'boffin', 'snitch', 'summoner', 'xaan',
      'poisoner', 'harpy', 'washerwoman', 'steward', 'highpriestess', 'vizier'])
  })

  it('take their place in the official other-night order', () => {
    expect(
      nightIds('other', ['highpriestess', 'villageidiot', 'banshee', 'hatter', 'ojo', 'imp',
        'princess', 'harpy', 'poisoner', 'cacklejack', 'barista', 'wraith']),
    ).toEqual(['wraith', 'cacklejack', 'barista', 'poisoner', 'harpy', 'princess', 'imp', 'ojo',
      'hatter', 'banshee', 'villageidiot', 'highpriestess'])
  })
})

describe('roles.json night order', () => {
  it('gives each character its own slot (Mephit is the old Mezepheles)', () => {
    for (const night of ['firstNight', 'otherNight'] as const) {
      const seen = new Map<number, string>()
      for (const r of BASE_ROLES) {
        const n = r[night] ?? 0
        if (n === 0 || r.id === 'mephit') continue
        expect(seen.get(n), `${night} ${n}: ${r.id}`).toBeUndefined()
        seen.set(n, r.id)
      }
    }
    expect(ROLE_MAP.get('mephit')!.firstNight).toBe(ROLE_MAP.get('mezepheles')!.firstNight)
    expect(ROLE_MAP.get('mephit')!.otherNight).toBe(ROLE_MAP.get('mezepheles')!.otherNight)
  })

  it('has a French name and ability for every character in the official translation', () => {
    const frOff = JSON.parse(readFileSync('public/locales/fr-off.json', 'utf-8')) as {
      roles: Record<string, { name?: string; ability?: string }>
    }
    for (const id of ADDED_IDS) {
      expect(frOff.roles[id]?.name, id).toBeTruthy()
      expect(frOff.roles[id]?.ability, id).toBeTruthy()
    }
  })
})
