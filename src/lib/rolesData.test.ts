import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { BASE_ROLES, ROLE_MAP, currentId, importScriptJson, refreshScript } from './scriptImport'
import { buildNightOrder } from './nightOrder'
import { useGameStore } from '@/store/gameStore'
import type { LoadedScript, RoleBase } from '@/types'

const role = (id: string) => ROLE_MAP.get(id)!

describe('roles.json against the official data (2026-12)', () => {
  it('lists the 181 official characters, each once', () => {
    expect(BASE_ROLES).toHaveLength(181)
    expect(new Set(BASE_ROLES.map((r) => r.id)).size).toBe(181)
    // Mephit was a second copy of Mezepheles under its old name
    expect(ROLE_MAP.has('mephit')).toBe(false)
    expect(BASE_ROLES.every((r) => r.edition)).toBe(true)
  })

  it('has the current Acrobat: a Townsfolk who chooses a player', () => {
    expect(role('acrobat').team).toBe('townsfolk')
    expect(role('acrobat').ability).toContain('choose a player')
    expect(role('acrobat').reminders).toEqual(['Dead', 'Chosen'])
  })

  it('has the current Riot: no setup change, and a step on the other nights', () => {
    expect(role('riot').setup).toBe(false)
    expect(role('riot').ability).toMatch(/^On day 3, Minions become Riot/)
    expect(role('riot').reminders).toEqual(['Day 1', 'Day 2', 'Day 3'])
    const script: LoadedScript = { meta: {}, roles: ['washerwoman', 'poisoner', 'riot'].map(role) }
    const steps = (night: 'first' | 'other') =>
      buildNightOrder(night, script, [], BASE_ROLES, true).filter((s) => s.type === 'role').map((s) => s.id)
    expect(steps('first')).not.toContain('riot')
    expect(steps('other')).toEqual(['poisoner', 'riot'])
  })

  it('has the abilities that changed since townsquare', () => {
    expect(role('balloonist').ability).toContain('[+0 or +1 Outsider]')
    expect(role('king').ability).toContain('equal or outnumber')
    expect(role('lilmonsta').ability).toContain('a player might die')
    expect(role('lycanthrope').ability).toContain('One good player registers as evil')
    expect(role('alchemist').ability).not.toContain('not-in-play')
    expect(role('leviathan').ability).toContain('evil wins. All players')
  })

  it('wakes a character on a night exactly when it has something to do that night', () => {
    for (const r of BASE_ROLES) {
      expect((r.firstNight ?? 0) > 0, `${r.id} first night`).toBe(!!r.firstNightReminder)
      expect((r.otherNight ?? 0) > 0, `${r.id} other nights`).toBe(!!r.otherNightReminder)
    }
    expect(role('magician').firstNightReminder).toContain('During Minion Info')
  })

  it('offers each reminder once, without the official app placeholders', () => {
    for (const r of BASE_ROLES) {
      for (const list of [r.reminders ?? [], r.remindersGlobal ?? []]) {
        expect(new Set(list).size, r.id).toBe(list.length)
      }
      expect(`${r.firstNightReminder} ${r.otherNightReminder}`, r.id).not.toContain(':reminder:')
    }
    // Always at hand, the character's own token being elsewhere in the grimoire
    expect(role('drunk').remindersGlobal).toEqual(['Is The Drunk'])
    expect(role('philosopher').remindersGlobal).toEqual(['Is The Philosopher'])
    expect(role('widow').reminders).toEqual(['Poisoned', 'Know'])
  })
})

