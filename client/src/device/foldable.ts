// iPhone Duo (D100, fixed in D101): Apple's foldable. The game plays only on the big inner screen; folded,
// it asks you to unfold. Safari gives a page no fold API and no model name (its user agent just says
// "iPhone"), so the phone is recognised by its screens:
//   - the inner (unfolded) screen is 2000 × 1407 px: measured from a real Duo's screenshot (D101). The
//     figures D100 took from search results (1878 × 2670) were wrong, and so may be the outer screen's,
//     so nothing here depends on the outer screen's size;
//   - the inner screen is about 1.42 long side to short side; every other iPhone is 1.77 or longer
//     (SE 1334/750, the rest about 2.17). So an iPhone with a screen squarer than 1.65 is a Duo, and the
//     device remembers that (the outer screen may be ordinary phone-shaped);
//   - unfolded = the squarish screen, at least 1300 device pixels across its short side, and not clearly
//     smaller than the biggest screen and page this device has shown (a fold may leave screen.width as it
//     was, but the page shrinks).
import { useEffect, useState } from 'react'

export const DUO = {
  /** Long side over short side: the Duo's inner screen is under this, other iPhones well over. */
  maxAspect: 1.65,
  /** Short side in device pixels: the inner screen is 1407. */
  unfoldedMinPx: 1300,
  /** Unfolded only while the screen's short side is at least this share of the biggest seen... */
  shrinkScreen: 0.85,
  /** ...and the page's long side at least this share of the biggest seen (toolbars and turning cost some). */
  shrinkView: 0.7,
}

export interface DeviceInfo {
  ua: string
  screenW: number
  screenH: number
  dpr: number
  viewW: number
  viewH: number
}

export interface FoldState {
  /** An iPhone Duo (detected or set in Settings). */
  duo: boolean
  /** Unfolded: the big screen is on. */
  unfolded: boolean
}

/** What this device has shown before (kept in localStorage). */
export interface Seen {
  duo?: boolean
  /** Biggest screen short side, in device pixels, seen while squarish. */
  maxShortPx?: number
  /** Biggest page long side, in device pixels, seen while squarish. */
  maxViewPx?: number
}

export type FoldSetting = 'auto' | 'on' | 'off'

function measure(d: DeviceInfo) {
  const dpr = d.dpr || 1
  const long = Math.max(d.screenW, d.screenH)
  const short = Math.min(d.screenW, d.screenH)
  return {
    iphone: /iPhone/.test(d.ua),
    squarish: short > 0 && long / short < DUO.maxAspect,
    shortPx: short * dpr,
    viewPx: Math.max(d.viewW, d.viewH) * dpr,
  }
}

/** What to remember after seeing `d`. */
export function remember(d: DeviceInfo, seen: Seen): Seen {
  const m = measure(d)
  if (!m.iphone || !m.squarish) return seen
  return {
    duo: true,
    maxShortPx: Math.max(seen.maxShortPx ?? 0, m.shortPx),
    maxViewPx: Math.max(seen.maxViewPx ?? 0, m.viewPx),
  }
}

/** Detection, from what Safari tells a page. `setting` 'on' treats any device as a Duo, 'off' none. */
export function foldState(d: DeviceInfo, setting: FoldSetting = 'auto', seen: Seen = {}): FoldState {
  const m = measure(d)
  const duo = setting === 'on' || (setting === 'auto' && m.iphone && (m.squarish || !!seen.duo))
  if (!duo) return { duo: false, unfolded: true }
  const s = remember(d, seen)
  const unfolded = m.squarish && m.shortPx >= DUO.unfoldedMinPx
    && m.shortPx >= (s.maxShortPx ?? 0) * DUO.shrinkScreen
    && m.viewPx >= (s.maxViewPx ?? 0) * DUO.shrinkView
  return { duo: true, unfolded }
}

const SEEN_KEY = 'efb3d.duoSeen'

function loadSeen(): Seen {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Seen } catch { return {} }
}

function saveSeen(s: Seen) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(s)) } catch { /* private mode: just don't remember */ }
}

/** The numbers detection used, shown on the unfold screen so a wrong guess can be reported. */
export function deviceSummary(): string {
  const d = readDevice()
  return `screen ${d.screenW}×${d.screenH} @${d.dpr}×, page ${d.viewW}×${d.viewH}`
}

function readDevice(): DeviceInfo {
  const vv = window.visualViewport
  return {
    ua: navigator.userAgent,
    screenW: screen.width,
    screenH: screen.height,
    dpr: window.devicePixelRatio || 1,
    viewW: Math.round(vv?.width ?? window.innerWidth),
    viewH: Math.round(vv?.height ?? window.innerHeight),
  }
}

/** Dev / tests: ?duo=folded or ?duo=unfolded pretends to be an iPhone Duo in that state. */
function devOverride(): FoldState | null {
  const v = new URLSearchParams(location.search).get('duo')
  if (v === 'folded') return { duo: true, unfolded: false }
  if (v === 'unfolded') return { duo: true, unfolded: true }
  return null
}

/** The fold state, kept current: on resizes, rotations, and a light poll (a fold may fire no event). */
export function useFoldState(setting: FoldSetting): FoldState {
  const read = () => {
    const o = devOverride()
    if (o) return o
    const d = readDevice()
    const seen = loadSeen()
    const st = foldState(d, setting, seen)
    if (setting === 'auto') {
      const n = remember(d, seen)
      if (JSON.stringify(n) !== JSON.stringify(seen)) saveSeen(n)
    }
    return st
  }
  const [st, setSt] = useState<FoldState>(read)
  useEffect(() => {
    const update = () => {
      const n = read()
      setSt((o) => (o.duo === n.duo && o.unfolded === n.unfolded ? o : n))
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('orientationchange', update)
    window.visualViewport?.addEventListener('resize', update)
    const poll = window.setInterval(update, 1000)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('orientationchange', update)
      window.visualViewport?.removeEventListener('resize', update)
      window.clearInterval(poll)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setting])
  return st
}
