import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { nanoid } from '@/lib/nanoid'
import { getTeamComposition } from '@/lib/teamComposition'
import { hasFacade } from '@/lib/facadeRoles'
import { scriptStorytellerRoleIds } from '@/lib/storytellerRoles'
import { phaseLabel } from '@/lib/phaseLabel'
import { countYesVotes, executionThreshold, onTheBlock, voteOutcome } from '@/lib/voteLogic'
import { useNightStore } from './nightStore'
import type {
  GameState, GamePhase, Player, Nomination, VoteChoice, LogEntry, LogEntryKind,
  LoadedScript, Alignment, ReminderToken, IconSource,
} from '@/types'

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ─── Actions ──────────────────────────────────────────────────────────────────

interface GameActions {
  // Script
  loadScript: (script: LoadedScript) => void

  // Phase management
  advancePhase: () => void
  /** Move on to the next night, whatever the phase (no-op during a night) */
  startNight: () => void
  /** The night is over: dawn. Only from a night, so that browsing the night steps by day changes nothing */
  startDawn: () => void
  /** The day begins, from the night or the dawn: yesterday's nominations go, as in advancePhase */
  startDay: () => void

  // Players
  addPlayer: (name: string) => void
  removePlayer: (id: string) => void
  renamePlayer: (id: string, name: string) => void
  reorderPlayers: (orderedIds: string[]) => void
  setPlayerRole: (id: string, roleId: string | null) => void
  setPlayerFacadeRole: (id: string, roleId: string | null) => void
  setPlayerAlignment: (id: string, alignment: Alignment) => void
  killPlayer: (id: string) => void
  revivePlayer: (id: string) => void
  spendGhostVote: (id: string) => void
  restoreGhostVote: (id: string) => void
  setPlayerNotes: (id: string, notes: string) => void
  addReminderToken: (playerId: string, token: Omit<ReminderToken, 'id'>) => void
  removeReminderToken: (playerId: string, tokenId: string) => void

  // Nominations
  addNomination: (nominatorId: string, nomineeId: string) => void
  recordVote: (nominationId: string, playerId: string, choice: VoteChoice) => void
  /** End a vote: freeze its yes votes and threshold, log what it did to the block */
  closeVote: (nominationId: string) => void
  /** Execute this nominee (the one on the block) */
  executeNominee: (nominationId: string) => void
  clearNominations: () => void

  // Log
  addLogEntry: (kind: LogEntryKind, text: string) => void

  // Notes & bluffs
  setGlobalNotes: (notes: string) => void
  addBluff: (roleId: string) => void
  removeBluff: (roleId: string) => void

  // Fabled & Loric
  addStorytellerRole: (roleId: string) => void
  removeStorytellerRole: (roleId: string) => void

  // Config
  setIconSource: (source: IconSource) => void
  setIconBaseUrl: (url: string) => void

  // Role assignment
  randomizeRoles: () => void

  // Game control
  newGame: () => void
  newGameKeepPlayersAndScript: () => void
  exportGameState: () => string
  importGameState: (json: string) => void
}

// ─── Phase cycle ──────────────────────────────────────────────────────────────

const PHASE_CYCLE: GamePhase[] = ['night', 'dawn', 'day', 'dusk']

function nextPhase(current: GamePhase): { phase: GamePhase; dayIncrement: number } {
  if (current === 'setup') return { phase: 'night', dayIncrement: 0 }
  const idx = PHASE_CYCLE.indexOf(current)
  const next = PHASE_CYCLE[(idx + 1) % PHASE_CYCLE.length]!
  return { phase: next, dayIncrement: next === 'night' ? 1 : 0 }
}

// ─── Default state ────────────────────────────────────────────────────────────

const DEFAULT_STATE: GameState = {
  phase: 'setup',
  day: 0,
  players: [],
  nominations: [],
  log: [],
  globalNotes: '',
  bluffs: [],
  storytellerRoles: [],
  script: null,
  iconSource: 'official',
  iconBaseUrl: '',
}

// ─── Store ───────────────────────────────────────────────────────────────────

