// Turns keyboard + mouse and touch into one PlayerInput per sim tick. The sim never sees keys, only
// intent (ARCHITECTURE.md "Input").
//
// The mouse has two modes (the user's design, D23):
//   • free: before the snap and between plays the cursor is free for the UI (power bar, Ready, play
//     calls). Holding the right button turns the view.
//   • locked: during a live play the view follows the mouse like any first-person game (pointer lock).
// GameScreen says which one it wants (`wantLock`); this class asks the browser for the lock and lets
// go of it. Letting go with exitPointerLock() (not Esc) lets the page lock again at the next snap
// without another click (Pointer Lock spec), and a click re-locks if the browser still asks for one.
import { neutralInput, type PlayerInput } from '@efb/sim'
import { getSettings, type ActionId } from '../settings'

export type UiAction = 'minimap' | 'playCall' | 'pause' | 'timeout'
const UI_ACTIONS: ActionId[] = ['minimap', 'playCall', 'pause', 'timeout']
const PASS_ACTIONS: ActionId[] = ['pass1', 'pass2', 'pass3', 'pass4', 'pass5']
const LOB_HOLD_MS = 280
const PITCH_LIMIT = 1.35
const DOUBLE_CLICK_MS = 320
/** Power changes per second while a power key is held, and per wheel notch. */
const POWER_RATE = 0.7
const POWER_NOTCH = 0.05

/** Double-tap window for the hard count; a single hike waits this long before it goes. */
const HARD_COUNT_MS = 260

