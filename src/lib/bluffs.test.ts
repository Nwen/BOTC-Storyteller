import { describe, it, expect } from 'vitest'
import { bluffChoices } from './bluffs'
import { ROLE_MAP } from './scriptImport'
import type { LoadedScript, Player } from '@/types'

const script: LoadedScript = {
  meta: {},
  roles: ['washerwoman', 'chef', 'fortuneteller', 'drunk', 'poisoner', 'imp', 'thief'].map((id) => ROLE_MAP.get(id)!),
}
const seat = (name: string, roleId: string, facadeRoleId: string | null = null): Player => ({
  id: name, name, seatIndex: 0, roleId, facadeRoleId, alignment: 'unknown',
  isAlive: true, ghostVoteAvailable: true, reminders: [], notes: '',
})

describe('bluffChoices', () => {
  it('offers the good characters nobody holds', () => {
    const choices = bluffChoices(script, [seat('Ana', 'washerwoman'), seat('Ben', 'imp')])
    expect(choices.map((c) => c.role.id)).toEqual(['chef', 'fortuneteller', 'drunk'])
  })

  it('flags the character a Drunk believes they are', () => {
    const choices = bluffChoices(script, [seat('Ana', 'drunk', 'fortuneteller'), seat('Ben', 'imp')])
    expect(choices.find((c) => c.role.id === 'fortuneteller')?.believedBy).toEqual(['Ana'])
    expect(choices.find((c) => c.role.id === 'chef')?.believedBy).toEqual([])
  })

  it('offers nothing without a script', () => {
    expect(bluffChoices(null, [])).toEqual([])
  })
})
