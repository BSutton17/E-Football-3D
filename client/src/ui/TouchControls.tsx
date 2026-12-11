// Phone controls: a floating joystick on the left half, drag on the right half to look, big buttons.
import { useEffect, useRef, useState, type PointerEvent as RPE } from 'react'
import { input } from '../input/InputManager'
import { getSettings, type ActionId } from '../settings'

const STICK_R = 56

export interface TouchButton {
  id: ActionId
  label: string
  cls: string
}

export function TouchControls({ buttons, onPause }: { buttons: TouchButton[]; onPause: () => void }) {
  const [stick, setStick] = useState<{ ox: number; oy: number; x: number; y: number } | null>(null)
  const stickId = useRef<number | null>(null)
  const lookId = useRef<number | null>(null)
  const last = useRef({ x: 0, y: 0 })

  useEffect(() => () => {
    input.stickX = 0
    input.stickY = 0
  }, [])

  const down = (e: RPE<HTMLDivElement>) => {
    const half = window.innerWidth / 2
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    if (e.clientX < half && stickId.current === null) {
      stickId.current = e.pointerId
      setStick({ ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY })
    } else if (lookId.current === null) {
      lookId.current = e.pointerId
      last.current = { x: e.clientX, y: e.clientY }
    }
  }
  const move = (e: RPE<HTMLDivElement>) => {
    if (e.pointerId === stickId.current && stick) {
      let dx = e.clientX - stick.ox
      let dy = e.clientY - stick.oy
      const d = Math.hypot(dx, dy)
      if (d > STICK_R) {
        dx *= STICK_R / d
        dy *= STICK_R / d
      }
      input.stickX = dx / STICK_R
      input.stickY = -dy / STICK_R
      setStick({ ...stick, x: stick.ox + dx, y: stick.oy + dy })
    } else if (e.pointerId === lookId.current) {
      const k = 0.0055 * getSettings().touchSensitivity
      const inv = getSettings().invertY ? -1 : 1
      input.look((e.clientX - last.current.x) * k, (e.clientY - last.current.y) * k * inv)
      last.current = { x: e.clientX, y: e.clientY }
    }
  }
  const up = (e: RPE<HTMLDivElement>) => {
    if (e.pointerId === stickId.current) {
      stickId.current = null
      input.stickX = 0
      input.stickY = 0
      setStick(null)
    }
    if (e.pointerId === lookId.current) lookId.current = null
  }

  return (
    <div className="touch-layer" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {stick ? (
        <div className="stick-base" style={{ left: stick.ox - STICK_R, top: stick.oy - STICK_R }}>
          <div className="stick-knob" style={{ left: stick.x - stick.ox + STICK_R - 24, top: stick.y - stick.oy + STICK_R - 24 }} />
        </div>
      ) : (
        <div className="stick-hint">MOVE</div>
      )}
      <button className="tbtn pause" onPointerDown={(e) => { e.stopPropagation(); onPause() }}>II</button>
      <div className="tbuttons">
        {buttons.map((b) => (
          <button
            key={b.id}
            className={'tbtn ' + b.cls}
            data-touch={b.id}
            onPointerDown={(e) => {
              e.stopPropagation()
              try {
                ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
              } catch {
                /* synthetic events have no pointer to capture */
              }
              input.press(b.id)
            }}
            onPointerUp={(e) => {
              e.stopPropagation()
              input.release(b.id)
            }}
            onPointerCancel={() => input.release(b.id)}
          >
            {b.label}
          </button>
        ))}
      </div>
    </div>
  )
}
