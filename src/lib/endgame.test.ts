import { describe, it, expect } from 'vitest'
import { endgameHint } from './endgame'
import { ROLE_MAP } from './scriptImport'
import type { GamePhase, Player } from '@/types'

/** « imp », « -imp » for a dead player, « ? » for a seat without a character */
function table(...seats: string[]): Player[] {
  return seats.map((seat, i) => {
    const dead = seat.startsWith('-')
    const roleId = seat.replace('-', '')
    return {
      id: `p${i}`, name: `P${i}`, seatIndex: i, roleId: roleId === '?' ? null : roleId, alignment: 'unknown',
      isAlive: !dead, ghostVoteAvailable: true, reminders: [], notes: '',
    }
  })
}

const hint = (players: Player[], phase: GamePhase = 'day', executedToday = false) =>
  endgameHint({
    players, phase, executedToday,
    teamOf: (id) => ROLE_MAP.get(id)?.team,
    roleName: (id) => ROLE_MAP.get(id)?.name ?? id,
  })

describe('endgameHint', () => {
  it('says nothing in the middle of a game', () => {
    expect(hint(table('imp', 'poisoner', 'chef', 'empath', 'monk', '-saint', '-butler'))).toBeNull()
  })

  it('says nothing before the game starts', () => {
    expect(hint(table('-imp', 'chef', 'empath'), 'setup')).toBeNull()
  })

  describe('Demon dead', () => {
    it('good wins', () => {
      const h = hint(table('-imp', 'poisoner', 'chef', 'empath', 'monk'))
      expect(h).toMatchObject({ id: 'demon-dead', side: 'good', notes: [] })
    })

    it('good wins even with two players left: executing the Demon among the last three ends the game', () => {
      expect(hint(table('-imp', 'poisoner', 'chef', '-empath', '-monk'))?.id).toBe('demon-dead')
    })

    it('not while another Demon lives (Legion, or the Demon passed on)', () => {
      expect(hint(table('-imp', 'imp', 'chef', 'empath', 'monk', 'saint'))).toBeNull()
    })

    it('not when no player holds a Demon character', () => {
      expect(hint(table('?', '?', '?', '-?', 'chef'))).toBeNull()
    })

    it('names the abilities in play that say otherwise', () => {
      const h = hint(table('-zombuul', 'mastermind', 'eviltwin', 'chef', 'empath'))
      expect(h?.id).toBe('demon-dead')
      expect(h?.notes).toHaveLength(2)
      expect(h?.notes[0]).toContain('Mastermind')
      expect(h?.notes[1]).toContain('Evil Twin')
      // A dead Mastermind has no ability
      expect(hint(table('-zombuul', '-mastermind', 'chef', 'empath', 'monk'))?.notes).toEqual([])
    })
  })

  describe('Scarlet Woman', () => {
    it('takes over when five or more were alive: four are left once the Demon is dead', () => {
      const h = hint(table('-imp', 'scarletwoman', 'chef', 'empath', 'monk'))
      expect(h).toMatchObject({ id: 'scarlet-woman', side: 'note' })
      expect(h?.title).toContain('P1')
    })

    it('does not with four alive before the death: good wins', () => {
      const h = hint(table('-imp', 'scarletwoman', 'chef', 'empath', '-monk'))
      expect(h?.id).toBe('demon-dead')
      expect(h?.notes[0]).toContain('Scarlet Woman')
    })

    it('does not count Travellers', () => {
      expect(hint(table('-imp', 'scarletwoman', 'chef', 'empath', 'thief', 'beggar'))?.id).toBe('demon-dead')
    })

    it('is out of it once dead', () => {
      expect(hint(table('-imp', '-scarletwoman', 'chef', 'empath', 'monk', 'saint'))).toMatchObject({ id: 'demon-dead', notes: [] })
    })

    it('goes quiet once she holds the Demon', () => {
      expect(hint(table('-imp', 'imp', 'chef', 'empath', 'monk'))).toBeNull()
    })
  })

  describe('two players alive', () => {
    it('evil wins', () => {
      expect(hint(table('imp', 'chef', '-empath', '-monk', '-saint'))).toMatchObject({ id: 'two-alive', side: 'evil' })
    })

    it('does not count Travellers', () => {
      expect(hint(table('imp', 'chef', 'thief', '-monk', '-saint'))?.id).toBe('two-alive')
      expect(hint(table('imp', 'chef', 'empath', 'thief', '-saint'))).toBeNull()
    })

    it('works on a grimoire kept without characters', () => {
      expect(hint(table('?', '?', '-?', '-?', '-?'))?.id).toBe('two-alive')
    })
  })

  describe('Mayor', () => {
    const three = table('imp', 'mayor', 'chef', '-empath', '-monk')

    it('wins a day without an execution with three players alive', () => {
      expect(hint(three, 'day')).toMatchObject({ id: 'mayor', side: 'good' })
      expect(hint(three, 'dusk')?.id).toBe('mayor')
    })

    it('not once someone was executed today', () => {
      expect(hint(three, 'day', true)).toBeNull()
    })

    it('not at night: the win is checked at the end of a day', () => {
      expect(hint(three, 'night')).toBeNull()
    })

    it('counts Travellers among the three', () => {
      expect(hint(table('imp', 'mayor', 'chef', 'thief', '-monk'), 'day')).toBeNull()
      expect(hint(table('imp', 'mayor', 'thief', '-chef', '-monk'), 'day')?.id).toBe('two-alive')
    })

    it('not for a dead Mayor, nor for a Drunk who believes they are the Mayor', () => {
      expect(hint(table('imp', '-mayor', 'chef', 'empath', 'monk'), 'day')).toBeNull()
      const drunk = table('imp', 'drunk', 'chef', '-empath', '-monk').map((p) =>
        p.roleId === 'drunk' ? { ...p, facadeRoleId: 'mayor' } : p)
      expect(hint(drunk, 'day')).toBeNull()
    })
  })
})
