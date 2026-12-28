import type { RoleBase, LoadedScript, ScriptMeta, Team } from '@/types'
import rolesDb from '@/data/roles.json'

const BASE_ROLES: RoleBase[] = rolesDb as RoleBase[]
const ROLE_MAP = new Map(BASE_ROLES.map((r) => [r.id, r]))

/** Ids found in older script files, for a character the official data lists under another id */
const RENAMED_IDS: Record<string, string> = { mephit: 'mezepheles' }

/** The id a character goes by today */
export function currentId(id: string): string {
  return RENAMED_IDS[id] ?? id
}

/**
 * The id a script file means. Script tools have written ids in more than one way over the
 * years (`fortune_teller`, `pit-hag`, `Fortune Teller`): one that only differs from an
 * official id by its case or its separators is that character. Any other id is left as it is
 * (homebrew characters, `_meta`, the steps of a night order).
 */
export function fileId(id: string): string {
  const exact = currentId(id)
  if (ROLE_MAP.has(exact)) return exact
  const bare = currentId(id.toLowerCase().replace(/[^a-z0-9]/g, ''))
  return ROLE_MAP.has(bare) ? bare : exact
}

const TEAMS: readonly Team[] = ['townsfolk', 'outsider', 'minion', 'demon', 'traveler', 'fabled', 'loric']

/**
 * The team of a script entry. The official schema writes « traveller », with two l's, where the
 * app says « traveler »: left as written, the character would belong to no team at all.
 */
function readTeam(raw: unknown): Team | undefined {
  if (typeof raw !== 'string') return undefined
  const team = raw.trim().toLowerCase()
  if (team === 'traveller') return 'traveler'
  return TEAMS.find((t) => t === team)
}

/** Jinxes of a script entry: the official schema's [{ id, reason }], or a { id: reason } record */
function readJinxes(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item !== 'object' || item === null) continue
      const { id, reason } = item as Record<string, unknown>
      if (typeof id === 'string' && typeof reason === 'string') out[fileId(id)] = reason
    }
  } else if (typeof raw === 'object' && raw !== null) {
    for (const [id, reason] of Object.entries(raw)) {
      if (typeof reason === 'string') out[fileId(id)] = reason
    }
  }
  return out
}

const readText = (raw: unknown) => (typeof raw === 'string' ? raw : undefined)
const readTexts = (raw: unknown) => (Array.isArray(raw) ? raw.map(String) : undefined)

const FIELD_READERS: Partial<Record<keyof RoleBase, (raw: unknown) => unknown>> = {
  name: readText,
  edition: readText,
  ability: readText,
  firstNightReminder: readText,
  otherNightReminder: readText,
  // Some files list several images: the first is the one shown
  image: (raw) => readText(Array.isArray(raw) ? raw.find(readText) : raw),
  reminders: readTexts,
  remindersGlobal: readTexts,
}

/**
 * The fields of a character the app did not write itself. One of the wrong type is left out: it
 * would break every screen that shows the character.
 */
function readFields(raw: object, id: string, warnings: string[]): Partial<RoleBase> {
  const out: Record<string, unknown> = { ...raw }
  for (const [field, read] of Object.entries(FIELD_READERS)) {
    if (out[field] === undefined || out[field] === null) continue
    out[field] = read(out[field])
    if (out[field] !== undefined) continue
    delete out[field]
    warnings.push(`"${id}": "${field}" could not be read and was left out`)
  }
  return out as Partial<RoleBase>
}

function readMeta(raw: object): Omit<ScriptMeta, 'id'> {
  const m = raw as Record<string, unknown>
  return {
    name: readText(m['name']),
    author: readText(m['author']),
    logo: readText(m['logo']),
    // The night order names characters by id, written like the rest of the file
    firstNight: readTexts(m['firstNight'])?.map(fileId),
    otherNight: readTexts(m['otherNight'])?.map(fileId),
  }
}

export interface ImportResult {
  script: LoadedScript
  warnings: string[]
}

