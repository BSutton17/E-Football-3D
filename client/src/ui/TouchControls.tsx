// Phone controls: a floating joystick on the left half, drag on the right half to look, big buttons
// (slide a finger that's holding a button to look as well: sprint and turn your head with one thumb).
import { useEffect, useRef, useState, type PointerEvent as RPE } from 'react'
import { input } from '../input/InputManager'
import { getSettings, useSettings, type ActionId, type Settings } from '../settings'

const STICK_R = 56

export interface TouchButton {
  id: ActionId
  label: string
  cls: string
}

/** A phone button's style from the player's layout (Settings → Arrange phone buttons): his spot if he
 *  moved it, else the default from the CSS; and the size setting. */
/** D125: a tap this close to a button (px) is a missed button press, not a click. */
const NEAR_BUTTON = 28

export function buttonStyle(cls: string, s: Settings): React.CSSProperties | undefined {
  const pos = s.touchLayout[cls]
  const sc = s.touchButtonScale ?? 1
  if (pos) {
    return { position: 'fixed', left: `${pos.x * 100}%`, top: `${pos.y * 100}%`, right: 'auto', bottom: 'auto', transform: `translate(-50%, -50%) scale(${sc})` }
  }
  return sc !== 1 ? { transform: `scale(${sc})` } : undefined
}

export function TouchControls({ buttons, onPause }: { buttons: TouchButton[]; onPause: () => void }) {
  const settings = useSettings()
  const [stick, setStick] = useState<{ ox: number; oy: number; x: number; y: number } | null>(null)
  const stickId = useRef<number | null>(null)
  const lookId = useRef<number | null>(null)
  const last = useRef({ x: 0, y: 0 })
  /** Where and when the look finger went down: a short touch that barely moved is a tap (click). */
  const tapStart = useRef({ x: 0, y: 0, t: 0 })
  /** Fingers holding a button: sliding one turns the view too (sprint and look with one thumb). */
  const btnDrag = useRef(new Map<number, { x: number; y: number; looking: boolean }>())
  const [, redraw] = useState(0)

  useEffect(() => () => {
    input.stickX = 0
    input.stickY = 0
  }, [])

  /** Within a thumb's width of one of the buttons (or the pause button)? */
  const nearButton = (x: number, y: number): boolean => {
    for (const el of document.querySelectorAll('.touch-layer .tbtn')) {
      const r = el.getBoundingClientRect()
      const dx = Math.max(r.left - x, 0, x - r.right)
      const dy = Math.max(r.top - y, 0, y - r.bottom)
      if (Math.hypot(dx, dy) < NEAR_BUTTON) return true
    }
    return false
  }
  const down = (e: RPE<HTMLDivElement>) => {
    // Only fingers (and pens) drive the stick: a mouse on a touch-screen laptop must never move you.
    if (e.pointerType === 'mouse') return
    const half = window.innerWidth / 2
    try {
      ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    } catch {
      /* synthetic events have no pointer to capture */
    }
    if (e.clientX < half && stickId.current === null) {
      stickId.current = e.pointerId
      setStick({ ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY })
    } else if (lookId.current === null) {
      lookId.current = e.pointerId
      last.current = { x: e.clientX, y: e.clientY }
      tapStart.current = { x: e.clientX, y: e.clientY, t: performance.now() }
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
    if (e.pointerId === lookId.current) {
      lookId.current = null
      // A tap on the look side: throw (QB), catch / intercept, or dive; two quick taps swat.
      const moved = Math.hypot(e.clientX - tapStart.current.x, e.clientY - tapStart.current.y)
      // D125: never a tap that just missed a button (a thumb going for JUMP or BALL CAM), and never a
      // call for the ball (that's the CALL button's alone).
      if (moved < 14 && performance.now() - tapStart.current.t < 280 && !nearButton(e.clientX, e.clientY)) input.click(true)
    }
  }

  return (
    <div className="touch-layer" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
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
            className={'tbtn ' + b.cls + ((b.id === 'sprint' && input.touchSprint) || (b.id === 'freeLook' && input.freeLookOn) ? ' on' : '')}
            data-touch={b.id}
            style={buttonStyle(b.cls, settings)}
            onPointerDown={(e) => {
              e.stopPropagation()
              try {
                ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
              } catch {
                /* synthetic events have no pointer to capture */
              }
              btnDrag.current.set(e.pointerId, { x: e.clientX, y: e.clientY, looking: false })
              if (b.id === 'sprint') {
                // A toggle on phones: tap to walk, tap again to sprint.
                input.touchSprint = !input.touchSprint
                redraw((n) => n + 1)
              } else {
                // D125: the action button calls for the ball only when it says CALL.
                if (b.id === 'action') input.callButton = b.label === 'CALL'
                input.press(b.id)
                if (b.id === 'freeLook') redraw((n) => n + 1)
              }
            }}
            onPointerMove={(e) => {
              e.stopPropagation()
              const d = btnDrag.current.get(e.pointerId)
              if (!d) return
              // Past a small dead zone (so a press isn't a nudge), the held button's finger also looks.
              if (!d.looking && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 12) return
              if (!d.looking) {
                d.looking = true
              } else {
                const k = 0.0055 * getSettings().touchSensitivity
                const inv = getSettings().invertY ? -1 : 1
                input.look((e.clientX - d.x) * k, (e.clientY - d.y) * k * inv)
              }
              d.x = e.clientX
              d.y = e.clientY
            }}
            onPointerUp={(e) => {
              e.stopPropagation()
              btnDrag.current.delete(e.pointerId)
              if (b.id !== 'sprint') input.release(b.id)
            }}
            onPointerCancel={(e) => {
              btnDrag.current.delete(e.pointerId)
              if (b.id !== 'sprint') input.release(b.id)
            }}
          >
            {b.label}
          </button>
        ))}
      </div>
    </div>
  )
}
