import { useEffect } from 'react'
import { setGuestFlag, useUiStore } from '@/store/uiStore'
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
import { AppHeader } from '@/components/Shell/AppHeader'
import { TabBar } from '@/components/Shell/TabBar'
import { LockScreen, TableView } from '@/components/Shell/GuestScreens'

export default function App() {
  const view = useUiStore((s) => s.view)
  const guest = useUiStore((s) => s.publicView || s.lock !== 'none')
  const presenting = useInfoStore((s) => s.isPresenting)

  useEffect(() => setGuestFlag(guest || presenting), [guest, presenting])

  useEffect(() => {
    void loadBundledLocales()
    void loadBundledScripts()
  }, [])

  return (
    <div className="b-app">
      <AppHeader />

      <main className="min-h-0 overflow-hidden">
        {view === 'grimoire' && <Grimoire />}
        {view === 'script'   && <ScriptManager />}
        {view === 'night'    && <NightRunner />}
        {view === 'day'      && <DayPhase />}
        {view === 'library'  && <CharacterLibrary />}
        {view === 'tools'    && <ToolsPanel />}
        {view === 'log'      && <GameLog />}
      </main>

      <TabBar />

      {/* Screens for the players, above everything */}
      <TableView />
      <PresentationMode />
      <LockScreen />
    </div>
  )
}
