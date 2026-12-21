import { useState } from 'react'
import {
  AlertTriangle, ClipboardList, Download, Eye, MessageSquareText, NotebookPen, RotateCcw, SlidersHorizontal,
  Trash2, Upload, VenetianMask, X,
} from 'lucide-react'
import { useGameStore } from '@/store/gameStore'
import { useUiStore } from '@/store/uiStore'
import type { ToolsTab } from '@/store/uiStore'
import { useLibraryStore } from '@/store/libraryStore'
import { useSettingsStore } from '@/store/settingsStore'
import { useInfoStore } from '@/store/infoStore'
import { useRolePool, useSeatCounts } from '@/hooks/useRolePool'
import { resolveRoleText } from '@/lib/roleResolution'
import { MAX_PLAYERS, getTeamComposition, getAllCompositions } from '@/lib/teamComposition'
import { MAX_BLUFFS, bluffChoices } from '@/lib/bluffs'
import { ROLE_MAP } from '@/lib/scriptImport'
import { CharacterIcon } from '@/components/ui/CharacterIcon'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { JinxList, useGameJinxes } from '@/components/ui/JinxList'
import { InfoComposer } from '@/components/PlayerInfo/InfoComposer'
import type { IconSource, RoleBase } from '@/types'

type Tab = ToolsTab

const TABS: { id: Tab; label: string; Icon: typeof Eye }[] = [
  { id: 'info', label: 'Player info', Icon: MessageSquareText },
  { id: 'bluffs', label: 'Bluffs', Icon: VenetianMask },
  { id: 'setup', label: 'Setup', Icon: ClipboardList },
  { id: 'config', label: 'Settings', Icon: SlidersHorizontal },
  { id: 'notes', label: 'Notes', Icon: NotebookPen },
]

export function ToolsPanel() {
  const tab = useUiStore((s) => s.toolsTab)
  const setTab = useUiStore((s) => s.setToolsTab)

  return (
    <div className="h-full flex flex-col">
      <div className="shrink-0 px-[var(--edge)] py-2.5 border-b border-gray-700 bg-[#10121b] overflow-x-auto">
        <div className="b-seg w-max min-w-full" role="tablist" aria-label="Tools">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => setTab(id)}>
              <Icon size={17} />{label}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-hidden">
        {tab === 'info'   && <InfoComposer />}
        {tab === 'bluffs' && <BluffsTab />}
        {tab === 'setup'  && <SetupTab />}
        {tab === 'config' && <ConfigTab />}
        {tab === 'notes'  && <NotesTab />}
      </div>
    </div>
  )
}

/** A setting row: title, explanation, and a switch */
function Lever({ checked, onChange, title, children }: Readonly<{
  checked: boolean
  onChange: (on: boolean) => void
  title: string
  children: React.ReactNode
}>) {
  return (
    <button type="button" role="switch" aria-checked={checked} className="b-pref" onClick={() => onChange(!checked)}>
      <span>
        <strong>{title}</strong>
        <small>{children}</small>
      </span>
      <span className="b-lever"><span /></span>
    </button>
  )
}

function SectionTitle({ children }: Readonly<{ children: React.ReactNode }>) {
  return <h3 className="font-display text-[26px] mb-1">{children}</h3>
}

function NotesTab() {
  const { globalNotes, setGlobalNotes } = useGameStore()
  return (
    <div className="h-full p-[var(--edge)] flex flex-col gap-2">
      <label htmlFor="st-notes" className="font-display text-[26px]">Storyteller notes</label>
      <textarea
        id="st-notes"
        value={globalNotes}
        onChange={(e) => setGlobalNotes(e.target.value)}
        placeholder="Anything worth remembering about this game…"
        className="flex-1 bg-gray-950 rounded-lg p-4 text-[15px] leading-relaxed border border-gray-600 outline-none focus:border-yellow-400 resize-none"
      />
      <p className="b-sub text-[13px]">Saved with the game on this device.</p>
    </div>
  )
}

