import { describe, it, expect } from 'vitest'
import { buildNightOrder, WAKES_INSTEAD } from './nightOrder'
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

/** Seats without a character yet, to make a table of seven: below that there is no Minion info nor Demon info */
function seven(players: Player[]): Player[] {
  const fillers: Player[] = Array.from({ length: Math.max(0, 7 - players.length) }, (_, i) => ({
    id: `f${i}`, name: `F${i}`, seatIndex: players.length + i, roleId: null, alignment: 'unknown',
    isAlive: true, ghostVoteAvailable: true, reminders: [], notes: '',
  }))
  return [...players, ...fillers]
}

const PLAYERS: Player[] = seven([
  { id: 'p1', name: 'Alice', seatIndex: 0, roleId: 'imp', alignment: 'evil', isAlive: true, ghostVoteAvailable: true, reminders: [], notes: '' },
  { id: 'p2', name: 'Bob', seatIndex: 1, roleId: 'washerwoman', alignment: 'good', isAlive: true, ghostVoteAvailable: true, reminders: [], notes: '' },
])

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
    expect(impStep?.actors?.map((a) => a.name)).toContain('Alice')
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
  return buildNightOrder('first', script, seven(players), BASE_ROLES, false, opts.storyteller ?? []).map((s) => s.id)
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
    it('still wake a character of the script that the list forgot', () => {
      const meta = ['dusk', 'minioninfo', 'demoninfo', 'washerwoman', 'dawn']
      expect(firstNight(['washerwoman', 'kazali', 'chef', 'virgin'], { meta }))
        .toEqual(['dusk', 'kazali', 'minioninfo', 'demoninfo', 'washerwoman', 'chef', 'dawn'])
    })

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

// ─── Who a step is about: façades and the dead ───────────────────────────────

describe('who a night step is about', () => {
  const ids = ['washerwoman', 'fortuneteller', 'monk', 'poisoner', 'imp', 'drunk', 'marionette', 'lunatic']
  const script: LoadedScript = { meta: {}, roles: ids.map(role) }
  const seat = (name: string, roleId: string, extra: Partial<Player> = {}): Player => ({
    id: name.toLowerCase(), name, seatIndex: 0, roleId, alignment: 'good',
    isAlive: true, ghostVoteAvailable: true, reminders: [], notes: '', ...extra,
  })
  const night = (which: 'first' | 'other', players: Player[]) =>
    buildNightOrder(which, script, seven(players), BASE_ROLES)
  const step = (which: 'first' | 'other', players: Player[], id: string) =>
    night(which, players).find((s) => s.id === id)

  it('wakes a Drunk at the place of the character they believe they are, every night', () => {
    const players = [seat('Alice', 'imp'), seat('Gina', 'drunk', { facadeRoleId: 'fortuneteller' })]
    for (const which of ['first', 'other'] as const) {
      expect(step(which, players, 'fortuneteller')?.actors).toEqual([
        { playerId: 'gina', name: 'Gina', dead: false, realRole: 'Drunk' },
      ])
    }
  })

  it('has no step for a Drunk whose façade is not picked yet', () => {
    const players = [seat('Alice', 'imp'), seat('Gina', 'drunk')]
    expect(night('first', players).map((s) => s.id)).toEqual(['dusk', 'minioninfo', 'demoninfo', 'dawn'])
  })

  it('wakes a Marionette as the character they believe they are, and keeps its own first-night step', () => {
    const players = [seat('Alice', 'imp'), seat('Farid', 'marionette', { facadeRoleId: 'monk' })]
    expect(step('other', players, 'monk')?.actors).toEqual([
      { playerId: 'farid', name: 'Farid', dead: false, realRole: 'Marionette' },
    ])
    expect(step('first', players, 'marionette')?.actors).toEqual([{ playerId: 'farid', name: 'Farid', dead: false }])
  })

  it('lists the real holder and the one who only believes on the same step', () => {
    const players = [seat('Bob', 'fortuneteller'), seat('Gina', 'drunk', { facadeRoleId: 'fortuneteller' })]
    expect(step('other', players, 'fortuneteller')?.actors?.map((a) => [a.name, a.realRole])).toEqual([
      ['Bob', undefined], ['Gina', 'Drunk'],
    ])
  })

  it('keeps the Lunatic on its own step: the Demon it believes it is wakes without it', () => {
    const players = [seat('Alice', 'imp'), seat('Gina', 'lunatic', { facadeRoleId: 'imp' })]
    expect(step('other', players, 'lunatic')?.actors?.map((a) => a.name)).toEqual(['Gina'])
    expect(step('other', players, 'imp')?.actors?.map((a) => a.name)).toEqual(['Alice'])
  })

  it('marks the dead, who stay on the list', () => {
    const players = [seat('Alice', 'imp'), seat('Bob', 'poisoner', { isAlive: false })]
    expect(step('other', players, 'poisoner')?.actors).toEqual([{ playerId: 'bob', name: 'Bob', dead: true }])
    expect(step('other', players, 'imp')?.actors?.[0]?.dead).toBe(false)
  })
})

