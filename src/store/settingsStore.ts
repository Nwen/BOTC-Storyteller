import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** Storyteller preferences for this device (kept apart from the game state) */
interface SettingsState {
  /** When showing a player their character, also show its ability text under the name */
  showRoleAbility: boolean
  /** After a presentation or the table view, show a neutral « For the Storyteller » screen */
  lockAfterReveal: boolean
  /** Ask for confirmation before the grimoire opens again */
  confirmUnlock: boolean
  setShowRoleAbility: (on: boolean) => void
  setLockAfterReveal: (on: boolean) => void
  setConfirmUnlock: (on: boolean) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      showRoleAbility: false,
      lockAfterReveal: true,
      confirmUnlock: false,
      setShowRoleAbility: (showRoleAbility) => set({ showRoleAbility }),
      setLockAfterReveal: (lockAfterReveal) => set({ lockAfterReveal }),
      setConfirmUnlock: (confirmUnlock) => set({ confirmUnlock }),
    }),
    { name: 'botc-settings', version: 1 },
  ),
)
