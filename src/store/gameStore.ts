import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { nanoid } from '@/lib/nanoid'
import { dealRoles, type Deal } from '@/lib/deal'
import { MAX_BLUFFS } from '@/lib/bluffs'
import { alignmentAfterRoleChange, naturalAlignment } from '@/lib/alignment'
import { ROLE_MAP, currentId, refreshScript } from '@/lib/scriptImport'
import { scriptStorytellerRoleIds } from '@/lib/storytellerRoles'
import { phaseLabel } from '@/lib/phaseLabel'
import { countYesVotes, isExile, isNomination, onTheBlock, thresholdFor, voteOutcome } from '@/lib/voteLogic'
import { useNightStore } from './nightStore'
import { useLibraryStore } from './libraryStore'
import type {
  GameState, GamePhase, Player, Nomination, VoteChoice, LogEntry, LogEntryKind,
  LoadedScript, Alignment, ReminderToken, IconSource,
} from '@/types'

/** What « Deal at random » did, for the Storyteller to check */
export interface DealReport extends Deal {
  /** Seats left out of the deal: they already hold a Traveller */
  travellers: number
  /** Seats left without a character: the script has too few of a team */
  unfilled: number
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
  /** Call for the exile of a Traveller: not a nomination, anyone may call, even a dead player */
  callExile: (callerId: string, travellerId: string) => void
  recordVote: (nominationId: string, playerId: string, choice: VoteChoice) => void
  /** Correct the count of an open vote by hand (Bureaucrat, Thief…) */
  adjustVote: (nominationId: string, delta: number) => void
  /** End a vote: freeze its yes votes and threshold, log what it did to the block. An exile takes effect at once. */
  closeVote: (nominationId: string) => void
  /** Execute this nominee (the one on the block) */
  executeNominee: (nominationId: string) => void
  /** Execute a player without a vote (Virgin, Judge, Vizier…): it is the day's execution all the same */
  executePlayer: (playerId: string) => void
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
  /** Deal the script to the seats that hold no Traveller. Null when there is no composition for that many players. */
  randomizeRoles: () => DealReport | null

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

/** A character's team: the script's own copy first (it can redefine an official character), then the library's homebrew */
function teamOf(script: LoadedScript | null, roleId: string | null) {
  if (!roleId) return undefined
  const role = script?.roles.find((r) => r.id === roleId)
    ?? useLibraryStore.getState().customRoles.find((r) => r.id === roleId)
    ?? ROLE_MAP.get(roleId)
  return role?.team
}

/**
 * A stored game carries a copy of its script's characters: bring them up to date with the
 * database, and follow a character whose id changed since.
 */
function upToDate(stored: Partial<GameState>): Partial<GameState> {
  return {
    ...stored,
    ...(stored.script ? { script: refreshScript(stored.script) } : {}),
    ...(stored.players
      ? {
          players: stored.players.map((p) => ({
            ...p,
            roleId: p.roleId ? currentId(p.roleId) : p.roleId,
            ...(p.facadeRoleId ? { facadeRoleId: currentId(p.facadeRoleId) } : {}),
          })),
        }
      : {}),
  }
}

/** What the screens need to open a game: a file without it is another kind of file, or a damaged one */
function isGame(data: unknown): data is Partial<GameState> & Pick<GameState, 'phase' | 'day' | 'players'> {
  if (typeof data !== 'object' || data === null) return false
  const g = data as Record<string, unknown>
  const lists = [g['nominations'], g['log'], g['bluffs'], g['storytellerRoles']]
  return (g['phase'] === 'setup' || PHASE_CYCLE.includes(g['phase'] as GamePhase))
    && typeof g['day'] === 'number'
    && lists.every((l) => l === undefined || Array.isArray(l))
    && Array.isArray(g['players'])
    && (g['players'] as (Partial<Player> | null)[]).every((p) =>
      typeof p?.id === 'string' && typeof p.name === 'string' && typeof p.isAlive === 'boolean' && Array.isArray(p.reminders))
}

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
        set((s) => ({ players: s.players.filter((p) => p.id !== id).map((p, seatIndex) => ({ ...p, seatIndex })) })),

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
          players: s.players.map((p) => {
            if (p.id !== id || p.roleId === roleId) return p
            return {
              ...p,
              roleId,
              // A façade belongs to the role it was picked for: another role starts without one
              facadeRoleId: null,
              alignment: alignmentAfterRoleChange(p.alignment, teamOf(s.script, p.roleId), s.phase !== 'setup'),
            }
          }),
          // A character in play is no longer a bluff
          bluffs: s.bluffs.filter((b) => b !== roleId),
        })),

      setPlayerFacadeRole: (id, roleId) =>
        set((s) => ({
          players: s.players.map((p) => p.id === id ? { ...p, facadeRoleId: roleId } : p),
        })),

      setPlayerAlignment: (id, alignment) =>
        set((s) => ({ players: s.players.map((p) => p.id === id ? { ...p, alignment } : p) })),

      killPlayer: (id) => {
        const player = get().players.find((p) => p.id === id)
        // Executing or exiling someone already dead changes nothing
        if (!player?.isAlive) return
        set((s) => ({
          players: s.players.map((p) => p.id === id ? { ...p, isAlive: false } : p),
        }))
        get().addLogEntry('player_death', `${player.name} died`)
      },

      // Back to life: the vote token comes back with it, for the next time they die
      revivePlayer: (id) =>
        set((s) => ({
          players: s.players.map((p) => p.id === id ? { ...p, isAlive: true, ghostVoteAvailable: true } : p),
        })),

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

      callExile: (callerId, travellerId) => {
        const { players } = get()
        const caller = players.find((p) => p.id === callerId)
        const traveller = players.find((p) => p.id === travellerId)
        if (!caller || !traveller) return
        const call: Nomination = {
          id: nanoid(),
          kind: 'exile',
          nominatorId: callerId,
          nomineeId: travellerId,
          votes: {},
          isResolved: false,
          executed: false,
        }
        set((s) => ({ nominations: [...s.nominations, call] }))
        get().addLogEntry('nomination', `${caller.name} called for the exile of ${traveller.name}`)
      },

      recordVote: (nominationId, playerId, choice) =>
        set((s) => ({
          nominations: s.nominations.map((n) =>
            n.id === nominationId
              ? { ...n, votes: { ...n.votes, [playerId]: choice } }
              : n,
          ),
        })),

      adjustVote: (nominationId, delta) =>
        set((s) => ({
          nominations: s.nominations.map((n) =>
            n.id === nominationId && isNomination(n) && !n.isResolved
              ? { ...n, adjust: (n.adjust ?? 0) + delta }
              : n,
          ),
        })),

      closeVote: (nominationId) => {
        const { nominations, players } = get()
        const nom = nominations.find((n) => n.id === nominationId)
        if (!nom || nom.isResolved) return
        const yes = countYesVotes(nom, players)
        const threshold = thresholdFor(nom, players)
        const nominee = players.find((p) => p.id === nom.nomineeId)?.name ?? '?'
        if (isExile(nom)) {
          // Not a vote: no token is spent, the block is untouched, and the Traveller dies at once
          const exiled = yes >= threshold
          set((s) => ({
            nominations: s.nominations.map((n) =>
              n.id === nominationId ? { ...n, isResolved: true, yesCount: yes, threshold, exiled } : n,
            ),
          }))
          get().addLogEntry('vote_result', exiled
            ? `${nominee} is exiled (${yes} of ${players.length} players)`
            : `Exile of ${nominee} fails: ${yes}, ${threshold} needed`)
          if (exiled) get().killPlayer(nom.nomineeId)
          return
        }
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

      executePlayer: (playerId) => {
        const { nominations, players } = get()
        const player = players.find((p) => p.id === playerId)
        if (!player || nominations.some((n) => n.executed)) return
        const execution: Nomination = {
          id: nanoid(),
          kind: 'direct',
          nominatorId: '',
          nomineeId: playerId,
          votes: {},
          isResolved: true,
          executed: true,
        }
        set((s) => ({ nominations: [...s.nominations, execution] }))
        get().killPlayer(playerId)
        get().addLogEntry('execution', `${player.name} was executed without a vote${player.isAlive ? '' : ' (already dead)'}`)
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
      addBluff: (roleId) =>
        set((s) => (s.bluffs.includes(roleId) || s.bluffs.length >= MAX_BLUFFS ? s : { bluffs: [...s.bluffs, roleId] })),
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
        if (!script || players.length === 0) return null
        // Travellers are not on the setup sheet: they keep their character and their seat is not dealt
        const seats = players.filter((p) => teamOf(script, p.roleId) !== 'traveler')
        const deal = dealRoles(script.roles, seats.length)
        if (!deal) return null

        const dealt = new Map(seats.map((p, i) => [p.id, deal.roles[i]]))
        set({
          players: players.map((p) => {
            if (!dealt.has(p.id)) return p
            const role = dealt.get(p.id)
            if (!role) return { ...p, roleId: null, facadeRoleId: null, alignment: 'unknown' }
            return { ...p, roleId: role.id, facadeRoleId: null, alignment: naturalAlignment(role.team) ?? 'unknown' }
          }),
          // The bluffs were chosen for the previous deal: some would now be in play
          bluffs: [],
        })
        return { ...deal, travellers: players.length - seats.length, unfilled: seats.length - deal.roles.length }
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
        let data: unknown
        try {
          data = JSON.parse(json)
        } catch {
          throw new Error('This file could not be read: it is not JSON. The current game is unchanged.')
        }
        if (!isGame(data)) {
          throw new Error('This is not a complete game file (from « Export game »). The current game is unchanged.')
        }
        const game = upToDate(data)
        useNightStore.getState().resetForDay(data.day)
        set((s) => ({ ...DEFAULT_STATE, iconSource: s.iconSource, iconBaseUrl: s.iconBaseUrl, ...game }))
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
      merge: (persisted, current) => ({ ...current, ...upToDate((persisted ?? {}) as Partial<GameState>) }),
    },
  ),
)
