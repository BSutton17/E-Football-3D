// Settings → Arrange phone buttons: every on-screen button at once, drag each where your thumbs want it
// (saved as a fraction of the screen, so it fits any phone). Buttons that share a spot by default only
// ever show at different times (HIKE before the snap, LOOK in coverage), but you can split them up.
import { useRef, useState, type PointerEvent as RPE } from 'react'
import { updateSettings, useSettings } from '../settings'
import { buttonStyle } from './TouchControls'

/** Every phone button, by the class that places it, with the name it shows here. */
export const LAYOUT_BUTTONS: { cls: string; label: string; help: string }[] = [
  { cls: 'b-action', label: 'ACTION', help: 'Throw · catch · tackle · block' },
  { cls: 'b-sprint', label: 'SPRINT', help: 'Sprint toggle' },
  { cls: 'b-jump', label: 'JUMP', help: 'Jump' },
  { cls: 'b-dive', label: 'DIVE', help: 'Dive' },
  { cls: 'b-swat', label: 'SWAT', help: 'Swat (defense)' },
  { cls: 'b-jl', label: '◀ JUKE', help: 'Juke / swim left' },
  { cls: 'b-jr', label: 'JUKE ▶', help: 'Juke / swim right' },
  { cls: 'b-stiff', label: 'STIFF', help: 'Stiff arm' },
  { cls: 'b-look', label: 'LOOK', help: 'Free look toggle' },
  { cls: 'b-hike', label: 'HIKE', help: 'Hike (QB)' },
]

export function TouchLayoutEditor({ onClose }: { onClose: () => void }) {
  const s = useSettings()
  /** The button being dragged and where it is right now (screen fractions). */
  const [drag, setDrag] = useState<{ cls: string; x: number; y: number } | null>(null)
  const grab = useRef({ dx: 0, dy: 0 })

  const down = (cls: string) => (e: RPE<HTMLButtonElement>) => {
    e.preventDefault()
    try {
      ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    } catch {
      /* synthetic events have no pointer to capture */
    }
    // Start from wherever it is now (its default CSS spot or the saved one), keeping the finger offset.
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    grab.current = { dx: e.clientX - cx, dy: e.clientY - cy }
    setDrag({ cls, x: cx / window.innerWidth, y: cy / window.innerHeight })
  }
  const move = (e: RPE<HTMLButtonElement>) => {
    if (!drag) return
    const x = Math.min(0.97, Math.max(0.03, (e.clientX - grab.current.dx) / window.innerWidth))
    const y = Math.min(0.97, Math.max(0.03, (e.clientY - grab.current.dy) / window.innerHeight))
    setDrag({ ...drag, x, y })
  }
  const up = () => {
    if (!drag) return
    updateSettings({ touchLayout: { ...s.touchLayout, [drag.cls]: { x: drag.x, y: drag.y } } })
    setDrag(null)
  }

  return (
    <div className="layout-editor">
      <div className="layout-bar">
        <b>Drag the buttons where you want them</b>
        <label className="layout-size">
          Size
          <input type="range" min={0.7} max={1.5} step={0.05} value={s.touchButtonScale}
            onChange={(e) => updateSettings({ touchButtonScale: Number(e.target.value) })} />
        </label>
        <button className="btn small" onClick={() => updateSettings({ touchLayout: {}, touchButtonScale: 1 })}>Reset</button>
        <button className="btn small primary" onClick={onClose}>Done</button>
      </div>
      <div className="stick-hint">MOVE</div>
      <div className="layout-note">The joystick appears wherever your left thumb lands.</div>
      <div className="tbuttons">
        {LAYOUT_BUTTONS.map((b) => {
          const live = drag?.cls === b.cls ? { ...s, touchLayout: { ...s.touchLayout, [b.cls]: { x: drag.x, y: drag.y } } } : s
          return (
            <button key={b.cls} className={'tbtn ' + b.cls + (drag?.cls === b.cls ? ' dragging' : '')} data-layout={b.cls}
              title={b.help} style={buttonStyle(b.cls, live)}
              onPointerDown={down(b.cls)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
              {b.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
