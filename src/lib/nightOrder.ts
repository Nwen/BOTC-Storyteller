import type { RoleBase, NightActor, NightStep, LoadedScript, Player } from '@/types'
import { isStorytellerTeam } from './storytellerRoles'
import { actedFacadeId } from './facadeRoles'

const SPECIAL_STEPS = {
  dusk:       'Dusk',
  minioninfo: 'Minion info',
  demoninfo:  'Demon info',
  dawn:       'Dawn',
} as const

type SpecialId = keyof typeof SPECIAL_STEPS
type InfoId = 'minioninfo' | 'demoninfo'

const SPECIAL_IDS = Object.keys(SPECIAL_STEPS) as SpecialId[]
const isSpecialId = (id: string): id is SpecialId => (SPECIAL_IDS as string[]).includes(id)

/**
 * Position of Minion info and Demon info on the official first-night sheet
 * (`firstNight` list of nightsheet.json), the same scale as `firstNight` in roles.json.
 * Characters numbered below wake before them (Kazali, Lord of Typhon, Boffin…),
 * Snitch, Lunatic and Summoner wake between the two.
 */
const FIRST_NIGHT_INFO_POSITION: Record<InfoId, number> = {
  minioninfo: 19,
  demoninfo:  23,
}

/**
 * Night steps that do not wake the character's own player, as their night reminder says.
 * « demon » and « minions »: they are woken to learn about the character, whose player stays
 * asleep. « none »: a note to the Storyteller, who wakes nobody or someone the app cannot
 * name (a neighbour, a chosen player, the evil team under a condition).
 * A step that wakes its own player under a condition (Ravenkeeper, Sage) is not listed.
 */
export const WAKES_INSTEAD: Record<'first' | 'other', Readonly<Record<string, NonNullable<NightStep['wakes']>>>> = {
  first: {
    king: 'demon', marionette: 'demon',
    damsel: 'minions', snitch: 'minions', lilmonsta: 'minions',
    magician: 'none', poppygrower: 'none', lordoftyphon: 'none', xaan: 'none', leviathan: 'none', vizier: 'none',
    barista: 'none',
  },
  other: {
    lilmonsta: 'minions',
    // Someone else may be woken: read the reminder
    barber: 'none', hatter: 'none', poppygrower: 'none', mezepheles: 'none', farmer: 'none', riot: 'none',
    barista: 'none', cacklejack: 'none',
    // The Storyteller acts alone
    xaan: 'none', princess: 'none', legion: 'none', yaggababble: 'none', gossip: 'none', sweetheart: 'none',
    plaguedoctor: 'none', banshee: 'none', tinker: 'none', moonchild: 'none', grandmother: 'none', leviathan: 'none',
  },
}

/** Below this many players (Travellers not counted) the evil team is not told who is who, and gets no bluffs */
export const MIN_PLAYERS_FOR_INFO = 7

function specialStep(id: SpecialId): NightStep {
  return { type: 'special', id, label: SPECIAL_STEPS[id], reminder: '' }
}

/** Player characters, with Minion info and Demon info at their place on the first night */
type PlayerSequence = (RoleBase | InfoId)[]

