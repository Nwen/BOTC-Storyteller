import { beforeEach, describe, expect, it, vi } from 'vitest'

// See phaseState.test.ts: the stores need a localStorage before they are imported
vi.hoisted(() => {
  const data = new Map<string, string>()
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  }
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true })
  Object.defineProperty(globalThis, 'window', { value: globalThis, configurable: true })
})

import { ROLE_MAP } from '@/lib/scriptImport'
import { resolveRoleText } from '@/lib/roleResolution'
import type { LocaleData } from '@/types'
import { useGameStore } from './gameStore'
import { useLibraryStore } from './libraryStore'
import { useNightStore } from './nightStore'

const FR: LocaleData = { locale: 'fr', name: 'Français', roles: { chef: { name: 'Chef', ability: 'Texte livré' } } }

/** The app starts again: what is saved is read back, then the shipped translation is loaded */
async function restart(shipped = FR) {
  await useLibraryStore.persist.rehydrate()
  useLibraryStore.getState().importLocale(shipped)
}

const shown = () => {
  const r = resolveRoleText(ROLE_MAP.get('chef')!, {}, useLibraryStore.getState().locales, 'fr')
  return [r.displayName, r.displayAbility]
}

describe('corrections to a shipped translation', () => {
  beforeEach(() => {
    useLibraryStore.setState({ locales: {} })
    useLibraryStore.getState().importLocale(FR)
  })

  it('stay after a restart, until they are reset', async () => {
    useLibraryStore.getState().setLocaleEdit('fr', 'chef', { name: 'MON CHEF', ability: undefined })
    await restart({ ...FR, roles: { chef: { name: 'Chef', ability: 'Texte livré, revu' } } })
    expect(shown()).toEqual(['MON CHEF', 'Texte livré, revu'])
    useLibraryStore.getState().clearLocaleEdit('fr', 'chef')
    expect(shown()).toEqual(['Chef', 'Texte livré, revu'])
  })

  it('can come from a file', async () => {
    const file = (name: string): LocaleData => ({ ...FR, roles: { chef: { name } } })
    useLibraryStore.getState().setLocaleEdit('fr', 'chef', { ability: 'Mon texte' })
    useLibraryStore.getState().importUserLocale(file('Cuistot'))
    await restart()
    expect(shown()).toEqual(['Cuistot', 'Mon texte'])
    useLibraryStore.getState().importUserLocale(file('Chef'))
    expect(shown()).toEqual(['Chef', 'Mon texte'])
  })
})

describe('importing a game file', () => {
  const game = () => useGameStore.getState()

  beforeEach(() => {
    game().newGame()
    game().addPlayer('Ana')
  })

  it('refuses another kind of file and keeps the current game', () => {
    const [ana] = game().players
    const wrong = [
      'pas du JSON', '[{"id":"_meta"},"chef"]', '{"customRoles":[],"locales":{}}', 'null',
      '{"phase":"day","day":1,"players":null}',
      JSON.stringify({ phase: 'day', day: 1, players: [{ ...ana, reminders: undefined }] }),
      JSON.stringify({ phase: 'day', day: 1, players: [ana], nominations: 'x' }),
    ]
    for (const file of wrong) expect(() => game().importGameState(file), file).toThrow(/current game is unchanged/)
    expect(game().players).toEqual([ana])
  })

  it('takes back an exported game, with a fresh night', () => {
    game().startNight()
    const file = game().exportGameState()
    game().newGame()
    useNightStore.getState().setChecked(new Set(['chef']))
    game().importGameState(file)
    expect(game().players.map((p) => p.name)).toEqual(['Ana'])
    expect(game().phase).toBe('night')
    expect(useNightStore.getState().checked.size).toBe(0)
  })
})
