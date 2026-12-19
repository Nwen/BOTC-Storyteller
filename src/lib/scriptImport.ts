import type { RoleBase, LoadedScript, ScriptMeta, Team } from '@/types'
import rolesDb from '@/data/roles.json'

const BASE_ROLES: RoleBase[] = rolesDb as RoleBase[]
const ROLE_MAP = new Map(BASE_ROLES.map((r) => [r.id, r]))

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
    const found = ROLE_MAP.get(entry)
    if (!found) { warnings.push(`Unknown character id: "${entry}"`) }
    return found ?? null
  }
  if (typeof entry !== 'object' || entry === null) return null

  const obj = entry as Record<string, unknown>
  const id = String(obj['id'] ?? '')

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
  return { ...(base ?? {}), ...(obj as Partial<RoleBase>), id, custom: !base } as RoleBase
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
      const m = entry as ScriptMeta
      meta = {
        name: m.name,
        author: m.author,
        logo: m.logo,
        firstNight: m.firstNight,
        otherNight: m.otherNight,
      }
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
