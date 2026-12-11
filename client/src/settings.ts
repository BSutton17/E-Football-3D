// Player settings (controls, camera, aids), saved in localStorage. No accounts (D10).
import { useSyncExternalStore } from 'react'

export type ActionId =
  | 'forward' | 'back' | 'left' | 'right' | 'sprint' | 'action' | 'action2' | 'jump' | 'dive'
  | 'jukeLeft' | 'jukeRight' | 'stiffArm' | 'hike' | 'pass1' | 'pass2' | 'pass3' | 'pass4' | 'pass5'
  | 'camera' | 'minimap' | 'playCall' | 'pause'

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
  { id: 'jump', label: 'Jump (high-point / swat)', group: 'Movement' },
  { id: 'dive', label: 'Dive (catch / tackle / for yards)', group: 'Movement' },
  { id: 'jukeLeft', label: 'Juke left (double-tap: spin left)', group: 'Ball carrier' },
  { id: 'jukeRight', label: 'Juke right (double-tap: spin right)', group: 'Ball carrier' },
  { id: 'stiffArm', label: 'Stiff arm', group: 'Ball carrier' },
  { id: 'action', label: 'Action: throw (hold for power) / hands / tackle', group: 'Ball & defense' },
  { id: 'action2', label: 'Secondary: swat the ball', group: 'Ball & defense' },
  { id: 'pass1', label: 'Pass to receiver 1 (hold = lob)', group: 'Passing' },
  { id: 'pass2', label: 'Pass to receiver 2', group: 'Passing' },
  { id: 'pass3', label: 'Pass to receiver 3', group: 'Passing' },
  { id: 'pass4', label: 'Pass to receiver 4', group: 'Passing' },
  { id: 'pass5', label: 'Pass to receiver 5', group: 'Passing' },
  { id: 'hike', label: 'Hike / ready', group: 'Game' },
  { id: 'playCall', label: 'Play call screen', group: 'Game' },
  { id: 'camera', label: 'Camera: first / third person', group: 'Game' },
  { id: 'minimap', label: 'Show / hide radar', group: 'Game' },
  { id: 'pause', label: 'Pause', group: 'Game' },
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
  dive: ['KeyQ', ''],
  jukeLeft: ['KeyZ', ''],
  jukeRight: ['KeyC', ''],
  stiffArm: ['KeyF', ''],
  action: ['Mouse0', ''],
  action2: ['Mouse2', 'KeyE'],
  pass1: ['Digit1', ''],
  pass2: ['Digit2', ''],
  pass3: ['Digit3', ''],
  pass4: ['Digit4', ''],
  pass5: ['Digit5', ''],
  hike: ['KeyR', 'Enter'],
  playCall: ['Tab', ''],
  camera: ['KeyT', ''],
  minimap: ['KeyM', ''],
  pause: ['Escape', 'KeyP'],
}

export interface Settings {
  keybinds: Keybinds
  /** Mouse look sensitivity multiplier. */
  sensitivity: number
  /** Touch look sensitivity multiplier. */
  touchSensitivity: number
  invertY: boolean
  fov: number
  thirdPerson: boolean
  minimap: boolean
  /** Landing ring + shadow for balls in the air. */
  ballAids: boolean
  /** Your route drawn on the ground. */
  routeAid: boolean
  /** Automatically raise your hands for a catchable ball (you still have to be there). */
  autoHands: boolean
  quarterMinutes: number
  /** Double-tap window for spins, ms. */
  doubleTapMs: number
  showFps: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  keybinds: DEFAULT_KEYBINDS,
  sensitivity: 1,
  touchSensitivity: 1,
  invertY: false,
  fov: 82,
  thirdPerson: false,
  minimap: true,
  ballAids: true,
  routeAid: true,
  autoHands: true,
  quarterMinutes: 5,
  doubleTapMs: 280,
  showFps: import.meta.env.DEV,
}

const KEY = 'efb3d.settings.v1'
let current: Settings = load()
const listeners = new Set<() => void>()

function load(): Settings {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
    if (!raw) return structuredClone(DEFAULT_SETTINGS)
    const parsed = JSON.parse(raw) as Partial<Settings>
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      // New actions added in later versions get their defaults.
      keybinds: { ...DEFAULT_KEYBINDS, ...(parsed.keybinds ?? {}) },
    }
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
    localStorage.setItem(KEY, JSON.stringify(current))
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

/** Is this a touch-first device? (D12: only `(pointer: coarse)` tells phones and desktops apart.) */
export function isTouchDevice(): boolean {
  const q = new URLSearchParams(location.search).get('touch')
  if (q === '1') return true
  if (q === '0') return false
  return matchMedia('(pointer: coarse)').matches
}
