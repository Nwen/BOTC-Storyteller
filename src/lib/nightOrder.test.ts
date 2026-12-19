import { describe, it, expect } from 'vitest'
import { buildNightOrder } from './nightOrder'
import { BASE_ROLES, ROLE_MAP } from './scriptImport'
import { isStorytellerTeam } from './storytellerRoles'
import type { LoadedScript, Player, RoleBase } from '@/types'

const IMP: RoleBase = {
  id: 'imp', name: 'Imp', team: 'demon',
  firstNight: 0, firstNightReminder: '',
  otherNight: 39, otherNightReminder: 'Imp kills.',
  reminders: [],
}
const WASHERWOMAN: RoleBase = {
  id: 'washerwoman', name: 'Washerwoman', team: 'townsfolk',
  firstNight: 51, firstNightReminder: 'Show townsfolk.',
  otherNight: 0, otherNightReminder: '',
  reminders: [],
}

const SCRIPT: LoadedScript = {
  meta: { name: 'Test' },
  roles: [IMP, WASHERWOMAN],
}

const PLAYERS: Player[] = [
  { id: 'p1', name: 'Alice', seatIndex: 0, roleId: 'imp', alignment: 'evil', isAlive: true, ghostVoteAvailable: true, reminders: [], notes: '' },
  { id: 'p2', name: 'Bob', seatIndex: 1, roleId: 'washerwoman', alignment: 'good', isAlive: true, ghostVoteAvailable: true, reminders: [], notes: '' },
]

describe('buildNightOrder', () => {
  it('includes dusk, demoninfo/minioninfo, dawn on first night', () => {
    const steps = buildNightOrder('first', SCRIPT, PLAYERS, [IMP, WASHERWOMAN])
    const ids = steps.map((s) => s.id)
    expect(ids).toContain('dusk')
    expect(ids).toContain('minioninfo')
    expect(ids).toContain('demoninfo')
    expect(ids).toContain('dawn')
  })

  it('excludes minioninfo/demoninfo on other nights', () => {
    const steps = buildNightOrder('other', SCRIPT, PLAYERS, [IMP, WASHERWOMAN])
    const ids = steps.map((s) => s.id)
    expect(ids).not.toContain('minioninfo')
    expect(ids).not.toContain('demoninfo')
  })

  it('sorts roles by night order number', () => {
    const steps = buildNightOrder('first', SCRIPT, PLAYERS, [IMP, WASHERWOMAN])
    const roleSteps = steps.filter((s) => s.type === 'role').map((s) => s.id)
    // Washerwoman firstNight=51 is the only first-night role; imp has firstNight=0
    expect(roleSteps).toEqual(['washerwoman'])
  })

  it('includes in-play players for each step', () => {
    const steps = buildNightOrder('other', SCRIPT, PLAYERS, [IMP, WASHERWOMAN])
    const impStep = steps.find((s) => s.id === 'imp')
    expect(impStep).toBeDefined()
    expect(impStep?.players).toContain('Alice')
  })

  it('filters out-of-play roles when includeAll=false', () => {
    const playersNoWasher = PLAYERS.filter((p) => p.roleId !== 'washerwoman')
    const steps = buildNightOrder('first', SCRIPT, playersNoWasher, [IMP, WASHERWOMAN])
    const ids = steps.filter((s) => s.type === 'role').map((s) => s.id)
    expect(ids).not.toContain('washerwoman')
  })

  it('uses the translated role text from the pool, not the raw script roles', () => {
    const translated = { ...WASHERWOMAN, name: 'Lavandière', firstNightReminder: 'Montrer un villageois.' }
    const step = buildNightOrder('first', SCRIPT, PLAYERS, [IMP, translated]).find((s) => s.id === 'washerwoman')
    expect(step?.label).toBe('Lavandière')
    expect(step?.reminder).toBe('Montrer un villageois.')
  })

  it('runs Fabled & Loric in play right after dusk, even when off-script', () => {
    const toymaker: RoleBase = {
      id: 'toymaker', name: 'Toymaker', team: 'fabled',
      firstNight: 3, firstNightReminder: 'Resolve Minion info.',
      otherNight: 2, otherNightReminder: 'No final attack.',
    }
    const all = [IMP, WASHERWOMAN, toymaker]
    expect(buildNightOrder('first', SCRIPT, PLAYERS, all, false, ['toymaker']).map((s) => s.id))
      .toEqual(['dusk', 'toymaker', 'minioninfo', 'demoninfo', 'washerwoman', 'dawn'])
    expect(buildNightOrder('other', SCRIPT, PLAYERS, all, false, ['toymaker']).map((s) => s.id))
      .toEqual(['dusk', 'toymaker', 'imp', 'dawn'])
    // Not in play: no step
    expect(buildNightOrder('other', SCRIPT, PLAYERS, all).map((s) => s.id)).not.toContain('toymaker')
  })
})

// ─── Minion info & Demon info on the first night, with the real roles.json numbers ───