describe('bundled translations', () => {
  const locales = (JSON.parse(readFileSync('public/locales/index.json', 'utf-8')) as string[]).map((key) => ({
    key,
    roles: (JSON.parse(readFileSync(`public/locales/${key}.json`, 'utf-8')) as {
      roles: Record<string, { reminders?: string[]; firstNightReminder?: string; otherNightReminder?: string }>
    }).roles,
  }))

  it('only translate characters of the database', () => {
    for (const { key, roles } of locales) {
      expect(Object.keys(roles).filter((id) => !ROLE_MAP.has(id)), key).toEqual([])
    }
  })

  it('never blank out a text the database has, nor describe a night the character sleeps through', () => {
    // A translated field replaces the English one, even when it is empty
    for (const { key, roles } of locales) {
      for (const [id, fr] of Object.entries(roles)) {
        const en = role(id)
        for (const field of ['firstNightReminder', 'otherNightReminder'] as const) {
          if (fr[field] === undefined) continue
          expect(!!fr[field], `${key} ${id} ${field}`).toBe(!!en[field])
        }
        if (fr.reminders?.length === 0) expect(en.reminders ?? [], `${key} ${id} reminders`).toEqual([])
      }
    }
  })

  it('follow the abilities that changed', () => {
    for (const { key, roles } of locales) {
      expect(roles['acrobat']!.otherNightReminder, key).toContain("désigne quelqu'un")
      expect(roles['balloonist']!.reminders, key).toEqual(['Vu'])
      expect(roles['king']!.otherNightReminder, key).toContain('au moins autant')
      expect(roles['riot']!.reminders, key).toEqual(['Jour 1', 'Jour 2', 'Jour 3'])
      expect(roles['magician']!.firstNightReminder, key).toContain('Minion info')
    }
  })
})

describe('a character whose id changed', () => {
  it('is still read from an older script file', () => {
    expect(currentId('mephit')).toBe('mezepheles')
    expect(currentId('imp')).toBe('imp')
    const { script, warnings } = importScriptJson(['mephit', { id: 'mephit' }, 'imp'])
    expect(warnings).toEqual([])
    expect(script.roles.map((r) => r.id)).toEqual(['mezepheles', 'mezepheles', 'imp'])
    expect(script.roles[0]).toBe(role('mezepheles'))
  })
})

describe('refreshScript', () => {
  /** The Acrobat as a script stored before the correction kept it */
  const staleAcrobat: RoleBase = {
    ...role('acrobat'),
    team: 'outsider',
    ability: 'Each night*, if either good living neighbour is drunk or poisoned, you die.',
    reminders: ['Dead'],
  }
  const oldMephit: RoleBase = { ...role('mezepheles'), id: 'mephit', name: 'Mephit', edition: '' }

  it('brings a copy taken from the database up to date', () => {
    const stored: LoadedScript = { meta: { name: 'Saved' }, roles: [staleAcrobat, role('imp')], metaFirstNight: ['dusk', 'imp'] }
    const fresh = refreshScript(JSON.parse(JSON.stringify(stored)) as LoadedScript)
    expect(fresh.roles).toEqual([role('acrobat'), role('imp')])
    expect(fresh.meta).toEqual({ name: 'Saved' })
    expect(fresh.metaFirstNight).toEqual(['dusk', 'imp'])
  })

  it('leaves homebrew characters and rewritten official ones as imported', () => {
    const { script } = importScriptJson([
      { id: 'acrobat', name: 'Acrobate', ability: 'Traduit.' },
      { id: 'clockwright', name: 'Clockwright', team: 'townsfolk', ability: 'Homebrew.' },
    ])
    expect(script.roles.map((r) => r.custom)).toEqual([false, true])
    expect(refreshScript(script).roles).toEqual(script.roles)
  })

  it('follows a changed id, without listing the character twice', () => {
    const fresh = refreshScript({ meta: {}, roles: [oldMephit, role('mezepheles'), role('imp')] })
    expect(fresh.roles).toEqual([role('mezepheles'), role('imp')])
  })

  it('is applied to a game read back from a file', () => {
    const { result: _ignored, ...state } = { result: null, ...JSON.parse(useGameStore.getState().exportGameState()) }
    useGameStore.getState().importGameState(JSON.stringify({
      ...state,
      script: { meta: { name: 'Saved' }, roles: [staleAcrobat, oldMephit] },
      players: [
        { id: 'p1', name: 'Ana', seatIndex: 0, roleId: 'mephit', isAlive: true, ghostVoteAvailable: true, reminders: [] },
        { id: 'p2', name: 'Bo', seatIndex: 1, roleId: 'drunk', facadeRoleId: 'acrobat', isAlive: true, ghostVoteAvailable: true, reminders: [] },
      ],
    }))
    const { script, players } = useGameStore.getState()
    expect(script!.roles).toEqual([role('acrobat'), role('mezepheles')])
    expect(players.map((p) => [p.roleId, p.facadeRoleId])).toEqual([['mezepheles', undefined], ['drunk', 'acrobat']])
  })
})
