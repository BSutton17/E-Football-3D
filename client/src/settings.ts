// Player settings (controls, camera, aids), saved in localStorage. No accounts (D10).
import { useSyncExternalStore } from 'react'

export type ActionId =
  | 'forward' | 'back' | 'left' | 'right' | 'sprint' | 'action' | 'action2' | 'jump' | 'dive'
  | 'jukeLeft' | 'jukeRight' | 'stiffArm' | 'hike' | 'powerUp' | 'powerDown' | 'pass1' | 'pass2' | 'pass3' | 'pass4' | 'pass5'
  | 'minimap' | 'playCall' | 'pause' | 'timeout' | 'freeLook'

export interface ActionInfo {
  id: ActionId
  label: string
  help?: string
  group: 'Movement' | 'Ball carrier' | 'Ball & defense' | 'Passing' | 'Game'
}

export const ACTIONS: ActionInfo[] = [
  { id: 'forward', label: 'Move forward', group: 'Movement' },
  { id: 'back', label: 'Move back', group: 'Movement' },
  { id: 'left', label: 'Move left', group: 'Movement' },
  { id: 'right', label: 'Move right', group: 'Movement' },
  { id: 'sprint', label: 'Sprint', group: 'Movement' },
  { id: 'freeLook', label: 'Free look on / off (running a route or covering: keep running that way, look anywhere)', group: 'Movement' },
  { id: 'jump', label: 'Jump (high-point / swat)', group: 'Movement' },
  { id: 'dive', label: 'Dive (catch / tackle / for yards)', group: 'Movement' },
  { id: 'jukeLeft', label: 'Juke left (double-tap: spin left)', group: 'Ball carrier' },
  { id: 'jukeRight', label: 'Juke right (double-tap: spin right)', group: 'Ball carrier' },
  { id: 'stiffArm', label: 'Stiff arm', group: 'Ball carrier' },
  { id: 'action', label: 'Click: throw (QB) / catch / intercept / dive. Double-click: swat', group: 'Ball & defense' },
  { id: 'action2', label: 'Swat the ball (also double-click)', group: 'Ball & defense' },
  { id: 'powerUp', label: 'Throw power up (mouse wheel works too)', group: 'Passing' },
  { id: 'powerDown', label: 'Throw power down', group: 'Passing' },
  { id: 'pass1', label: 'Pass to receiver 1 (hold = lob)', group: 'Passing' },
  { id: 'pass2', label: 'Pass to receiver 2', group: 'Passing' },
  { id: 'pass3', label: 'Pass to receiver 3', group: 'Passing' },
  { id: 'pass4', label: 'Pass to receiver 4', group: 'Passing' },
  { id: 'pass5', label: 'Pass to receiver 5', group: 'Passing' },
  { id: 'hike', label: 'Hike (QB; clicking also hikes) / Ready (defense)', group: 'Game' },
  { id: 'playCall', label: 'Play call screen', group: 'Game' },
  { id: 'minimap', label: 'Show / hide radar', group: 'Game' },
  { id: 'pause', label: 'Pause', group: 'Game' },
  { id: 'timeout', label: 'Call a timeout', group: 'Game' },
]

/** Each action has up to two bindings. Codes are KeyboardEvent.code, or Mouse0/Mouse1/Mouse2. */
export type Keybinds = Record<ActionId, [string, string]>

export const DEFAULT_KEYBINDS: Keybinds = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', ''],
  jump: ['Space', ''],
  dive: ['KeyE', ''],
  jukeLeft: ['KeyZ', ''],
  jukeRight: ['KeyC', ''],
  stiffArm: ['KeyF', ''],
  action: ['Mouse0', ''],
  action2: ['Mouse2', ''],
  powerUp: ['KeyR', ''],
  powerDown: ['KeyV', ''],
  // Icon passing is optional on a computer (click-to-throw is the default); bind keys to use it.
  pass1: ['', ''],
  pass2: ['', ''],
  pass3: ['', ''],
  pass4: ['', ''],
  pass5: ['', ''],
  hike: ['Enter', 'KeyH'],
  playCall: ['Tab', ''],
  minimap: ['KeyM', ''],
  pause: ['Escape', 'KeyP'],
  timeout: ['KeyO', ''],
  freeLook: ['KeyQ', ''],
}

