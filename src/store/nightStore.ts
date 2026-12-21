import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type NightType = 'first' | 'other'
type Updater<T> = T | ((prev: T) => T)

/**
 * Night runner progress, kept outside the component so it survives switching
 * views and reloads. Tied to the day it was started on: a new day starts a fresh night.
 */
interface NightState {
  /** The game day this progress belongs to; null before the runner is first opened */
  forDay: number | null
  nightType: NightType
  includeAll: boolean
  /** The step the night stands on, by id: see lib/nightProgress.ts */
  currentStepId: string | null
  /** Where that step was in the list: used until its id is known, and once it has left the list */
  currentStep: number
  /** Ids of the steps done */
  checked: ReadonlySet<string>

  setNightType: (type: NightType) => void
  setIncludeAll: (includeAll: boolean) => void
  setCurrentStep: (stepId: string | null, position: number) => void
  setChecked: (checked: Updater<ReadonlySet<string>>) => void
  /** Back to the first step, nothing done */
  restart: () => void
  /** Start a fresh night for this day */
  resetForDay: (day: number) => void
}

/** What is saved: a Set does not survive JSON, so checked steps are stored as an array */
type PersistedNight = Pick<NightState, 'forDay' | 'nightType' | 'includeAll' | 'currentStepId' | 'currentStep'> & {
  checked: string[]
}

const apply = <T,>(u: Updater<T>, prev: T): T =>
  typeof u === 'function' ? (u as (p: T) => T)(prev) : u

const FIRST_STEP = { currentStepId: null, currentStep: 0 } as const

export const useNightStore = create<NightState>()(
  persist(
    (set) => ({
      forDay: null,
      nightType: 'first',
      includeAll: false,
      currentStepId: null,
      currentStep: 0,
      checked: new Set(),

      setNightType: (nightType) => set({ nightType }),
      setIncludeAll: (includeAll) => set({ includeAll }),
      setCurrentStep: (currentStepId, currentStep) => set({ currentStepId, currentStep }),
      setChecked: (u) => set((s) => ({ checked: apply(u, s.checked) })),
      restart: () => set({ ...FIRST_STEP, checked: new Set() }),
      resetForDay: (day) =>
        set({ forDay: day, nightType: day === 0 ? 'first' : 'other', ...FIRST_STEP, checked: new Set() }),
    }),
    {
      name: 'botc-night',
      partialize: ({ forDay, nightType, includeAll, currentStepId, currentStep, checked }): PersistedNight =>
        ({ forDay, nightType, includeAll, currentStepId, currentStep, checked: [...checked] }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<Omit<PersistedNight, 'checked'>> & { checked?: unknown[] }
        // A night saved when steps were ticked by position keeps its place; its ticks cannot be told apart
        const checked = (saved.checked ?? []).filter((id): id is string => typeof id === 'string')
        return { ...current, ...saved, checked: new Set(checked) }
      },
    },
  ),
)