function BluffsTab() {
  const { script, players, bluffs, addBluff, removeBluff } = useGameStore()
  const { editOverrides, locales, activeLocale } = useLibraryStore()

  // Good-team roles from the script that are not currently assigned to any player
  const goodRoles = bluffChoices(script, players)
  const full = bluffs.length >= MAX_BLUFFS

  return (
    <div className="h-full flex flex-col">
      <div className="px-[var(--edge)] py-4 border-b border-gray-700 shrink-0">
        <SectionTitle>Demon bluffs</SectionTitle>
        <p className="b-sub text-[14px]">
          Three good characters not in play, shown to the Demon. {bluffs.length} of {MAX_BLUFFS} chosen.
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          {bluffs.map((id) => {
            const role = script?.roles.find((r) => r.id === id) ?? ROLE_MAP.get(id)
            if (!role) return null
            const res = resolveRoleText(role, editOverrides, locales, activeLocale)
            return (
              <button key={id} onClick={() => removeBluff(id)} className="b-chip !pl-1.5" title="Remove bluff">
                <CharacterIcon role={role} size={28} />
                <span>{res.displayName}</span>
                <X size={15} className="x" />
              </button>
            )
          })}
          {bluffs.length === 0 && <p className="text-gray-500">None chosen yet.</p>}
        </div>
      </div>
      <div className="flex-1 scrollable px-[var(--edge)] py-4">
        <p className="b-eyebrow mb-2">{full ? 'Three chosen: remove one to pick another' : 'Tap to add or remove'}</p>
        <div className="b-menu">
          {goodRoles.map(({ role, believedBy }) => {
            const res = resolveRoleText(role, editOverrides, locales, activeLocale)
            const already = bluffs.includes(role.id)
            return (
              <button
                key={role.id}
                onClick={() => already ? removeBluff(role.id) : addBluff(role.id)}
                aria-pressed={already}
                disabled={full && !already}
                className={`disabled:opacity-40 ${already ? '!border-yellow-500 !bg-[#2a2420]' : ''}`}
              >
                <CharacterIcon role={role} size={36} />
                <span className="grow">
                  <b className="block font-semibold">{res.displayName}</b>
                  {believedBy.length > 0 ? (
                    <small className="block text-orange-300">{believedBy.join(', ')} thinks they are this character: a risky bluff.</small>
                  ) : (
                    <small className="block text-gray-400 truncate">{res.displayAbility}</small>
                  )}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function SetupTab() {
  const { script } = useGameStore()
  // Travellers sit at the table but are not on the setup sheet
  const { players: playerCount, travellers } = useSeatCounts()
  const comp = getTeamComposition(playerCount)
  const allComps = getAllCompositions()

  const setupRoles = script?.roles.filter((r) => r.setup) ?? []
  const jinxes = useGameJinxes()

  return (
    <div className="scrollable h-full px-[var(--edge)] py-5 space-y-7">
      <div>
        <SectionTitle>
          This game · {playerCount} players{travellers > 0 ? ` + ${travellers} Traveller${travellers === 1 ? '' : 's'}` : ''}
        </SectionTitle>
        {comp ? (
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: 'Townsfolk', value: comp.townsfolk, color: 'tone-townsfolk' },
              { label: 'Outsiders', value: comp.outsiders, color: 'tone-outsider' },
              { label: 'Minions', value: comp.minions, color: 'tone-minion' },
              { label: 'Demon', value: comp.demons, color: 'tone-demon' },
            ].map(({ label, value, color }) => (
              <div key={label} className="b-box items-center">
                <p className={`font-display text-[44px] leading-none ${color}`}>{value}</p>
                <p className="text-[13px] text-gray-400">{label}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-500">
            {playerCount > MAX_PLAYERS
              ? `The setup sheet stops at ${MAX_PLAYERS} players: the ${playerCount - MAX_PLAYERS} extra must play Travellers. Give them a Traveller character in the grimoire.`
              : 'Add at least 5 players to see the composition.'}
          </p>
        )}
      </div>

      {setupRoles.length > 0 && (
        <div>
          <p className="b-eyebrow mb-2"><AlertTriangle size={15} />Characters that change the setup</p>
          <div className="space-y-2">
            {setupRoles.map((r) => (
              <div key={r.id} className="b-box warn !flex-row items-center gap-3">
                <CharacterIcon role={r as RoleBase} size={36} />
                <span><b>{r.name}</b> <span className="text-gray-400 text-[14px]">· {(r as RoleBase).ability}</span></span>
              </div>
            ))}
          </div>
        </div>
      )}

      {jinxes.length > 0 && (
        <div>
          <p className="b-eyebrow mb-2"><AlertTriangle size={15} />Jinxes on this script</p>
          <JinxList jinxes={jinxes} />
        </div>
      )}

      <div>
        <p className="b-eyebrow mb-2">Full composition table</p>
        <table className="text-[14px] w-full border-collapse tabular-nums">
          <thead>
            <tr className="text-gray-500">
              <th className="text-left p-1.5">Players</th>
              <th className="p-1.5 tone-townsfolk">TF</th>
              <th className="p-1.5 tone-outsider">Out</th>
              <th className="p-1.5 tone-minion">Min</th>
              <th className="p-1.5 tone-demon">Dem</th>
            </tr>
          </thead>
          <tbody>
            {allComps.map(({ players: n, townsfolk, outsiders, minions, demons }) => (
              <tr key={n} className={`border-t border-gray-800 ${n === playerCount ? 'bg-[#2a2420] text-yellow-300' : ''}`}>
                <td className="p-1.5 font-medium">{n}</td>
                <td className="p-1.5 text-center text-blue-300">{townsfolk}</td>
                <td className="p-1.5 text-center text-cyan-300">{outsiders}</td>
                <td className="p-1.5 text-center text-orange-300">{minions}</td>
                <td className="p-1.5 text-center text-red-300">{demons}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const ICON_SOURCES: { value: IconSource; label: string; hint: string }[] = [
  { value: 'official', label: 'Official', hint: 'Current art hosted by The Pandemonium Institute (release.botc.app).' },
  { value: 'alternate', label: 'Alternate art', hint: 'Playtest art collection from github.com/tomozbot/botc-icons.' },
  { value: 'custom', label: 'Custom URL', hint: 'Your own folder of <role_id>.png files.' },
]

function ConfigTab() {
  const { iconSource, setIconSource, iconBaseUrl, setIconBaseUrl, exportGameState, importGameState, newGame, newGameKeepPlayersAndScript } =
    useGameStore()
  const settings = useSettingsStore()
  const presentDraft = useInfoStore((s) => s.presentDraft)
  const pool = useRolePool()
  const [urlDraft, setUrlDraft] = useState(iconBaseUrl)
  const [confirmNew, setConfirmNew] = useState<'full' | 'keep' | null>(null)
  const [importError, setImportError] = useState<string | null>(null)

  const handleImportGame = async (file: File) => {
    setImportError(null)
    try {
      const text = await file.text()
      importGameState(text)
    } catch (e) {
      setImportError(e instanceof Error ? e.message : String(e))
    }
  }

  /** Try the role card on a sample character */
  const previewRole = () => {
    const sample = pool.find((r) => r.id === 'fortuneteller') ?? pool.find((r) => r.team === 'townsfolk')
    if (sample) presentDraft([{ kind: 'statement', key: 'you_are' }, { kind: 'character', roleId: sample.id }], 'Example')
  }

  const lockSummary = settings.lockAfterReveal
    ? settings.confirmUnlock ? 'Two steps before the grimoire opens again.' : 'One step: the « For the Storyteller » screen.'
    : settings.confirmUnlock ? 'Only the confirmation is asked.' : 'Straight back to the grimoire: characters show at once.'

  return (
    <div className="scrollable h-full px-[var(--edge)] py-5 space-y-8">
      <section>
        <SectionTitle>Presentation</SectionTitle>
        <Lever checked={settings.showRoleAbility} onChange={settings.setShowRoleAbility} title="Show the role's ability">
          When you show a player their character, also show its ability text under the name.
        </Lever>
        <button className="b-btn outline small mt-1" onClick={previewRole}>
          <Eye size={17} />Try it
        </button>
      </section>

      <section>
        <SectionTitle>After the players have looked</SectionTitle>
        <Lever checked={settings.lockAfterReveal} onChange={settings.setLockAfterReveal} title="« For the Storyteller » screen">
          Once the info is hidden, show a neutral screen. Tap « I&rsquo;m the Storyteller » to go on.
        </Lever>
        <Lever checked={settings.confirmUnlock} onChange={settings.setConfirmUnlock} title="Confirm before opening the grimoire">
          Ask once more before characters and private notes are shown again.
        </Lever>
        <p className="b-sub text-[14px] mt-1">{lockSummary}</p>
      </section>

      <section>
        <SectionTitle>Character icons</SectionTitle>
        <div className="b-seg w-max max-w-full my-2" role="group" aria-label="Icon source">
          {ICON_SOURCES.map(({ value, label }) => (
            <button key={value} aria-pressed={iconSource === value} onClick={() => setIconSource(value)}>
              {label}
            </button>
          ))}
        </div>
        <p className="b-sub text-[14px]">
          {ICON_SOURCES.find((s) => s.value === iconSource)?.hint} If an icon is missing, the other sources are
          tried, then the character&rsquo;s initials.
        </p>
        {iconSource === 'custom' && (
          <div className="mt-3">
            <label htmlFor="icon-url" className="b-eyebrow mb-1.5">Custom icon base URL</label>
            <div className="flex gap-2">
              <input
                id="icon-url"
                type="text"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                className="flex-1 bg-gray-950 rounded-lg px-3 min-h-[44px] border border-gray-600 outline-none focus:border-yellow-400"
              />
              <button onClick={() => setIconBaseUrl(urlDraft)} className="b-btn next small">Save</button>
            </div>
            <p className="b-sub text-[13px] mt-1">Icons are loaded as: base URL + role id + &ldquo;.png&rdquo;</p>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <SectionTitle>Game file</SectionTitle>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              const data = exportGameState()
              const blob = new Blob([data], { type: 'application/json' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a'); a.href = url; a.download = 'botc-game.json'; a.click()
              URL.revokeObjectURL(url)
            }}
            className="b-btn"
          >
            <Download size={18} />Export game
          </button>
          <label className="b-btn cursor-pointer">
            <Upload size={18} />Import game
            <input type="file" accept=".json" className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleImportGame(f); e.target.value = '' }} />
          </label>
        </div>
        {importError && <p className="text-[14px] text-orange-400">{importError}</p>}
      </section>

      <section className="space-y-2">
        <SectionTitle>New game</SectionTitle>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => setConfirmNew('keep')} className="b-btn">
            <RotateCcw size={18} />Keep players &amp; script
          </button>
          <button onClick={() => setConfirmNew('full')} className="b-btn danger">
            <Trash2 size={18} />Full reset
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmNew === 'full'}
        onCancel={() => setConfirmNew(null)}
        onConfirm={() => { newGame(); setConfirmNew(null) }}
        title="New game"
        message="Reset everything? All players, assignments, and logs will be cleared."
        confirmLabel="Reset"
        danger
      />
      <ConfirmDialog
        open={confirmNew === 'keep'}
        onCancel={() => setConfirmNew(null)}
        onConfirm={() => { newGameKeepPlayersAndScript(); setConfirmNew(null) }}
        title="New game"
        message="Keep players and script, but reset all roles, tokens, and notes?"
        confirmLabel="Reset"
        danger
      />
    </div>
  )
}
