import type { Pos } from '@efb/sim'
import { useState } from 'react'
import type { NetRunner } from './net/NetRunner'
import { clearSession, disconnect } from './net/connection'
import { GameScreen } from './ui/GameScreen'
import { OnlineLobby } from './ui/OnlineLobby'
import { MainMenu } from './ui/MainMenu'
import { PlayScreen } from './ui/PlayScreen'
import { PositionPicker, savedSetup, type GameSetup } from './ui/PositionPicker'
import { RotateScreen } from './ui/RotateScreen'
import { UnfoldScreen } from './ui/UnfoldScreen'
import { SettingsScreen } from './ui/SettingsScreen'

type Screen = 'menu' | 'settings' | 'free' | 'pick' | 'game' | 'online' | 'netgame'

export function App() {
  const params = new URLSearchParams(location.search)
  const start = params.get('start')
  const [screen, setScreen] = useState<Screen>(() => (start === 'free' ? 'free' : start === 'game' ? 'game' : start === 'pick' ? 'pick' : start === 'online' ? 'online' : 'menu'))
  const [net, setNet] = useState<NetRunner | null>(null)
  const [setup, setSetup] = useState<GameSetup>(() => {
    const saved = savedSetup()
    return {
      ...saved,
      offPos: (params.get('off') as Pos) || saved.offPos,
      defPos: (params.get('def') as Pos) || saved.defPos,
      // Dev/tests: ?home=BUF&away=KC.
      ...(params.get('home') ? { mine: params.get('home')!, home: true } : {}),
      ...(params.get('away') ? { opp: params.get('away')! } : {}),
      // Dev/tests: ?home=CIN&uni=alt-2-white-bengal dresses the home team in that set (D85).
      ...(params.get('home') && params.get('uni') ? { uni: { ...saved.uni, [params.get('home')!]: params.get('uni')! } } : {}),
    }
  })
  return (
    <>
      {screen === 'menu' && (
        <MainMenu
          setup={setup}
          onPlay={(c) => {
            if (c.kind === 'now') setSetup(savedSetup())
            setScreen(c.kind === 'game' ? 'pick' : c.kind === 'now' ? 'game' : c.kind === 'online' ? 'online' : 'free')
          }}
          onSettings={() => setScreen('settings')}
        />
      )}
      {screen === 'settings' && <SettingsScreen onBack={() => setScreen('menu')} />}
      {screen === 'free' && <PlayScreen onQuit={() => setScreen('menu')} />}
      {screen === 'pick' && (
        <PositionPicker
          onBack={() => setScreen('menu')}
          onStart={(g) => {
            setSetup(g)
            setScreen('game')
          }}
        />
      )}
      {screen === 'game' && <GameScreen setup={setup} onQuit={() => setScreen('menu')} />}
      {screen === 'online' && (
        <OnlineLobby
          onBack={() => setScreen('menu')}
          onStart={(r) => {
            setNet(r)
            setScreen('netgame')
          }}
        />
      )}
      {screen === 'netgame' && net && (
        <GameScreen
          setup={setup}
          net={net}
          onQuit={() => {
            clearSession()
            disconnect()
            setNet(null)
            setScreen('menu')
          }}
        />
      )}
      <RotateScreen />
      <UnfoldScreen />
    </>
  )
}