/** Resolve a single script entry against the bundled database or treat as homebrew. */
function resolveEntry(
  entry: unknown,
  warnings: string[],
): RoleBase | null {
  if (typeof entry === 'string') {
    const found = ROLE_MAP.get(fileId(entry))
    if (!found) { warnings.push(`Unknown character id: "${entry}"`) }
    return found ?? null
  }
  if (typeof entry !== 'object' || entry === null) return null

  const obj = entry as Record<string, unknown>
  const id = fileId(String(obj['id'] ?? ''))

  // _meta entry handled separately
  if (id === '_meta') return null

  // Object with only an id — resolve against DB
  if (Object.keys(obj).filter((k) => k !== 'id').length === 0) {
    const found = ROLE_MAP.get(id)
    if (!found) { warnings.push(`Unknown character id: "${id}"`) }
    return found ?? null
  }

  // Homebrew / full object — use as-is, merging missing fields from DB
  const base = ROLE_MAP.get(id)
  const { jinxes: rawJinxes, team: rawTeam, ...rest } = obj
  const fields = readFields(rest, id, warnings)
  const jinxes = { ...base?.jinxes, ...readJinxes(rawJinxes) }
  // A team the app does not know is left as written: the entry is then listed under no team
  const team = readTeam(rawTeam) ?? (rawTeam === undefined ? undefined : rawTeam as Team)
  return {
    ...(base ?? {}),
    ...fields,
    name: fields.name ?? base?.name ?? id,
    ...(team === undefined ? {} : { team }),
    ...(Object.keys(jinxes).length > 0 ? { jinxes } : {}),
    id,
    custom: !base,
  } as RoleBase
}

/**
 * A stored script keeps its own copy of every character. A copy taken straight from the
 * database (the entry was only an id, so it has no `custom` flag) follows the database when
 * its data is corrected; homebrew characters, and entries that override an official one,
 * stay as they were imported, less what an older version let in and could not show.
 */
export function refreshScript(script: LoadedScript): LoadedScript {
  const seen = new Set<string>()
  const roles: RoleBase[] = []
  for (const stored of script.roles) {
    const known = 'custom' in stored ? undefined : ROLE_MAP.get(currentId(stored.id))
    const role = known ?? { ...readFields(stored, stored.id, []), name: readText(stored.name) ?? stored.id } as RoleBase
    if (seen.has(role.id)) continue
    seen.add(role.id)
    roles.push(role)
  }
  return { ...script, meta: readMeta(script.meta), roles }
}

export function importScriptJson(raw: unknown): ImportResult {
  if (!Array.isArray(raw)) {
    throw new Error('Script JSON must be an array')
  }

  const warnings: string[] = []
  let meta: Omit<ScriptMeta, 'id'> = {}
  const roles: RoleBase[] = []

  for (const entry of raw) {
    if (
      typeof entry === 'object' &&
      entry !== null &&
      (entry as Record<string, unknown>)['id'] === '_meta'
    ) {
      meta = readMeta(entry)
      continue
    }

    const resolved = resolveEntry(entry, warnings)
    if (resolved) roles.push(resolved)
  }

  const script: LoadedScript = {
    meta,
    roles,
    metaFirstNight: meta.firstNight,
    metaOtherNight: meta.otherNight,
  }

  return { script, warnings }
}

/** Parse a JSON string into a script, throwing on invalid JSON */
export function parseScriptFile(text: string): ImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('Invalid JSON — could not parse script file')
  }
  return importScriptJson(parsed)
}

// ─── Built-in base scripts ────────────────────────────────────────────────────

/** Teams printed on a base script, in display order. Travellers are listed apart. */
const SCRIPT_TEAMS: Team[] = ['townsfolk', 'outsider', 'minion', 'demon']

/**
 * Build a base script from the `edition` field of roles.json, so it cannot drift
 * from the database: team by team, in roles.json order within each team.
 */
function makePreset(edition: string, name: string): LoadedScript {
  const roles = SCRIPT_TEAMS.flatMap((team) =>
    BASE_ROLES.filter((r) => r.edition === edition && r.team === team),
  )
  return { meta: { name, author: 'The Pandemonium Institute' }, roles, metaFirstNight: undefined, metaOtherNight: undefined }
}

export const BASE_SCRIPTS: Record<string, LoadedScript> = {
  tb:  makePreset('tb',  'Trouble Brewing'),
  sv:  makePreset('snv', 'Sects & Violets'),
  bmr: makePreset('bmr', 'Bad Moon Rising'),
}

export { BASE_ROLES, ROLE_MAP }
