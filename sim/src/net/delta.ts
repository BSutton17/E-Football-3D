// Snapshots for online play (D82). The server sends a full copy of the game state when someone joins,
// then, about 30 times a second, only what changed since the last one. The state is plain JSON (no class
// instances, no aliasing), so a generic deep diff works:
//   - a primitive that changed is sent as its new value (numbers rounded: the client only draws them);
//   - an object or a same-length array that changed is sent as a patch of its changed keys/indices;
//   - anything that changed shape (a new object, an array that grew) is sent whole as { $f: value };
//   - a key that went away is sent as { $u: 1 }.
// Socket.io over WebSockets is reliable and ordered, so patches apply in sequence; a client that joins or
// reconnects starts from a full copy.
import type { GameState } from '../types'

export type Patch = Record<string, unknown>

/** Top-level fields each client works out for itself (who it is). */
const SKIP_TOP = new Set(['humanId', 'viewSeat'])

/** The computer players' thinking the client never needs: only these `ai` fields are sent. */
const AI_SENT = new Set(['tag', 'role', 'gest', 'zoneX', 'zoneZ', 'zoneKind', 'target', 'route', 'wp', 'label', 'routeName'])

/** Decimal places kept for numbers. */
const DECIMALS = 3
const SCALE = 10 ** DECIMALS
const round = (v: number) => (Number.isInteger(v) ? v : Math.round(v * SCALE) / SCALE)

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** A copy of `v` as the client sees it: numbers rounded, skipped fields left out. */
export function wire(v: unknown, key = '', depth = 0): unknown {
  if (typeof v === 'number') return round(v)
  if (Array.isArray(v)) return v.map((x) => wire(x, '', depth + 1))
  if (isObj(v)) {
    const out: Record<string, unknown> = {}
    for (const k of Object.keys(v)) {
      if (depth === 0 && SKIP_TOP.has(k)) continue
      if (key === 'ai' && !AI_SENT.has(k)) continue
      if (v[k] === undefined) continue
      out[k] = wire(v[k], k, depth + 1)
    }
    return out
  }
  return v
}

/** The whole state, for a client that's just joined. */
export function fullSnapshot(s: GameState): unknown {
  return wire(s)
}

/**
 * What changed from `a` (the last state sent, already in wire form) to `b` (the live state), or
 * undefined if nothing did. Compare against wire(a) so rounding never resends a value the client has.
 */
export function diff(a: unknown, b: unknown, key = '', depth = 0): unknown {
  if (b === undefined) return a === undefined ? undefined : { $u: 1 }
  if (typeof b === 'number') {
    const r = round(b)
    return a === r ? undefined : r
  }
  if (typeof b !== 'object' || b === null) return a === b ? undefined : b
  if (Array.isArray(b)) {
    if (!Array.isArray(a) || a.length !== b.length) return { $f: wire(b, '', depth) }
    // Arrays of primitives (timeouts, ids) go whole when anything in them changed.
    if (b.length && (typeof b[0] !== 'object' || b[0] === null)) {
      for (let i = 0; i < b.length; i++) if (diff(a[i], b[i]) !== undefined) return { $f: wire(b, '', depth) }
      return undefined
    }
    let out: Patch | undefined
    for (let i = 0; i < b.length; i++) {
      const d = diff(a[i], b[i], '', depth + 1)
      if (d !== undefined) (out ??= {})[i] = d
    }
    return out
  }
  if (!isObj(a)) return { $f: wire(b, key, depth) }
  let out: Patch | undefined
  const bo = b as Record<string, unknown>
  for (const k of Object.keys(bo)) {
    if (depth === 0 && SKIP_TOP.has(k)) continue
    if (key === 'ai' && !AI_SENT.has(k)) continue
    const d = diff(a[k], bo[k], k, depth + 1)
    if (d !== undefined) (out ??= {})[k] = d
  }
  for (const k of Object.keys(a)) {
    if (!(k in bo) || bo[k] === undefined) {
      if (a[k] !== undefined) (out ??= {})[k] = { $u: 1 }
    }
  }
  return out
}

/** Apply a patch from diff() to the client's copy, in place. */
export function applyPatch(target: Record<string, unknown> | unknown[], patch: Patch): void {
  const t = target as Record<string, unknown>
  for (const k of Object.keys(patch)) {
    const v = patch[k]
    if (isObj(v)) {
      if ('$f' in v) t[k] = v.$f
      else if ('$u' in v) delete t[k]
      else if (typeof t[k] === 'object' && t[k] !== null) applyPatch(t[k] as Record<string, unknown>, v)
      else t[k] = v
    } else t[k] = v
  }
}
