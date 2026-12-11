import { hypot2, topSpeed, type GameState } from '@efb/sim'
import { useEffect, useState } from 'react'
import type { GameRunner } from '../game/runner'

export const DEV = import.meta.env.DEV || new URLSearchParams(location.search).has('dev')

/** Re-render a component at a fixed rate (HUD numbers don't need 60 Hz). */
export function useTicker(hz = 10) {
  const [, set] = useState(0)
  useEffect(() => {
    const id = setInterval(() => set((n) => n + 1), 1000 / hz)
    return () => clearInterval(id)
  }, [hz])
}

export function useFps() {
  const [fps, setFps] = useState(0)
  useEffect(() => {
    let frames = 0
    let last = performance.now()
    let raf = 0
    const loop = () => {
      frames++
      const now = performance.now()
      if (now - last >= 500) {
        setFps(Math.round((frames * 1000) / (now - last)))
        frames = 0
        last = now
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
  return fps
}

export function human(s: GameState) {
  return s.players.find((p) => p.id === s.humanId)
}

export function StaminaBar({ runner }: { runner: GameRunner }) {
  useTicker(12)
  const p = human(runner.state)
  if (!p) return null
  const st = p.stamina
  const color = st > 60 ? '#4caf50' : st > 30 ? '#f2c81d' : '#e53935'
  return (
    <div className="stamina" title="Stamina">
      <div className="stamina-fill" style={{ width: `${st}%`, background: color }} />
    </div>
  )
}

export function DevOverlay({ runner, showFps }: { runner: GameRunner; showFps: boolean }) {
  useTicker(8)
  const fps = useFps()
  const s = runner.state
  const p = human(s)
  return (
    <div className="dev">
      {showFps && <div>FPS {fps} · sim {runner.stepRate}/s</div>}
      {DEV && p && (
        <>
          <div>pos x {p.x.toFixed(1)} z {p.z.toFixed(1)} y {p.y.toFixed(2)}</div>
          <div>
            speed {hypot2(p.vx, p.vz).toFixed(2)} / {topSpeed(p.r.speed).toFixed(2)} yd/s {p.sprinting ? '(sprint)' : ''}
          </div>
          <div>stamina {p.stamina.toFixed(1)} · move {p.move} {p.downT > 0 ? '(down)' : ''}</div>
          <div>phase {s.phase} · tick {s.tick}</div>
        </>
      )}
    </div>
  )
}