// ─── Games of 5 and 6, Travellers, characters from outside the script ───────

describe('small games and characters from outside the script', () => {
  const script: LoadedScript = { meta: {}, roles: ['washerwoman', 'poisoner', 'imp'].map(role) }
  const table = (roleIds: (string | null)[]): Player[] => roleIds.map((roleId, i) => ({
    id: `p${i}`, name: `P${i}`, seatIndex: i, roleId, alignment: 'unknown',
    isAlive: true, ghostVoteAvailable: true, reminders: [], notes: '',
  }))
  const first = (players: Player[], includeAll = false) =>
    buildNightOrder('first', script, players, BASE_ROLES, includeAll).map((s) => s.id)

  it('skip Minion info and Demon info with 5 or 6 players', () => {
    const six = table(['washerwoman', 'poisoner', 'imp', null, null, null])
    expect(first(six)).toEqual(['dusk', 'poisoner', 'washerwoman', 'dawn'])
    expect(first([...six, ...table([null])])).toContain('minioninfo')
  })

  it('do not count Travellers to reach seven', () => {
    const sixAndAThief = table(['washerwoman', 'poisoner', 'imp', null, null, null, 'thief'])
    expect(first(sixAndAThief)).not.toContain('minioninfo')
    expect(first(sixAndAThief)).not.toContain('demoninfo')
  })

  it('keep both steps on the full sheet and before anyone is seated', () => {
    expect(first(table(['washerwoman', 'poisoner', 'imp', null, null]), true)).toContain('minioninfo')
    expect(first([])).toEqual(['dusk', 'minioninfo', 'demoninfo', 'dawn'])
  })

  it('wake a Traveller from outside the script at its place, both nights', () => {
    const players = table(['washerwoman', 'poisoner', 'imp', null, null, null, null, 'thief'])
    expect(first(players)).toEqual(['dusk', 'thief', 'minioninfo', 'demoninfo', 'poisoner', 'washerwoman', 'dawn'])
    const other = buildNightOrder('other', script, players, BASE_ROLES)
    expect(other.map((s) => s.id)).toEqual(['dusk', 'thief', 'poisoner', 'imp', 'dawn'])
    expect(other.find((s) => s.id === 'thief')?.actors?.map((a) => a.name)).toEqual(['P7'])
  })

  it('wake a Lunatic from outside the script, between Minion info and Demon info', () => {
    const players = table(['washerwoman', 'poisoner', 'imp', null, null, null, 'lunatic'])
    expect(first(players)).toEqual(['dusk', 'minioninfo', 'lunatic', 'demoninfo', 'poisoner', 'washerwoman', 'dawn'])
    const other = buildNightOrder('other', script, players, BASE_ROLES)
    expect(other.map((s) => s.id)).toEqual(['dusk', 'poisoner', 'lunatic', 'imp', 'dawn'])
    expect(other.find((s) => s.id === 'lunatic')?.actors?.map((a) => a.name)).toEqual(['P6'])
  })

  it('place it in an explicit night list too, before the first character numbered after it', () => {
    const listed: LoadedScript = { ...script, metaOtherNight: ['dusk', 'imp', 'poisoner', 'dawn'] }
    const players = table(['washerwoman', 'poisoner', 'imp', null, null, null, null, 'harlot'])
    // Harlot is numbered before the Imp and the Poisoner: it opens the list
    expect(buildNightOrder('other', listed, players, BASE_ROLES).map((s) => s.id))
      .toEqual(['dusk', 'harlot', 'imp', 'poisoner', 'dawn'])
  })
})