const role = (id: string) => ROLE_MAP.get(id)!

/** Step ids of the first night: every non-Storyteller character is held by a player */
function firstNight(ids: string[], opts: { meta?: string[]; storyteller?: string[] } = {}): string[] {
  const script: LoadedScript = { meta: {}, roles: ids.map(role), metaFirstNight: opts.meta }
  const players: Player[] = ids
    .filter((id) => !isStorytellerTeam(role(id).team))
    .map((id, i) => ({
      id: `p${i}`, name: `P${i}`, seatIndex: i, roleId: id, alignment: 'good',
      isAlive: true, ghostVoteAvailable: true, reminders: [], notes: '',
    }))
  return buildNightOrder('first', script, players, BASE_ROLES, false, opts.storyteller ?? []).map((s) => s.id)
}

describe('Minion info and Demon info on the first night', () => {
  it('sit in the gaps the official night sheet leaves for them (19 and 23)', () => {
    const numbered = BASE_ROLES.filter((r) => (r.firstNight ?? 0) > 0)
    expect(numbered.filter((r) => r.firstNight === 19 || r.firstNight === 23)).toEqual([])
    const before = numbered.filter((r) => r.firstNight! < 19 && !isStorytellerTeam(r.team)).map((r) => r.id)
    expect(before.sort()).toEqual([
      'alchemist', 'apprentice', 'barista', 'boffin', 'bureaucrat', 'kazali', 'lordoftyphon',
      'magician', 'philosopher', 'poppygrower', 'thief', 'wraith', 'yaggababble',
    ])
    const between = numbered.filter((r) => r.firstNight! > 19 && r.firstNight! < 23).map((r) => r.id)
    expect(between.sort()).toEqual(['lunatic', 'snitch', 'summoner'])
  })

  it('wake Kazali before Minion info, the Snitch between the two, the Washerwoman after', () => {
    expect(firstNight(['washerwoman', 'snitch', 'kazali']))
      .toEqual(['dusk', 'kazali', 'minioninfo', 'snitch', 'demoninfo', 'washerwoman', 'dawn'])
  })

  it('wake the Lunatic and the Summoner between Minion info and Demon info', () => {
    expect(firstNight(['washerwoman', 'summoner', 'lunatic']))
      .toEqual(['dusk', 'minioninfo', 'lunatic', 'summoner', 'demoninfo', 'washerwoman', 'dawn'])
  })

  it('close the night when every character in play wakes before them', () => {
    expect(firstNight(['boffin', 'lordoftyphon']))
      .toEqual(['dusk', 'lordoftyphon', 'boffin', 'minioninfo', 'demoninfo', 'dawn'])
  })

  it('keep Fabled & Loric first, right after dusk', () => {
    expect(firstNight(['washerwoman', 'kazali', 'toymaker'], { storyteller: ['toymaker', 'angel'] }))
      .toEqual(['dusk', 'angel', 'toymaker', 'kazali', 'minioninfo', 'demoninfo', 'washerwoman', 'dawn'])
  })

  it('leave the other nights alone', () => {
    const script: LoadedScript = { meta: {}, roles: ['washerwoman', 'snitch', 'kazali'].map(role) }
    expect(buildNightOrder('other', script, [], BASE_ROLES, true).map((s) => s.id))
      .toEqual(['dusk', 'kazali', 'dawn'])
  })

  describe('with an explicit _meta.firstNight', () => {
    it('follow their place in the list, not the numbers', () => {
      const meta = ['dusk', 'minioninfo', 'snitch', 'kazali', 'demoninfo', 'washerwoman', 'dawn']
      expect(firstNight(['washerwoman', 'snitch', 'kazali'], { meta }))
        .toEqual(['dusk', 'minioninfo', 'snitch', 'kazali', 'demoninfo', 'washerwoman', 'dawn'])
    })

    it('open the player characters when the list leaves them out', () => {
      expect(firstNight(['washerwoman', 'snitch', 'kazali'], { meta: ['kazali', 'snitch', 'washerwoman'] }))
        .toEqual(['dusk', 'minioninfo', 'demoninfo', 'kazali', 'snitch', 'washerwoman', 'dawn'])
    })

    it('put a missing Demon info right after Minion info', () => {
      const meta = ['kazali', 'minioninfo', 'snitch', 'washerwoman']
      expect(firstNight(['washerwoman', 'snitch', 'kazali'], { meta }))
        .toEqual(['dusk', 'kazali', 'minioninfo', 'demoninfo', 'snitch', 'washerwoman', 'dawn'])
    })

    it('still keep Fabled first, wherever the list puts them', () => {
      const meta = ['dusk', 'minioninfo', 'toymaker', 'demoninfo', 'kazali', 'dawn']
      expect(firstNight(['kazali', 'toymaker'], { meta, storyteller: ['toymaker'] }))
        .toEqual(['dusk', 'toymaker', 'minioninfo', 'demoninfo', 'kazali', 'dawn'])
    })
  })
})
