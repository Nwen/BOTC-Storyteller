import { create } from 'zustand'
import { useSettingsStore } from './settingsStore'

export type View = 'grimoire' | 'script' | 'night' | 'day' | 'library' | 'tools' | 'log'
export type ToolsTab = 'info' | 'bluffs' | 'setup' | 'config' | 'notes'

/** Screen shown over the app once players have looked at it */
export type Lock = 'none' | 'locked' | 'confirm'

/**
 * Navigation state, shared so that features can hand off to another view —
 * e.g. prefilling the info composer and jumping straight to Tools → Player Info.
 */
interface UiState {
  view: View
  toolsTab: ToolsTab
  /** Player whose sheet is open under the grimoire circle */
  selectedPlayerId: string | null
  /** « Hide »: the clock faces show names only, no character, side or reminder */
  rolesHidden: boolean
  lock: Lock
  setView: (view: View) => void
  setToolsTab: (tab: ToolsTab) => void
  /** Jump to Tools → Player Info (call after seeding the info composer draft) */
  goToPlayerInfo: () => void
  selectPlayer: (id: string | null) => void
  /** Open the grimoire on this player's sheet */
  openPlayer: (id: string) => void
  setRolesHidden: (on: boolean) => void
  /** Players are done looking: lock the grimoire if the settings ask for it */
  concealFromPlayers: () => void
  /** « I'm the Storyteller » on the lock screen */
  unlock: () => void
  /** Back from the confirmation to the neutral lock screen */
  keepLocked: () => void
  /** Confirmed: open the grimoire again */
  resume: () => void
}

/**
 * What keeps characters from the players survives a reload, and the app closed by the iPad:
 * `botc-guest` while they may be looking (opens on the lock screen), `botc-hidden` for « Hide »
 */
type Flag = 'botc-guest' | 'botc-hidden'

function readFlag(key: Flag): boolean {
  try { return localStorage.getItem(key) === '1' } catch { return false }
}

export function setFlag(key: Flag, on: boolean) {
  try {
    if (on) localStorage.setItem(key, '1')
    else localStorage.removeItem(key)
  } catch { /* private mode: nothing to keep */ }
}

export const useUiStore = create<UiState>()((set) => ({
  view: 'grimoire',
  toolsTab: 'setup',
  selectedPlayerId: null,
  rolesHidden: readFlag('botc-hidden'),
  lock: readFlag('botc-guest') ? 'locked' : 'none',
  setView: (view) => set({ view }),
  setToolsTab: (toolsTab) => set({ toolsTab }),
  goToPlayerInfo: () => set({ view: 'tools', toolsTab: 'info' }),
  selectPlayer: (selectedPlayerId) => set({ selectedPlayerId }),
  // Asking for a sheet shows the roles again
  openPlayer: (id) => set({ view: 'grimoire', selectedPlayerId: id, rolesHidden: false }),
  // Hiding also closes the open sheet
  setRolesHidden: (rolesHidden) => set(rolesHidden ? { rolesHidden, selectedPlayerId: null } : { rolesHidden }),
  concealFromPlayers: () => {
    const { lockAfterReveal, confirmUnlock } = useSettingsStore.getState()
    set({ lock: lockAfterReveal ? 'locked' : confirmUnlock ? 'confirm' : 'none' })
  },
  unlock: () => set({ lock: useSettingsStore.getState().confirmUnlock ? 'confirm' : 'none' }),
  keepLocked: () => set({ lock: 'locked' }),
  resume: () => set({ lock: 'none' }),
}))