// ─── Steps that leave the character's own player asleep ──────────────────────

describe('steps that do not wake their own player', () => {
  const table = (roleIds: string[]): Player[] => seven(roleIds.map((roleId, i) => ({
    id: `p${i}`, name: `P${i}`, seatIndex: i, roleId, alignment: 'unknown',
    isAlive: true, ghostVoteAvailable: true, reminders: [], notes: '',
  })))
  const wakes = (night: 'first' | 'other', roleIds: string[]) => {
    const script: LoadedScript = { meta: {}, roles: roleIds.map(role) }
    const steps = buildNightOrder(night, script, table(roleIds), BASE_ROLES)
    return Object.fromEntries(steps.filter((s) => s.type === 'role').map((s) => [s.id, s.wakes]))
  }

  it('say who is woken instead on the first night', () => {
    expect(wakes('first', ['king', 'damsel', 'magician', 'marionette', 'washerwoman', 'poisoner', 'imp'])).toEqual({
      king: 'demon', marionette: 'demon', damsel: 'minions', magician: 'none',
      washerwoman: undefined, poisoner: undefined,
    })
  })

  it('go by the night: the King is shown a character on the other nights, the Damsel wakes if picked', () => {
    expect(wakes('other', ['king', 'damsel', 'tinker', 'barber', 'imp'])).toEqual({
      king: undefined, damsel: undefined, tinker: 'none', barber: 'none', imp: undefined,
    })
  })

  it('still name the player the step is about', () => {
    const script: LoadedScript = { meta: {}, roles: ['king', 'imp'].map(role) }
    const step = buildNightOrder('first', script, table(['king', 'imp']), BASE_ROLES).find((s) => s.id === 'king')
    expect(step?.actors?.map((a) => a.name)).toEqual(['P0'])
  })

  it('only lists characters that have a step with a reminder on that night', () => {
    for (const night of ['first', 'other'] as const) {
      for (const id of Object.keys(WAKES_INSTEAD[night])) {
        const r = ROLE_MAP.get(id)
        expect(r, `${night}: ${id}`).toBeDefined()
        expect(night === 'first' ? r!.firstNight : r!.otherNight, `${night}: ${id}`).toBeGreaterThan(0)
        expect(night === 'first' ? r!.firstNightReminder : r!.otherNightReminder, `${night}: ${id}`).toBeTruthy()
      }
    }
  })

  it('never lists a step whose reminder has the character\'s player act or be shown something', () => {
    // « The X points to… », « The X chooses… », « Show the X… » are steps for the player themself
    for (const night of ['first', 'other'] as const) {
      for (const id of Object.keys(WAKES_INSTEAD[night])) {
        const r = ROLE_MAP.get(id)!
        const text = (night === 'first' ? r.firstNightReminder : r.otherNightReminder) ?? ''
        const acts = new RegExp(`The ${r.name} (points|chooses|either|may|shakes|nods)|Show the ${r.name} |Wake the ${r.name}[ :.,]`)
        expect(acts.test(text), `${night}: ${id}: ${text}`).toBe(false)
      }
    }
  })
})
