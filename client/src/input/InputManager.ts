// Turns keyboard + mouse (pointer lock) and touch into one PlayerInput per sim tick. The sim never
// sees keys, only intent (ARCHITECTURE.md "Input").
import { neutralInput, type PlayerInput } from '@efb/sim'
import { getSettings, type ActionId } from '../settings'

export type UiAction = 'camera' | 'minimap' | 'playCall' | 'pause'
const UI_ACTIONS: ActionId[] = ['camera', 'minimap', 'playCall', 'pause']
const PASS_ACTIONS: ActionId[] = ['pass1', 'pass2', 'pass3', 'pass4', 'pass5']
const LOB_HOLD_MS = 280
const PITCH_LIMIT = 1.35

export class InputManager {
  yaw = 0
  pitch = 0
  private down = new Set<ActionId>()
  private edges = new Set<ActionId>()
  private juke: -1 | 0 | 1 = 0
  private spin: -1 | 0 | 1 = 0
  private lastTap: Record<'jukeLeft' | 'jukeRight', number> = { jukeLeft: -1e9, jukeRight: -1e9 }
  private passStart: number[] = [0, 0, 0, 0, 0]
  private passOut = 0
  private passLob = false
  /** Touch joystick vector: x = right, y = forward, length 0..1. */
  stickX = 0
  stickY = 0
  /** Set while the play is live and the human has a pointer-locked view (desktop). */
  enabled = true
  onUi: (a: UiAction) => void = () => {}
  private el: HTMLElement | null = null
  private codeToAction = new Map<string, ActionId>()

  private rebuildMap() {
    this.codeToAction.clear()
    const kb = getSettings().keybinds
    for (const id of Object.keys(kb) as ActionId[]) {
      for (const code of kb[id]) if (code) this.codeToAction.set(code, id)
    }
  }

  attach(el: HTMLElement) {
    this.el = el
    this.rebuildMap()
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    el.addEventListener('mousedown', this.onMouseDown)
    window.addEventListener('mouseup', this.onMouseUp)
    window.addEventListener('mousemove', this.onMouseMove)
    el.addEventListener('contextmenu', this.prevent)
  }

  detach() {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    this.el?.removeEventListener('mousedown', this.onMouseDown)
    window.removeEventListener('mouseup', this.onMouseUp)
    window.removeEventListener('mousemove', this.onMouseMove)
    this.el?.removeEventListener('contextmenu', this.prevent)
    this.el = null
  }

  /** Call after settings change. */
  refreshBindings() {
    this.rebuildMap()
  }

  private prevent = (e: Event) => e.preventDefault()

  private onBlur = () => {
    this.down.clear()
  }

  isLocked() {
    return document.pointerLockElement === this.el
  }

  requestLock() {
    if (this.el && !this.isLocked()) {
      const r = this.el.requestPointerLock() as unknown
      if (r instanceof Promise) r.catch(() => {})
    }
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const a = this.codeToAction.get(e.code)
    if (!a) return
    if (a === 'playCall' || e.code === 'Space' || e.code === 'Tab') e.preventDefault()
    if (e.repeat) return
    this.press(a)
  }

  private onKeyUp = (e: KeyboardEvent) => {
    const a = this.codeToAction.get(e.code)
    if (a) this.release(a)
  }

  private onMouseDown = (e: MouseEvent) => {
    if (!this.isLocked()) {
      // The first click on desktop only captures the mouse.
      this.requestLock()
      return
    }
    const a = this.codeToAction.get('Mouse' + e.button)
    if (a) this.press(a)
  }

  private onMouseUp = (e: MouseEvent) => {
    const a = this.codeToAction.get('Mouse' + e.button)
    if (a) this.release(a)
  }

  private onMouseMove = (e: MouseEvent) => {
    if (!this.isLocked()) return
    const s = getSettings()
    const k = 0.0022 * s.sensitivity
    this.look(e.movementX * k, e.movementY * k * (s.invertY ? -1 : 1))
  }

  /** Turn the view. dx > 0 turns right, dy > 0 looks down. */
  look(dx: number, dy: number) {
    this.yaw -= dx
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - dy))
  }

  /** Press a logical action (keyboard, mouse, or a touch button). */
  press(a: ActionId) {
    if (UI_ACTIONS.includes(a)) {
      this.onUi(a as UiAction)
      return
    }
    this.down.add(a)
    this.edges.add(a)
    if (a === 'jukeLeft' || a === 'jukeRight') {
      const now = performance.now()
      const dir = a === 'jukeLeft' ? -1 : 1
      if (now - this.lastTap[a] <= getSettings().doubleTapMs) {
        this.spin = dir
        this.lastTap[a] = -1e9
      } else {
        this.juke = dir
        this.lastTap[a] = now
      }
    }
    const pi = PASS_ACTIONS.indexOf(a)
    if (pi >= 0) this.passStart[pi] = performance.now()
  }

  release(a: ActionId) {
    this.down.delete(a)
    const pi = PASS_ACTIONS.indexOf(a)
    if (pi >= 0 && this.passStart[pi] > 0) {
      this.passOut = pi + 1
      this.passLob = performance.now() - this.passStart[pi] >= LOB_HOLD_MS
      this.passStart[pi] = 0
    }
  }

  /** Which pass button is being held right now (for the "lob" indicator), 0 none. */
  heldPass(): { slot: number; lob: boolean } {
    for (let i = 0; i < 5; i++) {
      if (this.passStart[i] > 0) return { slot: i + 1, lob: performance.now() - this.passStart[i] >= LOB_HOLD_MS }
    }
    return { slot: 0, lob: false }
  }

  isDown(a: ActionId) {
    return this.down.has(a)
  }

  /** Build this tick's input and consume the one-shot presses. */
  sample(): PlayerInput {
    const inp = neutralInput(this.yaw)
    inp.lookPitch = this.pitch
    if (!this.enabled) {
      this.edges.clear()
      this.juke = this.spin = 0
      this.passOut = 0
      return inp
    }
    let f = (this.down.has('forward') ? 1 : 0) - (this.down.has('back') ? 1 : 0) + this.stickY
    let r = (this.down.has('right') ? 1 : 0) - (this.down.has('left') ? 1 : 0) + this.stickX
    const m = Math.hypot(f, r)
    if (m > 1) {
      f /= m
      r /= m
    }
    // forward = (sin yaw, cos yaw); right = (−cos yaw, sin yaw)  (see sim math.ts / locomotion.ts)
    const sy = Math.sin(this.yaw)
    const cy = Math.cos(this.yaw)
    inp.moveX = f * sy - r * cy
    inp.moveZ = f * cy + r * sy
    inp.sprint = this.down.has('sprint')
    inp.action = this.down.has('action')
    inp.action2 = this.down.has('action2')
    inp.jump = this.edges.has('jump')
    inp.dive = this.edges.has('dive')
    inp.stiffArm = this.edges.has('stiffArm')
    inp.hike = this.edges.has('hike')
    inp.juke = this.spin ? 0 : this.juke
    inp.spin = this.spin
    inp.passTarget = this.passOut
    inp.passLob = this.passLob
    inp.autoHands = getSettings().autoHands
    this.edges.clear()
    this.juke = 0
    this.spin = 0
    this.passOut = 0
    return inp
  }
}

export const input = new InputManager()
