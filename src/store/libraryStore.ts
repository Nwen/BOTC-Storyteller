import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { nanoid } from '@/lib/nanoid'
import { refreshScript } from '@/lib/scriptImport'
import type { LibraryState, RoleBase, RoleTextOverride, LocaleData, InfoTemplate, LoadedScript, SavedScript } from '@/types'

interface LibraryActions {
  // Custom roles
  addCustomRole: (role: RoleBase) => void
  updateCustomRole: (id: string, updates: Partial<RoleBase>) => void
  removeCustomRole: (id: string) => void

  // Edit overrides (English layer)
  setEditOverride: (id: string, override: RoleTextOverride) => void
  clearEditOverride: (id: string) => void

  // Locale management
  /** A translation shipped with the app, or a language it does not have yet */
  importLocale: (locale: LocaleData) => void
  /** A translation file of the user's: over a language already there, what differs is a correction */
  importUserLocale: (locale: LocaleData) => void
  setLocaleEdit: (localeKey: string, id: string, override: RoleTextOverride) => void
  clearLocaleEdit: (localeKey: string, id: string) => void
  deleteLocale: (localeKey: string) => void
  setActiveLocale: (localeKey: string) => void

  // Custom templates
  addCustomTemplate: (template: Omit<InfoTemplate, 'id' | 'custom'>) => void
  updateCustomTemplate: (id: string, updates: Partial<Omit<InfoTemplate, 'id'>>) => void
  removeCustomTemplate: (id: string) => void

  // Custom statement phrases
  setCustomStatement: (key: string, text: string) => void
  removeCustomStatement: (key: string) => void

  // Bundled scripts (loaded from public/scripts/ at startup)
  addBundledScript: (script: LoadedScript) => void

  // Imported scripts, kept across sessions
  saveScript: (script: LoadedScript, fallbackName?: string) => void
  removeSavedScript: (id: string) => void

  // Bulk export / import
  exportLibrary: () => string
  importLibrary: (json: string) => void
}

const defaultState: LibraryState = {
  customRoles: [],
  editOverrides: {},
  locales: {},
  activeLocale: 'en',
  customTemplates: [],
  customStatements: {},
  bundledScripts: [],
  savedScripts: [],
}

const refreshSaved = (entry: SavedScript): SavedScript => ({ ...entry, script: refreshScript(entry.script) })

