// D121: the player's defensive playbook edits, saved in this browser and applied to the sim's calls.
// Offline games use them; online games use the calls as written (everyone must play the same book),
// so App turns them off while online.
import { customizeDefense, type DefEdits } from '@efb/sim'

const KEY = 'efb.defEdits.v1'

export function loadDefEdits(): DefEdits {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null
    const v = raw ? JSON.parse(raw) : {}
    return v && typeof v === 'object' ? (v as DefEdits) : {}
  } catch {
    return {}
  }
}

export function saveDefEdits(e: DefEdits): void {
  // Drop calls left with no edits.
  const clean: DefEdits = {}
  for (const [id, jobs] of Object.entries(e)) if (jobs && Object.keys(jobs).length) clean[id] = jobs
  try {
    localStorage.setItem(KEY, JSON.stringify(clean))
  } catch {
    // Private mode: the edits last until the page closes.
  }
  customizeDefense(clean)
}

/** Use the saved edits (offline), or the book as written (online: `on` false). */
export function applyDefEdits(on: boolean): void {
  customizeDefense(on ? loadDefEdits() : {})
}
