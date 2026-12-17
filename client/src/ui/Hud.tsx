import { CELEBRATE, DANCES, hypot2, topSpeed, type GameState } from '@efb/sim'
import { useEffect, useState } from 'react'
import type { GameRunner } from '../game/runner'
import { input } from '../input/InputManager'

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

/**
 * You have the ball (D111, the user: "when you have the ball a little ball indicator should appear in
 * the bottom right"): a football badge, there while the ball is in your hands during a play. On a phone
 * it sits just left of the action buttons, which take the corner itself.
 */
export function BallIndicator({ runner, touch }: { runner: GameRunner; touch: boolean }) {
  useTicker(12)
  const s = runner.state
  const mine = s.phase === 'live' && s.ball.state === 'held' && s.ball.carrier === s.humanId && s.humanId >= 0
  if (!mine) return null
  return (
    <div className={'ball-badge' + (touch ? ' touch' : '')} aria-label="You have the ball">
      <svg viewBox="0 0 64 40" width="40" height="25">
        <ellipse cx="32" cy="20" rx="29" ry="17" fill="#8b4a1f" stroke="#3a1d0b" strokeWidth="2.5" />
        <path d="M9 20 Q32 9 55 20" fill="none" stroke="#f4efe6" strokeWidth="1.6" opacity="0.35" />
        <line x1="22" y1="20" x2="42" y2="20" stroke="#f4efe6" strokeWidth="2.4" strokeLinecap="round" />
        {[25, 29, 33, 37, 41].map((x) => (
          <line key={x} x1={x - 1} y1="16.5" x2={x - 1} y2="23.5" stroke="#f4efe6" strokeWidth="1.8" strokeLinecap="round" />
        ))}
      </svg>
    </div>
  )
}

/**
 * D118: the instant replay's banner, letterbox bars, and the skip (tap or click anywhere, or Enter /
 * Space / Escape).
 */
export function ReplayOverlay({ runner }: { runner: GameRunner }) {
  useTicker(12)
  const on = runner.replaying
  useEffect(() => {
    if (!on) return
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape' || e.code === 'NumpadEnter') {
        e.preventDefault()
        e.stopPropagation()
        runner.endReplay()
      }
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [on, runner])
  if (!on) return null
  const skip = (e: { preventDefault: () => void; stopPropagation: () => void }) => {
    e.preventDefault()
    e.stopPropagation()
    runner.endReplay()
  }
  return (
    <div className="replay" onPointerDown={skip}>
      <div className="replay-bar top" />
      <div className="replay-bar bottom" />
      <div className="replay-tag">
        <span className="replay-dot" />
        REPLAY<span className="replay-title">{runner.replayTitle}</span>
      </div>
      <div className="replay-skip">Tap, click or Enter to skip</div>
    </div>
  )
}

/**
 * D119: the celebration. The hero (a human) picks one of four dances in 5 s (tap, click, or keys 1–4);
 * once the dance is on, a human teammate can join in (1 or J), and the hero can skip it (Space / tap).
 */
export function CelebrationOverlay({ runner }: { runner: GameRunner }) {
  useTicker(12)
  const s = runner.state
  const c = runner.replaying ? null : s.celebration
  const me = s.humanId >= 0 ? s.players[s.humanId] : undefined
  const hero = !!c && !!me && me.id === c.star
  const picking = !!c && c.dance < 0 && hero
  const canJoin = !!c && c.dance >= 0 && !!me && me.onField && me.team === c.team && !hero && !c.crew.some((m) => m.id === me.id)
  const canSkip = !!c && c.dance >= 0 && (hero || !s.players[c.star]?.human) && c.t >= CELEBRATE.skipAfter
  useEffect(() => {
    if (!picking && !canJoin) return
    const key = (e: KeyboardEvent) => {
      const n = e.code.startsWith('Digit') || e.code.startsWith('Numpad') ? Number(e.code.slice(-1)) : 0
      if (picking && n >= 1 && n <= 4) input.pickDance(n)
      else if (canJoin && (n === 1 || e.code === 'KeyJ')) input.pickDance(1)
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [picking, canJoin])
  if (!c) return null
  const star = s.players[c.star]
  const title = c.kind === 'td' ? 'Touchdown' : 'Interception'
  const tap = (fn: () => void) => (e: { preventDefault: () => void; stopPropagation: () => void }) => {
    e.preventDefault()
    e.stopPropagation()
    fn()
  }
  if (picking) {
    return (
      <div className="celebrate celebrate-pick">
        <div className="celebrate-head">
          <span className="celebrate-kind">{title}!</span> Pick your celebration
          <span className="celebrate-clock">{Math.max(0, Math.ceil(c.wait))}</span>
        </div>
        <div className="celebrate-choices">
          {c.choices.map((d, i) => (
            <button key={d} className="celebrate-choice" onPointerDown={tap(() => input.pickDance(i + 1))}>
              <span className="celebrate-key">{i + 1}</span>
              {DANCES[d]}
            </button>
          ))}
        </div>
      </div>
    )
  }
  if (c.dance < 0) return null
  return (
    <div className="celebrate celebrate-on">
      <div className="celebrate-banner">
        <span className="celebrate-kind">{title}</span>
        <span className="celebrate-who">
          #{star?.num} {star?.name ?? ''}
        </span>
        <span className="celebrate-dance">{DANCES[c.dance]}</span>
      </div>
      <div className="celebrate-actions">
        {canJoin && (
          <button className="celebrate-btn" onPointerDown={tap(() => input.pickDance(1))}>
            Join the dance <span className="celebrate-key">J</span>
          </button>
        )}
        {canSkip && (
          <button
            className="celebrate-btn ghost"
            onPointerDown={tap(() => {
              input.press('hike')
              input.release('hike')
            })}
          >
            Skip <span className="celebrate-key">Space</span>
          </button>
        )}
      </div>
    </div>
  )
}
