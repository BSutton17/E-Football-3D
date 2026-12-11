import { newFreeRoam } from '@efb/sim'
import { useEffect, useMemo, useState } from 'react'
import { GameRunner } from '../game/runner'
import { input } from '../input/InputManager'
import { Scene } from '../render/Scene'
import { codeLabel, getSettings, isTouchDevice, updateSettings, useSettings } from '../settings'
import { DevOverlay, StaminaBar } from './Hud'
import { SettingsScreen } from './SettingsScreen'
import { TouchControls, type TouchButton } from './TouchControls'

const FREE_BUTTONS: TouchButton[] = [
  { id: 'sprint', label: 'SPRINT', cls: 'b-sprint' },
  { id: 'jump', label: 'JUMP', cls: 'b-jump' },
  { id: 'dive', label: 'DIVE', cls: 'b-dive' },
  { id: 'jukeLeft', label: '◀ JUKE', cls: 'b-jl' },
  { id: 'jukeRight', label: 'JUKE ▶', cls: 'b-jr' },
  { id: 'stiffArm', label: 'STIFF', cls: 'b-stiff' },
]

export function PlayScreen({ onQuit }: { onQuit: () => void }) {
  const settings = useSettings()
  const touch = useMemo(isTouchDevice, [])
  const runner = useMemo(() => new GameRunner(newFreeRoam(Date.now() >>> 0, 'WR', true)), [])
  const [paused, setPaused] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [third, setThird] = useState(settings.thirdPerson)
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const [locked, setLocked] = useState(false)

  useEffect(() => {
    const p = runner.state.players.find((q) => q.id === runner.state.humanId)
    input.yaw = p?.lookYaw ?? 0
    input.pitch = -0.05
    runner.getInput = () => input.sample()
  }, [runner])

  useEffect(() => {
    if (!canvas) return
    input.attach(canvas)
    // Free roam: the view is always mouse-locked (the first click locks it).
    input.wantLock = !touch
    input.onUi = (a) => {
      if (a === 'pause') setPaused((v) => !v)
      if (a === 'camera') setThird((v) => !v)
      if (a === 'minimap') updateSettings({ minimap: !getSettings().minimap })
    }
    const onLock = () => {
      const isLocked = document.pointerLockElement === canvas
      setLocked(isLocked)
      // Leaving pointer lock (Esc) pauses on desktop.
      if (!isLocked && !input.takeReleasing() && !touch) setPaused(true)
    }
    document.addEventListener('pointerlockchange', onLock)
    return () => {
      document.removeEventListener('pointerlockchange', onLock)
      input.detach()
    }
  }, [canvas, touch])

  useEffect(() => {
    input.refreshBindings()
  }, [settings.keybinds])

  useEffect(() => {
    runner.paused = paused || showSettings
    input.enabled = !runner.paused
    input.wantLock = !runner.paused && !touch
    if (runner.paused) input.releaseLock()
  }, [paused, showSettings, runner])

  const kb = settings.keybinds
  const resume = () => {
    setPaused(false)
    if (!touch) input.requestLock()
  }

  return (
    <div className="play">
      <Scene runner={runner} thirdPerson={third} onCanvas={setCanvas} />
      {!third && <div className="crosshair" />}
      <StaminaBar runner={runner} />
      <DevOverlay runner={runner} showFps={settings.showFps} />
      {!touch && !locked && !paused && (
        <div className="click-to-play">Click to play</div>
      )}
      {!touch && locked && (
        <div className="keys-hint">
          {codeLabel(kb.forward[0])}{codeLabel(kb.left[0])}{codeLabel(kb.back[0])}{codeLabel(kb.right[0])} move ·{' '}
          {codeLabel(kb.sprint[0])} sprint · {codeLabel(kb.jukeLeft[0])}/{codeLabel(kb.jukeRight[0])} juke (double-tap spin) ·{' '}
          {codeLabel(kb.jump[0])} jump · {codeLabel(kb.dive[0])} dive · {codeLabel(kb.stiffArm[0])} stiff arm ·{' '}
          {codeLabel(kb.camera[0])} camera · {codeLabel(kb.pause[0])} pause
        </div>
      )}
      {touch && !paused && <TouchControls buttons={FREE_BUTTONS} onPause={() => setPaused(true)} />}
      {paused && !showSettings && (
        <div className="overlay">
          <div className="menu-card">
            <h2>Paused</h2>
            <div className="menu-buttons">
              <button className="btn primary" onClick={resume}>Resume</button>
              <button className="btn" onClick={() => setThird((v) => !v)}>Camera: {third ? 'Third person' : 'First person'}</button>
              <button className="btn" onClick={() => setShowSettings(true)}>Settings</button>
              <button className="btn" onClick={onQuit}>Quit to menu</button>
            </div>
          </div>
        </div>
      )}
      {showSettings && (
        <div className="overlay solid">
          <SettingsScreen onBack={() => setShowSettings(false)} />
        </div>
      )}
    </div>
  )
}