export interface Settings {
  keybinds: Keybinds
  /** Mouse look sensitivity multiplier. */
  sensitivity: number
  /** Touch look sensitivity multiplier. */
  touchSensitivity: number
  invertY: boolean
  fov: number
  minimap: boolean
  /** Landing ring + shadow for balls in the air. */
  ballAids: boolean
  /** Your route drawn on the ground. */
  routeAid: boolean
  /** Automatically raise your hands for a catchable ball (you still have to be there). */
  autoHands: boolean
  /** Phones (D91): the view follows the ball in the air and the ball carrier, forward runs to the catch
   *  spot, and the stick steers a ball carrier's view. Only with the touch controls showing. */
  phoneAssist: boolean
  /** Each phone assist on its own (D95; all need phoneAssist on): the view turns to a pass in the air
   *  and to the ball carrier on defense. Never on a kick. */
  assistLook: boolean
  /** Forward on the stick runs to where a pass thrown to you, or a kick you're returning, comes down. */
  assistCatchSpot: boolean
  /** With the ball in your hands, pushing the stick sideways also turns the view. */
  assistSteer: boolean
  /** D112: before the catch, pushing the stick sideways also turns the view (route runners). */
  assistSteerRoute: boolean
  /** D118: instant replays of big plays (touchdowns, interceptions, 20+ yard runs, 40+ yard passes). */
  replays: boolean
  quarterMinutes: number
  /** On-screen touch controls: auto (phones and tablets without a mouse), always, or never. */
  touchControls: 'auto' | 'on' | 'off'
  /** Free look (E) already on at the snap for route runners and cover men (off: press E to turn it on). */
  freeLookAtSnap: boolean
  /** How the ball carrier is marked: an arrow over him, a glow, or nothing. */
  carrierMarker: 'arrow' | 'glow' | 'off'
  /** Everyone's zone or man assignment drawn on the field when you're on defense. */
  coverageAids: boolean
  /** The play card in the corner before the snap, with your own job highlighted. */
  presnapArt: boolean
  /** The QB's throw-power bar (D98, left edge). Off hides it; power stays where it was (80 by default),
   *  keys and the wheel still change it, and the receiver buttons pick their own power. */
  powerBar: boolean
  /** Render resolution: auto (sharp on computers, balanced on phones), sharp (up to 2× pixels), fast (1×). */
  graphics: 'auto' | 'sharp' | 'fast'
  /** Double-tap window for spins, ms. */
  doubleTapMs: number
  showFps: boolean
  /** Where the player dragged each phone button (by its class, e.g. b-action): its centre as a fraction
   *  of the screen. A button not listed keeps its default spot. */
  touchLayout: Record<string, { x: number; y: number }>
  /** Size of the phone buttons (1 = default). */
  touchButtonScale: number
  /** iPhone Duo (D100): auto-detected; 'on' treats this device as one, 'off' never. The game asks a
   *  Duo to unfold before it plays. */
  foldable: 'auto' | 'on' | 'off'
}

export const DEFAULT_SETTINGS: Settings = {
  keybinds: DEFAULT_KEYBINDS,
  sensitivity: 1,
  touchSensitivity: 1,
  invertY: false,
  fov: 82,
  minimap: true,
  ballAids: true,
  routeAid: true,
  autoHands: true,
  phoneAssist: true,
  assistLook: true,
  assistCatchSpot: true,
  assistSteer: true,
  assistSteerRoute: true,
  replays: true,
  quarterMinutes: 5,
  touchControls: 'auto',
  freeLookAtSnap: false,
  carrierMarker: 'arrow',
  coverageAids: true,
  presnapArt: true,
  powerBar: true,
  graphics: 'auto',
  doubleTapMs: 280,
  showFps: import.meta.env.DEV,
  touchLayout: {},
  touchButtonScale: 1,
  foldable: 'auto',
}

const KEY = 'efb3d.settings.v1'
/** Bumped when the default controls change in a way old saved bindings would fight (click-to-throw). */
const KEYBINDS_VERSION = 4
let current: Settings = load()
const listeners = new Set<() => void>()

