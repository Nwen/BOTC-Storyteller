import { describe, it, expect } from 'vitest'
import { resumeIndex } from './nightProgress'
import { buildNightOrder } from './nightOrder'
import { BASE_SCRIPTS } from './scriptImport'
import type { Player } from '@/types'

const steps = (...ids: string[]) => ids.map((id) => ({ id }))

describe('resumeIndex', () => {
  it('finds the saved step wherever it now stands', () => {
    expect(resumeIndex(steps('dusk', 'poisoner', 'imp', 'dawn'), 'imp', 1)).toBe(2)
  })

  it('uses the saved position while the step is not known by id', () => {
    expect(resumeIndex(steps('dusk', 'poisoner', 'imp', 'dawn'), null, 1)).toBe(1)
  })

  it('falls back on the position when the step has left the list: the one that followed it', () => {
    // The night stood on the Pit-Hag, second: with her gone, the Imp is second
    expect(resumeIndex(steps('dusk', 'imp', 'dawn'), 'pithag', 1)).toBe(1)
  })

  it('stays inside the list', () => {
    expect(resumeIndex(steps('dusk', 'dawn'), 'imp', 7)).toBe(1)
    expect(resumeIndex(steps('dusk', 'dawn'), null, -2)).toBe(0)
    expect(resumeIndex([], 'imp', 3)).toBe(0)
  })
})

describe('a character that changes during the night', () => {
  const script = BASE_SCRIPTS['sv']!
  const seat = (name: string, roleId: string, seatIndex: number): Player => ({
    id: name, name, seatIndex, roleId, alignment: 'unknown',
    isAlive: true, ghostVoteAvailable: true, reminders: [], notes: '',
  })
  const table = [
    seat('Ana', 'philosopher', 0), seat('Ben', 'snakecharmer', 1), seat('Cid', 'witch', 2), seat('Dee', 'pithag', 3),
    seat('Eli', 'fanggu', 4), seat('Fay', 'flowergirl', 5), seat('Gus', 'oracle', 6),
  ]
  const order = (players: Player[]) => buildNightOrder('other', script, players, script.roles).map((s) => s.id)

  it('keeps the place and the steps done, which a position would not', () => {
    const before = order(table)
    const at = before.indexOf('pithag')
    const done = new Set(before.slice(0, at))
    expect(done.has('philosopher') || done.has('snakecharmer') || done.has('witch')).toBe(true)

    // The Pit-Hag turns the Philosopher, who woke before her, into a Vortox
    const after = order(table.map((p) => (p.name === 'Ana' ? { ...p, roleId: 'vortox' } : p)))
    expect(after).not.toEqual(before)
    expect(after).toContain('vortox')

    // Still on the Pit-Hag, and every step done before her is still ticked
    expect(after[resumeIndex(steps(...after), 'pithag', at)]).toBe('pithag')
    for (const id of after.slice(0, after.indexOf('pithag'))) expect(done.has(id)).toBe(true)
    // By position, the night would now stand on another step
    expect(after[at]).not.toBe('pithag')
  })
})