export const useGameStore = create<GameState & GameActions>()(
  persist(
    (set, get) => ({
      ...DEFAULT_STATE,

      loadScript: (script) => set({ script, storytellerRoles: scriptStorytellerRoleIds(script) }),

      advancePhase: () => {
        const { phase, day } = get()
        const { phase: next, dayIncrement } = nextPhase(phase)
        get().addLogEntry('phase_change', `Phase: ${phaseLabel(next, day + dayIncrement)}`)
        set({ phase: next, day: day + dayIncrement })
        if (next === 'day') get().clearNominations()
      },

      startNight: () => {
        while (get().phase !== 'night') get().advancePhase()
      },

      startDawn: () => {
        if (get().phase === 'night') get().advancePhase()
      },

      startDay: () => {
        while (get().phase === 'night' || get().phase === 'dawn') get().advancePhase()
      },

      // ── Players ──
      addPlayer: (name) => {
        const players = get().players
        const player: Player = {
          id: nanoid(),
          name,
          seatIndex: players.length,
          roleId: null,
          facadeRoleId: null,
          alignment: 'unknown',
          isAlive: true,
          ghostVoteAvailable: true,
          reminders: [],
          notes: '',
        }
        set({ players: [...players, player] })
      },

      removePlayer: (id) =>
        set((s) => ({ players: s.players.filter((p) => p.id !== id) })),

      renamePlayer: (id, name) =>
        set((s) => ({ players: s.players.map((p) => p.id === id ? { ...p, name } : p) })),

      reorderPlayers: (orderedIds) =>
        set((s) => ({
          players: orderedIds
            .map((id, seatIndex) => {
              const p = s.players.find((pl) => pl.id === id)
              return p ? { ...p, seatIndex } : null
            })
            .filter((p): p is Player => p !== null),
        })),

      setPlayerRole: (id, roleId) =>
        set((s) => ({
          players: s.players.map((p) =>
            p.id === id
              // A façade belongs to the role it was picked for: another role starts without one
              ? { ...p, roleId, facadeRoleId: hasFacade(roleId) && roleId === p.roleId ? p.facadeRoleId ?? null : null }
              : p,
          ),
        })),

      setPlayerFacadeRole: (id, roleId) =>
        set((s) => ({
          players: s.players.map((p) => p.id === id ? { ...p, facadeRoleId: roleId } : p),
        })),

      setPlayerAlignment: (id, alignment) =>
        set((s) => ({ players: s.players.map((p) => p.id === id ? { ...p, alignment } : p) })),

      killPlayer: (id) => {
        set((s) => ({
          players: s.players.map((p) => p.id === id ? { ...p, isAlive: false } : p),
        }))
        const player = get().players.find((p) => p.id === id)
        if (player) get().addLogEntry('player_death', `${player.name} died`)
      },

      revivePlayer: (id) =>
        set((s) => ({ players: s.players.map((p) => p.id === id ? { ...p, isAlive: true } : p) })),

      spendGhostVote: (id) =>
        set((s) => ({
          players: s.players.map((p) => p.id === id ? { ...p, ghostVoteAvailable: false } : p),
        })),

      restoreGhostVote: (id) =>
        set((s) => ({
          players: s.players.map((p) => p.id === id ? { ...p, ghostVoteAvailable: true } : p),
        })),

      setPlayerNotes: (id, notes) =>
        set((s) => ({ players: s.players.map((p) => p.id === id ? { ...p, notes } : p) })),

      addReminderToken: (playerId, token) =>
        set((s) => ({
          players: s.players.map((p) =>
            p.id === playerId
              ? { ...p, reminders: [...p.reminders, { ...token, id: nanoid() }] }
              : p,
          ),
        })),

      removeReminderToken: (playerId, tokenId) =>
        set((s) => ({
          players: s.players.map((p) =>
            p.id === playerId
              ? { ...p, reminders: p.reminders.filter((r) => r.id !== tokenId) }
              : p,
          ),
        })),

      // ── Nominations ──
      addNomination: (nominatorId, nomineeId) => {
        const { players } = get()
        const nom = players.find((p) => p.id === nominatorId)
        const nee = players.find((p) => p.id === nomineeId)
        if (!nom || !nee) return
        const nomination: Nomination = {
          id: nanoid(),
          nominatorId,
          nomineeId,
          votes: {},
          isResolved: false,
          executed: false,
        }
        set((s) => ({ nominations: [...s.nominations, nomination] }))
        get().addLogEntry('nomination', `${nom.name} nominated ${nee.name}`)
      },

      recordVote: (nominationId, playerId, choice) =>
        set((s) => ({
          nominations: s.nominations.map((n) =>
            n.id === nominationId
              ? { ...n, votes: { ...n.votes, [playerId]: choice } }
              : n,
          ),
        })),

      closeVote: (nominationId) => {
        const { nominations, players } = get()
        const nom = nominations.find((n) => n.id === nominationId)
        if (!nom || nom.isResolved) return
        const yes = countYesVotes(nom, players)
        const threshold = executionThreshold(players)
        const outcome = voteOutcome(yes, threshold, onTheBlock(nominations, players))
        // A dead player who raised their hand has used their ghost vote (counted above, before it goes)
        const ghosts = players.filter((p) => !p.isAlive && p.ghostVoteAvailable && nom.votes[p.id] === 'yes')
        const spent = new Set(ghosts.map((p) => p.id))
        set((s) => ({
          nominations: s.nominations.map((n) =>
            n.id === nominationId ? { ...n, isResolved: true, yesCount: yes, threshold } : n,
          ),
          players: s.players.map((p) => (spent.has(p.id) ? { ...p, ghostVoteAvailable: false } : p)),
        }))
        const nominee = players.find((p) => p.id === nom.nomineeId)?.name ?? '?'
        const what = {
          below: `not enough (${threshold} needed)`,
          short: 'fewer than the player on the block',
          tie: 'tie: nobody is on the block',
          block: `${nominee} is on the block`,
        }[outcome]
        get().addLogEntry('vote_result', `${nominee}: ${yes} vote${yes === 1 ? '' : 's'}, ${what}`)
        if (ghosts.length) {
          get().addLogEntry('vote_result', `Ghost vote used: ${ghosts.map((p) => p.name).join(', ')}`)
        }
      },

      executeNominee: (nominationId) => {
        const { nominations, players } = get()
        const nom = nominations.find((n) => n.id === nominationId)
        const nominee = nom && players.find((p) => p.id === nom.nomineeId)
        if (!nom || !nominee || nominations.some((n) => n.executed)) return
        set((s) => ({
          nominations: s.nominations.map((n) => (n.id === nominationId ? { ...n, executed: true } : n)),
        }))
        get().killPlayer(nominee.id)
        get().addLogEntry('execution', `${nominee.name} was executed`)
      },

      clearNominations: () => set({ nominations: [] }),

      // ── Log ──
      addLogEntry: (kind, text) => {
        const { day, phase } = get()
        const entry: LogEntry = { id: nanoid(), timestamp: Date.now(), day, phase, kind, text }
        set((s) => ({ log: [...s.log, entry] }))
      },

      // ── Notes / bluffs ──
      setGlobalNotes: (notes) => set({ globalNotes: notes }),
      addBluff: (roleId) => set((s) => ({ bluffs: [...new Set([...s.bluffs, roleId])] })),
      removeBluff: (roleId) => set((s) => ({ bluffs: s.bluffs.filter((b) => b !== roleId) })),

      // ── Fabled & Loric ──
      addStorytellerRole: (roleId) =>
        set((s) => ({ storytellerRoles: [...new Set([...s.storytellerRoles, roleId])] })),
      removeStorytellerRole: (roleId) =>
        set((s) => ({ storytellerRoles: s.storytellerRoles.filter((id) => id !== roleId) })),

      // ── Config ──
      setIconSource: (source) => set({ iconSource: source }),
      setIconBaseUrl: (url) => set({ iconBaseUrl: url }),

      // ── Role assignment ──
      randomizeRoles: () => {
        const { script, players } = get()
        if (!script || players.length === 0) return
        const comp = getTeamComposition(players.length)
        if (!comp) return

        const byTeam = {
          townsfolk: shuffle(script.roles.filter((r) => r.team === 'townsfolk')),
          outsider:  shuffle(script.roles.filter((r) => r.team === 'outsider')),
          minion:    shuffle(script.roles.filter((r) => r.team === 'minion')),
          demon:     shuffle(script.roles.filter((r) => r.team === 'demon')),
        }

        const picked = shuffle([
          ...byTeam.townsfolk.slice(0, comp.townsfolk),
          ...byTeam.outsider.slice(0, comp.outsiders),
          ...byTeam.minion.slice(0, comp.minions),
          ...byTeam.demon.slice(0, comp.demons),
        ])

        set({
          players: players.map((p, i) => {
            const role = picked[i]
            if (!role) return p
            const alignment: Alignment =
              role.team === 'townsfolk' || role.team === 'outsider' ? 'good' : 'evil'
            return { ...p, roleId: role.id, facadeRoleId: null, alignment }
          }),
        })
      },

      // ── Game control ──
      newGame: () => {
        useNightStore.getState().resetForDay(DEFAULT_STATE.day)
        set({ ...DEFAULT_STATE })
      },

      newGameKeepPlayersAndScript: () => {
        useNightStore.getState().resetForDay(DEFAULT_STATE.day)
        set((s) => ({
          ...DEFAULT_STATE,
          script: s.script,
          storytellerRoles: scriptStorytellerRoleIds(s.script),
          players: s.players.map((p) => ({
            ...p,
            isAlive: true,
            ghostVoteAvailable: true,
            reminders: [],
            notes: '',
            roleId: null,
            facadeRoleId: null,
            alignment: 'unknown',
          })),
          iconSource: s.iconSource,
          iconBaseUrl: s.iconBaseUrl,
        }))
      },

      exportGameState: () => JSON.stringify(get(), null, 2),

      importGameState: (json) => {
        try {
          const data = JSON.parse(json) as Partial<GameState>
          set((s) => ({ ...s, ...data }))
        } catch {
          throw new Error('Invalid game state JSON')
        }
      },
    }),
    {
      name: 'botc-game',
      version: 1,
      migrate: (persisted, version) => {
        const s = persisted as Partial<GameState>
        if (version < 1) {
          // v0 had only iconBaseUrl, defaulting to icons that were never part of the build
          const legacy = !s.iconBaseUrl || s.iconBaseUrl === '/assets/icons/Icon_'
          s.iconSource = legacy ? 'official' : 'custom'
          if (legacy) s.iconBaseUrl = ''
        }
        return s as GameState & GameActions
      },
    },
  ),
)