function load(): Settings {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
    if (!raw) return structuredClone(DEFAULT_SETTINGS)
    const parsed = JSON.parse(raw) as Partial<Settings> & { keybindsVersion?: number }
    // Saved bindings from before the click-to-throw controls are reset (they'd clash on R and 1-5).
    const version = parsed.keybindsVersion ?? 1
    const fresh = version < 2
    const keybinds: Keybinds = fresh ? structuredClone(DEFAULT_KEYBINDS) : { ...DEFAULT_KEYBINDS, ...(parsed.keybinds ?? {}) }
    // v3: E moved from "swat" to the free-look toggle (the user's call).
    if (version < 3 && !fresh) {
      if (keybinds.action2[1] === 'KeyE') keybinds.action2 = [keybinds.action2[0], '']
      const used = (Object.keys(keybinds) as ActionId[]).some((id) => id !== 'freeLook' && keybinds[id].includes('KeyE'))
      keybinds.freeLook = used ? ['', ''] : ['KeyE', '']
    }
    // v4: dive moved to E and free look to Q (the user's call, D50) — only if they're still the defaults.
    if (version < 4 && !fresh && keybinds.dive[0] === 'KeyQ' && keybinds.freeLook[0] === 'KeyE') {
      keybinds.dive = ['KeyE', keybinds.dive[1]]
      keybinds.freeLook = ['KeyQ', keybinds.freeLook[1]]
    }
    return { ...DEFAULT_SETTINGS, ...parsed, keybinds }
  } catch {
    return structuredClone(DEFAULT_SETTINGS)
  }
}

export function getSettings(): Settings {
  return current
}

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...current, keybindsVersion: KEYBINDS_VERSION }))
  } catch {
    /* private mode: settings just don't persist */
  }
  listeners.forEach((l) => l())
}

/** Bind `code` to `action` slot; a code can only do one thing, so it's removed from other actions. */
export function setBinding(action: ActionId, slot: 0 | 1, code: string): void {
  const kb = structuredClone(current.keybinds)
  if (code) {
    for (const id of Object.keys(kb) as ActionId[]) {
      kb[id] = kb[id].map((c) => (c === code ? '' : c)) as [string, string]
    }
  }
  kb[action][slot] = code
  updateSettings({ keybinds: kb })
}

export function resetKeybinds(): void {
  updateSettings({ keybinds: structuredClone(DEFAULT_KEYBINDS) })
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => current,
  )
}

/** Human-readable name of a binding code. */
export function codeLabel(code: string): string {
  if (!code) return '—'
  if (code === 'Mouse0') return 'Left click'
  if (code === 'Mouse1') return 'Middle click'
  if (code === 'Mouse2') return 'Right click'
  if (code.startsWith('Key')) return code.slice(3)
  if (code.startsWith('Digit')) return code.slice(5)
  if (code.startsWith('Arrow')) return code.slice(5) + ' arrow'
  const names: Record<string, string> = {
    ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl',
    AltLeft: 'Left Alt', AltRight: 'Right Alt', Space: 'Space', Enter: 'Enter', Escape: 'Esc', Tab: 'Tab',
    Backquote: '`', CapsLock: 'Caps Lock',
  }
  return names[code] ?? code
}

// A real mouse seen on this device (any pointer event of type 'mouse'). Phones and tablets report
// touches as 'touch', so this only happens on a computer, or a tablet with a mouse or trackpad.
// Remembered, so the next visit starts on the computer controls straight away.
const MOUSE_KEY = 'efb3d.mouseSeen'
let mouseSeen = (() => {
  try {
    return localStorage.getItem(MOUSE_KEY) === '1'
  } catch {
    return false
  }
})()
if (typeof window !== 'undefined' && !mouseSeen) {
  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || mouseSeen) return
    mouseSeen = true
    try {
      localStorage.setItem(MOUSE_KEY, '1')
    } catch {
      /* private mode: remember for this visit only */
    }
    window.removeEventListener('pointermove', onPointer, true)
    window.removeEventListener('pointerdown', onPointer, true)
    listeners.forEach((l) => l())
  }
  window.addEventListener('pointermove', onPointer, true)
  window.addEventListener('pointerdown', onPointer, true)
}

/** What Auto picks right now: 'computer' once a mouse has been seen, else from the device's pointers. */
export function autoDevice(): 'computer' | 'phone' {
  if (mouseSeen) return 'computer'
  return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches ? 'phone' : 'computer'
}

/**
 * Show the touch controls? The Settings choice (Device: Auto / Computer / Phone) wins. Auto means a
 * touch-first device with no mouse or trackpad, and a mouse moving at any point switches to the
 * computer controls (D12, D54). `?touch=1|0` overrides.
 */
export function isTouchDevice(): boolean {
  const q = new URLSearchParams(location.search).get('touch')
  if (q === '1') return true
  if (q === '0') return false
  const mode = current.touchControls
  if (mode === 'on') return true
  if (mode === 'off') return false
  return autoDevice() === 'phone'
}

/** isTouchDevice() as a hook: re-renders when the setting changes or a mouse shows up. */
export function useTouch(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    isTouchDevice,
  )
}
