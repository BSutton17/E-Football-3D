import { useEffect, useState } from 'react'
import { useFoldState } from '../device/foldable'
import { TouchLayoutEditor } from './TouchLayoutEditor'
import {
  ACTIONS, codeLabel, resetKeybinds, setBinding, updateSettings, useSettings, useTouch, type ActionId, type ActionInfo,
} from '../settings'

type Tab = 'controls' | 'gameplay' | 'display'

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState<Tab>('controls')
  return (
    <div className="screen settings">
      <div className="settings-head">
        <button className="btn small" onClick={onBack}>← Back</button>
        <h2>Settings</h2>
        <div className="tabs">
          {(['controls', 'gameplay', 'display'] as Tab[]).map((t) => (
            <button key={t} className={'tab' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <div className="settings-body">
        {tab === 'controls' && <Controls />}
        {tab === 'gameplay' && <Gameplay />}
        {tab === 'display' && <Display />}
      </div>
    </div>
  )
}

function Controls() {
  const s = useSettings()
  const [capture, setCapture] = useState<{ id: ActionId; slot: 0 | 1 } | null>(null)

  useEffect(() => {
    if (!capture) return
    const done = (code: string) => {
      setBinding(capture.id, capture.slot, code)
      setCapture(null)
    }
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.code === 'Escape' && capture.id !== 'pause') return setCapture(null)
      if (e.code === 'Backspace' || e.code === 'Delete') return done('')
      done(e.code)
    }
    const onMouse = (e: MouseEvent) => {
      e.preventDefault()
      e.stopPropagation()
      done('Mouse' + e.button)
    }
    const noMenu = (e: Event) => e.preventDefault()
    window.addEventListener('keydown', onKey, true)
    // Wait a tick so the click that opened capture doesn't bind itself.
    const t = setTimeout(() => window.addEventListener('mousedown', onMouse, true), 50)
    window.addEventListener('contextmenu', noMenu, true)
    return () => {
      clearTimeout(t)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('mousedown', onMouse, true)
      window.removeEventListener('contextmenu', noMenu, true)
    }
  }, [capture])

  const groups = ACTIONS.reduce<Record<string, ActionInfo[]>>((acc, a) => {
    ;(acc[a.group] ??= []).push(a)
    return acc
  }, {})

  return (
    <div className="controls">
      <DeviceChoice />
      <p className="hint">
        Click a binding, then press a key or mouse button. Backspace clears it. Tap juke twice quickly to
        spin. Phones use the on-screen joystick and buttons.
      </p>
      {Object.entries(groups).map(([g, acts]) => (
        <div key={g} className="bind-group">
          <h3>{g}</h3>
          {acts.map((a) => (
            <div key={a.id} className="bind-row">
              <span className="bind-label">{a.label}</span>
              {([0, 1] as const).map((slot) => {
                const on = capture?.id === a.id && capture.slot === slot
                return (
                  <button key={slot} className={'bind' + (on ? ' capturing' : '')} data-action={a.id} data-slot={slot}
                    onClick={() => setCapture({ id: a.id, slot })}>
                    {on ? 'Press a key…' : codeLabel(s.keybinds[a.id][slot])}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      ))}
      <button className="btn small" onClick={resetKeybinds}>Reset to defaults</button>
    </div>
  )
}

function Toggle({ label, value, onChange, help }: { label: string; value: boolean; onChange: (v: boolean) => void; help?: string }) {
  return (
    <label className="row toggle">
      <span>{label}{help && <small>{help}</small>}</span>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

/** Computer (mouse and keys) or phone (on-screen buttons). Auto switches to Computer when a mouse moves. */
function DeviceChoice() {
  const s = useSettings()
  const touch = useTouch()
  const auto = s.touchControls === 'auto'
  const fold = useFoldState(s.foldable)
  return (
    <div className="opts device-choice">
      <Choice label="Device" value={s.touchControls} options={[['auto', 'Auto'], ['off', 'Computer'], ['on', 'Phone']]}
        help={(auto ? `Auto: playing as a ${touch ? 'phone (on-screen buttons)' : 'computer (mouse and keys)'}. A mouse switches it to computer. ` : '') +
          'Computer: mouse and keyboard. Phone: on-screen joystick and buttons.'}
        onChange={(v) => updateSettings({ touchControls: v as 'auto' | 'on' | 'off' })} />
      <Choice label="iPhone Duo" value={s.foldable} options={[['auto', 'Auto'], ['on', 'Yes'], ['off', 'No']]}
        help={(s.foldable === 'auto' ? `Auto: ${fold.duo ? 'this is an iPhone Duo' : 'not an iPhone Duo'}. ` : '') +
          'On an iPhone Duo the game plays unfolded, on the big screen; folded, it pauses and asks you to unfold. Set it by hand if Auto gets your phone wrong.'}
        onChange={(v) => updateSettings({ foldable: v as 'auto' | 'on' | 'off' })} />
    </div>
  )
}

function Choice({ label, value, options, onChange, help }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void; help?: string }) {
  return (
    <div className="row choice">
      <span>{label}{help && <small>{help}</small>}</span>
      <div className="seg">
        {options.map(([id, text]) => (
          <button key={id} className={'seg-btn' + (value === id ? ' on' : '')} onClick={() => onChange(id)}>{text}</button>
        ))}
      </div>
    </div>
  )
}

function Slider({ label, value, min, max, step, onChange, fmt }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt?: (v: number) => string
}) {
  return (
    <label className="row slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <b>{fmt ? fmt(value) : value}</b>
    </label>
  )
}

function Gameplay() {
  const s = useSettings()
  return (
    <div className="opts">
      <Slider label="Quarter length" value={s.quarterMinutes} min={3} max={6} step={1} fmt={(v) => `${v} min`}
        onChange={(v) => updateSettings({ quarterMinutes: v })} />
      <Toggle label="Auto hands" help="Raise your hands automatically when a catchable ball is near. Off = hold Action to catch."
        value={s.autoHands} onChange={(v) => updateSettings({ autoHands: v })} />
      <Toggle label="Phone assists" help="With the on-screen controls only. Off turns every phone assist below off. Drag the view yourself and an assist stands back for a moment."
        value={s.phoneAssist} onChange={(v) => updateSettings({ phoneAssist: v })} />
      {s.phoneAssist && (
        <>
          <Toggle label="· Look assist" help="The view turns to a pass in the air, and on defense to the ball carrier. Not on kicks."
            value={s.assistLook} onChange={(v) => updateSettings({ assistLook: v })} />
          <Toggle label="· Run to the catch" help="Once a pass is thrown to you, or a kick you're returning is in the air, pushing the stick any way runs you to where it comes down. Until then you run where you like."
            value={s.assistCatchSpot} onChange={(v) => updateSettings({ assistCatchSpot: v })} />
          <Toggle label="· Steer with the stick" help="With the ball in your hands, pushing the stick sideways also turns your view."
            value={s.assistSteer} onChange={(v) => updateSettings({ assistSteer: v })} />
          <Toggle label="· Steer before the catch" help="Running a route (before the ball is yours), pushing the stick sideways also turns your view, so one thumb runs and looks for the ball."
            value={s.assistSteerRoute} onChange={(v) => updateSettings({ assistSteerRoute: v })} />
        </>
      )}
      <Toggle label="Instant replays" help="After a touchdown, an interception, a run of 20+ yards or a pass of 40+ yards, the play is shown again from a TV camera. Tap, click or press Enter to skip one."
        value={s.replays} onChange={(v) => updateSettings({ replays: v })} />
      <Toggle label="Free look on at the snap" help={`Free look (${codeLabel(s.keybinds.freeLook[0])}, or BALL CAM on a phone, which also keeps the view on the ball): your hips turn to where you run while the view stays where you look. Off: press ${codeLabel(s.keybinds.freeLook[0])} during the play to turn it on.`}
        value={s.freeLookAtSnap} onChange={(v) => updateSettings({ freeLookAtSnap: v })} />
      <Toggle label="Show coverage on the field" help="On defense: every zone and every man assignment drawn on the grass."
        value={s.coverageAids} onChange={(v) => updateSettings({ coverageAids: v })} />
      <Toggle label="Play card before the snap" help="The play art in the corner with your route, block or zone highlighted."
        value={s.presnapArt} onChange={(v) => updateSettings({ presnapArt: v })} />
      <Toggle label="Throw power bar" help="The QB's power bar on the left edge. Off hides it: power stays where it was, and throws to a receiver's button pick their own power."
        value={s.powerBar} onChange={(v) => updateSettings({ powerBar: v })} />
      <Choice label="Graphics" value={s.graphics} options={[['auto', 'Auto'], ['sharp', 'Sharp'], ['fast', 'Fast']]}
        onChange={(v) => updateSettings({ graphics: v as 'auto' | 'sharp' | 'fast' })} />
      <Choice label="Ball carrier marker" value={s.carrierMarker} options={[['arrow', 'Arrow'], ['glow', 'Glow'], ['off', 'Off']]}
        onChange={(v) => updateSettings({ carrierMarker: v as 'arrow' | 'glow' | 'off' })} />
      <Toggle label="Ball landing ring + shadow" value={s.ballAids} onChange={(v) => updateSettings({ ballAids: v })} />
      <Toggle label="Show my route on the ground" value={s.routeAid} onChange={(v) => updateSettings({ routeAid: v })} />
      <Toggle label="Radar (minimap)" value={s.minimap} onChange={(v) => updateSettings({ minimap: v })} />
      <Slider label="Double-tap window (spin)" value={s.doubleTapMs} min={150} max={450} step={10} fmt={(v) => `${v} ms`}
        onChange={(v) => updateSettings({ doubleTapMs: v })} />
    </div>
  )
}

function Display() {
  const s = useSettings()
  const [arranging, setArranging] = useState(false)
  return (
    <div className="opts">
      {arranging && <TouchLayoutEditor onClose={() => setArranging(false)} />}
      <div className="row choice">
        <span>Phone buttons<small>Drag each button where you want it, and set their size.{Object.keys(s.touchLayout).length ? ` ${Object.keys(s.touchLayout).length} moved.` : ''}</small></span>
        <button className="btn small" data-arrange onClick={() => setArranging(true)}>Arrange…</button>
      </div>
      <Slider label="Field of view" value={s.fov} min={65} max={100} step={1} fmt={(v) => `${v}°`} onChange={(v) => updateSettings({ fov: v })} />
      <Slider label="Mouse sensitivity" value={s.sensitivity} min={0.2} max={3} step={0.05} fmt={(v) => v.toFixed(2)}
        onChange={(v) => updateSettings({ sensitivity: v })} />
      <Slider label="Touch look sensitivity" value={s.touchSensitivity} min={0.2} max={3} step={0.05} fmt={(v) => v.toFixed(2)}
        onChange={(v) => updateSettings({ touchSensitivity: v })} />
      <Toggle label="Invert look up/down" value={s.invertY} onChange={(v) => updateSettings({ invertY: v })} />
      <Toggle label="Show FPS" value={s.showFps} onChange={(v) => updateSettings({ showFps: v })} />
    </div>
  )
}