export const useLibraryStore = create<LibraryState & LibraryActions>()(
  persist(
    (set, get) => ({
      ...defaultState,

      addCustomRole: (role) =>
        set((s) => ({ customRoles: [...s.customRoles, { ...role, custom: true }] })),

      updateCustomRole: (id, updates) =>
        set((s) => ({
          customRoles: s.customRoles.map((r) => (r.id === id ? { ...r, ...updates } : r)),
        })),

      removeCustomRole: (id) =>
        set((s) => ({ customRoles: s.customRoles.filter((r) => r.id !== id) })),

      setEditOverride: (id, override) =>
        set((s) => ({ editOverrides: { ...s.editOverrides, [id]: { ...s.editOverrides[id], ...override } } })),

      clearEditOverride: (id) =>
        set((s) => {
          const next = { ...s.editOverrides }
          delete next[id]
          return { editOverrides: next }
        }),

      importLocale: (incoming) => {
        set((s) => {
          const key = incoming.locale
          const existing = s.locales[key] ?? { locale: key, name: incoming.name, roles: {} }
          return {
            locales: {
              ...s.locales,
              [key]: {
                ...existing,
                name: incoming.name,
                roles: { ...existing.roles, ...incoming.roles },
                ...(incoming.teams      ? { teams:      { ...existing.teams,      ...incoming.teams      } } : {}),
                ...(incoming.statements ? { statements: { ...existing.statements, ...incoming.statements } } : {}),
                ...(incoming.yesno      ? { yesno:      { ...existing.yesno,      ...incoming.yesno      } } : {}),
                ...(incoming.templates  ? { templates:  { ...existing.templates,  ...incoming.templates  } } : {}),
              },
            },
          }
        })
      },

      importUserLocale: (incoming) => {
        const known = get().locales[incoming.locale]
        get().importLocale(known ? { ...incoming, roles: {} } : incoming)
        if (!known) return
        for (const [id, texts] of Object.entries(incoming.roles)) {
          const shipped = known.roles[id] ?? {}
          const differs = Object.entries({ ...known.edits?.[id], ...texts }).filter(
            ([field, text]) => JSON.stringify(text) !== JSON.stringify(shipped[field as keyof RoleTextOverride]),
          )
          if (differs.length > 0) get().setLocaleEdit(incoming.locale, id, Object.fromEntries(differs))
          else get().clearLocaleEdit(incoming.locale, id)
        }
      },

      setLocaleEdit: (key, id, override) =>
        set((s) => {
          const locale = s.locales[key]
          if (!locale) return s
          return { locales: { ...s.locales, [key]: { ...locale, edits: { ...locale.edits, [id]: override } } } }
        }),

      clearLocaleEdit: (key, id) =>
        set((s) => {
          const locale = s.locales[key]
          if (!locale?.edits?.[id]) return s
          const edits = { ...locale.edits }
          delete edits[id]
          return { locales: { ...s.locales, [key]: { ...locale, edits } } }
        }),

      deleteLocale: (key) =>
        set((s) => {
          const next = { ...s.locales }
          delete next[key]
          return {
            locales: next,
            activeLocale: s.activeLocale === key ? 'en' : s.activeLocale,
          }
        }),

      setActiveLocale: (key) => set({ activeLocale: key }),

      addCustomTemplate: (template) =>
        set((s) => ({
          customTemplates: [...s.customTemplates, { ...template, id: nanoid(), custom: true }],
        })),

      updateCustomTemplate: (id, updates) =>
        set((s) => ({
          customTemplates: s.customTemplates.map((t) => (t.id === id ? { ...t, ...updates } : t)),
        })),

      removeCustomTemplate: (id) =>
        set((s) => ({ customTemplates: s.customTemplates.filter((t) => t.id !== id) })),

      setCustomStatement: (key, text) =>
        set((s) => ({ customStatements: { ...s.customStatements, [key]: text } })),

      removeCustomStatement: (key) =>
        set((s) => {
          const next = { ...s.customStatements }
          delete next[key]
          return { customStatements: next }
        }),

      // Keyed by name, so loading the folders again (e.g. StrictMode's double effect) can't duplicate
      addBundledScript: (script) =>
        set((s) => ({
          bundledScripts: [...s.bundledScripts.filter((b) => b.meta.name !== script.meta.name), script],
        })),

      saveScript: (script, fallbackName) =>
        set((s) => {
          const name = script.meta.name?.trim() || fallbackName?.trim() || 'Unnamed script'
          const entry = { id: nanoid(), name, savedAt: Date.now(), script }
          // Re-importing a script under a name already saved replaces it rather than duplicating
          const existing = s.savedScripts.find((e) => e.name === name)
          if (existing) {
            return {
              savedScripts: s.savedScripts.map((e) =>
                e.id === existing.id ? { ...entry, id: existing.id } : e,
              ),
            }
          }
          return { savedScripts: [...s.savedScripts, entry] }
        }),

      removeSavedScript: (id) =>
        set((s) => ({ savedScripts: s.savedScripts.filter((e) => e.id !== id) })),

      exportLibrary: () => JSON.stringify(get(), null, 2),

      importLibrary: (json) => {
        try {
          const data = JSON.parse(json) as Partial<LibraryState>
          set((s) => ({
            customRoles:       data.customRoles       ?? s.customRoles,
            editOverrides:     data.editOverrides     ?? s.editOverrides,
            locales:           data.locales           ?? s.locales,
            activeLocale:      data.activeLocale      ?? s.activeLocale,
            customTemplates:   data.customTemplates   ?? s.customTemplates,
            customStatements:  data.customStatements  ?? s.customStatements,
            savedScripts:      data.savedScripts?.map(refreshSaved) ?? s.savedScripts,
          }))
        } catch {
          throw new Error('Invalid library JSON')
        }
      },
    }),
    {
      name: 'botc-library',
      partialize: ({ bundledScripts: _, ...rest }) => rest,
      // Saved scripts carry a copy of their characters: bring them up to date with the database
      merge: (persisted, current) => {
        const s = (persisted ?? {}) as Partial<LibraryState>
        return { ...current, ...s, ...(s.savedScripts ? { savedScripts: s.savedScripts.map(refreshSaved) } : {}) }
      },
    },
  ),
)
