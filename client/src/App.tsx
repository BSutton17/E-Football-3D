import { useState } from 'react'
import { MainMenu } from './ui/MainMenu'
import { PlayScreen } from './ui/PlayScreen'
import { RotateScreen } from './ui/RotateScreen'
import { SettingsScreen } from './ui/SettingsScreen'

type Screen = 'menu' | 'settings' | 'free'

export function App() {
  const params = new URLSearchParams(location.search)
  const [screen, setScreen] = useState<Screen>(() => (params.get('start') === 'free' ? 'free' : 'menu'))
  return (
    <>
      {screen === 'menu' && (
        <MainMenu gameReady={false} onPlay={() => setScreen('free')} onSettings={() => setScreen('settings')} />
      )}
      {screen === 'settings' && <SettingsScreen onBack={() => setScreen('menu')} />}
      {screen === 'free' && <PlayScreen onQuit={() => setScreen('menu')} />}
      <RotateScreen />
    </>
  )
}