export class InputManager {
  yaw = 0
  pitch = 0
  /** The QB's throw power, 0..1 (the power bar). Kept between plays. */
  power = 0.8
  private down = new Set<ActionId>()
  private edges = new Set<ActionId>()
  private juke: -1 | 0 | 1 = 0
  private spin: -1 | 0 | 1 = 0
  private lastTap: Record<'jukeLeft' | 'jukeRight', number> = { jukeLeft: -1e9, jukeRight: -1e9 }
  private passStart: number[] = [0, 0, 0, 0, 0]
  private passOut = 0
  private passLob = false
  private keepOut = 0
  /** A celebration pick or join (D119): 1..4 for one tick. */
  private danceOut = 0
  private lastPassUp = [0, 0, 0, 0, 0]
  private clickEdge = false
  private dblEdge = false
  private lastClick = -1e9
  private lastSample = performance.now()
  /** Touch joystick vector: x = right, y = forward, length 0..1. */
  stickX = 0
  stickY = 0
  /** False while a menu is open: the player stands still and buttons do nothing. */
  enabled = true
  /** Set by GameScreen: lock the pointer (live play) or leave it free (pre-snap, menus). */
  wantLock = false
  /**
   * Receivers' free look: when set, WASD moves relative to this heading instead of the camera's, so a
   * receiver can hold W up the field and look back over his shoulder.
   */
  moveYaw: number | null = null
  /** Free look (E toggles): while on, running a route or covering keeps the heading you had when you
   *  turned it on (`freeLookYaw`), and the mouse only turns your head (D44). */
  freeLookOn = false
  freeLookYaw = 0
  /** D124: phones' free look is a ball cam: set while it may act (touch, on a route or in coverage);
   *  with free look on, the view locks onto the ball (assist.ts). */
  ballCam = false
  /** Phones: SPRINT is a toggle (switched on at every snap), not a button to hold (D38). */
  touchSprint = false
  /** Touch controls are showing (D102): the sim gives a phone's punt returner a bigger catch radius. */
  touch = false
  /** Phone assists on (D91, assist.ts): set by GameScreen when touch controls show and the setting is on. */
  assist = false
  /** Which assists are on (D95, each its own setting); they act only while `assist` is on. */
  assistLook = true
  assistCatchSpot = true
  assistSteer = true
  /** D112: before the catch, the stick pushed sideways also turns the view (route runners). */
  assistSteerRoute = true
  /** When the player last turned the view himself (the assist stands back for a moment after). */
  lastManualLook = -1e9
  /** The assist's heading for the stick (run to the catch spot), over everything else, this frame. */
  assistMoveYaw: number | null = null
  /** A hint for what the assist is doing (shown on phones). */
  assistNote = ''
  onUi: (a: UiAction) => void = () => {}
  /** Set by GameScreen while the human QB is waiting to snap: a hike is held for HARD_COUNT_MS, and a
   *  second hike press inside that window becomes a hard count instead (D25). */
  hikeGate = false
  private hikePendingAt = 0
  private hardCountEdge = false
  /** A left click with the cursor free (pre-snap): GameScreen turns it into a hike. */
  onFreeClick: () => void = () => {}
  private el: HTMLElement | null = null
  private codeToAction = new Map<string, ActionId>()
  private releasing = false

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
    el.addEventListener('wheel', this.onWheel, { passive: false })
    el.addEventListener('contextmenu', this.prevent)
  }

  detach() {
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    window.removeEventListener('blur', this.onBlur)
    this.el?.removeEventListener('mousedown', this.onMouseDown)
    window.removeEventListener('mouseup', this.onMouseUp)
    window.removeEventListener('mousemove', this.onMouseMove)
    this.el?.removeEventListener('wheel', this.onWheel)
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
    // Leaving the window lets go of the mouse at once.
    this.releaseLock()
    this.onWindowBlur()
  }

  /** Called when the window loses focus (GameScreen pauses the game). */
  onWindowBlur: () => void = () => {}

  isLocked() {
    return !!this.el && document.pointerLockElement === this.el
  }

  /** Only ever take the mouse while this window has focus and the tab is visible: otherwise Chrome
   *  can trap the cursor inside the window while the user is working in another app (a user report). */
  requestLock() {
    if (!document.hasFocus() || document.visibilityState !== 'visible') return
    if (this.el && !this.isLocked()) {
      try {
        const r = this.el.requestPointerLock() as unknown
        if (r instanceof Promise) r.catch(() => {})
      } catch {
        /* the browser wants a click first: the next click locks */
      }
    }
  }

  /** Let go of the pointer on purpose (pre-snap, menus). Not a pause. */
  releaseLock() {
    if (this.isLocked()) {
      this.releasing = true
      document.exitPointerLock()
    }
  }

  /** True once after the pointer was released by releaseLock (so the lock-change handler ignores it). */
  takeReleasing() {
    const r = this.releasing
    this.releasing = false
    return r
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
      if (this.wantLock) {
        // The browser needed a click to lock: this one locks and also counts (a catch or a dive),
        // except for the QB before the snap, where it would snap the ball before he's looked.
        this.requestLock()
        if (this.hikeGate) return
      } else {
        if (e.button === 0) this.onFreeClick()
        return
      }
    }
    // The QB before the snap (locked like everyone else, D54): a click is the hike, twice a hard count.
    if (e.button === 0 && this.hikeGate) {
      this.press('hike')
      this.release('hike')
      return
    }
    if (e.button === 0) this.click()
    const a = this.codeToAction.get('Mouse' + e.button)
    if (a && a !== 'action') this.press(a)
    else if (a === 'action') this.down.add('action')
  }

  private onMouseUp = (e: MouseEvent) => {
    const a = this.codeToAction.get('Mouse' + e.button)
    if (a) this.release(a)
  }

  private onMouseMove = (e: MouseEvent) => {
    const s = getSettings()
    const k = 0.0022 * s.sensitivity
    // Locked: the view follows the mouse. Free: hold the right button to look around.
    if (this.isLocked() || (e.buttons & 2 && this.el && e.target === this.el)) {
      this.look(e.movementX * k, e.movementY * k * (s.invertY ? -1 : 1))
    }
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault()
    this.nudgePower(e.deltaY < 0 ? POWER_NOTCH : -POWER_NOTCH)
  }

  nudgePower(d: number) {
    this.power = Math.max(0.05, Math.min(1, this.power + d))
  }

  /** D125: the click pending this tick may not call for the ball (sent as `noCall`). */
  private noCallEdge = false
  /** D125: set just before a touch press of the action button: whether it said CALL. */
  callButton = true

  /** A primary click (mouse button or a tap on the touch screen): throw / catch / dive; twice = swat. */
  click(noCall = false) {
    const now = performance.now()
    if (!this.clickEdge) this.noCallEdge = noCall
    else this.noCallEdge = this.noCallEdge && noCall
    this.clickEdge = true
    if (now - this.lastClick <= DOUBLE_CLICK_MS) {
      this.dblEdge = true
      this.lastClick = -1e9
    } else this.lastClick = now
  }

  /** Turn the view. dx > 0 turns right, dy > 0 looks down. */
  look(dx: number, dy: number) {
    if (dx || dy) this.lastManualLook = performance.now()
    this.yaw -= dx
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - dy))
  }

  /** Press a logical action (keyboard, mouse, or a touch button). */
  press(a: ActionId) {
    if (a === 'freeLook') {
      this.freeLookOn = !this.freeLookOn
      this.freeLookYaw = this.yaw
      return
    }
    if (UI_ACTIONS.includes(a)) {
      this.onUi(a as UiAction)
      return
    }
    if (a === 'hike' && this.hikeGate) {
      const now = performance.now()
      if (this.hikePendingAt > 0 && now - this.hikePendingAt <= HARD_COUNT_MS) {
        this.hikePendingAt = 0
        this.hardCountEdge = true
      } else this.hikePendingAt = now
      this.down.add(a)
      return
    }
    this.down.add(a)
    this.edges.add(a)
    if (a === 'action') {
      this.click(!this.callButton)
      this.callButton = true
    }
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
      const now = performance.now()
      this.passOut = pi + 1
      this.passLob = now - this.passStart[pi] >= LOB_HOLD_MS
      this.passStart[pi] = 0
      // A double-tap (D74): before the snap, keep that back or tight end in to block.
      if (now - this.lastPassUp[pi] <= getSettings().doubleTapMs) {
        this.keepOut = pi + 1
        this.lastPassUp[pi] = 0
      } else this.lastPassUp[pi] = now
    }
  }

  /** Pick a dance (the hero) or join one (a teammate) during a celebration (D119). */
  pickDance(n: number) {
    this.danceOut = n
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
    const now = performance.now()
    const dt = Math.min(0.1, (now - this.lastSample) / 1000)
    this.lastSample = now
    if (this.down.has('powerUp')) this.nudgePower(POWER_RATE * dt)
    if (this.down.has('powerDown')) this.nudgePower(-POWER_RATE * dt)
    const inp = neutralInput(this.yaw)
    inp.lookPitch = this.pitch
    inp.power = this.power
    if (!this.enabled) {
      this.edges.clear()
      this.juke = this.spin = 0
      this.passOut = 0
      this.keepOut = 0
      this.danceOut = 0
      this.clickEdge = this.dblEdge = false
      return inp
    }
    let f = (this.down.has('forward') ? 1 : 0) - (this.down.has('back') ? 1 : 0) + this.stickY
    let r = (this.down.has('right') ? 1 : 0) - (this.down.has('left') ? 1 : 0) + this.stickX
    const m = Math.hypot(f, r)
    if (m > 1) {
      f /= m
      r /= m
    }
    // Catch-spot steering (D112, the user: "if toggled on it should work in any direction"): with the
    // assist heading set, the stick pushed any way runs you to the spot, as hard as it's pushed.
    if (this.assistMoveYaw !== null) {
      const push = Math.hypot(f, r)
      f = push > 0.15 ? push : 0
      r = 0
    }
    // forward = (sin yaw, cos yaw); right = (−cos yaw, sin yaw)  (see sim math.ts / locomotion.ts)
    const my = this.assistMoveYaw ?? this.moveYaw ?? this.yaw
    const sy = Math.sin(my)
    const cy = Math.cos(my)
    inp.moveX = f * sy - r * cy
    inp.moveZ = f * cy + r * sy
    inp.freeLook = this.moveYaw !== null
    inp.sprint = this.down.has('sprint') || this.touchSprint
    inp.action = this.down.has('action')
    inp.action2 = this.down.has('action2')
    inp.jump = this.edges.has('jump')
    inp.dive = this.edges.has('dive')
    inp.stiffArm = this.edges.has('stiffArm')
    inp.hike = this.edges.has('hike')
    if (this.hikePendingAt > 0 && (now - this.hikePendingAt > HARD_COUNT_MS || !this.hikeGate)) {
      inp.hike = true
      this.hikePendingAt = 0
    }
    inp.hardCount = this.hardCountEdge
    this.hardCountEdge = false
    inp.juke = this.spin ? 0 : this.juke
    inp.spin = this.spin
    inp.passTarget = this.passOut
    inp.passLob = this.passLob
    inp.keepIn = this.keepOut
    inp.dance = this.danceOut
    inp.autoHands = getSettings().autoHands
    inp.touch = this.touch
    inp.click = this.clickEdge
    inp.noCall = this.clickEdge && this.noCallEdge
    inp.dblClick = this.dblEdge
    // A keyboard-bound swat (action2 pressed) counts as a double-click.
    if (this.edges.has('action2')) inp.dblClick = true
    this.edges.clear()
    this.juke = 0
    this.spin = 0
    this.passOut = 0
    this.keepOut = 0
    this.danceOut = 0
    this.clickEdge = this.dblEdge = false
    return inp
  }
}

export const input = new InputManager()
