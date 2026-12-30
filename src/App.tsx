import { useEffect } from 'react'
import { setFlag, useUiStore } from '@/store/uiStore'
import { useInfoStore } from '@/store/infoStore'
import { loadBundledLocales } from '@/lib/loadBundledLocales'
import { loadBundledScripts } from '@/lib/loadBundledScripts'
import { PresentationMode } from '@/components/PlayerInfo/PresentationMode'
import { Grimoire } from '@/components/Grimoire/Grimoire'
import { ScriptManager } from '@/components/ScriptManager/ScriptManager'
import { NightRunner } from '@/components/NightRunner/NightRunner'
import { DayPhase } from '@/components/DayPhase/DayPhase'
import { CharacterLibrary } from '@/components/CharacterLibrary/CharacterLibrary'
import { ToolsPanel } from '@/components/Tools/ToolsPanel'
import { GameLog } from '@/components/GameLog/GameLog'
import { ErrorBoundary } from '@/components/Shell/ErrorBoundary'
import { AppHeader } from '@/components/Shell/AppHeader'
import { TabBar } from '@/components/Shell/TabBar'
import { EndgameNotice } from '@/components/ui/EndgameNotice'
import { LockScreen } from '@/components/Shell/GuestScreens'

export default function App() {
  const view = useUiStore((s) => s.view)
  const guest = useUiStore((s) => s.lock !== 'none')
  const presenting = useInfoStore((s) => s.isPresenting)
  const rolesHidden = useUiStore((s) => s.rolesHidden)
  // Where deaths are recorded. It names characters: not on a clock face shown with the roles hidden
  const showEndgame = view === 'night' || ((view === 'grimoire' || view === 'day') && !rolesHidden)

  useEffect(() => setFlag('botc-guest', guest || presenting), [guest, presenting])
  useEffect(() => setFlag('botc-hidden', rolesHidden), [rolesHidden])

  useEffect(() => {
    void loadBundledLocales()
    void loadBundledScripts()
  }, [])

  return (
    <div className="b-app">
      <AppHeader />

      <main className="min-h-0 overflow-hidden grid grid-rows-[auto_minmax(0,1fr)]">
        {showEndgame && <EndgameNotice />}
        <div className="row-start-2 min-h-0">
          <ErrorBoundary key={view}>
            {view === 'grimoire' && <Grimoire />}
            {view === 'script'   && <ScriptManager />}
            {view === 'night'    && <NightRunner />}
            {view === 'day'      && <DayPhase />}
            {view === 'library'  && <CharacterLibrary />}
            {view === 'tools'    && <ToolsPanel />}
            {view === 'log'      && <GameLog />}
          </ErrorBoundary>
        </div>
      </main>

      <TabBar />

      {/* Screens for the players, above everything */}
      <PresentationMode />
      <LockScreen />
    </div>
  )
}
