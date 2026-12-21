import { describe, it, expect } from 'vitest'
import { jinxesAmong, isJinxInPlay } from './jinxes'
import { BASE_ROLES, BASE_SCRIPTS, ROLE_MAP, importScriptJson } from './scriptImport'
import type { RoleBase } from '@/types'

const roles = (...ids: string[]) => ids.map((id) => ROLE_MAP.get(id)!)
const pairs = (list: RoleBase[]) => jinxesAmong(list).map((j) => `${j.a.id}+${j.b.id}`)

describe('jinxes', () => {
  it('are in the database, each pair once, between characters that exist', () => {
    const seen = new Set<string>()
    for (const role of BASE_ROLES) {
      for (const [otherId, reason] of Object.entries(role.jinxes ?? {})) {
        expect(ROLE_MAP.has(otherId), `${role.id} → ${otherId}`).toBe(true)
        expect(reason, `${role.id} → ${otherId}`).not.toBe('')
        const key = [role.id, otherId].sort().join('+')
        expect(seen.has(key), key).toBe(false)
        seen.add(key)
      }
    }
    expect(seen.size).toBeGreaterThan(100)
  })

  it('finds a pair whichever of the two declares it, in script order', () => {
    // Declared on the Spy only
    expect(ROLE_MAP.get('spy')!.jinxes?.['damsel']).toBeTruthy()
    expect(ROLE_MAP.get('damsel')!.jinxes?.['spy']).toBeUndefined()
    expect(pairs(roles('spy', 'washerwoman', 'damsel'))).toEqual(['spy+damsel'])
    expect(pairs(roles('damsel', 'washerwoman', 'spy'))).toEqual(['damsel+spy'])
  })

  it('needs both characters on the list', () => {
    expect(pairs(roles('spy', 'washerwoman', 'imp'))).toEqual([])
    expect(jinxesAmong([])).toEqual([])
  })

  it('finds none inside a base script', () => {
    for (const key of ['tb', 'sv', 'bmr']) expect(pairs(BASE_SCRIPTS[key]!.roles), key).toEqual([])
  })

  it('lists several pairs once each, a character listed twice counting once', () => {
    const list = roles('spy', 'damsel', 'poppygrower', 'spy', 'ogre')
    expect(pairs(list)).toEqual(['spy+damsel', 'spy+poppygrower', 'spy+ogre'])
  })

  it('reads the jinxes a script file gives a homebrew character, in the official schema', () => {
    const { script } = importScriptJson([
      'imp',
      { id: 'clockwright', name: 'Clockwright', team: 'townsfolk', ability: 'Homebrew.',
        jinxes: [{ id: 'imp', reason: 'The Imp cannot pass the Demon on to the Clockwright.' }] },
    ])
    expect(jinxesAmong(script.roles)).toEqual([
      { a: script.roles[0], b: script.roles[1], reason: 'The Imp cannot pass the Demon on to the Clockwright.' },
    ])
  })

  it('keeps the official jinxes of a character a script file rewrites, and lets the file reword one', () => {
    const { script } = importScriptJson([
      { id: 'spy', name: 'Espion', ability: 'Traduit.', jinxes: [{ id: 'damsel', reason: 'Reworded.' }] },
      'damsel',
      'ogre',
    ])
    expect(jinxesAmong(script.roles).map((j) => [j.b.id, j.reason])).toEqual([
      ['damsel', 'Reworded.'],
      ['ogre', ROLE_MAP.get('spy')!.jinxes!['ogre']],
    ])
  })

  it('is in play once both characters are held', () => {
    const [jinx] = jinxesAmong(roles('spy', 'damsel'))
    expect(isJinxInPlay(jinx!, new Set(['spy']))).toBe(false)
    expect(isJinxInPlay(jinx!, new Set(['spy', 'damsel', 'imp']))).toBe(true)
  })
})