/** Build the first-night or other-night order from in-play roles and meta overrides. */
export function buildNightOrder(
  night: 'first' | 'other',
  script: LoadedScript,
  players: Player[],
  allRoles: RoleBase[],
  includeAll = false,
  /** Fabled & Loric in play (GameState.storytellerRoles) */
  storytellerRoleIds: string[] = [],
): NightStep[] {
  const roleField = night === 'first' ? 'firstNight' : 'otherNight'
  const reminderField = night === 'first' ? 'firstNightReminder' : 'otherNightReminder'

  // Characters actually in play, and those a Drunk or a Marionette believes they are:
  // they wake at that character's place, or not waking them gives them away
  const inPlayIds = new Set([
    ...players.flatMap((p) => [p.roleId, actedFacadeId(p.roleId, p.facadeRoleId)]).filter((id): id is string => !!id),
    ...storytellerRoleIds,
  ])
  const isShown = (r: RoleBase) => includeAll || inPlayIds.has(r.id)

  const metaOrder = night === 'first' ? script.metaFirstNight : script.metaOtherNight
  const roleById = new Map(allRoles.map((r) => [r.id, r]))
  const scriptIds = new Set(script.roles.map((r) => r.id))
  const number = (r: RoleBase) => r[roleField] ?? 0

  // In play without being on the script: Fabled the Storyteller brought in, and the characters
  // of players seated from the whole library (a Traveller, most of the time)
  const offScript = [...inPlayIds]
    .filter((id) => !scriptIds.has(id))
    .map((id) => roleById.get(id))
    .filter((r): r is RoleBase => r !== undefined)

  // Minion info and Demon info: skipped in a game of 5 or 6. Shown while nobody is seated yet,
  // and on the full sheet.
  const seated = players.filter((p) => !p.roleId || roleById.get(p.roleId)?.team !== 'traveler').length
  const withInfo = night === 'first' && (includeAll || seated === 0 || seated >= MIN_PLAYERS_FOR_INFO)

  // Fabled & Loric act right after dusk, before every player character (official night sheet)
  let storytellerRoles: RoleBase[]
  let sequence: PlayerSequence

  if (metaOrder) {
    // Explicit order from the script's _meta, always resolved against the full (translated) role pool
    const listed: PlayerSequence = []
    for (const id of metaOrder) {
      if (isSpecialId(id)) {
        if (night === 'first' && (id === 'minioninfo' || id === 'demoninfo')) listed.push(id)
        continue
      }
      const role = roleById.get(id)
      if (role && isShown(role)) listed.push(role)
    }
    // Left out of the list (from outside the script, or forgotten by its author): each goes before
    // the first listed step numbered after it
    const wakers = [...script.roles.filter(isShown).map((r) => roleById.get(r.id) ?? r), ...offScript]
    for (const role of wakers) {
      if (number(role) === 0 || listed.includes(role)) continue
      const at = listed.findIndex((e) => (typeof e === 'string' ? FIRST_NIGHT_INFO_POSITION[e] : number(e)) > number(role))
      listed.splice(at === -1 ? listed.length : at, 0, role)
    }
    storytellerRoles = listed.filter((e): e is RoleBase => typeof e !== 'string' && isStorytellerTeam(e.team))
    sequence = listed.filter((e) => typeof e === 'string' || !isStorytellerTeam(e.team))
    if (night === 'first') {
      // Not listed: Minion info opens the player characters, Demon info follows it
      if (!sequence.includes('minioninfo')) sequence.unshift('minioninfo')
      if (!sequence.includes('demoninfo')) sequence.splice(sequence.indexOf('minioninfo') + 1, 0, 'demoninfo')
    }
  } else {
    const ordered = [...script.roles.filter(isShown), ...offScript]
      .map((r) => roleById.get(r.id) ?? r)
      .filter((r) => number(r) > 0)
      .sort((a, b) => number(a) - number(b))
    storytellerRoles = ordered.filter((r) => isStorytellerTeam(r.team))
    sequence = []
    // On the first night, each info step goes before the first character numbered after it
    const pending: InfoId[] = night === 'first' ? ['minioninfo', 'demoninfo'] : []
    for (const role of ordered.filter((r) => !isStorytellerTeam(r.team))) {
      while (pending.length > 0 && (role.firstNight ?? 0) > FIRST_NIGHT_INFO_POSITION[pending[0]!]) {
        sequence.push(pending.shift()!)
      }
      sequence.push(role)
    }
    sequence.push(...pending)
  }
  if (!withInfo) sequence = sequence.filter((e) => typeof e !== 'string')

  /** Who a character's step is about: its holders, and the players who only believe they hold it */
  const actorsOf = (roleId: string): NightActor[] =>
    players.flatMap((p) => {
      const believes = p.roleId !== roleId && actedFacadeId(p.roleId, p.facadeRoleId) === roleId
      if (p.roleId !== roleId && !believes) return []
      const actor: NightActor = { playerId: p.id, name: p.name, dead: !p.isAlive }
      if (believes && p.roleId) actor.realRole = roleById.get(p.roleId)?.name ?? p.roleId
      return [actor]
    })

  const steps: NightStep[] = [specialStep('dusk')]

  for (const role of storytellerRoles) {
    steps.push({ type: 'role', id: role.id, label: role.name, reminder: role[reminderField] ?? '' })
  }

  for (const entry of sequence) {
    if (typeof entry === 'string') {
      steps.push(specialStep(entry))
      continue
    }
    const wakes = WAKES_INSTEAD[night][entry.id]
    steps.push({
      type: 'role',
      id: entry.id,
      label: entry.name,
      reminder: entry[reminderField] ?? '',
      actors: actorsOf(entry.id),
      ...(wakes ? { wakes } : {}),
    })
  }

  steps.push(specialStep('dawn'))

  return steps
}
