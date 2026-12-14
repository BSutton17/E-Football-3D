// D100: telling an iPhone Duo, folded or not, from what Safari gives a page.
import { describe, expect, it } from 'vitest'
import { foldState, remember, type DeviceInfo } from './foldable'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1'
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15'
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 10 Pro Fold) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36'

/** A device from its screen in device pixels (portrait), its scale, and the page in landscape. */
function dev(ua: string, pxW: number, pxH: number, dpr: number, view?: [number, number]): DeviceInfo {
  const w = Math.round(pxW / dpr)
  const h = Math.round(pxH / dpr)
  const [vw, vh] = view ?? [h, w]
  return { ua, screenW: w, screenH: h, dpr, viewW: vw, viewH: vh }
}

describe('iPhone Duo detection (D100, D101)', () => {
  // The inner screen, measured from a real Duo's screenshot (D101): 2000 × 1407 px landscape. The scale
  // Safari uses isn't published: try 3× and 2×. The outer screen's size is unknown, so try a few shapes.
  const INNER: [number, number] = [1407, 2000]
  for (const dpr of [3, 2]) {
    it(`the real unfolded screen plays at ${dpr}× (the D100 bug: it was called folded)`, () => {
      expect(foldState(dev(IPHONE, ...INNER, dpr))).toEqual({ duo: true, unfolded: true })
    })

    it(`folded onto an ordinary-shaped outer screen at ${dpr}×, once the Duo has been seen`, () => {
      const seen = remember(dev(IPHONE, ...INNER, dpr), {})
      expect(seen.duo).toBe(true)
      expect(foldState(dev(IPHONE, 1080, 2340, dpr), 'auto', seen)).toEqual({ duo: true, unfolded: false })
      // Never seen unfolded on this device: an ordinary-shaped screen is just an iPhone, and plays.
      expect(foldState(dev(IPHONE, 1080, 2340, dpr)).duo).toBe(false)
    })

    it(`folded onto a small squarish outer screen at ${dpr}×, even the first time`, () => {
      expect(foldState(dev(IPHONE, 1000, 1450, dpr))).toEqual({ duo: true, unfolded: false })
    })
  }

  it('folded while Safari still reports the inner screen: the page shrinking gives it away', () => {
    const seen = remember(dev(IPHONE, ...INNER, 3), {})
    // Screen still says inner (469 × 667 at 3×), but the page is much smaller.
    expect(foldState(dev(IPHONE, ...INNER, 3, [400, 300]), 'auto', seen).unfolded).toBe(false)
  })

  it('unfolded with toolbars, or in portrait, stays unfolded (the rotate screen handles the sideways part)', () => {
    const seen = remember(dev(IPHONE, ...INNER, 3), {})
    expect(foldState(dev(IPHONE, ...INNER, 3, [667, 400]), 'auto', seen).unfolded).toBe(true)
    expect(foldState(dev(IPHONE, ...INNER, 3, [469, 560]), 'auto', seen).unfolded).toBe(true)
  })

  it('no other iPhone is taken for a Duo', () => {
    const others: [number, number, number][] = [
      [640, 1136, 2], [750, 1334, 2], [1080, 1920, 3], [828, 1792, 2], [1125, 2436, 3], [1242, 2688, 3],
      [1170, 2532, 3], [1284, 2778, 3], [1179, 2556, 3], [1290, 2796, 3], [1206, 2622, 3], [1320, 2868, 3],
    ]
    for (const [w, h, d] of others) expect(foldState(dev(IPHONE, w, h, d)), `${w}x${h}`).toEqual({ duo: false, unfolded: true })
  })

  it('iPads, Android foldables and computers are not Duos', () => {
    expect(foldState(dev(IPAD, 1640, 2360, 2)).duo).toBe(false)
    expect(foldState(dev(ANDROID, 2076, 2152, 2.6)).duo).toBe(false)
    expect(foldState({ ua: 'Mozilla/5.0 (Windows NT 10.0)', screenW: 1920, screenH: 1080, dpr: 1, viewW: 1280, viewH: 720 }).duo).toBe(false)
  })

  it('the setting overrides detection', () => {
    expect(foldState(dev(IPHONE, 1000, 1450, 3), 'off')).toEqual({ duo: false, unfolded: true })
    const seen = remember(dev(IPHONE, ...INNER, 3), {})
    expect(foldState(dev(IPHONE, 1080, 2340, 3), 'off', seen)).toEqual({ duo: false, unfolded: true })
    // "Yes" on a phone that isn't detected: an ordinary phone screen counts as folded, the Duo's inner as unfolded.
    expect(foldState(dev(IPHONE, 1179, 2556, 3), 'on')).toEqual({ duo: true, unfolded: false })
    expect(foldState(dev(IPHONE, ...INNER, 3), 'on')).toEqual({ duo: true, unfolded: true })
  })
})
