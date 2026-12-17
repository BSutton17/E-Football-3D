// D121: the player's defensive playbook edits, saved in this browser and applied to the sim's calls.
// D126: plus the defenders he moved (their own spots), saved beside the jobs.
// Offline games use them; online games use the calls as written (everyone must play the same book),
// so App turns them off while online.
import { customizeDefense, type DefAligns, type DefEdits } from '@efb/sim'

const KEY = 'efb.defEdits.v1'
const ALIGN_KEY = 'efb.defAlign.v1'

function load<T extends object>(key: string): T {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null
    const v = raw ? JSON.parse(raw) : {}
    return v && typeof v === 'object' ? (v as T) : ({} as T)
  } catch {
    return {} as T
  }
}

/** Drop calls left with nothing edited. */
function clean<T extends Record<string, object | undefined>>(e: T): T {
  const out: Record<string, object> = {}
  for (const [id, v] of Object.entries(e)) if (v && Object.keys(v).length) out[id] = v
  return out as T
}

export function loadDefEdits(): DefEdits {
  return load<DefEdits>(KEY)
}

export function loadDefAligns(): DefAligns {
  return load<DefAligns>(ALIGN_KEY)
}

export function saveDefEdits(e: DefEdits, a: DefAligns = loadDefAligns()): void {
  const jobs = clean(e)
  const aligns = clean(a)
  try {
    localStorage.setItem(KEY, JSON.stringify(jobs))
    localStorage.setItem(ALIGN_KEY, JSON.stringify(aligns))
  } catch {
    // Private mode: the edits last until the page closes.
  }
  customizeDefense(jobs, aligns)
}

/** Use the saved edits (offline), or the book as written (online: `on` false). */
export function applyDefEdits(on: boolean): void {
  if (on) customizeDefense(loadDefEdits(), loadDefAligns())
  else customizeDefense({})
}
