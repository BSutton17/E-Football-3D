// iPhone Duo (D100): Apple's foldable. The game plays only on the big inner screen; folded, it asks you
// to unfold. Safari gives a page no fold API and no model name (its user agent just says "iPhone"), so
// the phone is recognised by its screens' shape:
//   - inner (unfolded) 1878 × 2670 px, outer (folded) 1398 × 2034 px (Apple's spec sheet, Sept 2026):
//     both about 1.42–1.46 long side to short side;
//   - every other iPhone is 1.77 or longer (SE 1334/750, the rest about 2.17).
// So an iPhone with a screen squarer than 1.65 is a Duo, and the screen's width in device pixels (CSS
// pixels × devicePixelRatio, which doesn't depend on the scale Safari uses) says which screen is on.
// The page's own size is checked too, in case Safari keeps reporting the inner screen after a fold.
import { useEffect, useState } from 'react'

export const DUO = {
  /** Long side over short side: the Duo's screens are under this, other iPhones well over. */
  maxAspect: 1.65,
  /** Short side in device pixels: the inner screen is 1878, the outer 1398. */
  unfoldedMinPx: 1640,
  /** The page's long side in CSS pixels: the inner screen in landscape is ~890 wide (at 3×), the outer ~678. */
  unfoldedMinView: 760,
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

export type FoldSetting = 'auto' | 'on' | 'off'

/** Detection, from what Safari tells a page. `setting` 'on' treats any device as a Duo, 'off' none. */
export function foldState(d: DeviceInfo, setting: FoldSetting = 'auto'): FoldState {
  const iphone = /iPhone/.test(d.ua)
  const long = Math.max(d.screenW, d.screenH)
  const short = Math.min(d.screenW, d.screenH)
  const squarish = short > 0 && long / short < DUO.maxAspect
  const duo = setting === 'on' || (setting === 'auto' && iphone && squarish)
  if (!duo) return { duo: false, unfolded: true }
  const bigScreen = short * (d.dpr || 1) >= DUO.unfoldedMinPx
  const bigView = Math.max(d.viewW, d.viewH) >= DUO.unfoldedMinView
  return { duo: true, unfolded: bigScreen && bigView }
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
  const read = () => devOverride() ?? foldState(readDevice(), setting)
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
